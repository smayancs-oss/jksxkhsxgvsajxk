const { randomInt } = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const cfg         = require('../config');
const { getModLogChannel, getGeneralLogChannel } = require('../utils/effective-config');
const repos       = require('../utils/app-repositories');
const { COLORS }  = require('../utils/app-constants');
const { logger }  = require('../utils/logger');

// giveawayId -> Timeout, for the end timer AND (separately, keyed by `${id}:claim`) the claim-deadline timer
const timers = new Map();

// ── Embeds ──────────────────────────────────────────────────

function buildActiveEmbed(giveaway) {
  const reqLines = describeRequirements(giveaway);
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`🎉 GIVEAWAY`)
    .setDescription(
      `💰 **${giveaway.prize}**\n` +
      `━━━━━━━━━━━━━━━━━━\n\n` +
      `🏆 **Winners**\n${giveaway.winnerCount}\n\n` +
      `👥 **Entries**\n${giveaway.entries.length}\n\n` +
      `⏰ **Ends**\n<t:${Math.floor(giveaway.endsAt / 1000)}:R>\n\n` +
      `👤 **Hosted by**\n<@${giveaway.hostId}>` +
      (reqLines ? `\n\n📋 **Requirements**\n${reqLines}` : '') +
      `\n\n━━━━━━━━━━━━━━━━━━\n\nClick the button below to enter!`,
    )
    .setFooter({ text: `${giveaway.entries.length} entrant(s) • ID: ${giveaway.id}` })
    .setTimestamp(giveaway.endsAt);
}

function buildEndedEmbed(giveaway, winnerIds) {
  return new EmbedBuilder()
    .setColor(winnerIds.length ? COLORS.SUCCESS : COLORS.NEUTRAL)
    .setTitle('🎉 GIVEAWAY ENDED')
    .setDescription(
      `💰 **${giveaway.prize}**\n\n` +
      `🏆 **Winner(s)**\n${winnerIds.length ? winnerIds.map(id => `<@${id}>`).join('\n') : '_None — no valid entries._'}\n\n` +
      `🎟️ **Total Entries**\n${giveaway.entries.length}\n\n` +
      `🕒 **Ended**\n<t:${Math.floor(Date.now() / 1000)}:F>`,
    )
    .setFooter({ text: `${giveaway.entries.length} entrant(s) • ID: ${giveaway.id}` })
    .setTimestamp();
}

function describeRequirements(giveaway) {
  const r = giveaway.requirements || {};
  const lines = [];
  if (r.roleIds?.length) lines.push(`Must have ${r.roleMode === 'all' ? 'all of' : 'one of'}: ${r.roleIds.map(id => `<@&${id}>`).join(', ')}`);
  if (r.minAccountAgeDays) lines.push(`Account age ≥ ${r.minAccountAgeDays} day(s)`);
  if (r.minServerAgeDays) lines.push(`Server membership ≥ ${r.minServerAgeDays} day(s)`);
  if (r.blockPreviousWinners) lines.push(`Previous giveaway winners cannot enter`);
  if (giveaway.type === 'invite' && r.minInvites) lines.push(`Requires ≥ ${r.minInvites} invite(s)`);
  if (giveaway.type === 'activity' && r.minLevel) lines.push(`Requires level ≥ ${r.minLevel}`);
  if (giveaway.type === 'message' && r.minMessages) lines.push(`Requires ≥ ${r.minMessages} message(s) sent since this giveaway started`);
  return lines.map(l => `• ${l}`).join('\n');
}

// ── Winner selection (cryptographically secure, bonus-ticket weighted) ──

/** Picks `count` unique winners from a weighted pool (userIds may repeat to represent bonus tickets). */
function pickWeightedWinners(weightedPool, count, exclude = []) {
  let pool = weightedPool.filter(id => !exclude.includes(id));
  const winners = [];
  while (winners.length < count && pool.length) {
    const idx = randomInt(0, pool.length);
    const winner = pool[idx];
    winners.push(winner);
    pool = pool.filter(id => id !== winner); // drop ALL of this user's tickets so they can't win twice
  }
  return winners;
}

/** Expands unique entrants into a weighted pool using per-guild bonus-role rules. Missing members (left the server) get 1 ticket and no bonus. */
async function buildWeightedPool(guild, entries) {
  const bonusRoles = await repos.getGiveawayBonusRoles(guild.id);
  if (!bonusRoles.length) return [...entries]; // no bonus rules configured — flat 1 ticket each

  const pool = [];
  await Promise.all(entries.map(async (userId) => {
    let tickets = 1;
    try {
      const member = await guild.members.fetch(userId);
      for (const bonus of bonusRoles) {
        if (member.roles.cache.has(bonus.roleId)) tickets += bonus.extraTickets;
      }
    } catch { /* member left the server — flat 1 ticket */ }
    for (let i = 0; i < tickets; i++) pool.push(userId);
  }));
  return pool;
}

/** Backwards-compatible unweighted picker (used where a guild context isn't available/needed). */
function pickWinners(entries, count, exclude = []) {
  return pickWeightedWinners([...entries], count, exclude);
}

// ── Eligibility (requirements + anti-alt) ────────────────────

async function checkEligibility(giveaway, member) {
  const r = giveaway.requirements || {};
  const guildId = giveaway.guildId;

  if (r.roleIds?.length) {
    const has = r.roleMode === 'all'
      ? r.roleIds.every(id => member.roles.cache.has(id))
      : r.roleIds.some(id => member.roles.cache.has(id));
    if (!has) return { eligible: false, reason: `You're missing a required role.` };
  }

  if (r.minAccountAgeDays) {
    const ageDays = (Date.now() - member.user.createdTimestamp) / 86_400_000;
    if (ageDays < r.minAccountAgeDays) return { eligible: false, reason: `Your account must be at least ${r.minAccountAgeDays} day(s) old.` };
  }

  if (r.minServerAgeDays) {
    const memberDays = (Date.now() - (member.joinedTimestamp || Date.now())) / 86_400_000;
    if (memberDays < r.minServerAgeDays) return { eligible: false, reason: `You must have been in the server for ${r.minServerAgeDays} day(s).` };
  }

  if (r.blockPreviousWinners) {
    const prior = await repos.giveawayStore.findWhere(g => g.guildId === guildId && g.ended && g.id !== giveaway.id);
    const lastEnded = prior.sort((a, b) => b.endsAt - a.endsAt)[0];
    if (lastEnded?.currentWinners?.includes(member.id)) {
      return { eligible: false, reason: `Winners of the previous giveaway can't enter this one.` };
    }
  }

  if (giveaway.type === 'invite' && r.minInvites) {
    const count = await repos.getInviteCount(member.id, guildId);
    if (count < r.minInvites) return { eligible: false, reason: `You need at least ${r.minInvites} invite(s) to enter (you have ${count}).` };
  }

  if (giveaway.type === 'activity' && r.minLevel) {
    const rec = await repos.getLevelRecord(member.id, guildId);
    if ((rec?.level ?? 0) < r.minLevel) return { eligible: false, reason: `You need to be at least level ${r.minLevel} to enter.` };
  }

  if (giveaway.type === 'message' && r.minMessages) {
    const count = await repos.getGiveawayMessageCount(giveaway.id, member.id);
    if (count < r.minMessages) return { eligible: false, reason: `You need to send ${r.minMessages} message(s) since this giveaway started (you have ${count}).` };
  }

  return { eligible: true };
}

/** Atomically toggles a member's entry, after an eligibility pre-check for new entries. */
async function toggleEntry(giveaway, member) {
  const alreadyEntered = giveaway.entries.includes(member.id);

  if (!alreadyEntered) {
    const check = await checkEligibility(giveaway, member);
    if (!check.eligible) return { status: 'ineligible', reason: check.reason };
  }

  const updated = await repos.giveawayStore.updateWith(giveaway.id, (current) => {
    if (current.ended) return current; // re-checked at write time, not just at the top of this function
    const entries = current.entries || [];
    const has = entries.includes(member.id);
    return { ...current, entries: has ? entries.filter(id => id !== member.id) : [...entries, member.id] };
  });

  if (!updated) return { status: 'ended' };
  if (updated.ended) return { status: 'ended' };

  await repos.recordGiveawayAudit(giveaway.id, alreadyEntered ? 'ENTRY_REMOVED' : 'ENTRY_ADDED', member.id);
  return { status: alreadyEntered ? 'left' : 'entered', updated };
}

// ── Logging fallback for deleted channels/messages ───────────

async function logGiveawayFallback(client, giveaway, message) {
  const channelId = await getGeneralLogChannel(giveaway.guildId);
  if (!channelId) return;
  try {
    const guild = await client.guilds.fetch(giveaway.guildId).catch(() => null);
    const logCh = guild ? await guild.channels.fetch(channelId).catch(() => null) : null;
    if (!logCh) return;
    await logCh.send({
      embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
        .setTitle('⚠️ Giveaway Announcement Failed')
        .setDescription(`${message}\n\nThe giveaway was still processed — prize: **${giveaway.prize}** (ID \`${giveaway.id}\`).`)
        .setTimestamp()],
    });
  } catch (err) {
    logger.warn('[Giveaway] Failed to post fallback log:', err);
  }
}

// ── Claim workflow ────────────────────────────────────────────

function buildClaimRow(giveawayId, userId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`giveaway:claim:${giveawayId}:${userId}`).setLabel('🏆 Claim Prize').setStyle(ButtonStyle.Success),
  );
}

async function announceWinners(client, giveaway, winnerIds) {
  let channel = null;
  try {
    channel = await client.channels.fetch(giveaway.channelId);
  } catch {
    return logGiveawayFallback(client, giveaway, `⚠️ Original channel no longer exists.`);
  }

  const message = giveaway.messageId ? await channel.messages.fetch(giveaway.messageId).catch(() => null) : null;
  if (message) {
    await message.edit({ embeds: [buildEndedEmbed(giveaway, winnerIds)], components: [] }).catch(() => null);
  } else {
    await logGiveawayFallback(client, giveaway, `⚠️ Original giveaway message no longer exists.`);
  }

  if (!winnerIds.length) {
    await channel.send({ content: `😔 No valid entries for **${giveaway.prize}** — no winner selected.` }).catch(() => null);
    return;
  }

  for (const winnerId of winnerIds) {
    await channel.send({
      content: `🎉 Congratulations <@${winnerId}>! You won **${giveaway.prize}**! You have ${Math.round(cfg.giveaways.claimDeadlineMs / 3_600_000)}h to claim your prize.`,
      components: [buildClaimRow(giveaway.id, winnerId)],
    }).catch(() => null);
  }
}

// ── Timers ─────────────────────────────────────────────────

function clearTimer(key) {
  const t = timers.get(key);
  if (t) { clearTimeout(t); timers.delete(key); }
}

function scheduleEnd(client, giveaway) {
  clearTimer(giveaway.id);
  const delay = Math.max(0, giveaway.endsAt - Date.now());
  const MAX_TIMEOUT = 2_147_483_000; // setTimeout caps at ~24.8 days
  if (delay > MAX_TIMEOUT) {
    const t = setTimeout(() => scheduleEnd(client, giveaway), MAX_TIMEOUT);
    timers.set(giveaway.id, t);
    return;
  }
  const t = setTimeout(() => endGiveaway(client, giveaway.id).catch(err => logger.error('[Giveaway] Auto-end failed:', err)), delay);
  timers.set(giveaway.id, t);
}

function scheduleClaimTimeout(client, giveawayId, deadlineAt) {
  const key = `${giveawayId}:claim`;
  clearTimer(key);
  const delay = Math.max(0, deadlineAt - Date.now());
  const t = setTimeout(() => processExpiredClaims(client, giveawayId).catch(err => logger.error('[Giveaway] Claim-timeout processing failed:', err)), Math.min(delay, 2_147_483_000));
  timers.set(key, t);
}

async function processExpiredClaims(client, giveawayId) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway || !giveaway.ended || giveaway.cancelled) return;

  const pendingWinners = (giveaway.currentWinners || []).filter(id => (giveaway.claims || {})[id] === 'pending');
  if (!pendingWinners.length) return;

  for (const userId of pendingWinners) {
    await repos.recordGiveawayAudit(giveawayId, 'CLAIM_TIMEOUT', userId);
  }

  await disqualifyAndRerollMany(client, giveawayId, pendingWinners, { markClaim: 'timedout', staffId: null, auto: true });
}

// ── Core lifecycle ───────────────────────────────────────────

async function endGiveaway(client, giveawayId) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway || giveaway.ended) return giveaway?.currentWinners || [];

  clearTimer(giveawayId);

  const guild = await client.guilds.fetch(giveaway.guildId).catch(() => null);
  const pool  = guild ? await buildWeightedPool(guild, giveaway.entries) : [...giveaway.entries];
  const winners = pickWeightedWinners(pool, giveaway.winnerCount);

  const claimDeadlineAt = Date.now() + cfg.giveaways.claimDeadlineMs;
  const claims = Object.fromEntries(winners.map(id => [id, 'pending']));

  const updated = await repos.giveawayStore.update(giveawayId, {
    ended: true,
    currentWinners: winners,
    winnerHistory: winners,
    disqualified: [],
    claims,
    claimDeadlineAt: winners.length ? claimDeadlineAt : null,
  });

  await repos.recordGiveawayAudit(giveawayId, 'GIVEAWAY_ENDED', null, { winnerCount: winners.length });
  for (const id of winners) await repos.recordGiveawayAudit(giveawayId, 'WINNER_SELECTED', id);

  await announceWinners(client, updated, winners);
  if (winners.length) scheduleClaimTimeout(client, giveawayId, claimDeadlineAt);

  return winners;
}

async function cancelGiveaway(client, giveawayId, staffId) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway || giveaway.ended) return false;

  clearTimer(giveawayId);
  await repos.giveawayStore.update(giveawayId, { ended: true, cancelled: true, currentWinners: [], winnerHistory: [] });
  await repos.recordGiveawayAudit(giveawayId, 'GIVEAWAY_CANCELLED', staffId);

  try {
    const channel = await client.channels.fetch(giveaway.channelId);
    const message = giveaway.messageId ? await channel.messages.fetch(giveaway.messageId).catch(() => null) : null;
    if (message) {
      await message.edit({
        embeds: [new EmbedBuilder().setColor(COLORS.NEUTRAL).setTitle('🎉 GIVEAWAY CANCELLED').setDescription(`**${giveaway.prize}** was cancelled by staff.`)],
        components: [],
      });
    }
  } catch {
    await logGiveawayFallback(client, giveaway, '⚠️ Original channel/message no longer exists.');
  }
  return true;
}

async function pauseGiveaway(giveawayId) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway || giveaway.ended || giveaway.paused) return null;

  clearTimer(giveawayId);
  const remainingMs = Math.max(0, giveaway.endsAt - Date.now());
  const updated = await repos.giveawayStore.update(giveawayId, { paused: true, pausedRemainingMs: remainingMs });
  await repos.recordGiveawayAudit(giveawayId, 'GIVEAWAY_PAUSED', null, { remainingMs });
  return updated;
}

async function resumeGiveaway(client, giveawayId) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway || giveaway.ended || !giveaway.paused) return null;

  const endsAt = Date.now() + (giveaway.pausedRemainingMs ?? 0);
  const updated = await repos.giveawayStore.update(giveawayId, { paused: false, pausedRemainingMs: null, endsAt });
  scheduleEnd(client, updated);
  await repos.recordGiveawayAudit(giveawayId, 'GIVEAWAY_RESUMED', null);
  return updated;
}

/** Rerolls: picks `count` brand-new winners (never previously selected), replacing the current winner set. */
async function rerollWinners(client, giveawayId, count) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway || !giveaway.ended) return null;

  const guild = await client.guilds.fetch(giveaway.guildId).catch(() => null);
  const pool  = guild ? await buildWeightedPool(guild, giveaway.entries) : [...giveaway.entries];
  const exclude = giveaway.winnerHistory || [];
  const newWinners = pickWeightedWinners(pool, count, exclude);
  if (!newWinners.length) return { winners: [], giveaway };

  const claimDeadlineAt = Date.now() + cfg.giveaways.claimDeadlineMs;
  const claims = Object.fromEntries(newWinners.map(id => [id, 'pending']));

  const updated = await repos.giveawayStore.update(giveawayId, {
    currentWinners: newWinners,
    winnerHistory: [...exclude, ...newWinners],
    claims,
    claimDeadlineAt,
  });

  for (const id of newWinners) await repos.recordGiveawayAudit(giveawayId, 'WINNER_REROLLED', id);
  scheduleClaimTimeout(client, giveawayId, claimDeadlineAt);

  return { winners: newWinners, giveaway: updated };
}

/** Disqualifies one or more current winners and auto-rerolls a replacement each, in one pass. */
async function disqualifyAndRerollMany(client, giveawayId, userIds, { staffId = null, markClaim = 'timedout', auto = false } = {}) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway) return null;

  const guild = await client.guilds.fetch(giveaway.guildId).catch(() => null);
  const pool  = guild ? await buildWeightedPool(guild, giveaway.entries) : [...giveaway.entries];

  let currentWinners = [...(giveaway.currentWinners || [])];
  let disqualified   = [...(giveaway.disqualified || [])];
  let winnerHistory   = [...(giveaway.winnerHistory || [])];
  const claims = { ...(giveaway.claims || {}) };
  const replacements = [];

  for (const userId of userIds) {
    currentWinners = currentWinners.filter(id => id !== userId);
    disqualified.push(userId);
    claims[userId] = markClaim;

    const [replacement] = pickWeightedWinners(pool, 1, winnerHistory);
    if (replacement) {
      currentWinners.push(replacement);
      winnerHistory.push(replacement);
      claims[replacement] = 'pending';
      replacements.push(replacement);
    }
  }

  const claimDeadlineAt = replacements.length ? Date.now() + cfg.giveaways.claimDeadlineMs : giveaway.claimDeadlineAt;
  await repos.giveawayStore.update(giveawayId, { currentWinners, disqualified, winnerHistory, claims, claimDeadlineAt });

  for (const userId of userIds) await repos.recordGiveawayAudit(giveawayId, 'WINNER_DISQUALIFIED', userId, { by: staffId, auto });
  for (const id of replacements) await repos.recordGiveawayAudit(giveawayId, 'WINNER_SELECTED', id, { replacementFor: userIds });

  try {
    const channel = await client.channels.fetch(giveaway.channelId);
    const dqMentions = userIds.map(id => `<@${id}>`).join(', ');
    const repMentions = replacements.length ? replacements.map(id => `<@${id}>`).join(', ') : null;
    await channel.send({
      content: `⚠️ ${dqMentions} ${userIds.length > 1 ? 'were' : 'was'} disqualified from **${giveaway.prize}**.` +
        (repMentions ? ` New winner(s): ${repMentions} — you have ${Math.round(cfg.giveaways.claimDeadlineMs / 3_600_000)}h to claim!` : ' No remaining entrants to reroll from.'),
      components: repMentions ? replacements.map(id => buildClaimRow(giveawayId, id)).flatMap(row => [row]).slice(0, 5) : [],
    }).catch(() => null);
  } catch {
    await logGiveawayFallback(client, giveaway, '⚠️ Original channel no longer exists.');
  }

  if (replacements.length) scheduleClaimTimeout(client, giveawayId, claimDeadlineAt);
  return { currentWinners, disqualified, replacements };
}

async function disqualifyWinner(client, giveawayId, userId, staffId) {
  return disqualifyAndRerollMany(client, giveawayId, [userId], { staffId, markClaim: 'disqualified', auto: false });
}

async function claimPrize(giveawayId, userId) {
  const giveaway = await repos.giveawayStore.findById(giveawayId);
  if (!giveaway) return { ok: false, reason: 'Giveaway not found.' };
  if (!(giveaway.currentWinners || []).includes(userId)) return { ok: false, reason: 'You are not a current winner of this giveaway.' };
  if ((giveaway.claims || {})[userId] === 'claimed') return { ok: false, reason: 'You\'ve already claimed this prize.' };

  await repos.giveawayStore.update(giveawayId, { claims: { ...giveaway.claims, [userId]: 'claimed' } });
  await repos.recordGiveawayAudit(giveawayId, 'PRIZE_CLAIMED', userId);
  return { ok: true, giveaway };
}

/** Called from messageCreate for every guild message — increments this user's count on any active message-type giveaway in the guild. Cheap no-op if none exist. */
async function recordMessageForActiveGiveaways(message) {
  const active = await repos.giveawayStore.findWhere(g => g.guildId === message.guild.id && !g.ended && g.type === 'message');
  if (!active.length) return;
  for (const giveaway of active) {
    await repos.incrementGiveawayMessageCount(giveaway.id, message.author.id).catch(err => logger.error('[Giveaway] Message-count increment failed:', err));
  }
}

/** Called once on ready — resumes timers for all pending giveaways (and claim deadlines), ending any that already expired. */
async function resumeAll(client) {
  const all = await repos.giveawayStore.findWhere(g => !g.ended);
  for (const giveaway of all) {
    if (giveaway.paused) continue; // stays paused until manually resumed
    if (giveaway.endsAt <= Date.now()) {
      await endGiveaway(client, giveaway.id).catch(err => logger.error('[Giveaway] Resume auto-end failed:', err));
    } else {
      scheduleEnd(client, giveaway);
    }
  }

  const endedWithPendingClaims = await repos.giveawayStore.findWhere(g => g.ended && !g.cancelled && g.claimDeadlineAt && Object.values(g.claims || {}).includes('pending'));
  for (const giveaway of endedWithPendingClaims) {
    if (giveaway.claimDeadlineAt <= Date.now()) {
      await processExpiredClaims(client, giveaway.id).catch(err => logger.error('[Giveaway] Resume claim-timeout failed:', err));
    } else {
      scheduleClaimTimeout(client, giveaway.id, giveaway.claimDeadlineAt);
    }
  }

  if (all.length) logger.info(`[Giveaway] Resumed ${all.length} active giveaway timer(s).`);
}

module.exports = {
  buildActiveEmbed, buildEndedEmbed, describeRequirements,
  pickWinners, pickWeightedWinners, buildWeightedPool,
  checkEligibility, toggleEntry,
  endGiveaway, cancelGiveaway, pauseGiveaway, resumeGiveaway,
  rerollWinners, disqualifyWinner, claimPrize,
  scheduleEnd, resumeAll, clearTimer, recordMessageForActiveGiveaways,
};

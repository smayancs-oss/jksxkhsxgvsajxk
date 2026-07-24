const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');

const repos       = require('../utils/app-repositories');
const { logger }  = require('../utils/logger');
const { COLORS }  = require('../utils/app-constants');
const { getRaidConfig, getModLogChannel } = require('../utils/effective-config');

/** @type {Map<string, number[]>} guildId -> recent join timestamps within the tracking window */
const joinTimestamps = new Map();

/** @type {Map<string, { startedAt: number, timer: NodeJS.Timeout, lockedChannelIds: string[] }>} */
const activeRaids = new Map();

function isRaidActive(guildId) {
  return activeRaids.has(guildId);
}

function getRaidState(guildId) {
  const raid = activeRaids.get(guildId);
  return raid ? { active: true, startedAt: raid.startedAt } : { active: false, startedAt: null };
}

/** Records a join and returns how many joins have happened in this guild within the tracking window. */
function recordJoin(guildId, windowMs) {
  const now = Date.now();
  const list = (joinTimestamps.get(guildId) || []).filter(t => now - t < windowMs);
  list.push(now);
  joinTimestamps.set(guildId, list);
  return list.length;
}

/** Computes a 0-100+ risk score for a newly-joined member. Higher = more suspicious. */
function computeRiskScore(member, raidConfig) {
  const { riskWeights } = raidConfig;
  let score = 0;
  const reasons = [];

  const accountAgeDays = (Date.now() - member.user.createdTimestamp) / 86_400_000;
  if (accountAgeDays < riskWeights.accountAgeRiskDays) {
    score += riskWeights.newAccount;
    reasons.push(`Account is ${accountAgeDays.toFixed(1)} day(s) old`);
  }

  if (!member.user.avatar) {
    score += riskWeights.noAvatar;
    reasons.push('No custom avatar');
  }

  if (isRaidActive(member.guild.id)) {
    score += riskWeights.duringActiveRaid;
    reasons.push('Joined during an active raid');
  }

  return { score, reasons };
}

async function alertStaff(guild, client, embed) {
  const channelId = await getModLogChannel(guild.id);
  if (!channelId) return;
  try {
    const channel = await guild.channels.fetch(channelId);
    await channel.send({ embeds: [embed] });
  } catch (err) {
    logger.warn('[RaidDetection] Failed to post staff alert:', err);
  }
}

async function lockChannels(guild, channelIds) {
  const locked = [];
  for (const channelId of channelIds) {
    try {
      const channel = await guild.channels.fetch(channelId);
      if (!channel?.permissionOverwrites) continue;
      await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false });
      locked.push(channelId);
    } catch (err) {
      logger.warn(`[RaidDetection] Failed to lock channel ${channelId}:`, err);
    }
  }
  return locked;
}

async function unlockChannels(guild, channelIds) {
  for (const channelId of channelIds) {
    try {
      const channel = await guild.channels.fetch(channelId);
      if (!channel?.permissionOverwrites) continue;
      await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null });
    } catch (err) {
      logger.warn(`[RaidDetection] Failed to unlock channel ${channelId}:`, err);
    }
  }
}

async function activateRaidMode(guild, client, raidConfig, joinCount) {
  const lockedChannelIds = await lockChannels(guild, raidConfig.lockChannelIds);

  const timer = setTimeout(() => {
    liftRaidMode(guild, client, 'auto-expired').catch(err => logger.error('[RaidDetection] Auto-lift failed:', err));
  }, raidConfig.raidModeDurationMs);

  activeRaids.set(guild.id, { startedAt: Date.now(), timer, lockedChannelIds });

  await alertStaff(guild, client, new EmbedBuilder().setColor(COLORS.DANGER)
    .setTitle('🚨 Raid Mode Activated')
    .setDescription(
      `${joinCount} members joined in a short window — raid mode is now active.\n\n` +
      (lockedChannelIds.length ? `🔒 Locked ${lockedChannelIds.length} channel(s).\n` : '_No channels configured to auto-lock — see \`/raid lockchannel add\`._\n') +
      `New joiners are being risk-scored; high-risk accounts are auto-quarantined.\n\n` +
      `Raid mode lifts automatically in ${Math.round(raidConfig.raidModeDurationMs / 60_000)} minute(s), or use \`/raid lift\`.`,
    ).setTimestamp());

  logger.info(`[RaidDetection] Raid mode activated in guild ${guild.id} (${joinCount} joins).`);
}

async function liftRaidMode(guild, client, reason = 'manual') {
  const raid = activeRaids.get(guild.id);
  if (!raid) return false;

  clearTimeout(raid.timer);
  activeRaids.delete(guild.id);
  await unlockChannels(guild, raid.lockedChannelIds);

  await alertStaff(guild, client, new EmbedBuilder().setColor(COLORS.SUCCESS)
    .setTitle('✅ Raid Mode Lifted')
    .setDescription(`Raid mode ended (${reason}).${raid.lockedChannelIds.length ? ` Unlocked ${raid.lockedChannelIds.length} channel(s).` : ''}`)
    .setTimestamp());

  logger.info(`[RaidDetection] Raid mode lifted in guild ${guild.id} (${reason}).`);
  return true;
}

/** Called from guildMemberAdd for every join. Returns { raidTriggered, quarantined, score, reasons }. */
async function handleJoin(member, client) {
  const raidConfig = await getRaidConfig(member.guild.id);
  const joinCount  = recordJoin(member.guild.id, raidConfig.joinWindowMs);

  let raidTriggered = false;
  if (joinCount >= raidConfig.joinThreshold && !isRaidActive(member.guild.id)) {
    raidTriggered = true;
    await activateRaidMode(member.guild, client, raidConfig, joinCount);
  }

  const { score, reasons } = computeRiskScore(member, raidConfig);
  let quarantined = false;

  if (score >= raidConfig.riskScoreThreshold) {
    const savedRoleIds = member.roles.cache.filter(r => r.id !== member.guild.id).map(r => r.id);
    await repos.addQuarantine(member.id, member.guild.id, client.user.id, `Auto-quarantined: risk score ${score} (${reasons.join('; ')})`, savedRoleIds);
    await repos.addSecurityFlag(member.id, member.guild.id, `Risk score ${score}: ${reasons.join('; ')}`, 'raid-detection');

    if (member.guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      for (const roleId of savedRoleIds) await member.roles.remove(roleId).catch(() => {});
    }
    quarantined = true;

    await alertStaff(member.guild, client, new EmbedBuilder().setColor(COLORS.WARNING)
      .setTitle('🛡️ Suspicious Join Auto-Quarantined')
      .addFields(
        { name: 'User', value: `<@${member.id}> (${member.user.tag})`, inline: true },
        { name: 'Risk Score', value: `${score}/100`, inline: true },
        { name: 'Reasons', value: reasons.join('\n') || '_None_' },
      ).setTimestamp());
  }

  return { raidTriggered, quarantined, score, reasons };
}

module.exports = {
  handleJoin, computeRiskScore, isRaidActive, getRaidState,
  activateRaidMode, liftRaidMode, recordJoin,
};

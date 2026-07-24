const { EmbedBuilder } = require('discord.js');

const cfg               = require('../config');
const repos             = require('../utils/app-repositories');
const { isBaseStaff, isHighStaff } = require('../utils/app-permissions');
const { COLORS }         = require('../utils/app-constants');
const { parseDuration }  = require('../utils/validators');
const { logger }        = require('../utils/logger');

const BOT_OWNER_ID = process.env.BOT_OWNER_ID || null;

function reply(message, content) {
  return message.reply({ content, allowedMentions: { repliedUser: false } }).catch(() => {});
}

function replyEmbed(message, embed) {
  return message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } }).catch(() => {});
}

async function resolveTargetMember(message, arg) {
  if (!arg) return null;
  const idMatch = arg.match(/^<@!?(\d+)>$|^(\d+)$/);
  const id = idMatch ? (idMatch[1] || idMatch[2]) : null;
  if (!id) return null;
  return message.guild.members.fetch(id).catch(() => null);
}

// ── Individual command handlers ──────────────────────────────

async function cmdServices(message) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle('🧰 Our Services')
    .setDescription(cfg.services.map(s => `**${s.name}** — ${s.description}`).join('\n\n'))
    .setFooter({ text: 'Open a service ticket from the service panel to get started.' });
  return replyEmbed(message, embed);
}

async function cmdSponsorInfo(message) {
  const total = await repos.getSponsorTotal(message.guild.id);
  return replyEmbed(message, new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('💰 Sponsor Total').setDescription(`**${total.toLocaleString()}**`));
}

async function cmdSponsorLb(message) {
  const top = await repos.getSponsorLeaderboard(message.guild.id, 10);
  if (!top.length) return reply(message, 'ℹ️ No sponsor contributions logged yet.');
  const lines = top.map(([id, amount], i) => `**${i + 1}.** <@${id}> — ${amount.toLocaleString()}`);
  return replyEmbed(message, new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('💰 Sponsor Leaderboard').setDescription(lines.join('\n')));
}

async function cmdSc(message, args) {
  const amount = parseFloat(args[0]);
  const price  = parseFloat(args[1]);
  if (!Number.isFinite(amount) || !Number.isFinite(price)) {
    return reply(message, `❌ Usage: \`${cfg.prefix}sc <amount> <price>\``);
  }
  const total = amount * price;
  return replyEmbed(message, new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🧮 Sell Calculator')
    .addFields(
      { name: 'Amount', value: amount.toLocaleString(), inline: true },
      { name: 'Price Each', value: price.toLocaleString(), inline: true },
      { name: 'Total', value: `**${total.toLocaleString()}**`, inline: true },
    ));
}

async function cmdStats(message, args) {
  const target = (await resolveTargetMember(message, args[0])) || message.member;
  const level = await repos.getLevelRecord(target.id, message.guild.id);
  const rank  = await repos.getRank(target.id, message.guild.id);
  const link  = await repos.getIgnLink(target.id, message.guild.id);

  return replyEmbed(message, new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`📊 Stats — ${target.user.tag}`)
    .setThumbnail(target.user.displayAvatarURL())
    .addFields(
      { name: 'Joined Server', value: `<t:${Math.floor(target.joinedTimestamp / 1000)}:D>`, inline: true },
      { name: 'Account Created', value: `<t:${Math.floor(target.user.createdTimestamp / 1000)}:D>`, inline: true },
      { name: 'Linked IGN', value: link?.ign || '_Not linked_', inline: true },
      { name: 'Level', value: `${level?.level ?? 0}`, inline: true },
      { name: 'XP', value: `${level?.xp ?? 0}`, inline: true },
      { name: 'Rank', value: rank ? `#${rank}` : '_Unranked_', inline: true },
    ));
}

async function cmdAh(message, args) {
  const item = args.join(' ').toLowerCase().replace(/\s+/g, '_');
  if (!item) return reply(message, `❌ Usage: \`${cfg.prefix}ah <item>\``);
  const price = cfg.auctionHouse.prices[item];
  if (price === undefined) return reply(message, `❌ No price data for \`${item}\`.`);
  return replyEmbed(message, new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`💲 ${item}`).setDescription(`$${price.toLocaleString()} each`));
}

async function cmdEl(message) {
  const { perChunk, redstonePerChunk } = cfg.entityLimits;
  const embed = new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📏 Entity & Redstone Limits (per chunk)')
    .addFields(
      { name: '🐾 Entities', value: Object.entries(perChunk).map(([k, v]) => `**${k}:** ${v}`).join('\n') },
      { name: '🔴 Redstone', value: Object.entries(redstonePerChunk).map(([k, v]) => `**${k}:** ${v}`).join('\n') },
    );
  return replyEmbed(message, embed);
}

async function cmdLb(message) {
  const top = await repos.getLeaderboard(message.guild.id, 10);
  if (!top.length) return reply(message, 'ℹ️ No level data yet.');
  const lines = top.map((l, i) => `**${i + 1}.** <@${l.userId}> — Level ${l.level} (${l.xp} XP)`);
  return replyEmbed(message, new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🏆 Level Leaderboard').setDescription(lines.join('\n')));
}

async function cmdLink(message, args) {
  const ign = args[0];
  if (!ign || !/^[A-Za-z0-9_]{3,16}$/.test(ign)) {
    return reply(message, `❌ Usage: \`${cfg.prefix}link <minecraft_ign>\``);
  }
  await repos.setIgnLink(message.author.id, message.guild.id, ign);
  return reply(message, `✅ Linked your Discord to Minecraft IGN **${ign}**.`);
}

async function cmdWhoami(message) {
  const link = await repos.getIgnLink(message.author.id, message.guild.id);
  return replyEmbed(message, new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🪪 Who Am I')
    .addFields(
      { name: 'Discord', value: message.author.tag, inline: true },
      { name: 'Linked IGN', value: link?.ign || `_Not linked — use \`${cfg.prefix}link <ign>\`_`, inline: true },
    ));
}

async function cmdPurge(message, args) {
  if (!isBaseStaff(message.member)) return reply(message, '❌ Staff only.');
  const amount = parseInt(args[0], 10);
  if (!Number.isFinite(amount) || amount < 1 || amount > 100) {
    return reply(message, `❌ Usage: \`${cfg.prefix}purge <amount 1-100>\``);
  }
  const deleted = await message.channel.bulkDelete(amount + 1, true).catch(() => null);
  if (!deleted) return reply(message, '❌ Failed to purge (messages may be older than 14 days).');
  const notice = await message.channel.send(`🧹 Purged **${deleted.size - 1}** message(s).`);
  setTimeout(() => notice.delete().catch(() => {}), 5000);
}

async function cmdLock(message) {
  if (!isBaseStaff(message.member)) return reply(message, '❌ Staff only.');
  await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: false }, { reason: `Locked by ${message.author.tag}` });
  return reply(message, `🔒 Locked ${message.channel}.`);
}

async function cmdUnlock(message) {
  if (!isBaseStaff(message.member)) return reply(message, '❌ Staff only.');
  await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: null }, { reason: `Unlocked by ${message.author.tag}` });
  return reply(message, `🔓 Unlocked ${message.channel}.`);
}

async function cmdTimeout(message, args) {
  if (!isBaseStaff(message.member)) return reply(message, '❌ Staff only.');
  const target = await resolveTargetMember(message, args[0]);
  const durationMs = parseDuration(args[1]);
  const reason = args.slice(2).join(' ') || 'No reason provided';
  if (!target) return reply(message, `❌ Usage: \`${cfg.prefix}to <user> <duration> <reason>\``);
  if (!durationMs) return reply(message, '❌ Invalid duration. Try `10m`, `1h`, `2d`.');
  if (!target.moderatable) return reply(message, '❌ I cannot timeout this member — check role hierarchy.');

  await target.timeout(Math.min(durationMs, 2_419_200_000), `${reason} — by ${message.author.tag}`);
  return reply(message, `⏱️ Timed out ${target} for ${args[1]}. **Reason:** ${reason}`);
}

async function cmdRemoveTimeout(message, args) {
  if (!isBaseStaff(message.member)) return reply(message, '❌ Staff only.');
  const target = await resolveTargetMember(message, args[0]);
  const reason = args.slice(1).join(' ') || 'No reason provided';
  if (!target) return reply(message, `❌ Usage: \`${cfg.prefix}rto <user> <reason>\``);

  await target.timeout(null, `${reason} — by ${message.author.tag}`);
  return reply(message, `✅ Removed timeout from ${target}. **Reason:** ${reason}`);
}

const EMOJI_REGEX = /<(a?):(\w+):(\d+)>/g;

async function cmdCopy(message, args) {
  if (!isHighStaff(message.member)) return reply(message, '❌ High Staff permission required.');
  const matches = [...args.join(' ').matchAll(EMOJI_REGEX)];
  if (!matches.length) return reply(message, `❌ Usage: \`${cfg.prefix}copy <emoji(s)>\``);

  const created = [];
  for (const [, animated, name, id] of matches.slice(0, 10)) {
    const url = `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}`;
    try {
      const emoji = await message.guild.emojis.create({ attachment: url, name, reason: `Copied by ${message.author.tag}` });
      created.push(emoji.toString());
    } catch (err) {
      logger.error('[Prefix:copy] Failed:', err);
    }
  }
  return reply(message, created.length ? `✅ Created: ${created.join(' ')}` : '❌ Nothing was copied.');
}

async function cmdStick(message, args) {
  if (!isHighStaff(message.member)) return reply(message, '❌ High Staff permission required.');
  const content = args.join(' ');
  if (!content) return reply(message, `❌ Usage: \`${cfg.prefix}stick <message>\``);

  const sent = await message.channel.send({ embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📌 Pinned Message').setDescription(content).setTimestamp()] });
  await repos.setSticky(message.channel.id, message.guild.id, content, message.author.id, sent.id);
  return reply(message, `📌 Sticky message set in ${message.channel}.`);
}

async function cmdUnstick(message) {
  if (!isHighStaff(message.member)) return reply(message, '❌ High Staff permission required.');
  const sticky = await repos.getSticky(message.channel.id, message.guild.id);
  if (!sticky) return reply(message, 'ℹ️ There is no sticky message in this channel.');
  if (sticky.messageId) {
    const msg = await message.channel.messages.fetch(sticky.messageId).catch(() => null);
    if (msg) await msg.delete().catch(() => {});
  }
  await repos.removeSticky(message.channel.id, message.guild.id);
  return reply(message, '🗑️ Sticky message removed.');
}

async function cmdReset(message) {
  if (!BOT_OWNER_ID || message.author.id !== BOT_OWNER_ID) {
    return reply(message, '❌ Bot owner only.');
  }
  // Safety: clears only in-memory runtime caches (invite cache) —
  // never touches persisted data. Use dedicated reset commands
  // (/invites resetall, /level reset, etc.) for stored data.
  const { cacheAllGuilds } = require('../utils/invite-tracker');
  await cacheAllGuilds(message.client);
  return reply(message, '✅ Runtime caches refreshed (invite cache re-primed). Persisted data was not touched.');
}

const HANDLERS = {
  services: cmdServices,
  sponsorinfo: cmdSponsorInfo,
  sponsorlb: cmdSponsorLb,
  sc: cmdSc,
  stats: cmdStats,
  ah: cmdAh,
  el: cmdEl,
  lb: cmdLb,
  link: cmdLink,
  whoami: cmdWhoami,
  purge: cmdPurge,
  lock: cmdLock,
  unlock: cmdUnlock,
  to: cmdTimeout,
  rto: cmdRemoveTimeout,
  copy: cmdCopy,
  stick: cmdStick,
  unstick: cmdUnstick,
  reset: cmdReset,
};

/** Returns true if the message was recognised and handled as a prefix command. */
async function handle(message, effectivePrefix = cfg.prefix) {
  const withoutPrefix = message.content.slice(effectivePrefix.length).trim();
  const [name, ...args] = withoutPrefix.split(/\s+/);
  const handler = HANDLERS[name?.toLowerCase()];
  if (!handler) return false;

  await handler(message, args);
  return true;
}

module.exports = { handle };

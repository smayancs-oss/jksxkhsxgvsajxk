const { EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const repos       = require('../utils/app-repositories');
const { COLORS } = require('../utils/app-constants');
const { logger } = require('../utils/logger');
const { isModuleEnabled } = require('../utils/effective-config');

/** XP required to reach a given level (progressive curve). */
function xpForLevel(level) {
  return 5 * (level ** 2) + 50 * level + 100;
}

/** Given total XP, returns the level that XP corresponds to. */
function levelForXp(xp) {
  let level = 0;
  while (xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level++;
  }
  return level;
}

/** XP progress within the current level: { current, needed }. */
function progressWithinLevel(xp) {
  let level = 0;
  let remaining = xp;
  while (remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level);
    level++;
  }
  return { level, current: remaining, needed: xpForLevel(level) };
}

async function awardXp(message) {
  if (!cfg.leveling.enabled || !(await isModuleEnabled(message.guild.id, 'leveling'))) return null;
  if (cfg.leveling.ignoredChannelIds.includes(message.channel.id)) return null;

  const userId = message.author.id;
  const guildId = message.guild.id;

  const record = await repos.getLevelRecord(userId, guildId);
  const now = Date.now();
  const cooldownMs = cfg.leveling.cooldownSeconds * 1000;

  if (record && now - (record.lastMessageAt || 0) < cooldownMs) return null;

  const gained = Math.floor(Math.random() * (cfg.leveling.xpMax - cfg.leveling.xpMin + 1)) + cfg.leveling.xpMin;
  const newXp = (record?.xp || 0) + gained;
  const oldLevel = record?.level || 0;
  const newLevel = levelForXp(newXp);

  await repos.upsertLevelRecord(userId, guildId, { xp: newXp, level: newLevel, lastMessageAt: now });

  if (newLevel > oldLevel) {
    await announceLevelUp(message, newLevel);
    await applyLevelRoleRewards(message.member, newLevel);
  }

  return { gained, newXp, newLevel, leveledUp: newLevel > oldLevel };
}

async function announceLevelUp(message, newLevel) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.SUCCESS)
    .setDescription(`🎉 ${message.author} leveled up to **Level ${newLevel}**!`)
    .setTimestamp();

  try {
    const channel = cfg.leveling.levelUpChannelId
      ? await message.guild.channels.fetch(cfg.leveling.levelUpChannelId).catch(() => null)
      : message.channel;
    if (channel) await channel.send({ embeds: [embed] });
  } catch (err) {
    logger.error('[Leveling] Failed to announce level up:', err);
  }
}

async function applyLevelRoleRewards(member, newLevel) {
  const roleId = cfg.leveling.levelRoles[newLevel];
  if (!roleId) return;
  try {
    await member.roles.add(roleId, `Reached level ${newLevel}`);
  } catch (err) {
    logger.error('[Leveling] Failed to apply level role reward:', err);
  }
}

module.exports = { xpForLevel, levelForXp, progressWithinLevel, awardXp };

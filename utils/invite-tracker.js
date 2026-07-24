const { PermissionFlagsBits } = require('discord.js');
const { logger } = require('./logger');

// guildId -> Map<inviteCode, { uses, inviterId }>
const cache = new Map();

async function cacheGuildInvites(guild) {
  if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageGuild)) return; // can't fetch invites without this
  try {
    const invites = await guild.invites.fetch();
    const map = new Map();
    for (const inv of invites.values()) {
      map.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviter?.id ?? null });
    }
    cache.set(guild.id, map);
  } catch (err) {
    logger.debug('[InviteTracker] Failed to cache invites for', guild.id, err.message);
  }
}

async function cacheAllGuilds(client) {
  for (const guild of client.guilds.cache.values()) {
    await cacheGuildInvites(guild);
  }
}

/**
 * Diffs the current invite list against the cached one to determine
 * which invite (and inviter) was used for a new member join.
 * Returns { code, inviterId } or null if it can't be determined
 * (e.g. vanity URL, or the bot lacks Manage Server).
 */
async function resolveUsedInvite(guild) {
  const before = cache.get(guild.id) || new Map();
  let after;
  try {
    after = await guild.invites.fetch();
  } catch {
    return null;
  }

  let used = null;
  for (const inv of after.values()) {
    const prev = before.get(inv.code);
    const prevUses = prev?.uses ?? 0;
    if ((inv.uses ?? 0) > prevUses) {
      used = { code: inv.code, inviterId: inv.inviter?.id ?? null };
      break;
    }
  }

  // Refresh cache regardless of outcome
  const map = new Map();
  for (const inv of after.values()) map.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviter?.id ?? null });
  cache.set(guild.id, map);

  return used;
}

module.exports = { cacheGuildInvites, cacheAllGuilds, resolveUsedInvite };

const cfg = require('../../config');
const { getMemberTier, meetsTier } = require('../../utils/app-permissions');
const { logger } = require('../../utils/logger');

/**
 * Verifies the `x-api-key` header against the shared secret configured for the
 * separated website. This proves the caller is our trusted backend (the website's
 * server-side code), not an arbitrary browser — the website never ships this key
 * to the client.
 */
function requireApiKey(req, res, next) {
  if (!cfg.dashboard.apiKey) {
    logger.error('[Dashboard API] DASHBOARD_API_KEY is not set — refusing all requests.');
    return res.status(503).json({ error: 'Dashboard API is not configured on the bot.' });
  }
  const provided = req.get('x-api-key');
  if (!provided || provided !== cfg.dashboard.apiKey) {
    return res.status(401).json({ error: 'Invalid or missing API key.' });
  }
  next();
}

/**
 * Live-resolves a Discord member's dashboard permission tier for the configured
 * guild. Always re-derived from the guild's actual roles — the website's cached
 * session claim is never trusted for anything more than "who is asking".
 */
async function resolveTier(client, userId) {
  const guildId = cfg.dashboard.guildId;
  if (!guildId) return { tier: 'member', inGuild: false, username: null };

  const guild = client.guilds.cache.get(guildId);
  if (!guild) return { tier: 'member', inGuild: false, username: null };

  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return { tier: 'member', inGuild: false, username: null };

  return {
    tier: getMemberTier(member),
    inGuild: true,
    username: member.user.username,
  };
}

/**
 * Express middleware factory: fetches the live member for `req.body.actingUserId`
 * (or `req.query.actingUserId` for GETs) and rejects the request unless they meet
 * `minTier`. Attaches the resolved member to `req.actingMember`.
 */
function requireLiveTier(client, minTier) {
  return async (req, res, next) => {
    const actingUserId = req.body?.actingUserId || req.query?.actingUserId;
    if (!actingUserId) {
      return res.status(400).json({ error: 'actingUserId is required.' });
    }

    const guildId = cfg.dashboard.guildId;
    const guild = guildId ? client.guilds.cache.get(guildId) : null;
    if (!guild) {
      return res.status(503).json({ error: 'Dashboard guild is not available.' });
    }

    const member = await guild.members.fetch(actingUserId).catch(() => null);
    if (!member) {
      return res.status(403).json({ error: 'You are not a member of the configured server.' });
    }

    if (!meetsTier(member, minTier)) {
      return res.status(403).json({ error: `You need at least "${minTier}" permissions for this action.` });
    }

    req.actingMember = member;
    req.actingTier = getMemberTier(member);
    next();
  };
}

module.exports = { requireApiKey, resolveTier, requireLiveTier };

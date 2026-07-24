const { ActivityType } = require('discord.js');
const { logger }       = require('../utils/logger');
const cfg              = require('../config');
const flowSvc          = require('../services/flow.service');
const { cacheAllGuilds } = require('../utils/invite-tracker');
const giveawaySvc      = require('../services/giveaway.service');
const ticketHubSvc     = require('../services/ticket-hub.service');

module.exports = {
  name: 'ready',
  once: true,

  async execute(client) {
    logger.info(`✅ Logged in as ${client.user.tag}`);
    client.user.setActivity('FarmHub', { type: ActivityType.Watching });

    // Prime the invite cache so joins can be attributed to an inviter
    await cacheAllGuilds(client).catch(err => logger.error('[Ready] Invite cache priming failed:', err));

    // Resume any giveaway timers that were pending when the bot last stopped
    await giveawaySvc.resumeAll(client).catch(err => logger.error('[Ready] Giveaway resume failed:', err));

    // Session cleanup every 30 min
    setInterval(() => {
      flowSvc.cleanupExpiredSessions().catch(err => logger.error('[Ready] Session cleanup:', err));
    }, 30 * 60 * 1000);

    // Activity check cycle every hour
    setInterval(() => {
      const { runActivityCheckCycle } = require('../commands/activitycheck');
      runActivityCheckCycle(client).catch(err => logger.error('[Ready] Activity cycle:', err));
    }, 60 * 60 * 1000);

    // Ticket SLA breach check, on the configured interval
    setInterval(() => {
      ticketHubSvc.checkSlaBreaches(client).catch(err => logger.error('[Ready] SLA breach check:', err));
    }, cfg.tickets.slaCheckIntervalMs);

    logger.info('🕐 Schedulers started.');
  },
};

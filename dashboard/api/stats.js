const express = require('express');

const cfg   = require('../../config');
const repos = require('../../utils/app-repositories');

module.exports = function statsRouter(client) {
  const router = express.Router();

  router.get('/', async (req, res, next) => {
    try {
      const guild = client.guilds.cache.get(cfg.dashboard.guildId);

      const [topCommands, totalCommands, openTickets, pendingSuggestions] = guild
        ? await Promise.all([
          repos.getTopCommands(guild.id, 5),
          repos.getTotalCommandUsage(guild.id),
          repos.ticketStore.findWhere(t => t.guildId === guild.id && t.status !== 'closed'),
          repos.suggestionStore.findWhere(s => s.guildId === guild.id && s.status === 'pending'),
        ])
        : [[], 0, [], []];

      res.json({
        servers: client.guilds.cache.size,
        memberCount: guild?.memberCount ?? null,
        openTickets: openTickets.length,
        pendingSuggestions: pendingSuggestions.length,
        commandsRegistered: client.commands.size,
        commandsRun: totalCommands,
        topCommands,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
};

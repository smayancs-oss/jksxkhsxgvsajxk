const express = require('express');

const cfg   = require('../../config');
const repos = require('../../utils/app-repositories');
const { requireLiveTier } = require('./auth');

module.exports = function suggestionsRouter(client) {
  const router = express.Router();
  router.use(requireLiveTier(client, 'staff'));

  router.get('/', async (req, res, next) => {
    try {
      const guildId = cfg.dashboard.guildId;
      const all = (await repos.suggestionStore.findWhere(s => s.guildId === guildId))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 100);

      const suggestions = await Promise.all(all.map(async s => ({
        ...s,
        votes: await repos.getSuggestionVoteCounts(s.id),
      })));

      res.json({ suggestions });
    } catch (err) {
      next(err);
    }
  });

  return router;
};

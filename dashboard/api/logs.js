const express = require('express');

const cfg   = require('../../config');
const repos = require('../../utils/app-repositories');
const { requireLiveTier } = require('./auth');

module.exports = function logsRouter(client) {
  const router = express.Router();
  router.use(requireLiveTier(client, 'staff'));

  router.get('/', async (req, res, next) => {
    try {
      const logs = await repos.getModLogs(cfg.dashboard.guildId, null, 100);
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  });

  return router;
};

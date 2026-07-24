const express = require('express');

const cfg   = require('../../config');
const repos = require('../../utils/app-repositories');
const { isModuleEnabled } = require('../../utils/effective-config');
const { requireLiveTier } = require('./auth');

module.exports = function configRouter(client) {
  const router = express.Router();
  router.use(requireLiveTier(client, 'staff'));

  router.get('/', async (req, res, next) => {
    try {
      const guildId = cfg.dashboard.guildId;
      const moduleNames = Object.keys(cfg.modules);
      const statuses = await Promise.all(moduleNames.map(name => isModuleEnabled(guildId, name)));
      const modules = Object.fromEntries(moduleNames.map((name, i) => [name, statuses[i]]));

      res.json({
        canEdit: req.actingTier === 'admin',
        modules,
        prefix: await repos.getGuildSetting(guildId, 'prefix', cfg.prefix),
        defaultLanguage: cfg.language.default,
        welcomeEnabled: cfg.welcome.enabled,
        verificationEnabled: cfg.verification.enabled,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/modules/:name', requireLiveTier(client, 'admin'), async (req, res, next) => {
    try {
      const { name } = req.params;
      if (!(name in cfg.modules)) return res.status(400).json({ error: 'Unknown module.' });

      const guildId = cfg.dashboard.guildId;
      const current = await isModuleEnabled(guildId, name);
      const next_ = !current;
      await repos.setGuildSetting(guildId, `modules.${name}`, next_);
      res.json({ name, enabled: next_ });
    } catch (err) {
      next(err);
    }
  });

  return router;
};

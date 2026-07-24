const express = require('express');

const cfg    = require('../config');
const { logger } = require('../utils/logger');
const cors   = require('./api/cors');
const buildApiRouter = require('./api');

/**
 * Starts the bot's internal JSON API for the separated dashboard website
 * (see /website — deployed independently, e.g. on Vercel). This process no
 * longer serves any HTML; it only exposes data the website can't get on its
 * own (live guild/member state, JSON-store data) behind an API key.
 */
function startDashboard(client) {
  if (!cfg.dashboard.enabled) {
    logger.info('[Dashboard API] Disabled via DASHBOARD_ENABLED=false — skipping.');
    return null;
  }
  if (!cfg.dashboard.apiKey) {
    logger.warn('[Dashboard API] DASHBOARD_API_KEY is not set — the API will reject every request until it is.');
  }
  if (!cfg.dashboard.guildId) {
    logger.warn('[Dashboard API] GUILD_ID is not set — the API cannot resolve member roles without it.');
  }
  if (cfg.dashboard.corsOrigins.length === 0) {
    logger.warn('[Dashboard API] DASHBOARD_CORS_ORIGINS is empty — set it to your website\'s URL(s) if it calls this API from the browser.');
  }

  const app = express();
  app.use(cors);
  app.use(express.json());

  // Unauthenticated liveness check for uptime monitors / the website's own health
  // probe — registered before the API-key-gated router so it's never shadowed by it.
  app.get('/health', (req, res) => res.json({ ok: true }));

  app.use('/api', buildApiRouter(client));

  app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    logger.error('[Dashboard API] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  const server = app.listen(cfg.dashboard.port, () => {
    logger.info(`[Dashboard API] Listening on http://localhost:${cfg.dashboard.port}`);
  });

  return { app, server };
}

module.exports = { startDashboard };

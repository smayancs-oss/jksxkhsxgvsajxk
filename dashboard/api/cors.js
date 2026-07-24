const cfg = require('../../config');

/**
 * Restrictive CORS: only the website origin(s) listed in DASHBOARD_CORS_ORIGINS
 * may call this API from a browser. Server-to-server calls (no Origin header,
 * e.g. Next.js route handlers running server-side) are unaffected by CORS entirely
 * and are gated solely by the API key.
 */
function cors(req, res, next) {
  const origin = req.get('origin');
  if (origin && cfg.dashboard.corsOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
}

module.exports = cors;

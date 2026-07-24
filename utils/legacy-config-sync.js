/**
 * commands/payment.js is explicitly excluded from edits (see the comment in
 * utils/db.js) and reads its log-channel destination from a standalone
 * data/config.json file via load('config.json') — a completely separate
 * mechanism from the rest of the bot's require('../config') module.
 *
 * Now that every feature's log channel is consolidated into cfg.logging,
 * this helper pushes the admin log channel into that legacy file so
 * payment.js keeps posting to the same place as everything else, without
 * touching a line of payment.js.
 */
const { load, save } = require('./db');
const { logger }     = require('./logger');

function syncPaymentLogChannel(explicitChannelId = null) {
  const cfg = require('../config'); // required lazily to avoid a require cycle with config.js
  try {
    const data = load('config.json');
    data.paymentLogChannel = explicitChannelId ?? cfg.logging.modLogChannelId;
    save('config.json', data);
  } catch (err) {
    logger.warn('[LegacyConfigSync] Failed to sync payment log channel:', err);
  }
}

module.exports = { syncPaymentLogChannel };

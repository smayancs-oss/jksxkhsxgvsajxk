require('dotenv').config();

const fs   = require('fs');
const path = require('path');
const {
  Client, Collection, GatewayIntentBits, Partials,
} = require('discord.js');

const cfg             = require('./config');
const { logger }      = require('./utils/logger');
const setupErrors     = require('./utils/error-handler');

// ── Ensure runtime directories exist ─────────────────────────
for (const dir of ['data', 'logs', 'transcripts']) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// ── Keep payment.js's separate on-disk config in sync with the
//    consolidated admin log channel (payment.js itself is never edited) ──
require('./utils/legacy-config-sync').syncPaymentLogChannel();

// ── Create client ─────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates, // required for /play etc. to read member.voice.channel
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.DirectMessageReactions,
  ],
  partials: [
    Partials.Channel,   // required for DMs
    Partials.Message,   // required for reaction events on uncached messages
    Partials.Reaction,  // required for messageReactionAdd/Remove
  ],
});

setupErrors(client);

// ── Load commands ─────────────────────────────────────────────
client.commands = new Collection();

const cmdDir   = path.join(__dirname, 'commands');
const cmdFiles = fs.readdirSync(cmdDir).filter(f => f.endsWith('.js') && !f.startsWith('_'));

for (const file of cmdFiles) {
  try {
    const cmd = require(path.join(cmdDir, file));
    if (cmd.data && cmd.execute) {
      client.commands.set(cmd.data.name, cmd);
      logger.info(`[Commands] Loaded: ${cmd.data.name}`);
    } else {
      logger.warn(`[Commands] Skipped ${file} — missing data or execute`);
    }
  } catch (err) {
    logger.error(`[Commands] Failed to load ${file}:`, err);
  }
}

// ── Load events ───────────────────────────────────────────────
const evtDir   = path.join(__dirname, 'events');
const evtFiles = fs.readdirSync(evtDir).filter(f => f.endsWith('.js'));

for (const file of evtFiles) {
  try {
    const event = require(path.join(evtDir, file));
    const fn    = (...args) => event.execute(...args, client);
    event.once ? client.once(event.name, fn) : client.on(event.name, fn);
    logger.info(`[Events] Registered: ${event.name}`);
  } catch (err) {
    logger.error(`[Events] Failed to load ${file}:`, err);
  }
}

// ── Restore active payment polls after restart ────────────────
client.once('ready', async () => {
  try {
    const { load }        = require('./utils/db');
    const { startPolling } = require('./commands/payment');
    const payments         = load('payments.json');
    let   restored         = 0;

    for (const [buildId, entry] of Object.entries(payments)) {
      if (!entry.complete) {
        startPolling(buildId, client);
        restored++;
      }
    }

    if (restored > 0) logger.info(`[Payment] Restored ${restored} active poll(s) after restart.`);
  } catch (err) {
    logger.error('[Payment] Failed to restore polls:', err);
  }
});

// ── Web dashboard ──────────────────────────────────────────────
client.once('ready', () => {
  try {
    const { startDashboard } = require('./dashboard/server');
    startDashboard(client);
  } catch (err) {
    logger.error('[Dashboard] Failed to start:', err);
  }
});

// ── Login ─────────────────────────────────────────────────────
client.login(cfg.bot.token).catch(err => {
  logger.error('[Login] Failed to connect to Discord:', err);
  process.exit(1);
});

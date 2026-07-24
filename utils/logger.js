const { createWriteStream, mkdirSync } = require('fs');
const { join }                          = require('path');

const LOG_DIR = join(process.cwd(), 'logs');
mkdirSync(LOG_DIR, { recursive: true });

const logStream = createWriteStream(join(LOG_DIR, 'bot.log'), { flags: 'a' });

function serialize(a) {
  if (a instanceof Error) {
    // Error properties (.message, .stack, .code) are non-enumerable —
    // JSON.stringify always produces "{}". Serialize them explicitly.
    return [a.stack || a.message, a.code ? `(code: ${a.code})` : ''].filter(Boolean).join(' ');
  }
  if (typeof a === 'object' && a !== null) {
    try { return JSON.stringify(a); } catch { return String(a); }
  }
  return String(a);
}

function _write(level, ...args) {
  const line = `[${new Date().toISOString()}] [${level}] ${args.map(serialize).join(' ')}\n`;
  process.stdout.write(line);
  logStream.write(line);
}

const logger = {
  info:  (...a) => _write('INFO',  ...a),
  warn:  (...a) => _write('WARN',  ...a),
  error: (...a) => _write('ERROR', ...a),
  debug: (...a) => { if (process.env.DEBUG === 'true') _write('DEBUG', ...a); },
};

/**
 * Log an interaction error with context about which command / button failed.
 */
function logInteractionError(interaction, err) {
  const who  = interaction.user?.tag ?? 'unknown';
  const what = interaction.customId ?? interaction.commandName ?? 'unknown';
  logger.error(`Interaction error [${what}] by ${who}:`, err);
}

module.exports = { logger, logInteractionError };

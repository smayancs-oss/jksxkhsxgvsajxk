const { logger } = require('./logger');

function setupErrorHandler(client) {
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection:', reason);
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception:', err);
  });

  if (client) {
    client.on('error', (err) => {
      logger.error('Discord client error:', err);
    });
    client.on('warn', (msg) => {
      logger.warn('Discord client warning:', msg);
    });
    client.on('debug', (msg) => {
      if (process.env.DEBUG === 'true') logger.debug('[Discord]', msg);
    });
  }
}

module.exports = setupErrorHandler;

const express = require('express');

const { requireApiKey } = require('./auth');

module.exports = function buildApiRouter(client) {
  const router = express.Router();

  router.use(requireApiKey);

  router.use('/members', require('./members')(client));
  router.use('/stats', require('./stats')(client));
  router.use('/tickets', require('./tickets')(client));
  router.use('/suggestions', require('./suggestions')(client));
  router.use('/logs', require('./logs')(client));
  router.use('/config', require('./config')(client));

  return router;
};

const express = require('express');

const { resolveTier } = require('./auth');

module.exports = function membersRouter(client) {
  const router = express.Router();

  // Called by the website right after a successful Discord OAuth login to
  // determine what the user is allowed to see/do. Never trust a tier the
  // website hands back to us later — this is the source of truth.
  router.get('/:userId/tier', async (req, res, next) => {
    try {
      const result = await resolveTier(client, req.params.userId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
};

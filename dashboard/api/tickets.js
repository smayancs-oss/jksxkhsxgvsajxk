const express = require('express');

const cfg       = require('../../config');
const repos     = require('../../utils/app-repositories');
const ticketHub = require('../../services/ticket-hub.service');
const { requireLiveTier } = require('./auth');

module.exports = function ticketsRouter(client) {
  const router = express.Router();
  router.use(requireLiveTier(client, 'staff'));

  router.get('/', async (req, res, next) => {
    try {
      const guildId = cfg.dashboard.guildId;
      const all = (await repos.ticketStore.findWhere(t => t.guildId === guildId))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 100);
      res.json({ tickets: all });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const ticket = await repos.ticketStore.findById(req.params.id);
      if (!ticket || ticket.guildId !== cfg.dashboard.guildId) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }
      const logs = await repos.getTicketLogs(ticket.id);
      res.json({ ticket, logs });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/close', async (req, res, next) => {
    try {
      const ticket = await repos.ticketStore.findById(req.params.id);
      if (!ticket || ticket.guildId !== cfg.dashboard.guildId) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }

      const guild = client.guilds.cache.get(cfg.dashboard.guildId);
      const channel = await guild.channels.fetch(ticket.channelId).catch(() => null);

      if (!channel) {
        const updated = await repos.ticketStore.update(ticket.id, {
          status: 'closed', closedAt: new Date().toISOString(), closedById: req.actingMember.id,
        });
        return res.json({ ticket: updated });
      }

      // Reuse the same close pathway as the /ticket close command, adapted for a web-originated action.
      const fakeInteraction = {
        reply: async () => {}, guild, channel,
        user: { id: req.actingMember.id, tag: req.actingMember.user.tag },
      };
      await ticketHub.close(fakeInteraction, ticket, `Closed via dashboard by ${req.actingMember.user.tag}`);
      const updated = await repos.ticketStore.findById(ticket.id);
      res.json({ ticket: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/reopen', async (req, res, next) => {
    try {
      const ticket = await repos.ticketStore.findById(req.params.id);
      if (!ticket || ticket.guildId !== cfg.dashboard.guildId) {
        return res.status(404).json({ error: 'Ticket not found.' });
      }

      const guild = client.guilds.cache.get(cfg.dashboard.guildId);
      const channel = await guild.channels.fetch(ticket.channelId).catch(() => null);
      if (!channel) {
        return res.status(400).json({ error: 'Cannot reopen — the ticket channel no longer exists.' });
      }

      const fakeInteraction = {
        reply: async () => {}, guild, channel,
        user: { id: req.actingMember.id, tag: req.actingMember.user.tag },
      };
      await ticketHub.reopen(fakeInteraction, ticket);
      const updated = await repos.ticketStore.findById(ticket.id);
      res.json({ ticket: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
};

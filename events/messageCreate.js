const { ChannelType, EmbedBuilder } = require('discord.js');
const flowSvc         = require('../services/flow.service');
const reviewSvc       = require('../services/review.service');
const repos           = require('../utils/app-repositories');
const { isBaseStaff } = require('../utils/app-permissions');
const { COLORS }      = require('../utils/app-constants');
const { logger }      = require('../utils/logger');
const cfg             = require('../config');
const levelingSvc     = require('../services/leveling.service');
const giveawaySvc     = require('../services/giveaway.service');
const ticketHubSvc    = require('../services/ticket-hub.service');
const prefixRouter    = require('../handlers/prefix.handler');

// Per-channel cooldown so sticky messages aren't re-posted on every single
// message in an active channel (avoids rate limits + spam-deleting).
const stickyCooldowns = new Map();
const STICKY_COOLDOWN_MS = 5_000;

module.exports = {
  name: 'messageCreate',
  async execute(message, client) {
    if (message.author.bot) return;

    // ── Prefix commands (guild only) ──────────────────────────
    const effectivePrefix = message.guild
      ? await repos.getGuildSetting(message.guild.id, 'prefix', cfg.prefix)
      : cfg.prefix;

    if (message.guild && message.content.startsWith(effectivePrefix)) {
      const handled = await prefixRouter.handle(message, effectivePrefix).catch(err => {
        logger.error('[MessageCreate] Prefix command error:', err);
        return false;
      });
      if (handled) return;
    }

    // ── DM: application flow + extra-info responses ──────────
    if (message.channel.type === ChannelType.DM) {
      // Extra-info session takes priority if active
      const extraHandled = await reviewSvc.processExtraInfoReply(message, client).catch(err => {
        logger.error('[MessageCreate] Extra info error:', err); return false;
      });
      if (extraHandled) return;

      // Application flow
      await flowSvc.processMessage(message, client).catch(err => {
        logger.error('[MessageCreate] Flow error:', err);
      });
      return;
    }

    // ── Guild: AFK detection ──────────────────────────────────
    if (message.guild) {
      // Leveling XP (skip prefix commands, already handled above)
      if (!message.content.startsWith(effectivePrefix)) {
        levelingSvc.awardXp(message).catch(err => logger.error('[MessageCreate] XP award error:', err));
      }

      // Message-based giveaway entry counting
      giveawaySvc.recordMessageForActiveGiveaways(message).catch(err => logger.error('[MessageCreate] Giveaway message-count error:', err));

      // Ticket lifecycle — bump last-activity, and flip waiting_for_user -> in_progress
      // if the ticket's opener is the one replying.
      (async () => {
        const ticket = await repos.ticketStore.findOneWhere(t => t.channelId === message.channel.id && t.guildId === message.guild.id && t.status !== 'closed');
        if (ticket) await ticketHubSvc.touchActivity(ticket, message.author.id);
      })().catch(err => logger.error('[MessageCreate] Ticket activity tracking error:', err));

      // Ping protection — delete messages from non-staff pinging a protected user/role
      if (!isBaseStaff(message.member) && (message.mentions.users.size || message.mentions.roles.size)) {
        const mentionedIds = [...message.mentions.users.keys(), ...message.mentions.roles.keys()];
        for (const id of mentionedIds) {
          const protectedEntry = await repos.isPingProtected(id, message.guild.id).catch(() => false);
          if (protectedEntry) {
            await message.delete().catch(() => {});
            message.channel.send({ content: `⚠️ ${message.author}, that user/role is protected from pings.` })
              .then(m => setTimeout(() => m.delete().catch(() => {}), 6000))
              .catch(() => {});
            return;
          }
        }
      }

      const afk = await repos.getAfk(message.author.id, message.guild.id).catch(() => null);
      if (afk) {
        await repos.removeAfk(message.author.id, message.guild.id);
        message.reply(`👋 Welcome back **${message.author.username}**! AFK removed.`)
          .then(m => setTimeout(() => m.delete().catch(() => {}), 5000))
          .catch(() => {});
      }

      // Mentioned someone AFK?
      for (const mentioned of message.mentions.users.values()) {
        if (mentioned.id === message.author.id) continue;
        const mentionedAfk = await repos.getAfk(mentioned.id, message.guild.id).catch(() => null);
        if (mentionedAfk) {
          message.reply(`💤 **${mentioned.username}** is AFK: ${mentionedAfk.reason}`).catch(() => {});
        }
      }

      // ── Sticky message repost ────────────────────────────────
      const sticky = await repos.getSticky(message.channel.id, message.guild.id).catch(() => null);
      if (sticky) {
        const key  = message.channel.id;
        const last = stickyCooldowns.get(key) || 0;
        if (Date.now() - last > STICKY_COOLDOWN_MS) {
          stickyCooldowns.set(key, Date.now());
          try {
            if (sticky.messageId) {
              const old = await message.channel.messages.fetch(sticky.messageId).catch(() => null);
              if (old) await old.delete().catch(() => {});
            }
            const sent = await message.channel.send({
              embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📌 Pinned Message').setDescription(sticky.content).setTimestamp()],
            });
            await repos.updateStickyMessageId(sticky.id, sent.id);
          } catch (err) {
            logger.error('[Sticky] Failed to repost:', err);
          }
        }
      }
    }
  },
};

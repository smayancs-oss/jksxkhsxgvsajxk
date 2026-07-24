const cfg    = require('../config');
const { logger } = require('../utils/logger');
const { resolveUsedInvite } = require('../utils/invite-tracker');
const { incrementInviteCount } = require('../utils/app-repositories');
const { buildWelcomeEmbed } = require('../services/welcome.service');
const raidDetectionSvc = require('../services/raid-detection.service');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member, client) {
    const { quarantined } = await raidDetectionSvc.handleJoin(member, client).catch(err => {
      logger.error('[guildMemberAdd] Raid detection failed:', err);
      return { quarantined: false };
    });

    // Skip auto-role and the welcome message for anyone just auto-quarantined
    // — their roles were already stripped, so re-adding the autorole (or
    // welcoming them in) would defeat the point of quarantining them.
    if (!quarantined) {
      // Legacy single autoRole (backward compat) + the newer multi-role list
      const roleIds = [
        ...(cfg.roles.autoRole ? [cfg.roles.autoRole] : []),
        ...(cfg.autorole?.roleIds || []),
      ];
      for (const roleId of [...new Set(roleIds)]) {
        const role = member.guild.roles.cache.get(roleId);
        if (role) {
          await member.roles.add(role).catch(err =>
            logger.error(`[guildMemberAdd] Auto-role failed for ${member.user.tag}:`, err),
          );
        }
      }

      // Welcome message
      if (cfg.welcome.enabled && await isModuleEnabled(member.guild.id, 'welcome') && cfg.welcome.channelId) {
        try {
          const channel = await member.guild.channels.fetch(cfg.welcome.channelId);
          if (channel) await channel.send({ embeds: [buildWelcomeEmbed(cfg.welcome, member, member.guild)] });
        } catch (err) {
          logger.error('[guildMemberAdd] Welcome message failed:', err);
        }
      }
      if (cfg.welcome.dmMessage) {
        await member.send(cfg.welcome.dmMessage.replace(/{server}/g, member.guild.name)).catch(() => {
          logger.debug(`[guildMemberAdd] Could not DM welcome message to ${member.user.tag} (DMs closed).`);
        });
      }
    }

    // Attribute the join to whichever invite was used, for /invites tracking —
    // done regardless of quarantine status, since knowing who invited a
    // suspicious account is exactly the kind of thing staff need to investigate.
    try {
      const used = await resolveUsedInvite(member.guild);
      if (used?.inviterId) await incrementInviteCount(used.inviterId, member.guild.id);
    } catch (err) {
      logger.debug('[guildMemberAdd] Invite attribution failed:', err.message);
    }
  },
};

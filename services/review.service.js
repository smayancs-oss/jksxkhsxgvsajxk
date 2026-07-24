const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');

const cfg                      = require('../config');
const { getModLogChannel, getGeneralLogChannel } = require('../utils/effective-config');
const repos                    = require('../utils/app-repositories');
const { CID, COLORS } = require('../utils/app-constants');
const { buildReviewEmbed, buildStatusDMEmbed, buildStageDMEmbed,
        buildRequestInfoDMEmbed } = require('../utils/app-embeds');
const transcriptService        = require('./transcript.service');
const { logger }               = require('../utils/logger');

class ReviewService {
  // ── Utility: refresh the review embed on an existing message ──

  async _refreshReviewEmbed(application, client) {
    try {
      if (!application.reviewMessageId || !application.reviewChannelId) return;
      const guild   = await client.guilds.fetch(application.guildId);
      const channel = await guild.channels.fetch(application.reviewChannelId);
      const msg     = await channel.messages.fetch(application.reviewMessageId);
      const type    = cfg.applications.applicationTypes.find(t => t.id === application.applicationTypeId);
      const decided = application.status === 'accepted' || application.status === 'denied';

      const embed = buildReviewEmbed(application, type);

      if (decided) {
        await msg.edit({ embeds: [embed], components: [] });
      } else {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(CID.ACCEPT(application.id)).setLabel('✅ Accept').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(CID.DENY(application.id)).setLabel('❌ Deny').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(CID.REQUEST_INFO(application.id)).setLabel('❓ Request Info').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(CID.STAGE_SELECT(application.id)).setLabel('📊 Stage').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(CID.VIEW_HISTORY(application.id)).setLabel('📜 History').setStyle(ButtonStyle.Secondary),
        );
        await msg.edit({ embeds: [embed], components: [row] });
      }
    } catch (err) {
      logger.warn('[ReviewService] Failed to refresh embed:', err);
    }
  }

  // ── Accept ─────────────────────────────────────────────────

  async accept(applicationId, reviewer, reason, client) {
    const app = await repos.applicationStore.findById(applicationId);
    if (!app || app.status === 'accepted' || app.status === 'denied') return null;

    const updated = await repos.applicationStore.update(applicationId, {
      status:           'accepted',
      acceptDenyReason: reason,
      reviewerId:       reviewer.id,
      reviewerUsername: reviewer.user?.tag ?? reviewer.username,
      reviewedAt:       new Date().toISOString(),
    });

    // Assign roles
    try {
      const type   = cfg.applications.applicationTypes.find(t => t.id === app.applicationTypeId);
      const guild  = await client.guilds.fetch(app.guildId);
      const member = await guild.members.fetch(app.userId).catch(() => null);
      if (member && type?.acceptedRoleIds?.length) {
        await member.roles.add(type.acceptedRoleIds.filter(id => id));
      }
    } catch (err) {
      logger.warn('[ReviewService] Role assignment failed:', err);
    }

    // DM applicant
    await this._dmApplicant(updated, reviewer, true, client);

    // Transcript
    await this._postTranscript(updated, client);

    await this._refreshReviewEmbed(updated, client);
    return updated;
  }

  // ── Deny ───────────────────────────────────────────────────

  async deny(applicationId, reviewer, reason, client) {
    const app = await repos.applicationStore.findById(applicationId);
    if (!app || app.status === 'accepted' || app.status === 'denied') return null;

    const updated = await repos.applicationStore.update(applicationId, {
      status:           'denied',
      acceptDenyReason: reason,
      reviewerId:       reviewer.id,
      reviewerUsername: reviewer.user?.tag ?? reviewer.username,
      reviewedAt:       new Date().toISOString(),
    });

    // Assign denied role if configured
    try {
      const type  = cfg.applications.applicationTypes.find(t => t.id === app.applicationTypeId);
      if (type?.deniedRoleId) {
        const guild  = await client.guilds.fetch(app.guildId);
        const member = await guild.members.fetch(app.userId).catch(() => null);
        if (member) await member.roles.add(type.deniedRoleId);
      }
    } catch { /* ignore */ }

    await this._dmApplicant(updated, reviewer, false, client);
    await this._postTranscript(updated, client);
    await this._refreshReviewEmbed(updated, client);
    return updated;
  }

  // ── Stage update ───────────────────────────────────────────

  async updateStage(applicationId, stage, reviewer, client) {
    const app = await repos.applicationStore.findById(applicationId);
    if (!app) return null;

    const updated = await repos.applicationStore.update(applicationId, {
      currentStage:     stage,
      status:           'under_review',
      reviewerId:       reviewer.id,
      reviewerUsername: reviewer.user?.tag ?? reviewer.username,
    });

    // DM applicant about stage change
    try {
      const type  = cfg.applications.applicationTypes.find(t => t.id === app.applicationTypeId);
      const guild = await client.guilds.fetch(app.guildId);
      const user  = await client.users.fetch(app.userId);
      await user.send({ embeds: [buildStageDMEmbed(updated, type, stage, guild.name)] });
    } catch { /* ignore */ }

    await this._refreshReviewEmbed(updated, client);
    return updated;
  }

  // ── Request extra info ─────────────────────────────────────

  async requestInfo(applicationId, reviewer, question, client) {
    const app = await repos.applicationStore.findById(applicationId);
    if (!app) return null;

    // Create extra-info DM session
    await repos.extraInfoSessionStore.deleteWhere(s => s.applicationId === applicationId);
    const session = await repos.createExtraInfoSession({
      userId:        app.userId,
      applicationId,
      question,
      reviewerId:    reviewer.id,
      answeredAt:    null,
      answer:        null,
      expiresAt:     new Date(Date.now() + cfg.applications.extraInfoTimeoutMs).toISOString(),
    });

    // DM applicant
    try {
      const user = await client.users.fetch(app.userId);
      await user.send({ embeds: [buildRequestInfoDMEmbed(question, applicationId)] });
    } catch (err) {
      logger.warn('[ReviewService] Failed to DM applicant for extra info:', err);
    }

    await repos.applicationStore.update(applicationId, { status: 'awaiting_info' });
    await this._refreshReviewEmbed(
      await repos.applicationStore.findById(applicationId),
      client,
    );
    return session;
  }

  // ── Process extra-info DM reply ────────────────────────────

  async processExtraInfoReply(message, client) {
    const session = await repos.getExtraInfoSession(message.author.id);
    if (!session) return false;

    if (new Date(session.expiresAt) < new Date()) {
      await repos.deleteExtraInfoSession(session.id);
      await message.reply('⏰ The extra info request has expired.');
      return true;
    }

    const text = message.content.trim();

    if (text.toLowerCase() === 'cancel') {
      await repos.deleteExtraInfoSession(session.id);
      await message.reply('❌ Extra info skipped.');
      return true;
    }

    // Attach response to application
    const app = await repos.applicationStore.findById(session.applicationId);
    if (!app) {
      await repos.deleteExtraInfoSession(session.id);
      return true;
    }

    const responses = [
      ...(app.extraInfoResponses ?? []),
      { question: session.question, answer: text, answeredAt: new Date().toISOString() },
    ];

    const updated = await repos.applicationStore.update(session.applicationId, {
      extraInfoResponses: responses,
      status:             'under_review',
    });

    await repos.deleteExtraInfoSession(session.id);
    await message.reply('✅ Your response has been recorded. Reviewers have been notified.');
    await this._refreshReviewEmbed(updated, client);

    // Notify review channel
    try {
      const guild   = await client.guilds.fetch(updated.guildId);
      const channel = await guild.channels.fetch(cfg.applications.reviewChannelId);
      if (channel) {
        await channel.send({
          embeds: [
            new EmbedBuilder()
              .setColor(COLORS.SUCCESS)
              .setDescription(`📬 **${updated.username}** has responded to the extra info request for application \`${updated.id}\`.`),
          ],
        });
      }
    } catch { /* ignore */ }

    return true;
  }

  // ── Private helpers ────────────────────────────────────────

  async _dmApplicant(application, reviewer, accepted, client) {
    try {
      const type  = cfg.applications.applicationTypes.find(t => t.id === application.applicationTypeId);
      const guild = await client.guilds.fetch(application.guildId);
      const user  = await client.users.fetch(application.userId);
      await user.send({ embeds: [buildStatusDMEmbed(application, type, guild.name, accepted)] });
    } catch (err) {
      logger.warn('[ReviewService] Failed to DM applicant:', err);
    }
  }

  async _postTranscript(application, client) {
    try {
      const type       = cfg.applications.applicationTypes.find(t => t.id === application.applicationTypeId);
      const filePath   = await transcriptService.generateApplicationTranscript(application, type);
      const logChannel = await getModLogChannel(application.guildId);
      if (!logChannel) return;

      const guild   = await client.guilds.fetch(application.guildId);
      const channel = await guild.channels.fetch(logChannel);
      if (!channel) return;

      const attach = new AttachmentBuilder(filePath, { name: `${application.id}.html` });
      const embed  = new EmbedBuilder()
        .setColor(application.status === 'accepted' ? COLORS.SUCCESS : COLORS.DANGER)
        .setTitle(`📄 Application Transcript — ${application.username}`)
        .addFields(
          { name: 'Type',     value: type?.name ?? application.applicationTypeId, inline: true },
          { name: 'Decision', value: application.status.toUpperCase(),            inline: true },
          { name: 'ID',       value: `\`${application.id}\``,                    inline: true },
        ).setTimestamp();

      await channel.send({ embeds: [embed], files: [attach] });
    } catch (err) {
      logger.warn('[ReviewService] Transcript post failed:', err);
    }
  }
}

module.exports = new ReviewService();

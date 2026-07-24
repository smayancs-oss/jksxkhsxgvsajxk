const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const cfg                    = require('../config');
const repos                  = require('../utils/app-repositories');
const { validateAnswer }     = require('../utils/validators');
const { CID, COLORS }        = require('../utils/app-constants');
const { buildQuestionDMEmbed, buildSubmitSummaryEmbed } = require('../utils/app-embeds');
const { logger }             = require('../utils/logger');
const { isModuleEnabled }    = require('../utils/effective-config');

class FlowService {
  // ── Start ──────────────────────────────────────────────────

  async startFlow(user, applicationTypeId, guildId, replyChannel) {
    const existing = await repos.sessionStore.findOneWhere(
      s => s.userId === user.id && s.guildId === guildId && !s.completed,
    );
    if (existing) {
      return replyChannel.send({
        content: `<@${user.id}> ⚠️ You already have an active application session. Reply \`cancel\` in our DMs to cancel it first.`,
        allowedMentions: { users: [user.id] },
      });
    }

    const type = cfg.applications.applicationTypes.find(t => t.id === applicationTypeId);
    if (!type) return replyChannel.send('❌ Unknown application type.');

    // Cooldown + open-application checks
    if (await repos.isDenialCooldownActive(user.id, applicationTypeId)) {
      const days = cfg.applications.denialCooldownDays ?? 7;
      return replyChannel.send({ content: `❌ You must wait **${days} days** after a denial before reapplying.`, allowedMentions: { users: [] } });
    }
    if (await repos.hasOpenApplication(user.id, applicationTypeId)) {
      return replyChannel.send({ content: '❌ You already have an open application of that type.', allowedMentions: { users: [] } });
    }

    const session = await repos.createSession({
      userId:               user.id,
      guildId,
      applicationTypeId,
      currentQuestionIndex: 0,
      answers:              [],
      awaitingConfirmation: false,
      completed:            false,
      expiresAt:            new Date(Date.now() + cfg.applications.sessionTimeoutMs).toISOString(),
    });

    const intro = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`📋 ${type.name}`)
      .setDescription(
        `Hi **${user.username}**!\n\n` +
        `You are starting a **${type.name}** application.\n\n` +
        `• Answer each question in this DM.\n` +
        `• Type \`back\` to revisit the previous question.\n` +
        `• Type \`cancel\` at any time to cancel.\n\n` +
        `**${type.questions.length} question(s) total.**`,
      );

    try {
      await user.send({ embeds: [intro] });
      await this._sendQuestion(user, type, type.questions[0], 0, type.questions.length, session);

      await replyChannel.send({
        content: `✅ <@${user.id}> Check your DMs to complete your ${type.name}!`,
        allowedMentions: { users: [user.id] },
      });
    } catch {
      await repos.sessionStore.delete(session.id);
      await replyChannel.send({
        content: `❌ <@${user.id}> I couldn't DM you. Please enable DMs from server members and try again.`,
        allowedMentions: { users: [user.id] },
      });
    }
  }

  // ── Process incoming DM ────────────────────────────────────

  async processMessage(message, client) {
    const session = await repos.sessionStore.findOneWhere(
      s => s.userId === message.author.id && !s.completed,
    );
    if (!session) return false;

    // Timeout check
    if (new Date(session.expiresAt) < new Date()) {
      await repos.sessionStore.update(session.id, { completed: true });
      await message.reply('⏰ Your session timed out. Please start a new application.');
      return true;
    }

    const text = message.content.trim();

    // Awaiting confirmation — ignore text, prompt buttons
    if (session.awaitingConfirmation) {
      await message.reply('↑ Please use the **buttons** above to submit or cancel.');
      return true;
    }

    // cancel
    if (text.toLowerCase() === 'cancel') {
      await repos.sessionStore.update(session.id, { completed: true });
      await message.reply('❌ Application cancelled. You can start a new one at any time.');
      return true;
    }

    const type      = cfg.applications.applicationTypes.find(t => t.id === session.applicationTypeId);
    const questions = type?.questions ?? [];

    // back
    if (text.toLowerCase() === 'back') {
      if (session.currentQuestionIndex === 0) {
        await message.reply("You're already on the first question.");
        return true;
      }
      const newIdx = session.currentQuestionIndex - 1;
      await repos.sessionStore.update(session.id, {
        currentQuestionIndex: newIdx,
        expiresAt: new Date(Date.now() + cfg.applications.sessionTimeoutMs).toISOString(),
      });
      await message.reply('↩️ Going back…');
      await this._sendQuestion(message.author, type, questions[newIdx], newIdx, questions.length, session);
      return true;
    }

    const q   = questions[session.currentQuestionIndex];
    if (!q)   return false;

    // Validate
    const err = validateAnswer(text, q.required !== false);
    if (err) {
      await message.reply(`⚠️ ${err}`);
      return true;
    }

    // Save answer
    const newAnswers = [
      ...session.answers.filter(a => a.questionId !== q.id),
      { questionId: q.id, questionText: q.text, answer: text },
    ];
    const newIdx = session.currentQuestionIndex + 1;

    await repos.sessionStore.update(session.id, {
      answers:              newAnswers,
      currentQuestionIndex: newIdx,
      expiresAt:            new Date(Date.now() + cfg.applications.sessionTimeoutMs).toISOString(),
    });

    // All questions answered → confirmation step
    if (newIdx >= questions.length) {
      await this._sendConfirmation(message.author, { ...session, answers: newAnswers }, type);
    } else {
      await this._sendQuestion(message.author, type, questions[newIdx], newIdx, questions.length, session);
    }
    return true;
  }

  // ── Confirm submit ────────────────────────────────────────

  async confirmSubmission(sessionId, client) {
    const session = await repos.sessionStore.findById(sessionId);
    if (!session || session.completed) return null;

    await repos.sessionStore.update(sessionId, { completed: true });
    return this._submitApplication(session, client);
  }

  async cancelConfirmation(sessionId, client) {
    const session = await repos.sessionStore.findById(sessionId);
    if (!session) return;
    await repos.sessionStore.update(sessionId, { completed: true });
    try {
      const user = await client.users.fetch(session.userId);
      await user.send({ embeds: [
        new EmbedBuilder().setColor(COLORS.DANGER).setDescription('❌ Application cancelled.'),
      ] });
    } catch { /* ignore */ }
  }

  // ── Session cleanup ────────────────────────────────────────

  async cleanupExpiredSessions() {
    const count = await repos.sessionStore.deleteWhere(s =>
      !s.completed && new Date(s.expiresAt) < new Date(),
    );
    if (count > 0) logger.info(`[FlowService] Cleaned up ${count} expired session(s).`);
  }

  // ── Private helpers ────────────────────────────────────────

  async _sendQuestion(user, type, question, index, total) {
    await user.send({ embeds: [buildQuestionDMEmbed(question, index, total)] });
  }

  async _sendConfirmation(user, session, type) {
    const embed = buildSubmitSummaryEmbed(session.answers, type.questions, user.username);
    const row   = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(CID.CONFIRM_SUBMIT(session.id)).setLabel('✅ Submit').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(CID.CANCEL_SUBMIT(session.id)).setLabel('❌ Cancel').setStyle(ButtonStyle.Danger),
    );
    await repos.sessionStore.update(session.id, { awaitingConfirmation: true });
    await user.send({ embeds: [embed], components: [row] });
  }

  async _submitApplication(session, client) {
    const type  = cfg.applications.applicationTypes.find(t => t.id === session.applicationTypeId);
    let username = 'Unknown';
    try {
      const u = await client.users.fetch(session.userId);
      username = u.username;
    } catch { /* ignore */ }

    const application = await repos.createApplication({
      userId:            session.userId,
      username,
      guildId:           session.guildId,
      applicationTypeId: session.applicationTypeId,
      answers:           session.answers,
      status:            'pending',
      currentStage:      'Submitted',
      extraInfoResponses: [],
      reviewerId:        null,
      reviewerUsername:  null,
      reviewedAt:        null,
      acceptDenyReason:  null,
    });

    // DM applicant
    try {
      const user = await client.users.fetch(session.userId);
      await user.send({ embeds: [
        new EmbedBuilder()
          .setColor(COLORS.SUCCESS)
          .setTitle('✅ Application Submitted!')
          .setDescription(
            `Your **${type?.name ?? session.applicationTypeId}** application has been submitted.\n\n` +
            `**ID:** \`${application.id}\`\n\nYou will be notified once it has been reviewed.`,
          ).setTimestamp(),
      ] });
    } catch { /* ignore */ }

    // Post to review channel
    await this._postToReviewChannel(application, type, client);

    // Automatic AI review, if enabled for this application type
    if (type?.aiEnabled && await isModuleEnabled(application.guildId, 'ai')) {
      this._runAutoAIReview(application, client).catch(err => logger.error('[Flow] Auto AI review failed:', err));
    }

    return application;
  }

  async _runAutoAIReview(application, client) {
    const aiSvc = require('./ai.service');
    if (!aiSvc.isConfigured() || !application.answers?.length) return;

    const result = await aiSvc.reviewApplication(application.answers);
    await repos.createAIReview({
      applicationId: application.id, guildId: application.guildId, requestedById: null,
      score: result.score, recommendation: result.recommendation, summary: result.summary,
      strengths: result.strengths, concerns: result.concerns,
    });

    try {
      const guild   = await client.guilds.fetch(application.guildId);
      const channel = await guild.channels.fetch(cfg.applications.reviewChannelId);
      if (!channel) return;
      const recoColor = { accept: COLORS.SUCCESS, deny: COLORS.DANGER, interview: COLORS.WARNING }[result.recommendation] || COLORS.PRIMARY;
      await channel.send({
        embeds: [new EmbedBuilder().setColor(recoColor).setTitle(`🤖 Auto AI Review — ${application.username}`)
          .addFields(
            { name: 'Score', value: `${result.score}/100`, inline: true },
            { name: 'Recommendation', value: result.recommendation, inline: true },
            { name: 'Summary', value: result.summary },
          ).setFooter({ text: `Application ID: ${application.id}` }).setTimestamp()],
      });
    } catch (err) {
      logger.error('[Flow] Failed to post auto AI review:', err);
    }
  }

  async _postToReviewChannel(application, type, client) {
    const { buildReviewEmbed } = require('../utils/app-embeds');
    const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

    try {
      const guild   = await client.guilds.fetch(application.guildId);
      const channel = await guild.channels.fetch(cfg.applications.reviewChannelId);
      if (!channel) return;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(CID.ACCEPT(application.id)).setLabel('✅ Accept').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(CID.DENY(application.id)).setLabel('❌ Deny').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(CID.REQUEST_INFO(application.id)).setLabel('❓ Request Info').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(CID.STAGE_SELECT(application.id)).setLabel('📊 Stage').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(CID.VIEW_HISTORY(application.id)).setLabel('📜 History').setStyle(ButtonStyle.Secondary),
      );

      const msg = await channel.send({
        embeds:     [buildReviewEmbed(application, type)],
        components: [row],
      });

      // Store message ref on application
      await repos.applicationStore.update(application.id, {
        reviewMessageId: msg.id,
        reviewChannelId: channel.id,
      });
    } catch (err) {
      logger.error('[FlowService] Failed to post review embed:', err);
    }
  }
}

module.exports = new FlowService();

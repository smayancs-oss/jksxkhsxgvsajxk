const {
  ModalBuilder, ActionRowBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, EmbedBuilder,
} = require('discord.js');

const cfg          = require('../config');
const repos        = require('../utils/app-repositories');
const reviewSvc    = require('../services/review.service');
const flowSvc      = require('../services/flow.service');
const { isReviewer }              = require('../utils/app-permissions');
const { BUILT_IN_STAGES, COLORS }   = require('../utils/app-constants');
const { buildHistoryEmbed } = require('../utils/app-embeds');

async function handle(interaction, client) {
  const id = interaction.customId;

  // ── Confirm submit ──────────────────────────────────────────
  if (id.startsWith('at:confirm_submit:')) {
    const sessionId = id.split(':')[2];
    const app       = await flowSvc.confirmSubmission(sessionId, client);
    if (!app) return interaction.update({ content: '❌ Session expired or already submitted.', components: [] });
    return interaction.update({
      embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setDescription('✅ Submitted! You will be notified once reviewed.')],
      components: [],
    });
  }

  // ── Cancel submit ───────────────────────────────────────────
  if (id.startsWith('at:cancel_submit:')) {
    const sessionId = id.split(':')[2];
    await flowSvc.cancelConfirmation(sessionId, client);
    return interaction.update({
      embeds: [new EmbedBuilder().setColor(COLORS.DANGER).setDescription('❌ Application cancelled.')],
      components: [],
    });
  }

  // ── Reviewer-only below ─────────────────────────────────────
  if (!isReviewer(interaction.member)) {
    return interaction.reply({ content: '❌ You are not a reviewer.', ephemeral: true });
  }

  // ── Accept button ───────────────────────────────────────────
  if (id.startsWith('at:accept:')) {
    const appId = id.split(':')[2];
    const modal = new ModalBuilder().setCustomId(`at:m_accept:${appId}`).setTitle('Accept Application')
      .addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('reason').setLabel('Reason (optional)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500),
      ));
    return interaction.showModal(modal);
  }

  // ── Deny button ─────────────────────────────────────────────
  if (id.startsWith('at:deny:')) {
    const appId = id.split(':')[2];
    const modal = new ModalBuilder().setCustomId(`at:m_deny:${appId}`).setTitle('Deny Application')
      .addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('reason').setLabel('Reason for denial').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(500),
      ));
    return interaction.showModal(modal);
  }

  // ── Request Info button ─────────────────────────────────────
  if (id.startsWith('at:req_info:')) {
    const appId = id.split(':')[2];
    const modal = new ModalBuilder().setCustomId(`at:m_req_info:${appId}`).setTitle('Request More Information')
      .addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('question').setLabel('What information do you need?').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(500),
      ));
    return interaction.showModal(modal);
  }

  // ── Stage select button — show select menu ──────────────────
  if (id.startsWith('at:stage:')) {
    const appId   = id.split(':')[2];
    const options = BUILT_IN_STAGES.map(s => ({ label: s, value: s }));
    const row     = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`at:stage_sel:${appId}`)
        .setPlaceholder('Select new stage…')
        .addOptions(options),
    );
    return interaction.reply({ content: 'Select the new stage:', components: [row], ephemeral: true });
  }

  // ── Stage selected ──────────────────────────────────────────
  if (id.startsWith('at:stage_sel:')) {
    const appId = id.split(':')[2];
    const stage = interaction.values[0];
    await reviewSvc.updateStage(appId, stage, interaction.member, client);
    return interaction.update({ content: `✅ Stage updated to **${stage}**.`, components: [] });
  }

  // ── History button ──────────────────────────────────────────
  if (id.startsWith('at:history:')) {
    const appId       = id.split(':')[2];
    const application = await repos.applicationStore.findById(appId);
    if (!application) return interaction.reply({ content: '❌ Application not found.', ephemeral: true });

    const [applications, strikes, loas] = await Promise.all([
      repos.applicationStore.findWhere(a => a.userId === application.userId && a.guildId === application.guildId),
      repos.getAllStrikes(application.userId, application.guildId),
      repos.loaStore.findWhere(l => l.userId === application.userId && l.guildId === application.guildId),
    ]);

    const targetUser = await client.users.fetch(application.userId).catch(() => ({ username: application.username }));
    const typeMap    = new Map(cfg.applications.applicationTypes.map(t => [t.id, t]));

    return interaction.reply({
      embeds:   [buildHistoryEmbed(targetUser, { applications, strikes, loas, typeMap })],
      ephemeral: true,
    });
  }
}

module.exports = { handle };

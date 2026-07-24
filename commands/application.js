const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const cfg          = require('../config');
const repos        = require('../utils/app-repositories');
const reviewSvc    = require('../services/review.service');
const { isReviewer } = require('../utils/app-permissions');
const { buildReviewEmbed, buildHistoryEmbed, statusEmoji } = require('../utils/app-embeds');
const { BUILT_IN_STAGES, COLORS } = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');
const { chunk, encodePayload, decodePayload, ts } = require('../utils/helpers');

const PAGE = 5;

module.exports = {
  meta: { category: 'Staff Tools', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('application')
    .setDescription('Manage staff applications')

    .addSubcommand(s => s.setName('view').setDescription('View a specific application')
      .addStringOption(o => o.setName('id').setDescription('Application ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('search').setDescription('Search applications')
      .addStringOption(o => o.setName('username').setDescription('Filter by username'))
      .addStringOption(o => o.setName('status').setDescription('Filter by status')
        .addChoices(
          { name: 'Pending',        value: 'pending'        },
          { name: 'Under Review',   value: 'under_review'   },
          { name: 'Awaiting Info',  value: 'awaiting_info'  },
          { name: 'Accepted',       value: 'accepted'       },
          { name: 'Denied',         value: 'denied'         },
        ))
      .addStringOption(o => o.setName('type').setDescription('Filter by type')
        .addChoices(...cfg.applications.applicationTypes.map(t => ({ name: t.name, value: t.id })))))

    .addSubcommand(s => s.setName('accept').setDescription('Accept an application')
      .addStringOption(o => o.setName('id').setDescription('Application ID').setRequired(true).setAutocomplete(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason')))

    .addSubcommand(s => s.setName('deny').setDescription('Deny an application')
      .addStringOption(o => o.setName('id').setDescription('Application ID').setRequired(true).setAutocomplete(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))

    .addSubcommand(s => s.setName('stage').setDescription('Update application stage')
      .addStringOption(o => o.setName('id').setDescription('Application ID').setRequired(true).setAutocomplete(true))
      .addStringOption(o => o.setName('stage').setDescription('New stage').setRequired(true)
        .addChoices(...BUILT_IN_STAGES.map(s => ({ name: s, value: s })))))

    .addSubcommand(s => s.setName('history').setDescription('View a user\'s application history')
      .addUserOption(o => o.setName('user').setDescription('Target user').setRequired(true)))

    .addSubcommand(s => s.setName('rate').setDescription('Have AI analyze and score an application')
      .addStringOption(o => o.setName('id').setDescription('Application ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('checkai').setDescription('Enable/disable automatic AI review for an application type')
      .addStringOption(o => o.setName('type').setDescription('Application type').setRequired(true)
        .addChoices(...cfg.applications.applicationTypes.map(t => ({ name: t.name, value: t.id }))))
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable AI auto-review for this type').setRequired(true))),

  async execute(interaction, client) {
    // Autocomplete
    if (interaction.isAutocomplete()) {
      const focused = interaction.options.getFocused();
      const apps    = await repos.applicationStore.findWhere(a =>
        a.guildId === interaction.guildId &&
        (a.status === 'pending' || a.status === 'under_review' || a.status === 'awaiting_info' ||
         a.username?.toLowerCase().includes(focused.toLowerCase()) || a.id.startsWith(focused)),
      );
      return interaction.respond(
        apps.slice(0, 25).map(a => ({
          name:  `${a.username} — ${a.applicationTypeId} (${a.status}) [${a.id.slice(0, 8)}]`,
          value: a.id,
        })),
      );
    }

    if (!isReviewer(interaction.member)) {
      return interaction.reply({ content: '❌ Reviewer permission required.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();

    // ── view ────────────────────────────────────────────────
    if (sub === 'view') {
      const appId = interaction.options.getString('id');
      const app   = await repos.applicationStore.findById(appId);
      if (!app) return interaction.reply({ content: '❌ Application not found.', ephemeral: true });
      const type  = cfg.applications.applicationTypes.find(t => t.id === app.applicationTypeId);
      return interaction.reply({ embeds: [buildReviewEmbed(app, type)], ephemeral: true });
    }

    // ── search ──────────────────────────────────────────────
    if (sub === 'search') {
      const username = interaction.options.getString('username') ?? '';
      const status   = interaction.options.getString('status')   ?? '';
      const typeId   = interaction.options.getString('type')     ?? '';

      await interaction.deferReply({ ephemeral: true });

      const results = await repos.applicationStore.findWhere(a =>
        a.guildId === interaction.guildId &&
        (!username || a.username?.toLowerCase().includes(username.toLowerCase())) &&
        (!status   || a.status === status) &&
        (!typeId   || a.applicationTypeId === typeId),
      );

      if (!results.length) return interaction.editReply({ content: '📭 No applications found.' });

      const pages   = chunk(results, PAGE);
      const filters = encodePayload({ username, status, typeId });
      return this._sendSearchPage(interaction, pages, 0, filters, results.length);
    }

    // ── accept ──────────────────────────────────────────────
    if (sub === 'accept') {
      const appId  = interaction.options.getString('id');
      const reason = interaction.options.getString('reason') ?? 'No reason provided';
      await interaction.deferReply({ ephemeral: true });
      const app = await reviewSvc.accept(appId, interaction.member, reason, client);
      if (!app) return interaction.editReply('❌ Not found or already decided.');
      return interaction.editReply(`✅ Accepted \`${appId}\`.`);
    }

    // ── deny ────────────────────────────────────────────────
    if (sub === 'deny') {
      const appId  = interaction.options.getString('id');
      const reason = interaction.options.getString('reason');
      await interaction.deferReply({ ephemeral: true });
      const app = await reviewSvc.deny(appId, interaction.member, reason, client);
      if (!app) return interaction.editReply('❌ Not found or already decided.');
      return interaction.editReply(`✅ Denied \`${appId}\`.`);
    }

    // ── stage ───────────────────────────────────────────────
    if (sub === 'stage') {
      const appId = interaction.options.getString('id');
      const stage = interaction.options.getString('stage');
      await interaction.deferReply({ ephemeral: true });
      const app = await reviewSvc.updateStage(appId, stage, interaction.member, client);
      if (!app) return interaction.editReply('❌ Application not found.');
      return interaction.editReply(`✅ Stage updated to **${stage}**.`);
    }

    // ── history ─────────────────────────────────────────────
    if (sub === 'history') {
      const target = interaction.options.getUser('user');
      await interaction.deferReply({ ephemeral: true });

      const [applications, strikes, loas] = await Promise.all([
        repos.applicationStore.findWhere(a => a.userId === target.id && a.guildId === interaction.guildId),
        repos.getAllStrikes(target.id, interaction.guildId),
        repos.loaStore.findWhere(l => l.userId === target.id && l.guildId === interaction.guildId),
      ]);

      const typeMap = new Map(cfg.applications.applicationTypes.map(t => [t.id, t]));
      return interaction.editReply({
        embeds: [buildHistoryEmbed(target, { applications, strikes, loas, typeMap })],
      });
    }

    // ── rate (AI) ───────────────────────────────────────────
    if (sub === 'rate') {
      if (!(await isModuleEnabled(interaction.guildId, 'ai'))) {
        return interaction.reply({ content: '❌ AI features are currently disabled on this server.', ephemeral: true });
      }
      const aiSvc = require('../services/ai.service');
      if (!aiSvc.isConfigured()) {
        return interaction.reply({ content: '❌ AI review is not configured — set `GEMINI_API_KEY` in the bot\'s environment.', ephemeral: true });
      }

      const appId = interaction.options.getString('id');
      const app   = await repos.applicationStore.findById(appId);
      if (!app) return interaction.reply({ content: '❌ Application not found.', ephemeral: true });
      if (!app.answers?.length) return interaction.reply({ content: '❌ This application has no recorded answers to analyze.', ephemeral: true });

      await interaction.deferReply({ ephemeral: true });

      let result;
      try {
        result = await aiSvc.reviewApplication(app.answers);
      } catch (err) {
        return interaction.editReply(`❌ AI review failed: ${err.message}`);
      }

      await repos.createAIReview({
        applicationId: app.id, guildId: interaction.guildId, requestedById: interaction.user.id,
        score: result.score, recommendation: result.recommendation, summary: result.summary,
        strengths: result.strengths, concerns: result.concerns,
      });

      const recoColor = { accept: COLORS.SUCCESS, deny: COLORS.DANGER, interview: COLORS.WARNING }[result.recommendation] || COLORS.PRIMARY;
      const embed = new EmbedBuilder()
        .setColor(recoColor)
        .setTitle(`🤖 AI Review — ${app.username}`)
        .addFields(
          { name: 'Score', value: `${result.score}/100`, inline: true },
          { name: 'Recommendation', value: result.recommendation, inline: true },
          { name: 'Summary', value: result.summary },
          { name: 'Strengths', value: (result.strengths || []).map(s => `• ${s}`).join('\n') || '_None noted_' },
          { name: 'Concerns', value: (result.concerns || []).map(s => `• ${s}`).join('\n') || '_None noted_' },
        )
        .setFooter({ text: 'AI-generated — use your own judgement alongside this.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // ── checkai (toggle auto-review per type) ────────────────
    if (sub === 'checkai') {
      const typeId  = interaction.options.getString('type');
      const enabled = interaction.options.getBoolean('enabled');
      const type    = cfg.applications.applicationTypes.find(t => t.id === typeId);
      if (!type) return interaction.reply({ content: '❌ Unknown application type.', ephemeral: true });

      type.aiEnabled = enabled;
      return interaction.reply({ content: `✅ AI auto-review for **${type.name}** is now **${enabled ? 'enabled' : 'disabled'}**.`, ephemeral: true });
    }
  },

  async handleButton(interaction) {
    if (!interaction.customId.startsWith('app:search:')) return;
    const parts   = interaction.customId.split(':');
    const page    = parseInt(parts[2], 10);
    const filters = decodePayload(parts[3] ?? '');
    await interaction.deferUpdate();
    const results = await repos.applicationStore.findWhere(a =>
      a.guildId === interaction.guildId &&
      (!filters.username || a.username?.toLowerCase().includes(filters.username.toLowerCase())) &&
      (!filters.status   || a.status === filters.status) &&
      (!filters.typeId   || a.applicationTypeId === filters.typeId),
    );
    const pages   = chunk(results, PAGE);
    const encoded = encodePayload(filters);
    return this._sendSearchPage(interaction, pages, page, encoded, results.length, true);
  },

  async _sendSearchPage(interaction, pages, pageNum, filters, total, isUpdate = false) {
    const page   = pages[pageNum] ?? [];
    const fields = page.map(a => ({
      name:  `${statusEmoji(a.status)} ${a.username} — ${a.applicationTypeId}`,
      value: `Status: **${a.status}** | ${ts(a.appliedAt)} | \`${a.id}\``,
    }));

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY).setTitle('🔍 Application Search')
      .setDescription(`**${total}** result(s) — page ${pageNum + 1}/${pages.length}`)
      .addFields(fields);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`app:search:${pageNum - 1}:${filters}`).setLabel('◀ Prev').setStyle(ButtonStyle.Secondary).setDisabled(pageNum === 0),
      new ButtonBuilder().setCustomId(`app:search:${pageNum + 1}:${filters}`).setLabel('Next ▶').setStyle(ButtonStyle.Secondary).setDisabled(pageNum >= pages.length - 1),
    );

    const payload = { embeds: [embed], components: [row] };
    if (isUpdate) return interaction.editReply(payload);
    return interaction.editReply(payload);
  },
};

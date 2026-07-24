const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');

const repos            = require('../utils/app-repositories');
const { buildLoaEmbed } = require('../utils/app-embeds');
const { parseDate, datesOverlap } = require('../utils/validators');
const { chunk, isStaff }           = require('../utils/helpers');
const { COLORS }                  = require('../utils/app-constants');
const { logger }                  = require('../utils/logger');

const PAGE         = 5;
const MAX_LOA_DAYS = 90;

module.exports = {
  meta: { category: 'Staff Tools', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('loa')
    .setDescription('Leave of Absence management')

    .addSubcommand(s => s.setName('request').setDescription('Submit a LOA request')
      .addStringOption(o => o.setName('start_date').setDescription('Start date (YYYY-MM-DD)').setRequired(true))
      .addStringOption(o => o.setName('end_date').setDescription('End date (YYYY-MM-DD)').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason for LOA').setRequired(true)))

    .addSubcommand(s => s.setName('list').setDescription('List LOA requests')
      .addUserOption(o => o.setName('user').setDescription('Filter by user')))

    .addSubcommand(s => s.setName('cancel').setDescription('Cancel your pending LOA')
      .addStringOption(o => o.setName('id').setDescription('LOA ID').setRequired(true))),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    // ── request ──────────────────────────────────────────────
    if (sub === 'request') {
      const startStr = interaction.options.getString('start_date');
      const endStr   = interaction.options.getString('end_date');
      const reason   = interaction.options.getString('reason');

      const startDate = parseDate(startStr);
      const endDate   = parseDate(endStr);
      if (!startDate) return interaction.reply({ content: '❌ Invalid start date. Use YYYY-MM-DD.', ephemeral: true });
      if (!endDate)   return interaction.reply({ content: '❌ Invalid end date. Use YYYY-MM-DD.', ephemeral: true });

      const today = new Date(); today.setUTCHours(0, 0, 0, 0);
      if (startDate < today)    return interaction.reply({ content: '❌ Start date cannot be in the past.', ephemeral: true });
      if (endDate <= startDate) return interaction.reply({ content: '❌ End date must be after start date.', ephemeral: true });

      const days = Math.ceil((endDate - startDate) / 86_400_000);
      if (days > MAX_LOA_DAYS) return interaction.reply({ content: `❌ LOA cannot exceed ${MAX_LOA_DAYS} days.`, ephemeral: true });

      // Overlap check
      const existing = await repos.loaStore.findWhere(l =>
        l.userId === interaction.user.id && l.guildId === interaction.guildId &&
        (l.status === 'pending' || l.status === 'approved'),
      );
      for (const ex of existing) {
        const exStart = parseDate(ex.startDate);
        const exEnd   = parseDate(ex.endDate);
        if (exStart && exEnd && datesOverlap(startDate, endDate, exStart, exEnd)) {
          return interaction.reply({
            content: `❌ You have a conflicting ${ex.status} LOA (${ex.startDate} → ${ex.endDate}, ID: \`${ex.id}\`).`,
            ephemeral: true,
          });
        }
      }

      const loa = await repos.createLoa({
        userId:    interaction.user.id,
        username:  interaction.user.username,
        guildId:   interaction.guildId,
        startDate: startStr,
        endDate:   endStr,
        reason,
      });

      const embed = buildLoaEmbed(loa, 'pending');
      const row   = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`loa:approve:${loa.id}`).setLabel('✅ Approve').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`loa:deny:${loa.id}`).setLabel('❌ Deny').setStyle(ButtonStyle.Danger),
      );

      try {
        const cfg     = require('../config');
        const channel = await interaction.guild.channels.fetch(cfg.loa.channelId);
        const msg     = await channel.send({ embeds: [embed], components: [row] });
        await repos.loaStore.update(loa.id, { loaMessageId: msg.id });
      } catch (err) { logger.warn('[LOA] Failed to post:', err); }

      return interaction.reply({ content: `✅ LOA submitted (ID: \`${loa.id}\`).`, ephemeral: true });
    }

    // ── list ─────────────────────────────────────────────────
    if (sub === 'list') {
      const target = interaction.options.getUser('user');
      await interaction.deferReply({ ephemeral: true });

      const loas = await repos.loaStore.findWhere(l =>
        l.guildId === interaction.guildId && (!target || l.userId === target.id),
      );
      if (!loas.length) return interaction.editReply({ content: '📭 No LOAs found.' });

      const pages = chunk(loas, PAGE);
      return this._sendLoaPage(interaction, pages, 0, target?.id ?? 'all', loas.length);
    }

    // ── cancel ────────────────────────────────────────────────
    if (sub === 'cancel') {
      const loaId = interaction.options.getString('id');
      const loa   = await repos.loaStore.findOneWhere(l => l.id === loaId && l.userId === interaction.user.id);
      if (!loa)               return interaction.reply({ content: '❌ LOA not found or not yours.', ephemeral: true });
      if (loa.status !== 'pending') return interaction.reply({ content: '❌ Only pending LOAs can be cancelled.', ephemeral: true });

      await repos.loaStore.update(loaId, { status: 'cancelled' });
      return interaction.reply({ content: `✅ LOA \`${loaId}\` cancelled.`, ephemeral: true });
    }
  },

  async handleButton(interaction, client) {
    const id = interaction.customId;

    // Pagination
    if (id.startsWith('loa:page:')) {
      const parts  = id.split(':');
      const userId = parts[2];
      const page   = parseInt(parts[3], 10);
      const loas   = await repos.loaStore.findWhere(l =>
        l.guildId === interaction.guildId && (userId === 'all' || l.userId === userId),
      );
      await interaction.deferUpdate();
      return this._sendLoaPage(interaction, chunk(loas, PAGE), page, userId, loas.length, true);
    }

    // Approve
    if (id.startsWith('loa:approve:')) {
      if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
      const loaId  = id.split(':')[2];
      const loa    = await repos.loaStore.findById(loaId);
      if (!loa || loa.status !== 'pending') return interaction.reply({ content: '❌ LOA not found or already decided.', ephemeral: true });

      const updated = await repos.loaStore.update(loaId, {
        status:           'approved',
        reviewerId:       interaction.user.id,
        reviewerUsername: interaction.user.tag,
        reviewedAt:       new Date().toISOString(),
      });

      await interaction.update({ embeds: [buildLoaEmbed(updated, 'approved')], components: [] });

      try {
        const user = await client.users.fetch(loa.userId);
        await user.send({ embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS)
          .setTitle('✅ LOA Approved')
          .setDescription(`Your LOA request (${loa.startDate} → ${loa.endDate}) has been **approved**.`).setTimestamp()] });
      } catch { /* ignore */ }
      return;
    }

    // Deny — open modal for reason
    if (id.startsWith('loa:deny:')) {
      if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
      const loaId = id.split(':')[2];
      const modal = new ModalBuilder().setCustomId(`loa:deny_m:${loaId}`).setTitle('Deny LOA Request')
        .addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('reason').setLabel('Reason for denial').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(300),
        ));
      return interaction.showModal(modal);
    }
  },

  async handleModal(interaction, client) {
    const id = interaction.customId;
    if (!id.startsWith('loa:deny_m:')) return;

    const loaId  = id.split(':')[2];
    const reason = interaction.fields.getTextInputValue('reason').trim();
    const loa    = await repos.loaStore.findById(loaId);
    if (!loa || loa.status !== 'pending') return interaction.reply({ content: '❌ LOA not found or already decided.', ephemeral: true });

    const updated = await repos.loaStore.update(loaId, {
      status:           'denied',
      denyReason:       reason,
      reviewerId:       interaction.user.id,
      reviewerUsername: interaction.user.tag,
      reviewedAt:       new Date().toISOString(),
    });

    await interaction.update({ embeds: [buildLoaEmbed(updated, 'denied')], components: [] });

    try {
      const user = await client.users.fetch(loa.userId);
      await user.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
        .setTitle('❌ LOA Denied')
        .setDescription(`Your LOA request (${loa.startDate} → ${loa.endDate}) was **denied**.\n\n**Reason:** ${reason}`).setTimestamp()] });
    } catch { /* ignore */ }
  },

  async _sendLoaPage(interaction, pages, pageNum, userId, total, isUpdate = false) {
    const page   = pages[pageNum] ?? [];
    const fields = page.map(l => ({
      name:  `${l.username} — ${l.startDate} → ${l.endDate}`,
      value: `Status: **${l.status}** | ID: \`${l.id}\`${l.denyReason ? `\nDenial: ${l.denyReason}` : ''}`,
    }));

    const embed = new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🏖️ LOA Requests')
      .setDescription(`**${total}** total — page ${pageNum + 1}/${pages.length}`)
      .addFields(fields);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`loa:page:${userId}:${pageNum - 1}`).setLabel('◀ Prev').setStyle(ButtonStyle.Secondary).setDisabled(pageNum === 0),
      new ButtonBuilder().setCustomId(`loa:page:${userId}:${pageNum + 1}`).setLabel('Next ▶').setStyle(ButtonStyle.Secondary).setDisabled(pageNum >= pages.length - 1),
    );

    const payload = { embeds: [embed], components: [row] };
    if (isUpdate) return interaction.editReply(payload);
    return interaction.editReply(payload);
  },
};

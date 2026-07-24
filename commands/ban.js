const {
  SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const { isHighStaff, canModerate } = require('../utils/app-permissions');
const { recordModAction }  = require('../utils/mod-log');
const { COLORS }           = require('../utils/app-constants');
const { encodePayload, decodePayload } = require('../utils/helpers');
const { logger }           = require('../utils/logger');

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName('target').setDescription('Member to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the ban').setRequired(true))
    .addIntegerOption(o => o.setName('delete_days').setDescription('Delete messages from the last N days (0-7)').setMinValue(0).setMaxValue(7)),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }

    const target      = interaction.options.getUser('target');
    const reason      = interaction.options.getString('reason');
    const deleteDays  = interaction.options.getInteger('delete_days') ?? 0;

    if (target.id === interaction.user.id) return interaction.reply({ content: '❌ You cannot ban yourself.', ephemeral: true });
    if (target.id === interaction.client.user.id) return interaction.reply({ content: '❌ Nice try.', ephemeral: true });

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (member && !member.bannable) {
      return interaction.reply({ content: '❌ I cannot ban this member — check role hierarchy.', ephemeral: true });
    }
    if (member && !canModerate(interaction.member, member)) {
      return interaction.reply({ content: '❌ You cannot ban a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    const payload = encodePayload({ targetId: target.id, reason, deleteDays });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`ban:confirm:${payload}`).setLabel('🔨 Confirm Ban').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('ban:cancel').setLabel('✖ Cancel').setStyle(ButtonStyle.Secondary),
    );

    return interaction.reply({
      ephemeral: true,
      embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
        .setTitle('⚠️ Confirm Ban')
        .setDescription(`Ban **${target.tag}**?\n**Reason:** ${reason}\n**Delete messages:** last ${deleteDays} day(s)`)
        .setFooter({ text: 'Expires in 30 seconds.' })],
      components: [row],
    });
  },

  async handleButton(interaction) {
    const id = interaction.customId;
    if (id === 'ban:cancel') return interaction.update({ content: '✖ Cancelled.', embeds: [], components: [] });

    if (id.startsWith('ban:confirm:')) {
      if (!isHighStaff(interaction.member)) return interaction.update({ content: '❌ High Staff permission required.', components: [] });

      const { targetId, reason, deleteDays } = decodePayload(id.replace('ban:confirm:', ''));

      const targetMemberNow = await interaction.guild.members.fetch(targetId).catch(() => null);
      if (targetMemberNow && !canModerate(interaction.member, targetMemberNow)) {
        return interaction.update({ content: '❌ You cannot ban a staff member who outranks or matches your own staff rank.', embeds: [], components: [] });
      }

      await interaction.deferUpdate();

      try {
        const target = await interaction.client.users.fetch(targetId);
        try { await target.send(`🔨 You have been banned from **${interaction.guild.name}**.\n**Reason:** ${reason}`); } catch { /* DMs closed */ }

        await interaction.guild.members.ban(targetId, { deleteMessageSeconds: deleteDays * 86_400, reason: `${reason} — by ${interaction.user.tag}` });
        await recordModAction(interaction, { action: 'Ban', target, reason, extra: { 'Delete Days': String(deleteDays) } });

        return interaction.editReply({ content: `✅ Banned **${target.tag}**.`, embeds: [], components: [] });
      } catch (err) {
        logger.error('[Ban] Failed:', err);
        return interaction.editReply({ content: `❌ Failed to ban: ${err.message}`, components: [] });
      }
    }
  },
};

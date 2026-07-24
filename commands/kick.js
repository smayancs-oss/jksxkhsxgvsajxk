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
    .setName('kick')
    .setDescription('Kick a member from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName('target').setDescription('Member to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the kick').setRequired(true)),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const reason = interaction.options.getString('reason');

    if (target.id === interaction.user.id) return interaction.reply({ content: '❌ You cannot kick yourself.', ephemeral: true });

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });
    if (!member.kickable) return interaction.reply({ content: '❌ I cannot kick this member — check role hierarchy.', ephemeral: true });
    if (!canModerate(interaction.member, member)) {
      return interaction.reply({ content: '❌ You cannot kick a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    const payload = encodePayload({ targetId: target.id, reason });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`kick:confirm:${payload}`).setLabel('👢 Confirm Kick').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('kick:cancel').setLabel('✖ Cancel').setStyle(ButtonStyle.Secondary),
    );

    return interaction.reply({
      ephemeral: true,
      embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
        .setTitle('⚠️ Confirm Kick')
        .setDescription(`Kick **${target.tag}**?\n**Reason:** ${reason}`)
        .setFooter({ text: 'Expires in 30 seconds.' })],
      components: [row],
    });
  },

  async handleButton(interaction) {
    const id = interaction.customId;
    if (id === 'kick:cancel') return interaction.update({ content: '✖ Cancelled.', embeds: [], components: [] });

    if (id.startsWith('kick:confirm:')) {
      if (!isHighStaff(interaction.member)) return interaction.update({ content: '❌ High Staff permission required.', components: [] });

      const { targetId, reason } = decodePayload(id.replace('kick:confirm:', ''));
      await interaction.deferUpdate();

      try {
        const member = await interaction.guild.members.fetch(targetId).catch(() => null);
        if (!member) return interaction.editReply({ content: '❌ Member is no longer in this server.', components: [] });
        if (!canModerate(interaction.member, member)) {
          return interaction.editReply({ content: '❌ You cannot kick a staff member who outranks or matches your own staff rank.', components: [] });
        }

        try { await member.send(`👢 You have been kicked from **${interaction.guild.name}**.\n**Reason:** ${reason}`); } catch { /* DMs closed */ }

        await member.kick(`${reason} — by ${interaction.user.tag}`);
        await recordModAction(interaction, { action: 'Kick', target: member.user, reason });

        return interaction.editReply({ content: `✅ Kicked **${member.user.tag}**.`, embeds: [], components: [] });
      } catch (err) {
        logger.error('[Kick] Failed:', err);
        return interaction.editReply({ content: `❌ Failed to kick: ${err.message}`, components: [] });
      }
    }
  },
};

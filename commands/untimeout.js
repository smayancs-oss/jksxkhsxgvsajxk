const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isBaseStaff, canModerate } = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('Remove an active timeout from a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Member to remove timeout from').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason')),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });
    if (!canModerate(interaction.member, member)) {
      return interaction.reply({ content: '❌ You cannot manage a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    if (!member.communicationDisabledUntilTimestamp || member.communicationDisabledUntilTimestamp < Date.now()) {
      return interaction.reply({ content: `ℹ️ ${target} does not have an active timeout.`, ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await member.timeout(null, `${reason} — by ${interaction.user.tag}`);
    } catch (err) {
      return interaction.editReply(`❌ Failed to remove timeout: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Timeout Removed', target, reason });

    return interaction.editReply(`✅ Removed timeout from ${target}. **Reason:** ${reason}`);
  },
};

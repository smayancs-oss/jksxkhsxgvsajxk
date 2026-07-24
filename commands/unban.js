const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isHighStaff }     = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user by ID')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption(o => o.setName('user_id').setDescription('User ID to unban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for unbanning')),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }

    const userId = interaction.options.getString('user_id').trim();
    const reason = interaction.options.getString('reason') || 'No reason provided';

    if (!/^\d{17,20}$/.test(userId)) {
      return interaction.reply({ content: '❌ That doesn\'t look like a valid user ID.', ephemeral: true });
    }

    const bans = await interaction.guild.bans.fetch();
    const banEntry = bans.get(userId);
    if (!banEntry) return interaction.reply({ content: 'ℹ️ That user is not currently banned.', ephemeral: true });

    await interaction.deferReply({ ephemeral: true });

    try {
      await interaction.guild.members.unban(userId, `${reason} — by ${interaction.user.tag}`);
    } catch (err) {
      return interaction.editReply(`❌ Failed to unban: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Unban', target: banEntry.user, reason });

    return interaction.editReply(`✅ Unbanned **${banEntry.user.tag}**.`);
  },
};

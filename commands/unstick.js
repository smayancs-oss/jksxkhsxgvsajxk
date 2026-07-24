const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const repos            = require('../utils/app-repositories');
const { isHighStaff }  = require('../utils/app-permissions');

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('unstick')
    .setDescription('Remove the sticky message from this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }

    const sticky = await repos.getSticky(interaction.channel.id, interaction.guildId);
    if (!sticky) return interaction.reply({ content: 'ℹ️ There is no sticky message in this channel.', ephemeral: true });

    await interaction.deferReply({ ephemeral: true });

    if (sticky.messageId) {
      const msg = await interaction.channel.messages.fetch(sticky.messageId).catch(() => null);
      if (msg) await msg.delete().catch(() => {});
    }
    await repos.removeSticky(interaction.channel.id, interaction.guildId);

    return interaction.editReply('🗑️ Sticky message removed.');
  },
};

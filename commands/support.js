const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('support')
    .setDescription('Get a link to the support server'),

  async execute(interaction) {
    if (!cfg.links.supportServerInvite) {
      return interaction.reply({ content: 'ℹ️ No support server has been configured. Please open a support ticket instead.', ephemeral: true });
    }

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🆘 Support Server')
        .setDescription(`[Click here to join](${cfg.links.supportServerInvite})`)],
    });
  },
};

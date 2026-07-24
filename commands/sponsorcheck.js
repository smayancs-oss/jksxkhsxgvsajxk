const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const repos      = require('../utils/app-repositories');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('sponsorcheck')
    .setDescription('Check the current sponsor total'),

  async execute(interaction) {
    const total = await repos.getSponsorTotal(interaction.guildId);

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY)
        .setTitle('💰 Sponsor Total')
        .setDescription(`**${total.toLocaleString()}**`)
        .setTimestamp()],
    });
  },
};

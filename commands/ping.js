const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check the bot\'s latency'),

  async execute(interaction, client) {
    const sent = await interaction.reply({ content: '🏓 Pinging…', fetchReply: true });
    const roundTrip = sent.createdTimestamp - interaction.createdTimestamp;

    return interaction.editReply({
      content: '',
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🏓 Pong!')
        .addFields(
          { name: 'Roundtrip', value: `${roundTrip}ms`, inline: true },
          { name: 'WebSocket', value: `${client.ws.ping}ms`, inline: true },
        )],
    });
  },
};

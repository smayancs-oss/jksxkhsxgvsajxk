const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('View a member\'s avatar')
    .addUserOption(o => o.setName('user').setDescription('Member to look up')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`${target.username}'s Avatar`)
        .setImage(target.displayAvatarURL({ size: 1024 }))],
    });
  },
};

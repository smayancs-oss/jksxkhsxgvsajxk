const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('banner')
    .setDescription('View a member\'s profile banner')
    .addUserOption(o => o.setName('user').setDescription('Member to look up')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;

    // Banner isn't included on cached User objects — force a fresh fetch.
    const fullUser = await interaction.client.users.fetch(target.id, { force: true });

    if (!fullUser.bannerURL()) {
      return interaction.reply({ content: `ℹ️ ${target.username} doesn't have a profile banner set.`, ephemeral: true });
    }

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`${target.username}'s Banner`)
        .setImage(fullUser.bannerURL({ size: 1024 }))],
    });
  },
};

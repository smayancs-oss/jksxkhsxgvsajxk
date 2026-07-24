const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('invite')
    .setDescription('Get an invite link to add this bot to your own server'),

  async execute(interaction, client) {
    const url = `https://discord.com/api/oauth2/authorize?client_id=${cfg.bot.clientId}&permissions=${cfg.links.botInvitePermissions}&scope=bot%20applications.commands`;

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`➕ Invite ${client.user.username}`).setDescription(`[Click here to invite the bot](${url})`)],
    });
  },
};

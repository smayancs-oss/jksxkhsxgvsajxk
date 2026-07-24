const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('uptime')
    .setDescription('Check how long the bot has been running'),

  async execute(interaction, client) {
    const startedAt = Math.floor((Date.now() - client.uptime) / 1000);
    return interaction.reply(`🟢 Online since <t:${startedAt}:F> (<t:${startedAt}:R>).`);
  },
};

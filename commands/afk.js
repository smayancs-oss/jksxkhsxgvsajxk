const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const repos     = require('../utils/app-repositories');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Set or clear your AFK status')
    .addStringOption(o => o.setName('reason').setDescription('AFK reason (omit to clear)')),

  async execute(interaction) {
    const reason = interaction.options.getString('reason');

    if (!reason) {
      const existing = await repos.getAfk(interaction.user.id, interaction.guildId);
      if (!existing) return interaction.reply({ content: '❌ You are not AFK.', ephemeral: true });
      await repos.removeAfk(interaction.user.id, interaction.guildId);
      return interaction.reply({ content: '✅ AFK status removed.', ephemeral: true });
    }

    await repos.setAfk(interaction.user.id, interaction.guildId, reason);
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
      .setTitle('💤 AFK Set').setDescription(`**${interaction.user.username}** is now AFK: ${reason}`).setTimestamp()] });
  },
};

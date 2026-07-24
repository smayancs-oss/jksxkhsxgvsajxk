const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('changelog')
    .setDescription('View recent bot updates'),

  async execute(interaction) {
    const entries = [...cfg.changelog].reverse().slice(0, 5);
    if (!entries.length) return interaction.reply({ content: 'ℹ️ No changelog entries yet.', ephemeral: true });

    const embed = new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📜 Changelog');
    for (const entry of entries) {
      embed.addFields({ name: `v${entry.version} — ${entry.date}`, value: entry.notes.map(n => `• ${n}`).join('\n') });
    }

    return interaction.reply({ embeds: [embed] });
  },
};

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const { COLORS } = require('../utils/app-constants');
const { chunk }  = require('../utils/helpers');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('roles')
    .setDescription('List all roles in this server'),

  async execute(interaction) {
    const roles = [...interaction.guild.roles.cache.values()]
      .filter(r => r.id !== interaction.guild.id)
      .sort((a, b) => b.position - a.position);

    if (!roles.length) return interaction.reply({ content: 'ℹ️ This server has no custom roles.', ephemeral: true });

    const lines = roles.map(r => `${r} — ${r.members.size} member(s)`);
    const page  = chunk(lines, 25)[0];

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`📋 Roles (${roles.length})`)
        .setDescription(page.join('\n'))
        .setFooter({ text: roles.length > 25 ? `Showing top 25 of ${roles.length}` : `${roles.length} total` })],
    });
  },
};

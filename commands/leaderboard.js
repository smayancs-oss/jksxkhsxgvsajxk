const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const repos      = require('../utils/app-repositories');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('View the server XP leaderboard'),

  async execute(interaction) {
    const top = await repos.getLeaderboard(interaction.guildId, 10);
    if (!top.length) return interaction.reply({ content: 'ℹ️ No level data yet — start chatting to earn XP!', ephemeral: true });

    const medals = ['🥇', '🥈', '🥉'];
    const lines = top.map((l, i) => `${medals[i] || `**${i + 1}.**`} <@${l.userId}> — Level ${l.level} (${l.xp.toLocaleString()} XP)`);

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`🏆 ${interaction.guild.name} Leaderboard`).setDescription(lines.join('\n')).setTimestamp()],
    });
  },
};

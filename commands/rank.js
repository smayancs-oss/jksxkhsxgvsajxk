const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const repos       = require('../utils/app-repositories');
const levelingSvc = require('../services/leveling.service');
const { COLORS }  = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('View your (or someone else\'s) level and XP')
    .addUserOption(o => o.setName('user').setDescription('Member to check')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const record = await repos.getLevelRecord(target.id, interaction.guildId);
    const rank   = await repos.getRank(target.id, interaction.guildId);

    const xp = record?.xp || 0;
    const { level, current, needed } = levelingSvc.progressWithinLevel(xp);
    const barLength = 20;
    const filled = Math.round((current / needed) * barLength);
    const bar = '█'.repeat(filled) + '░'.repeat(barLength - filled);

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`📈 Rank — ${target.username}`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: 'Level', value: `${level}`, inline: true },
        { name: 'Rank', value: rank ? `#${rank}` : '_Unranked_', inline: true },
        { name: 'Total XP', value: `${xp}`, inline: true },
        { name: 'Progress', value: `${bar}\n${current}/${needed} XP to next level` },
      );

    return interaction.reply({ embeds: [embed] });
  },
};

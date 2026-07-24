const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const repos        = require('../utils/app-repositories');
const { COLORS }   = require('../utils/app-constants');
const { ts }       = require('../utils/helpers');

const VOUCH_TYPES = ['builder', 'farmer', 'trader', 'staff', 'general'];

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('vouches')
    .setDescription('View vouches for a user')
    .addUserOption(o => o.setName('target').setDescription('User to check').setRequired(true)),

  async execute(interaction) {
    const target  = interaction.options.getUser('target');
    const vouches = await repos.getUserVouches(target.id, interaction.guildId);

    const byType  = Object.fromEntries(VOUCH_TYPES.map(t => [t, vouches.filter(v => v.type === t).length]));
    const recent  = vouches
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5)
      .map(v => `**${v.type}** by <@${v.voucherId}> ${ts(v.createdAt)} — ${v.reason.slice(0, 80)}`)
      .join('\n') || '_No recent vouches._';

    const typeFields = VOUCH_TYPES.map(t => ({
      name:   `${t.charAt(0).toUpperCase() + t.slice(1)}`,
      value:  `${byType[t]}`,
      inline: true,
    }));

    return interaction.reply({ embeds: [
      new EmbedBuilder().setColor(COLORS.SUCCESS)
        .setTitle(`✅ Vouches — ${target.username}`)
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: 'Total Vouches', value: `${vouches.length}`, inline: true },
          { name: '\u200B', value: '\u200B', inline: true },
          { name: '\u200B', value: '\u200B', inline: true },
          ...typeFields,
          { name: '🕐 Recent', value: recent },
        ).setTimestamp(),
    ] });
  },
};

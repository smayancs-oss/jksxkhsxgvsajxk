const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const { COLORS } = require('../utils/app-constants');
const { chunk }  = require('../utils/helpers');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('emojis')
    .setDescription('List all custom emojis in this server'),

  async execute(interaction) {
    const emojis = [...interaction.guild.emojis.cache.values()];
    if (!emojis.length) return interaction.reply({ content: 'ℹ️ This server has no custom emojis.', ephemeral: true });

    const staticEmojis   = emojis.filter(e => !e.animated);
    const animatedEmojis = emojis.filter(e => e.animated);

    const embed = new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`😀 Emojis (${emojis.length})`);
    if (staticEmojis.length)   embed.addFields({ name: `Static (${staticEmojis.length})`, value: chunk(staticEmojis.map(e => `${e}`), 50)[0].join(' ').slice(0, 1024) });
    if (animatedEmojis.length) embed.addFields({ name: `Animated (${animatedEmojis.length})`, value: chunk(animatedEmojis.map(e => `${e}`), 50)[0].join(' ').slice(0, 1024) });

    return interaction.reply({ embeds: [embed] });
  },
};

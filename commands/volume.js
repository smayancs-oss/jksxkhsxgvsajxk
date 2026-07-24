const { SlashCommandBuilder } = require('discord.js');
const cfg      = require('../config');
const musicSvc = require('../services/music.service');
const { resolveActiveQueue } = require('../utils/music-guard');

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Set the playback volume')
    .addIntegerOption(o => o.setName('percent').setDescription(`Volume percent (0-${cfg.music.maxVolume})`).setRequired(true)
      .setMinValue(0).setMaxValue(cfg.music.maxVolume)),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction);
    if (!queue) return;

    const percent = interaction.options.getInteger('percent', true);
    musicSvc.setVolume(queue, percent);

    return interaction.reply(`🔊 Volume set to **${percent}%**.`);
  },
};

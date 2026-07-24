const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const musicSvc = require('../services/music.service');
const { resolveActiveQueue } = require('../utils/music-guard');

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('resume')
    .setDescription('Resume the paused track'),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction);
    if (!queue) return;

    if (!queue.current) {
      return interaction.reply({ content: '❌ Nothing is currently playing.', flags: MessageFlags.Ephemeral });
    }

    if (!musicSvc.resume(queue)) {
      return interaction.reply({ content: '❌ Playback isn\'t paused.', flags: MessageFlags.Ephemeral });
    }

    return interaction.reply(`▶️ Resumed **${queue.current.title}**.`);
  },
};

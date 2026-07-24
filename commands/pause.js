const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const musicSvc = require('../services/music.service');
const { resolveActiveQueue } = require('../utils/music-guard');

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('pause')
    .setDescription('Pause the current track'),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction);
    if (!queue) return;

    if (!queue.current) {
      return interaction.reply({ content: '❌ Nothing is currently playing.', flags: MessageFlags.Ephemeral });
    }

    if (!musicSvc.pause(queue)) {
      return interaction.reply({ content: '❌ Playback is already paused.', flags: MessageFlags.Ephemeral });
    }

    return interaction.reply(`⏸️ Paused **${queue.current.title}**.`);
  },
};

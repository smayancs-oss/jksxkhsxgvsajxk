const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const musicSvc = require('../services/music.service');
const { resolveActiveQueue } = require('../utils/music-guard');
const { trunc } = require('../utils/helpers');

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('skip')
    .setDescription('Skip the current track'),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction);
    if (!queue) return;

    if (!queue.current) {
      return interaction.reply({ content: '❌ Nothing is currently playing.', flags: MessageFlags.Ephemeral });
    }

    const skippedTitle = queue.current.title;
    musicSvc.skip(queue);
    return interaction.reply(`⏭️ Skipped **${trunc(skippedTitle, 200)}**.`);
  },
};

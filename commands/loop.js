const { SlashCommandBuilder } = require('discord.js');
const musicSvc = require('../services/music.service');
const { resolveActiveQueue } = require('../utils/music-guard');

const LABELS = { off: 'Off', track: '🔂 Track', queue: '🔁 Queue' };

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Set the loop mode')
    .addStringOption(o => o.setName('mode').setDescription('Loop mode').setRequired(true)
      .addChoices(
        { name: 'Off',   value: 'off' },
        { name: 'Track', value: 'track' },
        { name: 'Queue', value: 'queue' },
      )),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction);
    if (!queue) return;

    const mode = interaction.options.getString('mode', true);
    musicSvc.setLoop(queue, mode);

    return interaction.reply(`🔁 Loop mode set to **${LABELS[mode]}**.`);
  },
};

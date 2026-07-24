const {
  SlashCommandBuilder, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const musicSvc = require('../services/music.service');
const { resolveActiveQueue } = require('../utils/music-guard');
const { embed } = require('../utils/helpers');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop playback, clear the queue, and disconnect'),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction);
    if (!queue) return;

    const queuedCount = queue.tracks.length;
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`music:stopconfirm:${interaction.guildId}`).setLabel('⏹️ Confirm Stop').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('music:stopcancel').setLabel('✖ Cancel').setStyle(ButtonStyle.Secondary),
    );

    return interaction.reply({
      flags: MessageFlags.Ephemeral,
      embeds: [embed({
        title: '⚠️ Confirm Stop',
        description: `This will stop playback${queuedCount ? ` and clear ${queuedCount} queued track(s)` : ''}, then disconnect from voice.`,
        color: COLORS.WARNING,
        footer: 'Expires in 30 seconds.',
      })],
      components: [row],
    });
  },

  async handleButton(interaction) {
    const id = interaction.customId;

    if (id === 'music:stopcancel') {
      return interaction.update({ content: '✖ Cancelled.', embeds: [], components: [] });
    }

    if (id.startsWith('music:stopconfirm:')) {
      const guildId = id.replace('music:stopconfirm:', '');
      const queue = musicSvc.getQueue(guildId);

      if (!queue) {
        return interaction.update({ content: '❌ Nothing is playing anymore.', embeds: [], components: [] });
      }
      if (!musicSvc.isInBotVoiceChannel(queue, interaction.member)) {
        return interaction.update({ content: '❌ You need to be in the same voice channel as the bot to do that.', embeds: [], components: [] });
      }

      musicSvc.destroyQueue(guildId, `stopped by ${interaction.user.tag}`);
      return interaction.update({ content: '⏹️ Playback stopped and queue cleared.', embeds: [], components: [] });
    }
  },
};

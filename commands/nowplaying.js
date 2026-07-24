const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { resolveActiveQueue } = require('../utils/music-guard');
const { embed, trunc } = require('../utils/helpers');
const { COLORS } = require('../utils/app-constants');

function formatDuration(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('nowplaying')
    .setDescription('Show the currently playing track'),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction, { requireVoiceMatch: false });
    if (!queue) return;

    if (!queue.current) {
      return interaction.reply({ content: '❌ Nothing is currently playing.', flags: MessageFlags.Ephemeral });
    }

    const track = queue.current;
    const elapsed = formatDuration(queue.elapsedMs);
    const loopLabel = { off: 'Off', track: '🔂 Track', queue: '🔁 Queue' }[queue.loop] ?? 'Off';

    return interaction.reply({
      embeds: [embed({
        title: '🎵 Now Playing',
        description: `**${trunc(track.title, 200)}**`,
        color: COLORS.SUCCESS,
        fields: [
          { name: 'Elapsed',      value: elapsed,               inline: true },
          { name: 'Volume',       value: `${queue.volume}%`,    inline: true },
          { name: 'Loop',         value: loopLabel,             inline: true },
          { name: 'Up Next',      value: `${queue.tracks.length} track(s) queued`, inline: true },
          { name: 'Requested by', value: track.requestedByTag,  inline: true },
        ],
      })],
    });
  },
};

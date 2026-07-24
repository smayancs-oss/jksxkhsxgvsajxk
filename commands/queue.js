const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const { resolveActiveQueue } = require('../utils/music-guard');
const { embed, trunc, chunk } = require('../utils/helpers');
const { COLORS } = require('../utils/app-constants');

const PAGE_SIZE = 10;

function loopLabel(mode) {
  return { off: 'Off', track: '🔂 Track', queue: '🔁 Queue' }[mode] ?? 'Off';
}

function buildPage(queue, pages, pageIndex) {
  const page = pages[pageIndex] ?? [];
  const lines = page.map((track, i) => `**${pageIndex * PAGE_SIZE + i + 1}.** ${trunc(track.title, 200)} — _${track.requestedByTag}_`);

  const e = embed({
    title: '🎶 Queue',
    color: COLORS.PRIMARY,
    description: queue.current
      ? `**Now Playing:** ${trunc(queue.current.title, 200)} — _${queue.current.requestedByTag}_\n\n` +
        (lines.length ? lines.join('\n') : '_Queue is empty._')
      : (lines.length ? lines.join('\n') : '_Nothing queued._'),
    footer: `Loop: ${loopLabel(queue.loop)} • Volume: ${queue.volume}% • Page ${pageIndex + 1}/${Math.max(pages.length, 1)}`,
  });
  return e;
}

function buildRow(guildId, pageIndex, pageCount) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`music:queuepage:${guildId}:${pageIndex - 1}`).setLabel('◀').setStyle(ButtonStyle.Secondary).setDisabled(pageIndex <= 0),
    new ButtonBuilder().setCustomId(`music:queuepage:${guildId}:${pageIndex + 1}`).setLabel('▶').setStyle(ButtonStyle.Secondary).setDisabled(pageIndex >= pageCount - 1),
  );
}

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('queue')
    .setDescription('Show the current music queue'),

  async execute(interaction) {
    const queue = await resolveActiveQueue(interaction, { requireVoiceMatch: false });
    if (!queue) return;

    const pages = chunk(queue.tracks, PAGE_SIZE);
    const pageCount = Math.max(pages.length, 1);
    const embedMsg = buildPage(queue, pages, 0);

    return interaction.reply({
      embeds: [embedMsg],
      components: pageCount > 1 ? [buildRow(interaction.guildId, 0, pageCount)] : [],
    });
  },

  async handleButton(interaction) {
    const musicSvc = require('../services/music.service');
    const [, , guildId, pageIndexStr] = interaction.customId.split(':');
    const pageIndex = parseInt(pageIndexStr, 10);

    const queue = musicSvc.getQueue(guildId);
    if (!queue) {
      return interaction.update({ content: '❌ Nothing is playing anymore.', embeds: [], components: [] });
    }

    const pages = chunk(queue.tracks, PAGE_SIZE);
    const pageCount = Math.max(pages.length, 1);
    const clamped = Math.min(Math.max(pageIndex, 0), pageCount - 1);

    return interaction.update({
      embeds: [buildPage(queue, pages, clamped)],
      components: pageCount > 1 ? [buildRow(guildId, clamped, pageCount)] : [],
    });
  },
};

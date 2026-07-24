const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

const cfg               = require('../config');
const { logger }         = require('../utils/logger');
const musicSvc           = require('../services/music.service');
const { assertSafeAudioUrl, UnsafeUrlError } = require('../utils/ssrf-guard');
const { isModuleEnabled } = require('../utils/effective-config');

const AUDIO_EXT_HINT = /\.(mp3|wav|ogg|flac|m4a|aac|opus|webm)(\?|$)/i;

function titleFromUrl(url) {
  try {
    const path = new URL(url).pathname;
    const last = path.split('/').filter(Boolean).pop();
    return last ? decodeURIComponent(last) : url;
  } catch {
    return url;
  }
}

module.exports = {
  meta: { category: 'Music', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a direct audio URL or an uploaded audio file')
    .addStringOption(o => o.setName('url').setDescription('Direct http(s) link to an audio stream/file'))
    .addAttachmentOption(o => o.setName('file').setDescription('An audio file to play')),

  async execute(interaction) {
    if (!(await isModuleEnabled(interaction.guild.id, 'music'))) {
      return interaction.reply({ content: '❌ Music is currently disabled on this server.', flags: MessageFlags.Ephemeral });
    }

    const urlOption  = interaction.options.getString('url');
    const fileOption = interaction.options.getAttachment('file');

    if (!urlOption && !fileOption) {
      return interaction.reply({ content: '❌ Provide either a `url` or a `file`.', flags: MessageFlags.Ephemeral });
    }
    if (urlOption && fileOption) {
      return interaction.reply({ content: '❌ Provide only one of `url` or `file`, not both.', flags: MessageFlags.Ephemeral });
    }

    const voiceChannel = interaction.member?.voice?.channel;
    if (!voiceChannel) {
      return interaction.reply({ content: '❌ Join a voice channel first.', flags: MessageFlags.Ephemeral });
    }

    const botPerms = voiceChannel.permissionsFor(interaction.guild.members.me);
    if (!botPerms?.has(PermissionFlagsBits.Connect) || !botPerms?.has(PermissionFlagsBits.Speak)) {
      return interaction.reply({ content: `❌ I need **Connect** and **Speak** permissions in ${voiceChannel}.`, flags: MessageFlags.Ephemeral });
    }

    // If a queue already exists for this guild, the requester must be in
    // the same channel the bot is already playing in — otherwise they'd be
    // hijacking someone else's session into a different channel.
    const existingQueue = musicSvc.getQueue(interaction.guildId);
    if (existingQueue && !musicSvc.isInBotVoiceChannel(existingQueue, interaction.member)) {
      return interaction.reply({ content: '❌ I\'m already playing in another voice channel in this server.', flags: MessageFlags.Ephemeral });
    }

    await interaction.deferReply();

    let trackUrl;
    let title;

    if (fileOption) {
      if (!fileOption.contentType?.startsWith('audio/')) {
        return interaction.editReply('❌ That attachment doesn\'t look like an audio file.');
      }
      trackUrl = fileOption.url; // trusted Discord CDN URL
      title    = fileOption.name || 'Uploaded file';
    } else {
      try {
        await assertSafeAudioUrl(urlOption);
      } catch (err) {
        if (err instanceof UnsafeUrlError) {
          return interaction.editReply(`❌ ${err.message}`);
        }
        throw err;
      }
      trackUrl = urlOption;
      title    = AUDIO_EXT_HINT.test(urlOption) ? titleFromUrl(urlOption) : urlOption;
    }

    const queue = musicSvc.getOrCreateQueue(voiceChannel, interaction.channel);

    const track = {
      title,
      url: trackUrl,
      requestedById:  interaction.user.id,
      requestedByTag: interaction.user.tag,
      addedAt: Date.now(),
    };

    try {
      musicSvc.addTrack(queue, track);
    } catch (err) {
      logger.warn(`[Music] addTrack rejected in guild ${interaction.guildId}:`, err.message);
      return interaction.editReply(`❌ ${err.message}`);
    }

    if (queue.current === track) {
      return interaction.editReply(`🎵 Playing **${title}** in ${voiceChannel}.`);
    }
    return interaction.editReply(`➕ Added **${title}** to the queue (position ${queue.tracks.length}).`);
  },
};

const {
  joinVoiceChannel, createAudioPlayer, createAudioResource,
  AudioPlayerStatus, VoiceConnectionStatus, StreamType,
  NoSubscriberBehavior, entersState, getVoiceConnection,
} = require('@discordjs/voice');
const prism = require('prism-media');

const { EmbedBuilder } = require('discord.js');
const cfg           = require('../config');
const { getModLogChannel, getGeneralLogChannel } = require('../utils/effective-config');
const { logger }    = require('../utils/logger');
const { embed, trunc } = require('../utils/helpers');
const { COLORS }     = require('../utils/app-constants');

/** @typedef {{ title: string, url: string, requestedById: string, requestedByTag: string, addedAt: number }} Track */

/**
 * One instance per guild that currently has (or recently had) a queue.
 * Everything here is in-memory only — playback state intentionally does
 * not survive a bot restart.
 */
class GuildMusicQueue {
  constructor(guildId, textChannel) {
    this.guildId      = guildId;
    this.textChannel  = textChannel;   // channel to post now-playing / error messages in
    /** @type {Track[]} */
    this.tracks       = [];
    /** @type {Track|null} */
    this.current      = null;
    this.loop         = 'off';         // 'off' | 'track' | 'queue'
    this.volume       = cfg.music.defaultVolume;
    this.connection   = null;
    this.player       = null;
    this.ffmpegProc   = null;          // current prism.FFmpeg transform, for explicit kill on skip/stop
    this.playbackStartedAt = null;
    this.idleTimer    = null;
    this.destroyed    = false;
  }

  /** Human-readable elapsed playback time in ms for the current track. */
  get elapsedMs() {
    return this.playbackStartedAt ? Date.now() - this.playbackStartedAt : 0;
  }
}

/** @type {Map<string, GuildMusicQueue>} */
const queues = new Map();

function getQueue(guildId) {
  return queues.get(guildId) || null;
}

function clearIdleTimer(queue) {
  if (queue.idleTimer) {
    clearTimeout(queue.idleTimer);
    queue.idleTimer = null;
  }
}

function armIdleTimer(queue) {
  clearIdleTimer(queue);
  queue.idleTimer = setTimeout(() => {
    logger.info(`[Music] Idle timeout reached for guild ${queue.guildId}, leaving voice channel.`);
    destroyQueue(queue.guildId, 'idle timeout');
  }, cfg.music.idleLeaveMs);
}

function killFfmpeg(queue) {
  if (queue.ffmpegProc && !queue.ffmpegProc.destroyed) {
    try { queue.ffmpegProc.destroy(); } catch { /* already gone */ }
  }
  queue.ffmpegProc = null;
}

/** Builds a raw-PCM ffmpeg transcode stream from a direct audio URL. */
function buildFfmpegStream(url) {
  return new prism.FFmpeg({
    args: [
      '-reconnect', '1',
      '-reconnect_streamed', '1',
      '-reconnect_delay_max', '5',
      '-i', url,
      '-analyzeduration', '0',
      '-loglevel', '0',
      '-f', 's16le',
      '-ar', '48000',
      '-ac', '2',
    ],
  });
}

function safeSend(queue, payload) {
  if (!queue.textChannel || typeof queue.textChannel.send !== 'function') return;
  queue.textChannel.send(payload).catch(err => logger.warn('[Music] Failed to send channel message:', err));
}

/**
 * Fire-and-forget post to the configured music log channel, if any.
 * Never throws — a missing/misconfigured log channel shouldn't block playback.
 */
async function logMusicEvent(queue, { title, description, color = COLORS.NEUTRAL, fields = [] }) {
  const guild = queue.textChannel?.guild;
  if (!guild) return;
  const channelId = await getGeneralLogChannel(guild.id);
  if (!channelId) return;

  try {
    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel || typeof channel.send !== 'function') return;

    await channel.send({
      embeds: [new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(description ?? null)
        .addFields(fields)
        .setFooter({ text: `Guild ID: ${queue.guildId}` })
        .setTimestamp()],
    });
  } catch (err) {
    logger.warn('[Music] Failed to post to music log channel:', err);
  }
}

/** Starts playback of the given track on an already-created player/connection. */
function playTrack(queue, track) {
  clearIdleTimer(queue);
  killFfmpeg(queue);

  let resource;
  try {
    const stream = buildFfmpegStream(track.url);
    queue.ffmpegProc = stream;
    resource = createAudioResource(stream, {
      inputType: StreamType.Raw,
      inlineVolume: true,
      metadata: track,
    });
    resource.volume.setVolume(Math.max(0, queue.volume) / 100);
  } catch (err) {
    logger.error(`[Music] Failed to build stream for "${track.title}" in guild ${queue.guildId}:`, err);
    safeSend(queue, `⚠️ Couldn't play **${trunc(track.title, 200)}** — skipping.`);
    return playNext(queue);
  }

  queue.current = track;
  queue.playbackStartedAt = Date.now();
  queue.player.play(resource);

  safeSend(queue, {
    embeds: [embed({
      title: '🎵 Now Playing',
      description: `**${trunc(track.title, cfg.music.maxTrackTitleLen)}**`,
      color: COLORS.SUCCESS,
      footer: `Requested by ${track.requestedByTag}`,
    })],
  });

  logMusicEvent(queue, {
    title: '🎵 Track Started',
    description: trunc(track.title, 200),
    color: COLORS.SUCCESS,
    fields: [{ name: 'Requested by', value: `<@${track.requestedById}> (${track.requestedByTag})`, inline: true }],
  });
}

/** Advances to the next track according to the current loop mode. */
function playNext(queue) {
  if (queue.destroyed) return;

  if (queue.loop === 'track' && queue.current) {
    return playTrack(queue, queue.current);
  }

  if (queue.loop === 'queue' && queue.current) {
    queue.tracks.push(queue.current);
  }

  const next = queue.tracks.shift();
  if (!next) {
    queue.current = null;
    queue.playbackStartedAt = null;
    armIdleTimer(queue);
    return;
  }

  playTrack(queue, next);
}

/**
 * Gets (or lazily creates) a queue for a guild, joining the given voice
 * channel if a connection doesn't already exist.
 */
function getOrCreateQueue(voiceChannel, textChannel) {
  const guildId = voiceChannel.guild.id;
  let queue = queues.get(guildId);
  if (queue) return queue;

  queue = new GuildMusicQueue(guildId, textChannel);
  queues.set(guildId, queue);

  const connection = joinVoiceChannel({
    channelId:      voiceChannel.id,
    guildId,
    adapterCreator: voiceChannel.guild.voiceAdapterCreator,
    selfDeaf:       true,
  });

  const player = createAudioPlayer({
    behaviors: { noSubscriber: NoSubscriberBehavior.Pause },
  });

  connection.subscribe(player);
  queue.connection = connection;
  queue.player      = player;

  player.on(AudioPlayerStatus.Idle, () => {
    killFfmpeg(queue);
    playNext(queue);
  });

  player.on('error', (err) => {
    logger.error(`[Music] Player error in guild ${guildId}:`, err);
    const failed = queue.current;
    safeSend(queue, `⚠️ Playback error on **${failed ? trunc(failed.title, 200) : 'current track'}** — skipping.`);
    logMusicEvent(queue, {
      title: '⚠️ Playback Error',
      description: failed ? trunc(failed.title, 200) : 'Unknown track',
      color: COLORS.DANGER,
      fields: [{ name: 'Error', value: trunc(err.message || String(err), 500) }],
    });
    killFfmpeg(queue);
    playNext(queue);
  });

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
      // Reconnecting — nothing further to do, discord.js/voice handles it.
    } catch {
      logger.info(`[Music] Voice connection lost for guild ${guildId}, tearing down queue.`);
      destroyQueue(guildId, 'voice connection lost');
    }
  });

  connection.on('error', (err) => {
    logger.error(`[Music] Voice connection error in guild ${guildId}:`, err);
  });

  armIdleTimer(queue);
  return queue;
}

/** Adds a track to the queue and starts playback immediately if idle. */
function addTrack(queue, track) {
  if (queue.tracks.length >= cfg.music.maxQueueSize) {
    throw new Error(`Queue is full (max ${cfg.music.maxQueueSize} tracks).`);
  }
  if (!queue.current) {
    playTrack(queue, track);
  } else {
    queue.tracks.push(track);
  }
}

function pause(queue) {
  if (queue.player?.state.status === AudioPlayerStatus.Playing) {
    queue.player.pause();
    return true;
  }
  return false;
}

function resume(queue) {
  if (queue.player?.state.status === AudioPlayerStatus.Paused) {
    queue.player.unpause();
    return true;
  }
  return false;
}

/** Skips the current track (does not respect track-loop, always advances). */
function skip(queue) {
  if (!queue.current) return false;
  const wasLooping = queue.loop;
  if (wasLooping === 'track') queue.loop = 'off'; // don't re-loop the track we're skipping away from
  killFfmpeg(queue);
  queue.player?.stop(true); // triggers Idle -> playNext via the listener above
  if (wasLooping === 'track') queue.loop = wasLooping; // restore for subsequent tracks
  return true;
}

/** Stops playback entirely, clears the queue, and leaves the voice channel. */
function destroyQueue(guildId, reason = 'stopped') {
  const queue = queues.get(guildId);
  if (!queue) return false;

  queue.destroyed = true;
  clearIdleTimer(queue);
  killFfmpeg(queue);

  logMusicEvent(queue, {
    title: '⏹️ Session Ended',
    description: `Reason: ${reason}`,
    color: COLORS.NEUTRAL,
  });

  try { queue.player?.stop(true); } catch { /* ignore */ }
  try {
    const conn = queue.connection || getVoiceConnection(guildId);
    conn?.destroy();
  } catch { /* already destroyed */ }

  queues.delete(guildId);
  logger.info(`[Music] Queue destroyed for guild ${guildId} (${reason}).`);
  return true;
}

function setVolume(queue, percent) {
  queue.volume = percent;
  const resource = queue.player?.state?.resource;
  if (resource?.volume) resource.volume.setVolume(percent / 100);
}

function setLoop(queue, mode) {
  queue.loop = mode;
}

/**
 * True if the member is currently connected to the same voice channel the
 * bot's queue is bound to. Used to prevent members in other channels (or
 * not in voice at all) from controlling someone else's session.
 */
function isInBotVoiceChannel(queue, member) {
  const memberChannelId = member?.voice?.channelId;
  const botChannelId    = queue?.connection?.joinConfig?.channelId;
  return Boolean(memberChannelId) && memberChannelId === botChannelId;
}

module.exports = {
  getQueue,
  getOrCreateQueue,
  addTrack,
  pause,
  resume,
  skip,
  destroyQueue,
  setVolume,
  setLoop,
  isInBotVoiceChannel,
};

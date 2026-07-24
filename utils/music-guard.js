const { MessageFlags } = require('discord.js');
const cfg       = require('../config');
const musicSvc  = require('../services/music.service');
const { isModuleEnabled } = require('./effective-config');

/**
 * Resolves the active music queue for a control command (pause/resume/skip/
 * stop/volume/loop). Replies with an appropriate error and returns null if
 * the command shouldn't proceed; otherwise returns the queue.
 *
 * `requireVoiceMatch` — when true, the invoking member must be in the same
 * voice channel the bot is playing in (used for anything that changes
 * playback state, not for read-only commands like /queue or /nowplaying).
 */
async function resolveActiveQueue(interaction, { requireVoiceMatch = true } = {}) {
  if (!(await isModuleEnabled(interaction.guild.id, 'music'))) {
    await interaction.reply({ content: '❌ Music is currently disabled on this server.', flags: MessageFlags.Ephemeral });
    return null;
  }

  const queue = musicSvc.getQueue(interaction.guildId);
  if (!queue) {
    await interaction.reply({ content: '❌ Nothing is playing right now.', flags: MessageFlags.Ephemeral });
    return null;
  }

  if (requireVoiceMatch && !musicSvc.isInBotVoiceChannel(queue, interaction.member)) {
    await interaction.reply({ content: '❌ You need to be in the same voice channel as the bot to do that.', flags: MessageFlags.Ephemeral });
    return null;
  }

  return queue;
}

module.exports = { resolveActiveQueue };

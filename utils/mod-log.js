const { EmbedBuilder } = require('discord.js');
const repos            = require('./app-repositories');
const { COLORS }       = require('./app-constants');
const { logger }       = require('./logger');
const { getModLogChannel } = require('./effective-config');

async function _persistAndPost(guild, { action, target, actorId, actorTag, reason, extra = {} }) {
  await repos.logModAction({
    guildId:    guild.id,
    action,
    targetId:   target?.id ?? null,
    targetTag:  target?.tag ?? null,
    actorId,
    actorTag,
    reason:     reason || 'No reason provided',
    extra,
  });

  const channelId = await getModLogChannel(guild.id);
  if (!channelId) return;

  try {
    const channel = await guild.channels.fetch(channelId);
    const embed = new EmbedBuilder()
      .setColor(COLORS.WARNING)
      .setTitle(`🛡️ ${action}`)
      .addFields(
        { name: 'Moderator', value: `<@${actorId}> (${actorTag})`, inline: true },
        ...(target ? [{ name: 'Target', value: `<@${target.id}> (${target.tag})`, inline: true }] : []),
        { name: 'Reason', value: reason || 'No reason provided' },
        ...Object.entries(extra).map(([name, value]) => ({ name, value: String(value), inline: true })),
      )
      .setFooter({ text: `Guild ID: ${guild.id}` })
      .setTimestamp();
    await channel.send({ embeds: [embed] });
  } catch (err) {
    logger.error('[ModLog] Failed to post to log channel:', err);
  }
}

/**
 * Records a moderation action in the persistent mod-log store and,
 * if configured, posts an embed to the moderation log channel.
 *
 * @param {import('discord.js').Interaction} interaction
 * @param {{ action: string, target?: import('discord.js').User, reason?: string, extra?: Record<string,string> }} data
 */
async function recordModAction(interaction, { action, target, reason, extra = {} }) {
  return _persistAndPost(interaction.guild, {
    action, target, reason, extra,
    actorId:  interaction.user.id,
    actorTag: interaction.user.tag,
  });
}

/**
 * Same as recordModAction, but for actions the bot itself took automatically
 * (e.g. warning-escalation timeouts, raid-detection quarantines) rather than
 * a staff member's interaction — the "Moderator" field reads as the bot.
 *
 * @param {import('discord.js').Guild} guild
 * @param {{ action: string, target?: import('discord.js').User, reason?: string, extra?: Record<string,string> }} data
 */
async function logAutoModAction(guild, { action, target, reason, extra = {} }) {
  const botUser = guild.client.user;
  return _persistAndPost(guild, {
    action, target, reason, extra,
    actorId:  botUser.id,
    actorTag: `${botUser.tag} (automatic)`,
  });
}

module.exports = { recordModAction, logAutoModAction };

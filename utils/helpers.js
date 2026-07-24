const { EmbedBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const cfg = require('../config');

/** True if member has the staff role OR Administrator permission. */
function isStaff(member) {
  if (!member) return false;
  return (
    member.roles.cache.has(cfg.roles.staff) ||
    member.permissions.has(PermissionFlagsBits.Administrator)
  );
}

/** Fluent embed builder shorthand. */
function embed(options = {}) {
  const e = new EmbedBuilder();
  if (options.title)       e.setTitle(options.title);
  if (options.description) e.setDescription(options.description);
  if (options.color)       e.setColor(options.color);
  if (options.footer)      e.setFooter({ text: options.footer });
  if (options.fields)      e.addFields(options.fields);
  if (options.thumbnail)   e.setThumbnail(options.thumbnail);
  if (options.image)       e.setImage(options.image);
  if (options.timestamp)   e.setTimestamp();
  return e;
}

/**
 * Safe reply helper — handles already-replied / deferred state.
 * Uses MessageFlags.Ephemeral instead of the deprecated { ephemeral: true }.
 */
async function reply(interaction, content, ephemeral = false) {
  const opts = ephemeral
    ? { content, flags: MessageFlags.Ephemeral }
    : { content };
  if (interaction.replied || interaction.deferred) {
    return interaction.followUp(opts);
  }
  return interaction.reply(opts);
}

/** Truncate a string to maxLen chars. */
function trunc(text, max = 1024) {
  const s = String(text ?? '');
  return s.length > max ? s.slice(0, max - 3) + '...' : s;
}

/** Format a Date as a Discord timestamp. */
function ts(date, style = 'R') {
  const epoch = Math.floor(new Date(date).getTime() / 1000);
  return `<t:${epoch}:${style}>`;
}

/** Split array into chunks of size n. */
function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/** Encode an object as a URL-safe base64 string (for customId payloads). */
function encodePayload(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

/** Decode a base64url string back to an object. */
function decodePayload(str) {
  try { return JSON.parse(Buffer.from(str, 'base64url').toString('utf-8')); }
  catch { return {}; }
}

module.exports = { isStaff, embed, reply, trunc, ts, chunk, encodePayload, decodePayload };

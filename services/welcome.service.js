const { EmbedBuilder } = require('discord.js');

function renderPlaceholders(template, member, guild) {
  return template
    .replace(/{user}/g, `${member}`)
    .replace(/{username}/g, member.user?.username ?? member.username)
    .replace(/{server}/g, guild.name)
    .replace(/{membercount}/g, guild.memberCount.toLocaleString());
}

function buildWelcomeEmbed(cfgWelcome, member, guild) {
  return new EmbedBuilder()
    .setColor(cfgWelcome.color)
    .setDescription(renderPlaceholders(cfgWelcome.message, member, guild))
    .setThumbnail((member.user ?? member).displayAvatarURL())
    .setTimestamp();
}

function buildGoodbyeEmbed(cfgGoodbye, member, guild) {
  return new EmbedBuilder()
    .setColor(cfgGoodbye.color)
    .setDescription(renderPlaceholders(cfgGoodbye.message, member, guild))
    .setTimestamp();
}

module.exports = { renderPlaceholders, buildWelcomeEmbed, buildGoodbyeEmbed };

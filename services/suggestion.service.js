const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const { COLORS } = require('../utils/app-constants');

const STATUS_COLOR = {
  pending: COLORS.PRIMARY, accepted: COLORS.SUCCESS, denied: COLORS.DANGER,
  implemented: 0x9B59B6, considering: COLORS.WARNING,
};
const STATUS_LABEL = {
  pending: '🕐 Pending', accepted: '✅ Accepted', denied: '❌ Denied',
  implemented: '🚀 Implemented', considering: '🤔 Considering',
};

function buildSuggestionEmbed(suggestion, votes) {
  const embed = new EmbedBuilder()
    .setColor(STATUS_COLOR[suggestion.status] || COLORS.PRIMARY)
    .setAuthor({ name: suggestion.username })
    .setDescription(suggestion.content)
    .addFields(
      { name: 'Status', value: STATUS_LABEL[suggestion.status] || suggestion.status, inline: true },
      { name: 'Votes', value: `👍 ${votes.up}  👎 ${votes.down}`, inline: true },
    )
    .setFooter({ text: `Suggestion ID: ${suggestion.id}` })
    .setTimestamp(new Date(suggestion.createdAt));

  if (suggestion.reviewNote) embed.addFields({ name: 'Staff Note', value: suggestion.reviewNote });
  return embed;
}

function buildVoteRow(suggestionId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`suggest:vote:${suggestionId}:up`).setLabel('Upvote').setEmoji('👍').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`suggest:vote:${suggestionId}:down`).setLabel('Downvote').setEmoji('👎').setStyle(ButtonStyle.Danger),
  );
}

module.exports = { buildSuggestionEmbed, buildVoteRow, STATUS_LABEL };

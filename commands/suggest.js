const { SlashCommandBuilder } = require('discord.js');

const cfg    = require('../config');
const repos  = require('../utils/app-repositories');
const { buildSuggestionEmbed, buildVoteRow } = require('../services/suggestion.service');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Submit a suggestion for the server')
    .addStringOption(o => o.setName('idea').setDescription('Your suggestion').setRequired(true).setMaxLength(1500)),

  async execute(interaction) {
    if (!(await isModuleEnabled(interaction.guildId, 'suggestions')) || !cfg.suggestions.enabled || !cfg.suggestions.channelId) {
      return interaction.reply({ content: '❌ Suggestions are not currently set up on this server.', ephemeral: true });
    }

    const content = interaction.options.getString('idea');
    const channel = await interaction.guild.channels.fetch(cfg.suggestions.channelId).catch(() => null);
    if (!channel) return interaction.reply({ content: '❌ The configured suggestions channel could not be found.', ephemeral: true });

    await interaction.deferReply({ ephemeral: true });

    const suggestion = await repos.createSuggestion({
      guildId: interaction.guildId, userId: interaction.user.id, username: interaction.user.tag, content,
    });

    const message = await channel.send({
      embeds: [buildSuggestionEmbed(suggestion, { up: 0, down: 0 })],
      components: [buildVoteRow(suggestion.id)],
    });
    await repos.updateSuggestion(suggestion.id, { messageId: message.id });

    return interaction.editReply(`✅ Suggestion submitted: ${message.url}`);
  },
};

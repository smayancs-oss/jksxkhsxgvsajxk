const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const aiSvc      = require('../services/ai.service');
const { COLORS } = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('summarize')
    .setDescription('Summarize a block of text using AI')
    .addStringOption(o => o.setName('text').setDescription('Text to summarize').setRequired(true).setMaxLength(3900)),

  async execute(interaction) {
    if (!(await isModuleEnabled(interaction.guildId, 'ai'))) {
      return interaction.reply({ content: '❌ AI features are currently disabled on this server.', ephemeral: true });
    }
    if (!aiSvc.isConfigured()) {
      return interaction.reply({ content: '❌ AI features are not configured — set `GEMINI_API_KEY` in the bot\'s environment.', ephemeral: true });
    }

    const text = interaction.options.getString('text');
    await interaction.deferReply();

    try {
      const summary = await aiSvc.summarizeText(text);
      return interaction.editReply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📝 Summary').setDescription(summary)],
      });
    } catch (err) {
      return interaction.editReply(`❌ Summarization failed: ${err.message}`);
    }
  },
};

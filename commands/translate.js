const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const aiSvc      = require('../services/ai.service');
const { COLORS } = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('translate')
    .setDescription('Translate text using AI')
    .addStringOption(o => o.setName('text').setDescription('Text to translate').setRequired(true).setMaxLength(1500))
    .addStringOption(o => o.setName('language').setDescription('Target language, e.g. Spanish, Japanese').setRequired(true).setMaxLength(50)),

  async execute(interaction) {
    if (!(await isModuleEnabled(interaction.guildId, 'ai'))) {
      return interaction.reply({ content: '❌ AI features are currently disabled on this server.', ephemeral: true });
    }
    if (!aiSvc.isConfigured()) {
      return interaction.reply({ content: '❌ AI features are not configured — set `GEMINI_API_KEY` in the bot\'s environment.', ephemeral: true });
    }

    const text = interaction.options.getString('text');
    const language = interaction.options.getString('language');

    await interaction.deferReply();

    try {
      const translated = await aiSvc.translateText(text, language);
      return interaction.editReply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`🌐 Translated to ${language}`)
          .addFields({ name: 'Original', value: text.slice(0, 1024) }, { name: 'Translation', value: translated.slice(0, 1024) })],
      });
    } catch (err) {
      return interaction.editReply(`❌ Translation failed: ${err.message}`);
    }
  },
};

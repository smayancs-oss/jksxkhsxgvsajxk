const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const aiSvc      = require('../services/ai.service');
const { COLORS } = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('imageprompt')
    .setDescription('Turn a rough idea into a detailed AI image-generation prompt')
    .addStringOption(o => o.setName('idea').setDescription('Your rough idea').setRequired(true).setMaxLength(500)),

  async execute(interaction) {
    if (!(await isModuleEnabled(interaction.guildId, 'ai'))) {
      return interaction.reply({ content: '❌ AI features are currently disabled on this server.', ephemeral: true });
    }
    if (!aiSvc.isConfigured()) {
      return interaction.reply({ content: '❌ AI features are not configured — set `GEMINI_API_KEY` in the bot\'s environment.', ephemeral: true });
    }

    const idea = interaction.options.getString('idea');
    await interaction.deferReply();

    try {
      const prompt = await aiSvc.imagePrompt(idea);
      return interaction.editReply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🎨 Generated Image Prompt').setDescription(prompt)
          .setFooter({ text: 'Paste this into your image generator of choice.' })],
      });
    } catch (err) {
      return interaction.editReply(`❌ Failed to generate prompt: ${err.message}`);
    }
  },
};

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const aiSvc      = require('../services/ai.service');
const { COLORS } = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('rewrite')
    .setDescription('Rewrite text using AI')
    .addStringOption(o => o.setName('text').setDescription('Text to rewrite').setRequired(true).setMaxLength(1800))
    .addStringOption(o => o.setName('style').setDescription('Tone/style, e.g. formal, casual, friendly').setMaxLength(50)),

  async execute(interaction) {
    if (!(await isModuleEnabled(interaction.guildId, 'ai'))) {
      return interaction.reply({ content: '❌ AI features are currently disabled on this server.', ephemeral: true });
    }
    if (!aiSvc.isConfigured()) {
      return interaction.reply({ content: '❌ AI features are not configured — set `GEMINI_API_KEY` in the bot\'s environment.', ephemeral: true });
    }

    const text  = interaction.options.getString('text');
    const style = interaction.options.getString('style');
    await interaction.deferReply();

    try {
      const rewritten = await aiSvc.rewriteText(text, style);
      return interaction.editReply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('✏️ Rewritten')
          .addFields({ name: 'Original', value: text.slice(0, 1024) }, { name: 'Rewritten', value: rewritten.slice(0, 1024) })],
      });
    } catch (err) {
      return interaction.editReply(`❌ Rewrite failed: ${err.message}`);
    }
  },
};

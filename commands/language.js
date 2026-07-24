const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const cfg           = require('../config');
const repos         = require('../utils/app-repositories');
const { isManager } = require('../utils/app-permissions');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('language')
    .setDescription('View or set the server\'s default language (used as the default /translate target)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('language').setDescription('Language name, e.g. Spanish, French, Japanese').setMaxLength(50)),

  async execute(interaction) {
    const language = interaction.options.getString('language');
    const current  = await repos.getGuildSetting(interaction.guildId, 'language.default', cfg.language.default);

    if (!language) {
      return interaction.reply({ content: `ℹ️ Current default language: **${current}**`, ephemeral: true });
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    await repos.setGuildSetting(interaction.guildId, 'language.default', language);
    return interaction.reply({
      content: `✅ Default language set to **${language}** for this server.\n\nNote: this bot does not yet have fully localized command text — this setting is used as the default target language for AI translation features.`,
      ephemeral: true,
    });
  },
};

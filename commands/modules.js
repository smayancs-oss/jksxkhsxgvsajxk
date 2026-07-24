const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg              = require('../config');
const repos            = require('../utils/app-repositories');
const { isModuleEnabled } = require('../utils/effective-config');
const { isManager }    = require('../utils/app-permissions');
const { COLORS }       = require('../utils/app-constants');

const MODULE_NAMES = Object.keys(cfg.modules);
const MODULE_CHOICES = MODULE_NAMES.map(m => ({ name: m, value: m }));

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('modules')
    .setDescription('Enable or disable feature modules for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName('list').setDescription('View all modules and their status'))
    .addSubcommand(s => s.setName('toggle').setDescription('Enable/disable a module')
      .addStringOption(o => o.setName('module').setDescription('Module name').setRequired(true).addChoices(...MODULE_CHOICES))
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable or disable').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const statuses = await Promise.all(MODULE_NAMES.map(name => isModuleEnabled(interaction.guildId, name)));
      const lines = MODULE_NAMES.map((name, i) => `${statuses[i] ? '🟢' : '🔴'} **${name}**`);
      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🧩 Feature Modules').setDescription(lines.join('\n'))],
        ephemeral: true,
      });
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const moduleName = interaction.options.getString('module');
    const enabled    = interaction.options.getBoolean('enabled');

    if (!MODULE_NAMES.includes(moduleName)) return interaction.reply({ content: '❌ Unknown module.', ephemeral: true });

    // Persisted per-guild (guildConfigStore), never mutating the shared process-wide
    // cfg.modules object — that would flip the module for every guild the bot is in.
    await repos.setGuildSetting(interaction.guildId, `modules.${moduleName}`, enabled);
    return interaction.reply({ content: `✅ Module **${moduleName}** is now **${enabled ? 'enabled' : 'disabled'}** on this server.`, ephemeral: true });
  },
};

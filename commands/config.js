const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg           = require('../config');
const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('View the bot\'s current effective configuration')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const moduleNames = Object.keys(cfg.modules);
    const moduleStatuses = await Promise.all(moduleNames.map(name => isModuleEnabled(interaction.guildId, name)));
    const modulesLine = moduleNames.map((name, i) => `${moduleStatuses[i] ? '🟢' : '🔴'} ${name}`).join('  ') || '_None_';
    const aiEnabled = await isModuleEnabled(interaction.guildId, 'ai');

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle('⚙️ Current Configuration')
      .setDescription('This is a read-only overview. Use each system\'s own `setup`/`settings` command to change it.')
      .addFields(
        { name: '🧩 Modules', value: modulesLine },
        { name: '📈 Leveling', value: `Enabled: ${cfg.leveling.enabled}\nXP: ${cfg.leveling.xpMin}-${cfg.leveling.xpMax} every ${cfg.leveling.cooldownSeconds}s` },
        { name: '👋 Welcome / Goodbye', value: `Welcome: ${cfg.welcome.enabled ? `<#${cfg.welcome.channelId}>` : 'disabled'}\nGoodbye: ${cfg.goodbye.enabled ? `<#${cfg.goodbye.channelId}>` : 'disabled'}` },
        { name: '✅ Verification', value: cfg.verification.enabled ? `Role: <@&${cfg.verification.roleId}> • Min age: ${cfg.verification.minAccountAgeDays}d` : 'disabled' },
        { name: '🎫 Tickets', value: `Types: ${Object.keys(cfg.ticketTypes).join(', ')}, service, quarantineappeal` },
        { name: '💡 Suggestions', value: cfg.suggestions.enabled ? `<#${cfg.suggestions.channelId}>` : 'disabled' },
        { name: '🤖 AI', value: `Module: ${aiEnabled ? 'enabled' : 'disabled'} • Default language: ${cfg.language.default}` },
        { name: '💬 Prefix', value: `\`${cfg.prefix}\`` },
      )
      .setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const cfg           = require('../config');
const repos         = require('../utils/app-repositories');
const { isManager } = require('../utils/app-permissions');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('prefix')
    .setDescription('View or change the prefix used for ! commands')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('new_prefix').setDescription('New prefix (1-5 characters, e.g. ! or ?)').setMaxLength(5)),

  async execute(interaction) {
    const newPrefix = interaction.options.getString('new_prefix');
    const currentPrefix = await repos.getGuildSetting(interaction.guildId, 'prefix', cfg.prefix);

    if (!newPrefix) {
      return interaction.reply({ content: `ℹ️ Current prefix: \`${currentPrefix}\``, ephemeral: true });
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required to change the prefix.', ephemeral: true });
    }
    if (/\s/.test(newPrefix)) return interaction.reply({ content: '❌ Prefix cannot contain whitespace.', ephemeral: true });

    await repos.setGuildSetting(interaction.guildId, 'prefix', newPrefix);
    return interaction.reply({ content: `✅ Prefix changed to \`${newPrefix}\` for this server.`, ephemeral: true });
  },
};

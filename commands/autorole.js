const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const cfg           = require('../config');
const { isManager } = require('../utils/app-permissions');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('autorole')
    .setDescription('Manage roles automatically given to new members')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(s => s.setName('add').setDescription('Add a role to the autorole list')
      .addRoleOption(o => o.setName('role').setDescription('Role to auto-assign on join').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a role from the autorole list')
      .addRoleOption(o => o.setName('role').setDescription('Role to remove').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List current autorole roles')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const roles = [...new Set([cfg.roles.autoRole, ...cfg.autorole.roleIds].filter(Boolean))];
      if (!roles.length) return interaction.reply({ content: 'ℹ️ No autorole roles configured.', ephemeral: true });
      return interaction.reply({ content: `📋 Autorole roles:\n${roles.map(id => `<@&${id}>`).join('\n')}`, ephemeral: true });
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const role = interaction.options.getRole('role');
    if (role.managed) return interaction.reply({ content: '❌ That role is managed by an integration.', ephemeral: true });

    if (sub === 'add') {
      if (cfg.autorole.roleIds.includes(role.id)) return interaction.reply({ content: `ℹ️ ${role} is already an autorole.`, ephemeral: true });
      cfg.autorole.roleIds.push(role.id);
      return interaction.reply({ content: `✅ ${role} will now be given to new members automatically.`, ephemeral: true });
    }

    if (sub === 'remove') {
      const idx = cfg.autorole.roleIds.indexOf(role.id);
      if (idx === -1) return interaction.reply({ content: `ℹ️ ${role} is not an autorole.`, ephemeral: true });
      cfg.autorole.roleIds.splice(idx, 1);
      return interaction.reply({ content: `✅ Removed ${role} from autorole.`, ephemeral: true });
    }
  },
};

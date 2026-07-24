const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('vouchremove')
    .setDescription('Remove vouches from a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o => o.setName('target').setDescription('Member to clear vouches for').setRequired(true))
    .addStringOption(o => o.setName('type').setDescription('Only remove this vouch type (default: all)')
      .addChoices(
        { name: 'Builder', value: 'builder' }, { name: 'Farmer', value: 'farmer' },
        { name: 'Trader', value: 'trader' }, { name: 'Staff', value: 'staff' }, { name: 'General', value: 'general' },
      )),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const type   = interaction.options.getString('type');

    const count = await repos.vouchStore.deleteWhere(v =>
      v.targetId === target.id && v.guildId === interaction.guildId && (!type || v.type === type),
    );

    if (!count) return interaction.reply({ content: `ℹ️ ${target} has no${type ? ` ${type}` : ''} vouches to remove.`, ephemeral: true });

    return interaction.reply({ content: `✅ Removed **${count}**${type ? ` ${type}` : ''} vouch(es) from ${target}.`, ephemeral: true });
  },
};

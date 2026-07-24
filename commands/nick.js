const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isBaseStaff } = require('../utils/app-permissions');
const { applyNickname } = require('./nickname');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('nick')
    .setDescription('Change a member\'s nickname (staff quick-action)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
    .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
    .addStringOption(o => o.setName('nickname').setDescription('New nickname (omit to reset)').setMaxLength(32)),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target   = interaction.options.getUser('target');
    const nickname = interaction.options.getString('nickname') || null;
    return applyNickname(interaction, target, nickname);
  },
};

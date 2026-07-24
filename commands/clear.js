const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isStaff } = require('../utils/helpers');
const { executePurge } = require('./purge');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Quickly delete a number of recent messages (no filters — use /purge for filtered deletion)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName('amount').setDescription('Messages to delete (1–100)').setRequired(true).setMinValue(1).setMaxValue(100)),

  async execute(interaction) {
    if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });

    const amount = interaction.options.getInteger('amount');
    await interaction.deferReply({ ephemeral: true });

    const cutoff = Date.now() - 14 * 86_400_000;
    const fetched = await interaction.channel.messages.fetch({ limit: amount });
    const ids = [...fetched.values()].filter(m => m.createdTimestamp > cutoff).map(m => m.id);

    if (!ids.length) return interaction.editReply('❌ No deletable messages found (all older than 14 days?).');

    return executePurge(interaction, interaction.channel, ids);
  },
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isManager }       = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Set slowmode for a channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(o => o.setName('seconds').setDescription('Slowmode duration in seconds (0 disables)').setRequired(true).setMinValue(0).setMaxValue(21600))
    .addChannelOption(o => o.setName('channel').setDescription('Channel (default: current)')),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const seconds = interaction.options.getInteger('seconds');
    const channel = interaction.options.getChannel('channel') || interaction.channel;

    if (typeof channel.setRateLimitPerUser !== 'function') {
      return interaction.reply({ content: '❌ Slowmode cannot be set on this channel type.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await channel.setRateLimitPerUser(seconds, `Set by ${interaction.user.tag}`);
    } catch (err) {
      return interaction.editReply(`❌ Failed to set slowmode: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Slowmode', reason: `${seconds}s`, extra: { Channel: `<#${channel.id}>` } });

    return interaction.editReply(seconds === 0
      ? `✅ Slowmode disabled in ${channel}.`
      : `✅ Slowmode set to **${seconds}s** in ${channel}.`);
  },
};

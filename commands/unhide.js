const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isManager }       = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('unhide')
    .setDescription('Unhide a previously hidden channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to unhide (default: current)')),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const channel  = interaction.options.getChannel('channel') || interaction.channel;
    const everyone = interaction.guild.roles.everyone;

    const current = channel.permissionOverwrites.cache.get(everyone.id);
    if (!current?.deny?.has(PermissionFlagsBits.ViewChannel)) {
      return interaction.reply({ content: `👁️ ${channel} is not currently hidden.`, ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await channel.permissionOverwrites.edit(everyone, { ViewChannel: null }, { reason: `Unhidden by ${interaction.user.tag}` });
    } catch (err) {
      return interaction.editReply(`❌ Failed to unhide channel: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Channel Unhidden', extra: { Channel: `<#${channel.id}>` } });

    return interaction.editReply(`👁️ Unhidden ${channel}.`);
  },
};

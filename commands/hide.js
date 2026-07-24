const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isManager }       = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('hide')
    .setDescription('Hide a channel from @everyone')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to hide (default: current)')),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const channel  = interaction.options.getChannel('channel') || interaction.channel;
    const everyone = interaction.guild.roles.everyone;

    const current = channel.permissionOverwrites.cache.get(everyone.id);
    if (current?.deny?.has(PermissionFlagsBits.ViewChannel)) {
      return interaction.reply({ content: `👁️ ${channel} is already hidden.`, ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await channel.permissionOverwrites.edit(everyone, { ViewChannel: false }, { reason: `Hidden by ${interaction.user.tag}` });
    } catch (err) {
      return interaction.editReply(`❌ Failed to hide channel: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Channel Hidden', extra: { Channel: `<#${channel.id}>` } });

    return interaction.editReply(`👁️ Hidden ${channel} from @everyone.`);
  },
};

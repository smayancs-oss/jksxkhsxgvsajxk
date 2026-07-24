const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const { isBaseStaff }     = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');
const { COLORS }          = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('Unlock a previously locked channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to unlock (default: current)'))
    .addStringOption(o => o.setName('reason').setDescription('Reason for unlocking')),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const reason  = interaction.options.getString('reason') || 'No reason provided';
    const everyone = interaction.guild.roles.everyone;

    const current = channel.permissionOverwrites.cache.get(everyone.id);
    if (!current?.deny?.has(PermissionFlagsBits.SendMessages)) {
      return interaction.reply({ content: `🔓 ${channel} is not currently locked.`, ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await channel.permissionOverwrites.edit(everyone, { SendMessages: null }, { reason });
    } catch (err) {
      return interaction.editReply(`❌ Failed to unlock channel: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Channel Unlock', reason, extra: { Channel: `<#${channel.id}>` } });

    await channel.send({
      embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS)
        .setTitle('🔓 Channel Unlocked')
        .setDescription(`This channel has been unlocked.\n**Reason:** ${reason}`)
        .setTimestamp()],
    }).catch(() => {});

    return interaction.editReply(`🔓 Unlocked ${channel}.`);
  },
};

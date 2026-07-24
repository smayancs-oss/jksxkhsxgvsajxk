const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const { isBaseStaff }     = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');
const { COLORS }          = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Lock a channel, preventing @everyone from sending messages')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to lock (default: current)'))
    .addStringOption(o => o.setName('reason').setDescription('Reason for locking')),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const reason  = interaction.options.getString('reason') || 'No reason provided';
    const everyone = interaction.guild.roles.everyone;

    const current = channel.permissionOverwrites.cache.get(everyone.id);
    if (current?.deny?.has(PermissionFlagsBits.SendMessages)) {
      return interaction.reply({ content: `🔒 ${channel} is already locked.`, ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await channel.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason });
    } catch (err) {
      return interaction.editReply(`❌ Failed to lock channel: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Channel Lock', reason, extra: { Channel: `<#${channel.id}>` } });

    await channel.send({
      embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
        .setTitle('🔒 Channel Locked')
        .setDescription(`This channel has been locked by staff.\n**Reason:** ${reason}`)
        .setTimestamp()],
    }).catch(() => {});

    return interaction.editReply(`🔒 Locked ${channel}.`);
  },
};

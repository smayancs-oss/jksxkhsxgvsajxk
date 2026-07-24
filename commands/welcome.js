const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

const cfg           = require('../config');
const { isManager } = require('../utils/app-permissions');
const { buildWelcomeEmbed } = require('../services/welcome.service');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('welcome')
    .setDescription('Welcome message management')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand(s => s.setName('setup').setDescription('Configure the welcome message')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to post welcomes in').addChannelTypes(ChannelType.GuildText))
      .addStringOption(o => o.setName('message').setDescription('Message. Placeholders: {user} {username} {server} {membercount}').setMaxLength(1000))
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable/disable welcome messages')))

    .addSubcommand(s => s.setName('preview').setDescription('Preview the current welcome message'))
    .addSubcommand(s => s.setName('test').setDescription('Send a real test welcome message for you')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });

      const channel = interaction.options.getChannel('channel');
      const message = interaction.options.getString('message');
      const enabled = interaction.options.getBoolean('enabled');

      if (channel) cfg.welcome.channelId = channel.id;
      if (message) cfg.welcome.message = message;
      if (enabled !== null) cfg.welcome.enabled = enabled;
      if (!cfg.welcome.channelId) cfg.welcome.enabled = false;
      else if (enabled === null && channel) cfg.welcome.enabled = true;

      return interaction.reply({
        content: `✅ Welcome settings updated.\n**Enabled:** ${cfg.welcome.enabled}\n**Channel:** ${cfg.welcome.channelId ? `<#${cfg.welcome.channelId}>` : '_Not set_'}\n**Message:** ${cfg.welcome.message}`,
        ephemeral: true,
      });
    }

    if (sub === 'preview' || sub === 'test') {
      const embed = buildWelcomeEmbed(cfg.welcome, interaction.member, interaction.guild);
      if (sub === 'preview') return interaction.reply({ content: '👀 Preview (only visible to you):', embeds: [embed], ephemeral: true });

      if (!cfg.welcome.channelId) return interaction.reply({ content: '❌ No welcome channel configured — use `/welcome setup` first.', ephemeral: true });
      const channel = await interaction.guild.channels.fetch(cfg.welcome.channelId).catch(() => null);
      if (!channel) return interaction.reply({ content: '❌ Configured welcome channel not found.', ephemeral: true });

      await channel.send({ embeds: [embed] });
      return interaction.reply({ content: `✅ Test welcome sent in ${channel}.`, ephemeral: true });
    }
  },
};

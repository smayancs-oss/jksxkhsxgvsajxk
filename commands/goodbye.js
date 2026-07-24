const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

const cfg           = require('../config');
const { isManager } = require('../utils/app-permissions');
const { buildGoodbyeEmbed } = require('../services/welcome.service');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('goodbye')
    .setDescription('Goodbye message management')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand(s => s.setName('setup').setDescription('Configure the goodbye message')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to post goodbyes in').addChannelTypes(ChannelType.GuildText))
      .addStringOption(o => o.setName('message').setDescription('Message. Placeholders: {user} {username} {server} {membercount}').setMaxLength(1000))
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable/disable goodbye messages')))

    .addSubcommand(s => s.setName('test').setDescription('Send a real test goodbye message for you')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('channel');
      const message = interaction.options.getString('message');
      const enabled = interaction.options.getBoolean('enabled');

      if (channel) cfg.goodbye.channelId = channel.id;
      if (message) cfg.goodbye.message = message;
      if (enabled !== null) cfg.goodbye.enabled = enabled;
      if (!cfg.goodbye.channelId) cfg.goodbye.enabled = false;
      else if (enabled === null && channel) cfg.goodbye.enabled = true;

      return interaction.reply({
        content: `✅ Goodbye settings updated.\n**Enabled:** ${cfg.goodbye.enabled}\n**Channel:** ${cfg.goodbye.channelId ? `<#${cfg.goodbye.channelId}>` : '_Not set_'}\n**Message:** ${cfg.goodbye.message}`,
        ephemeral: true,
      });
    }

    if (sub === 'test') {
      if (!cfg.goodbye.channelId) return interaction.reply({ content: '❌ No goodbye channel configured — use `/goodbye setup` first.', ephemeral: true });
      const channel = await interaction.guild.channels.fetch(cfg.goodbye.channelId).catch(() => null);
      if (!channel) return interaction.reply({ content: '❌ Configured goodbye channel not found.', ephemeral: true });

      await channel.send({ embeds: [buildGoodbyeEmbed(cfg.goodbye, interaction.member, interaction.guild)] });
      return interaction.reply({ content: `✅ Test goodbye sent in ${channel}.`, ephemeral: true });
    }
  },
};

const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg            = require('../config');
const { getModLogChannel } = require('../utils/effective-config');
const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');
const { COLORS }     = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('pingprot')
    .setDescription('Ping protection management')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

    .addSubcommand(s => s.setName('add').setDescription('Protect a user or role from being pinged')
      .addMentionableOption(o => o.setName('target').setDescription('User or role to protect').setRequired(true)))

    .addSubcommand(s => s.setName('remove').setDescription('Remove ping protection')
      .addMentionableOption(o => o.setName('target').setDescription('User or role to unprotect').setRequired(true))),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const sub    = interaction.options.getSubcommand();
    const target = interaction.options.getMentionable('target');
    const isRole = target.constructor.name === 'Role' || !!target.permissions; // discord.js Role has `.permissions`
    const targetType = isRole ? 'role' : 'user';

    if (sub === 'add') {
      const existing = await repos.isPingProtected(target.id, interaction.guildId);
      if (existing) return interaction.reply({ content: `ℹ️ ${target} is already ping-protected.`, ephemeral: true });

      await repos.addPingProtection(target.id, targetType, interaction.guildId, interaction.user.id);

      const modLogChannelId = await getModLogChannel(interaction.guildId);
        if (modLogChannelId) {
          const ch = await interaction.guild.channels.fetch(modLogChannelId).catch(() => null);
        if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setTitle('🛡️ Ping Protection Added')
          .addFields({ name: 'Target', value: `${target} (${targetType})`, inline: true }, { name: 'By', value: interaction.user.tag, inline: true }).setTimestamp()] });
      }

      return interaction.reply({ content: `✅ ${target} is now ping-protected.`, ephemeral: true });
    }

    if (sub === 'remove') {
      const removed = await repos.removePingProtection(target.id, interaction.guildId);
      if (!removed) return interaction.reply({ content: `ℹ️ ${target} was not ping-protected.`, ephemeral: true });

      return interaction.reply({ content: `✅ Removed ping protection from ${target}.`, ephemeral: true });
    }
  },
};

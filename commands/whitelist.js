const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg              = require('../config');
const { getModLogChannel } = require('../utils/effective-config');
const repos            = require('../utils/app-repositories');
const { isManager }    = require('../utils/app-permissions');
const { COLORS }       = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('whitelist')
    .setDescription('Whitelist a user, bypassing automated security actions')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o => o.setName('target').setDescription('User to whitelist').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason')),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const reason = interaction.options.getString('reason');

    if (await repos.isWhitelisted(target.id, interaction.guildId)) {
      return interaction.reply({ content: `ℹ️ ${target} is already whitelisted.`, ephemeral: true });
    }

    await repos.addWhitelist(target.id, interaction.guildId, interaction.user.id, reason);

    const modLogChannelId = await getModLogChannel(interaction.guildId);
      if (modLogChannelId) {
        const ch = await interaction.guild.channels.fetch(modLogChannelId).catch(() => null);
      if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setTitle('✅ User Whitelisted')
        .addFields(
          { name: 'Target', value: `${target.tag} (${target.id})`, inline: true },
          { name: 'By', value: interaction.user.tag, inline: true },
          { name: 'Reason', value: reason || 'No reason given' },
        ).setTimestamp()] });
    }

    return interaction.reply({ content: `✅ Whitelisted ${target}.`, ephemeral: true });
  },
};

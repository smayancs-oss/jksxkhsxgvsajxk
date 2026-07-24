const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg            = require('../config');
const { getModLogChannel } = require('../utils/effective-config');
const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');
const { COLORS }     = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('unwhitelist')
    .setDescription('Remove a user from the whitelist')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o => o.setName('target').setDescription('User to remove').setRequired(true)),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const target  = interaction.options.getUser('target');
    const removed = await repos.removeWhitelist(target.id, interaction.guildId);
    if (!removed) return interaction.reply({ content: `ℹ️ ${target} is not whitelisted.`, ephemeral: true });

    const modLogChannelId = await getModLogChannel(interaction.guildId);
      if (modLogChannelId) {
        const ch = await interaction.guild.channels.fetch(modLogChannelId).catch(() => null);
      if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER).setTitle('❌ Whitelist Removed')
        .addFields(
          { name: 'Target', value: `${target.tag} (${target.id})`, inline: true },
          { name: 'By', value: interaction.user.tag, inline: true },
        ).setTimestamp()] });
    }

    return interaction.reply({ content: `✅ Removed ${target} from the whitelist.`, ephemeral: true });
  },
};

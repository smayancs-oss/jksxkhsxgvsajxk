const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg            = require('../config');
const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');
const { COLORS }     = require('../utils/app-constants');

async function buildStaffListEmbed(guild) {
  const staffRoleIds = cfg.management.staffRoles ?? [];
  const embed = new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`📋 ${guild.name} Staff List`)
    .setTimestamp();

  if (!staffRoleIds.length) {
    embed.setDescription('⚠️ No staff roles are configured (`MGMT_STAFF_ROLES`).');
    return embed;
  }

  // Highest rank first
  for (let i = staffRoleIds.length - 1; i >= 0; i--) {
    const role = guild.roles.cache.get(staffRoleIds[i]);
    if (!role) continue;
    const members = [...role.members.values()].filter(m =>
      // Only show the member under their highest rank, not every rank they hold
      staffRoleIds.slice(i + 1).every(higherId => !m.roles.cache.has(higherId)),
    );
    embed.addFields({
      name:  `${role.name} (${members.length})`,
      value: members.length ? members.map(m => `<@${m.id}>`).join('\n') : '_None_',
    });
  }

  return embed;
}

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('staff_list')
    .setDescription('Post or update the staff list embed')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName('channel').setDescription('Channel to post/update in (default: configured staff list channel)')),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const channelId = interaction.options.getChannel('channel')?.id || cfg.staffList.channelId;
    if (!channelId) return interaction.reply({ content: '❌ No channel configured. Provide `channel` or set `STAFF_LIST_CHANNEL_ID`.', ephemeral: true });

    const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);
    if (!channel) return interaction.reply({ content: '❌ Configured staff list channel not found.', ephemeral: true });

    await interaction.deferReply({ ephemeral: true });
    const embed = await buildStaffListEmbed(interaction.guild);

    const existing = await repos.getStaffListRecord(interaction.guildId);
    if (existing?.messageId && existing.channelId === channel.id) {
      const msg = await channel.messages.fetch(existing.messageId).catch(() => null);
      if (msg) {
        await msg.edit({ embeds: [embed] });
        return interaction.editReply(`✅ Updated the staff list in ${channel}.`);
      }
    }

    const sent = await channel.send({ embeds: [embed] });
    await repos.setStaffListRecord(interaction.guildId, sent.id, channel.id);
    return interaction.editReply(`✅ Posted the staff list in ${channel}.`);
  },
};

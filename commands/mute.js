const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const cfg                 = require('../config');
const { isBaseStaff, canModerate } = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Mute a member using the configured muted role (persists until /unmute)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Member to mute').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for muting')),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }
    if (!cfg.moderation.mutedRoleId) {
      return interaction.reply({ content: '❌ No muted role configured — set `MUTED_ROLE_ID` in the environment.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });
    if (member.roles.cache.has(cfg.moderation.mutedRoleId)) {
      return interaction.reply({ content: `ℹ️ ${target} is already muted.`, ephemeral: true });
    }
    if (!member.manageable) return interaction.reply({ content: '❌ I cannot manage this member — check role hierarchy.', ephemeral: true });
    if (!canModerate(interaction.member, member)) {
      return interaction.reply({ content: '❌ You cannot mute a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await member.roles.add(cfg.moderation.mutedRoleId, `${reason} — by ${interaction.user.tag}`);
    } catch (err) {
      return interaction.editReply(`❌ Failed to mute: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Mute', target, reason });

    try { await target.send(`🔇 You have been muted in **${interaction.guild.name}**.\n**Reason:** ${reason}`); } catch { /* DMs closed */ }

    return interaction.editReply(`🔇 Muted ${target}. **Reason:** ${reason}`);
  },
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const cfg                  = require('../config');
const { isBaseStaff, canModerate } = require('../utils/app-permissions');
const { recordModAction }  = require('../utils/mod-log');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('unmute')
    .setDescription('Unmute a member (clears timeout and/or muted role)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Member to unmute').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for unmuting')),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });
    if (!canModerate(interaction.member, member)) {
      return interaction.reply({ content: '❌ You cannot manage a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    const wasTimedOut = member.communicationDisabledUntilTimestamp && member.communicationDisabledUntilTimestamp > Date.now();
    const mutedRoleId = cfg.moderation.mutedRoleId;
    const hasMutedRole = mutedRoleId && member.roles.cache.has(mutedRoleId);

    if (!wasTimedOut && !hasMutedRole) {
      return interaction.reply({ content: `ℹ️ ${target} is not currently muted.`, ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      if (wasTimedOut) await member.timeout(null, reason);
      if (hasMutedRole) await member.roles.remove(mutedRoleId, reason);
    } catch (err) {
      return interaction.editReply(`❌ Failed to unmute: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Unmute', target, reason });

    try {
      await target.send(`🔊 You have been unmuted in **${interaction.guild.name}**.\n**Reason:** ${reason}`);
    } catch { /* DMs closed — ignore */ }

    return interaction.editReply(`✅ Unmuted ${target}.`);
  },
};

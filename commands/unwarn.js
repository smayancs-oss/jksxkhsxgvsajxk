const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const repos               = require('../utils/app-repositories');
const { isBaseStaff, canModerate } = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('unwarn')
    .setDescription('Remove a member\'s most recent active warning/strike')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true)),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');

    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (targetMember && !canModerate(interaction.member, targetMember)) {
      return interaction.reply({ content: '❌ You cannot manage warnings for a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    const active = await repos.getActiveStrikes(target.id, interaction.guildId);

    if (!active.length) return interaction.reply({ content: `ℹ️ ${target} has no active warnings/strikes.`, ephemeral: true });

    const mostRecent = active.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    await repos.removeStrike(mostRecent.id, interaction.user.id);

    await recordModAction(interaction, { action: 'Unwarn', target, reason: mostRecent.reason });

    return interaction.reply(`✅ Removed 1 warning/strike from ${target} (was: "${mostRecent.reason}"). **${active.length - 1}** remain active.`);
  },
};

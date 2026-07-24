const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isBaseStaff, canModerate } = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');
const { parseDuration }   = require('../utils/validators');

const MAX_TIMEOUT_MS = 2_419_200_000; // 28 days — Discord's hard cap

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout a member for a fixed duration')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Member to timeout').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration, e.g. 10m, 1h, 2d (max 28d)').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the timeout')),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const durationMs = parseDuration(interaction.options.getString('duration'));
    const reason = interaction.options.getString('reason') || 'No reason provided';

    if (!durationMs) return interaction.reply({ content: '❌ Invalid duration. Try `10m`, `1h`, `2d`.', ephemeral: true });

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });
    if (!member.moderatable) return interaction.reply({ content: '❌ I cannot timeout this member — check role hierarchy.', ephemeral: true });
    if (!canModerate(interaction.member, member)) {
      return interaction.reply({ content: '❌ You cannot timeout a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    const clampedMs = Math.min(durationMs, MAX_TIMEOUT_MS);
    await interaction.deferReply({ ephemeral: true });

    try {
      await member.timeout(clampedMs, `${reason} — by ${interaction.user.tag}`);
    } catch (err) {
      return interaction.editReply(`❌ Failed to timeout: ${err.message}`);
    }

    await recordModAction(interaction, { action: 'Timeout', target, reason, extra: { Duration: interaction.options.getString('duration') } });

    try { await target.send(`⏱️ You have been timed out in **${interaction.guild.name}**.\n**Duration:** ${interaction.options.getString('duration')}\n**Reason:** ${reason}`); } catch { /* DMs closed */ }

    return interaction.editReply(`⏱️ Timed out ${target} for **${interaction.options.getString('duration')}**. **Reason:** ${reason}`);
  },
};

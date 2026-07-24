const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const cfg                  = require('../config');
const repos                = require('../utils/app-repositories');
const { isBaseStaff, canModerate } = require('../utils/app-permissions');
const { recordModAction, logAutoModAction } = require('../utils/mod-log');
const { logger }           = require('../utils/logger');

/** Finds the escalation ladder rung this active-strike count just reached, if any. */
function findEscalationRung(activeCount) {
  const { ladder } = cfg.moderation.escalation;
  return ladder.find(rung => rung.atStrikes === activeCount) || null;
}

function formatDuration(ms) {
  const hours = ms / (60 * 60 * 1000);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Warn a member (recorded alongside strikes)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Member to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the warning').setRequired(true)),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const reason = interaction.options.getString('reason');

    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (targetMember && !canModerate(interaction.member, targetMember)) {
      return interaction.reply({ content: '❌ You cannot warn a staff member who outranks or matches your own staff rank.', ephemeral: true });
    }

    await repos.createStrike({ userId: target.id, guildId: interaction.guildId, reason, issuerUsername: interaction.user.tag, source: 'warn' });
    const active = await repos.getActiveStrikes(target.id, interaction.guildId);

    await recordModAction(interaction, { action: 'Warn', target, reason, extra: { 'Active Warnings/Strikes': String(active.length) } });

    try { await target.send(`⚠️ You have been warned in **${interaction.guild.name}**.\n**Reason:** ${reason}`); } catch { /* DMs closed */ }

    let escalationNote = '';

    if (cfg.moderation.escalation.enabled && targetMember) {
      const rung = findEscalationRung(active.length);
      if (rung && targetMember.moderatable) {
        try {
          await targetMember.timeout(rung.timeoutMs, `Automatic escalation — ${active.length} active warnings`);
          await logAutoModAction(interaction.guild, {
            action: 'Auto-Escalation Timeout',
            target,
            reason: `Reached ${active.length} active warnings`,
            extra: { Duration: formatDuration(rung.timeoutMs) },
          });
          try {
            await target.send(`⏱️ You have been automatically timed out in **${interaction.guild.name}** for **${formatDuration(rung.timeoutMs)}** after reaching **${active.length}** active warnings.`);
          } catch { /* DMs closed */ }
          escalationNote = `\n\n⚠️ **Auto-escalation triggered:** timed out for ${formatDuration(rung.timeoutMs)} (${active.length} active warnings).`;
        } catch (err) {
          logger.error('[Warn] Auto-escalation timeout failed:', err);
        }
      } else if (rung && !targetMember.moderatable) {
        escalationNote = `\n\n⚠️ This member reached ${active.length} active warnings (escalation threshold), but I cannot time them out — check role hierarchy.`;
      }
    }

    return interaction.reply(`⚠️ Warned ${target}. They now have **${active.length}** active warning(s)/strike(s). **Reason:** ${reason}${escalationNote}`);
  },
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const cfg               = require('../config');
const repos             = require('../utils/app-repositories');
const { isHighStaff }   = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');
const { logger }        = require('../utils/logger');

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('quarantine')
    .setDescription('Quarantine management')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)

    .addSubcommand(s => s.setName('add').setDescription('Quarantine a user (strips roles, applies quarantine role)')
      .addUserOption(o => o.setName('target').setDescription('Member to quarantine').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))

    .addSubcommand(s => s.setName('remove').setDescription('Remove quarantine from a user')
      .addUserOption(o => o.setName('target').setDescription('Member to release').setRequired(true))
      .addBooleanOption(o => o.setName('restore_roles').setDescription('Restore their previously saved roles (default: true)'))),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }
    if (!cfg.moderation.quarantineRoleId) {
      return interaction.reply({ content: '❌ `moderation.quarantineRoleId` is not configured. Set `QUARANTINE_ROLE_ID` in your environment.', ephemeral: true });
    }

    const sub    = interaction.options.getSubcommand();
    const target = interaction.options.getUser('target');
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });

    if (sub === 'add') {
      const reason = interaction.options.getString('reason');

      const existing = await repos.getActiveQuarantine(target.id, interaction.guildId);
      if (existing) return interaction.reply({ content: `ℹ️ ${target} is already quarantined.`, ephemeral: true });

      if (!member.manageable) return interaction.reply({ content: '❌ I cannot manage this member — check role hierarchy.', ephemeral: true });

      await interaction.deferReply({ ephemeral: true });

      const savedRoleIds = member.roles.cache
        .filter(r => r.id !== interaction.guild.id && r.id !== cfg.moderation.quarantineRoleId)
        .map(r => r.id);

      try {
        await member.roles.set([cfg.moderation.quarantineRoleId], `Quarantined by ${interaction.user.tag}: ${reason}`);
      } catch (err) {
        return interaction.editReply(`❌ Failed to apply quarantine: ${err.message}`);
      }

      await repos.addQuarantine(target.id, interaction.guildId, interaction.user.id, reason, savedRoleIds);
      await recordModAction(interaction, { action: 'Quarantine', target, reason, extra: { 'Roles Saved': String(savedRoleIds.length) } });

      try { await target.send(`🚧 You have been quarantined in **${interaction.guild.name}**.\n**Reason:** ${reason}`); } catch { /* DMs closed */ }

      return interaction.editReply(`🚧 Quarantined ${target}. Saved ${savedRoleIds.length} role(s) for restoration.`);
    }

    if (sub === 'remove') {
      const restoreRoles = interaction.options.getBoolean('restore_roles') ?? true;

      const active = await repos.getActiveQuarantine(target.id, interaction.guildId);
      if (!active) return interaction.reply({ content: `ℹ️ ${target} is not currently quarantined.`, ephemeral: true });

      await interaction.deferReply({ ephemeral: true });

      try {
        const nextRoles = restoreRoles ? active.savedRoleIds.filter(id => interaction.guild.roles.cache.has(id)) : [];
        await member.roles.set(nextRoles, `Quarantine removed by ${interaction.user.tag}`);
      } catch (err) {
        logger.error('[Quarantine] Failed to restore roles:', err);
        return interaction.editReply(`❌ Failed to remove quarantine: ${err.message}`);
      }

      await repos.removeQuarantine(active.id, interaction.user.id);
      await recordModAction(interaction, { action: 'Quarantine Removed', target, reason: `Roles restored: ${restoreRoles}` });

      try { await target.send(`✅ Your quarantine in **${interaction.guild.name}** has been lifted.`); } catch { /* DMs closed */ }

      return interaction.editReply(`✅ Removed quarantine from ${target}.${restoreRoles ? ` Restored ${active.savedRoleIds.length} saved role(s).` : ' Roles were not restored.'}`);
    }
  },
};

const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const cfg          = require('../config');
const repos        = require('../utils/app-repositories');
const { isManager, getStaffRoleIndex } = require('../utils/app-permissions');
const { ts, encodePayload, decodePayload } = require('../utils/helpers');
const { COLORS }   = require('../utils/app-constants');
const { logger }   = require('../utils/logger');
const { getModLogChannel } = require('../utils/effective-config');

async function logAction(interaction, text, reason) {
  const modLogChannelId = await getModLogChannel(interaction.guildId);
  if (!modLogChannelId) return;
  try {
    const ch = await interaction.guild.channels.fetch(modLogChannelId);
    await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📋 Management Action')
      .addFields(
        { name: 'Action',    value: text,                   inline: false },
        { name: 'Reason',    value: reason || 'None',       inline: false },
        { name: 'By',        value: interaction.user.tag,   inline: true  },
        { name: 'At',        value: ts(Date.now(), 'F'),    inline: true  },
      ).setTimestamp()] });
  } catch { /* ignore */ }
}

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('manage')
    .setDescription('Staff management')

    .addSubcommand(s => s.setName('promote').setDescription('Promote a staff member')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))

    .addSubcommand(s => s.setName('demote').setDescription('Demote a staff member')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))

    .addSubcommand(s => s.setName('suspend').setDescription('Suspend a staff member')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))

    .addSubcommand(s => s.setName('unsuspend').setDescription('Unsuspend a staff member')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason')))

    .addSubcommand(s => s.setName('strike').setDescription('Issue a strike')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))

    .addSubcommand(s => s.setName('remove-strike').setDescription('Remove a strike')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addStringOption(o => o.setName('strike_id').setDescription('Strike ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('view').setDescription('View a member\'s record')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))),

  async execute(interaction, client) {
    if (interaction.isAutocomplete()) {
      const target = interaction.options.getUser('target');
      if (!target) return interaction.respond([]);
      const active = await repos.getActiveStrikes(target.id, interaction.guildId);
      return interaction.respond(
        active.slice(0, 25).map((s, i) => ({
          name:  `#${i + 1} — ${s.reason.slice(0, 60)} (${new Date(s.createdAt).toLocaleDateString()})`,
          value: s.id,
        })),
      );
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Manager permission required.', ephemeral: true });
    }

    const sub    = interaction.options.getSubcommand();
    const target = interaction.options.getUser('target');
    const reason = interaction.options.getString('reason') ?? '';

    // ── view ─────────────────────────────────────────────────
    if (sub === 'view') {
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.reply({ content: '❌ Member not found.', ephemeral: true });

      const [active, all] = await Promise.all([
        repos.getActiveStrikes(target.id, interaction.guildId),
        repos.getAllStrikes(target.id, interaction.guildId),
      ]);
      const expired = all.filter(s => !active.find(a => a.id === s.id));

      return interaction.reply({ ephemeral: true, embeds: [
        new EmbedBuilder().setColor(COLORS.NEUTRAL).setTitle(`📋 Record — ${target.username}`)
          .setThumbnail(target.displayAvatarURL())
          .addFields(
            { name: `Active Strikes (${active.length})`,  value: active.length  ? active.map((s, i)  => `**#${i + 1}** ${s.reason} — ${ts(s.createdAt)}`).join('\n')  : 'None', inline: false },
            { name: `Expired Strikes (${expired.length})`, value: expired.length ? expired.map((s, i) => `~~**#${i + 1}** ${s.reason}~~ — ${ts(s.createdAt)}`).join('\n') : 'None', inline: false },
            { name: 'Suspended', value: member.roles.cache.has(cfg.management.suspendedRoleId ?? '') ? 'Yes' : 'No', inline: true },
          ).setTimestamp(),
      ] });
    }

    // ── strike ────────────────────────────────────────────────
    if (sub === 'strike') {
      const strike = await repos.createStrike({ userId: target.id, guildId: interaction.guildId, reason, issuerUsername: interaction.user.tag });
      try {
        await target.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
          .setTitle('🚨 Strike Issued').setDescription(`**Reason:** ${reason}`).setTimestamp()] });
      } catch { /* ignore */ }
      await logAction(interaction, `🚨 Strike issued to ${target.username}`, reason);
      return interaction.reply({ content: `✅ Strike issued to ${target} (ID: \`${strike.id}\`).`, ephemeral: true });
    }

    // ── remove-strike ─────────────────────────────────────────
    if (sub === 'remove-strike') {
      const strikeId = interaction.options.getString('strike_id');
      await repos.removeStrike(strikeId, interaction.user.id);
      await logAction(interaction, `🗑️ Strike removed from ${target.username}`, reason);
      return interaction.reply({ content: `✅ Strike removed.`, ephemeral: true });
    }

    // ── Destructive actions with confirmation ─────────────────
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found.', ephemeral: true });

    const mgmt        = cfg.management;
    const currentIdx  = getStaffRoleIndex(member);
    let   newRoleId   = null;
    let   description = '';

    if (sub === 'promote') {
      if (currentIdx < 0 || currentIdx >= mgmt.staffRoles.length - 1) {
        return interaction.reply({ content: '❌ Cannot promote further.', ephemeral: true });
      }
      const newIdx  = currentIdx + 1;
      if (newIdx >= (mgmt.managerThresholdIndex ?? 5) && !member.roles.cache.has(mgmt.highStaffRoleId ?? '')) {
        return interaction.reply({ content: '❌ Promoting to this rank requires High Staff approval.', ephemeral: true });
      }
      newRoleId   = mgmt.staffRoles[newIdx];
      description = `Promote **${target.username}** → <@&${newRoleId}>\n**Reason:** ${reason}`;
    }
    if (sub === 'demote') {
      if (currentIdx <= 0) return interaction.reply({ content: '❌ Cannot demote further.', ephemeral: true });
      newRoleId   = mgmt.staffRoles[currentIdx - 1];
      description = `Demote **${target.username}** → <@&${newRoleId}>\n**Reason:** ${reason}`;
    }
    if (sub === 'suspend')   description = `Suspend **${target.username}**\n**Reason:** ${reason}`;
    if (sub === 'unsuspend') description = `Remove suspension from **${target.username}**${reason ? `\n**Reason:** ${reason}` : ''}`;

    const payload = encodePayload({ action: sub, targetId: target.id, newRoleId, reason });
    const row     = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`mgmt:confirm:${payload}`).setLabel('✅ Confirm').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('mgmt:cancel').setLabel('❌ Cancel').setStyle(ButtonStyle.Danger),
    );

    return interaction.reply({ ephemeral: true, embeds: [
      new EmbedBuilder().setColor(COLORS.WARNING).setTitle(`⚠️ Confirm — ${sub.toUpperCase()}`).setDescription(description),
    ], components: [row] });
  },

  async handleButton(interaction, client) {
    const id = interaction.customId;
    if (id === 'mgmt:cancel') return interaction.update({ content: '❌ Cancelled.', embeds: [], components: [] });

    if (id.startsWith('mgmt:confirm:')) {
      const { action, targetId, newRoleId, reason } = decodePayload(id.replace('mgmt:confirm:', ''));
      const member = await interaction.guild.members.fetch(targetId).catch(() => null);
      if (!member) return interaction.update({ content: '❌ Member not found.', components: [] });

      await interaction.deferUpdate();
      try {
        const mgmt = cfg.management;
        if (action === 'promote' || action === 'demote') {
          const toRemove = mgmt.staffRoles.filter(r => member.roles.cache.has(r));
          if (toRemove.length) await member.roles.remove(toRemove);
          if (newRoleId) await member.roles.add(newRoleId);
        }
        if (action === 'suspend'   && mgmt.suspendedRoleId) await member.roles.add(mgmt.suspendedRoleId);
        if (action === 'unsuspend' && mgmt.suspendedRoleId) await member.roles.remove(mgmt.suspendedRoleId);

        await logAction(interaction, `${action.toUpperCase()} — ${member.user.username}`, reason);

        try {
          await member.user.send({ embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
            .setTitle(`📣 ${action.toUpperCase()}`)
            .setDescription(`You have been **${action}d**${reason ? `: ${reason}` : '.'}`).setTimestamp()] });
        } catch { /* ignore */ }

        return interaction.editReply({ content: `✅ ${action} complete for <@${targetId}>.`, components: [], embeds: [] });
      } catch (err) {
        logger.error('[Manage] Role change error:', err);
        return interaction.editReply({ content: '❌ Failed. Check bot permissions.', components: [] });
      }
    }
  },
};

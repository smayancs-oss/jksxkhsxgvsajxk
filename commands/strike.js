const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const cfg        = require('../config');
const repos      = require('../utils/app-repositories');
const { isStaff, ts, encodePayload, decodePayload } = require('../utils/helpers');
const { isManager }   = require('../utils/app-permissions');
const { COLORS }      = require('../utils/app-constants');
const { getModLogChannel } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('strike')
    .setDescription('Manage staff strikes')

    .addSubcommand(s => s.setName('add').setDescription('Issue a strike')
      .addUserOption(o => o.setName('target').setDescription('Staff member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))

    .addSubcommand(s => s.setName('list').setDescription('List strikes for a user')
      .addUserOption(o => o.setName('target').setDescription('Staff member').setRequired(true)))

    .addSubcommand(s => s.setName('clear').setDescription('Clear all strikes for a user (High Staff only)')
      .addUserOption(o => o.setName('target').setDescription('Staff member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true))),

  async execute(interaction, client) {
    if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });

    const sub    = interaction.options.getSubcommand();
    const target = interaction.options.getUser('target');

    if (sub === 'add') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Manager+ required to issue strikes.', ephemeral: true });
      const reason = interaction.options.getString('reason');
      await repos.createStrike({ userId: target.id, guildId: interaction.guildId, reason, issuerUsername: interaction.user.tag });
      const active = await repos.getActiveStrikes(target.id, interaction.guildId);

      try { await target.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
        .setTitle('🚨 Strike Issued').setDescription(`**Reason:** ${reason}\n\n**Active strikes:** ${active.length}`).setTimestamp()] }); } catch { /* ignore */ }

      const modLogChannelId = await getModLogChannel(interaction.guildId);
      if (modLogChannelId) {
        try {
          const ch = await interaction.guild.channels.fetch(modLogChannelId);
          await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
            .setTitle('🚨 Strike Issued')
            .addFields(
              { name: 'Target',         value: `<@${target.id}> (${target.username})`, inline: true },
              { name: 'Active Strikes', value: `${active.length}`,                     inline: true },
              { name: 'Reason',         value: reason },
              { name: 'Issued By',      value: interaction.user.tag,                   inline: true },
            ).setTimestamp()] });
        } catch { /* ignore */ }
      }

      return interaction.reply({ content: `✅ Strike issued to ${target}. They now have **${active.length}** active strike(s).`, ephemeral: true });
    }

    if (sub === 'list') {
      const all  = await repos.getAllStrikes(target.id, interaction.guildId);
      const active  = await repos.getActiveStrikes(target.id, interaction.guildId);
      const expired = all.filter(s => !s.removedAt && !active.find(a => a.id === s.id));
      const removed = all.filter(s => s.removedAt);

      return interaction.reply({ ephemeral: true, embeds: [
        new EmbedBuilder().setColor(COLORS.DANGER)
          .setTitle(`🚨 Strikes — ${target.username}`)
          .setThumbnail(target.displayAvatarURL())
          .addFields(
            { name: `Active (${active.length})`,  value: active.length  ? active.map((s, i)  => `**#${i + 1}** ${s.reason}\n*by ${s.issuerUsername} — ${ts(s.createdAt)}*`).join('\n\n')  : 'None', inline: false },
            { name: `Expired (${expired.length})`, value: expired.length ? expired.map((s, i) => `**#${i + 1}** ${s.reason}\n*Expired — ${ts(s.createdAt)}*`).join('\n\n') : 'None',              inline: false },
            { name: `Removed (${removed.length})`, value: removed.length ? removed.map((s, i) => `~~**#${i + 1}** ${s.reason}~~ *removed ${ts(s.removedAt)}*`).join('\n\n') : 'None',            inline: false },
          ).setTimestamp(),
      ] });
    }

    if (sub === 'clear') {
      if (!interaction.member.roles.cache.has(cfg.management.highStaffRoleId ?? '')) {
        return interaction.reply({ content: '❌ High Staff permission required to clear all strikes.', ephemeral: true });
      }
      const reason = interaction.options.getString('reason');
      const active = await repos.getActiveStrikes(target.id, interaction.guildId);
      if (!active.length) return interaction.reply({ content: `ℹ️ ${target} has no active strikes to clear.`, ephemeral: true });

      const payload = encodePayload({ targetId: target.id, reason });
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`strike:clearconfirm:${payload}`).setLabel(`🗑️ Confirm Clear (${active.length})`).setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('strike:clearcancel').setLabel('✖ Cancel').setStyle(ButtonStyle.Secondary),
      );

      return interaction.reply({
        ephemeral: true,
        embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
          .setTitle('⚠️ Confirm Strike Clear')
          .setDescription(`Clear **${active.length}** active strike(s) from ${target}?\n**Reason:** ${reason}`)
          .setFooter({ text: 'Expires in 30 seconds.' })],
        components: [row],
      });
    }
  },

  async handleButton(interaction) {
    const id = interaction.customId;
    if (id === 'strike:clearcancel') return interaction.update({ content: '✖ Cancelled.', embeds: [], components: [] });

    if (id.startsWith('strike:clearconfirm:')) {
      if (!interaction.member.roles.cache.has(cfg.management.highStaffRoleId ?? '')) {
        return interaction.update({ content: '❌ High Staff permission required.', components: [] });
      }
      const { targetId, reason } = decodePayload(id.replace('strike:clearconfirm:', ''));
      const count = await repos.strikeStore.deleteWhere(s => s.userId === targetId && s.guildId === interaction.guildId);

      const modLogChannelId2 = await getModLogChannel(interaction.guildId);
      if (modLogChannelId2) {
        const ch = await interaction.guild.channels.fetch(modLogChannelId2).catch(() => null);
        if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setTitle('🗑️ Strikes Cleared')
          .addFields(
            { name: 'Target', value: `<@${targetId}>`, inline: true },
            { name: 'By', value: interaction.user.tag, inline: true },
            { name: 'Count', value: `${count}`, inline: true },
            { name: 'Reason', value: reason },
          ).setTimestamp()] });
      }

      return interaction.update({ content: `✅ Cleared **${count}** strike(s) from <@${targetId}>.`, embeds: [], components: [] });
    }
  },
};

const {
  ChannelType, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder,
} = require('discord.js');
const { randomUUID } = require('crypto');

const cfg               = require('../config');
const { getModLogChannel, getGeneralLogChannel, isModuleEnabled } = require('../utils/effective-config');
const repos             = require('../utils/app-repositories');
const transcriptService = require('./transcript.service');
const { logger }        = require('../utils/logger');

const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const PRIORITY_EMOJI = { low: '🟢', medium: '🟡', high: '🟠', urgent: '🔴' };

class TicketHubService {
  /** Resolves a ticket type's effective config, merging any runtime override over the config.js defaults. */
  async getTypeConfig(guildId, type) {
    const base = type === 'quarantineappeal' ? cfg.quarantineAppeal : cfg.ticketTypes[type];
    if (!base) return null;
    const override = await repos.getTicketTypeOverride(guildId, type);
    // logChannelId is intentionally NOT overridable per-type anymore — all
    // ticket open/close activity (not transcripts) goes to the one
    // consolidated general log channel. transcriptChannelId can still be
    // overridden per type since transcripts are excluded from consolidation.
    return { ...base, ...override, logChannelId: await getGeneralLogChannel(guildId) };
  }

  buildPanelEmbed() {
    return new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('🎫 Support Tickets')
      .setDescription('Select the option below that best matches why you need to open a ticket.')
      .setTimestamp();
  }

  buildPanelRow() {
    return new ActionRowBuilder().addComponents(
      Object.entries(cfg.ticketTypes).map(([type, def]) =>
        new ButtonBuilder().setCustomId(`hubticket:open:${type}`).setLabel(def.label).setEmoji(def.emoji).setStyle(ButtonStyle.Primary)),
    );
  }

  buildServicePanelEmbed() {
    return new EmbedBuilder()
      .setColor(0x2ECC71)
      .setTitle('🧰 Service Requests')
      .setDescription('Choose the type of service you need — a form will pop up to collect the details.')
      .setTimestamp();
  }

  buildServicePanelRow() {
    return new ActionRowBuilder().addComponents(
      Object.entries(cfg.serviceTypes).map(([subtype, def]) =>
        new ButtonBuilder().setCustomId(`hubticket:openservice:${subtype}`).setLabel(def.label).setEmoji(def.emoji).setStyle(ButtonStyle.Secondary)),
    );
  }

  buildAppealPanelEmbed() {
    return new EmbedBuilder()
      .setColor(cfg.quarantineAppeal.color)
      .setTitle(`${cfg.quarantineAppeal.emoji} Quarantine Appeal`)
      .setDescription('If you believe you were quarantined in error, click below to open an appeal ticket.')
      .setTimestamp();
  }

  buildAppealPanelRow() {
    return new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('hubticket:open:quarantineappeal').setLabel('📨 Appeal Quarantine').setStyle(ButtonStyle.Danger),
    );
  }

  async openTicket(interaction, type, { subtype = null, formData = null } = {}) {
    const { guild, user } = interaction;

    if (!(await isModuleEnabled(guild.id, 'tickets'))) {
      return interaction.reply({ content: '❌ The ticket system is currently disabled on this server.', ephemeral: true });
    }

    if (await repos.isTicketBlacklisted(user.id, guild.id)) {
      return interaction.reply({ content: '❌ You are blacklisted from opening tickets.', ephemeral: true });
    }

    if (type === 'quarantineappeal') {
      const active = await repos.getActiveQuarantine(user.id, guild.id);
      if (!active) {
        return interaction.reply({ content: 'ℹ️ You are not currently quarantined — there\'s nothing to appeal.', ephemeral: true });
      }
    }

    const existing = await repos.ticketStore.findOneWhere(
      t => t.userId === user.id && t.guildId === guild.id && t.type === type && t.status !== 'closed',
    );
    if (existing) {
      return interaction.reply({ content: `❌ You already have an open ${type} ticket: <#${existing.channelId}>`, ephemeral: true });
    }

    const typeCfg = await this.getTypeConfig(guild.id, type);
    if (!typeCfg) return interaction.reply({ content: '❌ Unknown ticket type.', ephemeral: true });

    const shortId = randomUUID().slice(0, 8);
    const namePrefix = subtype ? `${type}-${subtype}` : type;

    const overwrites = [
      { id: guild.roles.everyone, deny: [PermissionFlagsBits.ViewChannel] },
      { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      ...(typeCfg.staffRoleIds || []).map(roleId => ({
        id: roleId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      })),
    ];

    let channel;
    try {
      channel = await guild.channels.create({
        name: `${namePrefix}-${user.username}-${shortId}`.slice(0, 90),
        type: ChannelType.GuildText,
        parent: typeCfg.categoryId || undefined,
        permissionOverwrites: overwrites,
      });
    } catch (err) {
      logger.error('[TicketHub] Channel create failed:', err);
      return interaction.reply({ content: `❌ Failed to create ticket channel: ${err.message}`, ephemeral: true });
    }

    const now = new Date().toISOString();
    const ticket = await repos.ticketStore.create({
      id: shortId, channelId: channel.id, userId: user.id, username: user.username,
      guildId: guild.id, type, subtype, priority: 'medium', status: 'open',
      claimedById: null, claimedAt: null, formData: formData || null,
      createdAt: now, closedAt: null, closedById: null, closeReason: null,
      lifecycleStatus: 'open', lastActivityAt: now,
      slaDeadlineAt: Date.now() + cfg.tickets.slaMs.medium, slaBreachNotified: false,
      resolutionReason: null,
    });
    await repos.addTicketLog(ticket.id, guild.id, 'opened', user.id);

    const roleDef = subtype ? cfg.serviceTypes[subtype] : null;
    const embed = new EmbedBuilder()
      .setColor(roleDef ? 0x2ECC71 : typeCfg.color)
      .setTitle(`${roleDef?.emoji || typeCfg.emoji} ${roleDef?.label || typeCfg.label} Ticket`)
      .setDescription(typeCfg.welcomeMessage)
      .addFields({ name: 'Opened By', value: `<@${user.id}>`, inline: true }, { name: 'Priority', value: `${PRIORITY_EMOJI.medium} Medium`, inline: true })
      .setTimestamp();

    if (formData) {
      embed.addFields(Object.entries(formData).map(([key, value]) => ({
        name: key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        value: value?.slice(0, 1024) || '_None_',
      })));
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`hubticket:claim:${ticket.id}`).setLabel('🙋 Claim').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`hubticket:close:${ticket.id}`).setLabel('🔒 Close').setStyle(ButtonStyle.Danger),
    );

    const pingRoleId = roleDef?.roleId || typeCfg.pingRoleId;
    await channel.send({
      content: pingRoleId ? `<@&${pingRoleId}>` : undefined,
      embeds: [embed],
      components: [row],
    });

    if (typeCfg.logChannelId) {
      try {
        const logCh = await guild.channels.fetch(typeCfg.logChannelId);
        await logCh.send({ embeds: [new EmbedBuilder().setColor(0x57F287)
          .setDescription(`🎫 **${typeCfg.label}** ticket opened by <@${user.id}> → <#${channel.id}>`).setTimestamp()] });
      } catch { /* ignore */ }
    }

    return interaction.reply({ content: `✅ Your ticket: <#${channel.id}>`, ephemeral: true });
  }

  async claim(interaction, ticket) {
    if (ticket.claimedById) {
      return interaction.reply({ content: `ℹ️ Already claimed by <@${ticket.claimedById}>.`, ephemeral: true });
    }
    const patch = { claimedById: interaction.user.id, claimedAt: new Date().toISOString() };
    if (ticket.lifecycleStatus === 'open') patch.lifecycleStatus = 'claimed';
    await repos.ticketStore.update(ticket.id, patch);
    await repos.addTicketLog(ticket.id, ticket.guildId, 'claimed', interaction.user.id);
    return interaction.reply({ content: `🙋 <@${interaction.user.id}> claimed this ticket.` });
  }

  async unclaim(interaction, ticket) {
    if (!ticket.claimedById) return interaction.reply({ content: 'ℹ️ This ticket is not claimed.', ephemeral: true });
    if (ticket.claimedById !== interaction.user.id) {
      return interaction.reply({ content: '❌ Only the claimer (or an admin) can unclaim this ticket.', ephemeral: true });
    }
    const patch = { claimedById: null, claimedAt: null };
    if (ticket.lifecycleStatus === 'claimed') patch.lifecycleStatus = 'open';
    await repos.ticketStore.update(ticket.id, patch);
    await repos.addTicketLog(ticket.id, ticket.guildId, 'unclaimed', interaction.user.id);
    return interaction.reply({ content: `↩️ <@${interaction.user.id}> unclaimed this ticket.` });
  }

  async transfer(interaction, ticket, target) {
    await repos.ticketStore.update(ticket.id, { claimedById: target.id, claimedAt: new Date().toISOString() });
    await repos.addTicketLog(ticket.id, ticket.guildId, 'transferred', interaction.user.id, `to ${target.tag}`);
    return interaction.reply({ content: `🔁 Transferred this ticket to <@${target.id}>.` });
  }

  async setPriority(interaction, ticket, priority) {
    const slaDeadlineAt = new Date(ticket.createdAt).getTime() + cfg.tickets.slaMs[priority];
    await repos.ticketStore.update(ticket.id, { priority, slaDeadlineAt, slaBreachNotified: false });
    await repos.addTicketLog(ticket.id, ticket.guildId, 'priority_changed', interaction.user.id, priority);
    return interaction.reply({ content: `${PRIORITY_EMOJI[priority]} Priority set to **${priority}**.` });
  }

  async lock(interaction, ticket) {
    if (ticket.status === 'locked') return interaction.reply({ content: 'ℹ️ This ticket is already locked.', ephemeral: true });
    await interaction.channel.permissionOverwrites.edit(ticket.userId, { SendMessages: false }).catch(() => {});
    await repos.ticketStore.update(ticket.id, { status: 'locked' });
    await repos.addTicketLog(ticket.id, ticket.guildId, 'locked', interaction.user.id);
    return interaction.reply({ content: `🔒 Ticket locked — <@${ticket.userId}> can no longer send messages here.` });
  }

  async unlock(interaction, ticket) {
    if (ticket.status !== 'locked') return interaction.reply({ content: 'ℹ️ This ticket is not locked.', ephemeral: true });
    await interaction.channel.permissionOverwrites.edit(ticket.userId, { SendMessages: true }).catch(() => {});
    await repos.ticketStore.update(ticket.id, { status: 'open' });
    await repos.addTicketLog(ticket.id, ticket.guildId, 'unlocked', interaction.user.id);
    return interaction.reply({ content: '🔓 Ticket unlocked.' });
  }

  async generateTranscript(channel, ticket) {
    let messages = [];
    try {
      let arr    = [...(await channel.messages.fetch({ limit: 100 })).values()];
      let before = arr.at(-1)?.id;
      while (arr.length < 500 && before) {
        const more = await channel.messages.fetch({ limit: 100, before });
        if (!more.size) break;
        const moreArr = [...more.values()];
        arr = [...arr, ...moreArr];
        before = moreArr.at(-1)?.id;
      }
      messages = arr.reverse().map(m => ({
        author: m.author.username,
        timestamp: m.createdAt.getTime(),
        content: m.content,
        attachments: [...m.attachments.values()].map(a => ({ url: a.url, name: a.name })),
      }));
    } catch (err) {
      logger.error('[TicketHub] Message fetch failed:', err);
    }

    const transcriptPath = await transcriptService.generateTicketTranscript(channel.id, {
      opener: ticket.username, createdAt: ticket.createdAt, closedAt: new Date().toISOString(),
    }, messages);

    return { path: transcriptPath, messageCount: messages.length };
  }

  async close(interaction, ticket, reason) {
    const typeCfg = await this.getTypeConfig(ticket.guildId, ticket.type);
    await interaction.reply({ content: '🔒 Closing ticket and generating transcript…' });

    const { path: transcriptPath, messageCount } = await this.generateTranscript(interaction.channel, ticket);
    const closedAt = new Date().toISOString();
    await repos.ticketStore.update(ticket.id, { status: 'closed', closedAt, closedById: interaction.user.id, closeReason: reason || null, lifecycleStatus: 'closed' });
    await repos.addTicketLog(ticket.id, ticket.guildId, 'closed', interaction.user.id, reason);

    if (typeCfg?.transcriptChannelId) {
      try {
        const tCh = await interaction.guild.channels.fetch(typeCfg.transcriptChannelId);
        const attach = new AttachmentBuilder(transcriptPath, { name: `ticket-${interaction.channel.id}.html` });
        await tCh.send({
          embeds: [new EmbedBuilder().setColor(0x9B59B6).setTitle(`🎫 ${typeCfg.label} Ticket Closed`)
            .addFields(
              { name: 'Opened By', value: `<@${ticket.userId}>`, inline: true },
              { name: 'Closed By', value: `<@${interaction.user.id}>`, inline: true },
              { name: 'Messages',  value: `${messageCount}`, inline: true },
              ...(reason ? [{ name: 'Reason', value: reason }] : []),
            ).setTimestamp()],
          files: [attach],
        });
      } catch (err) {
        logger.error('[TicketHub] Transcript post failed:', err);
      }
    }

    // Archive rather than delete — closed tickets can be restored with /ticket reopen.
    try {
      await interaction.channel.permissionOverwrites.edit(ticket.userId, { SendMessages: false, ViewChannel: true });
      if (!interaction.channel.name.startsWith('closed-')) {
        await interaction.channel.setName(`closed-${interaction.channel.name}`.slice(0, 90));
      }
    } catch (err) {
      logger.error('[TicketHub] Archive step failed:', err);
    }

    await interaction.channel.send({
      embeds: [new EmbedBuilder().setColor(0x99AAB5)
        .setDescription(`🔒 Ticket closed by <@${interaction.user.id}>.${reason ? ` **Reason:** ${reason}` : ''}\n\nThis channel is now archived. Staff can use \`/ticket reopen\` or \`/ticket delete\`.`)
        .setTimestamp()],
    }).catch(() => {});
  }

  async reopen(interaction, ticket) {
    if (ticket.status !== 'closed') return interaction.reply({ content: 'ℹ️ This ticket is not closed.', ephemeral: true });

    await repos.ticketStore.update(ticket.id, {
      status: 'open', closedAt: null, closedById: null, closeReason: null,
      lifecycleStatus: 'open', lastActivityAt: new Date().toISOString(),
      slaDeadlineAt: Date.now() + cfg.tickets.slaMs[ticket.priority || 'medium'], slaBreachNotified: false,
    });
    await repos.addTicketLog(ticket.id, ticket.guildId, 'reopened', interaction.user.id);

    try {
      await interaction.channel.permissionOverwrites.edit(ticket.userId, { SendMessages: true, ViewChannel: true });
      if (interaction.channel.name.startsWith('closed-')) {
        await interaction.channel.setName(interaction.channel.name.replace(/^closed-/, '').slice(0, 90));
      }
    } catch (err) {
      logger.error('[TicketHub] Reopen step failed:', err);
    }

    return interaction.reply({ content: `🔓 Ticket reopened by <@${interaction.user.id}>.` });
  }

  /** Staff-driven lifecycle transitions beyond claim/close (which manage their own transitions). */
  async setLifecycleStatus(interaction, ticket, status, note) {
    if (ticket.status === 'closed') return interaction.reply({ content: '❌ This ticket is closed.', ephemeral: true });

    const patch = { lifecycleStatus: status, lastActivityAt: new Date().toISOString() };
    if (status === 'resolved') patch.resolutionReason = note || null;
    await repos.ticketStore.update(ticket.id, patch);
    await repos.addTicketLog(ticket.id, ticket.guildId, `status_${status}`, interaction.user.id, note);

    const labels = { open: '🟢 Open', claimed: '🙋 Claimed', in_progress: '🔧 In Progress', waiting_for_user: '⏳ Waiting for User', resolved: '✅ Resolved' };
    return interaction.reply({ content: `${labels[status] || status} ${note ? `— ${note}` : ''}` });
  }

  /** Called on every message inside an open ticket channel — bumps last-activity, and if
   * the ticket's opener replies while staff were waiting on them, flips it back to in_progress. */
  async touchActivity(ticket, authorId) {
    const patch = { lastActivityAt: new Date().toISOString() };
    if (ticket.lifecycleStatus === 'waiting_for_user' && authorId === ticket.userId) {
      patch.lifecycleStatus = 'in_progress';
    }
    await repos.ticketStore.update(ticket.id, patch);
  }

  /** Scans all open (non-closed) tickets across every guild the bot is in and posts a
   * one-time alert for any that have breached their SLA deadline. Excludes 'waiting_for_user'
   * tickets since that clock is on the user, not staff. */
  async checkSlaBreaches(client) {
    const overdue = await repos.ticketStore.findWhere(t =>
      t.status !== 'closed' &&
      t.lifecycleStatus !== 'waiting_for_user' &&
      t.slaDeadlineAt && t.slaDeadlineAt <= Date.now() &&
      !t.slaBreachNotified,
    );

    for (const ticket of overdue) {
      await repos.ticketStore.update(ticket.id, { slaBreachNotified: true });
      const { getGeneralLogChannel } = require('../utils/effective-config');
      const channelId = await getGeneralLogChannel(ticket.guildId);
      if (!channelId) continue;

      try {
        const guild = await client.guilds.fetch(ticket.guildId);
        const logCh = await guild.channels.fetch(channelId);
        await logCh.send({
          embeds: [new EmbedBuilder().setColor(0xED4245).setTitle('⏰ Ticket SLA Breached')
            .setDescription(`<#${ticket.channelId}> (${ticket.type}, **${ticket.priority}** priority) has exceeded its SLA window.`)
            .addFields(
              { name: 'Opened', value: `<t:${Math.floor(new Date(ticket.createdAt).getTime() / 1000)}:R>`, inline: true },
              { name: 'Claimed by', value: ticket.claimedById ? `<@${ticket.claimedById}>` : '_Unclaimed_', inline: true },
            ).setTimestamp()],
        });
      } catch (err) {
        logger.warn('[TicketHub] Failed to post SLA breach alert:', err);
      }
    }
    return overdue.length;
  }

  buildTicketInfoEmbed(ticket, typeCfg) {
    const statusLabel = {
      open: '🟢 Open', claimed: '🙋 Claimed', in_progress: '🔧 In Progress',
      waiting_for_user: '⏳ Waiting for User', resolved: '✅ Resolved', closed: '🔒 Closed',
    }[ticket.status === 'closed' ? 'closed' : (ticket.lifecycleStatus || 'open')];

    return new EmbedBuilder()
      .setColor(typeCfg?.color || 0x5865F2)
      .setTitle(`🎫 Ticket #${ticket.id}`)
      .addFields(
        { name: 'Type', value: typeCfg?.label || ticket.type, inline: true },
        { name: 'Status', value: statusLabel, inline: true },
        { name: 'Priority', value: `${PRIORITY_EMOJI[ticket.priority]} ${ticket.priority}`, inline: true },
        { name: 'Owner', value: `<@${ticket.userId}>`, inline: true },
        { name: 'Claimed by', value: ticket.claimedById ? `<@${ticket.claimedById}>` : '_Unclaimed_', inline: true },
        { name: 'Opened', value: `<t:${Math.floor(new Date(ticket.createdAt).getTime() / 1000)}:R>`, inline: true },
        { name: 'Last activity', value: ticket.lastActivityAt ? `<t:${Math.floor(new Date(ticket.lastActivityAt).getTime() / 1000)}:R>` : '_Unknown_', inline: true },
        ...(ticket.slaDeadlineAt && ticket.status !== 'closed' ? [{ name: 'SLA', value: `<t:${Math.floor(ticket.slaDeadlineAt / 1000)}:R>${ticket.slaBreachNotified ? ' ⚠️ breached' : ''}`, inline: true }] : []),
        ...(ticket.resolutionReason ? [{ name: 'Resolution', value: ticket.resolutionReason }] : []),
      )
      .setFooter({ text: `ID: ${ticket.id}` });
  }

  async hardDelete(interaction, ticket) {
    await repos.addTicketLog(ticket.id, ticket.guildId, 'deleted', interaction.user.id);
    await interaction.reply({ content: '🗑️ Deleting this channel in 5 seconds…' });
    setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
  }

  async getStats(guildId) {
    const all = await repos.ticketStore.findWhere(t => t.guildId === guildId);
    const byType = {};
    const byClaimer = {};
    let totalClosedMs = 0, closedCount = 0;

    for (const t of all) {
      byType[t.type] = byType[t.type] || { open: 0, closed: 0 };
      byType[t.type][t.status === 'closed' ? 'closed' : 'open']++;

      if (t.claimedById) byClaimer[t.claimedById] = (byClaimer[t.claimedById] || 0) + 1;

      if (t.status === 'closed' && t.closedAt) {
        totalClosedMs += new Date(t.closedAt) - new Date(t.createdAt);
        closedCount++;
      }
    }

    const avgCloseMinutes = closedCount ? Math.round(totalClosedMs / closedCount / 60000) : 0;
    const topClaimers = Object.entries(byClaimer).sort((a, b) => b[1] - a[1]).slice(0, 5);

    return { total: all.length, byType, avgCloseMinutes, topClaimers };
  }
}

const instance = new TicketHubService();
instance.PRIORITIES = PRIORITIES;
instance.PRIORITY_EMOJI = PRIORITY_EMOJI;

module.exports = instance;

const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType,
} = require('discord.js');
const cfg           = require('../config');
const { getModLogChannel } = require('../utils/effective-config');
const repos         = require('../utils/app-repositories');
const { designerTicketStore } = require('../utils/app-repositories');
const { isStaff, chunk, ts } = require('../utils/helpers');
const { isManager, isBaseStaff } = require('../utils/app-permissions');
const { COLORS }     = require('../utils/app-constants');
const ticketHub      = require('../services/ticket-hub.service');

function isDesigner(member) {
  return isStaff(member) || (cfg.designerTickets.designerRoleIds ?? []).some(id => member.roles.cache.has(id));
}

/** Finds whichever ticket system (legacy designer, or new hub) owns this channel. */
async function resolveTicket(channelId, guildId) {
  const hub = await repos.ticketStore.findOneWhere(t => t.channelId === channelId && t.guildId === guildId);
  if (hub) return { source: 'hub', ticket: hub };

  const designer = await designerTicketStore.findOneWhere(t => t.channelId === channelId && t.guildId === guildId && t.status === 'open');
  if (designer) return { source: 'designer', ticket: designer };

  return { source: null, ticket: null };
}

const TYPE_CHOICES = Object.entries(cfg.ticketTypes).map(([value, def]) => ({ name: def.label, value }));
const ALL_TYPE_CHOICES = [...TYPE_CHOICES, { name: 'Quarantine Appeal', value: 'quarantineappeal' }];

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('ticket').setDescription('Ticket management')

    // ── Legacy / shared subcommands (work on Designer tickets AND the new hub) ──
    .addSubcommand(s => s.setName('closerequest').setDescription('Request this ticket be closed')
      .addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(300)))
    .addSubcommand(s => s.setName('closereq').setDescription('Request this ticket be closed')
      .addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(300)))
    .addSubcommand(s => s.setName('close').setDescription('Close this ticket immediately (staff only)')
      .addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(300)))
    .addSubcommand(s => s.setName('add').setDescription('Add a user to this ticket')
      .addUserOption(o => o.setName('user').setDescription('User to add').setRequired(true)))
    .addSubcommand(s => s.setName('rename').setDescription('Rename this ticket channel')
      .addStringOption(o => o.setName('name').setDescription('New channel name').setRequired(true).setMaxLength(90)))
    .addSubcommand(s => s.setName('blacklist').setDescription('Blacklist a user from opening tickets (Admin/Manager)')
      .addUserOption(o => o.setName('target').setDescription('User to blacklist').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason')))
    .addSubcommand(s => s.setName('unblacklist').setDescription('Remove a ticket blacklist (Admin/Manager)')
      .addUserOption(o => o.setName('target').setDescription('User to unblacklist').setRequired(true)))

    // ── Hub-only subcommands ──
    .addSubcommand(s => s.setName('create').setDescription('Open a new ticket')
      .addStringOption(o => o.setName('type').setDescription('Ticket type').setRequired(true).addChoices(...TYPE_CHOICES)))
    .addSubcommand(s => s.setName('claim').setDescription('Claim this ticket'))
    .addSubcommand(s => s.setName('unclaim').setDescription('Unclaim this ticket'))
    .addSubcommand(s => s.setName('transfer').setDescription('Transfer this ticket to another staff member')
      .addUserOption(o => o.setName('target').setDescription('Staff member to transfer to').setRequired(true)))
    .addSubcommand(s => s.setName('priority').setDescription('Set this ticket\'s priority')
      .addStringOption(o => o.setName('level').setDescription('Priority level').setRequired(true)
        .addChoices({ name: 'Low', value: 'low' }, { name: 'Medium', value: 'medium' }, { name: 'High', value: 'high' }, { name: 'Urgent', value: 'urgent' })))
    .addSubcommand(s => s.setName('status').setDescription('View this ticket\'s info card, or set its lifecycle status')
      .addStringOption(o => o.setName('set').setDescription('Set a new lifecycle status')
        .addChoices(
          { name: 'In Progress', value: 'in_progress' },
          { name: 'Waiting for User', value: 'waiting_for_user' },
          { name: 'Resolved', value: 'resolved' },
        ))
      .addStringOption(o => o.setName('note').setDescription('Note (used as the resolution reason if resolving)').setMaxLength(300)))
    .addSubcommand(s => s.setName('lock').setDescription('Lock this ticket (prevent the opener from typing)'))
    .addSubcommand(s => s.setName('unlock').setDescription('Unlock this ticket'))
    .addSubcommand(s => s.setName('transcript').setDescription('Generate a transcript without closing the ticket'))
    .addSubcommand(s => s.setName('reopen').setDescription('Reopen a closed (archived) ticket'))
    .addSubcommand(s => s.setName('delete').setDescription('Permanently delete this ticket channel'))
    .addSubcommand(s => s.setName('logs').setDescription('View the action log for this ticket'))
    .addSubcommand(s => s.setName('stats').setDescription('View ticket statistics for this server'))

    // ── Setup / panels (Admin/Manager) ──
    .addSubcommand(s => s.setName('panel').setDescription('Post the main ticket-type panel (Admin/Manager)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to post in (default: current)')))
    .addSubcommand(s => s.setName('servicepanel').setDescription('Post the service-request panel (Admin/Manager)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to post in (default: current)')))
    .addSubcommand(s => s.setName('appealpanel').setDescription('Post the quarantine-appeal panel (Admin/Manager)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to post in (default: current)')))
    .addSubcommand(s => s.setName('category').setDescription('Set the category channel for a ticket type (Admin/Manager)')
      .addStringOption(o => o.setName('type').setDescription('Ticket type').setRequired(true).addChoices(...ALL_TYPE_CHOICES))
      .addChannelOption(o => o.setName('category').setDescription('Category channel').setRequired(true).addChannelTypes(ChannelType.GuildCategory)))
    .addSubcommand(s => s.setName('setup').setDescription('Configure roles/channels for a ticket type (Admin/Manager)')
      .addStringOption(o => o.setName('type').setDescription('Ticket type').setRequired(true).addChoices(...ALL_TYPE_CHOICES))
      .addChannelOption(o => o.setName('category').setDescription('Category channel').addChannelTypes(ChannelType.GuildCategory))
      .addRoleOption(o => o.setName('ping_role').setDescription('Role to ping when a ticket opens'))
      .addChannelOption(o => o.setName('transcript_channel').setDescription('Channel for transcripts'))),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    // ═══ Subcommands that don't need an existing ticket channel ═══

    if (sub === 'blacklist') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const target = interaction.options.getUser('target');
      const reason = interaction.options.getString('reason');
      if (await repos.isTicketBlacklisted(target.id, interaction.guildId)) {
        return interaction.reply({ content: `ℹ️ ${target} is already blacklisted.`, ephemeral: true });
      }
      await repos.addTicketBlacklist(target.id, interaction.guildId, interaction.user.id, reason);
      const modLogChannelId = await getModLogChannel(interaction.guildId);
        if (modLogChannelId) {
          const ch = await interaction.guild.channels.fetch(modLogChannelId).catch(() => null);
        if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER).setTitle('🚫 Ticket Blacklist Added')
          .addFields({ name: 'Target', value: `${target.tag}`, inline: true }, { name: 'By', value: interaction.user.tag, inline: true }, { name: 'Reason', value: reason || 'No reason given' }).setTimestamp()] });
      }
      return interaction.reply({ content: `✅ Blacklisted ${target} from opening tickets.`, ephemeral: true });
    }

    if (sub === 'unblacklist') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const target  = interaction.options.getUser('target');
      const removed = await repos.removeTicketBlacklist(target.id, interaction.guildId);
      if (!removed) return interaction.reply({ content: `ℹ️ ${target} is not blacklisted.`, ephemeral: true });
      return interaction.reply({ content: `✅ Removed ticket blacklist for ${target}.`, ephemeral: true });
    }

    if (sub === 'create') {
      const type = interaction.options.getString('type');
      return ticketHub.openTicket(interaction, type);
    }

    if (sub === 'panel') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      await channel.send({ embeds: [ticketHub.buildPanelEmbed()], components: [ticketHub.buildPanelRow()] });
      return interaction.reply({ content: `✅ Ticket panel posted in ${channel}.`, ephemeral: true });
    }

    if (sub === 'servicepanel') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      await channel.send({ embeds: [ticketHub.buildServicePanelEmbed()], components: [ticketHub.buildServicePanelRow()] });
      return interaction.reply({ content: `✅ Service panel posted in ${channel}.`, ephemeral: true });
    }

    if (sub === 'appealpanel') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      await channel.send({ embeds: [ticketHub.buildAppealPanelEmbed()], components: [ticketHub.buildAppealPanelRow()] });
      return interaction.reply({ content: `✅ Appeal panel posted in ${channel}.`, ephemeral: true });
    }

    if (sub === 'category') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const type     = interaction.options.getString('type');
      const category = interaction.options.getChannel('category');
      await repos.setTicketTypeOverride(interaction.guildId, type, { categoryId: category.id });
      return interaction.reply({ content: `✅ Category for **${type}** tickets set to ${category}.`, ephemeral: true });
    }

    if (sub === 'setup') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const type       = interaction.options.getString('type');
      const category   = interaction.options.getChannel('category');
      const pingRole   = interaction.options.getRole('ping_role');
      const transChannel = interaction.options.getChannel('transcript_channel');

      const patch = {};
      if (category)      patch.categoryId = category.id;
      if (pingRole)      patch.pingRoleId = pingRole.id;
      if (transChannel)  patch.transcriptChannelId = transChannel.id;

      if (!Object.keys(patch).length) {
        return interaction.reply({ content: '❌ Provide at least one setting to update.', ephemeral: true });
      }

      await repos.setTicketTypeOverride(interaction.guildId, type, patch);
      return interaction.reply({
        content: `✅ Updated **${type}** ticket settings:\n` +
          Object.entries(patch).map(([k, v]) => `**${k}:** ${k.includes('Channel') || k === 'categoryId' ? `<#${v}>` : `<@&${v}>`}`).join('\n'),
        ephemeral: true,
      });
    }

    if (sub === 'stats') {
      const stats = await ticketHub.getStats(interaction.guildId);
      const typeLines = Object.entries(stats.byType).map(([type, counts]) => `**${type}:** ${counts.open} open, ${counts.closed} closed`);
      const claimerLines = stats.topClaimers.map(([id, count], i) => `${i + 1}. <@${id}> — ${count} ticket(s)`);

      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📊 Ticket Statistics')
          .addFields(
            { name: 'Total Tickets', value: `${stats.total}`, inline: true },
            { name: 'Avg. Close Time', value: `${stats.avgCloseMinutes} min`, inline: true },
            { name: 'By Type', value: typeLines.join('\n') || '_No data_' },
            { name: 'Top Claimers', value: claimerLines.join('\n') || '_No data_' },
          ).setTimestamp()],
        ephemeral: true,
      });
    }

    // ═══ Everything below operates on the current ticket channel ═══

    const { source, ticket } = await resolveTicket(interaction.channelId, interaction.guildId);
    if (!ticket) return interaction.reply({ content: '❌ This channel is not a recognised open ticket.', ephemeral: true });

    if (sub === 'close') {
      if (source === 'designer') {
        if (!isDesigner(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
        return require('../services/ticket.service').closeTicket(interaction);
      }
      if (!isBaseStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
      return ticketHub.close(interaction, ticket, interaction.options.getString('reason'));
    }

    if (sub === 'add') {
      const opener = source === 'designer' ? ticket.userId : ticket.userId;
      if (opener !== interaction.user.id && !isDesigner(interaction.member)) {
        return interaction.reply({ content: '❌ Only the opener or staff can add users to this ticket.', ephemeral: true });
      }
      const user = interaction.options.getUser('user');
      try {
        await interaction.channel.permissionOverwrites.edit(user.id, {
          ViewChannel: true, SendMessages: true, ReadMessageHistory: true,
        }, { reason: `Added by ${interaction.user.tag}` });
      } catch (err) {
        return interaction.reply({ content: `❌ Failed to add user: ${err.message}`, ephemeral: true });
      }
      if (source === 'hub') await repos.addTicketLog(ticket.id, interaction.guildId, 'user_added', interaction.user.id, user.tag);
      return interaction.reply({ content: `✅ Added ${user} to this ticket.` });
    }

    if (sub === 'closerequest' || sub === 'closereq') {
      const reason = interaction.options.getString('reason') ?? 'No reason given';

      if (source === 'designer' && isDesigner(interaction.member)) {
        return require('../services/ticket.service').closeTicket(interaction);
      }
      if (source === 'hub' && isBaseStaff(interaction.member)) {
        return ticketHub.close(interaction, ticket, reason);
      }

      if (ticket.userId !== interaction.user.id) return interaction.reply({ content: '❌ Only the ticket opener can request a close.', ephemeral: true });
      if (ticket.pendingCloseRequest) return interaction.reply({ content: '❌ A close request is already pending.', ephemeral: true });

      if (source === 'designer') await designerTicketStore.update(ticket.id, { pendingCloseRequest: true });
      else await repos.ticketStore.update(ticket.id, { pendingCloseRequest: true });

      const embed = new EmbedBuilder().setColor(COLORS.WARNING).setTitle('🔒 Close Request')
        .setDescription(`<@${interaction.user.id}> has requested this ticket be closed.`)
        .addFields({ name: 'Reason', value: reason }).setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`tkt:approve_close:${ticket.id}`).setLabel('✅ Approve').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`tkt:deny_close:${ticket.id}`).setLabel('❌ Deny').setStyle(ButtonStyle.Danger),
      );
      await interaction.channel.send({ embeds: [embed], components: [row] });
      return interaction.reply({ content: '✅ Close request sent.', ephemeral: true });
    }

    if (sub === 'rename') {
      const rawName = interaction.options.getString('name');
      if (ticket.userId !== interaction.user.id && !isDesigner(interaction.member)) {
        return interaction.reply({ content: '❌ Only the opener or staff can rename this ticket.', ephemeral: true });
      }
      const sanitized = rawName.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
      if (!sanitized) return interaction.reply({ content: '❌ Invalid name after sanitization.', ephemeral: true });

      try {
        await interaction.channel.setName(sanitized);
      } catch (err) {
        if (err.code === 429 || err.message?.toLowerCase().includes('rate limit')) {
          return interaction.reply({ content: '❌ Rate limited. Wait a moment and try again.', ephemeral: true });
        }
        return interaction.reply({ content: `❌ Failed: ${err.message}`, ephemeral: true });
      }
      if (source === 'hub') await repos.addTicketLog(ticket.id, interaction.guildId, 'renamed', interaction.user.id, sanitized);
      await interaction.reply({ content: `✅ Renamed to **#${sanitized}**.`, ephemeral: true });
      await interaction.channel.send({ embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY)
        .setDescription(`🔤 <@${interaction.user.id}> renamed this ticket to **#${sanitized}**.`).setTimestamp()] });
      return;
    }

    // ── Hub-only from here ──
    if (source !== 'hub') {
      return interaction.reply({ content: `❌ \`/ticket ${sub}\` is only available on the newer ticket system (Support/Giveaway/Market/Partner/Sponsor-GW/Service/Appeal), not Designer tickets.`, ephemeral: true });
    }

    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    if (sub === 'claim')    return ticketHub.claim(interaction, ticket);
    if (sub === 'unclaim')  return ticketHub.unclaim(interaction, ticket);
    if (sub === 'transfer') return ticketHub.transfer(interaction, ticket, interaction.options.getUser('target'));
    if (sub === 'priority') return ticketHub.setPriority(interaction, ticket, interaction.options.getString('level'));
    if (sub === 'status') {
      const setTo = interaction.options.getString('set');
      const note  = interaction.options.getString('note');
      if (!setTo) {
        const typeCfg = await ticketHub.getTypeConfig(interaction.guildId, ticket.type);
        return interaction.reply({ embeds: [ticketHub.buildTicketInfoEmbed(ticket, typeCfg)], ephemeral: true });
      }
      return ticketHub.setLifecycleStatus(interaction, ticket, setTo, note);
    }
    if (sub === 'lock')     return ticketHub.lock(interaction, ticket);
    if (sub === 'unlock')   return ticketHub.unlock(interaction, ticket);
    if (sub === 'reopen')   return ticketHub.reopen(interaction, ticket);

    if (sub === 'delete') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required to permanently delete.', ephemeral: true });
      return ticketHub.hardDelete(interaction, ticket);
    }

    if (sub === 'transcript') {
      await interaction.reply({ content: '📄 Generating transcript…', ephemeral: true });
      const { path: transcriptPath, messageCount } = await ticketHub.generateTranscript(interaction.channel, ticket);
      const typeCfg = await ticketHub.getTypeConfig(interaction.guildId, ticket.type);
      const { AttachmentBuilder } = require('discord.js');
      const attach = new AttachmentBuilder(transcriptPath, { name: `ticket-${interaction.channel.id}.html` });

      if (typeCfg?.transcriptChannelId) {
        const tCh = await interaction.guild.channels.fetch(typeCfg.transcriptChannelId).catch(() => null);
        if (tCh) await tCh.send({ content: `📄 Manual transcript for <#${interaction.channel.id}> (${messageCount} messages)`, files: [attach] });
      }
      return interaction.editReply({ content: `✅ Transcript generated (${messageCount} messages).`, files: [attach] });
    }

    if (sub === 'logs') {
      const logs = await repos.getTicketLogs(ticket.id);
      if (!logs.length) return interaction.reply({ content: 'ℹ️ No logged actions for this ticket yet.', ephemeral: true });
      const lines = logs.map(l => `**${l.action}** by <@${l.actorId}> — ${ts(l.createdAt)}${l.detail ? ` — _${l.detail}_` : ''}`);
      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(COLORS.NEUTRAL).setTitle(`📜 Ticket Logs — ${ticket.id}`)
          .setDescription(chunk(lines, 20)[0].join('\n'))],
        ephemeral: true,
      });
    }
  },

  async handleApproveClose(interaction, client) {
    const { source, ticket } = await resolveTicket(interaction.channelId, interaction.guildId);
    if (!ticket) return interaction.reply({ content: '❌ Ticket not found.', ephemeral: true });

    if (source === 'designer') {
      if (!isDesigner(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
      return require('../services/ticket.service').closeTicket(interaction);
    }
    if (!isBaseStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    return ticketHub.close(interaction, ticket, null);
  },

  async handleDenyClose(interaction, client) {
    if (!isDesigner(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    const ticketId = interaction.customId.replace('tkt:deny_close:', '');
    const modal = new ModalBuilder().setCustomId(`tkt:deny_close_m:${ticketId}`).setTitle('Deny Close Request')
      .addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder().setCustomId('reason').setLabel('Reason (optional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200),
      ));
    return interaction.showModal(modal);
  },

  async handleDenyCloseModal(interaction, client) {
    const ticketId = interaction.customId.replace('tkt:deny_close_m:', '');
    const reason   = interaction.fields.getTextInputValue('reason').trim() || 'No reason given';

    let ticket = await designerTicketStore.findById(ticketId);
    let isHub  = false;
    if (!ticket) { ticket = await repos.ticketStore.findById(ticketId); isHub = true; }
    if (!ticket) return interaction.reply({ content: '❌ Ticket not found.', ephemeral: true });

    if (isHub) await repos.ticketStore.update(ticketId, { pendingCloseRequest: false });
    else       await designerTicketStore.update(ticketId, { pendingCloseRequest: false });

    await interaction.update({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
      .setTitle('❌ Close Request Denied')
      .setDescription(`Denied by <@${interaction.user.id}>`)
      .addFields({ name: 'Reason', value: reason }).setTimestamp()], components: [] });

    try {
      const opener = await client.users.fetch(ticket.userId);
      await opener.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
        .setTitle('❌ Close Request Denied')
        .setDescription(`Your close request for **#${interaction.channel?.name ?? ticketId}** was denied.\n\n**Reason:** ${reason}`).setTimestamp()] });
    } catch { /* ignore */ }
  },
};

const {
  SlashCommandBuilder, PermissionFlagsBits,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  EmbedBuilder, MessageFlags,
} = require('discord.js');

const repos              = require('../utils/app-repositories');
const cfg                = require('../config');
const { isBaseStaff, isManager } = require('../utils/app-permissions');
const { parseDuration }  = require('../utils/validators');
const { COLORS }         = require('../utils/app-constants');
const giveawaySvc        = require('../services/giveaway.service');
const ticketHubSvc       = require('../services/ticket-hub.service');
const { isModuleEnabled } = require('../utils/effective-config');

const ENTRANTS_PAGE_SIZE = 20;

async function autocompleteGiveawayId(interaction, { endedOnly = null } = {}) {
  const focused = interaction.options.getFocused();
  const all = await repos.giveawayStore.findWhere(g =>
    g.guildId === interaction.guildId &&
    (endedOnly === null || g.ended === endedOnly),
  );
  const filtered = all
    .filter(g => g.id.includes(focused) || g.prize.toLowerCase().includes(focused.toLowerCase()))
    .slice(0, 25)
    .map(g => ({ name: `${g.prize} (${g.id})`.slice(0, 100), value: g.id }));
  return interaction.respond(filtered);
}

function buildRoleRequirements(interaction) {
  const role1 = interaction.options.getRole('required_role_1');
  const role2 = interaction.options.getRole('required_role_2');
  const mode  = interaction.options.getString('require_mode') || 'any';
  const roleIds = [role1, role2].filter(Boolean).map(r => r.id);
  return roleIds.length ? { roleIds, roleMode: mode } : {};
}

module.exports = {
  meta: { category: 'Giveaways', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Manage giveaways')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageEvents)

    .addSubcommand(s => s.setName('create').setDescription('Start a giveaway')
      .addStringOption(o => o.setName('prize').setDescription('What are you giving away?').setRequired(true).setMaxLength(200))
      .addStringOption(o => o.setName('duration').setDescription('Duration, e.g. 1h30m, 2d, 45m').setRequired(true))
      .addIntegerOption(o => o.setName('winners').setDescription('Number of winners (default 1)').setMinValue(1).setMaxValue(20))
      .addChannelOption(o => o.setName('channel').setDescription('Channel to post in (default: current)'))
      .addStringOption(o => o.setName('type').setDescription('Entry type (default: standard)')
        .addChoices(
          { name: 'Standard', value: 'standard' },
          { name: 'Invite-based', value: 'invite' },
          { name: 'Activity/level-based', value: 'activity' },
          { name: 'Message-count-based', value: 'message' },
        ))
      .addRoleOption(o => o.setName('required_role_1').setDescription('Role required to enter'))
      .addRoleOption(o => o.setName('required_role_2').setDescription('A second required role'))
      .addStringOption(o => o.setName('require_mode').setDescription('If both roles set: need any one, or both?')
        .addChoices({ name: 'Any one', value: 'any' }, { name: 'Both', value: 'all' }))
      .addIntegerOption(o => o.setName('min_account_age_days').setDescription('Minimum Discord account age (days)').setMinValue(0))
      .addIntegerOption(o => o.setName('min_server_age_days').setDescription('Minimum time in this server (days)').setMinValue(0))
      .addBooleanOption(o => o.setName('block_previous_winners').setDescription('Block winners of the last giveaway from entering'))
      .addIntegerOption(o => o.setName('min_invites').setDescription('[Invite type] Minimum invites required').setMinValue(1))
      .addIntegerOption(o => o.setName('min_level').setDescription('[Activity type] Minimum level required').setMinValue(1))
      .addIntegerOption(o => o.setName('min_messages').setDescription('[Message type] Minimum messages sent since giveaway started').setMinValue(1)))

    .addSubcommand(s => s.setName('end').setDescription('End a giveaway early and pick winners')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('cancel').setDescription('Cancel a giveaway without selecting a winner')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('pause').setDescription('Pause a giveaway\'s countdown')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('resume').setDescription('Resume a paused giveaway')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('list').setDescription('List active giveaways in this server'))

    .addSubcommand(s => s.setName('info').setDescription('Show details about a giveaway')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true)))

    .addSubcommand(s => s.setName('entrants').setDescription('List a giveaway\'s entrants')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true))
      .addIntegerOption(o => o.setName('page').setDescription('Page number (default 1)').setMinValue(1)))

    .addSubcommand(s => s.setName('reroll').setDescription('Reroll winners for an ended giveaway')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true))
      .addIntegerOption(o => o.setName('winners').setDescription('Number of new winners to pick (default: original count)').setMinValue(1).setMaxValue(20)))

    .addSubcommand(s => s.setName('disqualify').setDescription('Disqualify a winner and auto-reroll a replacement')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true))
      .addUserOption(o => o.setName('user').setDescription('Winner to disqualify').setRequired(true)))

    .addSubcommand(s => s.setName('audit').setDescription('Show the recent audit trail for a giveaway')
      .addStringOption(o => o.setName('giveaway_id').setDescription('Giveaway ID').setRequired(true).setAutocomplete(true)))

    .addSubcommandGroup(g => g.setName('bonusrole').setDescription('Configure server-wide bonus entry roles')
      .addSubcommand(s => s.setName('set').setDescription('Give a role bonus entries in every giveaway')
        .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
        .addIntegerOption(o => o.setName('extra_tickets').setDescription('Extra entries granted').setRequired(true).setMinValue(1).setMaxValue(50)))
      .addSubcommand(s => s.setName('remove').setDescription('Remove a role\'s bonus entries')
        .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
      .addSubcommand(s => s.setName('list').setDescription('List configured bonus entry roles'))),

  async execute(interaction, client) {
    if (interaction.isAutocomplete()) {
      const sub = interaction.options.getSubcommand();
      const endedOnly = { end: false, cancel: false, pause: false, resume: false, reroll: true, disqualify: true }[sub] ?? null;
      return autocompleteGiveawayId(interaction, { endedOnly });
    }

    if (!(await isModuleEnabled(interaction.guildId, 'giveaways'))) {
      return interaction.reply({ content: '❌ Giveaways are currently disabled on this server.', flags: MessageFlags.Ephemeral });
    }
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', flags: MessageFlags.Ephemeral });
    }

    const group = interaction.options.getSubcommandGroup(false);
    const sub   = interaction.options.getSubcommand();

    if (group === 'bonusrole') return handleBonusRole(interaction, sub);

    switch (sub) {
      case 'create':     return handleCreate(interaction, client);
      case 'end':        return handleEnd(interaction, client);
      case 'cancel':     return handleCancel(interaction, client);
      case 'pause':      return handlePause(interaction);
      case 'resume':     return handleResume(interaction, client);
      case 'list':       return handleList(interaction);
      case 'info':       return handleInfo(interaction);
      case 'entrants':   return handleEntrants(interaction);
      case 'reroll':     return handleReroll(interaction, client);
      case 'disqualify': return handleDisqualify(interaction, client);
      case 'audit':      return handleAudit(interaction);
      default:           return interaction.reply({ content: '❌ Unknown subcommand.', flags: MessageFlags.Ephemeral });
    }
  },

  async handleButton(interaction) {
    const parts = interaction.customId.split(':');

    if (parts[1] === 'enter') {
      const giveaway = await repos.giveawayStore.findById(parts[2]);
      if (!giveaway || giveaway.ended) {
        return interaction.reply({ content: '❌ This giveaway has already ended.', flags: MessageFlags.Ephemeral });
      }

      const result = await giveawaySvc.toggleEntry(giveaway, interaction.member);

      if (result.status === 'ineligible') {
        return interaction.reply({ content: `❌ ${result.reason}`, flags: MessageFlags.Ephemeral });
      }
      if (result.status === 'ended') {
        return interaction.reply({ content: '❌ This giveaway has already ended.', flags: MessageFlags.Ephemeral });
      }

      await interaction.reply({
        content: result.status === 'entered' ? '🎉 You\'re entered! Good luck!\n\nClick the button again at any time to leave.' : '↩️ You left the giveaway.',
        flags: MessageFlags.Ephemeral,
      });

      try {
        await interaction.message.edit({ embeds: [giveawaySvc.buildActiveEmbed(result.updated)] });
      } catch { /* message may have been deleted */ }
      return;
    }

    if (parts[1] === 'claim') {
      const [, , giveawayId, userId] = parts;
      if (interaction.user.id !== userId) {
        return interaction.reply({ content: '❌ Only the winner can claim this prize.', flags: MessageFlags.Ephemeral });
      }

      const result = await giveawaySvc.claimPrize(giveawayId, userId);
      if (!result.ok) {
        return interaction.reply({ content: `❌ ${result.reason}`, flags: MessageFlags.Ephemeral });
      }

      return ticketHubSvc.openTicket(interaction, cfg.giveaways.claimTicketType, {
        subtype: 'claim',
        formData: { giveawayId, prize: result.giveaway.prize },
      });
    }
  },
};

// ── Subcommand handlers ───────────────────────────────────────

async function handleCreate(interaction, client) {
  const prize       = interaction.options.getString('prize');
  const durationMs  = parseDuration(interaction.options.getString('duration'));
  const winnerCount = interaction.options.getInteger('winners') || 1;
  const channel     = interaction.options.getChannel('channel') || interaction.channel;
  const type        = interaction.options.getString('type') || 'standard';

  if (!durationMs) {
    return interaction.reply({ content: '❌ Invalid duration. Try formats like `30m`, `1h`, `2d`, or `1h30m`.', flags: MessageFlags.Ephemeral });
  }
  if (durationMs < 30_000) {
    return interaction.reply({ content: '❌ Duration must be at least 30 seconds.', flags: MessageFlags.Ephemeral });
  }
  if (typeof channel.send !== 'function') {
    return interaction.reply({ content: '❌ I can\'t post in that channel type.', flags: MessageFlags.Ephemeral });
  }

  const requirements = {
    ...buildRoleRequirements(interaction),
    minAccountAgeDays: interaction.options.getInteger('min_account_age_days') || null,
    minServerAgeDays:  interaction.options.getInteger('min_server_age_days') || null,
    blockPreviousWinners: interaction.options.getBoolean('block_previous_winners') || false,
    minInvites:  interaction.options.getInteger('min_invites') || null,
    minLevel:    interaction.options.getInteger('min_level') || null,
    minMessages: interaction.options.getInteger('min_messages') || null,
  };

  if (type === 'invite' && !requirements.minInvites) {
    return interaction.reply({ content: '❌ Invite-based giveaways need `min_invites` set.', flags: MessageFlags.Ephemeral });
  }
  if (type === 'activity' && !requirements.minLevel) {
    return interaction.reply({ content: '❌ Activity-based giveaways need `min_level` set.', flags: MessageFlags.Ephemeral });
  }
  if (type === 'message' && !requirements.minMessages) {
    return interaction.reply({ content: '❌ Message-based giveaways need `min_messages` set.', flags: MessageFlags.Ephemeral });
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const endsAt = Date.now() + durationMs;
  const giveaway = await repos.giveawayStore.create({
    guildId: interaction.guildId,
    channelId: channel.id,
    messageId: null,
    prize,
    winnerCount,
    hostId: interaction.user.id,
    endsAt,
    entries: [],
    ended: false,
    cancelled: false,
    paused: false,
    pausedRemainingMs: null,
    type,
    requirements,
    currentWinners: [],
    winnerHistory: [],
    disqualified: [],
    claims: {},
    claimDeadlineAt: null,
    createdAt: new Date().toISOString(),
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`giveaway:enter:${giveaway.id}`).setLabel('🎉 Enter').setStyle(ButtonStyle.Success),
  );

  const message = await channel.send({ embeds: [giveawaySvc.buildActiveEmbed(giveaway)], components: [row] });
  const updated = await repos.giveawayStore.update(giveaway.id, { messageId: message.id });

  giveawaySvc.scheduleEnd(client, updated);
  await repos.recordGiveawayAudit(giveaway.id, 'GIVEAWAY_CREATED', interaction.user.id, { type, winnerCount });

  return interaction.editReply(`✅ Giveaway started in ${channel}: **${prize}** — ID \`${giveaway.id}\`.`);
}

async function handleEnd(interaction, client) {
  const id = interaction.options.getString('giveaway_id');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }
  if (giveaway.ended) return interaction.reply({ content: 'ℹ️ That giveaway has already ended.', flags: MessageFlags.Ephemeral });

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const winners = await giveawaySvc.endGiveaway(client, id);

  return interaction.editReply(winners.length
    ? `✅ Ended **${giveaway.prize}**. Winner(s): ${winners.map(w => `<@${w}>`).join(', ')}`
    : `✅ Ended **${giveaway.prize}**. No valid entries.`);
}

async function handleCancel(interaction, client) {
  const id = interaction.options.getString('giveaway_id');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }
  if (giveaway.ended) return interaction.reply({ content: 'ℹ️ That giveaway has already ended.', flags: MessageFlags.Ephemeral });

  await giveawaySvc.cancelGiveaway(client, id, interaction.user.id);
  return interaction.reply({ content: `✅ Cancelled **${giveaway.prize}**. No winner was selected.`, flags: MessageFlags.Ephemeral });
}

async function handlePause(interaction) {
  const id = interaction.options.getString('giveaway_id');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }
  if (giveaway.ended) return interaction.reply({ content: '❌ That giveaway has already ended.', flags: MessageFlags.Ephemeral });
  if (giveaway.paused) return interaction.reply({ content: 'ℹ️ Already paused.', flags: MessageFlags.Ephemeral });

  await giveawaySvc.pauseGiveaway(id);
  return interaction.reply({ content: `⏸️ Paused **${giveaway.prize}**. Use \`/giveaway resume\` to continue its countdown.`, flags: MessageFlags.Ephemeral });
}

async function handleResume(interaction, client) {
  const id = interaction.options.getString('giveaway_id');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }
  if (!giveaway.paused) return interaction.reply({ content: 'ℹ️ That giveaway isn\'t paused.', flags: MessageFlags.Ephemeral });

  await giveawaySvc.resumeGiveaway(client, id);
  return interaction.reply({ content: `▶️ Resumed **${giveaway.prize}**.`, flags: MessageFlags.Ephemeral });
}

async function handleList(interaction) {
  const active = await repos.giveawayStore.findWhere(g => g.guildId === interaction.guildId && !g.ended);
  if (!active.length) {
    return interaction.reply({ content: 'ℹ️ No active giveaways.', flags: MessageFlags.Ephemeral });
  }

  const lines = active
    .sort((a, b) => a.endsAt - b.endsAt)
    .map(g => `${g.paused ? '⏸️' : '⏰'} **${g.prize}** — ${g.entries.length} entries — ${g.paused ? 'paused' : `ends <t:${Math.floor(g.endsAt / 1000)}:R>`} — \`${g.id}\``);

  return interaction.reply({
    embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🎉 Active Giveaways').setDescription(lines.join('\n'))],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleInfo(interaction) {
  const id = interaction.options.getString('giveaway_id');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }

  const status = giveaway.cancelled ? 'Cancelled' : giveaway.paused ? 'Paused' : giveaway.ended ? 'Ended' : 'Active';
  const claimLines = Object.entries(giveaway.claims || {}).map(([uid, state]) => `<@${uid}>: ${state}`);
  const reqText = giveawaySvc.describeRequirements(giveaway);

  return interaction.reply({
    embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`🎉 ${giveaway.prize}`)
      .addFields(
        { name: 'Host', value: `<@${giveaway.hostId}>`, inline: true },
        { name: 'Channel', value: `<#${giveaway.channelId}>`, inline: true },
        { name: 'Status', value: status, inline: true },
        { name: 'Type', value: giveaway.type || 'standard', inline: true },
        { name: 'Winners', value: String(giveaway.winnerCount), inline: true },
        { name: 'Entries', value: String(giveaway.entries.length), inline: true },
        { name: 'Ends', value: giveaway.ended ? 'Already ended' : `<t:${Math.floor(giveaway.endsAt / 1000)}:R>`, inline: false },
        ...(giveaway.currentWinners?.length ? [{ name: 'Current Winner(s)', value: giveaway.currentWinners.map(id2 => `<@${id2}>`).join(', ') }] : []),
        ...(claimLines.length ? [{ name: 'Claim Status', value: claimLines.join('\n') }] : []),
        ...(reqText ? [{ name: 'Requirements', value: reqText }] : []),
      )
      .setFooter({ text: `ID: ${giveaway.id}` })],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleEntrants(interaction) {
  const id   = interaction.options.getString('giveaway_id');
  const page = (interaction.options.getInteger('page') || 1) - 1;
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }

  const totalPages = Math.max(1, Math.ceil(giveaway.entries.length / ENTRANTS_PAGE_SIZE));
  const clamped = Math.min(Math.max(page, 0), totalPages - 1);
  const slice = giveaway.entries.slice(clamped * ENTRANTS_PAGE_SIZE, (clamped + 1) * ENTRANTS_PAGE_SIZE);
  const lines = slice.map((uid, i) => `${clamped * ENTRANTS_PAGE_SIZE + i + 1}. <@${uid}>`);

  return interaction.reply({
    embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🎉 Giveaway Entrants')
      .setDescription(`**Prize:** ${giveaway.prize}\n**Total Entries:** ${giveaway.entries.length}\n\n${lines.join('\n') || '_No entries yet._'}`)
      .setFooter({ text: `Page ${clamped + 1}/${totalPages}` })],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleReroll(interaction, client) {
  const id = interaction.options.getString('giveaway_id');
  const overrideCount = interaction.options.getInteger('winners');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }
  if (!giveaway.ended) return interaction.reply({ content: '❌ That giveaway hasn\'t ended yet — use `/giveaway end` first.', flags: MessageFlags.Ephemeral });

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const count = overrideCount || giveaway.winnerCount;
  const result = await giveawaySvc.rerollWinners(client, id, count);

  if (!result || !result.winners.length) {
    return interaction.editReply('ℹ️ No remaining entrants to reroll from.');
  }

  return interaction.editReply(`✅ Rerolled. New winner(s): ${result.winners.map(w => `<@${w}>`).join(', ')}`);
}

async function handleDisqualify(interaction, client) {
  const id = interaction.options.getString('giveaway_id');
  const user = interaction.options.getUser('user');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }
  if (!giveaway.ended) return interaction.reply({ content: '❌ That giveaway hasn\'t ended yet.', flags: MessageFlags.Ephemeral });
  if (!(giveaway.currentWinners || []).includes(user.id)) {
    return interaction.reply({ content: `❌ ${user.tag} isn't a current winner of this giveaway.`, flags: MessageFlags.Ephemeral });
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await giveawaySvc.disqualifyWinner(client, id, user.id, interaction.user.id);
  return interaction.editReply(`✅ Disqualified ${user.tag} and attempted to reroll a replacement.`);
}

async function handleAudit(interaction) {
  const id = interaction.options.getString('giveaway_id');
  const giveaway = await repos.giveawayStore.findById(id);

  if (!giveaway || giveaway.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Giveaway not found.', flags: MessageFlags.Ephemeral });
  }

  const entries = await repos.getGiveawayAudit(id, 25);
  const lines = entries.map(e => `<t:${Math.floor(new Date(e.timestamp).getTime() / 1000)}:T> **${e.action}**${e.userId ? ` — <@${e.userId}>` : ''}`);

  return interaction.reply({
    embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`📜 Audit Trail — ${giveaway.prize}`)
      .setDescription(lines.join('\n') || '_No audit entries yet._')
      .setFooter({ text: `Showing up to 25 most recent entries • ID: ${giveaway.id}` })],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleBonusRole(interaction, sub) {
  if (!isManager(interaction.member)) {
    return interaction.reply({ content: '❌ Admin/Manager permission required to configure bonus roles.', flags: MessageFlags.Ephemeral });
  }

  if (sub === 'set') {
    const role = interaction.options.getRole('role');
    const tickets = interaction.options.getInteger('extra_tickets');
    await repos.setGiveawayBonusRole(interaction.guildId, role.id, tickets);
    return interaction.reply({ content: `✅ ${role} now grants **+${tickets}** bonus entries in every giveaway.`, flags: MessageFlags.Ephemeral });
  }

  if (sub === 'remove') {
    const role = interaction.options.getRole('role');
    const removed = await repos.removeGiveawayBonusRole(interaction.guildId, role.id);
    return interaction.reply({ content: removed ? `✅ Removed bonus entries for ${role}.` : `ℹ️ ${role} didn't have bonus entries configured.`, flags: MessageFlags.Ephemeral });
  }

  if (sub === 'list') {
    const roles = await repos.getGiveawayBonusRoles(interaction.guildId);
    if (!roles.length) return interaction.reply({ content: 'ℹ️ No bonus entry roles configured.', flags: MessageFlags.Ephemeral });
    const lines = roles.map(r => `<@&${r.roleId}>: +${r.extraTickets} entries`);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🎟️ Bonus Entry Roles').setDescription(lines.join('\n'))],
      flags: MessageFlags.Ephemeral,
    });
  }
}

const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType, MessageFlags } = require('discord.js');

const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');
const { COLORS }     = require('../utils/app-constants');
const { getRaidConfig } = require('../utils/effective-config');
const raidDetectionSvc = require('../services/raid-detection.service');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('raid')
    .setDescription('Raid detection: status, config, and manual controls')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

    .addSubcommand(s => s.setName('status').setDescription('View current raid-mode status and settings'))
    .addSubcommand(s => s.setName('lift').setDescription('Manually end raid mode and unlock channels'))
    .addSubcommand(s => s.setName('score').setDescription('Compute the risk score for a current member')
      .addUserOption(o => o.setName('user').setDescription('Member to score').setRequired(true)))

    .addSubcommand(s => s.setName('config').setDescription('Configure raid detection thresholds')
      .addIntegerOption(o => o.setName('join_threshold').setDescription('Joins within the window that trigger raid mode').setMinValue(2))
      .addIntegerOption(o => o.setName('join_window_seconds').setDescription('Window size in seconds').setMinValue(5))
      .addIntegerOption(o => o.setName('risk_threshold').setDescription('Risk score (0-100+) that triggers auto-quarantine').setMinValue(1))
      .addIntegerOption(o => o.setName('raid_duration_minutes').setDescription('How long raid mode lasts before auto-lifting').setMinValue(1)))

    .addSubcommandGroup(g => g.setName('lockchannel').setDescription('Channels to auto-lock when raid mode activates')
      .addSubcommand(s => s.setName('add').setDescription('Add a channel to the raid lock list')
        .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true).addChannelTypes(ChannelType.GuildText)))
      .addSubcommand(s => s.setName('remove').setDescription('Remove a channel from the raid lock list')
        .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
      .addSubcommand(s => s.setName('list').setDescription('List channels that auto-lock during a raid'))),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', flags: MessageFlags.Ephemeral });
    }

    const group = interaction.options.getSubcommandGroup(false);
    const sub   = interaction.options.getSubcommand();

    if (group === 'lockchannel') return handleLockChannel(interaction, sub);

    switch (sub) {
      case 'status': return handleStatus(interaction);
      case 'lift':   return handleLift(interaction);
      case 'score':  return handleScore(interaction);
      case 'config': return handleConfig(interaction);
      default:       return interaction.reply({ content: '❌ Unknown subcommand.', flags: MessageFlags.Ephemeral });
    }
  },
};

async function handleStatus(interaction) {
  const raidConfig = await getRaidConfig(interaction.guildId);
  const state = raidDetectionSvc.getRaidState(interaction.guildId);

  return interaction.reply({
    embeds: [new EmbedBuilder().setColor(state.active ? COLORS.DANGER : COLORS.SUCCESS)
      .setTitle(state.active ? '🚨 Raid Mode: ACTIVE' : '✅ Raid Mode: Inactive')
      .setDescription(state.active ? `Started <t:${Math.floor(state.startedAt / 1000)}:R>.` : 'No raid currently detected.')
      .addFields(
        { name: 'Join Threshold', value: `${raidConfig.joinThreshold} joins / ${raidConfig.joinWindowMs / 1000}s`, inline: true },
        { name: 'Risk Threshold', value: `${raidConfig.riskScoreThreshold}`, inline: true },
        { name: 'Raid Duration', value: `${raidConfig.raidModeDurationMs / 60_000} min`, inline: true },
        { name: 'Lock Channels', value: raidConfig.lockChannelIds.length ? raidConfig.lockChannelIds.map(id => `<#${id}>`).join(', ') : '_None configured_' },
      )],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleLift(interaction) {
  const lifted = await raidDetectionSvc.liftRaidMode(interaction.guild, interaction.client, `manually by ${interaction.user.tag}`);
  return interaction.reply({ content: lifted ? '✅ Raid mode lifted and channels unlocked.' : 'ℹ️ Raid mode isn\'t currently active.', flags: MessageFlags.Ephemeral });
}

async function handleScore(interaction) {
  const user = interaction.options.getUser('user');
  const member = await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) return interaction.reply({ content: '❌ That user isn\'t in this server.', flags: MessageFlags.Ephemeral });

  const raidConfig = await getRaidConfig(interaction.guildId);
  const { score, reasons } = raidDetectionSvc.computeRiskScore(member, raidConfig);

  return interaction.reply({
    embeds: [new EmbedBuilder().setColor(score >= raidConfig.riskScoreThreshold ? COLORS.DANGER : COLORS.SUCCESS)
      .setTitle(`🛡️ Risk Score — ${user.tag}`)
      .addFields(
        { name: 'Score', value: `${score}/100${score >= raidConfig.riskScoreThreshold ? ' ⚠️ above threshold' : ''}`, inline: true },
        { name: 'Reasons', value: reasons.join('\n') || '_None — no risk factors detected_' },
      )],
    flags: MessageFlags.Ephemeral,
  });
}

async function handleConfig(interaction) {
  const joinThreshold  = interaction.options.getInteger('join_threshold');
  const joinWindowSec  = interaction.options.getInteger('join_window_seconds');
  const riskThreshold  = interaction.options.getInteger('risk_threshold');
  const raidDurationMin = interaction.options.getInteger('raid_duration_minutes');

  if (joinThreshold == null && joinWindowSec == null && riskThreshold == null && raidDurationMin == null) {
    return handleStatus(interaction);
  }

  const updates = [];
  if (joinThreshold != null)  { await repos.setGuildSetting(interaction.guildId, 'security.raid.joinThreshold', joinThreshold); updates.push(`Join threshold: **${joinThreshold}**`); }
  if (joinWindowSec != null)  { await repos.setGuildSetting(interaction.guildId, 'security.raid.joinWindowMs', joinWindowSec * 1000); updates.push(`Join window: **${joinWindowSec}s**`); }
  if (riskThreshold != null) { await repos.setGuildSetting(interaction.guildId, 'security.raid.riskScoreThreshold', riskThreshold); updates.push(`Risk threshold: **${riskThreshold}**`); }
  if (raidDurationMin != null) { await repos.setGuildSetting(interaction.guildId, 'security.raid.raidModeDurationMs', raidDurationMin * 60_000); updates.push(`Raid duration: **${raidDurationMin} min**`); }

  return interaction.reply({ content: `✅ Updated:\n${updates.join('\n')}`, flags: MessageFlags.Ephemeral });
}

async function handleLockChannel(interaction, sub) {
  const current = await repos.getGuildSetting(interaction.guildId, 'security.raid.lockChannelIds', []);

  if (sub === 'list') {
    return interaction.reply({ content: current.length ? current.map(id => `<#${id}>`).join(', ') : 'ℹ️ No channels configured to auto-lock.', flags: MessageFlags.Ephemeral });
  }

  const channel = interaction.options.getChannel('channel');
  if (sub === 'add') {
    if (current.includes(channel.id)) return interaction.reply({ content: `ℹ️ ${channel} is already on the list.`, flags: MessageFlags.Ephemeral });
    await repos.setGuildSetting(interaction.guildId, 'security.raid.lockChannelIds', [...current, channel.id]);
    return interaction.reply({ content: `✅ ${channel} will now be locked during raid mode.`, flags: MessageFlags.Ephemeral });
  }

  if (sub === 'remove') {
    await repos.setGuildSetting(interaction.guildId, 'security.raid.lockChannelIds', current.filter(id => id !== channel.id));
    return interaction.reply({ content: `✅ ${channel} removed from the raid lock list.`, flags: MessageFlags.Ephemeral });
  }
}

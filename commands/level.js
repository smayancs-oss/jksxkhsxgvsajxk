const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType } = require('discord.js');

const cfg           = require('../config');
const repos         = require('../utils/app-repositories');
const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');

// Runtime-editable overlay on top of config.js defaults (mirrors the
// ticket-hub override pattern) so /level settings doesn't require a redeploy.
const runtimeOverrides = new Map(); // guildId -> partial leveling config

function getEffectiveLevelingConfig(guildId) {
  return { ...cfg.leveling, ...(runtimeOverrides.get(guildId) || {}) };
}

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },
  getEffectiveLevelingConfig,

  data: new SlashCommandBuilder()
    .setName('level')
    .setDescription('Leveling system management')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand(s => s.setName('settings').setDescription('View or update leveling settings')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable/disable the leveling system'))
      .addIntegerOption(o => o.setName('xp_min').setDescription('Minimum XP per message').setMinValue(1))
      .addIntegerOption(o => o.setName('xp_max').setDescription('Maximum XP per message').setMinValue(1))
      .addIntegerOption(o => o.setName('cooldown_seconds').setDescription('Seconds between XP awards').setMinValue(0))
      .addChannelOption(o => o.setName('announce_channel').setDescription('Channel for level-up announcements (leave empty to announce in-channel)').addChannelTypes(ChannelType.GuildText)))

    .addSubcommand(s => s.setName('reset').setDescription('Reset XP/level for a member or everyone')
      .addUserOption(o => o.setName('target').setDescription('Member to reset (omit to reset everyone)')))

    .addSubcommand(s => s.setName('role').setDescription('Set or remove a level-up role reward')
      .addIntegerOption(o => o.setName('level').setDescription('Level to attach the reward to').setRequired(true).setMinValue(1))
      .addRoleOption(o => o.setName('role').setDescription('Role to grant (omit to remove the reward for this level)')))

    .addSubcommand(s => s.setName('rewards').setDescription('View configured level-role rewards')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'rewards') {
      const entries = Object.entries(cfg.leveling.levelRoles);
      if (!entries.length) return interaction.reply({ content: 'ℹ️ No level-role rewards configured yet.', ephemeral: true });
      const lines = entries.sort((a, b) => a[0] - b[0]).map(([level, roleId]) => `**Level ${level}:** <@&${roleId}>`);
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🏅 Level Rewards').setDescription(lines.join('\n'))] });
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    if (sub === 'settings') {
      const enabled   = interaction.options.getBoolean('enabled');
      const xpMin     = interaction.options.getInteger('xp_min');
      const xpMax     = interaction.options.getInteger('xp_max');
      const cooldown  = interaction.options.getInteger('cooldown_seconds');
      const channel   = interaction.options.getChannel('announce_channel');

      const patch = {};
      if (enabled !== null) patch.enabled = enabled;
      if (xpMin !== null) patch.xpMin = xpMin;
      if (xpMax !== null) patch.xpMax = xpMax;
      if (cooldown !== null) patch.cooldownSeconds = cooldown;
      if (channel) patch.levelUpChannelId = channel.id;

      if (Object.keys(patch).length) {
        const current = runtimeOverrides.get(interaction.guildId) || {};
        runtimeOverrides.set(interaction.guildId, { ...current, ...patch });
        Object.assign(cfg.leveling, patch); // apply immediately process-wide (single-guild-focused bot)
      }

      const effective = getEffectiveLevelingConfig(interaction.guildId);
      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setTitle('⚙️ Leveling Settings')
          .addFields(
            { name: 'Enabled', value: `${effective.enabled}`, inline: true },
            { name: 'XP Range', value: `${effective.xpMin}–${effective.xpMax}`, inline: true },
            { name: 'Cooldown', value: `${effective.cooldownSeconds}s`, inline: true },
            { name: 'Announce Channel', value: effective.levelUpChannelId ? `<#${effective.levelUpChannelId}>` : '_In-channel_', inline: true },
          )],
        ephemeral: true,
      });
    }

    if (sub === 'reset') {
      const target = interaction.options.getUser('target');
      if (target) {
        await repos.resetLevelRecord(target.id, interaction.guildId);
        return interaction.reply({ content: `✅ Reset level/XP for ${target}.`, ephemeral: true });
      }
      const count = await repos.resetAllLevels(interaction.guildId);
      return interaction.reply({ content: `✅ Reset level/XP for **${count}** member(s).`, ephemeral: true });
    }

    if (sub === 'role') {
      const level = interaction.options.getInteger('level');
      const role  = interaction.options.getRole('role');

      if (role) {
        cfg.leveling.levelRoles[level] = role.id;
        return interaction.reply({ content: `✅ Members reaching **Level ${level}** will now receive ${role}.`, ephemeral: true });
      }
      delete cfg.leveling.levelRoles[level];
      return interaction.reply({ content: `✅ Removed the role reward for **Level ${level}**.`, ephemeral: true });
    }
  },
};

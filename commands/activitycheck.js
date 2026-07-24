const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const cfg          = require('../config');
const repos        = require('../utils/app-repositories');
const { isManager } = require('../utils/app-permissions');
const { COLORS }   = require('../utils/app-constants');
const { ts }       = require('../utils/helpers');
const { logger }   = require('../utils/logger');

module.exports = {
  meta: { category: 'Staff Tools', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('activitycheck')
    .setDescription('Activity check management')

    .addSubcommand(s => s.setName('start').setDescription('Start a new weekly activity check'))
    .addSubcommand(s => s.setName('end').setDescription('End the current activity check and auto-strike missing staff'))
    .addSubcommand(s => s.setName('status').setDescription('View current check status'))
    .addSubcommand(s => s.setName('checkin').setDescription('Check in for this week')),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'start') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Manager only.', ephemeral: true });

      const existing = await repos.getActiveActivityCheck(interaction.guildId);
      if (existing) return interaction.reply({ content: '❌ An activity check is already running. Use `/activitycheck end` first.', ephemeral: true });

      await interaction.guild.members.fetch();
      const staffList = interaction.guild.members.cache
        .filter(m => !m.user.bot && m.roles.cache.has(cfg.roles.staff))
        .map(m => m.id);

      const intervalDays = cfg.activityCheck.intervalDays ?? 7;
      const weekEnd = new Date(Date.now() + intervalDays * 86_400_000).toISOString();

      const check = await repos.createActivityCheck({
        guildId:   interaction.guildId,
        staffList,
        weekEnd,
        warnedUsers: [],
      });

      const embed = new EmbedBuilder().setColor(COLORS.SUCCESS)
        .setTitle('📋 Weekly Activity Check')
        .setDescription(
          `A new activity check has started!\n\n` +
          `**Deadline:** ${ts(weekEnd, 'F')} (${ts(weekEnd)})\n` +
          `**Staff registered:** ${staffList.length}\n\n` +
          `Click the button below to check in. ` +
          `Staff who do not check in will be warned ${cfg.activityCheck.warnBeforeStrikeHours}h before the deadline then auto-struck.`,
        ).setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ac:checkin').setLabel('✅ Check In').setStyle(ButtonStyle.Success),
      );

      try {
        const channel = await interaction.guild.channels.fetch(cfg.activityCheck.channelId);
        const msg     = await channel.send({ embeds: [embed], components: [row] });
        await repos.activityCheckStore.update(check.id, { panelMessageId: msg.id, panelChannelId: channel.id });
      } catch (err) { logger.error('[ActivityCheck] Panel post failed:', err); }

      return interaction.reply({ content: `✅ Activity check started. Ends ${ts(weekEnd)}.`, ephemeral: true });
    }

    if (sub === 'end') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Manager only.', ephemeral: true });
      const check = await repos.getActiveActivityCheck(interaction.guildId);
      if (!check) return interaction.reply({ content: '❌ No active activity check.', ephemeral: true });

      await interaction.deferReply({ ephemeral: true });
      await endCheckAndStrike(check, client);
      return interaction.editReply('✅ Activity check ended. Strikes issued to absent staff.');
    }

    if (sub === 'status') {
      const check = await repos.getActiveActivityCheck(interaction.guildId);
      if (!check) return interaction.reply({ content: '📭 No active activity check.', ephemeral: true });

      const missing = check.staffList.filter(u => !check.participants.includes(u));
      return interaction.reply({ ephemeral: true, embeds: [
        new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📊 Activity Check Status')
          .addFields(
            { name: 'Deadline',    value: ts(check.weekEnd, 'F'), inline: true },
            { name: 'Checked In', value: `${check.participants.length}/${check.staffList.length}`, inline: true },
            { name: 'Missing',    value: missing.length ? missing.map(u => `<@${u}>`).join(', ') : '✅ Everyone checked in!', inline: false },
          ).setTimestamp(),
      ] });
    }

    if (sub === 'checkin') {
      return this._handleCheckin(interaction);
    }
  },

  async handleButton(interaction, client) {
    if (interaction.customId === 'ac:checkin') {
      return this._handleCheckin(interaction);
    }
  },

  async _handleCheckin(interaction) {
    const check = await repos.getActiveActivityCheck(interaction.guildId);
    if (!check) return interaction.reply({ content: '📭 No active activity check.', ephemeral: true });
    if (!check.staffList.includes(interaction.user.id)) {
      return interaction.reply({ content: '❌ You are not on the staff list for this check.', ephemeral: true });
    }
    if (check.participants.includes(interaction.user.id)) {
      return interaction.reply({ content: '✅ You have already checked in!', ephemeral: true });
    }
    await repos.addParticipant(check.id, interaction.user.id);
    return interaction.reply({ content: '✅ Checked in! You\'re marked as active for this week.', ephemeral: true });
  },
};

// Called from the scheduler in ready.js
async function runActivityCheckCycle(client) {
  const { activityCheckStore } = repos;
  const checks = await activityCheckStore.findWhere(c => c.isActive);

  for (const check of checks) {
    if (!check.weekEnd) continue;
    const now          = Date.now();
    const weekEndMs    = new Date(check.weekEnd).getTime();
    const warnWindowMs = (cfg.activityCheck.warnBeforeStrikeHours ?? 24) * 3_600_000;

    // Warning phase
    if (now >= weekEndMs - warnWindowMs && now < weekEndMs) {
      const notWarned = (check.staffList ?? []).filter(u =>
        !check.participants.includes(u) && !(check.warnedUsers ?? []).includes(u),
      );
      for (const userId of notWarned) {
        try {
          const guild  = await client.guilds.fetch(check.guildId);
          const member = await guild.members.fetch(userId).catch(() => null);
          if (!member) continue;
          const hoursLeft = Math.ceil((weekEndMs - now) / 3_600_000);
          await member.user.send({ embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
            .setTitle('⚠️ Activity Check Reminder')
            .setDescription(
              `You have not checked in for this week's activity check.\n\n` +
              `You have **${hoursLeft}h** remaining before you are automatically struck.\n\n` +
              `Use \`/activitycheck checkin\` or click the button in <#${cfg.activityCheck.channelId}>.`,
            ).setTimestamp()] });
        } catch { /* ignore */ }
      }
      await activityCheckStore.update(check.id, {
        warnedUsers: [...new Set([...(check.warnedUsers ?? []), ...notWarned])],
      });
    }

    // Strike phase
    if (now >= weekEndMs) {
      await endCheckAndStrike(check, client);
    }
  }
}

async function endCheckAndStrike(check, client) {
  const inactive = (check.staffList ?? []).filter(u => !check.participants.includes(u));
  for (const userId of inactive) {
    try {
      await repos.createStrike({
        guildId:       check.guildId,
        userId,
        reason:        'Missed weekly activity check',
        issuerUsername: client.user.username,
        source:        'auto',
      });
      const guild  = await client.guilds.fetch(check.guildId).catch(() => null);
      const member = guild ? await guild.members.fetch(userId).catch(() => null) : null;
      if (member) {
        await member.user.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
          .setTitle('🚨 Activity Check Strike')
          .setDescription('You missed this week\'s activity check and have been automatically struck.').setTimestamp()] }).catch(() => {});
      }
    } catch (err) { logger.error('[ActivityCheck] Strike error:', err); }
  }
  await repos.activityCheckStore.update(check.id, { isActive: false, endedAt: new Date().toISOString() });
  logger.info(`[ActivityCheck] Check ${check.id} ended — ${inactive.length} auto-strike(s) issued.`);
}

module.exports.runActivityCheckCycle = runActivityCheckCycle;

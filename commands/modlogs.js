const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');

const repos            = require('../utils/app-repositories');
const { isBaseStaff }  = require('../utils/app-permissions');
const { ts, trunc }    = require('../utils/helpers');
const { COLORS }       = require('../utils/app-constants');

const PAGE_SIZE = 10;

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('modlogs')
    .setDescription('View moderation action logs')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Filter by target user'))
    .addIntegerOption(o => o.setName('page').setDescription('Page number (default 1)').setMinValue(1)),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const page   = interaction.options.getInteger('page') || 1;

    const all = await repos.getModLogs(interaction.guildId, target?.id, 500);
    if (!all.length) {
      return interaction.reply({ content: target ? `ℹ️ No mod-log entries for ${target}.` : 'ℹ️ No mod-log entries yet.', ephemeral: true });
    }

    const totalPages = Math.ceil(all.length / PAGE_SIZE);
    const clampedPage = Math.min(page, totalPages);
    const slice = all.slice((clampedPage - 1) * PAGE_SIZE, clampedPage * PAGE_SIZE);

    const embed = new EmbedBuilder()
      .setColor(COLORS.NEUTRAL)
      .setTitle(target ? `🛡️ Mod Logs — ${target.tag}` : '🛡️ Mod Logs')
      .setDescription(slice.map(l =>
        `**${l.action}** ${l.targetTag ? `→ ${l.targetTag}` : ''}\n` +
        `*by ${l.actorTag} • ${ts(l.createdAt)}*\n` +
        `${trunc(l.reason, 200)}`,
      ).join('\n\n'))
      .setFooter({ text: `Page ${clampedPage}/${totalPages} • ${all.length} total entries` })
      .setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};

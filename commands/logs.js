const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType, MessageFlags } = require('discord.js');

const cfg           = require('../config');
const repos         = require('../utils/app-repositories');
const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');
const { getModLogChannel, getGeneralLogChannel } = require('../utils/effective-config');
const { syncPaymentLogChannel } = require('../utils/legacy-config-sync');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('logs')
    .setDescription('View or configure the consolidated log channels')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName('view').setDescription('View the configured log channels'))
    .addSubcommand(s => s.setName('set').setDescription('Set a consolidated log channel')
      .addStringOption(o => o.setName('type').setDescription('Which log channel to set').setRequired(true)
        .addChoices(
          { name: 'Mod (moderation, security, payments, management, applications)', value: 'mod' },
          { name: 'General (ticket activity, suggestions, music)', value: 'general' },
        ))
      .addChannelOption(o => o.setName('channel').setDescription('Log channel').setRequired(true).addChannelTypes(ChannelType.GuildText))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const [modLogChannelId, generalLogChannelId] = await Promise.all([
        getModLogChannel(interaction.guildId),
        getGeneralLogChannel(interaction.guildId),
      ]);

      const transcriptRows = Object.entries(cfg.ticketTypes)
        .map(([, def]) => `**${def.label}:** ${def.transcriptChannelId ? `<#${def.transcriptChannelId}>` : '_Not set_'}`);

      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📋 Log Channel Configuration')
          .addFields(
            {
              name: '🛡️ Mod Log',
              value: modLogChannelId ? `<#${modLogChannelId}>` : '_Not set_',
            },
            {
              name: '📋 General Log',
              value: generalLogChannelId ? `<#${generalLogChannelId}>` : '_Not set_',
            },
            {
              name: '📝 Application Channel (not consolidated)',
              value: cfg.applications.reviewChannelId ? `<#${cfg.applications.reviewChannelId}>` : '_Not set_',
            },
            {
              name: '🎫 Ticket Transcripts (per type, not consolidated)',
              value: [
                ...transcriptRows,
                `**Quarantine Appeal:** ${cfg.quarantineAppeal.transcriptChannelId ? `<#${cfg.quarantineAppeal.transcriptChannelId}>` : '_Not set_'}`,
                `**Designer Tickets:** ${cfg.designerTickets.transcriptChannelId ? `<#${cfg.designerTickets.transcriptChannelId}>` : '_Not set_'}`,
              ].join('\n') || '_None configured_',
            },
          )
          .setFooter({ text: 'Applications channel: /application setup. Transcripts: /ticket setup. Neither is set via /logs.' })],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', flags: MessageFlags.Ephemeral });
    }

    const type    = interaction.options.getString('type');
    const channel = interaction.options.getChannel('channel');
    const key     = type === 'mod' ? 'logging.modLogChannelId' : 'logging.generalLogChannelId';

    await repos.setGuildSetting(interaction.guildId, key, channel.id);

    if (type === 'mod') {
      // commands/payment.js reads its log channel from a separate on-disk
      // config.json (it's explicitly excluded from edits — see utils/db.js).
      // That file has no concept of per-guild settings, so this can only
      // ever mirror the single most-recently-set mod log channel.
      syncPaymentLogChannel(channel.id);
    }

    return interaction.reply({ content: `✅ **${type === 'mod' ? 'Mod' : 'General'}** log channel set to ${channel} for this server.`, flags: MessageFlags.Ephemeral });
  },
};

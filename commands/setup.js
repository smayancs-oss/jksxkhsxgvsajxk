const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg           = require('../config');
const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');
const { getModLogChannel, getGeneralLogChannel } = require('../utils/effective-config');

function checkItem(label, isConfigured, hint) {
  return `${isConfigured ? '✅' : '⚠️'} **${label}**${isConfigured ? '' : ` — ${hint}`}`;
}

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Checklist of what still needs configuring')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const [modLogChannelId, generalLogChannelId] = await Promise.all([
      getModLogChannel(interaction.guildId),
      getGeneralLogChannel(interaction.guildId),
    ]);

    const items = [
      checkItem('Mod log channel', !!modLogChannelId, 'run `/logs set type:mod`'),
      checkItem('General log channel', !!generalLogChannelId, 'run `/logs set type:general`'),
      checkItem('Muted role', !!cfg.moderation.mutedRoleId, 'set `MUTED_ROLE_ID` in your environment'),
      checkItem('Quarantine role', !!cfg.moderation.quarantineRoleId, 'set `QUARANTINE_ROLE_ID` in your environment'),
      checkItem('Welcome channel', cfg.welcome.enabled, 'run `/welcome setup`'),
      checkItem('Goodbye channel', cfg.goodbye.enabled, 'run `/goodbye setup`'),
      checkItem('Verification', cfg.verification.enabled, 'run `/verification setup` then `/verification panel`'),
      checkItem('Suggestions channel', cfg.suggestions.enabled, 'run `/suggestion setup`'),
      checkItem('Support ticket category', !!cfg.ticketTypes.support.categoryId, 'run `/ticket category type:support`'),
      checkItem('Ticket panel posted', false, 'run `/ticket panel` in your desired channel (can\'t auto-detect this — check manually)'),
      checkItem('Gemini AI configured', !!process.env.GEMINI_API_KEY, 'set `GEMINI_API_KEY` in your environment'),
      checkItem('Bot owner ID (for !reset)', !!process.env.BOT_OWNER_ID, 'set `BOT_OWNER_ID` in your environment'),
    ];

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🛠️ Setup Checklist').setDescription(items.join('\n'))
        .setFooter({ text: 'Run /config for a full overview of current settings.' })],
      ephemeral: true,
    });
  },
};

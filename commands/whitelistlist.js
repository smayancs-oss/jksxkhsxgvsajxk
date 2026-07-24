const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');
const { ts, chunk }  = require('../utils/helpers');
const { COLORS }     = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('whitelistlist')
    .setDescription('List all whitelisted users')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const list = await repos.listWhitelist(interaction.guildId);
    if (!list.length) return interaction.reply({ content: 'ℹ️ No users are whitelisted.', ephemeral: true });

    const lines = list.map(w => `<@${w.userId}> — added ${ts(w.createdAt)} by <@${w.addedById}>${w.reason ? ` — *${w.reason}*` : ''}`);

    return interaction.reply({
      ephemeral: true,
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`🛡️ Whitelist (${list.length})`)
        .setDescription(chunk(lines, 15)[0].join('\n'))
        .setFooter({ text: list.length > 15 ? `Showing 15 of ${list.length}` : `${list.length} total` })],
    });
  },
};

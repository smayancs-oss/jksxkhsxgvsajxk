const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');
const { ts, chunk }  = require('../utils/helpers');
const { COLORS }     = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('security-flags')
    .setDescription('Manage flagged members')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

    .addSubcommand(s => s.setName('list').setDescription('List all currently flagged members'))

    .addSubcommand(s => s.setName('remove').setDescription('Clear a flag')
      .addUserOption(o => o.setName('target').setDescription('User').setRequired(true))),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const flags = await repos.listSecurityFlags(interaction.guildId);
      if (!flags.length) return interaction.reply({ content: 'ℹ️ No members are currently flagged.', ephemeral: true });

      const lines = flags.map(f => `<@${f.userId}> — **${f.reason}** _(${f.source})_ — ${ts(f.createdAt)} • \`${f.id}\``);
      return interaction.reply({
        ephemeral: true,
        embeds: [new EmbedBuilder().setColor(COLORS.WARNING).setTitle(`🚩 Flagged Members (${flags.length})`)
          .setDescription(chunk(lines, 15)[0].join('\n'))
          .setFooter({ text: flags.length > 15 ? `Showing 15 of ${flags.length}` : `${flags.length} total` })],
      });
    }

    if (sub === 'remove') {
      const target = interaction.options.getUser('target');
      const flags  = await repos.listSecurityFlags(interaction.guildId);
      const mine   = flags.filter(f => f.userId === target.id);
      if (!mine.length) return interaction.reply({ content: `ℹ️ ${target} has no flags.`, ephemeral: true });

      for (const f of mine) await repos.removeSecurityFlag(f.id);
      return interaction.reply({ content: `✅ Cleared **${mine.length}** flag(s) for ${target}.`, ephemeral: true });
    }
  },
};

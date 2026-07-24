const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const repos           = require('../utils/app-repositories');
const { isBaseStaff } = require('../utils/app-permissions');
const { ts }          = require('../utils/helpers');
const { COLORS }      = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('View a member\'s active warnings/strikes')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true)),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const target = interaction.options.getUser('target');
    const active  = await repos.getActiveStrikes(target.id, interaction.guildId);

    if (!active.length) return interaction.reply({ content: `ℹ️ ${target} has no active warnings/strikes.`, ephemeral: true });

    const lines = active.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((s, i) => `**${i + 1}.** ${s.reason} — by ${s.issuerUsername} (${ts(s.createdAt)})`);

    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(COLORS.WARNING).setTitle(`⚠️ Warnings — ${target.tag}`).setDescription(lines.join('\n'))
        .setFooter({ text: `${active.length} active` })],
      ephemeral: true,
    });
  },
};

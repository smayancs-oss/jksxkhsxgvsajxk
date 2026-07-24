const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const cfg              = require('../config');
const { getModLogChannel } = require('../utils/effective-config');
const repos            = require('../utils/app-repositories');
const { isHighStaff }  = require('../utils/app-permissions');
const { COLORS }       = require('../utils/app-constants');

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('sponsoradd')
    .setDescription('Add to the sponsor total')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addNumberOption(o => o.setName('amount').setDescription('Amount to add').setRequired(true).setMinValue(0.01))
    .addStringOption(o => o.setName('note').setDescription('Note (e.g. sponsor name)')),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }

    const amount = interaction.options.getNumber('amount');
    const note   = interaction.options.getString('note');

    const newTotal = await repos.adjustSponsorTotal(interaction.guildId, amount, interaction.user.id, note);

    const modLogChannelId = await getModLogChannel(interaction.guildId);
      if (modLogChannelId) {
        const ch = await interaction.guild.channels.fetch(modLogChannelId).catch(() => null);
      if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setTitle('💰 Sponsor Total Increased')
        .addFields(
          { name: 'Added', value: `+${amount}`, inline: true },
          { name: 'New Total', value: `${newTotal}`, inline: true },
          { name: 'By', value: interaction.user.tag, inline: true },
          ...(note ? [{ name: 'Note', value: note }] : []),
        ).setTimestamp()] });
    }

    return interaction.reply({ content: `✅ Added **${amount}**. New total: **${newTotal}**.`, ephemeral: true });
  },
};

const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const repos          = require('../utils/app-repositories');
const { isManager }  = require('../utils/app-permissions');
const { COLORS }     = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('invites')
    .setDescription('Invite count management')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand(s => s.setName('check').setDescription('Check a member\'s invite count')
      .addUserOption(o => o.setName('target').setDescription('Member (default: you)')))

    .addSubcommand(s => s.setName('reset').setDescription('Reset a member\'s invite count to 0')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true)))

    .addSubcommand(s => s.setName('resetall').setDescription('Reset every tracked invite count in this server')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'check') {
      const target = interaction.options.getUser('target') || interaction.user;
      const count  = await repos.getInviteCount(target.id, interaction.guildId);
      return interaction.reply({ ephemeral: true, embeds: [
        new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle(`📨 Invites — ${target.username}`)
          .setDescription(`**${count}** tracked invite(s).`)
          .setFooter({ text: 'Counts joins attributed to this member\'s invite links since the bot started tracking.' }),
      ] });
    }

    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    if (sub === 'reset') {
      const target = interaction.options.getUser('target');
      await repos.resetInviteCount(target.id, interaction.guildId);
      return interaction.reply({ content: `✅ Reset invite count for ${target}.`, ephemeral: true });
    }

    if (sub === 'resetall') {
      const count = await repos.resetAllInviteCounts(interaction.guildId);
      return interaction.reply({ content: `✅ Reset invite counts for **${count}** tracked member(s).`, ephemeral: true });
    }
  },
};

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('View information about a member')
    .addUserOption(o => o.setName('user').setDescription('Member to look up')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });

    const roles = member.roles.cache.filter(r => r.id !== interaction.guild.id).sort((a, b) => b.position - a.position);

    const embed = new EmbedBuilder()
      .setColor(member.displayColor || COLORS.PRIMARY)
      .setTitle(target.tag)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: 'Nickname', value: member.nickname || '_None_', inline: true },
        { name: 'Joined Server', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>`, inline: true },
        { name: 'Account Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:D>`, inline: true },
        { name: `Roles (${roles.size})`, value: roles.size ? roles.map(r => `<@&${r.id}>`).slice(0, 15).join(' ') : '_None_' },
      )
      .setFooter({ text: `User ID: ${target.id}` })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};

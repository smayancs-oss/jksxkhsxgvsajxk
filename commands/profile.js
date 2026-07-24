const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const repos       = require('../utils/app-repositories');
const levelingSvc = require('../services/leveling.service');
const { COLORS }  = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('View a member\'s full profile (level, vouches, IGN, join date)')
    .addUserOption(o => o.setName('user').setDescription('Member to check')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });

    const [record, rank, vouches, link] = await Promise.all([
      repos.getLevelRecord(target.id, interaction.guildId),
      repos.getRank(target.id, interaction.guildId),
      repos.getUserVouches(target.id, interaction.guildId),
      repos.getIgnLink(target.id, interaction.guildId),
    ]);

    const xp = record?.xp || 0;
    const { level } = levelingSvc.progressWithinLevel(xp);

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`🪪 ${target.username}'s Profile`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: 'Joined Server', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>`, inline: true },
        { name: 'Account Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:D>`, inline: true },
        { name: 'Linked IGN', value: link?.ign || '_Not linked_', inline: true },
        { name: 'Level', value: `${level}`, inline: true },
        { name: 'XP', value: `${xp.toLocaleString()}`, inline: true },
        { name: 'Rank', value: rank ? `#${rank}` : '_Unranked_', inline: true },
        { name: `Vouches (${vouches.length})`, value: vouches.length ? vouches.slice(0, 5).map(v => `• ${v.type || 'general'}: ${v.reason || 'No reason given'}`).join('\n') : '_None yet_' },
      )
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};

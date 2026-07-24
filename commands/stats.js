const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const repos      = require('../utils/app-repositories');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('View bot and server usage statistics'),

  async execute(interaction, client) {
    const [top, total] = await Promise.all([
      repos.getTopCommands(interaction.guildId, 5),
      repos.getTotalCommandUsage(interaction.guildId),
    ]);

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`📊 ${interaction.guild.name} Statistics`)
      .addFields(
        { name: 'Members', value: `${interaction.guild.memberCount}`, inline: true },
        { name: 'Commands Registered', value: `${client.commands.size}`, inline: true },
        { name: 'Commands Run (this server)', value: `${total}`, inline: true },
      );

    if (top.length) {
      embed.addFields({ name: 'Most Used Commands', value: top.map((c, i) => `${i + 1}. \`/${c.commandName}\` — ${c.count} use(s)`).join('\n') });
    }

    return interaction.reply({ embeds: [embed] });
  },
};

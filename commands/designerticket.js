const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const cfg           = require('../config');
const ticketService = require('../services/ticket.service');
const { isStaff }   = require('../utils/helpers');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('designerticket').setDescription('Designer ticket management')
    .addSubcommand(s => s.setName('panel').setDescription('Post the ticket panel'))
    .addSubcommand(s => s.setName('close').setDescription('Close this ticket')),

  async execute(interaction, client) {
    const sub    = interaction.options.getSubcommand();
    const dtCfg  = cfg.designerTickets;

    if (sub === 'panel') {
      if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
      const embed = new EmbedBuilder().setColor(dtCfg.panel.color).setTitle(dtCfg.panel.title)
        .setDescription(dtCfg.panel.description).setFooter({ text: dtCfg.panel.footer }).setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('dt:open').setLabel(dtCfg.panel.buttonLabel).setStyle(ButtonStyle.Primary),
      );
      return interaction.reply({ embeds: [embed], components: [row] });
    }

    if (sub === 'close') {
      return ticketService.closeTicket(interaction);
    }
  },
};

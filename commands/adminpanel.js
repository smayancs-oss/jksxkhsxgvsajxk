const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits,
} = require('discord.js');
const cfg = require('../config');
const { buildApplyEmbed } = require('../utils/app-embeds');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('adminpanel').setDescription('Post a system panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('type').setDescription('Panel type').setRequired(true)
      .addChoices(
        { name: 'Applications',     value: 'applications'    },
        { name: 'Designer Tickets', value: 'designertickets' },
      )),

  async execute(interaction) {
    const type = interaction.options.getString('type');

    if (type === 'applications') {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('apply:open').setLabel(cfg.applications.panel.buttonLabel).setStyle(ButtonStyle.Primary),
      );
      return interaction.reply({ embeds: [buildApplyEmbed()], components: [row] });
    }

    if (type === 'designertickets') {
      const dtCfg = cfg.designerTickets;
      const embed = new EmbedBuilder().setColor(dtCfg.panel.color).setTitle(dtCfg.panel.title)
        .setDescription(dtCfg.panel.description).setFooter({ text: dtCfg.panel.footer }).setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('dt:open').setLabel(dtCfg.panel.buttonLabel).setStyle(ButtonStyle.Primary),
      );
      return interaction.reply({ embeds: [embed], components: [row] });
    }
  },
};

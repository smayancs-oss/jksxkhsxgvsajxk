const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder,
} = require('discord.js');

const cfg        = require('../config');
const flowSvc    = require('../services/flow.service');
const { buildApplyEmbed } = require('../utils/app-embeds');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('apply')
    .setDescription('Open the FarmHub application panel'),

  async execute(interaction) {
    const embed = buildApplyEmbed();
    const row   = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('apply:open')
        .setLabel(cfg.applications.panel.buttonLabel)
        .setStyle(ButtonStyle.Primary),
    );
    return interaction.reply({ embeds: [embed], components: [row] });
  },

  async handleButton(interaction, client) {
    if (interaction.customId === 'apply:open') {
      const options = cfg.applications.applicationTypes.map(t => ({
        label: t.name, description: t.description?.slice(0, 100) ?? '', value: t.id,
      }));
      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('apply:type_select')
          .setPlaceholder('Select the position you are applying for…')
          .addOptions(options),
      );
      return interaction.reply({ content: 'Which position would you like to apply for?', components: [row], ephemeral: true });
    }
  },

  async handleSelect(interaction, client) {
    if (interaction.customId === 'apply:type_select') {
      const typeId = interaction.values[0];
      await interaction.deferReply({ ephemeral: true });
      await flowSvc.startFlow(interaction.user, typeId, interaction.guildId, interaction.channel);
      return interaction.editReply({ content: '📬 Check your DMs!', components: [] });
    }
  },
};

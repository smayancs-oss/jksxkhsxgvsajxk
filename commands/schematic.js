const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const cfg          = require('../config');
const schStore     = require('../schematics/schematic.store');
const schFlow      = require('../schematics/schematic.flow');
const { buildSubmissionEmbed } = require('../schematics/schematic.embeds');
const { isStaff }  = require('../utils/helpers');
const { COLORS }   = require('../utils/app-constants');

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('schematic').setDescription('Schematic submissions and management')
    .addSubcommand(s => s.setName('submit').setDescription('Submit a schematic via DM flow'))
    .addSubcommand(s => s.setName('panel').setDescription('Post the schematic submission panel'))
    .addSubcommand(s => s.setName('view').setDescription('View a schematic by ID')
      .addStringOption(o => o.setName('id').setDescription('Schematic ID').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List your submitted schematics')),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'submit') {
      await interaction.deferReply({ ephemeral: true });
      await schFlow.startFlow(interaction.user, interaction.channel);
      return interaction.editReply({ content: '📬 Check your DMs!' });
    }

    if (sub === 'panel') {
      if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
      const cfg_ = cfg.schematics;
      const embed = new EmbedBuilder().setColor(cfg_.panel.color).setTitle(cfg_.panel.title)
        .setDescription(cfg_.panel.description).setFooter({ text: cfg_.panel.footer }).setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('sch:submit_open').setLabel(cfg_.panel.buttonLabel).setStyle(ButtonStyle.Primary),
      );
      return interaction.reply({ embeds: [embed], components: [row] });
    }

    if (sub === 'view') {
      const id  = interaction.options.getString('id');
      const sch = await schStore.findById(id);
      if (!sch) return interaction.reply({ content: '❌ Not found.', ephemeral: true });
      return interaction.reply({ embeds: [buildSubmissionEmbed(sch)], ephemeral: true });
    }

    if (sub === 'list') {
      const all = await schStore.findWhere(s => s.userId === interaction.user.id);
      if (!all.length) return interaction.reply({ content: '📭 No schematics submitted yet.', ephemeral: true });
      const fields = all.slice(0, 10).map(s => ({ name: s.name, value: `Status: **${s.status}** | Category: ${s.category ?? 'N/A'} | \`${s.id}\`` }));
      return interaction.reply({ ephemeral: true, embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📐 Your Schematics').addFields(fields).setTimestamp()] });
    }
  },

  handleButton: (i, c) => schFlow.handleButton(i, c),
  handleSelect: (i, c) => schFlow.handleSelect(i, c),
};

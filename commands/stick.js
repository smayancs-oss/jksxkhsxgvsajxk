const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const repos            = require('../utils/app-repositories');
const { isHighStaff }  = require('../utils/app-permissions');
const { COLORS }       = require('../utils/app-constants');

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('stick')
    .setDescription('Stick a message to the bottom of this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName('message').setDescription('Message content to stick').setRequired(true).setMaxLength(1500)),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }

    const content = interaction.options.getString('message');
    await interaction.deferReply({ ephemeral: true });

    const sent = await interaction.channel.send({
      embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('📌 Pinned Message').setDescription(content).setTimestamp()],
    });

    await repos.setSticky(interaction.channel.id, interaction.guildId, content, interaction.user.id, sent.id);

    return interaction.editReply(`📌 Sticky message set in ${interaction.channel}.`);
  },
};

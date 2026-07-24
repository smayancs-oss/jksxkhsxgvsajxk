const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');

const HEX_REGEX = /^#?[0-9a-fA-F]{6}$/;

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Send a custom embed to a channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName('description').setDescription('Embed body text').setRequired(true).setMaxLength(3900))
    .addStringOption(o => o.setName('title').setDescription('Embed title').setMaxLength(256))
    .addChannelOption(o => o.setName('channel').setDescription('Target channel (default: current)'))
    .addStringOption(o => o.setName('color').setDescription('Hex color, e.g. #5865F2'))
    .addStringOption(o => o.setName('image').setDescription('Image URL'))
    .addStringOption(o => o.setName('thumbnail').setDescription('Thumbnail URL'))
    .addStringOption(o => o.setName('footer').setDescription('Footer text').setMaxLength(2048)),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const description = interaction.options.getString('description');
    const title        = interaction.options.getString('title');
    const channel       = interaction.options.getChannel('channel') || interaction.channel;
    const colorInput    = interaction.options.getString('color');
    const image          = interaction.options.getString('image');
    const thumbnail       = interaction.options.getString('thumbnail');
    const footer            = interaction.options.getString('footer');

    if (colorInput && !HEX_REGEX.test(colorInput)) {
      return interaction.reply({ content: '❌ Invalid hex color. Example: `#5865F2`.', ephemeral: true });
    }
    if (typeof channel.send !== 'function') {
      return interaction.reply({ content: '❌ I can\'t send messages in that channel type.', ephemeral: true });
    }

    const embed = new EmbedBuilder()
      .setColor(colorInput ? parseInt(colorInput.replace('#', ''), 16) : COLORS.PRIMARY)
      .setDescription(description)
      .setTimestamp();
    if (title)     embed.setTitle(title);
    if (image)     embed.setImage(image);
    if (thumbnail) embed.setThumbnail(thumbnail);
    if (footer)    embed.setFooter({ text: footer });

    try {
      await channel.send({ embeds: [embed] });
    } catch (err) {
      return interaction.reply({ content: `❌ Failed to send: ${err.message}`, ephemeral: true });
    }

    return interaction.reply({ content: `✅ Embed sent to ${channel}.`, ephemeral: true });
  },
};

const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits,
} = require('discord.js');
const { isStaff } = require('../utils/helpers');
const { COLORS }  = require('../utils/app-constants');

const pending = new Map(); // token → { messageIds, channelId }

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('purge').setDescription('Bulk delete messages with optional filters')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName('amount').setDescription('Messages to delete (1–100)').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption(o => o.setName('user').setDescription('Only from this user'))
    .addStringOption(o => o.setName('contains').setDescription('Only containing this text'))
    .addBooleanOption(o => o.setName('bots').setDescription('Only bot messages'))
    .addBooleanOption(o => o.setName('images').setDescription('Only messages with image attachments'))
    .addBooleanOption(o => o.setName('embeds').setDescription('Only messages containing embeds'))
    .addChannelOption(o => o.setName('channel').setDescription('Target channel (default: current)')),

  async execute(interaction, client) {
    if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    const amount     = interaction.options.getInteger('amount');
    const user       = interaction.options.getUser('user');
    const contains   = interaction.options.getString('contains');
    const botsOnly   = interaction.options.getBoolean('bots') ?? false;
    const imagesOnly = interaction.options.getBoolean('images') ?? false;
    const embedsOnly = interaction.options.getBoolean('embeds') ?? false;
    const channel    = interaction.options.getChannel('channel') || interaction.channel;

    await interaction.deferReply({ ephemeral: true });
    const fetched  = await channel.messages.fetch({ limit: Math.min(amount * 2, 100) });
    const cutoff   = Date.now() - 14 * 86_400_000;

    const filtered = [...fetched.values()].filter(m => {
      if (m.createdTimestamp <= cutoff) return false;
      if (user       && m.author.id !== user.id) return false;
      if (botsOnly   && !m.author.bot)           return false;
      if (imagesOnly && !m.attachments.some(a => a.contentType?.startsWith('image/'))) return false;
      if (embedsOnly && m.embeds.length === 0)   return false;
      if (contains   && !m.content.toLowerCase().includes(contains.toLowerCase())) return false;
      return true;
    }).slice(0, amount);

    if (!filtered.length) return interaction.editReply('❌ No messages matched your filters.');

    const parts = [];
    if (user)       parts.push(`from <@${user.id}>`);
    if (contains)   parts.push(`containing "${contains}"`);
    if (botsOnly)   parts.push('bots only');
    if (imagesOnly) parts.push('images only');
    if (embedsOnly) parts.push('embeds only');

    if (amount >= 20) {
      const token = `${interaction.user.id}_${Date.now()}`;
      pending.set(token, { ids: filtered.map(m => m.id), channelId: channel.id });
      setTimeout(() => pending.delete(token), 60_000);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`purge:confirm:${token}`).setLabel('🗑️ Confirm Delete').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('purge:cancel').setLabel('✖ Cancel').setStyle(ButtonStyle.Secondary),
      );
      return interaction.editReply({ embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
        .setTitle('⚠️ Confirm Bulk Delete')
        .setDescription(`Delete up to **${filtered.length}** message(s) in <#${channel.id}>${parts.length ? `\nFilters: ${parts.join(', ')}` : ''}`)
        .setFooter({ text: 'Expires in 60 seconds.' })], components: [row] });
    }

    await executePurge(interaction, channel, filtered.map(m => m.id));
  },

  async handleButton(interaction, client) {
    const id = interaction.customId;
    if (id === 'purge:cancel') return interaction.update({ content: '✖ Cancelled.', embeds: [], components: [] });
    if (id.startsWith('purge:confirm:')) {
      const token = id.replace('purge:confirm:', '');
      const data  = pending.get(token);
      if (!data) return interaction.update({ content: '❌ Expired.', embeds: [], components: [] });
      pending.delete(token);
      await interaction.deferUpdate();
      const ch = await interaction.guild.channels.fetch(data.channelId);
      await executePurge(interaction, ch, data.ids, true);
    }
  },
};

async function executePurge(interaction, channel, ids, isUpdate = false) {
  try {
    const deleted = await channel.bulkDelete(ids, true);
    const reply   = `🗑️ Deleted **${deleted.size}** message(s).`;
    if (isUpdate) return interaction.editReply({ content: reply, embeds: [], components: [] });
    return interaction.editReply(reply);
  } catch (err) {
    const msg = `❌ Error: ${err.message}`;
    if (isUpdate) return interaction.editReply({ content: msg, components: [] });
    return interaction.editReply(msg);
  }
}

module.exports.executePurge = executePurge;

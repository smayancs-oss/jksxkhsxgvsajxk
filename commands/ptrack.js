const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const cfg              = require('../config');
const { getModLogChannel } = require('../utils/effective-config');
const repos            = require('../utils/app-repositories');
const { isBaseStaff }  = require('../utils/app-permissions');
const { COLORS }       = require('../utils/app-constants');

const TAX_RATE = 0.10;

function buildTrackerEmbed(entry) {
  const color = entry.status === 'paid' ? COLORS.SUCCESS : entry.status === 'cancelled' ? COLORS.NEUTRAL : COLORS.WARNING;
  const statusLabel = { pending: '⏳ Pending Payment', paid: '✅ Paid Out', cancelled: '🚫 Cancelled' }[entry.status];

  return new EmbedBuilder()
    .setColor(color)
    .setTitle('💵 Payout Tracker')
    .addFields(
      { name: 'Customer',      value: `<@${entry.customerId}>`, inline: true },
      { name: 'Builder',       value: `<@${entry.builderId}>`,  inline: true },
      { name: 'Status',        value: statusLabel,               inline: true },
      { name: 'Total',         value: `$${entry.amount.toLocaleString()}`,          inline: true },
      { name: `Tax (${TAX_RATE * 100}%)`, value: `$${entry.tax.toLocaleString()}`,  inline: true },
      { name: 'Builder Payout', value: `$${entry.payout.toLocaleString()}`,          inline: true },
      ...(entry.note ? [{ name: 'Note', value: entry.note }] : []),
    )
    .setFooter({ text: `Tracked by ${entry.trackedByTag} • ID: ${entry.id}` })
    .setTimestamp();
}

module.exports = {
  meta: { category: 'Staff Tools', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('ptrack')
    .setDescription('Build a payout tracker for a customer payment (10% tax withheld)')
    .addUserOption(o => o.setName('customer').setDescription('Paying customer').setRequired(true))
    .addUserOption(o => o.setName('builder').setDescription('Builder receiving payout').setRequired(true))
    .addNumberOption(o => o.setName('amount').setDescription('Total payment amount').setRequired(true).setMinValue(0.01))
    .addStringOption(o => o.setName('note').setDescription('Note (e.g. build name)')),

  async execute(interaction) {
    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const customer = interaction.options.getUser('customer');
    const builder  = interaction.options.getUser('builder');
    const amount   = interaction.options.getNumber('amount');
    const note     = interaction.options.getString('note');

    const tax    = Math.round(amount * TAX_RATE * 100) / 100;
    const payout = Math.round((amount - tax) * 100) / 100;

    const entry = await repos.ptrackStore.create({
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      messageId: null,
      customerId: customer.id,
      builderId: builder.id,
      amount, tax, payout, note: note || null,
      status: 'pending',
      trackedByTag: interaction.user.tag,
      createdAt: new Date().toISOString(),
    });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`ptrack:paid:${entry.id}`).setLabel('✅ Mark Paid').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`ptrack:cancel:${entry.id}`).setLabel('🚫 Cancel').setStyle(ButtonStyle.Danger),
    );

    const message = await interaction.reply({ embeds: [buildTrackerEmbed(entry)], components: [row], fetchReply: true });
    await repos.ptrackStore.update(entry.id, { messageId: message.id });

    const modLogChannelId = await getModLogChannel(interaction.guildId);
      if (modLogChannelId) {
        const ch = await interaction.guild.channels.fetch(modLogChannelId).catch(() => null);
      if (ch) await ch.send({ embeds: [buildTrackerEmbed({ ...entry, messageId: message.id })] });
    }
  },

  async handleButton(interaction) {
    const [, action, id] = interaction.customId.split(':');
    const entry = await repos.ptrackStore.findById(id);
    if (!entry) return interaction.reply({ content: '❌ Tracker not found.', ephemeral: true });
    if (!isBaseStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });

    if (entry.status !== 'pending') {
      return interaction.reply({ content: `ℹ️ This tracker is already **${entry.status}**.`, ephemeral: true });
    }

    if (action === 'paid') {
      await repos.ptrackStore.update(id, { status: 'paid', paidAt: new Date().toISOString(), paidByTag: interaction.user.tag });
      const updated = await repos.ptrackStore.findById(id);
      return interaction.update({ embeds: [buildTrackerEmbed(updated)], components: [] });
    }

    if (action === 'cancel') {
      await repos.ptrackStore.update(id, { status: 'cancelled', cancelledByTag: interaction.user.tag });
      const updated = await repos.ptrackStore.findById(id);
      return interaction.update({ embeds: [buildTrackerEmbed(updated)], components: [] });
    }
  },
};

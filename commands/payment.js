const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits
} = require('discord.js');
const { load, save } = require('../utils/db');

const activePolls = new Map();

function parseAmount(str) {
  if (!str) return 0;
  const s = str.toLowerCase().replace(/,/g, '').trim();
  if (s.endsWith('b')) return parseFloat(s) * 1000;
  if (s.endsWith('m')) return parseFloat(s);
  return parseFloat(s) / 1_000_000;
}

async function getPlayerBalance(ign) {
  try {
    const res = await fetch(`https://api.donutsmp.net/v1/stats/${ign}`, {
      headers: { 'Authorization': process.env.DONUT_API_KEY }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data?.result?.money;
    if (raw === undefined || raw === null) return null;
    return parseFloat(raw) / 1_000_000;
  } catch {
    return null;
  }
}

async function startPolling(buildId, client) {
  if (activePolls.has(buildId)) return;

  console.log(`[Payment] Started polling for ${buildId}`);

  const interval = setInterval(async () => {
    const payments = load('payments.json');
    const entry = payments[buildId];

    if (!entry || entry.complete) {
      clearInterval(interval);
      activePolls.delete(buildId);
      return;
    }

    const currentBalance = await getPlayerBalance(entry.receiverIgn);
    console.log(`[Payment] ${entry.receiverIgn} balance: ${currentBalance}m`);
    if (currentBalance === null) return;

    const prevBalance = entry.lastKnownBalance;
    entry.lastKnownBalance = currentBalance;
    payments[buildId] = entry;
    save('payments.json', payments);

    if (prevBalance === null || prevBalance === undefined) return;

    const diff = currentBalance - prevBalance;
    const expectedAmount = parseAmount(entry.amount);
    const tolerance = expectedAmount * 0.05;

    console.log(`[Payment] Diff: ${diff}m, expected: ${expectedAmount}m`);

    if (diff >= expectedAmount - tolerance) {
      clearInterval(interval);
      activePolls.delete(buildId);
      console.log(`[Payment] Auto-completing ${buildId}!`);
      await completePayment(buildId, client, true);
    }
  }, 15_000);

  activePolls.set(buildId, interval);
}

async function completePayment(buildId, client, auto = false) {
  const payments = load('payments.json');
  const entry = payments[buildId];
  if (!entry || entry.complete) return;

  entry.complete = true;
  entry.completedAt = new Date().toISOString();
  entry.autoDetected = auto;
  payments[buildId] = entry;
  save('payments.json', payments);

  try {
    const config = load('config.json');
    const logChannelId = config.paymentLogChannel;
    if (logChannelId && entry.messageId) {
      const ch = await client.channels.fetch(logChannelId);
      const msg = await ch.messages.fetch(entry.messageId);
      const embed = buildEmbed(entry, true, auto);
      await msg.edit({ embeds: [embed], components: [] });
    }
  } catch {}

  // Also update the original message in the channel where /payment track was run
  try {
    if (entry.trackChannelId && entry.trackMessageId) {
      const ch = await client.channels.fetch(entry.trackChannelId);
      const msg = await ch.messages.fetch(entry.trackMessageId);
      const embed = buildEmbed(entry, true, auto);
      await msg.edit({ embeds: [embed], components: [] });
    }
  } catch {}
}

module.exports = {
  meta: { category: 'Staff Tools', tier: 'staff' },

  startPolling,

  data: new SlashCommandBuilder()
    .setName('payment')
    .setDescription('Payment tracking commands')
    .addSubcommand(sub =>
      sub.setName('track')
        .setDescription('Track a new payment')
    )
    .addSubcommand(sub =>
      sub.setName('complete')
        .setDescription('Manually mark a payment as complete')
        .addStringOption(o => o.setName('build_id').setDescription('Build ID to complete').setRequired(true))
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'track') {
      const modal = new ModalBuilder()
        .setCustomId('payment_track_modal')
        .setTitle('Track New Payment');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('customer_id').setLabel('Customer Discord ID').setStyle(TextInputStyle.Short).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('receiver_ign').setLabel('Receiver IGN (DonutSMP username)').setStyle(TextInputStyle.Short).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('amount').setLabel('Amount (e.g. 125m, 5b)').setStyle(TextInputStyle.Short).setRequired(true)
        )
      );
      await interaction.showModal(modal);
    }

    if (sub === 'complete') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild))
        return interaction.reply({ content: '❌ No permission.', ephemeral: true });

      const buildId = interaction.options.getString('build_id');
      const payments = load('payments.json');
      const entry = payments[buildId];
      if (!entry) return interaction.reply({ content: `❌ Build ID \`${buildId}\` not found.`, ephemeral: true });
      if (entry.complete) return interaction.reply({ content: '⚠️ Already marked complete.', ephemeral: true });

      await completePayment(buildId, client, false);
      await interaction.reply({ content: `✅ Payment \`${buildId}\` marked complete!`, ephemeral: true });
    }
  },

  async handleInteraction(interaction, client) {
    if (interaction.isModalSubmit() && interaction.customId === 'payment_track_modal') {
      await interaction.deferReply();

      const customerId = interaction.fields.getTextInputValue('customer_id').replace(/[<@!>]/g, '');
      const receiverIgn = interaction.fields.getTextInputValue('receiver_ign').trim();
      const amount = interaction.fields.getTextInputValue('amount');

      let customerTag = customerId;
      try {
        const cm = await interaction.guild.members.fetch(customerId);
        customerTag = cm.user.tag;
      } catch {}

      const buildId = 'BLD-' + Math.random().toString(36).substring(2, 8).toUpperCase();
      const initialBalance = await getPlayerBalance(receiverIgn);
      console.log(`[Payment] Initial balance for ${receiverIgn}: ${initialBalance}m`);

      const payments = load('payments.json');
      const entry = {
        buildId,
        customerId,
        customerTag,
        receiverIgn,
        amount,
        builderId: null,
        builderTag: null,
        buildName: null,
        complete: false,
        createdAt: new Date().toISOString(),
        trackedByTag: interaction.user.tag,
        messageId: null,
        lastKnownBalance: initialBalance,
      };
      payments[buildId] = entry;
      save('payments.json', payments);

      const embed = buildEmbed(entry, false, false);
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`payment_complete_${buildId}`).setLabel('✅ Mark Complete Manually').setStyle(ButtonStyle.Success)
      );

      const config = load('config.json');
      const logChannelId = config.paymentLogChannel;
      if (logChannelId) {
        try {
          const logCh = await client.channels.fetch(logChannelId);
          const sentMsg = await logCh.send({ embeds: [embed], components: [row] });
          payments[buildId].messageId = sentMsg.id;
          save('payments.json', payments);
        } catch {}
      }

      const trackMsg = await interaction.editReply({
        content: `✅ Payment tracked! ID: \`${buildId}\`\n🔍 Watching **${receiverIgn}**'s balance on DonutSMP for **${amount}**...`,
        embeds: [embed],
        fetchReply: true
      });

      // Save the channel message ID so we can update it when complete
      payments[buildId].trackChannelId = interaction.channelId;
      payments[buildId].trackMessageId = trackMsg.id;
      save('payments.json', payments);

      startPolling(buildId, client);
    }

    if (interaction.isButton() && interaction.customId.startsWith('payment_complete_')) {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild))
        return interaction.reply({ content: '❌ No permission.', ephemeral: true });

      const buildId = interaction.customId.replace('payment_complete_', '');
      const payments = load('payments.json');
      const entry = payments[buildId];
      if (!entry) return interaction.reply({ content: '❌ Not found.', ephemeral: true });
      if (entry.complete) return interaction.reply({ content: '⚠️ Already complete.', ephemeral: true });

      await completePayment(buildId, client, false);
      const updatedPayments = load('payments.json');
      const embed = buildEmbed(updatedPayments[buildId], true, false);
      await interaction.update({ embeds: [embed], components: [] });
    }
  }
};

function buildEmbed(entry, complete, auto) {
  const color = complete ? 0x2ECC71 : 0xFEE75C;
  const statusText = complete
    ? auto ? '✅ Auto-Detected on DonutSMP' : '✅ Manually Confirmed'
    : '⏳ Watching for payment on DonutSMP...';

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(complete ? '💸 Payment Confirmed' : '⏳ Payment Pending')
    .addFields(
      { name: '👤 Customer', value: `<@${entry.customerId}>`, inline: true },
      { name: '📦 Receiver IGN', value: entry.receiverIgn || '—', inline: true },
      { name: '💰 Amount', value: `$${entry.amount}`, inline: true },
      { name: '🆔 Build ID', value: entry.buildId, inline: true },
      { name: '📊 Status', value: statusText, inline: false },
    )
    .setFooter({ text: `Tracked by ${entry.trackedByTag || 'system'} • ${new Date(entry.createdAt).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit' })}` });
}
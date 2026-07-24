const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const repos           = require('../utils/app-repositories');
const { isBaseStaff } = require('../utils/app-permissions');
const { COLORS }      = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Staff Tools', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('ptrack_cancel')
    .setDescription('Cancel a pending payout tracker')
    .addStringOption(o => o.setName('tracker_id').setDescription('Tracker ID').setRequired(true).setAutocomplete(true)),

  async execute(interaction) {
    if (interaction.isAutocomplete()) {
      const focused = interaction.options.getFocused();
      const pending = await repos.ptrackStore.findWhere(p => p.guildId === interaction.guildId && p.status === 'pending');
      const filtered = pending
        .filter(p => p.id.includes(focused))
        .slice(0, 25)
        .map(p => ({ name: `$${p.amount} — <builder:${p.builderId}> (${p.id})`.slice(0, 100), value: p.id }));
      return interaction.respond(filtered);
    }

    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    const id    = interaction.options.getString('tracker_id');
    const entry = await repos.ptrackStore.findById(id);

    if (!entry || entry.guildId !== interaction.guildId) {
      return interaction.reply({ content: '❌ Tracker not found.', ephemeral: true });
    }
    if (entry.status !== 'pending') {
      return interaction.reply({ content: `ℹ️ This tracker is already **${entry.status}**.`, ephemeral: true });
    }

    await repos.ptrackStore.update(id, { status: 'cancelled', cancelledByTag: interaction.user.tag });

    if (entry.channelId && entry.messageId) {
      try {
        const channel = await interaction.guild.channels.fetch(entry.channelId);
        const message = await channel.messages.fetch(entry.messageId);
        await message.edit({
          embeds: [new EmbedBuilder().setColor(COLORS.NEUTRAL).setTitle('💵 Payout Tracker')
            .setDescription(`🚫 Cancelled by ${interaction.user.tag}`)
            .setFooter({ text: `ID: ${entry.id}` }).setTimestamp()],
          components: [],
        });
      } catch { /* original message may be gone */ }
    }

    return interaction.reply({ content: `✅ Cancelled payout tracker \`${id}\`.`, ephemeral: true });
  },
};

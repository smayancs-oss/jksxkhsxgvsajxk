const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg          = require('../config');
const repos        = require('../utils/app-repositories');
const { isStaff }  = require('../utils/helpers');
const { COLORS }   = require('../utils/app-constants');

const VOUCH_TYPES = ['builder', 'farmer', 'trader', 'staff', 'general'];

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('vouch')
    .setDescription('Vouch for a server member')
    .addUserOption(o => o.setName('target').setDescription('Member to vouch for').setRequired(true))
    .addStringOption(o => o.setName('type').setDescription('Type of vouch').setRequired(true)
      .addChoices(...VOUCH_TYPES.map(t => ({ name: t.charAt(0).toUpperCase() + t.slice(1), value: t }))))
    .addStringOption(o => o.setName('reason').setDescription('Reason for vouch').setRequired(true)),

  async execute(interaction) {
    const target = interaction.options.getUser('target');
    const type   = interaction.options.getString('type');
    const reason = interaction.options.getString('reason');

    if (target.id === interaction.user.id) return interaction.reply({ content: '❌ You cannot vouch for yourself.', ephemeral: true });
    if (target.bot)                        return interaction.reply({ content: '❌ You cannot vouch for a bot.', ephemeral: true });

    // 7-day cooldown per (voucher, target, type)
    const recent = await repos.vouchStore.findOneWhere(v =>
      v.voucherId === interaction.user.id && v.targetId === target.id &&
      v.type === type && v.guildId === interaction.guildId &&
      Date.now() - new Date(v.createdAt).getTime() < 7 * 86_400_000,
    );
    if (recent) return interaction.reply({ content: `❌ You already vouched for **${target.username}** (${type}) within the last 7 days.`, ephemeral: true });

    await repos.createVouch({
      guildId:    interaction.guildId,
      voucherId:  interaction.user.id,
      voucherTag: interaction.user.tag,
      targetId:   target.id,
      targetTag:  target.tag,
      type,
      reason,
    });

    const embed = new EmbedBuilder()
      .setColor(COLORS.SUCCESS)
      .setTitle(`✅ Vouch — ${type.charAt(0).toUpperCase() + type.slice(1)}`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: 'Vouched For', value: `<@${target.id}> (${target.username})`, inline: true },
        { name: 'Vouched By',  value: `<@${interaction.user.id}>`,            inline: true },
        { name: 'Type',        value: type.charAt(0).toUpperCase() + type.slice(1), inline: true },
        { name: 'Reason',      value: reason },
      ).setTimestamp();

    const targetIsStaff = isStaff(interaction.member);
    const channelId     = targetIsStaff ? cfg.vouches.staffChannelId : cfg.vouches.publicChannelId;

    try {
      const ch = await interaction.guild.channels.fetch(channelId);
      await ch.send({ embeds: [embed], allowedMentions: { users: [] } }); // IMPROVED: no ping
    } catch { /* ignore */ }

    return interaction.reply({ content: `✅ Vouch recorded for **${target.username}**!`, ephemeral: true });
  },
};

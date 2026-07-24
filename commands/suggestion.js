const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');

const cfg           = require('../config');
const repos         = require('../utils/app-repositories');
const { isBaseStaff, isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');
const { buildSuggestionEmbed, STATUS_LABEL } = require('../services/suggestion.service');

async function applyStatus(interaction, status) {
  const id   = interaction.options.getString('id');
  const note = interaction.options.getString('note');

  const suggestion = await repos.getSuggestion(id);
  if (!suggestion || suggestion.guildId !== interaction.guildId) {
    return interaction.reply({ content: '❌ Suggestion not found.', ephemeral: true });
  }

  await repos.updateSuggestion(id, { status, reviewedById: interaction.user.id, reviewNote: note || null });
  const updated = await repos.getSuggestion(id);
  const votes = await repos.getSuggestionVoteCounts(id);

  if (suggestion.messageId) {
    try {
      const channel = await interaction.guild.channels.fetch(cfg.suggestions.channelId);
      const message = await channel.messages.fetch(suggestion.messageId);
      await message.edit({ embeds: [buildSuggestionEmbed(updated, votes)] });
    } catch { /* original message may be gone */ }
  }

  try {
    const user = await interaction.client.users.fetch(suggestion.userId);
    await user.send(`Your suggestion was marked **${STATUS_LABEL[status]}**${note ? `\n**Note:** ${note}` : ''}\n> ${suggestion.content.slice(0, 200)}`);
  } catch { /* DMs closed */ }

  return interaction.reply({ content: `✅ Suggestion marked **${status}**.`, ephemeral: true });
}

module.exports = {
  meta: { category: 'Moderation', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('suggestion')
    .setDescription('Suggestion management')

    .addSubcommand(s => s.setName('accept').setDescription('Accept a suggestion')
      .addStringOption(o => o.setName('id').setDescription('Suggestion ID').setRequired(true))
      .addStringOption(o => o.setName('note').setDescription('Note to the submitter')))
    .addSubcommand(s => s.setName('deny').setDescription('Deny a suggestion')
      .addStringOption(o => o.setName('id').setDescription('Suggestion ID').setRequired(true))
      .addStringOption(o => o.setName('note').setDescription('Note to the submitter')))
    .addSubcommand(s => s.setName('implement').setDescription('Mark a suggestion as implemented')
      .addStringOption(o => o.setName('id').setDescription('Suggestion ID').setRequired(true))
      .addStringOption(o => o.setName('note').setDescription('Note to the submitter')))
    .addSubcommand(s => s.setName('consider').setDescription('Mark a suggestion as under consideration')
      .addStringOption(o => o.setName('id').setDescription('Suggestion ID').setRequired(true))
      .addStringOption(o => o.setName('note').setDescription('Note to the submitter')))
    .addSubcommand(s => s.setName('delete').setDescription('Delete a suggestion (Admin/Manager)')
      .addStringOption(o => o.setName('id').setDescription('Suggestion ID').setRequired(true)))
    .addSubcommand(s => s.setName('setup').setDescription('Configure the suggestions channel (Admin/Manager)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel for suggestions').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('stats').setDescription('View suggestion statistics')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (!(await isModuleEnabled(interaction.guildId, 'suggestions')) && sub !== 'setup') {
      return interaction.reply({ content: '❌ The suggestions module is currently disabled.', ephemeral: true });
    }

    if (!isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    }

    if (sub === 'accept')     return applyStatus(interaction, 'accepted');
    if (sub === 'deny')       return applyStatus(interaction, 'denied');
    if (sub === 'implement')  return applyStatus(interaction, 'implemented');
    if (sub === 'consider')   return applyStatus(interaction, 'considering');

    if (sub === 'delete') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const id = interaction.options.getString('id');
      const suggestion = await repos.getSuggestion(id);
      if (!suggestion || suggestion.guildId !== interaction.guildId) return interaction.reply({ content: '❌ Suggestion not found.', ephemeral: true });

      if (suggestion.messageId) {
        try {
          const channel = await interaction.guild.channels.fetch(cfg.suggestions.channelId);
          const message = await channel.messages.fetch(suggestion.messageId);
          await message.delete();
        } catch { /* already gone */ }
      }
      await repos.suggestionStore.delete(id);
      return interaction.reply({ content: '🗑️ Suggestion deleted.', ephemeral: true });
    }

    if (sub === 'setup') {
      if (!isManager(interaction.member)) return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
      const channel = interaction.options.getChannel('channel');
      cfg.suggestions.channelId = channel.id;
      cfg.suggestions.enabled = true;
      return interaction.reply({ content: `✅ Suggestions will now be posted in ${channel}.`, ephemeral: true });
    }

    if (sub === 'stats') {
      const stats = await repos.getSuggestionStats(interaction.guildId);
      const lines = Object.entries(stats.byStatus).map(([status, count]) => `${STATUS_LABEL[status] || status}: **${count}**`);
      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('💡 Suggestion Statistics')
          .addFields({ name: 'Total', value: `${stats.total}`, inline: true }, { name: 'Breakdown', value: lines.join('\n') || '_No data_' })],
        ephemeral: true,
      });
    }
  },

  async handleButton(interaction) {
    const [, , suggestionId, direction] = interaction.customId.split(':');
    const suggestion = await repos.getSuggestion(suggestionId);
    if (!suggestion) return interaction.reply({ content: '❌ This suggestion no longer exists.', ephemeral: true });

    const result = await repos.castSuggestionVote(suggestionId, interaction.user.id, direction);
    const votes  = await repos.getSuggestionVoteCounts(suggestionId);

    try {
      await interaction.message.edit({ embeds: [buildSuggestionEmbed(suggestion, votes)] });
    } catch { /* ignore */ }

    const verb = result === 'removed' ? 'removed your' : result === 'changed' ? 'changed your' : 'cast your';
    return interaction.reply({ content: `✅ ${verb.charAt(0).toUpperCase() + verb.slice(1)} vote.`, ephemeral: true });
  },
};

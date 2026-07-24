const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder,
} = require('discord.js');

const { getMemberTier, meetsTier } = require('../utils/app-permissions');
const { COLORS }                   = require('../utils/app-constants');
const { encodePayload, decodePayload } = require('../utils/helpers');

const TIER_LABEL = { member: 'Member', staff: 'Staff', highstaff: 'High Staff', admin: 'Admin / Manager' };

/**
 * Builds an ordered { categoryName -> command[] } map of every command the
 * given member is allowed to see, based on each command's `meta.tier`.
 * Commands without `meta` default to tier: 'member', category: 'General'.
 */
function getVisibleCommandsByCategory(client, member) {
  const grouped = new Map();

  for (const command of client.commands.values()) {
    const meta     = command.meta || { tier: 'member', category: 'General' };
    const tier     = meta.tier || 'member';
    const category = meta.category || 'General';

    if (!meetsTier(member, tier)) continue;
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category).push({
      name: command.data.name,
      description: command.data.description || 'No description provided.',
      tier,
    });
  }

  for (const list of grouped.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  return grouped;
}

function buildCategoryEmbed(categoryName, commands, member) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`📖 Help — ${categoryName}`)
    .setDescription(
      commands.map(c => `**/${c.name}** — ${c.description}`).join('\n') || '_No commands available in this category._',
    )
    .setFooter({ text: `Your permission tier: ${TIER_LABEL[getMemberTier(member)]} • Select a category below` })
    .setTimestamp();
  return embed;
}

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('View available commands for your permission level')
    .addStringOption(o => o.setName('category').setDescription('Jump straight to a category')),

  async execute(interaction, client) {
    const grouped = getVisibleCommandsByCategory(client, interaction.member);
    const categories = [...grouped.keys()].sort();

    if (categories.length === 0) {
      return interaction.reply({ content: '❌ No commands available.', ephemeral: true });
    }

    const requested = interaction.options.getString('category');
    const startCategory = (requested && categories.find(c => c.toLowerCase() === requested.toLowerCase())) || categories[0];

    const embed = buildCategoryEmbed(startCategory, grouped.get(startCategory), interaction.member);

    const selectPayload = encodePayload({ u: interaction.user.id });
    const row = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`help:cat:${selectPayload}`)
        .setPlaceholder('📂 Choose a category…')
        .addOptions(categories.slice(0, 25).map(c => ({
          label: c,
          value: c,
          default: c === startCategory,
        }))),
    );

    return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
  },

  async handleSelect(interaction, client) {
    const payload = decodePayload(interaction.customId.replace('help:cat:', ''));
    if (payload.u !== interaction.user.id) {
      return interaction.reply({ content: '❌ This menu isn\'t for you — run `/help` yourself.', ephemeral: true });
    }

    const grouped  = getVisibleCommandsByCategory(client, interaction.member);
    const category = interaction.values[0];
    if (!grouped.has(category)) {
      return interaction.update({ content: '❌ That category is no longer available to you.', embeds: [], components: [] });
    }

    const embed = buildCategoryEmbed(category, grouped.get(category), interaction.member);
    const categories = [...grouped.keys()].sort();

    const row = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(interaction.customId)
        .setPlaceholder('📂 Choose a category…')
        .addOptions(categories.slice(0, 25).map(c => ({
          label: c,
          value: c,
          default: c === category,
        }))),
    );

    return interaction.update({ embeds: [embed], components: [row] });
  },
};

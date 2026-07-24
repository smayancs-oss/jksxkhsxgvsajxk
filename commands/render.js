const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg              = require('../config');
const { schematicStore } = require('../utils/app-repositories');
const { isStaff }      = require('../utils/helpers');
const { COLORS }       = require('../utils/app-constants');

/** Parses "item:qty, item:qty" into a normalized [{ item, qty }] list. */
function parseMaterials(raw) {
  return raw.split(',').map(part => part.trim()).filter(Boolean).map(part => {
    const [itemRaw, qtyRaw] = part.split(':').map(s => s.trim());
    const item = itemRaw?.toLowerCase().replace(/\s+/g, '_');
    const qty  = parseInt(qtyRaw, 10);
    return { item, qty: Number.isFinite(qty) && qty > 0 ? qty : 1 };
  }).filter(m => m.item);
}

function buildMaterialsFields(materials) {
  const prices = cfg.auctionHouse.prices;
  let total = 0;
  let unpriced = 0;

  const lines = materials.map(({ item, qty }) => {
    const unitPrice = prices[item];
    if (unitPrice === undefined) {
      unpriced++;
      return `**${item}** ×${qty} — _no price data_`;
    }
    const cost = unitPrice * qty;
    total += cost;
    return `**${item}** ×${qty} — $${cost.toLocaleString()}`;
  });

  return { lines, total, unpriced };
}

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('render')
    .setDescription('Preview an approved schematic with materials and an AH cost estimate')
    .addStringOption(o => o.setName('schematic_id').setDescription('Schematic ID (from /schematic submit)').setRequired(true))
    .addStringOption(o => o.setName('materials').setDescription('Staff only: set/update the materials list, e.g. "diamond_block:64, quartz_block:200"')),

  async execute(interaction) {
    const id            = interaction.options.getString('schematic_id');
    const materialsInput = interaction.options.getString('materials');

    const schematic = await schematicStore.findById(id);
    if (!schematic) return interaction.reply({ content: '❌ No schematic found with that ID.', ephemeral: true });

    if (materialsInput) {
      if (!isStaff(interaction.member)) {
        return interaction.reply({ content: '❌ Only staff can set the materials list.', ephemeral: true });
      }
      const parsed = parseMaterials(materialsInput);
      if (!parsed.length) return interaction.reply({ content: '❌ Couldn\'t parse that materials list. Use `item:qty, item:qty`.', ephemeral: true });
      await schematicStore.update(id, { materials: parsed });
      schematic.materials = parsed;
    }

    await interaction.deferReply();

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`📐 ${schematic.name}`)
      .setDescription(schematic.description || '_No description provided._')
      .addFields(
        { name: 'Category', value: schematic.category || 'Uncategorized', inline: true },
        { name: 'Submitted By', value: `<@${schematic.userId}>`, inline: true },
        { name: 'Status', value: schematic.status, inline: true },
      )
      .setFooter({ text: `ID: ${schematic.id}` })
      .setTimestamp();

    if (schematic.images?.length) embed.setImage(schematic.images[0]);

    if (schematic.materials?.length) {
      const { lines, total, unpriced } = buildMaterialsFields(schematic.materials);
      embed.addFields({ name: '🧱 Materials', value: lines.join('\n').slice(0, 1024) });
      embed.addFields({
        name: '💰 Estimated AH Cost',
        value: `$${total.toLocaleString()}${unpriced ? ` _(${unpriced} item(s) unpriced — actual cost may be higher)_` : ''}`,
      });
    } else {
      embed.addFields({ name: '🧱 Materials', value: '_No materials list set yet. Staff can add one with the `materials` option._' });
    }

    return interaction.editReply({ embeds: [embed] });
  },
};

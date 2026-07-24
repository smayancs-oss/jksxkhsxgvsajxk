const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const cfg        = require('../config');
const { COLORS } = require('../utils/app-constants');

function fuzzyFind(map, query) {
  const q = query.toLowerCase();
  const exact = Object.entries(map).find(([k]) => k.toLowerCase() === q);
  if (exact) return [exact];
  return Object.entries(map).filter(([k]) => k.toLowerCase().includes(q));
}

module.exports = {
  meta: { category: 'General', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('entitylimit')
    .setDescription('View entity and redstone component limits per chunk')
    .addStringOption(o => o.setName('search').setDescription('Look up a specific entity/component (e.g. "hopper")')),

  async execute(interaction) {
    const search = interaction.options.getString('search');
    const { perChunk, redstonePerChunk } = cfg.entityLimits;

    if (search) {
      const entityMatches   = fuzzyFind(perChunk, search);
      const redstoneMatches = fuzzyFind(redstonePerChunk, search);
      const all = [...entityMatches, ...redstoneMatches];

      if (!all.length) {
        return interaction.reply({ content: `❌ No limit found matching \`${search}\`. Try \`/entitylimit\` with no options to see the full list.`, ephemeral: true });
      }

      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY)
          .setTitle(`🔍 Limit Search — "${search}"`)
          .setDescription(all.map(([name, limit]) => `**${name}:** ${limit} per chunk`).join('\n'))],
      });
    }

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle('📏 Entity & Redstone Limits (per chunk)')
      .addFields(
        { name: '🐾 Entities', value: Object.entries(perChunk).map(([k, v]) => `**${k}:** ${v}`).join('\n') },
        { name: '🔴 Redstone', value: Object.entries(redstonePerChunk).map(([k, v]) => `**${k}:** ${v}`).join('\n') },
      )
      .setFooter({ text: 'Exceeding these limits may cause lag or be automatically removed.' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};

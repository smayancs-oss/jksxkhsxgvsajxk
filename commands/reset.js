const {
  SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const repos          = require('../utils/app-repositories');
const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');
const { encodePayload, decodePayload } = require('../utils/helpers');

const SYSTEMS = {
  leveling: { label: 'Leveling (all XP/levels)', run: async guildId => `Reset ${await repos.resetAllLevels(guildId)} member(s).` },
  invites: { label: 'Invite counts', run: async guildId => `Reset ${await repos.resetAllInviteCounts(guildId)} tracked inviter(s).` },
  suggestions: {
    label: 'Suggestions (deletes all records)',
    run: async guildId => {
      const all = await repos.suggestionStore.findWhere(s => s.guildId === guildId);
      for (const s of all) await repos.suggestionStore.delete(s.id);
      return `Deleted ${all.length} suggestion record(s).`;
    },
  },
  giveaways: {
    label: 'Giveaways (deletes all records, does not delete Discord messages)',
    run: async guildId => {
      const all = await repos.giveawayStore.findWhere(g => g.guildId === guildId);
      for (const g of all) await repos.giveawayStore.delete(g.id);
      return `Deleted ${all.length} giveaway record(s).`;
    },
  },
};

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('reset')
    .setDescription('Reset stored data for a specific system (destructive, requires confirmation)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('system').setDescription('What to reset').setRequired(true)
      .addChoices(...Object.entries(SYSTEMS).map(([value, def]) => ({ name: def.label, value })))),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const system = interaction.options.getString('system');
    const payload = encodePayload({ system });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`reset:confirm:${payload}`).setLabel('⚠️ Confirm Reset').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('reset:cancel').setLabel('✖ Cancel').setStyle(ButtonStyle.Secondary),
    );

    return interaction.reply({
      ephemeral: true,
      embeds: [new EmbedBuilder().setColor(COLORS.WARNING).setTitle('⚠️ Confirm Data Reset')
        .setDescription(`This will reset: **${SYSTEMS[system].label}**\n\nThis cannot be undone. Continue?`)
        .setFooter({ text: 'Expires in 30 seconds.' })],
      components: [row],
    });
  },

  async handleButton(interaction) {
    const id = interaction.customId;
    if (id === 'reset:cancel') return interaction.update({ content: '✖ Cancelled.', embeds: [], components: [] });

    if (id.startsWith('reset:confirm:')) {
      if (!isManager(interaction.member)) return interaction.update({ content: '❌ Admin/Manager permission required.', components: [] });

      const { system } = decodePayload(id.replace('reset:confirm:', ''));
      const def = SYSTEMS[system];
      if (!def) return interaction.update({ content: '❌ Unknown system.', embeds: [], components: [] });

      await interaction.update({ content: '⏳ Resetting…', embeds: [], components: [] });
      const resultMsg = await def.run(interaction.guildId);

      return interaction.editReply({ content: `✅ **${def.label}** reset.\n${resultMsg}` });
    }
  },
};

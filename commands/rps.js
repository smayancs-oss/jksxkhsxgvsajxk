const { SlashCommandBuilder } = require('discord.js');

const duelSvc = require('../services/duel.service');

module.exports = {
  meta: { category: 'Games', tier: 'member' },

  data: new SlashCommandBuilder()
    .setName('rps')
    .setDescription('Challenge someone to Rock Paper Scissors')
    .addUserOption(o => o.setName('opponent').setDescription('Who do you challenge?').setRequired(true))
    .addStringOption(o => o.setName('stake').setDescription('Optional stake/wager to display (not enforced by the bot)').setMaxLength(100)),

  async execute(interaction) {
    const opponent = interaction.options.getUser('opponent');
    const stake    = interaction.options.getString('stake');

    if (opponent.id === interaction.user.id) return interaction.reply({ content: '❌ You can\'t challenge yourself.', ephemeral: true });
    if (opponent.bot) return interaction.reply({ content: '❌ You can\'t challenge a bot.', ephemeral: true });

    await duelSvc.createChallenge(interaction, 'rps', opponent, stake);
  },

  async handleButton(interaction) {
    return duelSvc.handleButton(interaction);
  },
};

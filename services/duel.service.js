const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const repos      = require('../utils/app-repositories');
const { COLORS } = require('../utils/app-constants');

const GAMES = {
  rps: {
    label: 'Rock Paper Scissors',
    prompt: 'Pick your move — both players choose in secret.',
    choices: [
      { id: 'rock', label: 'Rock', emoji: '🪨' },
      { id: 'paper', label: 'Paper', emoji: '📄' },
      { id: 'scissors', label: 'Scissors', emoji: '✂️' },
    ],
    // Returns 'p1' | 'p2' | 'tie'
    resolve(c1, c2) {
      if (c1 === c2) return 'tie';
      const beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
      return beats[c1] === c2 ? 'p1' : 'p2';
    },
    resultText(c1, c2, outcome, p1, p2) {
      const line = `${labelFor('rps', c1)} vs ${labelFor('rps', c2)}`;
      if (outcome === 'tie') return `${line}\n\n🤝 It's a tie!`;
      const winner = outcome === 'p1' ? p1 : p2;
      return `${line}\n\n🏆 <@${winner}> wins!`;
    },
  },

  sos: {
    label: 'Split or Steal',
    prompt: 'Split or Steal? Both split → share the pot. One steals → they take it all. Both steal → nobody gets anything.',
    choices: [
      { id: 'split', label: 'Split', emoji: '🤝' },
      { id: 'steal', label: 'Steal', emoji: '🔪' },
    ],
    resolve(c1, c2) {
      if (c1 === 'split' && c2 === 'split') return 'split';
      if (c1 === 'steal' && c2 === 'steal') return 'burn';
      return c1 === 'steal' ? 'p1' : 'p2';
    },
    resultText(c1, c2, outcome, p1, p2, wager) {
      const line = `${labelFor('sos', c1)} vs ${labelFor('sos', c2)}`;
      if (outcome === 'split') return `${line}\n\n🤝 Both split — the pot is shared${wager ? ` (${wager}, split evenly)` : ''}!`;
      if (outcome === 'burn')  return `${line}\n\n💥 Both stole — the pot is gone. Nobody wins.`;
      const winner = outcome === 'p1' ? p1 : p2;
      return `${line}\n\n😈 <@${winner}> stole the entire pot${wager ? ` (${wager})` : ''}!`;
    },
  },

  dork: {
    label: 'Double or Keep',
    prompt: 'Double or Keep? Both keep → split evenly. One doubles, one keeps → the doubler takes it all. Both double → the pot is lost.',
    choices: [
      { id: 'double', label: 'Double', emoji: '🎲' },
      { id: 'keep', label: 'Keep', emoji: '🛡️' },
    ],
    resolve(c1, c2) {
      if (c1 === 'keep' && c2 === 'keep') return 'split';
      if (c1 === 'double' && c2 === 'double') return 'burn';
      return c1 === 'double' ? 'p1' : 'p2';
    },
    resultText(c1, c2, outcome, p1, p2, wager) {
      const line = `${labelFor('dork', c1)} vs ${labelFor('dork', c2)}`;
      if (outcome === 'split') return `${line}\n\n🤝 Both kept it safe — the pot is shared${wager ? ` (${wager}, split evenly)` : ''}!`;
      if (outcome === 'burn')  return `${line}\n\n💥 Both went for double — greed burned the pot. Nobody wins.`;
      const winner = outcome === 'p1' ? p1 : p2;
      return `${line}\n\n🎲 <@${winner}> doubled while the other kept — the doubler takes it all${wager ? ` (${wager})` : ''}!`;
    },
  },
};

function labelFor(game, choiceId) {
  const c = GAMES[game].choices.find(c => c.id === choiceId);
  return c ? `${c.emoji} ${c.label}` : choiceId;
}

function buildChallengeEmbed(duel) {
  const cfg = GAMES[duel.game];
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`🎮 ${cfg.label} Challenge`)
    .setDescription(
      `<@${duel.player1Id}> has challenged <@${duel.player2Id}>!${duel.wager ? `\n\n**Stake:** ${duel.wager}` : ''}\n\n` +
      `${cfg.prompt}`,
    )
    .setFooter({ text: `Only <@${duel.player2Id}> can accept or decline. ID: ${duel.id}` })
    .setTimestamp();
}

function buildChoiceEmbed(duel) {
  const cfg = GAMES[duel.game];
  const p1Chose = !!duel.choices[duel.player1Id];
  const p2Chose = !!duel.choices[duel.player2Id];
  return new EmbedBuilder()
    .setColor(COLORS.WARNING)
    .setTitle(`🎮 ${cfg.label}`)
    .setDescription(
      `<@${duel.player1Id}> vs <@${duel.player2Id}>${duel.wager ? ` — stake: **${duel.wager}**` : ''}\n\n` +
      `${cfg.prompt}\n\n` +
      `${p1Chose ? '✅' : '⏳'} <@${duel.player1Id}> has ${p1Chose ? '' : 'not '}chosen\n` +
      `${p2Chose ? '✅' : '⏳'} <@${duel.player2Id}> has ${p2Chose ? '' : 'not '}chosen`,
    )
    .setFooter({ text: `Choices are secret until both players pick. ID: ${duel.id}` })
    .setTimestamp();
}

function buildChoiceButtons(duel) {
  const cfg = GAMES[duel.game];
  return new ActionRowBuilder().addComponents(
    cfg.choices.map(c => new ButtonBuilder()
      .setCustomId(`duel:pick:${duel.id}:${c.id}`)
      .setLabel(c.label)
      .setEmoji(c.emoji)
      .setStyle(ButtonStyle.Primary)),
  );
}

function buildResultEmbed(duel, outcome) {
  const cfg = GAMES[duel.game];
  const c1 = duel.choices[duel.player1Id];
  const c2 = duel.choices[duel.player2Id];
  return new EmbedBuilder()
    .setColor(outcome === 'tie' || outcome === 'split' ? COLORS.NEUTRAL : outcome === 'burn' ? COLORS.DANGER : COLORS.SUCCESS)
    .setTitle(`🎮 ${cfg.label} — Result`)
    .setDescription(
      `<@${duel.player1Id}> vs <@${duel.player2Id}>\n\n` +
      cfg.resultText(c1, c2, outcome, duel.player1Id, duel.player2Id, duel.wager),
    )
    .setFooter({ text: `ID: ${duel.id}` })
    .setTimestamp();
}

async function createChallenge(interaction, game, opponent, wager) {
  const duel = await repos.duelStore.create({
    guildId: interaction.guildId,
    channelId: interaction.channelId,
    messageId: null,
    game,
    player1Id: interaction.user.id,
    player2Id: opponent.id,
    wager: wager || null,
    status: 'pending', // pending -> active -> complete | declined | expired
    choices: {},
    createdAt: new Date().toISOString(),
  });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`duel:accept:${duel.id}`).setLabel('✅ Accept').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`duel:decline:${duel.id}`).setLabel('❌ Decline').setStyle(ButtonStyle.Danger),
  );

  const message = await interaction.reply({
    embeds: [buildChallengeEmbed(duel)],
    components: [row],
    fetchReply: true,
  });
  await repos.duelStore.update(duel.id, { messageId: message.id });

  return duel;
}

async function handleButton(interaction) {
  const [, action, duelId, choiceId] = interaction.customId.split(':');
  const duel = await repos.duelStore.findById(duelId);
  if (!duel) return interaction.reply({ content: '❌ This game no longer exists.', ephemeral: true });

  if (action === 'decline') {
    if (interaction.user.id !== duel.player2Id) return interaction.reply({ content: '❌ Only the challenged player can decline.', ephemeral: true });
    await repos.duelStore.update(duelId, { status: 'declined' });
    return interaction.update({ content: `❌ <@${duel.player2Id}> declined the challenge.`, embeds: [], components: [] });
  }

  if (action === 'accept') {
    if (interaction.user.id !== duel.player2Id) return interaction.reply({ content: '❌ Only the challenged player can accept.', ephemeral: true });
    if (duel.status !== 'pending') return interaction.reply({ content: '❌ This challenge is no longer pending.', ephemeral: true });

    await repos.duelStore.update(duelId, { status: 'active' });
    const updated = { ...duel, status: 'active' };
    return interaction.update({ embeds: [buildChoiceEmbed(updated)], components: [buildChoiceButtons(updated)] });
  }

  if (action === 'pick') {
    if (![duel.player1Id, duel.player2Id].includes(interaction.user.id)) {
      return interaction.reply({ content: '❌ This isn\'t your game.', ephemeral: true });
    }
    if (duel.status !== 'active') return interaction.reply({ content: '❌ This game has already ended.', ephemeral: true });
    if (duel.choices[interaction.user.id]) {
      return interaction.reply({ content: 'ℹ️ You already locked in your choice.', ephemeral: true });
    }

    const nextChoices = { ...duel.choices, [interaction.user.id]: choiceId };
    await repos.duelStore.update(duelId, { choices: nextChoices });
    await interaction.reply({ content: `🔒 Locked in **${labelFor(duel.game, choiceId)}**.`, ephemeral: true });

    const updated = { ...duel, choices: nextChoices };

    if (nextChoices[duel.player1Id] && nextChoices[duel.player2Id]) {
      const cfg = GAMES[duel.game];
      const outcome = cfg.resolve(nextChoices[duel.player1Id], nextChoices[duel.player2Id]);
      await repos.duelStore.update(duelId, { status: 'complete', outcome });
      await interaction.message.edit({ embeds: [buildResultEmbed(updated, outcome)], components: [] });
    } else {
      await interaction.message.edit({ embeds: [buildChoiceEmbed(updated)] });
    }
  }
}

module.exports = { GAMES, createChallenge, handleButton };

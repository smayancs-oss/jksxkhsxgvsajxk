const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isManager }       = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');

async function applyNickname(interaction, target, nickname) {
  const member = await interaction.guild.members.fetch(target.id).catch(() => null);
  if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });
  if (!member.manageable) return interaction.reply({ content: '❌ I cannot manage this member — check role hierarchy.', ephemeral: true });

  await interaction.deferReply({ ephemeral: true });

  try {
    await member.setNickname(nickname, `Set by ${interaction.user.tag}`);
  } catch (err) {
    return interaction.editReply(`❌ Failed to update nickname: ${err.message}`);
  }

  await recordModAction(interaction, { action: 'Nickname Changed', target, reason: nickname || '(reset to default)' });

  return interaction.editReply(nickname
    ? `✅ Set ${target}'s nickname to **${nickname}**.`
    : `✅ Reset ${target}'s nickname.`);
}

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },
  applyNickname,

  data: new SlashCommandBuilder()
    .setName('nickname')
    .setDescription('Change a member\'s nickname')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
    .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
    .addStringOption(o => o.setName('nickname').setDescription('New nickname (omit to reset)').setMaxLength(32)),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const target   = interaction.options.getUser('target');
    const nickname = interaction.options.getString('nickname') || null;
    return applyNickname(interaction, target, nickname);
  },
};

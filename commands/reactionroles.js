const {
  SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits,
} = require('discord.js');
const repos     = require('../utils/app-repositories');
const { COLORS } = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('reactionroles').setDescription('Manage reaction roles')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(s => s.setName('add').setDescription('Add a reaction role')
      .addStringOption(o => o.setName('message_id').setDescription('Message ID').setRequired(true))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role to assign').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a reaction role')
      .addStringOption(o => o.setName('message_id').setDescription('Message ID').setRequired(true))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List all reaction roles')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'add') {
      const messageId = interaction.options.getString('message_id');
      const emoji     = interaction.options.getString('emoji');
      const role      = interaction.options.getRole('role');
      const emojiKey  = emoji.match(/<a?:\w+:(\d+)>/) ? emoji.match(/<a?:\w+:(\d+)>/)[1] : emoji;

      await repos.reactionRolesStore.upsertWhere(
        r => r.messageId === messageId && r.emojiKey === emojiKey && r.guildId === interaction.guildId,
        { guildId: interaction.guildId, messageId, emojiKey, emoji, roleId: role.id },
      );

      try { const msg = await interaction.channel.messages.fetch(messageId); await msg.react(emoji); } catch { /* ignore */ }
      return interaction.reply({ content: `✅ Reaction role added: ${emoji} → ${role}`, ephemeral: true });
    }

    if (sub === 'remove') {
      const messageId = interaction.options.getString('message_id');
      const emoji     = interaction.options.getString('emoji');
      const emojiKey  = emoji.match(/<a?:\w+:(\d+)>/) ? emoji.match(/<a?:\w+:(\d+)>/)[1] : emoji;
      await repos.reactionRolesStore.deleteWhere(r => r.messageId === messageId && r.emojiKey === emojiKey && r.guildId === interaction.guildId);
      return interaction.reply({ content: '✅ Reaction role removed.', ephemeral: true });
    }

    if (sub === 'list') {
      const all = await repos.reactionRolesStore.findWhere(r => r.guildId === interaction.guildId);
      if (!all.length) return interaction.reply({ content: '📭 No reaction roles.', ephemeral: true });
      const fields = all.slice(0, 25).map(r => ({ name: `Message: \`${r.messageId}\``, value: `${r.emoji} → <@&${r.roleId}>` }));
      return interaction.reply({ ephemeral: true, embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('🎭 Reaction Roles').addFields(fields)] });
    }
  },
};

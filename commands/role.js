const {
  SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const { isManager }       = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');
const { COLORS }          = require('../utils/app-constants');

const PAGE_SIZE = 15;

function buildListEmbed(role, members, page, totalPages) {
  const slice = members.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`👥 Members with ${role.name}`)
    .setDescription(slice.length ? slice.map(m => `<@${m.id}>`).join('\n') : '_No members._')
    .setFooter({ text: `Page ${page + 1}/${totalPages} • ${members.length} total` });
}

function buildListRow(roleId, page, totalPages) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`role:list:${roleId}:${page - 1}`).setLabel('◀').setStyle(ButtonStyle.Secondary).setDisabled(page <= 0),
    new ButtonBuilder().setCustomId(`role:list:${roleId}:${page + 1}`).setLabel('▶').setStyle(ButtonStyle.Secondary).setDisabled(page >= totalPages - 1),
  );
}

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('role')
    .setDescription('Manage member roles')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)

    .addSubcommand(s => s.setName('add').setDescription('Add a role to a member')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role to add').setRequired(true)))

    .addSubcommand(s => s.setName('remove').setDescription('Remove a role from a member')
      .addUserOption(o => o.setName('target').setDescription('Member').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role to remove').setRequired(true)))

    .addSubcommand(s => s.setName('list').setDescription('List members with a role')
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const sub  = interaction.options.getSubcommand();
    const role = interaction.options.getRole('role');

    if (role.managed) return interaction.reply({ content: '❌ That role is managed by an integration and cannot be assigned manually.', ephemeral: true });
    if (role.position >= interaction.guild.members.me.roles.highest.position) {
      return interaction.reply({ content: '❌ That role is higher than or equal to my highest role — I cannot manage it.', ephemeral: true });
    }

    if (sub === 'list') {
      await interaction.deferReply({ ephemeral: true });
      const members = [...role.members.values()];
      const totalPages = Math.max(1, Math.ceil(members.length / PAGE_SIZE));
      return interaction.editReply({
        embeds: [buildListEmbed(role, members, 0, totalPages)],
        components: totalPages > 1 ? [buildListRow(role.id, 0, totalPages)] : [],
      });
    }

    const target = interaction.options.getUser('target');
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!member) return interaction.reply({ content: '❌ Member not found in this server.', ephemeral: true });

    await interaction.deferReply({ ephemeral: true });

    try {
      if (sub === 'add') {
        if (member.roles.cache.has(role.id)) return interaction.editReply(`ℹ️ ${target} already has ${role}.`);
        await member.roles.add(role, `Added by ${interaction.user.tag}`);
      } else {
        if (!member.roles.cache.has(role.id)) return interaction.editReply(`ℹ️ ${target} doesn't have ${role}.`);
        await member.roles.remove(role, `Removed by ${interaction.user.tag}`);
      }
    } catch (err) {
      return interaction.editReply(`❌ Failed: ${err.message}`);
    }

    await recordModAction(interaction, { action: sub === 'add' ? 'Role Added' : 'Role Removed', target, extra: { Role: role.name } });

    return interaction.editReply(`✅ ${sub === 'add' ? 'Added' : 'Removed'} ${role} ${sub === 'add' ? 'to' : 'from'} ${target}.`);
  },

  async handleButton(interaction) {
    const [, , roleId, pageStr] = interaction.customId.split(':');
    const page = parseInt(pageStr, 10) || 0;
    const role = interaction.guild.roles.cache.get(roleId);
    if (!role) return interaction.update({ content: '❌ Role no longer exists.', embeds: [], components: [] });

    const members = [...role.members.values()];
    const totalPages = Math.max(1, Math.ceil(members.length / PAGE_SIZE));
    const clamped = Math.min(Math.max(page, 0), totalPages - 1);

    return interaction.update({
      embeds: [buildListEmbed(role, members, clamped, totalPages)],
      components: totalPages > 1 ? [buildListRow(role.id, clamped, totalPages)] : [],
    });
  },
};

const {
  SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');

const { isManager }       = require('../utils/app-permissions');
const { recordModAction } = require('../utils/mod-log');
const { COLORS }          = require('../utils/app-constants');
const { encodePayload, decodePayload } = require('../utils/helpers');
const { logger }          = require('../utils/logger');

const BATCH_SIZE  = 25;
const BATCH_DELAY = 1200; // ms between batches — keeps us well under Discord's role-edit rate limits

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('roleall')
    .setDescription('Give (or remove) a role to every member in the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addRoleOption(o => o.setName('role').setDescription('Role to apply').setRequired(true))
    .addStringOption(o => o.setName('mode').setDescription('Add or remove the role').setRequired(true)
      .addChoices({ name: 'Add to everyone', value: 'add' }, { name: 'Remove from everyone', value: 'remove' }))
    .addBooleanOption(o => o.setName('humans_only').setDescription('Skip bot accounts (default: true)')),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const role       = interaction.options.getRole('role');
    const mode       = interaction.options.getString('mode');
    const humansOnly = interaction.options.getBoolean('humans_only') ?? true;

    if (role.managed) return interaction.reply({ content: '❌ That role is managed by an integration.', ephemeral: true });
    if (role.position >= interaction.guild.members.me.roles.highest.position) {
      return interaction.reply({ content: '❌ That role is higher than or equal to my highest role.', ephemeral: true });
    }

    const payload = encodePayload({ roleId: role.id, mode, humansOnly });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`roleall:confirm:${payload}`).setLabel(`⚠️ Confirm ${mode === 'add' ? 'Add' : 'Remove'}`).setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('roleall:cancel').setLabel('✖ Cancel').setStyle(ButtonStyle.Secondary),
    );

    return interaction.reply({
      ephemeral: true,
      embeds: [new EmbedBuilder().setColor(COLORS.WARNING)
        .setTitle('⚠️ Confirm Mass Role Change')
        .setDescription(
          `This will **${mode}** ${role} ${mode === 'add' ? 'to' : 'from'} **every ${humansOnly ? 'human ' : ''}member** in the server.\n\n` +
          `This can take a while on large servers and cannot be easily undone in bulk. Continue?`,
        )
        .setFooter({ text: 'Expires in 30 seconds.' })],
      components: [row],
    });
  },

  async handleButton(interaction) {
    const id = interaction.customId;
    if (id === 'roleall:cancel') return interaction.update({ content: '✖ Cancelled.', embeds: [], components: [] });

    if (id.startsWith('roleall:confirm:')) {
      if (!isManager(interaction.member)) return interaction.update({ content: '❌ Admin/Manager permission required.', components: [] });

      const { roleId, mode, humansOnly } = decodePayload(id.replace('roleall:confirm:', ''));
      const role = interaction.guild.roles.cache.get(roleId);
      if (!role) return interaction.update({ content: '❌ Role no longer exists.', embeds: [], components: [] });

      await interaction.update({
        embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('⏳ Processing…').setDescription(`Fetching member list for ${role}…`)],
        components: [],
      });

      const allMembers = await interaction.guild.members.fetch();
      const targets = allMembers.filter(m =>
        (humansOnly ? !m.user.bot : true) &&
        (mode === 'add' ? !m.roles.cache.has(roleId) : m.roles.cache.has(roleId)),
      );
      const list = [...targets.values()];

      if (!list.length) {
        return interaction.editReply({ embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setDescription(`ℹ️ No members needed a change — everyone is already up to date for ${role}.`)] });
      }

      let done = 0, failed = 0;
      const batches = [];
      for (let i = 0; i < list.length; i += BATCH_SIZE) batches.push(list.slice(i, i + BATCH_SIZE));

      for (const batch of batches) {
        await Promise.all(batch.map(async member => {
          try {
            if (mode === 'add') await member.roles.add(roleId, `Mass role add by ${interaction.user.tag}`);
            else                 await member.roles.remove(roleId, `Mass role remove by ${interaction.user.tag}`);
            done++;
          } catch (err) {
            failed++;
            logger.error(`[RoleAll] Failed for ${member.id}:`, err);
          }
        }));

        await interaction.editReply({
          embeds: [new EmbedBuilder().setColor(COLORS.PRIMARY).setTitle('⏳ Processing…')
            .setDescription(`${mode === 'add' ? 'Adding' : 'Removing'} ${role} — **${done + failed}/${list.length}** processed (${failed} failed)`)],
        }).catch(() => {});

        if (batches.indexOf(batch) < batches.length - 1) await new Promise(r => setTimeout(r, BATCH_DELAY));
      }

      await recordModAction(interaction, {
        action: `Mass Role ${mode === 'add' ? 'Add' : 'Remove'}`,
        reason: `${done} succeeded, ${failed} failed`,
        extra: { Role: role.name },
      });

      return interaction.editReply({
        embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS).setTitle('✅ Done')
          .setDescription(`${mode === 'add' ? 'Added' : 'Removed'} ${role} for **${done}** member(s).${failed ? ` **${failed}** failed (check logs).` : ''}`)],
      });
    }
  },
};

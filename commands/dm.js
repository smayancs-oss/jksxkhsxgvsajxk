const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');
const { logger }    = require('../utils/logger');

const ROLE_BATCH_SIZE = 25;
const ROLE_BATCH_DELAY = 1200;

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('dm')
    .setDescription('Send a direct message to a user or every member with a role')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o => o.setName('message').setDescription('Message content').setRequired(true).setMaxLength(1800))
    .addUserOption(o => o.setName('user').setDescription('Send to a single user'))
    .addRoleOption(o => o.setName('role').setDescription('Send to everyone with this role')),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const message = interaction.options.getString('message');
    const user    = interaction.options.getUser('user');
    const role    = interaction.options.getRole('role');

    if (!user && !role) return interaction.reply({ content: '❌ Provide either a `user` or a `role`.', ephemeral: true });
    if (user && role)   return interaction.reply({ content: '❌ Provide only one of `user` or `role`, not both.', ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`📨 Message from ${interaction.guild.name}`)
      .setDescription(message)
      .setFooter({ text: `Sent by staff` })
      .setTimestamp();

    if (user) {
      try {
        await user.send({ embeds: [embed] });
        return interaction.reply({ content: `✅ Sent DM to ${user}.`, ephemeral: true });
      } catch {
        return interaction.reply({ content: `❌ Couldn't DM ${user} — they may have DMs closed.`, ephemeral: true });
      }
    }

    // Role broadcast
    await interaction.deferReply({ ephemeral: true });
    const members = [...role.members.values()];
    if (!members.length) return interaction.editReply(`ℹ️ No members currently have ${role}.`);

    let sent = 0, failed = 0;
    for (let i = 0; i < members.length; i += ROLE_BATCH_SIZE) {
      const batch = members.slice(i, i + ROLE_BATCH_SIZE);
      await Promise.all(batch.map(async m => {
        try { await m.send({ embeds: [embed] }); sent++; }
        catch (err) { failed++; logger.debug(`[DM] Failed for ${m.id}:`, err.message); }
      }));
      if (i + ROLE_BATCH_SIZE < members.length) await new Promise(r => setTimeout(r, ROLE_BATCH_DELAY));
    }

    return interaction.editReply(`✅ Sent to **${sent}** member(s) with ${role}.${failed ? ` **${failed}** failed (DMs closed).` : ''}`);
  },
};

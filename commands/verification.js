const {
  SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType,
} = require('discord.js');

const cfg           = require('../config');
const { isManager } = require('../utils/app-permissions');
const { COLORS }    = require('../utils/app-constants');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  meta: { category: 'Admin / Manager', tier: 'admin' },

  data: new SlashCommandBuilder()
    .setName('verification')
    .setDescription('Verification system management')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)

    .addSubcommand(s => s.setName('setup').setDescription('Configure the verification role/requirements')
      .addRoleOption(o => o.setName('role').setDescription('Role granted on verification').setRequired(true))
      .addIntegerOption(o => o.setName('min_account_age_days').setDescription('Minimum Discord account age in days (0 = no requirement)').setMinValue(0)))

    .addSubcommand(s => s.setName('panel').setDescription('Post the verification panel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to post in (default: current)').addChannelTypes(ChannelType.GuildText))),

  async execute(interaction) {
    if (!isManager(interaction.member)) {
      return interaction.reply({ content: '❌ Admin/Manager permission required.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      const role = interaction.options.getRole('role');
      const minAge = interaction.options.getInteger('min_account_age_days');

      cfg.verification.roleId = role.id;
      cfg.verification.enabled = true;
      if (minAge !== null) cfg.verification.minAccountAgeDays = minAge;

      return interaction.reply({
        content: `✅ Verification configured.\n**Role:** ${role}\n**Min account age:** ${cfg.verification.minAccountAgeDays} day(s)\n\nUse \`/verification panel\` to post the button.`,
        ephemeral: true,
      });
    }

    if (sub === 'panel') {
      if (!cfg.verification.enabled || !cfg.verification.roleId) {
        return interaction.reply({ content: '❌ Run `/verification setup` first.', ephemeral: true });
      }
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle('✅ Verification')
        .setDescription(cfg.verification.message)
        .setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('verify:click').setLabel('Verify Me').setEmoji('✅').setStyle(ButtonStyle.Success),
      );

      await channel.send({ embeds: [embed], components: [row] });
      return interaction.reply({ content: `✅ Verification panel posted in ${channel}.`, ephemeral: true });
    }
  },

  async handleButton(interaction) {
    if (!(await isModuleEnabled(interaction.guildId, 'verification'))) {
      return interaction.reply({ content: '❌ Verification is currently disabled.', ephemeral: true });
    }
    if (!cfg.verification.enabled || !cfg.verification.roleId) {
      return interaction.reply({ content: '❌ Verification is not currently configured.', ephemeral: true });
    }

    const member = interaction.member;
    if (member.roles.cache.has(cfg.verification.roleId)) {
      return interaction.reply({ content: 'ℹ️ You\'re already verified.', ephemeral: true });
    }

    if (cfg.verification.minAccountAgeDays > 0) {
      const ageDays = (Date.now() - interaction.user.createdTimestamp) / 86_400_000;
      if (ageDays < cfg.verification.minAccountAgeDays) {
        return interaction.reply({
          content: `❌ Your Discord account must be at least **${cfg.verification.minAccountAgeDays} day(s)** old to verify. Yours is ${Math.floor(ageDays)} day(s) old.`,
          ephemeral: true,
        });
      }
    }

    try {
      await member.roles.add(cfg.verification.roleId, 'Self-verification');
    } catch (err) {
      return interaction.reply({ content: `❌ Failed to verify you: ${err.message}`, ephemeral: true });
    }

    return interaction.reply({ content: '✅ You are now verified!', ephemeral: true });
  },
};

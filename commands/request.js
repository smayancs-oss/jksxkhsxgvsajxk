const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');

const cfg           = require('../config');
const repos         = require('../utils/app-repositories');
const { buildRequestEmbed } = require('../utils/app-embeds');
const { isStaff }   = require('../utils/helpers');
const { COLORS }    = require('../utils/app-constants');

module.exports = {
  meta: { category: 'Staff Tools', tier: 'staff' },

  data: new SlashCommandBuilder()
    .setName('request')
    .setDescription('Submit a staff request')
    .addStringOption(o => o.setName('type').setDescription('Request type').setRequired(true)
      .addChoices(
        { name: 'Resource Request',    value: 'resource'    },
        { name: 'Permission Request',  value: 'permission'  },
        { name: 'Policy Change',       value: 'policy'      },
        { name: 'Channel/Role Setup',  value: 'channel_role' },
        { name: 'Other',               value: 'other'       },
      ))
    .addStringOption(o => o.setName('reason').setDescription('Full details of your request').setRequired(true)),

  async execute(interaction) {
    const requestType = interaction.options.getString('type');
    const reason      = interaction.options.getString('reason');

    const req = await repos.createStaffRequest({
      userId:      interaction.user.id,
      username:    interaction.user.username,
      guildId:     interaction.guildId,
      requestType,
      reason,
    });

    const embed = buildRequestEmbed(req, 'pending');
    const row   = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`req:approve:${req.id}`).setLabel('✅ Approve').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`req:deny:${req.id}`).setLabel('❌ Deny').setStyle(ButtonStyle.Danger),
    );

    try {
      const ch  = await interaction.guild.channels.fetch(cfg.requests.channelId);
      const msg = await ch.send({ embeds: [embed], components: [row] });
      await repos.requestStore.update(req.id, { requestMessageId: msg.id });
    } catch { /* ignore */ }

    return interaction.reply({ content: `✅ Request submitted (ID: \`${req.id}\`).`, ephemeral: true });
  },

  async handleButton(interaction, client) {
    const id = interaction.customId;
    if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });

    if (id.startsWith('req:approve:')) {
      const reqId = id.split(':')[2];
      const req   = await repos.requestStore.findById(reqId);
      if (!req || req.status !== 'pending') return interaction.reply({ content: '❌ Not found or already decided.', ephemeral: true });

      const updated = await repos.requestStore.update(reqId, {
        status: 'approved', reviewerId: interaction.user.id, reviewerUsername: interaction.user.tag, reviewedAt: new Date().toISOString(),
      });
      await interaction.update({ embeds: [buildRequestEmbed(updated, 'approved')], components: [] });

      try {
        const user = await client.users.fetch(req.userId);
        await user.send({ embeds: [new EmbedBuilder().setColor(COLORS.SUCCESS)
          .setTitle('✅ Request Approved')
          .setDescription(`Your staff request (${req.requestType}) has been **approved** by ${interaction.user.tag}.`).setTimestamp()] });
      } catch { /* ignore */ }
    }

    if (id.startsWith('req:deny:')) {
      const reqId = id.split(':')[2];
      const modal = new ModalBuilder().setCustomId(`req:deny_m:${reqId}`).setTitle('Deny Request')
        .addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('reason').setLabel('Reason').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(300),
        ));
      return interaction.showModal(modal);
    }
  },

  async handleModal(interaction, client) {
    const id = interaction.customId;
    if (!id.startsWith('req:deny_m:')) return;

    const reqId  = id.split(':')[2];
    const reason = interaction.fields.getTextInputValue('reason').trim();
    const req    = await repos.requestStore.findById(reqId);
    if (!req || req.status !== 'pending') return interaction.reply({ content: '❌ Not found or already decided.', ephemeral: true });

    const updated = await repos.requestStore.update(reqId, {
      status: 'denied', denyReason: reason, reviewerId: interaction.user.id,
      reviewerUsername: interaction.user.tag, reviewedAt: new Date().toISOString(),
    });
    await interaction.update({ embeds: [buildRequestEmbed(updated, 'denied')], components: [] });

    try {
      const user = await client.users.fetch(req.userId);
      await user.send({ embeds: [new EmbedBuilder().setColor(COLORS.DANGER)
        .setTitle('❌ Request Denied')
        .setDescription(`Your staff request (${req.requestType}) was **denied**.\n\n**Reason:** ${reason}`).setTimestamp()] });
    } catch { /* ignore */ }
  },
};

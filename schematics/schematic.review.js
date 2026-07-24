const {
  EmbedBuilder, ActionRowBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const cfg            = require('../config');
const schStore       = require('./schematic.store');
const { buildApprovedEmbed } = require('./schematic.embeds');
const { isStaff }    = require('../utils/helpers');
const { logger }     = require('../utils/logger');

module.exports = {
  async handleButton(interaction, client) {
    const id = interaction.customId;

    if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });

    if (id.startsWith('sch:approve:')) {
      const schId = id.split(':')[2];
      const sch   = await schStore.findById(schId);
      if (!sch) return interaction.reply({ content: '❌ Not found.', ephemeral: true });

      const updated = await schStore.update(schId, { status: 'approved', approvedAt: new Date().toISOString(), reviewedBy: interaction.user.tag });
      await interaction.update({ embeds: [buildApprovedEmbed(updated).addFields({ name: 'Approved By', value: interaction.user.tag, inline: true })], components: [] });

      // Post to approved channel / forum
      try {
        const guild = interaction.guild;
        if (cfg.schematics.approvedForumId) {
          const forum = await guild.channels.fetch(cfg.schematics.approvedForumId);
          const tags  = forum.availableTags ?? [];
          const tag   = tags.find(t => t.name.toLowerCase() === updated.category?.toLowerCase());
          await forum.threads.create({ name: updated.name, appliedTags: tag ? [tag.id] : [], message: { embeds: [buildApprovedEmbed(updated)] } });
        } else if (cfg.schematics.approvedChannelId) {
          const ch = await guild.channels.fetch(cfg.schematics.approvedChannelId);
          await ch.send({ embeds: [buildApprovedEmbed(updated)] });
        }
      } catch (err) { logger.error('[SchReview] Approved post failed:', err); }

      try { const u = await client.users.fetch(updated.userId); await u.send({ embeds: [new EmbedBuilder().setColor(0x57F287).setTitle('✅ Schematic Approved!').setDescription(`Your schematic **${updated.name}** was approved.`).setTimestamp()] }); } catch { /* ignore */ }
      return;
    }

    if (id.startsWith('sch:deny:')) {
      const schId = id.split(':')[2];
      const modal = new ModalBuilder().setCustomId(`sch:deny_m:${schId}`).setTitle('Deny Schematic')
        .addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('reason').setLabel('Reason').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(500),
        ));
      return interaction.showModal(modal);
    }
  },

  async handleModal(interaction, client) {
    const id = interaction.customId;
    if (!id.startsWith('sch:deny_m:')) return;

    const schId  = id.split(':')[2];
    const reason = interaction.fields.getTextInputValue('reason').trim();
    const sch    = await schStore.findById(schId);
    if (!sch) return interaction.reply({ content: '❌ Not found.', ephemeral: true });

    const updated = await schStore.update(schId, { status: 'denied', reviewNotes: reason, reviewedBy: interaction.user.tag, reviewedAt: new Date().toISOString() });

    await interaction.update({ embeds: [new EmbedBuilder().setColor(0xED4245)
      .setTitle(`❌ Denied — ${updated.name}`)
      .addFields({ name: 'Reason', value: reason }, { name: 'Denied By', value: interaction.user.tag, inline: true })
      .setFooter({ text: `ID: ${updated.id}` }).setTimestamp()], components: [] });

    try { const u = await client.users.fetch(updated.userId); await u.send({ embeds: [new EmbedBuilder().setColor(0xED4245).setTitle('❌ Schematic Denied').setDescription(`Your schematic **${updated.name}** was not approved.\n\n**Reason:** ${reason}`).setTimestamp()] }); } catch { /* ignore */ }
  },
};

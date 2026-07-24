const { EmbedBuilder } = require('discord.js');
const cfg = require('../config');

function buildSubmissionEmbed(s) {
  const e = new EmbedBuilder()
    .setColor(cfg.schematics.panel.color)
    .setTitle(`📐 Schematic — ${s.name}`)
    .addFields(
      { name: 'Submitted By', value: `<@${s.userId}> (${s.username})`, inline: true },
      { name: 'Category',     value: s.category || 'Uncategorised',    inline: true },
      { name: 'Status',       value: { pending: '⏳ Pending', approved: '✅ Approved', denied: '❌ Denied' }[s.status] ?? s.status, inline: true },
      { name: 'Description',  value: s.description || '_No description_' },
    )
    .setFooter({ text: `ID: ${s.id}` }).setTimestamp(new Date(s.submittedAt));
  if (s.images?.[0]) e.setImage(s.images[0]);
  if (s.fileUrl) e.addFields({ name: '📎 File', value: `[Download](${s.fileUrl})`, inline: true });
  return e;
}

function buildApprovedEmbed(s) {
  return new EmbedBuilder()
    .setColor(0x57F287).setTitle(`✅ Approved — ${s.name}`)
    .addFields(
      { name: 'Author',      value: `<@${s.userId}> (${s.username})`, inline: true },
      { name: 'Category',   value: s.category || 'Uncategorised',    inline: true },
      { name: 'Description', value: s.description || '_No description_' },
    )
    .setImage(s.images?.[0] ?? null)
    .setFooter({ text: `ID: ${s.id}` }).setTimestamp();
}

module.exports = { buildSubmissionEmbed, buildApprovedEmbed };

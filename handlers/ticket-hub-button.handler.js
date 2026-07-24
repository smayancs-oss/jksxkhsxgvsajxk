const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');

const cfg         = require('../config');
const repos       = require('../utils/app-repositories');
const ticketHub   = require('../services/ticket-hub.service');
const { isBaseStaff } = require('../utils/app-permissions');

const STYLE_MAP = { short: TextInputStyle.Short, paragraph: TextInputStyle.Paragraph };

async function handleButton(interaction) {
  const id = interaction.customId;

  // hubticket:open:<type>
  if (id.startsWith('hubticket:open:')) {
    const type = id.replace('hubticket:open:', '');
    return ticketHub.openTicket(interaction, type);
  }

  // hubticket:openservice:<subtype> — show a modal to collect details first
  if (id.startsWith('hubticket:openservice:')) {
    const subtype = id.replace('hubticket:openservice:', '');
    const def = cfg.serviceTypes[subtype];
    if (!def) return interaction.reply({ content: '❌ Unknown service type.', ephemeral: true });

    const modal = new ModalBuilder().setCustomId(`hubticket:modal:${subtype}`).setTitle(def.label.slice(0, 45));
    for (const field of def.modalFields.slice(0, 5)) {
      modal.addComponents(new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId(field.id)
          .setLabel(field.label.slice(0, 45))
          .setStyle(STYLE_MAP[field.style] || TextInputStyle.Short)
          .setRequired(!!field.required)
          .setMaxLength(field.style === 'paragraph' ? 1000 : 200),
      ));
    }
    return interaction.showModal(modal);
  }

  // hubticket:claim:<ticketId>
  if (id.startsWith('hubticket:claim:')) {
    const ticketId = id.replace('hubticket:claim:', '');
    const ticket = await repos.ticketStore.findById(ticketId);
    if (!ticket) return interaction.reply({ content: '❌ Ticket not found.', ephemeral: true });
    if (!isBaseStaff(interaction.member)) return interaction.reply({ content: '❌ Staff only.', ephemeral: true });
    return ticketHub.claim(interaction, ticket);
  }

  // hubticket:close:<ticketId>
  if (id.startsWith('hubticket:close:')) {
    const ticketId = id.replace('hubticket:close:', '');
    const ticket = await repos.ticketStore.findById(ticketId);
    if (!ticket) return interaction.reply({ content: '❌ Ticket not found.', ephemeral: true });
    if (ticket.userId !== interaction.user.id && !isBaseStaff(interaction.member)) {
      return interaction.reply({ content: '❌ Only the ticket opener or staff can close this.', ephemeral: true });
    }
    return ticketHub.close(interaction, ticket, null);
  }
}

async function handleModal(interaction) {
  const id = interaction.customId;
  if (!id.startsWith('hubticket:modal:')) return;

  const subtype = id.replace('hubticket:modal:', '');
  const def = cfg.serviceTypes[subtype];
  if (!def) return interaction.reply({ content: '❌ Unknown service type.', ephemeral: true });

  const formData = {};
  for (const field of def.modalFields.slice(0, 5)) {
    formData[field.id] = interaction.fields.getTextInputValue(field.id);
  }

  return ticketHub.openTicket(interaction, 'service', { subtype, formData });
}

module.exports = { handleButton, handleModal };

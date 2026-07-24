const reviewSvc = require('../services/review.service');
const { isReviewer }   = require('../utils/app-permissions');

async function handle(interaction, client) {
  const id = interaction.customId;

  if (!isReviewer(interaction.member)) {
    return interaction.reply({ content: '❌ You are not a reviewer.', ephemeral: true });
  }

  // ── Accept modal ────────────────────────────────────────────
  if (id.startsWith('at:m_accept:')) {
    const appId  = id.split(':')[2];
    const reason = interaction.fields.getTextInputValue('reason').trim() || 'No reason provided';
    await interaction.deferReply({ ephemeral: true });
    const app = await reviewSvc.accept(appId, interaction.member, reason, client);
    if (!app) return interaction.editReply('❌ Application not found or already decided.');
    return interaction.editReply(`✅ Application \`${appId}\` accepted.`);
  }

  // ── Deny modal ──────────────────────────────────────────────
  if (id.startsWith('at:m_deny:')) {
    const appId  = id.split(':')[2];
    const reason = interaction.fields.getTextInputValue('reason').trim();
    await interaction.deferReply({ ephemeral: true });
    const app = await reviewSvc.deny(appId, interaction.member, reason, client);
    if (!app) return interaction.editReply('❌ Application not found or already decided.');
    return interaction.editReply(`✅ Application \`${appId}\` denied.`);
  }

  // ── Request info modal ──────────────────────────────────────
  if (id.startsWith('at:m_req_info:')) {
    const appId    = id.split(':')[2];
    const question = interaction.fields.getTextInputValue('question').trim();
    await interaction.deferReply({ ephemeral: true });
    const session = await reviewSvc.requestInfo(appId, interaction.member, question, client);
    if (!session) return interaction.editReply('❌ Application not found.');
    return interaction.editReply('✅ Extra info requested. Applicant has been DM\'d.');
  }
}

module.exports = { handle };

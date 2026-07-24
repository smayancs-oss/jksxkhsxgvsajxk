const { EmbedBuilder } = require('discord.js');
const { COLORS }       = require('./app-constants');
const { trunc, ts }    = require('./helpers');

// ── Helpers ──────────────────────────────────────────────────

function statusEmoji(status) {
  return { pending: '⏳', under_review: '🔍', accepted: '✅', denied: '❌', awaiting_info: '❓' }[status] ?? '❓';
}
function statusColor(status) {
  return { pending: COLORS.PRIMARY, under_review: COLORS.WARNING, accepted: COLORS.SUCCESS, denied: COLORS.DANGER }[status] ?? COLORS.NEUTRAL;
}

// ── Application review embed ──────────────────────────────────

function buildReviewEmbed(application, type) {
  const decided = application.status === 'accepted' || application.status === 'denied';

  const e = new EmbedBuilder()
    .setTitle(`📋 ${type?.name ?? 'Application'}`)
    .setColor(statusColor(application.status))
    .setDescription(
      `**Applicant:** <@${application.userId}> (${application.username})\n` +
      `**ID:** \`${application.id}\``,
    )
    .addFields(
      { name: 'Status',  value: `${statusEmoji(application.status)} ${application.status.replace(/_/g, ' ')}`, inline: true },
      { name: 'Stage',   value: application.currentStage ?? 'Submitted',                                        inline: true },
      { name: 'Applied', value: ts(application.appliedAt),                                                       inline: true },
    );

  if (application.acceptDenyReason) {
    e.addFields({ name: 'Decision Reason', value: trunc(application.acceptDenyReason, 1024) });
  }

  for (const a of (application.answers ?? []).slice(0, 12)) {
    e.addFields({ name: trunc(a.questionText, 256), value: trunc(a.answer || '*No answer*', 1024) });
  }
  if ((application.answers ?? []).length > 12) {
    e.addFields({ name: '…', value: `${application.answers.length - 12} more answers omitted.` });
  }

  for (const r of (application.extraInfoResponses ?? [])) {
    e.addFields({
      name:  '❓ Extra Info Response',
      value: `**Q:** ${trunc(r.question, 300)}\n**A:** ${trunc(r.answer, 700)}`,
    });
  }

  if (decided && application.reviewerUsername && application.reviewedAt) {
    const verb = application.status === 'accepted' ? 'Accepted' : 'Denied';
    e.setFooter({ text: `${verb} by ${application.reviewerUsername} • ${new Date(application.reviewedAt).toUTCString()}` });
  } else {
    e.setFooter({ text: `Application ID: ${application.id}` });
  }

  e.setTimestamp(new Date(application.appliedAt));
  return e;
}

// ── AI analysis embed ─────────────────────────────────────────

function buildAIReviewEmbed(r) {
  const bar = n => `\`${'█'.repeat(n)}${'░'.repeat(10 - n)}\` ${n}/10`;
  return new EmbedBuilder()
    .setTitle('🤖 AI Analysis').setColor(COLORS.AI)
    .setDescription(r.summary)
    .addFields(
      { name: '✅ Strengths',    value: r.strengths.map(s => `• ${s}`).join('\n') || 'None'  },
      { name: '⚠️ Weaknesses',  value: r.weaknesses.map(s => `• ${s}`).join('\n') || 'None' },
      { name: '🚨 Concerns',    value: r.concerns.map(s => `• ${s}`).join('\n') || 'None'   },
      { name: 'Communication',   value: bar(r.communicationScore),   inline: true },
      { name: 'Professionalism', value: bar(r.professionalismScore), inline: true },
      { name: 'Effort',          value: bar(r.effortScore),          inline: true },
      { name: '💡 Recommendation', value: r.recommendation },
      { name: 'Confidence',      value: `${r.confidenceRating}%`,   inline: true },
    )
    .setFooter({ text: 'AI review is advisory only.' }).setTimestamp();
}

// ── DM notification embeds ────────────────────────────────────

function buildStatusDMEmbed(application, type, guildName, accepted) {
  return new EmbedBuilder()
    .setTitle(accepted ? '✅ Application Accepted' : '❌ Application Denied')
    .setColor(accepted ? COLORS.SUCCESS : COLORS.DANGER)
    .addFields(
      { name: 'Position', value: type?.name ?? 'Unknown', inline: true },
      { name: 'Server',   value: guildName,               inline: true },
      { name: 'Reason',   value: application.acceptDenyReason ?? 'No reason provided' },
    )
    .setFooter({ text: `Application ID: ${application.id}` }).setTimestamp();
}

function buildStageDMEmbed(application, type, stage, guildName) {
  return new EmbedBuilder()
    .setTitle('📊 Application Stage Updated').setColor(COLORS.WARNING)
    .addFields(
      { name: 'Position',  value: type?.name ?? 'Unknown', inline: true },
      { name: 'Server',    value: guildName,               inline: true },
      { name: 'New Stage', value: stage },
    )
    .setFooter({ text: `Application ID: ${application.id}` }).setTimestamp();
}

function buildRequestInfoDMEmbed(question, applicationId) {
  return new EmbedBuilder()
    .setTitle('❓ Staff Need More Information').setColor(COLORS.WARNING)
    .setDescription(
      `A staff member has requested additional information about your application.\n\n` +
      `**Question:**\n${question}\n\n` +
      `**Please reply to this DM with your answer.**\n*Type \`cancel\` to skip.*`,
    )
    .setFooter({ text: `Application ID: ${applicationId} • You have 24 hours to respond.` })
    .setTimestamp();
}

function buildQuestionDMEmbed(question, index, total) {
  return new EmbedBuilder()
    .setTitle(`Question ${index + 1} of ${total}`)
    .setDescription(question.text)
    .setColor(COLORS.PRIMARY)
    .setFooter({ text: `${question.required !== false ? 'Required' : 'Optional'} • Type "cancel" to cancel or "back" to go back` });
}

// ── History embed ─────────────────────────────────────────────

function buildHistoryEmbed(targetUser, { applications, strikes, loas, typeMap }) {
  const e = new EmbedBuilder()
    .setTitle(`📜 Staff History — ${targetUser.username}`).setColor(COLORS.NEUTRAL);

  if (applications.length) {
    e.addFields({ name: '📋 Applications', value: applications.slice(0, 6).map(a =>
      `${statusEmoji(a.status)} **${typeMap?.get(a.applicationTypeId)?.name ?? 'Unknown'}** — ${ts(a.appliedAt)}`,
    ).join('\n') });
  } else {
    e.addFields({ name: '📋 Applications', value: 'None' });
  }

  const activeStrikes = strikes.filter(s => !s.removedAt);
  e.addFields({ name: `⚠️ Strikes (${activeStrikes.length} active / ${strikes.length} total)`,
    value: strikes.length ? strikes.slice(0, 5).map(s =>
      `${s.removedAt ? '~~' : ''}**${s.reason}** — by ${s.issuerUsername} ${ts(s.createdAt)}${s.removedAt ? '~~' : ''}`,
    ).join('\n') : 'None' });

  e.addFields({ name: '🏖️ LOAs', value: loas.length ? loas.slice(0, 4).map(l =>
    `${l.status === 'approved' ? '✅' : l.status === 'denied' ? '❌' : '⏳'} ${ts(l.startDate, 'D')} → ${ts(l.endDate, 'D')}`,
  ).join('\n') : 'None' });

  e.setFooter({ text: 'Data from server records only.' }).setTimestamp();
  return e;
}

// ── LOA embed ─────────────────────────────────────────────────

function buildLoaEmbed(loa, status) {
  const color       = { pending: COLORS.PRIMARY, approved: COLORS.SUCCESS, denied: COLORS.DANGER }[status] ?? COLORS.NEUTRAL;
  const statusLabel = { pending: '⏳ Pending Review', approved: '✅ Approved', denied: '❌ Denied' }[status] ?? status;

  const e = new EmbedBuilder()
    .setTitle('🏖️ Leave of Absence Request')
    .setColor(color)
    .addFields(
      { name: '👤 Requester', value: `<@${loa.userId}> (${loa.username})`, inline: true },
      { name: '📊 Status',    value: statusLabel,                           inline: true },
      { name: '📅 Period',    value: `${ts(loa.startDate, 'D')} → ${ts(loa.endDate, 'D')}`, inline: false },
      { name: '📝 Reason',    value: loa.reason, inline: false },
    )
    .setFooter({ text: `LOA ID: ${loa.id}` })
    .setTimestamp();

  if (status === 'approved' && loa.reviewerUsername) {
    e.addFields({ name: '✅ Approved by', value: loa.reviewerUsername, inline: true });
  }
  if (status === 'denied' && loa.reviewerUsername) {
    e.addFields({ name: '❌ Denied by', value: loa.reviewerUsername, inline: true });
    if (loa.denyReason) e.addFields({ name: 'Denial Reason', value: loa.denyReason });
  }

  return e;
}

// ── Staff request embed ───────────────────────────────────────

function buildRequestEmbed(req, status) {
  const color       = { pending: COLORS.PRIMARY, approved: COLORS.SUCCESS, denied: COLORS.DANGER }[status] ?? COLORS.NEUTRAL;
  const statusLabel = { pending: '⏳ Pending', approved: '✅ Approved', denied: '❌ Denied' }[status] ?? status;
  const typeLabels  = {
    resource: 'Resource Request', permission: 'Permission Request',
    policy: 'Policy Change', channel_role: 'Channel/Role Setup', other: 'Other',
  };

  const e = new EmbedBuilder()
    .setTitle('📋 Staff Request')
    .setColor(color)
    .addFields(
      { name: '👤 Requester', value: `<@${req.userId}> (${req.username})`, inline: true },
      { name: '📋 Type',      value: typeLabels[req.requestType] ?? req.requestType, inline: true },
      { name: '📊 Status',    value: statusLabel, inline: true },
      { name: '📝 Reason',    value: req.reason },
      { name: 'ID',           value: `\`${req.id}\``, inline: true },
    )
    .setFooter({ text: `Request ID: ${req.id}` }).setTimestamp();

  if (req.reviewerUsername) e.addFields({ name: 'Reviewed by', value: req.reviewerUsername, inline: true });
  if (req.denyReason)       e.addFields({ name: 'Denial Reason', value: req.denyReason });
  return e;
}

// ── Apply panel embed ─────────────────────────────────────────

function buildApplyEmbed() {
  const cfg = require('../config');
  const p   = cfg.applications.panel;
  return new EmbedBuilder()
    .setTitle(p.title)
    .setDescription(p.description)
    .setColor(p.color);
}

// ── Submission review summary embed (before confirm) ─────────

function buildSubmitSummaryEmbed(answers, questions, username) {
  const e = new EmbedBuilder()
    .setTitle('📋 Review Your Answers')
    .setColor(COLORS.WARNING)
    .setDescription(`**${username}**, please review your answers before submitting.`);

  for (const q of questions.slice(0, 20)) {
    const ans = answers.find(a => a.questionId === q.id);
    e.addFields({
      name:  trunc(q.text, 256),
      value: trunc(ans?.answer || '*No answer*', 1024),
    });
  }
  e.setFooter({ text: 'Click ✅ Submit to confirm, or ❌ Cancel to discard.' });
  return e;
}

module.exports = {
  buildReviewEmbed,
  buildAIReviewEmbed,
  buildStatusDMEmbed,
  buildStageDMEmbed,
  buildRequestInfoDMEmbed,
  buildQuestionDMEmbed,
  buildHistoryEmbed,
  buildLoaEmbed,
  buildRequestEmbed,
  buildApplyEmbed,
  buildSubmitSummaryEmbed,
  statusEmoji,
  statusColor,
};

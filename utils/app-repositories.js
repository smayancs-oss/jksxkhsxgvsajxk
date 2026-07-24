const { join }       = require('path');
const { randomUUID } = require('crypto');
const { JsonStore }  = require('./json-store');

const DATA = join(process.cwd(), 'data');

// ── Stores ────────────────────────────────────────────────────
const applicationStore       = new JsonStore(join(DATA, 'app-applications.json'));
const guildConfigStore       = new JsonStore(join(DATA, 'guild-config.json'));
const sessionStore           = new JsonStore(join(DATA, 'app-sessions.json'));
const noteStore              = new JsonStore(join(DATA, 'app-notes.json'));
const aiReviewStore          = new JsonStore(join(DATA, 'app-ai-reviews.json'));
const appTicketStore         = new JsonStore(join(DATA, 'app-tickets.json'));
const extraInfoSessionStore  = new JsonStore(join(DATA, 'extra-info-sessions.json'));
const strikeStore            = new JsonStore(join(DATA, 'strikes.json'));
const loaStore               = new JsonStore(join(DATA, 'loas.json'));
const requestStore           = new JsonStore(join(DATA, 'staff-requests.json'));
const activityCheckStore     = new JsonStore(join(DATA, 'activity-checks.json'));
const activityCheckPermStore = new JsonStore(join(DATA, 'activity-check-permanent.json'));
const afkStore               = new JsonStore(join(DATA, 'afk.json'));
const designerTicketStore    = new JsonStore(join(DATA, 'designer-tickets.json'));
const schematicStore         = new JsonStore(join(DATA, 'schematics.json'));
const vouchStore             = new JsonStore(join(DATA, 'vouches.json'));
const reactionRolesStore     = new JsonStore(join(DATA, 'reaction-roles.json'));
const modLogStore            = new JsonStore(join(DATA, 'mod-log.json'));
const whitelistStore         = new JsonStore(join(DATA, 'whitelist.json'));
const pingProtectStore       = new JsonStore(join(DATA, 'ping-protection.json'));
const quarantineStore        = new JsonStore(join(DATA, 'quarantine.json'));
const securityFlagStore      = new JsonStore(join(DATA, 'security-flags.json'));
const stickyStore            = new JsonStore(join(DATA, 'sticky-messages.json'));
const sponsorStore           = new JsonStore(join(DATA, 'sponsors.json'));
const ticketBlacklistStore   = new JsonStore(join(DATA, 'ticket-blacklist.json'));
const staffListStore         = new JsonStore(join(DATA, 'staff-list.json'));
const inviteCountStore       = new JsonStore(join(DATA, 'invite-counts.json'));
const giveawayStore          = new JsonStore(join(DATA, 'giveaways.json'));
const giveawayBonusRoleStore = new JsonStore(join(DATA, 'giveaway-bonus-roles.json'));
const giveawayAuditStore     = new JsonStore(join(DATA, 'giveaway-audit.json'));
const giveawayMessageCountStore = new JsonStore(join(DATA, 'giveaway-message-counts.json'));
const ptrackStore            = new JsonStore(join(DATA, 'ptrack.json'));
const duelStore              = new JsonStore(join(DATA, 'duels.json'));
const ticketStore            = new JsonStore(join(DATA, 'tickets.json'));
const ticketLogStore         = new JsonStore(join(DATA, 'ticket-logs.json'));
const ticketConfigStore      = new JsonStore(join(DATA, 'ticket-config-overrides.json'));
const levelStore             = new JsonStore(join(DATA, 'levels.json'));
const linkStore              = new JsonStore(join(DATA, 'ign-links.json'));
const sponsorLogStore        = new JsonStore(join(DATA, 'sponsor-log.json'));
const commandUsageStore      = new JsonStore(join(DATA, 'command-usage.json'));
const suggestionStore        = new JsonStore(join(DATA, 'suggestions.json'));
const suggestionVoteStore    = new JsonStore(join(DATA, 'suggestion-votes.json'));

// ── Application helpers ──────────────────────────────────────

async function createApplication(data) {
  return applicationStore.create({ ...data, id: randomUUID(), appliedAt: new Date().toISOString() });
}
async function createSession(data) {
  return sessionStore.create({ ...data, id: randomUUID(), startedAt: new Date().toISOString() });
}
async function createNote(data) {
  return noteStore.create({ ...data, id: randomUUID(), createdAt: new Date().toISOString() });
}
async function createAIReview(data) {
  return aiReviewStore.create({ ...data, id: randomUUID(), createdAt: new Date().toISOString() });
}
async function createAppTicket(data) {
  return appTicketStore.create({ ...data, id: randomUUID(), createdAt: new Date().toISOString() });
}

// Extra-info DM sessions
async function createExtraInfoSession(data) {
  return extraInfoSessionStore.create({ ...data, id: randomUUID(), createdAt: new Date().toISOString() });
}
async function getExtraInfoSession(userId) {
  return extraInfoSessionStore.findOneWhere(s => s.userId === userId);
}
async function deleteExtraInfoSession(id) {
  return extraInfoSessionStore.delete(id);
}

// ── Strike helpers ───────────────────────────────────────────

async function createStrike(data) {
  return strikeStore.create({
    ...data,
    id:          randomUUID(),
    removedAt:   null,
    removedById: null,
    source:      data.source || 'manual',
    createdAt:   new Date().toISOString(),
  });
}
async function removeStrike(strikeId, removedById) {
  return strikeStore.update(strikeId, { removedAt: new Date().toISOString(), removedById });
}
async function getActiveStrikes(userId, guildId) {
  const cfg  = require('../config');
  const all  = await strikeStore.findWhere(s => s.userId === userId && s.guildId === guildId && !s.removedAt);
  const days = cfg.management.strikeExpiryDays;
  if (!days || days <= 0) return all;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return all.filter(s => new Date(s.createdAt).getTime() > cutoff);
}
async function getAllStrikes(userId, guildId) {
  return strikeStore.findWhere(s => s.userId === userId && s.guildId === guildId);
}

// ── LOA helpers ──────────────────────────────────────────────

async function createLoa(data) {
  return loaStore.create({
    ...data,
    id:              randomUUID(),
    status:          'pending',
    reviewerId:      null,
    reviewerUsername: null,
    reviewedAt:      null,
    denyReason:      null,
    loaMessageId:    null,
    createdAt:       new Date().toISOString(),
  });
}
async function getUserLoas(userId, guildId) {
  return loaStore.findWhere(l => l.userId === userId && l.guildId === guildId);
}

// ── Staff request helpers ────────────────────────────────────

async function createStaffRequest(data) {
  return requestStore.create({
    ...data,
    id:               randomUUID(),
    status:           'pending',
    reviewerId:       null,
    reviewerUsername: null,
    reviewedAt:       null,
    denyReason:       null,
    requestMessageId: null,
    createdAt:        new Date().toISOString(),
  });
}

// ── Activity check helpers ───────────────────────────────────

async function createActivityCheck(data) {
  return activityCheckStore.create({
    ...data,
    id:           randomUUID(),
    participants: [],
    isActive:     true,
    endedAt:      null,
    endedBy:      null,
    autoStruck:   [],
    createdAt:    new Date().toISOString(),
  });
}
async function getActiveActivityCheck(guildId) {
  return activityCheckStore.findOneWhere(c => c.guildId === guildId && c.isActive);
}
async function addParticipant(checkId, userId) {
  const check = await activityCheckStore.findById(checkId);
  if (!check || check.participants.includes(userId)) return check;
  return activityCheckStore.update(checkId, { participants: [...check.participants, userId] });
}

// Permanent activity check panel (one per guild)
async function getPermanentCheck(guildId) {
  return activityCheckPermStore.findOneWhere(c => c.guildId === guildId);
}
async function setPermanentCheck(guildId, data) {
  const existing = await getPermanentCheck(guildId);
  if (existing) return activityCheckPermStore.update(existing.id, data);
  return activityCheckPermStore.create({ id: randomUUID(), guildId, ...data });
}

// ── AFK helpers ──────────────────────────────────────────────

async function setAfk(userId, guildId, reason) {
  await afkStore.deleteWhere(a => a.userId === userId && a.guildId === guildId);
  return afkStore.create({ id: randomUUID(), userId, guildId, reason: reason || 'AFK', setAt: new Date().toISOString() });
}
async function removeAfk(userId, guildId) {
  return afkStore.deleteWhere(a => a.userId === userId && a.guildId === guildId);
}
async function getAfk(userId, guildId) {
  return afkStore.findOneWhere(a => a.userId === userId && a.guildId === guildId);
}

// ── Application query helpers ────────────────────────────────

async function hasOpenApplication(userId, typeId) {
  const found = await applicationStore.findOneWhere(a =>
    a.userId === userId && a.applicationTypeId === typeId &&
    (a.status === 'pending' || a.status === 'under_review'),
  );
  return found !== null;
}

async function isDenialCooldownActive(userId, typeId) {
  const cfg   = require('../config');
  const days  = cfg.applications.denialCooldownDays ?? 7;
  const since = new Date();
  since.setDate(since.getDate() - days);
  const found = await applicationStore.findOneWhere(a =>
    a.userId === userId && a.applicationTypeId === typeId &&
    a.status === 'denied' && a.reviewedAt && new Date(a.reviewedAt) > since,
  );
  return found !== null;
}

async function deleteExpiredSessions() {
  return sessionStore.deleteWhere(s => new Date(s.expiresAt) < new Date());
}

// Resolve application by its review ticket channel
async function resolveApplicationByChannel(channelId) {
  return appTicketStore.findOneWhere(t => t.channelId === channelId);
}

// ── Vouch helpers ────────────────────────────────────────────

async function createVouch(data) {
  return vouchStore.create({ ...data, id: randomUUID(), createdAt: new Date().toISOString() });
}
async function getUserVouches(userId, guildId) {
  return vouchStore.findWhere(v => v.targetId === userId && v.guildId === guildId);
}

// ── Mod log helpers ──────────────────────────────────────────

async function logModAction(data) {
  return modLogStore.create({ ...data, id: randomUUID(), createdAt: new Date().toISOString() });
}
async function getModLogs(guildId, targetId, limit = 25) {
  const all = await modLogStore.findWhere(l => l.guildId === guildId && (!targetId || l.targetId === targetId));
  return all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit);
}

// ── Whitelist helpers ────────────────────────────────────────

async function isWhitelisted(userId, guildId) {
  return (await whitelistStore.findOneWhere(w => w.userId === userId && w.guildId === guildId)) !== null;
}
async function addWhitelist(userId, guildId, addedById, reason) {
  const existing = await whitelistStore.findOneWhere(w => w.userId === userId && w.guildId === guildId);
  if (existing) return existing;
  return whitelistStore.create({ id: randomUUID(), userId, guildId, addedById, reason: reason || 'No reason given', createdAt: new Date().toISOString() });
}
async function removeWhitelist(userId, guildId) {
  return whitelistStore.deleteWhere(w => w.userId === userId && w.guildId === guildId);
}
async function listWhitelist(guildId) {
  return whitelistStore.findWhere(w => w.guildId === guildId);
}

// ── Ping protection helpers ──────────────────────────────────

async function addPingProtection(targetId, targetType, guildId, addedById) {
  const existing = await pingProtectStore.findOneWhere(p => p.targetId === targetId && p.guildId === guildId);
  if (existing) return existing;
  return pingProtectStore.create({ id: randomUUID(), targetId, targetType, guildId, addedById, createdAt: new Date().toISOString() });
}
async function removePingProtection(targetId, guildId) {
  return pingProtectStore.deleteWhere(p => p.targetId === targetId && p.guildId === guildId);
}
async function isPingProtected(targetId, guildId) {
  return (await pingProtectStore.findOneWhere(p => p.targetId === targetId && p.guildId === guildId)) !== null;
}
async function listPingProtection(guildId) {
  return pingProtectStore.findWhere(p => p.guildId === guildId);
}

// ── Quarantine helpers ───────────────────────────────────────

async function addQuarantine(userId, guildId, issuedById, reason, savedRoleIds) {
  await quarantineStore.deleteWhere(q => q.userId === userId && q.guildId === guildId && q.active);
  return quarantineStore.create({
    id: randomUUID(), userId, guildId, issuedById, reason: reason || 'No reason given',
    savedRoleIds: savedRoleIds || [], active: true, createdAt: new Date().toISOString(),
    removedAt: null, removedById: null,
  });
}
async function getActiveQuarantine(userId, guildId) {
  return quarantineStore.findOneWhere(q => q.userId === userId && q.guildId === guildId && q.active);
}
async function removeQuarantine(id, removedById) {
  return quarantineStore.update(id, { active: false, removedAt: new Date().toISOString(), removedById });
}

// ── Security flag helpers ────────────────────────────────────

async function addSecurityFlag(userId, guildId, reason, source) {
  return securityFlagStore.create({ id: randomUUID(), userId, guildId, reason, source: source || 'manual', createdAt: new Date().toISOString() });
}
async function listSecurityFlags(guildId) {
  return securityFlagStore.findWhere(f => f.guildId === guildId);
}
async function removeSecurityFlag(id) {
  return securityFlagStore.delete(id);
}

// ── Sticky message helpers ───────────────────────────────────

async function setSticky(channelId, guildId, content, authorId, messageId) {
  await stickyStore.deleteWhere(s => s.channelId === channelId && s.guildId === guildId);
  return stickyStore.create({ id: randomUUID(), channelId, guildId, content, authorId, messageId, createdAt: new Date().toISOString() });
}
async function getSticky(channelId, guildId) {
  return stickyStore.findOneWhere(s => s.channelId === channelId && s.guildId === guildId);
}
async function updateStickyMessageId(id, messageId) {
  return stickyStore.update(id, { messageId });
}
async function removeSticky(channelId, guildId) {
  return stickyStore.deleteWhere(s => s.channelId === channelId && s.guildId === guildId);
}

// ── Sponsor helpers ──────────────────────────────────────────

async function getSponsorTotal(guildId) {
  const rec = await sponsorStore.findOneWhere(s => s.guildId === guildId);
  return rec?.total ?? 0;
}
async function adjustSponsorTotal(guildId, amount, actorId, note) {
  const rec = await sponsorStore.findOneWhere(s => s.guildId === guildId);
  const next = (rec?.total ?? 0) + amount;
  if (rec) await sponsorStore.update(rec.id, { total: next, lastActorId: actorId, lastNote: note || null, updatedAt: new Date().toISOString() });
  else     await sponsorStore.create({ id: randomUUID(), guildId, total: next, lastActorId: actorId, lastNote: note || null, updatedAt: new Date().toISOString() });
  await addSponsorLogEntry(guildId, actorId, amount, note);
  return next;
}

// ── Ticket blacklist helpers ─────────────────────────────────

async function addTicketBlacklist(userId, guildId, addedById, reason) {
  const existing = await ticketBlacklistStore.findOneWhere(b => b.userId === userId && b.guildId === guildId);
  if (existing) return existing;
  return ticketBlacklistStore.create({ id: randomUUID(), userId, guildId, addedById, reason: reason || 'No reason given', createdAt: new Date().toISOString() });
}
async function removeTicketBlacklist(userId, guildId) {
  return ticketBlacklistStore.deleteWhere(b => b.userId === userId && b.guildId === guildId);
}
async function isTicketBlacklisted(userId, guildId) {
  return (await ticketBlacklistStore.findOneWhere(b => b.userId === userId && b.guildId === guildId)) !== null;
}

// ── Staff list helpers ───────────────────────────────────────

async function getStaffListRecord(guildId) {
  return staffListStore.findOneWhere(s => s.guildId === guildId);
}
async function setStaffListRecord(guildId, messageId, channelId) {
  const existing = await getStaffListRecord(guildId);
  if (existing) return staffListStore.update(existing.id, { messageId, channelId, updatedAt: new Date().toISOString() });
  return staffListStore.create({ id: randomUUID(), guildId, messageId, channelId, updatedAt: new Date().toISOString() });
}

// ── Invite tracking helpers ──────────────────────────────────

async function incrementInviteCount(userId, guildId) {
  const existing = await inviteCountStore.findOneWhere(i => i.userId === userId && i.guildId === guildId);
  if (existing) return inviteCountStore.update(existing.id, { count: existing.count + 1 });
  return inviteCountStore.create({ id: randomUUID(), userId, guildId, count: 1 });
}
async function getInviteCount(userId, guildId) {
  const rec = await inviteCountStore.findOneWhere(i => i.userId === userId && i.guildId === guildId);
  return rec?.count ?? 0;
}
async function resetInviteCount(userId, guildId) {
  const existing = await inviteCountStore.findOneWhere(i => i.userId === userId && i.guildId === guildId);
  if (existing) return inviteCountStore.update(existing.id, { count: 0 });
  return inviteCountStore.create({ id: randomUUID(), userId, guildId, count: 0 });
}
async function resetAllInviteCounts(guildId) {
  const all = await inviteCountStore.findWhere(i => i.guildId === guildId);
  for (const rec of all) await inviteCountStore.update(rec.id, { count: 0 });
  return all.length;
}

// ── Ticket hub config overrides ───────────────────────────────
// Lets /ticket setup and /ticket category override config.js defaults
// (categoryId, staffRoleIds, pingRoleId, transcriptChannelId)
// per guild+type at runtime without redeploying environment variables.
// Note: logChannelId is NOT overridable here — all ticket-type action
// logs go to the one consolidated cfg.logging.generalLogChannelId.

async function getTicketTypeOverride(guildId, type) {
  return ticketConfigStore.findOneWhere(o => o.guildId === guildId && o.type === type);
}
async function setTicketTypeOverride(guildId, type, patch) {
  const existing = await getTicketTypeOverride(guildId, type);
  if (existing) return ticketConfigStore.update(existing.id, { ...patch, updatedAt: new Date().toISOString() });
  return ticketConfigStore.create({ id: randomUUID(), guildId, type, ...patch, updatedAt: new Date().toISOString() });
}

// ── Ticket action log ─────────────────────────────────────────

async function addTicketLog(ticketId, guildId, action, actorId, detail) {
  return ticketLogStore.create({
    id: randomUUID(), ticketId, guildId, action, actorId,
    detail: detail || null, createdAt: new Date().toISOString(),
  });
}
async function getTicketLogs(ticketId) {
  const logs = await ticketLogStore.findWhere(l => l.ticketId === ticketId);
  return logs.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

// ── Leveling helpers ──────────────────────────────────────────

async function getLevelRecord(userId, guildId) {
  return levelStore.findOneWhere(l => l.userId === userId && l.guildId === guildId);
}
async function upsertLevelRecord(userId, guildId, patch) {
  const existing = await getLevelRecord(userId, guildId);
  if (existing) return levelStore.update(existing.id, patch);
  return levelStore.create({ id: randomUUID(), userId, guildId, xp: 0, level: 0, lastMessageAt: 0, ...patch });
}
async function getLeaderboard(guildId, limit = 10) {
  const all = await levelStore.findWhere(l => l.guildId === guildId);
  return all.sort((a, b) => b.xp - a.xp).slice(0, limit);
}
async function getRank(userId, guildId) {
  const all = await levelStore.findWhere(l => l.guildId === guildId);
  const sorted = all.sort((a, b) => b.xp - a.xp);
  const idx = sorted.findIndex(l => l.userId === userId);
  return idx === -1 ? null : idx + 1;
}
async function resetLevelRecord(userId, guildId) {
  const existing = await getLevelRecord(userId, guildId);
  if (existing) return levelStore.update(existing.id, { xp: 0, level: 0 });
  return null;
}
async function resetAllLevels(guildId) {
  const all = await levelStore.findWhere(l => l.guildId === guildId);
  for (const rec of all) await levelStore.update(rec.id, { xp: 0, level: 0 });
  return all.length;
}

// ── IGN link helpers ──────────────────────────────────────────

async function setIgnLink(userId, guildId, ign) {
  const existing = await linkStore.findOneWhere(l => l.userId === userId && l.guildId === guildId);
  if (existing) return linkStore.update(existing.id, { ign, linkedAt: new Date().toISOString() });
  return linkStore.create({ id: randomUUID(), userId, guildId, ign, linkedAt: new Date().toISOString() });
}
async function getIgnLink(userId, guildId) {
  return linkStore.findOneWhere(l => l.userId === userId && l.guildId === guildId);
}

// ── Sponsor contribution log (for !sponsorlb) ──────────────────

async function addSponsorLogEntry(guildId, actorId, amount, note) {
  return sponsorLogStore.create({ id: randomUUID(), guildId, actorId, amount, note: note || null, createdAt: new Date().toISOString() });
}
async function getSponsorLeaderboard(guildId, limit = 10) {
  const all = await sponsorLogStore.findWhere(s => s.guildId === guildId && s.amount > 0);
  const byActor = {};
  for (const entry of all) byActor[entry.actorId] = (byActor[entry.actorId] || 0) + entry.amount;
  return Object.entries(byActor).sort((a, b) => b[1] - a[1]).slice(0, limit);
}

// ── Command usage stats ────────────────────────────────────────

async function recordCommandUsage(commandName, guildId) {
  const existing = await commandUsageStore.findOneWhere(c => c.commandName === commandName && c.guildId === guildId);
  if (existing) return commandUsageStore.update(existing.id, { count: existing.count + 1, lastUsedAt: new Date().toISOString() });
  return commandUsageStore.create({ id: randomUUID(), commandName, guildId, count: 1, lastUsedAt: new Date().toISOString() });
}
async function getTopCommands(guildId, limit = 10) {
  const all = await commandUsageStore.findWhere(c => c.guildId === guildId);
  return all.sort((a, b) => b.count - a.count).slice(0, limit);
}
async function getTotalCommandUsage(guildId) {
  const all = await commandUsageStore.findWhere(c => c.guildId === guildId);
  return all.reduce((sum, c) => sum + c.count, 0);
}

// ── Suggestions ─────────────────────────────────────────────

async function createSuggestion(data) {
  return suggestionStore.create({
    id: randomUUID(), status: 'pending', messageId: null, reviewedById: null, reviewNote: null,
    createdAt: new Date().toISOString(), ...data,
  });
}
async function getSuggestion(id) {
  return suggestionStore.findById(id);
}
async function updateSuggestion(id, patch) {
  return suggestionStore.update(id, patch);
}
async function getSuggestionStats(guildId) {
  const all = await suggestionStore.findWhere(s => s.guildId === guildId);
  const byStatus = {};
  for (const s of all) byStatus[s.status] = (byStatus[s.status] || 0) + 1;
  return { total: all.length, byStatus };
}
async function castSuggestionVote(suggestionId, userId, direction) {
  const existing = await suggestionVoteStore.findOneWhere(v => v.suggestionId === suggestionId && v.userId === userId);
  if (existing) {
    if (existing.direction === direction) {
      await suggestionVoteStore.delete(existing.id);
      return 'removed';
    }
    await suggestionVoteStore.update(existing.id, { direction });
    return 'changed';
  }
  await suggestionVoteStore.create({ id: randomUUID(), suggestionId, userId, direction });
  return 'added';
}
async function getSuggestionVoteCounts(suggestionId) {
  const votes = await suggestionVoteStore.findWhere(v => v.suggestionId === suggestionId);
  return {
    up: votes.filter(v => v.direction === 'up').length,
    down: votes.filter(v => v.direction === 'down').length,
  };
}

// ── Giveaway bonus roles (per-guild, applies to every giveaway) ──────
async function setGiveawayBonusRole(guildId, roleId, extraTickets) {
  const existing = await giveawayBonusRoleStore.findOneWhere(b => b.guildId === guildId && b.roleId === roleId);
  if (existing) return giveawayBonusRoleStore.update(existing.id, { extraTickets });
  return giveawayBonusRoleStore.create({ id: randomUUID(), guildId, roleId, extraTickets });
}
async function removeGiveawayBonusRole(guildId, roleId) {
  const existing = await giveawayBonusRoleStore.findOneWhere(b => b.guildId === guildId && b.roleId === roleId);
  if (!existing) return false;
  await giveawayBonusRoleStore.delete(existing.id);
  return true;
}
async function getGiveawayBonusRoles(guildId) {
  return giveawayBonusRoleStore.findWhere(b => b.guildId === guildId);
}

// ── Giveaway audit log ────────────────────────────────────────
async function recordGiveawayAudit(giveawayId, action, userId, meta = {}) {
  return giveawayAuditStore.create({
    id: randomUUID(), giveawayId, action, userId: userId || null, meta,
    timestamp: new Date().toISOString(),
  });
}
async function getGiveawayAudit(giveawayId, limit = 25) {
  const all = await giveawayAuditStore.findWhere(a => a.giveawayId === giveawayId);
  return all.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, limit);
}

// ── Giveaway message-count entries (for message-based giveaway type) ──
async function incrementGiveawayMessageCount(giveawayId, userId) {
  const existing = await giveawayMessageCountStore.findOneWhere(m => m.giveawayId === giveawayId && m.userId === userId);
  if (existing) return giveawayMessageCountStore.update(existing.id, { count: existing.count + 1 });
  return giveawayMessageCountStore.create({ id: randomUUID(), giveawayId, userId, count: 1 });
}
async function getGiveawayMessageCount(giveawayId, userId) {
  const rec = await giveawayMessageCountStore.findOneWhere(m => m.giveawayId === giveawayId && m.userId === userId);
  return rec?.count ?? 0;
}

// ── Guild-level config overrides ───────────────────────────────
// Anything a guild might want to customize away from config.js's default
// (a log channel, the command prefix, etc.) is stored here per-guild
// instead of mutating the shared, process-wide `cfg` object — mutating
// `cfg` directly is wrong on two counts: it changes the setting for every
// guild the bot is in, not just the one that ran the command, and it's
// lost the moment the process restarts. Keys are dot-paths (e.g.
// 'logging.modLogChannelId') so callers can mirror the shape of config.js.
async function getGuildSetting(guildId, key, fallback = null) {
  const rec = await guildConfigStore.findOneWhere(r => r.guildId === guildId);
  const value = rec?.settings?.[key];
  return value === undefined ? fallback : value;
}
async function setGuildSetting(guildId, key, value) {
  const rec = await guildConfigStore.findOneWhere(r => r.guildId === guildId);
  if (rec) return guildConfigStore.update(rec.id, { settings: { ...rec.settings, [key]: value } });
  return guildConfigStore.create({ id: randomUUID(), guildId, settings: { [key]: value } });
}
async function getAllGuildSettings(guildId) {
  const rec = await guildConfigStore.findOneWhere(r => r.guildId === guildId);
  return rec?.settings || {};
}

module.exports = {
  applicationStore, sessionStore, noteStore, aiReviewStore, appTicketStore,
  extraInfoSessionStore, strikeStore, loaStore, requestStore,
  activityCheckStore, activityCheckPermStore, afkStore,
  designerTicketStore, schematicStore, vouchStore, reactionRolesStore,
  modLogStore, whitelistStore, pingProtectStore, quarantineStore,
  securityFlagStore, stickyStore, sponsorStore, ticketBlacklistStore, staffListStore,
  inviteCountStore, giveawayStore, giveawayBonusRoleStore, giveawayAuditStore, giveawayMessageCountStore, ptrackStore, duelStore,
  ticketStore, ticketLogStore, ticketConfigStore, levelStore, linkStore, sponsorLogStore,
  commandUsageStore, suggestionStore, suggestionVoteStore, guildConfigStore,
  getGuildSetting, setGuildSetting, getAllGuildSettings,
  setGiveawayBonusRole, removeGiveawayBonusRole, getGiveawayBonusRoles,
  recordGiveawayAudit, getGiveawayAudit,
  incrementGiveawayMessageCount, getGiveawayMessageCount,
  createApplication, createSession, createNote, createAIReview, createAppTicket,
  createExtraInfoSession, getExtraInfoSession, deleteExtraInfoSession,
  createStrike, removeStrike, getActiveStrikes, getAllStrikes,
  createLoa, getUserLoas,
  createStaffRequest,
  createActivityCheck, getActiveActivityCheck, addParticipant,
  getPermanentCheck, setPermanentCheck,
  setAfk, removeAfk, getAfk,
  hasOpenApplication, isDenialCooldownActive, deleteExpiredSessions,
  resolveApplicationByChannel,
  createVouch, getUserVouches,
  logModAction, getModLogs,
  isWhitelisted, addWhitelist, removeWhitelist, listWhitelist,
  addPingProtection, removePingProtection, isPingProtected, listPingProtection,
  addQuarantine, getActiveQuarantine, removeQuarantine,
  addSecurityFlag, listSecurityFlags, removeSecurityFlag,
  setSticky, getSticky, updateStickyMessageId, removeSticky,
  getSponsorTotal, adjustSponsorTotal,
  addTicketBlacklist, removeTicketBlacklist, isTicketBlacklisted,
  getStaffListRecord, setStaffListRecord,
  incrementInviteCount, getInviteCount, resetInviteCount, resetAllInviteCounts,
  getTicketTypeOverride, setTicketTypeOverride, addTicketLog, getTicketLogs,
  getLevelRecord, upsertLevelRecord, getLeaderboard, getRank, resetLevelRecord, resetAllLevels,
  setIgnLink, getIgnLink,
  addSponsorLogEntry, getSponsorLeaderboard,
  recordCommandUsage, getTopCommands, getTotalCommandUsage,
  createSuggestion, getSuggestion, updateSuggestion, getSuggestionStats,
  castSuggestionVote, getSuggestionVoteCounts,
};

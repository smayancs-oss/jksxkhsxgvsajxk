const cfg = require('../config');
const { PermissionFlagsBits } = require('discord.js');

function isReviewer(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  return (cfg.applications.reviewerRoleIds ?? []).some(id => member.roles.cache.has(id));
}

function isManager(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const mgmt = cfg.management;
  if (mgmt.managerRoleIds?.length) {
    return mgmt.managerRoleIds.some(id => member.roles.cache.has(id));
  }
  const threshold    = mgmt.managerThresholdIndex ?? 5;
  const managerRoles = (mgmt.staffRoles ?? []).slice(threshold);
  return managerRoles.some(id => member.roles.cache.has(id));
}

/** Returns the highest staffRoles index this member holds (-1 if none). */
function getStaffRoleIndex(member) {
  const staffRoles = cfg.management.staffRoles ?? [];
  let highest = -1;
  for (let i = 0; i < staffRoles.length; i++) {
    if (member.roles.cache.has(staffRoles[i])) highest = i;
  }
  return highest;
}

/** True if member has the High Staff role or Administrator. */
function isHighStaff(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const roleId = cfg.tiers?.highStaffRoleId || cfg.management.highStaffRoleId;
  return roleId ? member.roles.cache.has(roleId) : false;
}

/** True if member has the base Staff role or Administrator. */
function isBaseStaff(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const roleId = cfg.tiers?.staffRoleId || cfg.roles.staff;
  return roleId ? member.roles.cache.has(roleId) : false;
}

const TIER_RANK = { member: 0, staff: 1, highstaff: 2, admin: 3 };

/** Returns the highest permission tier a member qualifies for. */
function getMemberTier(member) {
  if (!member) return 'member';
  if (isManager(member))    return 'admin';
  if (isHighStaff(member))  return 'highstaff';
  if (isBaseStaff(member))  return 'staff';
  return 'member';
}

/** True if member's tier is >= the required tier. */
function meetsTier(member, requiredTier) {
  const required = TIER_RANK[requiredTier] ?? 0;
  const actual   = TIER_RANK[getMemberTier(member)] ?? 0;
  return actual >= required;
}

/**
 * True if `actorMember` is permitted to take a moderation action (ban/timeout/mute/
 * warn/kick) against `targetMember`, based on relative staffRoles rank.
 *
 * This is deliberately separate from Discord's own role-position hierarchy
 * (reflected in `target.moderatable`/`target.bannable`, which the bot's own
 * highest role vs. the target's highest role) — this instead answers "is the
 * *acting staff member* senior enough over the *target*", which matters even
 * when the bot itself outranks both of them. Without this check, a low-tier
 * moderator could ban/timeout a higher-ranked staff member as long as the
 * bot's own role sits above both.
 */
function canModerate(actorMember, targetMember) {
  if (!actorMember || !targetMember) return false;
  if (actorMember.id === targetMember.id) return false; // no self-moderation
  if (targetMember.id === targetMember.guild.ownerId) return false; // owner is never a valid target

  // Server owner and Administrators sit above the staffRoles ladder entirely,
  // but are still bound by the two checks above.
  if (actorMember.id === actorMember.guild.ownerId) return true;
  if (actorMember.permissions.has(PermissionFlagsBits.Administrator)) return true;

  const actorIndex  = getStaffRoleIndex(actorMember);
  const targetIndex = getStaffRoleIndex(targetMember);

  // Actor must hold a staffRoles entry themselves, and it must outrank the target's
  // (a target with no staff role at all has index -1, so any staff can act on them).
  if (actorIndex === -1) return false;
  return actorIndex > targetIndex;
}

module.exports = {
  isReviewer, isManager, getStaffRoleIndex, canModerate,
  isHighStaff, isBaseStaff, getMemberTier, meetsTier, TIER_RANK,
};

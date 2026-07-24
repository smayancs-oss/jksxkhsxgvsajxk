/**
 * Resolves the effective mod/general log channel for a guild: a per-guild
 * override set via /logs set (persisted in guildConfigStore) takes
 * priority, falling back to config.js's default. Centralizing this in one
 * place means every consumer (mod-log, ticket-hub, giveaway, music, etc.)
 * automatically respects a guild's override without duplicating the
 * override-then-fallback logic at each call site.
 */
const cfg   = require('../config');
const repos = require('./app-repositories');

async function getModLogChannel(guildId) {
  return repos.getGuildSetting(guildId, 'logging.modLogChannelId', cfg.logging.modLogChannelId);
}

async function getGeneralLogChannel(guildId) {
  return repos.getGuildSetting(guildId, 'logging.generalLogChannelId', cfg.logging.generalLogChannelId);
}

/** Resolves effective raid-detection settings for a guild, layering any /raid config overrides over config.js defaults. */
async function getRaidConfig(guildId) {
  const overrides = await repos.getAllGuildSettings(guildId);
  return {
    joinThreshold:      overrides['security.raid.joinThreshold']      ?? cfg.security.raid.joinThreshold,
    joinWindowMs:        overrides['security.raid.joinWindowMs']        ?? cfg.security.raid.joinWindowMs,
    raidModeDurationMs: overrides['security.raid.raidModeDurationMs'] ?? cfg.security.raid.raidModeDurationMs,
    riskScoreThreshold: overrides['security.raid.riskScoreThreshold'] ?? cfg.security.raid.riskScoreThreshold,
    riskWeights:        cfg.security.raid.riskWeights,
    lockChannelIds:     overrides['security.raid.lockChannelIds'] || [],
  };
}

/** Resolves whether a feature module is enabled for a guild, layering a /modules toggle override over config.js's default. */
async function isModuleEnabled(guildId, moduleName) {
  const fallback = cfg.modules[moduleName] ?? false;
  return repos.getGuildSetting(guildId, `modules.${moduleName}`, fallback);
}

module.exports = { getModLogChannel, getGeneralLogChannel, getRaidConfig, isModuleEnabled };

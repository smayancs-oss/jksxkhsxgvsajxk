const repos = require('../utils/app-repositories');
const { logger } = require('../utils/logger');

module.exports = {
  name: 'messageReactionRemove',
  async execute(reaction, user) {
    if (user.bot) return;
    if (reaction.partial) { try { await reaction.fetch(); } catch { return; } }

    const emojiKey = reaction.emoji.id ?? reaction.emoji.name;
    const rule     = await repos.reactionRolesStore.findOneWhere(
      r => r.messageId === reaction.message.id && r.emojiKey === emojiKey,
    );
    if (!rule) return;

    try {
      const member = await reaction.message.guild.members.fetch(user.id);
      await member.roles.remove(rule.roleId);
    } catch (err) { logger.error('[ReactionRemove]', err); }
  },
};

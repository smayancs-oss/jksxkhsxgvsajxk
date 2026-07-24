const cfg    = require('../config');
const { logger } = require('../utils/logger');
const { buildGoodbyeEmbed } = require('../services/welcome.service');
const { isModuleEnabled } = require('../utils/effective-config');

module.exports = {
  name: 'guildMemberRemove',
  async execute(member, client) {
    if (!cfg.goodbye.enabled || !(await isModuleEnabled(member.guild.id, 'welcome')) || !cfg.goodbye.channelId) return;

    try {
      const channel = await member.guild.channels.fetch(cfg.goodbye.channelId);
      if (channel) await channel.send({ embeds: [buildGoodbyeEmbed(cfg.goodbye, member, member.guild)] });
    } catch (err) {
      logger.error('[guildMemberRemove] Goodbye message failed:', err);
    }
  },
};

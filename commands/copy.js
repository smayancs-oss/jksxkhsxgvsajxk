const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');

const { isHighStaff }  = require('../utils/app-permissions');
const { logger }       = require('../utils/logger');

const EMOJI_REGEX = /<(a?):(\w+):(\d+)>/g;

module.exports = {
  meta: { category: 'High Staff', tier: 'highstaff' },

  data: new SlashCommandBuilder()
    .setName('copy')
    .setDescription('Copy one or more custom emojis into this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageEmojisAndStickers)
    .addStringOption(o => o.setName('emojis').setDescription('Paste the emoji(s), e.g. :emote1: :emote2:').setRequired(true))
    .addStringOption(o => o.setName('name').setDescription('Rename (only applies when copying a single emoji)')),

  async execute(interaction) {
    if (!isHighStaff(interaction.member)) {
      return interaction.reply({ content: '❌ High Staff permission required.', ephemeral: true });
    }
    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.ManageEmojisAndStickers)) {
      return interaction.reply({ content: '❌ I need the **Manage Emojis and Stickers** permission.', ephemeral: true });
    }

    const raw       = interaction.options.getString('emojis');
    const rename    = interaction.options.getString('name');
    const matches   = [...raw.matchAll(EMOJI_REGEX)];

    if (!matches.length) {
      return interaction.reply({ content: '❌ No valid custom emojis found. Paste them directly, e.g. `:pepe: :kekw:`.', ephemeral: true });
    }
    if (matches.length > 10) {
      return interaction.reply({ content: '❌ Max 10 emojis per command.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    const created = [];
    const failed  = [];

    for (const [, animated, name, id] of matches) {
      const url = `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}`;
      const finalName = (matches.length === 1 && rename) ? rename.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32) || name : name;
      try {
        const emoji = await interaction.guild.emojis.create({ attachment: url, name: finalName, reason: `Copied by ${interaction.user.tag}` });
        created.push(emoji.toString());
      } catch (err) {
        logger.error(`[Copy] Failed to create emoji ${name}:`, err);
        failed.push(name);
      }
    }

    const lines = [];
    if (created.length) lines.push(`✅ Created: ${created.join(' ')}`);
    if (failed.length)  lines.push(`❌ Failed: ${failed.map(n => `\`${n}\``).join(', ')} (name conflict, invalid format, or emoji slots full)`);

    return interaction.editReply(lines.join('\n') || '❌ Nothing was copied.');
  },
};

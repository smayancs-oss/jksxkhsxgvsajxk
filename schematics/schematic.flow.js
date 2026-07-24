const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
} = require('discord.js');
const cfg          = require('../config');
const schStore     = require('./schematic.store');
const { buildSubmissionEmbed } = require('./schematic.embeds');
const { randomUUID } = require('crypto');
const { logger }   = require('../utils/logger');

const TIMEOUT_MS = 60 * 60 * 1000; // 60 min
const STEPS      = ['name', 'category', 'description', 'images', 'file'];

// In-memory sessions: userId → session
const sessions = new Map();

class SchematicFlow {
  async startFlow(user, triggerChannel) {
    if (sessions.has(user.id)) {
      return triggerChannel.send({ content: `<@${user.id}> ⚠️ You already have an active submission in your DMs. Type \`cancel\` to cancel it first.`, allowedMentions: { users: [user.id] } });
    }

    const session = { userId: user.id, step: 0, data: {}, lastAt: Date.now() };
    sessions.set(user.id, session);

    try {
      await user.send({ embeds: [new EmbedBuilder().setColor(cfg.schematics.panel.color)
        .setTitle('📐 Schematic Submission')
        .setDescription(`Hi **${user.username}**! Let's submit your schematic.\n\nAnswer each question. Type \`cancel\` at any time to cancel.\n\n**You have 60 minutes.**`)] });
      await this._sendStep(user, session);
      await triggerChannel.send({ content: `✅ Check your DMs, <@${user.id}>!`, allowedMentions: { users: [user.id] } });
    } catch {
      sessions.delete(user.id);
      await triggerChannel.send(`❌ Couldn't DM <@${user.id}>. Please enable DMs and try again.`);
    }
  }

  async processMessage(message, client) {
    const session = sessions.get(message.author.id);
    if (!session) return false;

    // Timeout
    if (Date.now() - session.lastAt > TIMEOUT_MS) {
      sessions.delete(message.author.id);
      await message.reply('⏰ Submission timed out. Start again with the button.');
      return true;
    }
    session.lastAt = Date.now();

    const text = message.content.trim();

    // Cancel
    if (text.toLowerCase() === 'cancel') {
      sessions.delete(message.author.id);
      await message.reply('❌ Submission cancelled.');
      return true;
    }

    const step = STEPS[session.step];

    if (step === 'name') {
      if (text.length < 3 || text.length > 100) { await message.reply('⚠️ Name must be 3–100 characters.'); return true; }
      session.data.name = text;
      session.step++;
      await this._sendStep(message.author, session, message.channel);
      return true;
    }

    if (step === 'description') {
      session.data.description = text;
      session.step++;
      await this._sendStep(message.author, session, message.channel);
      return true;
    }

    if (step === 'images') {
      const attachments = [...message.attachments.values()].filter(a => a.contentType?.startsWith('image/')).map(a => a.url);
      const urls        = (message.content.match(/https?:\/\/\S+/g) ?? []);
      const images      = [...attachments, ...urls].slice(0, cfg.schematics.maxImages);

      if (text.toLowerCase() === 'skip') {
        session.data.images = [];
      } else if (!images.length) {
        await message.reply(`⚠️ Please attach image(s) or paste image URLs (max ${cfg.schematics.maxImages}), or type \`skip\`.`);
        return true;
      } else {
        session.data.images = images;
      }
      session.step++;
      await this._sendStep(message.author, session, message.channel);
      return true;
    }

    if (step === 'file') {
      const attach = [...message.attachments.values()].find(a =>
        a.name?.match(/\.(schem|litematic|nbt|zip)$/i),
      );
      const url = message.content.match(/https?:\/\/\S+/)?.[0];

      if (text.toLowerCase() === 'skip') {
        session.data.fileUrl = null;
      } else if (attach) {
        session.data.fileUrl = attach.url;
      } else if (url) {
        session.data.fileUrl = url;
      } else {
        await message.reply('⚠️ Attach a `.schem`, `.litematic`, `.nbt`, or `.zip` file, paste a URL, or type `skip`.');
        return true;
      }

      await this._completeSubmission(message.author, session, client);
      return true;
    }

    return true;
  }

  async handleSelect(interaction, client) {
    if (interaction.customId !== 'sch:category_select') return;
    const session = sessions.get(interaction.user.id);
    if (!session || STEPS[session.step] !== 'category') return interaction.reply({ content: '❌ No active session.', ephemeral: true });

    session.data.category = interaction.values[0];
    session.lastAt        = Date.now();
    session.step++;

    await interaction.update({ content: `✅ Category: **${session.data.category}**`, components: [] });
    await this._sendStep(interaction.user, session, await interaction.user.createDM());
  }

  async handleButton(interaction, client) {
    if (interaction.customId === 'sch:submit_open') {
      await interaction.deferReply({ ephemeral: true });
      await this.startFlow(interaction.user, interaction.channel);
      return interaction.editReply({ content: 'Check your DMs!' });
    }
    // Review buttons
    return require('./schematic.review').handleButton(interaction, client);
  }

  // ── Private ───────────────────────────────────────────────

  async _sendStep(user, session, channel) {
    const step = STEPS[session.step];
    const dm   = channel || await user.createDM();
    const cfg_ = cfg.schematics;

    if (step === 'name') {
      await dm.send({ embeds: [new EmbedBuilder().setColor(cfg_.panel.color).setTitle('Step 1/5 — Name').setDescription('What is the name of your schematic? (3–100 chars)')] });
    }
    if (step === 'category') {
      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder().setCustomId('sch:category_select').setPlaceholder('Select a category…')
          .addOptions(Object.keys(cfg_.categoryTags).map(t => ({ label: t, value: t }))),
      );
      await dm.send({ embeds: [new EmbedBuilder().setColor(cfg_.panel.color).setTitle('Step 2/5 — Category').setDescription('Select the category that best fits your schematic.')], components: [row] });
    }
    if (step === 'description') {
      await dm.send({ embeds: [new EmbedBuilder().setColor(cfg_.panel.color).setTitle('Step 3/5 — Description').setDescription('Describe your schematic. What does it do? Any special features?')] });
    }
    if (step === 'images') {
      await dm.send({ embeds: [new EmbedBuilder().setColor(cfg_.panel.color).setTitle('Step 4/5 — Images').setDescription(`Attach up to **${cfg_.maxImages}** screenshots or paste image URLs.\nType \`skip\` to skip.`)] });
    }
    if (step === 'file') {
      await dm.send({ embeds: [new EmbedBuilder().setColor(cfg_.panel.color).setTitle('Step 5/5 — Schematic File').setDescription('Attach your `.schem`, `.litematic`, `.nbt`, or `.zip` file, or paste a download URL.\nType `skip` if you don\'t have one yet.')] });
    }
  }

  async _completeSubmission(user, session, client) {
    const schematic = await schStore.create({
      id:          randomUUID(),
      userId:      user.id,
      username:    user.username,
      name:        session.data.name,
      category:    session.data.category,
      description: session.data.description,
      images:      session.data.images ?? [],
      fileUrl:     session.data.fileUrl ?? null,
      status:      'pending',
      submittedAt: new Date().toISOString(),
      reviewNotes: null,
      approvedAt:  null,
    });
    sessions.delete(user.id);

    const dm = await user.createDM();
    await dm.send({ embeds: [new EmbedBuilder().setColor(0x57F287).setTitle('✅ Schematic Submitted!')
      .setDescription(`Your schematic **${schematic.name}** has been submitted.\n\n**ID:** \`${schematic.id}\``).setTimestamp()] });

    // Post to review channel
    try {
      const guild   = client.guilds.cache.first();
      const channel = await guild.channels.fetch(cfg.schematics.reviewChannelId);
      if (channel) {
        const embed = buildSubmissionEmbed(schematic);
        const row   = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`sch:approve:${schematic.id}`).setLabel('✅ Approve').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`sch:deny:${schematic.id}`).setLabel('❌ Deny').setStyle(ButtonStyle.Danger),
        );
        await channel.send({ embeds: [embed], components: [row] });
      }
    } catch (err) { logger.error('[SchFlow] Review post failed:', err); }
  }
}

module.exports = new SchematicFlow();

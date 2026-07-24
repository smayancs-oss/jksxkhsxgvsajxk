const {
  ChannelType, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder,
} = require('discord.js');

const cfg               = require('../config');
const { getModLogChannel, getGeneralLogChannel } = require('../utils/effective-config');
const { designerTicketStore, isTicketBlacklisted } = require('../utils/app-repositories');
const { randomUUID }    = require('crypto');
const transcriptService = require('./transcript.service');
const { logger }        = require('../utils/logger');

class TicketService {
  async openTicket(interaction) {
    const { guild, user } = interaction;
    const dtCfg           = cfg.designerTickets;

    if (await isTicketBlacklisted(user.id, guild.id)) {
      return interaction.reply({ content: '❌ You are blacklisted from opening tickets.', ephemeral: true });
    }

    const existing = await designerTicketStore.findOneWhere(
      t => t.userId === user.id && t.guildId === guild.id && t.status === 'open',
    );
    if (existing) {
      return interaction.reply({
        content: `❌ You already have an open ticket: <#${existing.channelId}>`,
        ephemeral: true,
      });
    }

    const shortId = randomUUID().slice(0, 8);

    const overwrites = [
      { id: guild.roles.everyone, deny: [PermissionFlagsBits.ViewChannel] },
      { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      ...(dtCfg.designerRoleIds || []).map(roleId => ({
        id: roleId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      })),
    ];

    const channel = await guild.channels.create({
      name:   `ticket-${user.username}-${shortId}`,
      type:   ChannelType.GuildText,
      parent: dtCfg.categoryId || undefined,
      permissionOverwrites: overwrites,
    });

    await designerTicketStore.create({
      id:        shortId,
      channelId: channel.id,
      userId:    user.id,
      username:  user.username,
      guildId:   guild.id,
      status:    'open',
      createdAt: new Date().toISOString(),
      closedAt:  null,
    });

    const embed = new EmbedBuilder()
      .setColor(dtCfg.panel.color)
      .setTitle('🎨 Designer Ticket')
      .setDescription(dtCfg.welcomeMessage)
      .addFields({ name: 'Opened By', value: `<@${user.id}>`, inline: true })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('dt:close').setLabel('🔒 Close Ticket').setStyle(ButtonStyle.Danger),
    );

    await channel.send({ embeds: [embed], components: [row] });

    // Log
    const generalLogChannelId = await getGeneralLogChannel(guild.id);
    if (generalLogChannelId) {
      try {
        const logCh = await guild.channels.fetch(generalLogChannelId);
        await logCh.send({ embeds: [
          new EmbedBuilder().setColor(0x57F287)
            .setDescription(`🎫 Ticket opened by <@${user.id}> → <#${channel.id}>`).setTimestamp(),
        ] });
      } catch { /* ignore */ }
    }

    return interaction.reply({ content: `✅ Your ticket: <#${channel.id}>`, ephemeral: true });
  }

  async closeTicket(interaction) {
    const { channel, guild }  = interaction;
    const dtCfg               = cfg.designerTickets;
    const ticket              = await designerTicketStore.findOneWhere(
      t => t.channelId === channel.id && t.guildId === guild.id,
    );

    await interaction.reply({ content: '🔒 Closing ticket and generating transcript…' });

    // Fetch up to 500 messages
    let messages = [];
    try {
      let arr    = [...(await channel.messages.fetch({ limit: 100 })).values()];
      let before = arr.at(-1)?.id;
      while (arr.length < 500 && before) {
        const more = await channel.messages.fetch({ limit: 100, before });
        if (!more.size) break;
        const moreArr = [...more.values()];
        arr    = [...arr, ...moreArr];
        before = moreArr.at(-1)?.id;
      }
      messages = arr.reverse().map(m => ({
        author:      m.author.username,
        timestamp:   m.createdAt.getTime(),
        content:     m.content,
        attachments: [...m.attachments.values()].map(a => ({ url: a.url, name: a.name })),
      }));
    } catch (err) {
      logger.error('[TicketService] Message fetch failed:', err);
    }

    const closedAt = new Date().toISOString();
    if (ticket) await designerTicketStore.update(ticket.id, { status: 'closed', closedAt });

    const transcriptPath = await transcriptService.generateTicketTranscript(channel.id, {
      opener:    ticket?.username ?? 'Unknown',
      createdAt: ticket?.createdAt,
      closedAt,
    }, messages);

    if (dtCfg.transcriptChannelId) {
      try {
        const tCh    = await guild.channels.fetch(dtCfg.transcriptChannelId);
        const attach = new AttachmentBuilder(transcriptPath, { name: `ticket-${channel.id}.html` });
        await tCh.send({
          embeds: [
            new EmbedBuilder().setColor(0x9B59B6).setTitle('🎫 Ticket Closed')
              .addFields(
                { name: 'Opened By', value: ticket?.username ? `${ticket.username} (<@${ticket.userId}>)` : 'Unknown', inline: true },
                { name: 'Messages',  value: `${messages.length}`, inline: true },
              ).setTimestamp(),
          ],
          files: [attach],
        });
      } catch (err) {
        logger.error('[TicketService] Transcript post failed:', err);
      }
    }

    setTimeout(() => channel.delete().catch(() => {}), 3000);
  }
}

module.exports = new TicketService();

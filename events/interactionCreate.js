const { logInteractionError } = require('../utils/logger');
const repos            = require('../utils/app-repositories');
const appButtonHandler = require('../handlers/application-button.handler');
const appModalHandler  = require('../handlers/application-modal.handler');
const hubTicketHandler = require('../handlers/ticket-hub-button.handler');

// Lazy load to avoid circular deps
const cmd  = name  => require(`../commands/${name}`);
const svc  = name  => require(`../services/${name}`);

module.exports = {
  name: 'interactionCreate',

  async execute(interaction, client) {
    try {
      // ── Commands & Autocomplete ────────────────────────────
      if (interaction.isChatInputCommand() || interaction.isAutocomplete()) {
        const command = client.commands.get(interaction.commandName);
        if (!command) return;
        if (interaction.isChatInputCommand() && interaction.guildId) {
          repos.recordCommandUsage(interaction.commandName, interaction.guildId).catch(() => {});
        }
        return command.execute(interaction, client);
      }

      // ── Buttons ────────────────────────────────────────────
      if (interaction.isButton()) {
        const id = interaction.customId;

        // Application flow
        if (id.startsWith('at:confirm_submit:') || id.startsWith('at:cancel_submit:') ||
            id.startsWith('at:accept:')          || id.startsWith('at:deny:')          ||
            id.startsWith('at:req_info:')        || id.startsWith('at:stage:')         ||
            id.startsWith('at:history:')) {
          return appButtonHandler.handle(interaction, client);
        }

        // Apply panel
        if (id === 'apply:open') return cmd('apply').handleButton(interaction, client);

        // LOA
        if (id.startsWith('loa:')) return cmd('loa').handleButton(interaction, client);

        // Management confirmations
        if (id.startsWith('mgmt:confirm:') || id === 'mgmt:cancel') {
          return cmd('manage').handleButton(interaction, client);
        }

        // Designer ticket open/close
        if (id === 'dt:open')  return svc('ticket.service').openTicket(interaction);
        if (id === 'dt:close') return svc('ticket.service').closeTicket(interaction);

        // Ticket close-request approve/deny
        if (id.startsWith('tkt:approve_close:')) return cmd('ticket').handleApproveClose(interaction, client);
        if (id.startsWith('tkt:deny_close:'))    return cmd('ticket').handleDenyClose(interaction, client);

        // Staff request approve/deny
        if (id.startsWith('req:approve:') || id.startsWith('req:deny:')) {
          return cmd('request').handleButton(interaction, client);
        }

        // Activity check-in (BUG 5 FIX: was missing)
        if (id === 'ac:checkin') return cmd('activitycheck').handleButton(interaction, client);

        // Schematic
        if (id.startsWith('sch:')) return cmd('schematic').handleButton(interaction, client);

        // Purge confirmation
        if (id.startsWith('purge:confirm:') || id === 'purge:cancel') {
          return cmd('purge').handleButton(interaction, client);
        }

        // Ban confirmation
        if (id.startsWith('ban:confirm:') || id === 'ban:cancel') {
          return cmd('ban').handleButton(interaction, client);
        }

        // Kick confirmation
        if (id.startsWith('kick:confirm:') || id === 'kick:cancel') {
          return cmd('kick').handleButton(interaction, client);
        }

        // Role-all confirmation
        if (id.startsWith('roleall:confirm:') || id === 'roleall:cancel') {
          return cmd('roleall').handleButton(interaction, client);
        }

        // Strike clear confirmation
        if (id.startsWith('strike:clearconfirm:') || id === 'strike:clearcancel') {
          return cmd('strike').handleButton(interaction, client);
        }

        // Application search pagination
        if (id.startsWith('app:search:')) return cmd('application').handleButton(interaction);

        // LOA pagination
        if (id.startsWith('loa:page:')) return cmd('loa').handleButton(interaction, client);

        // Role list pagination
        if (id.startsWith('role:list:')) return cmd('role')?.handleButton?.(interaction);

        // Rules verification
        if (id.startsWith('rules:agree:')) return cmd('rules')?.handleAgree?.(interaction, client);

        // Payment
        if (id.startsWith('payment_complete_')) {
          return cmd('payment').handleInteraction(interaction, client);
        }

        // Giveaway entry / prize claim
        if (id.startsWith('giveaway:enter:') || id.startsWith('giveaway:claim:')) {
          return cmd('giveaway').handleButton(interaction, client);
        }

        // Duel games (RPS / Split-or-Steal / Double-or-Keep) — shared handler
        if (id.startsWith('duel:')) {
          return svc('duel.service').handleButton(interaction, client);
        }

        // Payout tracker
        if (id.startsWith('ptrack:')) {
          return cmd('ptrack').handleButton(interaction, client);
        }

        // Ticket hub (Support/Giveaway/Market/Partner/Sponsor-GW/Service/Quarantine-Appeal)
        if (id.startsWith('hubticket:')) {
          return hubTicketHandler.handleButton(interaction, client);
        }

        // Verification
        if (id === 'verify:click') {
          return cmd('verification').handleButton(interaction, client);
        }

        // Suggestion voting
        if (id.startsWith('suggest:vote:')) {
          return cmd('suggestion').handleButton(interaction, client);
        }

        // /reset confirmation
        if (id.startsWith('reset:confirm:') || id === 'reset:cancel') {
          return cmd('reset').handleButton(interaction, client);
        }

        // /stop confirmation
        if (id.startsWith('music:stopconfirm:') || id === 'music:stopcancel') {
          return cmd('stop').handleButton(interaction, client);
        }

        // /queue pagination
        if (id.startsWith('music:queuepage:')) {
          return cmd('queue').handleButton(interaction, client);
        }

        return;
      }

      // ── Stage select menu (application review) ─────────────
      if (interaction.isStringSelectMenu()) {
        const id = interaction.customId;

        if (id === 'apply:type_select') return cmd('apply').handleSelect(interaction, client);
        if (id.startsWith('at:stage_sel:')) return appButtonHandler.handle(interaction, client);
        if (id.startsWith('sch:'))          return cmd('schematic').handleSelect(interaction, client);
        if (id.startsWith('help:cat:'))     return cmd('help').handleSelect(interaction, client);
      }

      // ── Modals ─────────────────────────────────────────────
      if (interaction.isModalSubmit()) {
        const id = interaction.customId;

        // Application accept/deny/req-info
        if (id.startsWith('at:m_accept:') || id.startsWith('at:m_deny:') || id.startsWith('at:m_req_info:')) {
          return appModalHandler.handle(interaction, client);
        }

        // LOA deny modal
        if (id.startsWith('loa:deny_m:')) return cmd('loa').handleModal(interaction, client);

        // Request deny modal
        if (id.startsWith('req:deny_m:')) return cmd('request').handleModal(interaction, client);

        // Ticket close-deny modal
        if (id.startsWith('tkt:deny_close_m:')) return cmd('ticket').handleDenyCloseModal(interaction, client);

        // Schematic deny modal
        if (id.startsWith('sch:deny_m:')) {
          return require('../schematics/schematic.review').handleModal(interaction, client);
        }

        // Payment track modal
        if (id === 'payment_track_modal') {
          return cmd('payment').handleInteraction(interaction, client);
        }

        // Ticket hub service-request modal
        if (id.startsWith('hubticket:modal:')) {
          return hubTicketHandler.handleModal(interaction, client);
        }

        return;
      }

    } catch (err) {
      logInteractionError(interaction, err);
      const errReply = { content: '❌ An error occurred.', ephemeral: true };
      try {
        if (interaction.replied || interaction.deferred) await interaction.followUp(errReply);
        else                                             await interaction.reply(errReply);
      } catch { /* ignore double-reply */ }
    }
  },
};

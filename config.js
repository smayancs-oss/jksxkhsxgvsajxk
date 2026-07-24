require('dotenv').config();

module.exports = {
  bot: {
    token:    process.env.DISCORD_TOKEN,
    guildId:  process.env.GUILD_ID,
    clientId: process.env.CLIENT_ID,
  },

  roles: {
    staff:    '1515903274040164442',
    autoRole: '1515903273989705915',
  },

  // ── Consolidated logging ─────────────────────────────────────
  // Every feature's action log posts to one of these two channels instead
  // of maintaining its own. Two things are the exception and stay separate:
  //   - Ticket transcripts (ticketTypes[].transcriptChannelId,
  //     designerTickets.transcriptChannelId, quarantineAppeal.transcriptChannelId)
  //     since they hold full conversation content, not a one-line log entry.
  //   - The application review channel (applications.reviewChannelId),
  //     since that's where applications are posted to be reviewed, not a log.
  //   modLogChannelId     — moderation actions (warn/mute/kick/ban/quarantine),
  //                         staff management, payments, security/whitelist/
  //                         ping-protection flags, invites, sponsors, ticket
  //                         blacklist, and application review-decision logs.
  //   generalLogChannelId — ticket open/close activity (not transcripts),
  //                         suggestions, and music session activity.
  logging: {
    modLogChannelId:     process.env.MOD_LOG_CHANNEL_ID     || null,
    generalLogChannelId: process.env.GENERAL_LOG_CHANNEL_ID || null,
  },

  applications: {
    reviewChannelId:       process.env.APPLICATION_REVIEW_CHANNEL_ID  || '1515903278032879625',
    requestInfoCategoryId: process.env.REQUEST_INFO_CATEGORY_ID       || '1515946360359092306',
    ticketCategoryId:      process.env.APPLICATION_TICKET_CATEGORY_ID || '1515946360359092306',
    reviewerRoleIds:       ['1515903278032879622'],
    denialCooldownDays:    7,
    sessionTimeoutMs:      7_200_000,
    extraInfoTimeoutMs:    86_400_000,
    panel: {
      title:       '📋 Staff Applications',
      description: 'Want to join the FarmHub team?\nClick below to start your application.\n\n*Ensure your DMs are open before applying.*',
      color:       0x5865F2,
      buttonLabel: '📋 Apply Now',
    },
    applicationTypes: [
      {
        id: 'farm_designer',
        name: 'Farm Designer Application',
        description: 'Apply to join the FarmHub designer team',
        acceptedRoleIds: ['1515903274056683616', '1515903274040164442'],
        deniedRoleId: null,
        aiEnabled: false,
        questions: [
          { id: 'mc_username',      text: 'What is your Minecraft username?',                                           type: 'short',     required: true  },
          { id: 'age',              text: 'How old are you?',                                                           type: 'short',     required: true  },
          { id: 'timezone',         text: 'What is your timezone?',                                                     type: 'short',     required: true  },
          { id: 'experience',       text: 'How long have you been designing farms, contraptions, or technical builds?', type: 'paragraph', required: true  },
          { id: 'design_types',     text: 'What types of designs are you best at?',                                    type: 'paragraph', required: true  },
          { id: 'proudest_design',  text: 'What is your proudest design and why?',                                     type: 'paragraph', required: true  },
          { id: 'original_designs', text: 'How many original designs have you made?',                                  type: 'short',     required: true  },
          { id: 'redstone',         text: 'How comfortable are you with redstone and game mechanics?',                 type: 'paragraph', required: true  },
          { id: 'portfolio',        text: 'Please open a ticket to show off your work.',                               type: 'paragraph', required: true  },
          { id: 'testing',          text: 'How do you test and verify your designs before sharing them?',              type: 'paragraph', required: true  },
          { id: 'feedback',         text: 'How do you handle feedback and requested changes to a design?',             type: 'paragraph', required: true  },
          { id: 'why_join',         text: 'Why do you want to become a designer for FarmHub?',                        type: 'paragraph', required: true  },
          { id: 'extra',            text: 'Is there anything else you would like us to know?',                        type: 'paragraph', required: false },
        ],
      },
      {
        id: 'stash_designer',
        name: 'Stash/Base Designer Application',
        description: 'Apply to join the FarmHub designer team',
        acceptedRoleIds: ['1515903274056683615', '1515903274040164442'],
        deniedRoleId: null,
        aiEnabled: false,
        questions: [
          { id: 'mc_username',      text: 'What is your Minecraft username?',                                           type: 'short',     required: true  },
          { id: 'age',              text: 'How old are you?',                                                           type: 'short',     required: true  },
          { id: 'timezone',         text: 'What is your timezone?',                                                     type: 'short',     required: true  },
          { id: 'experience',       text: 'How long have you been designing farms, contraptions, or technical builds?', type: 'paragraph', required: true  },
          { id: 'design_types',     text: 'What types of designs are you best at?',                                    type: 'paragraph', required: true  },
          { id: 'proudest_design',  text: 'What is your proudest design and why?',                                     type: 'paragraph', required: true  },
          { id: 'original_designs', text: 'How many original designs have you made?',                                  type: 'short',     required: true  },
          { id: 'redstone',         text: 'How comfortable are you with Gradients/Block pallets and game features?',  type: 'paragraph', required: true  },
          { id: 'portfolio',        text: 'Please open a ticket to show off your work.',                               type: 'paragraph', required: true  },
          { id: 'testing',          text: 'If your design contains redstone, how do you test and verify it before sharing?', type: 'paragraph', required: true },
          { id: 'feedback',         text: 'How do you handle feedback and requested changes to a design?',             type: 'paragraph', required: true  },
          { id: 'why_join',         text: 'Why do you want to become a designer for FarmHub?',                        type: 'paragraph', required: true  },
          { id: 'extra',            text: 'Is there anything else you would like us to know?',                        type: 'paragraph', required: false },
        ],
      },
      {
        id: 'staff',
        name: 'Staff Application',
        description: 'Apply to join the FarmHub staff team',
        acceptedRoleIds: ['1515903274056683611', '1515903274040164442'],
        deniedRoleId: null,
        aiEnabled: false,
        questions: [
          { id: 'discord_username', text: 'What is your Discord username?',                                    type: 'short',     required: true  },
          { id: 'age',              text: 'How old are you?',                                                  type: 'short',     required: true  },
          { id: 'timezone',         text: 'What is your timezone?',                                            type: 'short',     required: true  },
          { id: 'activity',         text: 'How active are you each week?',                                     type: 'paragraph', required: true  },
          { id: 'staff_servers',    text: 'Send servers you are staff in please.',                             type: 'paragraph', required: true  },
          { id: 'rule_breaking',    text: 'How would you handle a member breaking the rules?',                 type: 'paragraph', required: true  },
          { id: 'argument',         text: 'How would you deal with an argument between two members?',          type: 'paragraph', required: true  },
          { id: 'friend_breaking',  text: 'What would you do if a friend was breaking the rules?',            type: 'paragraph', required: true  },
          { id: 'help_member',      text: 'How would you respond to a member asking for help?',               type: 'paragraph', required: true  },
          { id: 'good_staff',       text: 'What do you think makes a good staff member?',                     type: 'paragraph', required: true  },
          { id: 'why_staff',        text: 'Why do you want to be staff on FarmHub?',                          type: 'paragraph', required: true  },
          { id: 'extra',            text: 'Is there anything else you would like us to know?',                type: 'paragraph', required: false },
          { id: 'abuse_power',      text: 'Abusing power is an instant demotion. Do you understand? (Yes/No)', type: 'short',    required: true  },
        ],
      },
      {
        id: 'builder',
        name: 'Builder Application',
        description: 'Apply to join the FarmHub builder team',
        acceptedRoleIds: ['1515903274040164444', '1515903274040164442'],
        deniedRoleId: null,
        aiEnabled: false,
        questions: [
          { id: 'mc_username',      text: 'What is your Minecraft username?',                                               type: 'short',     required: true  },
          { id: 'age',              text: 'How old are you?',                                                               type: 'short',     required: true  },
          { id: 'timezone',         text: 'What is your timezone?',                                                         type: 'short',     required: true  },
          { id: 'building_exp',     text: 'How long have you been building in Minecraft?',                                  type: 'paragraph', required: true  },
          { id: 'styles',           text: 'What building styles are your favourite?',                                       type: 'paragraph', required: true  },
          { id: 'redstone_rating',  text: 'How would you rate your redstone abilities from 1-10?',                          type: 'paragraph', required: true  },
          { id: 'customer_service', text: 'Can you still be nice if a customer is being rude?',                             type: 'paragraph', required: true  },
          { id: 'why_builder',      text: 'Why do you want to become a builder for FarmHub?',                               type: 'paragraph', required: true  },
          { id: 'tax_acknowledge',  text: 'There will be a 10% tax on all builds. Do you understand? (Yes/No)',             type: 'short',     required: true  },
          { id: 'app_rules',        text: 'Asking about your application is an instant denial. Do you understand? (Yes/No)', type: 'short',   required: true  },
        ],
      },
    ],
  },

  schematics: {
    reviewChannelId:   process.env.SCHEMATIC_REVIEW_CHANNEL_ID   || '1519310678198845542',
    approvedChannelId: process.env.SCHEMATIC_APPROVED_CHANNEL_ID || '1518950945382465576',
    approvedForumId:   process.env.SCHEMATIC_FORUM_ID            || '1515903276179259475',
    reviewerRoleIds:   ['1518215405112528978'],
    maxImages:         3,
    sessionTimeoutMs:  3_600_000,
    panel: {
      title:       'Schematic Submissions',
      description: 'Submit your schematic to the FarmHub Designers team.\n\n**What you need:**\n• 1–3 preview images (PNG, JPG, WEBP)\n• Schematic file (.schem, .litematic, .zip)\n\n*Click below — the bot will DM you step-by-step.*',
      color:       0xF1C40F,
      buttonLabel: 'Submit Schematic',
      footer:      'FarmHub Schematic Submissions',
    },
    categoryTags: { Farm: '', Base: '', Stash: '', Vault: '', Utility: '', Custom: '' },
  },

  loa: {
    channelId: process.env.LOA_CHANNEL_ID || '1515903277500207165',
  },

  requests: {
    channelId: process.env.REQUESTS_CHANNEL_ID || '1515903277500207164',
  },

  activityCheck: {
    channelId:             process.env.ACTIVITY_CHECK_CHANNEL_ID || '1515903277500207163',
    intervalDays:          7,
    warnBeforeStrikeHours: 24,
  },

  vouches: {
    staffChannelId:  process.env.VOUCH_STAFF_CHANNEL_ID  || '1515903277500207162',
    publicChannelId: process.env.VOUCH_PUBLIC_CHANNEL_ID || '1515903277500207161',
  },

  designerTickets: {
    panel: {
      title:       'Designer Tickets',
      description: 'Need a custom design? Open a ticket with our design team.',
      color:       0x9B59B6,
      buttonLabel: '🎨 Open Ticket',
      footer:      'FarmHub Designer Tickets',
    },
    categoryId:          process.env.DT_CATEGORY_ID           || null,
    transcriptChannelId: process.env.DT_TRANSCRIPT_CHANNEL_ID || null,
    designerRoleIds:     ['1515903274056683616', '1515903274056683615'],
    welcomeMessage:      'Welcome! A designer will be with you shortly. Please describe what you need in detail, including screenshots or references if possible.',
  },

  management: {
    suspendedRoleId:       process.env.MGMT_SUSPENDED_ROLE_ID  || null,
    highStaffRoleId:       process.env.MGMT_HIGH_STAFF_ROLE_ID || null,
    managerRoleIds:        (process.env.MGMT_MANAGER_ROLE_IDS || '').split(',').filter(Boolean),
    managerThresholdIndex: 5,
    staffRoles:            (process.env.MGMT_STAFF_ROLES || '').split(',').filter(Boolean),
    strikeExpiryDays:      30,
  },

  // ── Moderation ──────────────────────────────────────────────
  moderation: {
    mutedRoleId:            process.env.MUTED_ROLE_ID                || null,
    quarantineRoleId:       process.env.QUARANTINE_ROLE_ID           || null,
    lockedOverwriteReason:  'Channel locked by staff',
    // Automatic action taken once a member's ACTIVE warning/strike count (see
    // management.strikeExpiryDays for what counts as "active") reaches a rung.
    // Triggers exactly once per rung, the moment /warn brings the count to that
    // number — re-warning past a rung doesn't re-trigger it.
    escalation: {
      enabled: process.env.ESCALATION_ENABLED !== 'false',
      ladder: [
        { atStrikes: 3, timeoutMs: 60 * 60 * 1000 },          // 1h
        { atStrikes: 5, timeoutMs: 24 * 60 * 60 * 1000 },     // 24h
        { atStrikes: 7, timeoutMs: 7 * 24 * 60 * 60 * 1000 }, // 7d
      ],
    },
  },

  // ── Role tiers (used for /help visibility + permission gating) ──
  // 'staff'     → cfg.roles.staff role OR Administrator
  // 'highstaff' → cfg.management.highStaffRoleId
  // 'admin'     → isManager() (Administrator OR top staffRoles tier OR managerRoleIds)
  tiers: {
    staffRoleId:     process.env.STAFF_ROLE_ID      || null, // falls back to cfg.roles.staff
    highStaffRoleId: process.env.HIGH_STAFF_ROLE_ID  || null, // falls back to cfg.management.highStaffRoleId
  },

  staffList: {
    channelId: process.env.STAFF_LIST_CHANNEL_ID || null,
  },

  // ── Entity / redstone limits (reference data for /entitylimit) ──
  // Adjust these to match your server's actual configured limits
  // (e.g. from a plugin like FastAsyncWorldEdit, Slimefun, or a plot plugin).
  entityLimits: {
    perChunk: {
      'Item Frames':     40,
      'Armor Stands':    30,
      'Boats':           10,
      'Minecarts':       15,
      'Hoppers':         64,
      'Chests':          128,
      'Shulker Boxes':   32,
      'Villagers':       15,
      'Animals (total)': 30,
    },
    redstonePerChunk: {
      'Redstone Dust':      500,
      'Repeaters':          100,
      'Comparators':        100,
      'Pistons':            80,
      'Observers':          80,
      'Redstone Lamps':     60,
      'Note Blocks':        60,
      'Hopper Clocks':      4,
    },
  },
  // ── Auction House price reference (for /render cost estimates) ──
  // Prices are per single item, in your server's currency units.
  // Extend this list as needed — unknown items are simply excluded
  // from the estimate rather than causing an error.
  auctionHouse: {
    prices: {
      'quartz_block':     150,
      'diamond_block':    9000,
      'emerald_block':    4500,
      'gold_block':       2200,
      'iron_block':       800,
      'netherite_block':  1_500_000,
      'glass':            10,
      'stained_glass':    15,
      'wool':             20,
      'concrete':         25,
      'terracotta':       20,
      'sea_lantern':      600,
      'glowstone':        120,
      'redstone_block':   450,
      'obsidian':         180,
      'end_stone':        90,
      'purpur_block':     140,
      'prismarine':       160,
      'copper_block':     350,
    },
  },
  // ── Multi-type ticket hub (Support/Giveaway/Market/Partner/Sponsor GW) ──
  // categoryId/staffRoleIds/logChannelId/transcriptChannelId can all be
  // overridden at runtime via `/ticket category` and `/ticket setup` —
  // these are just the defaults.
  ticketTypes: {
    support: {
      label: 'Support', emoji: '🛠️', color: 0x5865F2,
      categoryId:          process.env.TICKET_SUPPORT_CATEGORY_ID || null,
      staffRoleIds:        (process.env.TICKET_SUPPORT_STAFF_ROLE_IDS || '').split(',').filter(Boolean),
      pingRoleId:          process.env.TICKET_SUPPORT_PING_ROLE_ID || null,
      transcriptChannelId: process.env.TICKET_TRANSCRIPT_CHANNEL_ID || null,
      welcomeMessage: 'Thanks for reaching out! Describe your issue and a staff member will assist you shortly.',
    },
    giveaway: {
      label: 'Giveaway', emoji: '🎉', color: 0xFEE75C,
      categoryId:          process.env.TICKET_GIVEAWAY_CATEGORY_ID || null,
      staffRoleIds:        (process.env.TICKET_GIVEAWAY_STAFF_ROLE_IDS || '').split(',').filter(Boolean),
      pingRoleId:          process.env.TICKET_GIVEAWAY_PING_ROLE_ID || null,
      transcriptChannelId: process.env.TICKET_TRANSCRIPT_CHANNEL_ID || null,
      welcomeMessage: 'Got a giveaway question or need to claim a prize? Let us know the details here.',
    },
    market: {
      label: 'Market', emoji: '🛒', color: 0x57F287,
      categoryId:          process.env.TICKET_MARKET_CATEGORY_ID || null,
      staffRoleIds:        (process.env.TICKET_MARKET_STAFF_ROLE_IDS || '').split(',').filter(Boolean),
      pingRoleId:          process.env.TICKET_MARKET_PING_ROLE_ID || null,
      transcriptChannelId: process.env.TICKET_TRANSCRIPT_CHANNEL_ID || null,
      welcomeMessage: 'Looking to buy or sell? Describe what you need and a market helper will be with you shortly.',
    },
    partner: {
      label: 'Partner', emoji: '🤝', color: 0x9B59B6,
      categoryId:          process.env.TICKET_PARTNER_CATEGORY_ID || null,
      staffRoleIds:        (process.env.TICKET_PARTNER_STAFF_ROLE_IDS || '').split(',').filter(Boolean),
      pingRoleId:          process.env.TICKET_PARTNER_PING_ROLE_ID || null,
      transcriptChannelId: process.env.TICKET_TRANSCRIPT_CHANNEL_ID || null,
      welcomeMessage: 'Interested in partnering with us? Tell us about your server/community here.',
    },
    sponsorgw: {
      label: 'Sponsor GW', emoji: '💰', color: 0xED4245,
      categoryId:          process.env.TICKET_SPONSORGW_CATEGORY_ID || null,
      staffRoleIds:        (process.env.TICKET_SPONSORGW_STAFF_ROLE_IDS || '').split(',').filter(Boolean),
      pingRoleId:          process.env.TICKET_SPONSORGW_PING_ROLE_ID || null,
      transcriptChannelId: process.env.TICKET_TRANSCRIPT_CHANNEL_ID || null,
      welcomeMessage: 'Sponsor-giveaway related question? Give us the details and we\'ll sort it out.',
    },
  },

  // ── Service ticket subtypes (Build/Digout/Mapart/Regear) ──
  serviceTypes: {
    build: {
      label: 'Build Request', emoji: '🏗️',
      roleId: process.env.SERVICE_BUILD_ROLE_ID || null,
      modalFields: [
        { id: 'build_type', label: 'What do you need built?', style: 'short', required: true },
        { id: 'budget',     label: 'Budget',                    style: 'short', required: true },
        { id: 'details',    label: 'Extra details',             style: 'paragraph', required: false },
      ],
    },
    digout: {
      label: 'Digout Request', emoji: '⛏️',
      roleId: process.env.SERVICE_DIGOUT_ROLE_ID || null,
      modalFields: [
        { id: 'coords',  label: 'Coordinates / area',       style: 'short', required: true },
        { id: 'size',    label: 'Approximate size',          style: 'short', required: true },
        { id: 'details', label: 'Extra details',             style: 'paragraph', required: false },
      ],
    },
    mapart: {
      label: 'Mapart Request', emoji: '🖼️',
      roleId: process.env.SERVICE_MAPART_ROLE_ID || null,
      modalFields: [
        { id: 'image_ref', label: 'Reference image URL',     style: 'short', required: true },
        { id: 'size',      label: 'Size (maps wide x tall)', style: 'short', required: true },
        { id: 'details',   label: 'Extra details',           style: 'paragraph', required: false },
      ],
    },
    regear: {
      label: 'Regear Request', emoji: '⚔️',
      roleId: process.env.SERVICE_REGEAR_ROLE_ID || null,
      modalFields: [
        { id: 'lost_items', label: 'Items lost',   style: 'paragraph', required: true },
        { id: 'cause',      label: 'How did you lose them?', style: 'short', required: true },
      ],
    },
  },

  // ── Quarantine appeals ──
  quarantineAppeal: {
    label: 'Quarantine Appeal', emoji: '📨', color: 0x99AAB5,
    categoryId:          process.env.APPEAL_CATEGORY_ID || null,
    staffRoleIds:        (process.env.APPEAL_STAFF_ROLE_IDS || '').split(',').filter(Boolean),
    transcriptChannelId: process.env.TICKET_TRANSCRIPT_CHANNEL_ID || null,
    welcomeMessage: 'Explain why you believe your quarantine should be lifted. Staff will review your appeal.',
  },
  // ── Leveling ───────────────────────────────────────────────
  leveling: {
    enabled: true,
    xpMin: 15, xpMax: 25,
    cooldownSeconds: 60,
    levelUpChannelId: process.env.LEVEL_UP_CHANNEL_ID || null, // null = announce in the channel the message was sent in
    ignoredChannelIds: (process.env.LEVEL_IGNORED_CHANNEL_IDS || '').split(',').filter(Boolean),
    // level -> roleId. Extend/override at runtime with /level role.
    levelRoles: {},
  },

  // ── Welcome / Goodbye ──────────────────────────────────────
  welcome: {
    enabled: !!process.env.WELCOME_CHANNEL_ID,
    channelId: process.env.WELCOME_CHANNEL_ID || null,
    message: 'Welcome {user} to **{server}**! You\'re member #{membercount}.',
    color: 0x57F287,
    dmMessage: null, // set to a string to also DM new members
  },
  goodbye: {
    enabled: !!process.env.GOODBYE_CHANNEL_ID,
    channelId: process.env.GOODBYE_CHANNEL_ID || null,
    message: '👋 **{user}** has left the server. We\'re now at {membercount} members.',
    color: 0xED4245,
  },

  // ── Autorole ───────────────────────────────────────────────
  autorole: {
    roleIds: (process.env.AUTOROLE_IDS || '').split(',').filter(Boolean),
  },

  // ── Security / raid detection ──────────────────────────────
  // Defaults here are overridable per-guild via /raid config (persisted
  // through the same guild-config store used for logging/prefix/language).
  security: {
    raid: {
      joinThreshold: 10,               // this many joins...
      joinWindowMs: 30_000,            // ...within this window triggers raid mode
      raidModeDurationMs: 10 * 60_000, // auto-lift raid mode after this long if not manually lifted
      riskScoreThreshold: 60,          // score >= this auto-quarantines a joining member
      riskWeights: {
        newAccount: 40,                // account younger than accountAgeRiskDays
        accountAgeRiskDays: 3,
        noAvatar: 15,                  // still using Discord's default avatar
        duringActiveRaid: 30,          // joined while raid mode is active
      },
    },
  },

  // ── Verification ───────────────────────────────────────────
  verification: {
    enabled: !!process.env.VERIFICATION_ROLE_ID,
    roleId: process.env.VERIFICATION_ROLE_ID || null,
    minAccountAgeDays: parseInt(process.env.VERIFICATION_MIN_ACCOUNT_AGE_DAYS || '0', 10),
    message: 'Click the button below to verify yourself and gain access to the rest of the server.',
  },

  // ── Prefix commands ────────────────────────────────────────
  prefix: process.env.BOT_PREFIX || '!',

  // ── Services info (for !services) ─────────────────────────
  services: [
    { name: 'Builds', description: 'Custom builds — open a Build service ticket to request a quote.' },
    { name: 'Digouts', description: 'Land clearing/digouts — open a Digout service ticket.' },
    { name: 'Mapart', description: 'Custom map art — open a Mapart service ticket.' },
    { name: 'Regear', description: 'Lost your gear? Open a Regear service ticket.' },
  ],

  // ── Misc links / info ──────────────────────────────────────
  links: {
    supportServerInvite: process.env.SUPPORT_SERVER_INVITE || null,
    botInvitePermissions: process.env.BOT_INVITE_PERMISSIONS || '8', // 8 = Administrator; narrow this down for production
  },

  changelog: [
    { version: '3.0.0', date: '2026-07-11', notes: ['Multi-type ticket hub (Support/Giveaway/Market/Partner/Sponsor-GW/Service)', 'Quarantine appeals', 'Leveling system', 'Welcome/goodbye/autorole/verification', 'AI-assisted application review (Gemini)', 'Prefix command suite'] },
  ],

  // ── Suggestions ────────────────────────────────────────────
  suggestions: {
    enabled: !!process.env.SUGGESTIONS_CHANNEL_ID,
    channelId: process.env.SUGGESTIONS_CHANNEL_ID || null,
    upvoteEmoji: '👍',
    downvoteEmoji: '👎',
  },

  // ── Ticket lifecycle / SLA ───────────────────────────────────
  // slaMs is how long a ticket can sit at 'open' or 'in_progress' before
  // it's flagged overdue in an SLA-breach alert (posted once per ticket,
  // not repeated). 'waiting_for_user' is intentionally excluded — that
  // clock is on the user, not staff, so it shouldn't count against SLA.
  tickets: {
    slaMs: { low: 24 * 3_600_000, medium: 12 * 3_600_000, high: 4 * 3_600_000, urgent: 1 * 3_600_000 },
    slaCheckIntervalMs: 5 * 60_000,
  },

  // ── Giveaways ───────────────────────────────────────────────
  giveaways: {
    claimDeadlineMs:       24 * 60 * 60 * 1000, // winners have this long to claim before auto-reroll
    claimTicketType:       'giveaway',          // reuses the existing Giveaway ticket type for claims
    maxRoleRequirements:   2,                   // required_role_1 / required_role_2 option cap
  },

  // ── Feature modules (on/off switches) ──────────────────────
  modules: {
    leveling: true,
    welcome: true,
    verification: true,
    giveaways: true,
    ai: true,
    tickets: true,
    suggestions: true,
    music: true,
  },

  // ── Music playback ────────────────────────────────────────────
  // /play accepts a direct http(s) audio stream URL or an uploaded audio
  // file attachment — no YouTube ripping (ytdl-core/play-dl break constantly
  // and violate YouTube's ToS). Queue state is in-memory per guild and does
  // not survive a restart, since playback position shouldn't persist anyway.
  music: {
    defaultVolume:    100,               // percent
    maxVolume:        200,               // percent — hard ceiling on /volume
    maxQueueSize:     100,               // tracks per guild
    idleLeaveMs:      5 * 60 * 1000,     // auto-leave VC after this long with nothing playing
    maxTrackTitleLen: 100,
    allowedUrlProtocols: ['http:', 'https:'],
    // Bot permissions required in the target voice channel before joining.
    requiredVoicePerms: ['Connect', 'Speak'],
  },

  // ── Language (stored preference; used as the default target for /translate) ──
  language: {
    default: process.env.DEFAULT_LANGUAGE || 'English',
  },

  // ── Dashboard API ───────────────────────────────────────────
  // The dashboard UI itself now lives in /website (deployed separately, e.g. on Vercel).
  // This bot process only exposes a small JSON API for that site to call.
  dashboard: {
    enabled: process.env.DASHBOARD_ENABLED !== 'false',
    port: parseInt(process.env.DASHBOARD_PORT || '3001', 10),
    // Shared secret the website's server-side code must send as `x-api-key`.
    // Never expose this to a browser — it belongs in the website's server env only.
    apiKey: process.env.DASHBOARD_API_KEY || null,
    // Comma-separated list of origins allowed to call this API (your Vercel domain(s)).
    corsOrigins: (process.env.DASHBOARD_CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
    guildId: process.env.GUILD_ID || null, // which guild's roles/data the dashboard reflects
  },
};

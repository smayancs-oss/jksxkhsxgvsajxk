/**
 * Register slash commands manually.
 *
 * Guild (instant, dev):    node deploy-commands.js
 * Global (1h propagation): node deploy-commands.js --global
 */
require('dotenv').config();

const fs   = require('fs');
const path = require('path');
const { REST, Routes } = require('discord.js');
const cfg  = require('./config');

const commands = [];
const cmdDir   = path.join(__dirname, 'commands');

for (const file of fs.readdirSync(cmdDir).filter(f => f.endsWith('.js') && !f.startsWith('_'))) {
  try {
    const cmd = require(path.join(cmdDir, file));
    if (cmd.data) {
      commands.push(cmd.data.toJSON());
      console.log(`  ✓ ${cmd.data.name}`);
    }
  } catch (err) {
    console.error(`  ✗ ${file}:`, err.message);
  }
}

const rest     = new REST().setToken(cfg.bot.token);
const isGlobal = process.argv.includes('--global');

(async () => {
  try {
    console.log(`\n📡 Registering ${commands.length} command(s) [${isGlobal ? 'GLOBAL' : 'GUILD'}]…\n`);

    let data;
    if (isGlobal) {
      data = await rest.put(Routes.applicationCommands(cfg.bot.clientId), { body: commands });
      console.log(`✅ ${data.length} global command(s) registered. (Up to 1h to propagate)`);
    } else {
      data = await rest.put(Routes.applicationGuildCommands(cfg.bot.clientId, cfg.bot.guildId), { body: commands });
      console.log(`✅ ${data.length} guild command(s) registered for ${cfg.bot.guildId}. (Instant)`);
    }
  } catch (err) {
    console.error('❌ Registration failed:', err.message);
    process.exit(1);
  }
})();

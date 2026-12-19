/**
 * List Command
 * Show all commands with descriptions
 */

const fs = require('fs');
const path = require('path');
const config = require('../../config');
const { loadCommands } = require('../../utils/commandLoader');

module.exports = {
  name: 'list',
  aliases: [],
  description: 'List all commands with descriptions',
  usage: '.list',
  category: 'general',
  
  async execute(sock, msg, args, extra) {
    try {
      const prefix = config.prefix;
      const commands = loadCommands();
      const categories = {};
      
      // Group commands by category
      commands.forEach((cmd, name) => {
        if (cmd.name === name) { // Only count main command names, not aliases
          const category = (cmd.category || 'other').toLowerCase();
          if (!categories[category]) {
            categories[category] = [];
          }
          categories[category].push({
            label: cmd.description || '',
            names: [cmd.name].concat(cmd.aliases || []),
          });
        }
      });
      
      let menu = `╭───「 🐞 *${String(config.botName).toUpperCase()}* 」───╮\n`;
      menu += `│ ⚡ *Prefix* \`${prefix}\`   📦 *Commands* \`${commands.size}\`\n`;
      menu += `│ 🏷️ *Brand* \`${config.brand || 'Ntandomods'}\`\n`;
      menu += `╰━━━━━━━━━━━━━━━╯\n\n`;
      
      const orderedCats = Object.keys(categories).sort();
      
      for (const cat of orderedCats) {
        menu += `┏━ ❖ *${cat.toUpperCase()}*\n`;
        menu += `┣━━━━━━━━━━━━━━━\n`;
        for (const entry of categories[cat]) {
          const cmdList = entry.names.map((n) => `${prefix}${n}`).join(', ');
          const label = entry.label || '';
          menu += label ? `┃ ⚡ *${cmdList}*\n┃    _${label}_\n` : `┃ ⚡ ${cmdList}\n`;
        }
        menu += `┗━━━━━━━━━━━━━━━\n\n`;
      }
      
      menu = menu.trimEnd();
      
      
      // Plain text only: no buttons, so every WhatsApp client displays it.
      const footer = `> *Powered by ${config.botName} • ${config.brand || 'Ntandomods'}*`;
      await sock.sendMessage(extra.from, { text: `${menu}\n\n${footer}` }, { quoted: msg });
      
    } catch (err) {
      console.error('list.js error:', err);
      await extra.reply('❌ Failed to load commands list.');
    }
  }
};


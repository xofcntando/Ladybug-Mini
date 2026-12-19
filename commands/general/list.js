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
      
      const vw = (x) => [...String(x).replace(/[*_~`]/g, '')].reduce((n, ch) => n + (ch.codePointAt(0) > 0x2e7f ? 2 : 1), 0);
      const fit = (x, max = 30) => { let out = ''; for (const ch of String(x)) { if (vw(out + ch) > max - 1) break; out += ch; } return vw(x) <= max ? x : out.replace(/[*_~`]+$/, '').trimEnd() + '…'; };
      let menu = `╭─ 🐞 *${fit(String(config.botName).toUpperCase(), 22)}*\n`;
      menu += `│ ⚡ Prefix: *${prefix}*\n`;
      menu += `│ 📦 Commands: *${commands.size}*\n`;
      menu += `╰────────────\n\n`;
      
      const orderedCats = Object.keys(categories).sort();
      
      for (const cat of orderedCats) {
        menu += `▰▰ *${cat.toUpperCase()}* ▰▰\n`;
        for (const entry of categories[cat]) {
          const cmdList = entry.names.map((n) => `${prefix}${n}`).join(', ');
          const label = entry.label || '';
          menu += fit(label ? `⚡ *${cmdList}* — ${label}` : `⚡ *${cmdList}*`, 30) + '\n';
        }
        menu += '\n';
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


/**
 * Menu Command - Button-based command browser
 *
 * Default view: image + quick-reply buttons + a tappable category picker.
 * `.menu all`      -> compact full text listing
 * `.menu <category>` -> every command in that category with descriptions
 * `.menu page <n>`   -> category page (used by the "More" row)
 *
 * Falls back to plain text when interactive buttons are unavailable, so the
 * menu still works on WhatsApp builds that do not render native flow messages.
 */

const config = require('../../config');
const { loadCommands } = require('../../utils/commandLoader');

// Buttons removed: menus are plain-text cards only.

const PER_PAGE = 8;

// Display order + emoji per category. Unknown categories are appended alphabetically.
const CATEGORY_META = {
  general: { emoji: '🧭', title: 'General', order: 1 },
  ai: { emoji: '🤖', title: 'AI', order: 2 },
  media: { emoji: '🎞️', title: 'Media', order: 3 },
  fun: { emoji: '🎭', title: 'Fun', order: 4 },
  games: { emoji: '🎮', title: 'Games', order: 5 },
  economy: { emoji: '💰', title: 'Economy', order: 6 },
  info: { emoji: '🔎', title: 'Info & Jobs', order: 7 },
  utility: { emoji: '🔧', title: 'Utility', order: 8 },
  anime: { emoji: '👾', title: 'Anime', order: 9 },
  textmaker: { emoji: '🖋️', title: 'Textmaker', order: 10 },
  ladybug: { emoji: '🐞', title: 'Ladybug', order: 11 },
  premium: { emoji: '⭐', title: 'Premium', order: 12 },
  prank: { emoji: '🃏', title: 'Prank', order: 13 },
  crush: { emoji: '💘', title: 'Crush', order: 14 },
  group: { emoji: '🔵', title: 'Group', order: 15 },
  admin: { emoji: '🛡️', title: 'Admin', order: 16 },
  owner: { emoji: '👑', title: 'Owner', order: 17 },
  download: { emoji: '⬇️', title: 'Downloaders', order: 18 },
  other: { emoji: '📁', title: 'Other', order: 99 },
};

const GAME_NAMES = ['bomb', 'bet', 'horse', 'slots', 'coinflip', 'rps', 'tictactoe', 'fish', 'hunt', 'chop', 'forage', 'rpg'];
const FUN_HIDE = new Set(GAME_NAMES);

const meta = (key) => CATEGORY_META[key] || { emoji: '📁', title: key, order: 50 };

const label = (key) => `${meta(key).emoji} ${meta(key).title}`;

/** Group commands by category (main names only, aliases skipped) and sort them. */
function collect() {
  const commands = loadCommands();
  const categories = {};

  for (const [name, cmd] of commands) {
    if (cmd.name !== name) continue;
    const category = String(cmd.category || 'other').toLowerCase();
    if (!categories[category]) categories[category] = [];
    categories[category].push(cmd);
  }

  const ordered = Object.keys(categories).sort((a, b) => {
    const ma = meta(a);
    const mb = meta(b);
    return ma.order - mb.order || ma.title.localeCompare(mb.title);
  });

  return { commands, categories, ordered };
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Move the game/betting commands out of `fun` and into `games` for display. */
function commandsFor(key, categories) {
  if (key === 'games') {
    const fromGames = (categories.games || []).map((c) => c.name);
    const fromFun = (categories.fun || []).map((c) => c.name).filter((n) => GAME_NAMES.includes(n));
    const names = [...new Set([...GAME_NAMES.filter((n) => fromGames.includes(n) || fromFun.includes(n)), ...fromGames])];
    const byName = new Map((categories.games || []).concat(categories.fun || []).map((c) => [c.name, c]));
    return names.map((n) => byName.get(n)).filter(Boolean);
  }
  if (key === 'fun') return (categories.fun || []).filter((c) => !FUN_HIDE.has(c.name));
  return categories[key] || [];
}

function fullText(extra, commands, categories, ordered) {
  const ownerNames = Array.isArray(config.ownerName) ? config.ownerName : [config.ownerName];
  const displayOwner = ownerNames[0] || 'Bot Owner';
  let text = `╭─ 🐞 *${fit(String(config.botName).toUpperCase(), 22)}*\n`;
  text += `│ ⚡ Prefix: *${config.prefix}*\n`;
  text += `│ 📦 Commands: *${commands.size}*\n`;
  text += `│ 👑 ${fit(displayOwner, 22)}\n`;
  text += `╰${RULE}\n\n`;

  for (const key of ordered) {
    const list = commandsFor(key, categories);
    if (!list.length) continue;
    text += `▰▰ ${label(key)} (${list.length}) ▰▰\n`;
    for (const row of wrapWords(list.map((c) => `${config.prefix}${c.name}`), 30)) text += `${row}\n`;
    text += '\n';
  }

  text += `💡 ${config.prefix}menu <section>\n`;
  text += `💡 ${config.prefix}menu search <word>\n\n`;
  text += brandFooter();
  return text;
}

// Turn a long command description into one clean line for the card.
function shortDesc(value, max = 62) {
  let d = String(value || '').replace(/\s+/g, ' ').trim();
  if (!d) return '';
  d = d.split(/\s+[—–]\s+|\s+-\s+/)[0].trim(); // drop the "— extra detail" tail
  d = d.replace(/[.;,]+$/, '');
  if (d.length > max) d = `${d.slice(0, max - 1).trimEnd()}…`;
  return d;
}

// Visible column width: emoji and CJK count as 2 so lines never wrap on phones.
function vwidth(str) {
  // markdown markers are invisible in WhatsApp; don't count them as columns
  const plain = String(str || '').replace(/[*_~`]/g, '');
  let n = 0;
  for (const ch of plain) n += (ch.codePointAt(0) > 0x2e7f ? 2 : 1);
  return n;
}
function fit(str, max = 30) {
  const s = String(str || '');
  if (vwidth(s) <= max) return s;
  let out = '';
  for (const ch of s) {
    if (vwidth(out + ch) > max - 1) break;
    out += ch;
  }
  return out.replace(/[*_~`]+$/, '').trimEnd() + '…';
}
// Wrap a space-separated list into lines of at most `max` columns.
function wrapWords(words, max = 30, sep = '  ') {
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + sep + w : w;
    if (cur && vwidth(next) > max) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
const RULE = '────────────';

function brandFooter() {
  let micro = '';
  try {
    const st = require('../../utils/microstatus').status();
    micro = st.connected ? `\n> 🟢 Micro connected v${st.version}` : '';
  } catch (_) { /* optional */ }
  return `> 🐞 *${config.botName}*\n> ${config.brand || 'Ntandomods'}${micro}`;
}

function categoryText(key, categories) {
  const list = commandsFor(key, categories);
  const m = meta(key);
  const total = list.length;
  const lines = [];

  lines.push(`╭─ ${m.emoji} *${fit(String(m.title).toUpperCase(), 22)}*`);
  lines.push(`│ ⚡ ${config.prefix}   📦 ${total} command${total === 1 ? '' : 's'}`);
  lines.push(`╰${RULE}`);

  for (const c of list) {
    const name = `*${config.prefix}${c.name}*`;
    const d = shortDesc(c.description || c.desc, 40);
    lines.push(fit(`⚡ ${name}${d ? ` — ${d}` : ''}`, 30));
  }

  lines.push('');
  lines.push(`💡 ${config.prefix}menu — main menu`);
  lines.push(`💡 ${config.prefix}menu all — everything`);
  lines.push(brandFooter());
  return lines.join('\n');
}

function rowsFor(ordered, categories, page) {
  const pages = chunk(ordered, PER_PAGE);
  const rows = (pages[page] || []).map((key) => {
    const count = commandsFor(key, categories).length;
    return {
      title: label(key).slice(0, 24),
      description: `${count} command${count === 1 ? '' : 's'}`,
      id: `menu_cat_${key}`,
    };
  });
  if (page + 1 < pages.length) {
    rows.push({
      title: 'More categories ➡️'.slice(0, 24),
      description: `Next page (${page + 2}/${pages.length})`,
      id: `menu_page_${page + 1}`,
    });
  }
  return { rows, pages };
}

function homeText(categories, ordered, interactive = true) {
  const total = Object.values(categories).reduce((n, list) => n + list.length, 0);
  return [
    `🐞 *${config.botName}*`,
    `⚡ Prefix: *${config.prefix}*  •  📦 ${total} commands`,
    '',
    interactive
      ? 'Tap *Browse Categories* to open a section, or use the buttons below.'
      : `Type *${config.prefix}menu <category>* to open a section.`,
    `Owner: ${Array.isArray(config.ownerName) ? config.ownerName[0] : config.ownerName || 'Bot Owner'}  •  ${config.brand || 'Ntandomods'}`,
  ].join('\n');
}

function footer() {
  return `${config.botName} • ${config.brand || 'Ntandomods'}`;
}

// chatId -> { ordered, page, at }. Lets users reply with a number when their client
// does not render native-flow buttons (common on linked/personal WhatsApp accounts).
const menuState = new Map();
const MENU_STATE_TTL = 10 * 60 * 1000;

function legendFor(categories, ordered, page = 0) {
  const pages = chunk(ordered, PER_PAGE);
  const keys = (pages[page] || []).slice();
  const total = Object.values(categories).reduce((n, list) => n + list.length, 0);
  const ownerNames = Array.isArray(config.ownerName) ? config.ownerName : [config.ownerName];
  const displayOwner = ownerNames[0] || 'Bot Owner';
  const mins = Math.floor(process.uptime() / 60);
  const uptime = mins >= 60 ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m` : `${mins}m`;
  const lines = [];

  lines.push(`╭─ 🐞 *${fit(String(config.botName).toUpperCase(), 22)}*`);
  lines.push(`│ ⚡ Prefix: *${config.prefix}*`);
  lines.push(`│ 📦 Commands: *${total}*`);
  lines.push(`│ ⏱ Uptime: *${uptime}*`);
  lines.push(`│ 👑 ${fit(displayOwner, 22)}`);
  lines.push(`╰${RULE}`);
  lines.push('');

  lines.push(`▰▰ *SECTIONS*${page === 0 ? '' : ` ${page + 1}/${pages.length}`} ▰▰`);
  keys.forEach((k, i) => {
    const count = commandsFor(k, categories).length;
    const num = String(i + 1).padStart(2, '0');
    lines.push(`${num} ${label(k)} · ${count}`);
  });
  if (page + 1 < pages.length) lines.push(`${String(keys.length + 1).padStart(2, '0')} ➡️ More sections`);
  lines.push('');

  const popular = ['menu', 'ping', 'song', 'ai', 'sticker'];
  const picked = popular.filter((n) => Object.values(categories).some((l) => l.some((c) => c.name === n))).slice(0, 4);
  if (picked.length >= 2) {
    lines.push('✦ *Start here*');
    for (const row of wrapWords(picked.map((n) => `${config.prefix}${n}`), 30)) lines.push(row);
    lines.push('');
  }

  lines.push('💡 Reply a number');
  lines.push(`💡 ${config.prefix}menu <section>`);
  lines.push(`💡 ${config.prefix}menu all`);
  lines.push('');
  lines.push(brandFooter());
  return lines.join('\n');
}


// No default header URL: the banner is sent as a normal image message in sendHome (reliable on every client).
const DEFAULT_MENU_IMAGE_URL = '';

function localMenuImage() {
  try {
    const fs = require('fs');
    const path = require('path');
    const f = path.join(__dirname, '../../utils/bot_image.jpg');
    return fs.existsSync(f) ? fs.readFileSync(f) : null;
  } catch (e) {
    return null;
  }
}

async function sendHome(sock, msg, extra, categories, ordered, page = 0) {
  const pages = chunk(ordered, PER_PAGE);
  const safePage = Math.max(0, Math.min(page, pages.length - 1));
  menuState.set(String(extra.from), { ordered, page: safePage, at: Date.now() });
  const text = legendFor(categories, ordered, safePage);
  const banner = localMenuImage();
  if (banner) {
    try {
      await sock.sendMessage(extra.from, { image: banner, caption: text }, { quoted: msg });
      return true;
    } catch (e) {
      console.error('[menu] image menu failed, sending text:', e.message);
    }
  }
  try {
    await sock.sendMessage(extra.from, { text }, { quoted: msg });
  } catch (e) {
    console.error('[menu] legend send failed:', e.message);
  }
  return true;
}

const CATEGORY_IMAGES = {
  media: 'menu-music.jpg',
  games: 'menu-gamer.jpg',
  fun: 'menu-gamer.jpg',
  general: 'menu-flying.jpg',
};

async function sendCategory(sock, msg, extra, key, categories) {
  // Text is the guaranteed path; a themed image is added as the caption carrier when it exists.
  const text = categoryText(key, categories);
  const file = CATEGORY_IMAGES[String(key).toLowerCase()];
  if (file) {
    try {
      const fs = require('fs');
      const path = require('path');
      const f = path.join(__dirname, '../../assets', file);
      if (fs.existsSync(f)) {
        if (text.length < 1000) {
          return await sock.sendMessage(extra.from, { image: fs.readFileSync(f), caption: text }, { quoted: msg });
        }
        // Too long for a caption: banner first, full list right after.
        await sock.sendMessage(extra.from, { image: fs.readFileSync(f) }, { quoted: msg });
      }
    } catch (e) {
      console.error('[menu] category image failed:', e.message);
    }
  }
  return sock.sendMessage(extra.from, { text }, { quoted: msg });
}

/**
 * Reply-with-a-number navigation. Returns true when the message was a menu selection.
 * Only active for 10 minutes after a menu was opened in that chat.
 */
async function handleMenuNumber(sock, msg, text, extra) {
  const chatId = String(extra.from || msg.key?.remoteJid || '');
  const st = menuState.get(chatId);
  if (!st) return false;
  if (Date.now() - st.at > MENU_STATE_TTL) {
    menuState.delete(chatId);
    return false;
  }

  const raw = String(text || '').trim();
  if (!/^\d{1,2}$/.test(raw)) return false;

  const n = parseInt(raw, 10);
  const pages = chunk(st.ordered, PER_PAGE);
  const pageKeys = pages[st.page] || [];
  const moreIndex = pageKeys.length + 1;

  if (n >= 1 && n <= pageKeys.length) {
    menuState.delete(chatId);
    const { categories } = collect();
    await sendCategory(sock, msg, extra, pageKeys[n - 1], categories);
    return true;
  }
  if (st.page + 1 < pages.length && n === moreIndex) {
    const { categories } = collect();
    await sendHome(sock, msg, extra, categories, st.ordered, st.page + 1);
    return true;
  }
  // A number outside the menu: leave it for normal processing.
  return false;
}

module.exports = {
  name: 'menu',
  aliases: ['help', 'commands'],
  category: 'general',
  description: 'Show all commands with buttons',
  usage: '.menu [all|category]',

  handleMenuNumber,

  async execute(sock, msg, args, extra) {
    try {
      const { commands, categories, ordered } = collect();
      const sub = String(args[0] || '').toLowerCase().trim();

      // `.menu page 2` is what the "More categories" row sends.
      if (sub === 'page') {
        const page = parseInt(args[1], 10) || 0;
        return await sendHome(sock, msg, extra, categories, ordered, page);
      }

      if (sub === 'home' || sub === 'menu' || !sub) {
        return await sendHome(sock, msg, extra, categories, ordered, 0);
      }

      if (sub === 'all' || sub === 'full') {
        return await sock.sendMessage(extra.from, {
          text: fullText(extra, commands, categories, ordered),
        }, { quoted: msg });
      }

      if (categories[sub] || sub === 'games') {
        return await sendCategory(sock, msg, extra, sub, categories);
      }

      return await extra.reply(
        `❌ Unknown category: *${sub}*\n\nTry ${config.prefix}menu to open the menu.`
      );
    } catch (error) {
      await extra.reply(`❌ Error: ${error.message}`);
    }
  },
};

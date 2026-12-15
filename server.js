'use strict';
// Game Night server: two-player and full-table games for the family. No dependencies: Node 20+ only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const GAMES = require('./games');
const Bots = require('./bots');

const PORT = Number(process.env.PORT || 8765);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
// Built-in players (comma separated) who can't be deleted, e.g. PLAYERS=Player1,Player2. Unset or blank means none:
// everyone adds themselves on the first screen.
const PLAYERS = (process.env.PLAYERS || '').split(',').map((s) => s.trim()).filter(Boolean);
const PUBLIC = path.join(__dirname, 'public');
const DB = path.join(DATA_DIR, 'games.json');
const CHAT_DB = path.join(DATA_DIR, 'chat.json');
const UPLOADS = path.join(DATA_DIR, 'uploads');
const GIPHY_API_KEY = process.env.GIPHY_API_KEY || '';
const MAX_UPLOAD = 15 * 1024 * 1024;
const MAX_MESSAGES = 5000;
// The computer opponent. It isn't a user: it never shows up in chat or the people list, and its
// results are kept apart from the standings between real people.
const BOT = process.env.BOT_NAME || 'Claude';
const BOT_DELAY = Number(process.env.BOT_DELAY ?? 1000); // ms before the bot answers, so your own move lands first
// A bigger table can have several computer players: Claude, Claude 2, Claude 3...
const MAX_SEATS = 8;
// Claude's seats used to be named Claude, Claude 2... (games started before the roster keep them).
const LEGACY_SEATS = Array.from({ length: MAX_SEATS - 1 }, (_, i) => (i ? `${BOT} ${i + 1}` : BOT));
// Now each Claude at a table gets a name drawn at random from this roster of old-West names.
// A person who was already a player under one of these names keeps it; that name is just never drawn.
const ROSTER = [
  'Wyatt', 'Doc', 'Jesse', 'Hank', 'Clay', 'Cody', 'Dusty', 'Colt', 'Boone', 'Virgil', 'Wade', 'Gus',
  'Earl', 'Buck', 'Ike', 'Walt', 'Jed', 'Silas', 'Amos', 'Josiah', 'Rhett', 'Bart', 'Cash', 'Tucker',
  'Annie', 'Belle', 'Dolly', 'Clementine', 'Ruby', 'Pearl', 'Hattie', 'Josie', 'Mae', 'Lottie', 'Sadie',
  'Cora', 'Etta', 'Opal', 'Daisy', 'Nell', 'Kitty', 'Lula', 'Birdie', 'Winnie', 'Della', 'Maggie',
];
const isPerson = (name) => users.some((u) => u.name === name); // users is loaded below, before any call
const isBot = (name) => LEGACY_SEATS.includes(name) || (ROSTER.includes(name) && !isPerson(name));
const rosterFree = () => ROSTER.filter((n) => !isPerson(n));
// k Claude names for a new table, none matching anyone already seated (or close to it).
function pickBotNames(k, taken) {
  const close = new Set(taken.map((t) => String(t).toLowerCase()));
  const pool = rosterFree().filter((n) => !close.has(n.toLowerCase()));
  for (let i = pool.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, k);
}
const botsIn = (players) => players.filter(isBot);
const humansIn = (players) => players.filter((p) => !isBot(p));
const IMAGE_TYPES = { 'image/gif': '.gif', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

fs.mkdirSync(DATA_DIR, { recursive: true });
let games = {};
try {
  games = JSON.parse(fs.readFileSync(DB, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
// Everyone who can play. The names in PLAYERS (if any) are always here and can't be deleted;
// friends added from the home screen are stored alongside them.
const USERS_DB = path.join(DATA_DIR, 'users.json');
// Names that only differ by spacing or punctuation (\"Jo Ann\" / \"jo-ann\") count as the same player.
const nameKey = (player) => `${player.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
let users = [];
try {
  users = JSON.parse(fs.readFileSync(USERS_DB, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
for (const name of [...PLAYERS].reverse()) if (!users.some((u) => u.name === name)) users.unshift({ name, core: true, added: Date.now() });
for (const u of users) u.core = PLAYERS.includes(u.name);
function saveUsers() {
  const tmp = USERS_DB + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(users));
  fs.renameSync(tmp, USERS_DB);
}
saveUsers();
const names = () => users.map((u) => u.name);
const NAME_OK = /^[\p{L}\p{N}][\p{L}\p{N} .'-]{0,19}$/u;

// Each player's look: card backs and background. Follows them from device to device.
const PREFS_DB = path.join(DATA_DIR, 'prefs.json');
let prefs = {};
try {
  prefs = JSON.parse(fs.readFileSync(PREFS_DB, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
const THEME_ID = /^[a-z0-9-]{1,24}$/;

// Mexican Train marker colors. Each player picks one (saved with their look). Starting colors for named players
// can be set with TRAIN_COLORS, e.g. TRAIN_COLORS=Player1=blue,Player2=brown.
const TRAIN_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'white', 'black', 'brown'];
const TRAIN_DEFAULTS = { [BOT]: 'orange' };
for (const pair of (process.env.TRAIN_COLORS || '').split(',')) {
  const [name, color] = pair.split('=').map((x) => (x || '').trim());
  if (name && color) TRAIN_DEFAULTS[name] = color.toLowerCase();
}
// The colors shown in one game. A color someone picked wins; a default that clashes with the
// other player's color moves to the first one nobody in the game is using.
function trainColors(players) {
  const out = {};
  const picked = players.filter((p) => TRAIN_COLORS.includes(prefs[p]?.train));
  for (const p of picked) out[p] = prefs[p].train;
  for (const p of players) {
    if (out[p]) continue;
    let c = TRAIN_DEFAULTS[p] || (isBot(p) ? 'orange' : 'green');
    if (Object.values(out).includes(c)) c = TRAIN_COLORS.find((x) => !Object.values(out).includes(x));
    out[p] = c;
  }
  return out;
}
const gameReply = (id, g, player) => {
  const engine = GAMES[g.type];
  // `at`/`now` (server clock) let the browser tell how long ago the last change happened, e.g. to time sounds.
  const reply = { id, version: g.version, name: engine.name, view: engine.view(g.state, player), at: g.updatedAt, now: Date.now(), by: g.lastBy || null };
  if (g.type === 'mexican-train') reply.trainColors = trainColors(g.state.players);
  if (engine.handCount) {
    // Tap-tap: { taps: { player: when they tapped their last one }, canTap: you're down to one and haven't tapped yet }
    reply.taps = { ...(g.taps || {}) };
    reply.tapNoun = engine.tapNoun || 'tile';
    reply.canTap = g.state.status === 'active' && engine.handCount(g.state, player) === 1 && !(g.taps && g.taps[player]);
  }
  return reply;
};

// Tap-tap is the table habit of tapping your last tile or card so the other player knows you're about to go out.
// A tap lasts while that player is down to one; it's cleared as soon as they hold more (a draw, a new round) or none.
// How many rounds have finished, plus one when the game is over. A change that bumps it ended a round.
const roundMark = (state) => (Array.isArray(state.history) ? state.history.length : 0) + (state.status === 'finished' ? 1 : 0);

function settleTaps(g) {
  const engine = GAMES[g.type];
  if (!engine.handCount) return;
  g.taps = g.taps || {};
  for (const p of Object.keys(g.taps)) if (g.state.status !== 'active' || engine.handCount(g.state, p) !== 1) delete g.taps[p];
  // Claude taps its last one too (every Claude at the table).
  if (g.state.status === 'active') for (const b of botsIn(g.state.players)) if (engine.handCount(g.state, b) === 1 && !g.taps[b]) g.taps[b] = Date.now();
}

// Win/loss record. Kept separately from games so deleting a finished game doesn't erase the result.
const RECORDS_DB = path.join(DATA_DIR, 'records.json');
let records = [];
try {
  records = JSON.parse(fs.readFileSync(RECORDS_DB, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
function saveRecords() {
  const tmp = RECORDS_DB + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(records));
  fs.renameSync(tmp, RECORDS_DB);
}
function recordIfFinished(g) {
  if (g.state.status !== 'finished' || g.unrecorded || GAMES[g.type].solo || g.state.players.length < 2 || records.some((r) => r.id === g.id)) return false; // solo games stay off the head-to-head board
  const engine = GAMES[g.type];
  const { scores, lowWins } = engine.finalScores(g.state);
  // Partnership games keep the teams, so a team win counts as a win for both partners rather than a tie.
  const teams = Array.isArray(g.state.teams) && g.state.teams.length ? g.state.teams : null;
  records.push({ id: g.id, type: g.type, name: engine.name, finishedAt: g.updatedAt || Date.now(), players: g.state.players, winners: g.state.winners, scores, lowWins, ...(teams ? { teams } : {}), ...(botsIn(g.state.players).length ? { bot: true, level: g.botLevel || 'hard' } : {}) });
  records.sort((a, b) => a.finishedAt - b.finishedAt);
  return true;
}
// Solo results (Sudoku's best times): one line per finished solo game whose engine reports a soloResult.
const SOLO_DB = path.join(DATA_DIR, 'solo.json');
let soloResults = [];
try { soloResults = JSON.parse(fs.readFileSync(SOLO_DB, 'utf8')); } catch { soloResults = []; }
function soloIfFinished(g) {
  const engine = GAMES[g.type];
  if (g.state.status !== 'finished' || !(engine.solo || (engine.raceType && g.state.players.length === 1)) || !engine.soloResult || !engine.soloResult(g.state) || soloResults.some((r) => r.id === g.id)) return;
  soloResults.push({ id: g.id, type: g.type, player: g.state.players[0], finishedAt: g.updatedAt || Date.now(), ...engine.soloResult(g.state) });
  const tmp = SOLO_DB + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(soloResults));
  fs.renameSync(tmp, SOLO_DB);
}
// Who won a result outright: one winner, or one whole team in a partnership game. Anything else is a tie.
function winnersOf(r) {
  if (r.winners.length === 1) return r.winners;
  if (r.teams && r.winners.length && r.teams.some((t) => r.winners.length === t.length && r.winners.every((w) => t.includes(w)))) return r.winners;
  return [];
}
const isBotRecord = (r) => r.players.some(isBot);
// Totals for a set of results: games played, wins per person, ties, per-game breakdown, current streak.
function tally(list, people) {
  const blank = () => Object.fromEntries(people.map((p) => [p, 0]));
  const overall = { played: list.length, wins: blank(), ties: 0 };
  const byType = {};
  for (const r of list) {
    // Against the computer, each skill level gets its own row.
    const LEVEL_NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
    const key = r.level ? `${r.type}:${r.level}` : r.type;
    const row = (byType[key] ||= { type: r.type, level: r.level, name: r.level ? `${r.name} (${LEVEL_NAME[r.level] || r.level})` : r.name, played: 0, wins: blank(), ties: 0 });
    for (const t of [overall, row]) {
      if (t === row) t.played++;
      const w = winnersOf(r);
      if (w.length) for (const p of w) t.wins[p] = (t.wins[p] || 0) + 1;
      else t.ties++;
    }
  }
  let streak = null;
  for (let i = list.length - 1; i >= 0; i--) {
    const all = winnersOf(list[i]);
    // A streak follows one person; with a team win, whichever of the people being compared was on it.
    const w = all.length === 1 ? all[0] : all.find((p) => people.includes(p) && (!streak || streak.player === p)) || null;
    if (!w || (streak && streak.player !== w)) break;
    streak = { player: w, count: (streak ? streak.count : 0) + 1 };
  }
  return { overall, games: Object.values(byType).sort((a, b) => a.name.localeCompare(b.name)), streak, recent: list.slice(-30).reverse() };
}
// What one person sees: everything they've played, head-to-head against each opponent, and everyone's standings.
function recordSummary(viewer) {
  const people = names();
  const all = records.filter((r) => r.players.includes(viewer));
  const mine = all.filter((r) => !isBotRecord(r)); // games with Claude at the table don't count toward the people standings
  const vs = {};
  // Every Claude seat counts as Claude here: a win by Claude 2 is a win for Claude.
  const asClaude = (r) => ({ ...r, winners: r.winners.map((p) => (isBot(p) ? BOT : p)), teams: r.teams ? r.teams.map((t) => t.map((p) => (isBot(p) ? BOT : p))) : r.teams });
  vs[BOT] = tally(all.filter(isBotRecord).map(asClaude).map((r) => (r.winners.length > 1 && new Set(r.winners).size === 1 ? { ...r, winners: [BOT] } : r)), [viewer, BOT]);
  for (const other of people) {
    if (other === viewer) continue;
    vs[other] = tally(mine.filter((r) => r.players.includes(other)), [viewer, other]);
  }
  const standings = people.map((name) => {
    const theirs = records.filter((r) => r.players.includes(name) && !isBotRecord(r));
    const wins = theirs.filter((r) => winnersOf(r).includes(name)).length;
    const ties = theirs.filter((r) => !winnersOf(r).length).length;
    return { name, played: theirs.length, wins, losses: theirs.length - wins - ties, ties };
  });
  return { players: people, ...tally(mine, people), vs, standings };
}

fs.mkdirSync(UPLOADS, { recursive: true });
let chat = [];
try {
  chat = JSON.parse(fs.readFileSync(CHAT_DB, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
for (const m of chat) if (!m.to && PLAYERS.length === 2 && PLAYERS.includes(m.from)) m.to = PLAYERS.find((p) => p !== m.from);
const between = (a, b) => (m) => (m.from === a && m.to === b) || (m.from === b && m.to === a);
function saveChat() {
  const tmp = CHAT_DB + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(chat));
  fs.renameSync(tmp, CHAT_DB);
}
// A message's picture is either something one of you uploaded or a GIF from Giphy's own CDN.
const allowedImage = (url) => /^\/uploads\/[a-f0-9]{16}\.(gif|png|jpg|webp)$/.test(url) || /^https:\/\/media\d*\.giphy\.com\/[\w\-./]+\.(gif|webp)(\?[\w=&\-.%]*)?$/.test(url);

function readBinary(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, `That file is too big. The limit is ${Math.round(limit / 1048576)} MB.`));
        req.resume();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function save() {
  const tmp = DB + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(games));
  fs.renameSync(tmp, DB);
}

// Games whose type has been taken out of the app (Rummy, Nov 2026) are dropped; their finished
// results stay in the record.
let dropped = 0;
for (const [id, g] of Object.entries(games)) if (!GAMES[g.type]) { console.log(`Dropping ${g.type} game ${id}: that game was removed.`); delete games[id]; dropped++; }

// The computer player used to be called "Bot". Rename it everywhere in games and results against it.
const LEGACY_BOTS = ['Bot'].filter((n) => n !== BOT && !names().includes(n));
function renameDeep(x, from) {
  const word = new RegExp(`\\b${from}\\b`, 'g');
  if (typeof x === 'string') return x === from ? BOT : x.replace(word, BOT);
  if (Array.isArray(x)) return x.map((v) => renameDeep(v, from));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k === from ? BOT : k, renameDeep(v, from)]));
  return x;
}
let renamed = 0;
for (const from of LEGACY_BOTS) {
  for (const g of Object.values(games)) if (g.bot && g.state.players.includes(from)) { g.state = renameDeep(g.state, from); renamed++; }
  records = records.map((r) => (r.bot && r.players.includes(from) ? (renamed++, renameDeep(r, from)) : r));
}
if (renamed) { save(); saveRecords(); console.log(`Renamed the computer player to ${BOT} in ${renamed} games and results.`); }
if (Object.values(games).some((g) => !g.bot && g.state.players.some(isBot))) console.error(`Warning: a person named ${BOT} is in some games; that name is now the computer player's.`);
if (dropped && !renamed) save();

// Pick up games that finished before the record existed.
if (Object.values(games).filter(recordIfFinished).length) saveRecords();



class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requirePlayer(name) {
  if (!names().includes(name)) throw new HttpError(400, 'Pick who you are first.');
  return name;
}
function requireGame(id, player) {
  const g = games[id];
  if (!g) throw new HttpError(404, 'That game no longer exists.');
  if (!g.state.players.includes(player)) throw new HttpError(403, "You're not in that game.");
  return g;
}
// Who the game is waiting on. Usually one player, but some games (Stratego's setup) wait on both at once.
const waitingOn = (engine, state) => (engine.waitingOn ? engine.waitingOn(state) : [engine.currentPlayer(state)].filter(Boolean));

function listing(g, player) {
  const engine = GAMES[g.type];
  const waiting = waitingOn(engine, g.state);
  return {
    id: g.id,
    type: g.type,
    name: engine.name,
    status: g.state.status,
    players: g.state.players,
    yourTurn: waiting.includes(player),
    // The latest change ended a round (or the game): the browser skips the turn chime so the
    // fanfare and the sad trombone aren't stepped on.
    roundEnded: g.endedVersion === g.version,
    turn: waiting.find((p) => p !== player) || waiting[0] || null,
    solo: !!engine.solo || (!!engine.raceType && g.state.players.length === 1),
    bot: !!g.bot,
    // Everyone else at the table is Claude: no turn chime (it answers within seconds).
    allBots: !!g.bot && humansIn(g.state.players).length === 1,
    botLevel: g.bot ? g.botLevel || 'hard' : undefined,
    summary: engine.summary(g.state),
    updatedAt: g.updatedAt,
  };
}

// The bot plays its whole turn (draw, melds, discard...) in one go, a moment after the human's move.
const botTimers = new Map();
function scheduleBot(id, delay = BOT_DELAY) {
  if (botTimers.has(id)) return;
  botTimers.set(id, setTimeout(() => {
    botTimers.delete(id);
    runBot(id);
  }, delay));
}
// One Claude seat plays its turn per run; if another Claude is up next, it goes a moment later so
// everyone can follow the table. (Spades' draft waits on several at once; they all pick in one go.)
function runBot(id) {
  const g = games[id];
  if (!g || !g.bot || g.state.status !== 'active') return;
  const engine = GAMES[g.type];
  const before = waitingOn(engine, g.state);
  const due = before.filter(isBot);
  if (!due.length) return;
  const mark = roundMark(g.state);
  let state = g.state;
  let steps = 0;
  let error = null;
  let by = null;
  const seats = engine.waitingOn && due.length > 1 ? due : due.slice(0, 1);
  for (const seat of seats) {
    const res = Bots.playTurn(g.type, engine, state, seat, g.botLevel || 'hard'); // games from before levels played at full strength
    if (res.error) { console.error(`${seat} in ${engine.name} game ${id}: ${res.error}`); error = res.error; }
    if (res.steps) { state = res.state; steps += res.steps; by = seat; }
  }
  if (!steps) return;
  g.state = state;
  g.lastBy = by;
  settleTaps(g);
  g.version++;
  if (roundMark(g.state) !== mark) g.endedVersion = g.version;
  g.updatedAt = Date.now();
  save();
  if (recordIfFinished(g)) saveRecords();
  soloIfFinished(g);
  if (!error && g.state.status === 'active' && waitingOn(engine, g.state).some(isBot)) scheduleBot(id, BOT_DELAY);
}
// After a restart, finish any turn the bot owed.
for (const g of Object.values(games)) if (g.bot) scheduleBot(g.id, 2000);

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 1e5) reject(new HttpError(413, 'Request too large.'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new HttpError(400, 'Bad JSON.'));
      }
    });
    req.on('error', reject);
  });
}

async function api(req, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // after "api"
  const q = url.searchParams;

  if (parts[0] === 'config' && req.method === 'GET') {
    return {
      players: names(),
      core: PLAYERS,
      games: Object.entries(GAMES).map(([type, g]) => ({ type, name: g.name, comingSoon: !!g.comingSoon, solo: !!g.solo, bot: !!Bots.BOTS[type], options: g.options || [], tapTap: !!g.handCount, min: g.minPlayers || (g.solo ? 1 : 2), max: g.maxPlayers || (g.solo ? 1 : 2), teamSizes: g.teamSizes || [], sizes: g.sizes || null })),
      bot: BOT,
      bots: [...LEGACY_SEATS, ...rosterFree()],
      gifSearch: !!GIPHY_API_KEY,
    };
  }

  // Is it a word? (Scrabble's word list.) Letters only, 2-15 of them.
  if (parts[0] === 'words' && parts.length === 2 && req.method === 'GET') {
    const w = decodeURIComponent(parts[1]).toLowerCase();
    if (!/^[a-z]{2,15}$/.test(w)) throw new HttpError(400, 'Letters only, 2 to 15 of them.');
    return { word: GAMES.scrabble.isWord(w) };
  }

  if (parts[0] === 'users') {
    if (req.method === 'POST' && parts.length === 1) {
      const body = await readBody(req);
      // Either an existing player adds someone (Settings, People), or a new person signs themselves up
      // from the "Who's holding this device?" page (`self: true`, no player yet).
      if (!body.self) requirePlayer(body.player);
      const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
      if (!NAME_OK.test(name)) throw new HttpError(400, 'Names can be up to 20 letters, numbers and spaces, starting with a letter or number.');
      if (users.some((u) => u.name.toLowerCase() === name.toLowerCase())) throw new HttpError(400, `${name} is already a player.`);
      if ([...LEGACY_SEATS, ...ROSTER].some((b) => b.toLowerCase() === name.toLowerCase())) throw new HttpError(400, `${name} is one of ${BOT}'s table names. Pick another.`);
      if (users.some((u) => nameKey(u.name) === nameKey(name))) throw new HttpError(400, `That name is too close to an existing player's. Try another.`);
      users.push({ name, core: false, added: Date.now(), addedBy: body.self ? name : body.player });
      saveUsers();
      return { players: names(), name };
    }
    if (req.method === 'DELETE' && parts.length === 2) {
      requirePlayer(q.get('player'));
      const name = decodeURIComponent(parts[1]);
      const user = users.find((u) => u.name === name);
      if (!user) throw new HttpError(404, `${name} isn't a player.`);
      if (user.core) throw new HttpError(400, `${name} is one of the original players and can't be deleted.`);
      // Take them out completely: their games, their chats and their results.
      users = users.filter((u) => u !== user);
      for (const [id, g] of Object.entries(games)) if (g.state.players.includes(name)) delete games[id];
      chat = chat.filter((m) => m.from !== name && m.to !== name);
      records = records.filter((r) => !r.players.includes(name));
      delete prefs[name];
      fs.writeFileSync(PREFS_DB + '.tmp', JSON.stringify(prefs));
      fs.renameSync(PREFS_DB + '.tmp', PREFS_DB);
      saveUsers();
      save();
      saveChat();
      saveRecords();
      return { players: names() };
    }
  }

  if (parts[0] === 'prefs' && parts.length === 1) {
    if (req.method === 'GET') return prefs[requirePlayer(q.get('player'))] || {};
    if (req.method === 'POST') {
      const body = await readBody(req);
      const player = requirePlayer(body.player);
      const next = { ...(prefs[player] || {}) };
      for (const key of ['deck', 'bg']) {
        if (body[key] === undefined) continue;
        if (typeof body[key] !== 'string' || !THEME_ID.test(body[key])) throw new HttpError(400, "That isn't one of the choices.");
        next[key] = body[key];
      }
      if (body.train !== undefined) {
        if (!TRAIN_COLORS.includes(body.train)) throw new HttpError(400, "That isn't one of the train colors.");
        next.train = body.train;
      }
      prefs[player] = next;
      // Bump their Mexican Train games so the other player's screen picks up the new color on its next check.
      if (body.train !== undefined) {
        for (const g of Object.values(games)) if (g.type === 'mexican-train' && g.state.players.includes(player)) g.version++;
        save();
      }
      const tmp = PREFS_DB + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(prefs));
      fs.renameSync(tmp, PREFS_DB);
      return next;
    }
  }

  // Solo results for one player and game type, newest first: GET /api/solo?player=X&type=sudoku
  if (parts[0] === 'solo' && req.method === 'GET') {
    const player = q.get('player');
    const type = q.get('type');
    return { results: soloResults.filter((r) => r.player === player && (!type || r.type === type)).slice().reverse() };
  }

  if (parts[0] === 'records') {
    if (req.method === 'GET' && parts.length === 1) {
      return recordSummary(requirePlayer(q.get('player')));
    }
    if (req.method === 'DELETE' && parts.length === 2) {
      const viewer = requirePlayer(q.get('player'));
      const before = records.length;
      records = records.filter((r) => r.id !== parts[1]);
      if (records.length === before) throw new HttpError(404, "That result isn't in the record.");
      saveRecords();
      if (games[parts[1]]) {
        games[parts[1]].unrecorded = true; // so a restart doesn't put it back
        save();
      }
      return recordSummary(viewer);
    }
  }

  // Chats are private between two people. Without a "with", it means the only other player, if there's just one.
  const partner = (player, other) => {
    if (other) {
      if (!names().includes(other) || other === player) throw new HttpError(400, 'Pick who to chat with.');
      return other;
    }
    const others = names().filter((p) => p !== player);
    if (others.length !== 1) throw new HttpError(400, 'Pick who to chat with.');
    return others[0];
  };
  if (parts[0] === 'chat' && parts[1] === 'threads' && req.method === 'GET') {
    // For unread counts: for each person, the ids of the latest messages they sent you.
    const player = requirePlayer(q.get('player'));
    const threads = {};
    for (const other of names()) {
      if (other === player) continue;
      const convo = chat.filter(between(player, other));
      threads[other] = { latest: convo.length ? convo[convo.length - 1].id : 0, fromThem: convo.filter((m) => m.from === other).slice(-200).map((m) => m.id) };
    }
    return { threads };
  }
  if (parts[0] === 'chat' && parts.length === 1) {
    if (req.method === 'GET') {
      const player = requirePlayer(q.get('player'));
      const other = partner(player, q.get('with'));
      const after = Number(q.get('after')) || 0;
      const convo = chat.filter(between(player, other));
      return { with: other, messages: convo.filter((m) => m.id > after).slice(-300), latest: convo.length ? convo[convo.length - 1].id : 0 };
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const player = requirePlayer(body.player);
      const to = partner(player, body.to);
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
      const image = typeof body.image === 'string' ? body.image : '';
      if (image && !allowedImage(image)) throw new HttpError(400, "That picture can't be sent.");
      if (!text && !image) throw new HttpError(400, 'Type a message or pick a GIF first.');
      const msg = { id: (chat.length ? chat[chat.length - 1].id : 0) + 1, from: player, to, text, image, at: Date.now() };
      chat.push(msg);
      if (chat.length > MAX_MESSAGES) chat = chat.slice(-MAX_MESSAGES);
      saveChat();
      return msg;
    }
  }

  if (parts[0] === 'upload' && req.method === 'POST') {
    requirePlayer(q.get('player'));
    const ext = IMAGE_TYPES[(req.headers['content-type'] || '').split(';')[0]];
    if (!ext) throw new HttpError(400, 'Only GIF, PNG, JPEG and WebP pictures can be sent.');
    const buf = await readBinary(req, MAX_UPLOAD);
    if (!buf.length) throw new HttpError(400, 'That file is empty.');
    const name = crypto.randomBytes(8).toString('hex') + ext;
    fs.writeFileSync(path.join(UPLOADS, name), buf);
    return { url: `/uploads/${name}` };
  }

  if (parts[0] === 'gifs' && req.method === 'GET') {
    requirePlayer(q.get('player'));
    if (!GIPHY_API_KEY) throw new HttpError(404, 'GIF search is off. Add a GIPHY_API_KEY to turn it on.');
    const term = (q.get('q') || '').trim().slice(0, 80);
    const endpoint = term ? `search?q=${encodeURIComponent(term)}&` : 'trending?';
    let data;
    try {
      const r = await fetch(`https://api.giphy.com/v1/gifs/${endpoint}api_key=${encodeURIComponent(GIPHY_API_KEY)}&limit=24&rating=pg-13`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`Giphy answered ${r.status}`);
      data = await r.json();
    } catch (e) {
      console.error(`GIF search failed: ${e.message}`);
      throw new HttpError(502, "GIF search isn't answering. Check the API key and the server's internet connection.");
    }
    return {
      gifs: (data.data || []).map((g) => ({ preview: g.images?.fixed_height_small?.url || g.images?.fixed_height?.url, url: g.images?.fixed_height?.url || g.images?.original?.url, title: g.title || 'GIF' })).filter((g) => g.url && g.preview),
    };
  }

  if (parts[0] === 'games' && parts.length === 1) {
    if (req.method === 'GET') {
      const player = requirePlayer(q.get('player'));
      return Object.values(games)
        .filter((g) => g.state.players.includes(player))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((g) => listing(g, player));
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const player = requirePlayer(body.player);
      const engine = GAMES[body.type];
      if (!engine || engine.comingSoon) throw new HttpError(400, "That game isn't available yet.");
      // Seats: you, then the people you picked in order, then however many Claudes. The older
      // single `opponent` still works (a person, or Claude). Without either, it means the only other player.
      let seats = [player];
      // Solitaire and Sudoku: asked for with nobody else, they're the solo game as before.
      const alone = engine.raceType && !Array.isArray(body.opponents) && !body.opponent && !body.claudes;
      if (!engine.solo && !alone) {
        const others = names().filter((p) => p !== player);
        let people = Array.isArray(body.opponents) ? body.opponents : null;
        let claudes = Number.isInteger(body.claudes) ? body.claudes : 0;
        if (!people) {
          const opponent = body.opponent || (others.length === 1 && !claudes ? others[0] : null);
          if (opponent === BOT) { people = []; claudes = Math.max(1, claudes); } else people = opponent ? [opponent] : [];
        }
        for (const o of people) if (!others.includes(o)) throw new HttpError(400, isBot(o) ? 'Add Claude with the Claude count, not by name.' : `${o} isn't a player.`);
        if (new Set(people).size !== people.length) throw new HttpError(400, 'Someone is picked twice.');
        if (claudes < 0 || claudes > LEGACY_SEATS.length) throw new HttpError(400, 'That many Claudes won\'t fit at the table.');
        if (claudes) {
          if (!Bots.BOTS[body.type]) throw new HttpError(400, `${BOT} doesn't play ${engine.name} yet.`);
          if (body.level !== undefined && !Bots.LEVELS.includes(body.level)) throw new HttpError(400, 'Pick easy, medium or hard.');
        }
        seats = [player, ...people, ...pickBotNames(claudes, [player, ...people])];
        const min = engine.minPlayers || 2;
        const max = engine.maxPlayers || 2;
        if (seats.length < min || seats.length > max) throw new HttpError(400, seats.length < 2 ? 'Pick who to play against.' : `${engine.name} is for ${min === max ? min : `${min} to ${max}`} players. You picked ${seats.length}.`);
        if (engine.sizes && !engine.sizes.includes(seats.length)) throw new HttpError(400, `${engine.name} is played with ${engine.sizes.slice(0, -1).join(', ')} or ${engine.sizes.slice(-1)} players, not ${seats.length}.`);
        // Partnership games seat partners across the table: your partner goes halfway round from you.
        if (body.partner !== undefined && body.partner !== null && (engine.teamSizes || []).includes(seats.length)) {
          const partner = body.partner === BOT ? seats.find(isBot) : body.partner;
          const at = seats.indexOf(partner);
          if (at < 1) throw new HttpError(400, `${body.partner} isn't at this table.`);
          const half = seats.length / 2;
          [seats[at], seats[half]] = [seats[half], seats[at]];
        }
      }
      const id = crypto.randomBytes(6).toString('hex');
      // House rules: only the options this game offers. Switches are on/off; a choice (Office Trivia's
      // number of questions) must be one of its listed values, or it takes the default.
      const rules = {};
      // A switch left out of the request takes its default (Mexican Train's first-turn train is on by default).
      for (const o of engine.options || []) {
        const asked = body.rules && typeof body.rules === 'object' ? body.rules[o.id] : undefined;
        if (Array.isArray(o.choices)) rules[o.id] = o.choices.includes(asked) ? asked : o.default;
        else if (asked === true || (asked === undefined && o.default)) rules[o.id] = true;
      }
      const g = { id, type: body.type, version: 1, createdAt: Date.now(), updatedAt: Date.now(), state: engine.create(seats, { creator: player, rules, bots: seats.filter(isBot) }) };
      if (seats.some(isBot)) { g.bot = true; g.botLevel = body.level || 'medium'; }
      games[id] = g;
      save();
      if (g.bot) scheduleBot(id);
      return { id };
    }
  }

  if (parts[0] === 'games' && parts.length >= 2) {
    const id = parts[1];
    if (req.method === 'GET' && parts.length === 2) {
      const player = requirePlayer(q.get('player'));
      const g = requireGame(id, player);
      if (Number(q.get('since')) === g.version) return { unchanged: true };
      return gameReply(id, g, player);
    }
    if (req.method === 'DELETE' && parts.length === 2) {
      requireGame(id, requirePlayer(q.get('player')));
      delete games[id];
      save();
      return { ok: true };
    }
    if (req.method === 'POST' && parts[2] === 'tap') {
      const body = await readBody(req);
      const player = requirePlayer(body.player);
      const g = requireGame(id, player);
      const engine = GAMES[g.type];
      if (!engine.handCount) throw new HttpError(400, `There's no tap-tap in ${engine.name}.`);
      if (g.state.status !== 'active') throw new HttpError(400, 'The game is over.');
      const noun = engine.tapNoun || 'tile';
      if (engine.handCount(g.state, player) !== 1) throw new HttpError(400, `You can only tap-tap when you're down to your last ${noun}.`);
      g.taps = g.taps || {};
      if (!g.taps[player]) {
        g.taps[player] = Date.now();
        g.version++;
        save();
      }
      return gameReply(id, g, player);
    }
    if (req.method === 'POST' && parts[2] === 'move') {
      const body = await readBody(req);
      const player = requirePlayer(body.player);
      const g = requireGame(id, player);
      const engine = GAMES[g.type];
      const draft = structuredClone(g.state); // a rejected move must not leave half-applied state
      try {
        engine.move(draft, player, body.action || {});
      } catch (e) {
        throw new HttpError(400, e.message);
      }
      const mark = roundMark(g.state);
      g.state = draft;
      g.lastBy = player;
      settleTaps(g);
      g.version++;
      if (roundMark(g.state) !== mark) g.endedVersion = g.version;
      g.updatedAt = Date.now();
      save();
      if (recordIfFinished(g)) saveRecords();
  soloIfFinished(g);
      if (g.bot) scheduleBot(id);
      return gameReply(id, g, player);
    }
  }
  throw new HttpError(404, 'Not found.');
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };

function serveStatic(res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return send(res, 400, { error: 'Bad request.' });
  }
  const upload = decoded.startsWith('/uploads/');
  const base = upload ? UPLOADS : PUBLIC;
  const rel = decoded === '/' ? 'index.html' : decoded.replace(upload ? /^\/uploads\/+/ : /^\/+/, '');
  const file = path.resolve(base, rel);
  if (file !== base && !file.startsWith(base + path.sep)) return send(res, 403, { error: 'Forbidden.' });
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, { error: 'Not found.' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': upload ? 'max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(buf);
  });
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    return send(res, 400, { error: 'Bad request.' });
  }
  if (!url.pathname.startsWith('/api/')) return serveStatic(res, url.pathname);
  try {
    send(res, 200, await api(req, url));
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    send(res, e.status || 500, { error: e instanceof HttpError ? e.message : 'Something broke on the server. Check the container logs.' });
  }
});

server.listen(PORT, () => {
  console.log(`Game Night is up on port ${PORT}. Players: ${names().join(', ')}`);
});

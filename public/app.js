'use strict';
// App shell: who you are, the list of games, routing, and polling. Each game draws itself via GameUI[type].
window.GameUI = {};
window.GameNight = (() => {
  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const store = {
    get: (k, d = null) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let config = null;
  let me = store.get('gn-me');
  let current = null; // { id, version, data } for the open game
  let busy = false;
  let toastTimer;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.hidden = true), 4500);
  }

  async function api(method, url, body) {
    let res;
    try {
      res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new Error("Can't reach the server. Check that you're on the same network as the Game Night computer.");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Server error (${res.status}).`);
    return data;
  }

  const route = () => {
    const h = location.hash;
    const m = h.match(/^#\/game\/([a-f0-9]+)/);
    if (m) return { page: 'game', id: m[1] };
    if (h.startsWith('#/chat')) return { page: 'chat' };
    const n = h.match(/^#\/new\/([a-z0-9-]+)/);
    if (n) return { page: 'setup', type: n[1] };
    if (h.startsWith('#/new')) return { page: 'new' };
    if (h.startsWith('#/record')) return { page: 'record' };
    if (h.startsWith('#/settings')) return { page: 'settings' };
    return { page: 'lobby' };
  };

  function ago(ts) {
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    if (m < 1440) return `${Math.round(m / 60)} hr ago`;
    return `${Math.round(m / 1440)} d ago`;
  }

  const nav = document.getElementById('nav');
  const tabs = document.getElementById('tabs');
  // Who you're playing (and chatting) with. Remembered per device; defaults to one of the original players.
  const others = () => (config ? config.players.filter((p) => p !== me) : []);
  function opponent() {
    const o = others();
    const saved = store.get(`gn-opp-${me}`);
    if (o.includes(saved)) return saved;
    return o.find((p) => (config.core || []).includes(p)) || o[0] || null;
  }
  // Who you can start a game against: everyone else, plus the computer player. Chat stays people only.
  const bot = () => (config && config.bot) || null;
  const rivals = () => [...others(), ...(bot() ? [bot()] : [])];
  function rival() {
    const r = rivals();
    const saved = store.get(`gn-opp-${me}`);
    if (r.includes(saved)) return saved;
    return opponent() || r[0] || null;
  }
  // Every computer seat: Claude, Claude 2, Claude 3...
  const botSeats = () => (config && (config.bots || (config.bot ? [config.bot] : []))) || [];
  const isBot = (p) => botSeats().includes(p);
  const label = (p) => (isBot(p) ? `🤖 ${p}` : p);
  // Who's at the next table you start: people you've picked (in the order you picked them), how many
  // Claudes, and who your partner is in a partnership game. Remembered per device. Before tables had
  // more than two seats this was a single opponent ("gn-opp-"); that carries over.
  function table() {
    const saved = store.get(`gn-table-${me}`);
    const o = others();
    if (saved && Array.isArray(saved.people)) {
      const people = saved.people.filter((p) => o.includes(p));
      return { people, claudes: Math.max(0, Math.min(7, saved.claudes | 0)), partner: saved.partner || null };
    }
    const r = rival();
    if (r && r === bot()) return { people: [], claudes: 1, partner: null };
    return { people: r ? [r] : [], claudes: 0, partner: null };
  }
  const setTable = (t) => store.set(`gn-table-${me}`, t);
  // The seats a new game would have, in order (you first), and who you'd partner with if it's a team game.
  const tableSeats = (t = table()) => [me, ...t.people, ...botSeats().slice(0, t.claudes)];
  function partnerFor(t, seats) {
    const pick = t.partner === 'claude' ? seats.find(isBot) : t.partner;
    return seats.includes(pick) && pick !== me ? pick : seats[seats.length / 2];
  }
  // How hard Claude plays, picked on the home screen and remembered per device.
  const LEVELS = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
  const LEVEL_NAME = Object.fromEntries(LEVELS);
  // House rules, picked on the home screen and remembered per device: { [gameType]: { [optionId]: true/false } }.
  // A switch you've never touched uses the game's default. They're locked into a game when it starts.
  const houseRules = () => store.get(`gn-rules-${me}`, {});
  const level = () => { const l = store.get(`gn-level-${me}`, 'medium'); return LEVEL_NAME[l] ? l : 'medium'; };
  // Unread chat, per person. Before chats were per person there was one read marker; it carries over to
  // the conversation between the two original players.
  const readKey = (w) => `gn-read-${me}-${w}`;
  const lastRead = (w) => store.get(readKey(w), (config.core || []).includes(w) && (config.core || []).includes(me) ? store.get(`gn-read-${me}`, 0) : 0);
  let unreadBy = {};
  function markRead(w, latest) {
    if (latest > lastRead(w)) store.set(readKey(w), latest);
    if (unreadBy[w]) { unreadBy[w] = 0; showUnread(Object.values(unreadBy).reduce((a, b) => a + b, 0)); }
  }
  function showUnread(n) {
    for (const badge of [document.getElementById('unread'), document.getElementById('unread-tab')]) {
      if (!badge) continue;
      badge.textContent = n ? (n > 99 ? '99+' : n) : '';
      badge.hidden = !n;
    }
    document.title = n ? `(${n}) Game Night` : 'Game Night';
  }
  async function checkUnread() {
    const { threads } = await api('GET', `/api/chat/threads?player=${encodeURIComponent(me)}`);
    unreadBy = {};
    for (const [w, t] of Object.entries(threads)) unreadBy[w] = t.fromThem.filter((id) => id > lastRead(w)).length;
    showUnread(Object.values(unreadBy).reduce((a, b) => a + b, 0));
  }
  const chatCtx = {
    get me() { return me; },
    get config() { return config; },
    esc, store, toast, markRead, others, opponent,
    unread: () => unreadBy,
    api: (...a) => api(...a),
  };

  // Look: card backs and background, per player. Cached on the device so it applies before the server answers.
  const T = window.GameNightThemes;
  const DEFAULT_LOOK = { deck: 'turtle', bg: 'turtle-cove' }; // until someone picks their own
  const lookKey = () => `gn-look-${me}`;
  let look = {};
  function applyLook(next) {
    look = { ...DEFAULT_LOOK, ...next };
    if (!T.decks.some((d) => d.id === look.deck)) look.deck = DEFAULT_LOOK.deck;
    if (!T.backgrounds.some((b) => b.id === look.bg)) look.bg = DEFAULT_LOOK.bg;
    document.body.dataset.deck = look.deck;
    document.body.dataset.bg = look.bg;
    const cloth = getComputedStyle(document.body).getPropertyValue('--cloth').trim();
    if (cloth) document.querySelector('meta[name=theme-color]').content = cloth;
  }
  let lookLoadedFor = null;
  async function loadLook() {
    if (lookLoadedFor === me) return;
    lookLoadedFor = me;
    applyLook(store.get(lookKey(), {}));
    try {
      const saved = await api('GET', `/api/prefs?player=${encodeURIComponent(me)}`);
      if (saved.deck || saved.bg) { store.set(lookKey(), saved); applyLook(saved); }
    } catch {}
  }
  async function setLook(change) {
    applyLook({ ...look, ...change });
    store.set(lookKey(), look);
    try { await api('POST', '/api/prefs', { player: me, ...change }); } catch (e) { toast(`Saved on this device only. ${e.message}`); }
  }

  // Turn chime: three soft notes made with Web Audio, so there's no sound file to ship.
  // Browsers only allow sound after you've touched the page, so the audio is set up on the first tap or key press.
  let audio = null;
  const soundOn = () => store.get('gn-sound', true);
  // iPhones are strict here: only a finished tap (touchend, click) counts as permission, the audio has to
  // actually play something during that tap, and it gets "interrupted" whenever the phone locks or you
  // switch apps. So every tap re-wakes it, not just the first one.
  // Browsers won't let a page make sound until you've tapped it, so say so instead of failing silently.
  const soundHint = document.createElement('button');
  soundHint.id = 'sound-hint';
  soundHint.hidden = true;
  soundHint.textContent = 'Tap to turn on the chime';
  soundHint.setAttribute('aria-label', 'Tap anywhere to turn on the turn chime');
  nav.querySelector('.nav-chat').before(soundHint); // sits in the top bar, between All games and Chat
  function updateSoundHint() {
    soundHint.hidden = !(me && soundOn() && !(audio && audio.state === 'running'));
  }
  function unlockAudio() {
    try {
      if (!audio) {
        audio = new (window.AudioContext || window.webkitAudioContext)();
        audio.onstatechange = updateSoundHint;
      }
      window.__gnAudio = audio;
      if (audio.state !== 'running') audio.resume().then(updateSoundHint, () => {});
      const blip = audio.createBufferSource(); // one silent sample, to satisfy Safari
      blip.buffer = audio.createBuffer(1, 1, 22050);
      blip.connect(audio.destination);
      blip.start(0);
    } catch {}
  }
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, unlockAudio, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && audio && audio.state !== 'running') audio.resume().catch(() => {}); });
  // Turn sounds, all made with Web Audio. Picked on the home screen and remembered per device and player.
  const CHIMES = [['chime', 'Chime'], ['bell', "Ship's bell"], ['steel', 'Steel drum'], ['marimba', 'Marimba'], ['whistle', 'Train whistle']];
  const chimeName = () => { const c = store.get(`gn-chime-${me}`, 'chime'); return CHIMES.some(([id]) => id === c) ? c : 'chime'; };
  // One note: a set of [frequency multiple, level] partials under a shared envelope.
  function note(freq, t, { partials = [[1, 1]], type = 'sine', peak = 0.28, attack = 0.015, decay = 0.9 }) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    gain.connect(audio.destination);
    for (const [mult, level] of partials) {
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq * mult;
      g.gain.value = level;
      osc.connect(g).connect(gain);
      osc.start(t);
      osc.stop(t + decay + 0.1);
    }
  }
  const SOUND = {
    // The original: three soft rising notes.
    chime: (t) => [[659.25, 0], [880, 0.15], [1318.51, 0.3]].forEach(([f, d]) => note(f, t + d, { partials: [[1, 1], [2, 0.25]] })),
    // Two strikes of a brass bell (bells ring with uneven overtones), like a ship's bell.
    bell: (t) => [0, 0.42].forEach((d) => note(523.25, t + d, { partials: [[1, 1], [2.0, 0.5], [2.76, 0.35], [5.4, 0.2], [0.5, 0.3]], peak: 0.22, attack: 0.004, decay: 2.2 })),
    // Island steel pan: a quick three-note figure.
    steel: (t) => [[587.33, 0], [783.99, 0.13], [987.77, 0.26], [783.99, 0.42]].forEach(([f, d]) => note(f, t + d, { partials: [[1, 1], [2, 0.45], [3, 0.15], [4.02, 0.12]], peak: 0.24, attack: 0.006, decay: 0.7 })),
    // Woody marimba: short, round notes.
    marimba: (t) => [[523.25, 0], [659.25, 0.1], [783.99, 0.2], [1046.5, 0.3]].forEach(([f, d]) => note(f, t + d, { partials: [[1, 1], [4, 0.12], [10, 0.04]], peak: 0.32, attack: 0.003, decay: 0.45 })),
    // Two-tone train whistle: a soft chord that swells and fades, twice.
    whistle: (t) => [[0, 0.55], [0.7, 0.9]].forEach(([d, len]) => [554.37, 659.25, 830.61].forEach((f) => note(f, t + d, { type: 'triangle', partials: [[1, 1], [2, 0.12]], peak: 0.11, attack: 0.12, decay: len }))),
  };
  function chime(force, which) {
    if (!force && !soundOn()) return false;
    unlockAudio();
    if (!audio || audio.state !== 'running') return false;
    (SOUND[which || chimeName()] || SOUND.chime)(audio.currentTime + 0.03);
    window.__chimes = (window.__chimes || 0) + 1;
    return true;
  }
  // Victory fanfares (original tunes), brassy: a filtered sawtooth with a little vibrato.
  function brass(freq, t, dur, peak = 0.16) {
    const out = audio.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(peak, t + 0.03);
    out.gain.setValueAtTime(peak, t + Math.max(0.04, dur - 0.08));
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    const lp = audio.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 2, t);
    lp.frequency.exponentialRampToValueAtTime(freq * 6, t + 0.06);
    lp.Q.value = 1.2;
    lp.connect(out).connect(audio.destination);
    const vib = audio.createOscillator();
    const vibAmt = audio.createGain();
    vib.frequency.value = 5.5;
    vibAmt.gain.value = dur > 0.4 ? freq * 0.006 : 0;
    vib.connect(vibAmt);
    for (const [type, mult, level] of [['sawtooth', 1, 0.6], ['square', 1.003, 0.25], ['triangle', 0.5, 0.5]]) {
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq * mult;
      vibAmt.connect(osc.frequency);
      g.gain.value = level;
      osc.connect(g).connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.3);
    }
    vib.start(t);
    vib.stop(t + dur + 0.3);
  }
  const N = { G3: 196, C4: 261.63, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, C6: 1046.5 };
  const FANFARE = {
    // Round won: a quick rising call and a held chord.
    round: [[0, 'G4', 0.12], [0.13, 'C5', 0.12], [0.26, 'E5', 0.12], [0.39, 'G5', 0.7], [0.39, 'E5', 0.7, 0.08], [0.39, 'C5', 0.7, 0.08]],
    // Game won: a longer tune that climbs, steps back, and lands on a big chord with a sparkle.
    game: [
      [0, 'C5', 0.14], [0.15, 'C5', 0.14], [0.3, 'C5', 0.14], [0.45, 'G5', 0.55],
      [1.05, 'F5', 0.14], [1.2, 'E5', 0.14], [1.35, 'D5', 0.14], [1.5, 'C6', 0.55],
      [2.1, 'G5', 0.2], [2.3, 'A5', 0.2], [2.5, 'G5', 0.2], [2.7, 'E5', 0.2], [2.9, 'F5', 0.2], [3.1, 'D5', 0.2],
      [3.35, 'C6', 1.4], [3.35, 'G5', 1.4, 0.09], [3.35, 'E5', 1.4, 0.09], [3.35, 'C5', 1.4, 0.09], [3.35, 'C4', 1.4, 0.1],
      // bass under it
      [0, 'C4', 0.9, 0.07], [1.05, 'F4', 0.4, 0.07], [1.5, 'G3', 0.55, 0.07], [2.1, 'C4', 0.6, 0.06], [2.7, 'F4', 0.6, 0.06],
    ],
  };
  function fanfare(kind) {
    if (!soundOn()) return false;
    unlockAudio();
    if (!audio || audio.state !== 'running') return false;
    const t0 = audio.currentTime + 0.05;
    for (const [d, n, dur, peak] of FANFARE[kind]) brass(N[n], t0 + d, dur, peak);
    if (kind === 'game') [0, 0.08, 0.16, 0.24, 0.32].forEach((d, i) => note(N.C6 * [2, 2.5, 3, 4, 5][i], t0 + 3.4 + d, { partials: [[1, 1]], peak: 0.06, attack: 0.003, decay: 0.6 }));
    window.__fanfares = (window.__fanfares || 0) + 1;
    return true;
  }
  // Sad trombone for whoever lost: wah, wah, wah, waaaah. A brassy voice with a plunger-mute "wah"
  // on each note, every note sagging flat, the last one held with a wobble.
  function trombone(freq, t, dur, { sag = 0.97, wobble = 0, slide = 1, peak = 0.2 } = {}) {
    const out = audio.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(peak, t + 0.05);
    out.gain.setValueAtTime(peak, t + dur * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    const wah = audio.createBiquadFilter();
    wah.type = 'lowpass';
    wah.Q.value = 6;
    wah.frequency.setValueAtTime(260, t);
    wah.frequency.exponentialRampToValueAtTime(1500, t + Math.min(0.18, dur * 0.4));
    wah.frequency.exponentialRampToValueAtTime(550, t + dur);
    wah.connect(out).connect(audio.destination);
    let lfo = null;
    let depth = null;
    if (wobble) {
      lfo = audio.createOscillator();
      depth = audio.createGain();
      lfo.frequency.setValueAtTime(4.2, t);
      lfo.frequency.linearRampToValueAtTime(6.5, t + dur);
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(freq * wobble, t + dur * 0.6);
      lfo.connect(depth);
      lfo.start(t);
      lfo.stop(t + dur + 0.2);
    }
    for (const [type, mult, level] of [['sawtooth', 1, 0.7], ['square', 0.998, 0.3], ['sine', 0.5, 0.35]]) {
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * mult * 1.02, t); // starts a hair sharp
      osc.frequency.exponentialRampToValueAtTime(freq * mult * sag, t + Math.min(0.35, dur));
      if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * mult * sag * slide, t + dur);
      if (depth) depth.connect(osc.frequency);
      g.gain.value = level;
      osc.connect(g).connect(wah);
      osc.start(t);
      osc.stop(t + dur + 0.2);
    }
  }
  const SAD = {
    // Lost the round: the classic four-note droop.
    round: { len: 2.9, notes: [[0, 233.08, 0.4], [0.45, 220, 0.4], [0.9, 207.65, 0.4], [1.35, 196, 1.5, { wobble: 0.025, sag: 0.985 }]] },
    // Lost the game: slower, lower, and the last note gives up and slides off the bottom.
    game: { len: 4.9, notes: [[0, 174.61, 0.62], [0.72, 164.81, 0.62], [1.44, 155.56, 0.62], [2.16, 146.83, 2.6, { wobble: 0.035, sag: 0.985, slide: 0.66, peak: 0.24 }]] },
  };
  function sadTrombone(kind) {
    if (!soundOn()) return false;
    unlockAudio();
    if (!audio || audio.state !== 'running') return false;
    const t0 = audio.currentTime + 0.05;
    for (const [d, f, dur, opts] of SAD[kind].notes) trombone(f, t0 + d, dur, opts);
    window.__trombones = (window.__trombones || 0) + 1;
    return true;
  }
  // The winner's fanfare plays on their phone as soon as it sees the result, which is up to one 4-second poll
  // after it happened. The loser's trombone waits until that fanfare has surely finished, so in the same room
  // you hear both, winner first. Against Claude there's no fanfare to wait for, so it's just a short pause.
  const FANFARE_LEN = { round: 1.2, game: 4.9 };
  // If the winner made the move that ended it, their phone played the fanfare on the spot, so only wait it out.
  function sadLater(kind, data, winner) {
    const elapsed = typeof data.now === 'number' && typeof data.at === 'number' ? data.now - data.at : Infinity;
    const vsBot = (data.view.players || []).filter((p) => p !== me).every(isBot);
    const heardAt = data.by && data.by === winner ? 0 : 4000;
    let wait = 2500;
    if (vsBot) wait = 1200;
    else if (elapsed < 15000) wait = Math.max(1500, heardAt + FANFARE_LEN[kind] * 1000 + 800 - elapsed);
    setTimeout(() => sadTrombone(kind), wait);
  }

  // Who won each finished round/hand, from the game's history. Low score wins in Five Crowns, Mexican Train
  // and Phase 10; high score in Hand and Foot and Spades. A tie isn't a win. Cribbage hands aren't won.
  const LOW_WINS = new Set(['five-crowns', 'mexican-train', 'phase-10', 'hearts']);
  function roundWinners(v) {
    if (!Array.isArray(v.history) || v.type === 'cribbage') return [];
    return v.history.map((h) => {
      const pts = Object.entries(h.results || {}).map(([p, r]) => [p, r && r.points]).filter(([, x]) => typeof x === 'number');
      if (!pts.length) return [];
      const best = LOW_WINS.has(v.type) ? Math.min(...pts.map(([, x]) => x)) : Math.max(...pts.map(([, x]) => x));
      const top = pts.filter(([, x]) => x === best).map(([p]) => p);
      return oneSide(top, v) ? top : [];
    });
  }
  // A win belongs to one player, or one whole partnership (partners score the same). Anything else is a tie.
  function oneSide(w, v) {
    if (w.length === 1) return true;
    const teams = Array.isArray(v.teams) ? v.teams : null;
    return !!(teams && w.length && teams.some((t) => t.length === w.length && w.every((x) => t.includes(x))));
  }
  // Plays the round or game fanfare once per device for the winner, and the sad trombone for the loser. The first time a device sees a game
  // it just notes where things stand, so opening an old game doesn't set it off.
  function celebrate(data) {
    const v = data.view;
    if (!v || !v.players || !v.players.includes(me)) return;
    const key = `gn-cele-${me}-${data.id}`;
    const rec = store.get(key);
    const rounds = roundWinners(v);
    const finished = v.status === 'finished';
    store.set(key, { rounds: rounds.length, game: finished });
    if (!rec) return;
    if (finished && !rec.game) {
      const w = v.winners || [];
      if (oneSide(w, v) && w.includes(me)) fanfare('game');
      else if (oneSide(w, v) && v.players.length > 1) sadLater('game', data, w.includes(data.by) ? data.by : w[0]);
      return;
    }
    const fresh = rounds.slice(rec.rounds).filter((w) => w.length);
    if (fresh.some((w) => w.includes(me))) fanfare('round');
    else if (fresh.length) { const w = fresh[fresh.length - 1]; sadLater('round', data, w.includes(data.by) ? data.by : w[0]); }
  }

  // Tap-tap: two knocks on the table.
  function knock() {
    if (!soundOn()) return;
    unlockAudio();
    if (!audio || audio.state !== 'running') return;
    const t0 = audio.currentTime + 0.03;
    for (const d of [0, 0.16]) {
      const t = t0 + d;
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(90, t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.6, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(g).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.15);
      // A tick on top so it sounds like a knuckle on wood.
      const buf = audio.createBuffer(1, 600, audio.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 4);
      const src = audio.createBufferSource();
      const bp = audio.createBiquadFilter();
      const ng = audio.createGain();
      src.buffer = buf;
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      ng.gain.value = 0.35;
      src.connect(bp).connect(ng).connect(audio.destination);
      src.start(t);
    }
  }
  // Watches every two-player game for the moment it becomes your turn. Runs even when the tab is in the background.
  let myTurns = null;
  let myTurnsFor = null;
  async function watchTurns() {
    if (!me || !config) return;
    try {
      const who = me;
      const list = await api('GET', `/api/games?player=${encodeURIComponent(who)}`);
      // Games where everyone else is Claude are left out: it answers within seconds, so the chime would ring on every move.
      // A table with other people and some Claudes still chimes.
      const now = new Set(list.filter((g) => g.yourTurn && !g.solo && !(g.allBots ?? g.bot) && g.status === 'active').map((g) => g.id));
      // No chime when the move that made it your turn also ended a round: the fanfare or trombone covers it.
      const ended = new Set(list.filter((g) => g.roundEnded).map((g) => g.id));
      if (myTurns && myTurnsFor === who && [...now].some((id) => !myTurns.has(id) && !ended.has(id))) chime();
      myTurns = now;
      myTurnsFor = who;
    } catch {}
  }

  function renderPicker() {
    nav.hidden = true;
    tabs.hidden = true;
    document.body.classList.remove('with-tabs');
    // The 4-second poll lands here too while nobody is picked: leave the page alone so a name being typed survives.
    const key = config.players.join('\n');
    if (app.querySelector('.picker .new-player') && app.dataset.picker === key) return;
    app.dataset.picker = key;
    app.innerHTML = `<section class="picker">
      <h1>Game night</h1>
      <p>Who's holding this device?</p>
      <div class="picker-names">${config.players.map((p) => `<button class="btn big" data-pick="${esc(p)}">${esc(p)}</button>`).join('')}</div>
      <form class="add-person new-player"><label for="new-player">New here? Add yourself</label><div><input id="new-player" maxlength="20" autocomplete="off" autocapitalize="words" placeholder="Your name"><button class="btn sm">Join</button></div></form>
    </section>`;
    const form = app.querySelector('.new-player');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const name = input.value.trim().replace(/\s+/g, ' ');
      if (!name) return input.focus();
      const btn = form.querySelector('button');
      btn.disabled = true;
      try {
        const res = await api('POST', '/api/users', { self: true, name });
        config = await api('GET', '/api/config');
        me = res.name || name;
        store.set('gn-me', me);
        toast(`Welcome, ${me}!`);
        refresh(true);
      } catch (err) { btn.disabled = false; toast(err.message); input.focus(); }
    });
  }

  // ---------- Home screens (v30 redesign): Play, Pick a game, Set up the table, Record, Settings ----------
  // Bottom tabs: Play / Record / Chat / Settings. Starting a game goes game first, then who's playing.
  const HOME_PAGES = ['lobby', 'new', 'setup', 'record', 'settings'];
  const AVATAR_COLORS = ['#f4b942', '#e8735a', '#9fd3c7', '#cfe3f5', '#c3b3d6', '#a8e0b0', '#f3c7b8', '#d9cfae'];
  const avatarColor = (p) => (p === me ? AVATAR_COLORS[0] : AVATAR_COLORS[1 + (Math.max(0, config.players.indexOf(p)) % (AVATAR_COLORS.length - 1))]);
  const art = (type) => GameArt.html(type);
  const sizesText = (g) => `${g.sizes.slice(0, -1).join(', ')} or ${g.sizes.slice(-1)}`;
  const range = (g) => (g.solo ? 'Just you' : g.sizes ? `${sizesText(g)} players` : g.min === g.max ? `${g.min} players` : `${g.min}–${g.max} players`);
  const partnersAt = (g) => ((g.teamSizes || []).length ? `Partners at ${g.teamSizes.join(' or ')}` : '');
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const ICON = {
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    trash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  };
  let pickFilter = 'all'; // the Pick a game filter, kept while the app is open

  // Same seat order the server uses: partner halfway round from you.
  function seatedTeams(seats, partner) {
    const s = [...seats];
    const at = s.indexOf(partner);
    const half = s.length / 2;
    if (at > 0) [s[at], s[half]] = [s[half], s[at]];
    return Array.from({ length: half }, (_, i) => [s[i], s[i + half]]);
  }

  function delButton(g) {
    return `<button class="card-del" data-del="${g.id}" data-solo="${g.solo || g.allBots || (g.allBots === undefined && g.bot) ? 1 : ''}" data-many="${(g.players || []).length > 2 ? 1 : ''}" aria-label="Delete this ${esc(g.name)} game">${ICON.trash}<span>Delete</span></button>`;
  }
  const withWhom = (g) => (g.solo ? 'Just you' : `with ${listNames(g.players.filter((p) => p !== me).map(label))}${g.bot && LEVEL_NAME[g.botLevel] ? ` (${LEVEL_NAME[g.botLevel]})` : ''}`);

  // The game closet: chips for each shelf. "Everything" shows a row per shelf (played lately first);
  // picking a shelf shows just its games.
  const gameCard = (g, extra = '') => `<a class="game-card ${extra}" href="#/new/${g.type}">
          <span class="art-box art-grid">${art(g.type)}</span>
          <span class="gc-text"><b>${esc(g.name)}</b><span>${GameArt.kind(g.type)} · ${range(g)}</span>${partnersAt(g) ? `<em>${partnersAt(g)}</em>` : ''}</span></a>`;
  function shelvesHtml(games, last) {
    const pick = store.get(`gn-shelf-${me}`, 'all');
    const on = GameArt.SHELVES.filter(([id]) => games.some((g) => GameArt.shelf(g.type) === id));
    const cur = on.some(([id]) => id === pick) ? pick : 'all';
    const chips = `<div class="chips shelf-chips" role="group" aria-label="Shelves">${[['all', 'Everything'], ...on].map(([id, name]) => `<button class="chip" data-shelf="${id}" aria-pressed="${cur === id}">${esc(name)}</button>`).join('')}</div>`;
    if (cur !== 'all') {
      return `${chips}<div class="game-grid">${games.filter((g) => GameArt.shelf(g.type) === cur).map((g) => gameCard(g)).join('')}</div>
      <p class="hint">Last played first. Tap a game to pick who's playing.</p>`;
    }
    const lately = games.filter((g) => last[g.type]).slice(0, 8);
    const row = (title, list, id) => `<div class="closet-shelf"><div class="sec-row"><h3 class="shelf-title">${esc(title)}</h3>${id ? `<button class="link" data-shelf="${id}">See all ${list.length}</button>` : ''}</div>
        <div class="shelf-row">${list.map((g) => gameCard(g)).join('')}</div></div>`;
    return `${chips}${lately.length ? row('Played lately', lately) : ''}${on.map(([id, name]) => row(name, games.filter((g) => GameArt.shelf(g.type) === id), id)).join('')}
      <p class="hint">Swipe a shelf for more. Tap a game to pick who's playing.</p>`;
  }

  function playPage(list, rec) {
    const active = list.filter((g) => g.status === 'active');
    const mine = active.filter((g) => g.yourTurn);
    const theirs = active.filter((g) => !g.yourTurn);
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
    // Games on the shelf: last played first, then the rest in the usual order.
    const last = {};
    for (const g of list) last[g.type] = Math.max(last[g.type] || 0, g.updatedAt || 0);
    const shelf = config.games.filter((g) => !g.comingSoon).map((g, i) => ({ g, i })).sort((a, b) => (last[b.g.type] || 0) - (last[a.g.type] || 0) || a.i - b.i).map((x) => x.g);
    const turnCard = (g) => `<div class="turn-card ${g.roundEnded ? '' : ''}">
        <a class="turn-main" href="#/game/${g.id}">
          <span class="art-box art-92">${art(g.type)}</span>
          <span class="turn-text"><b>${esc(g.name)}</b><span>${esc(withWhom(g))}</span><span>${esc(g.summary)}</span><span class="go">Play</span></span>
        </a>${delButton(g)}</div>`;
    const waitRow = (g) => `<div class="wait-row">
        <a class="wait-main" href="#/game/${g.id}">
          <span class="art-box art-48">${art(g.type)}</span>
          <span class="wait-text"><b>${esc(g.name)}</b><span>${esc(withWhom(g))} · ${esc(g.summary)}</span></span>
          <span class="wait-who"><b>${esc(label(g.turn || ''))}</b>${ago(g.updatedAt)}</span>
        </a>${delButton(g)}</div>`;
    const people = (rec.standings || []).filter((s) => s.played).sort((a, b) => b.wins - a.wins || a.losses - b.losses).slice(0, 3);
    const top = people.length ? Math.max(...people.map((s) => s.wins)) : 0;
    return `<section class="home play">
      <header class="home-head">
        <div class="wordmark">Game<br><span>Night</span></div>
        <a class="me-chip" href="#/settings" aria-label="${esc(me)}: settings and switch player"><span class="avatar" style="background:${avatarColor(me)}">${esc(me[0].toUpperCase())}</span><span>${esc(me)}</span></a>
      </header>
      <p class="greet">${greet}, ${esc(me)}. <strong>${mine.length ? `${plural(mine.length, 'game')} ${mine.length === 1 ? 'is' : 'are'} waiting on you.` : active.length ? 'Nothing is waiting on you.' : 'Nothing on the table yet.'}</strong></p>
      ${mine.length ? `<h2 class="sec gold">Your turn</h2><div class="turn-cards">${mine.map(turnCard).join('')}</div>` : ''}
      ${theirs.length ? `<h2 class="sec">Waiting on others</h2><div class="wait-rows">${theirs.map(waitRow).join('')}</div>` : ''}
      <div class="sec-row"><h2 class="sec gold">Start a game</h2><a href="#/new">Filter by players</a></div>
      ${shelvesHtml(shelf, last)}
      ${people.length ? `<section class="wins-strip"><div class="sec-row"><h2 class="sec">Wins</h2><a href="#/record">Full record</a></div>
        <div class="wins">${people.map((s) => `<div class="${s.wins === top && top > 0 ? 'lead' : ''}"><b>${s.wins}</b><span>${esc(s.name)}</span></div>`).join('')}</div>
        <p class="hint">Games with Claude at the table are kept apart, under Record.</p></section>` : ''}
    </section>`;
  }

  function pickPage() {
    const F = [['all', 'All'], ['solo', 'Just me'], ['2', '2 players'], ['3-4', '3–4'], ['5+', '5 or more']];
    const fits = (g) => ({ all: true, solo: !!g.solo || g.min === 1, '2': !g.solo && g.min <= 2 && g.max >= 2, '3-4': g.max >= 3, '5+': g.max >= 5 && (!g.sizes || g.sizes.some((s) => s >= 5)) })[pickFilter];
    return `<section class="home pick">
      <header class="sub-head"><a class="back-btn" href="#/" aria-label="Back to home">${ICON.back}</a><h1>Pick a game</h1></header>
      <div class="chips filters" role="group" aria-label="Filter by number of players">${F.map(([id, name]) => `<button class="chip" data-filter="${id}" aria-pressed="${pickFilter === id}">${name}</button>`).join('')}</div>
      ${GameArt.SHELVES.map(([id, name]) => { const gs = config.games.filter((g) => !g.comingSoon && GameArt.shelf(g.type) === id); return gs.length ? `<h2 class="sec">${esc(name)}</h2><div class="game-grid">${gs.map((g) => gameCard(g, fits(g) ? '' : 'faded')).join('')}</div>` : ''; }).join('')}
      <p class="hint">Games that don't fit the filter fade out. Claude can sit in any empty seat.</p>
    </section>`;
  }

  function setupPage(type) {
    const g = config.games.find((x) => x.type === type && !x.comingSoon);
    if (!g) { location.hash = '#/new'; return ''; }
    const tb = table();
    const seats = tableSeats(tb);
    const people = others();
    const min = g.min || 2;
    const max = g.max || 2;
    const okSize = !g.sizes || g.sizes.includes(seats.length);
    const okCount = g.solo || (seats.length >= min && seats.length <= max && okSize);
    const botOk = g.solo || !tb.claudes || g.bot;
    const ok = okCount && botOk;
    const teams = !g.solo && (g.teamSizes || []).includes(seats.length);
    const partner = teams ? partnerFor(tb, seats) : null;
    let countLine = '';
    if (!g.solo) {
      if (!botOk) countLine = `${bot()} doesn't play ${g.name} yet. Take Claude out to start.`;
      else if (seats.length < min) countLine = seats.length === 1 ? 'Pick who you’re playing with.' : `${g.name} needs at least ${min}. Add ${min - seats.length} more.`;
      else if (seats.length > max) countLine = `${g.name} seats up to ${max}. Take ${seats.length - max} out.`;
      else if (!okSize) countLine = `${g.name} isn't played with ${seats.length}. Pick ${sizesText(g)} players.`;
      else countLine = `${seats.length} players. Good to go.`;
    }
    const roomForClaude = !g.solo && g.bot && bot() && tb.claudes < 7 && seats.length < max;
    const who = g.solo ? '' : `<section class="setup-sec">
        <h2 class="sec gold">Who's playing</h2>
        <div class="seat-grid">
          <button class="seat" aria-pressed="true" disabled><span class="avatar" style="background:${avatarColor(me)}">${esc(me[0].toUpperCase())}</span><span>You</span></button>
          ${people.map((p) => `<button class="seat" data-seat="${esc(p)}" aria-pressed="${tb.people.includes(p)}"><span class="avatar" style="background:${avatarColor(p)}">${esc(p[0].toUpperCase())}</span><span>${esc(p)}</span></button>`).join('')}
        </div>
        ${!people.length ? '<p class="hint">Add family and friends under Settings, People.</p>' : ''}
        ${g.bot && bot() ? `<div class="claude-row"><div><b>${esc(bot())}</b><span>Fills empty seats</span></div>
          <div class="stepper"><button data-claudes="${Math.max(0, tb.claudes - 1)}" aria-label="One fewer ${esc(bot())}" ${tb.claudes ? '' : 'disabled'}>−</button><b aria-live="polite">${tb.claudes}</b><button data-claudes="${tb.claudes + 1}" aria-label="One more ${esc(bot())}" ${roomForClaude ? '' : 'disabled'}>+</button></div></div>` : ''}
        <p class="count-line ${ok ? 'ok' : 'bad'}">${esc(countLine)}</p>
      </section>`;
    let teamHtml = '';
    if (teams) {
      const choices = seats.filter((p) => p !== me).filter((p, i, a) => !isBot(p) || a.find(isBot) === p);
      const seated = seatedTeams(seats, partner);
      const line = seated.length === 2 ? `You & ${label(partner)} against ${listNames(seated[1].map(label))}.` : seated.map((t) => t.map((p) => (p === me ? 'You' : label(p))).join(' & ')).join('; ') + '.';
      teamHtml = `<section class="setup-sec"><h2 class="sec gold">Your partner</h2>
        <div class="chips" role="group" aria-label="Your partner">${choices.map((p) => `<button class="chip" data-partner="${isBot(p) ? 'claude' : esc(p)}" aria-pressed="${p === partner || (isBot(p) && isBot(partner))}">${esc(isBot(p) ? label(bot()) : p)}</button>`).join('')}</div>
        <p class="hint">${esc(line)}</p></section>`;
    }
    const skill = !g.solo && tb.claudes ? `<section class="setup-sec"><h2 class="sec gold">How hard ${esc(bot())} plays</h2>
        <div class="segmented" role="group" aria-label="How hard ${esc(bot())} plays">${LEVELS.map(([id, name]) => `<button data-level="${id}" aria-pressed="${id === level()}">${name}</button>`).join('')}</div>
        <p class="hint">${{ easy: 'Easy plays a simple game and slips up often.', medium: 'Medium plays a solid game with the odd slip.', hard: 'Hard plays its best game.' }[level()]} ${tb.claudes > 1 ? `Each ${esc(bot())} plays a second after the one before` : `${esc(bot())} plays a second after you`} and only sees its own cards.</p></section>` : '';
    // Choice options (Office Trivia's number of questions) get their own picker; on/off switches stay under House rules.
    const pickers = (g.options || []).filter((o) => Array.isArray(o.choices)).map((o) => {
      const saved = houseRules()[g.type]?.[o.id];
      const val = o.choices.includes(saved) ? saved : o.default;
      return `<section class="setup-sec"><h2 class="sec gold">${esc(o.label)}</h2>
        <div class="segmented" style="grid-template-columns: repeat(${o.choices.length}, minmax(0, 1fr))" role="group" aria-label="${esc(o.label)}">${o.choices.map((c) => `<button data-pickopt="${esc(g.type)}:${esc(o.id)}:${esc(c)}" aria-pressed="${c === val}">${esc(c)}</button>`).join('')}</div></section>`;
    }).join('');
    const switches = (g.options || []).filter((o) => !Array.isArray(o.choices));
    const rules = switches.length ? `<section class="setup-sec"><details class="rules-box"><summary>House rules</summary>
        ${switches.map((o) => `<label class="rule-opt"><input type="checkbox" data-rule="${esc(g.type)}:${esc(o.id)}" ${(houseRules()[g.type]?.[o.id] ?? !!o.default) ? 'checked' : ''}> ${esc(o.label)}</label>`).join('')}
        <p class="hint">Each game keeps the rules it started with.</p></details></section>` : '';
    const blurb = g.solo ? 'Just you. Take your time.' : `${GameArt.kind(g.type)} for ${g.sizes ? sizesText(g) : min === max ? min : `${min} to ${max}`} players.${(g.teamSizes || []).length ? ` At ${g.teamSizes.join(' or ')} you play in partners.` : ''}`;
    return `<section class="home setup">
      <div class="hero"><span class="art-box art-hero">${art(g.type)}</span><a class="back-btn on-art" href="#/" aria-label="Back to home">${ICON.back}</a></div>
      <div class="setup-body">
        <h1>${esc(g.name)}</h1>
        <p class="blurb">${esc(blurb)}</p>
        ${who}${teamHtml}${skill}${pickers}${rules}
      </div>
      <div class="start-bar"><button class="btn primary start" data-new="${g.type}" ${ok ? '' : 'disabled'}>${ok ? `Start ${esc(g.name)}` : 'Adjust players to start'}</button></div>
    </section>`;
  }

  function recordPage(list, rec) {
    const people = others();
    const choices = [...people, ...(bot() ? [bot()] : [])];
    const saved = store.get(`gn-recvs-${me}`, null);
    const opp = choices.includes(saved) ? saved : choices[0] || null;
    const h2h = opp && rec.vs ? rec.vs[opp] : null;
    const pair = [me, opp];
    const lead = (wins) => Math.max(...pair.map((p) => wins[p] || 0));
    const day = (ts) => new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
    const standingsHtml = config.players.length > 2 && rec.standings ? `<h2 class="sec">Everyone</h2><table class="rec-table standings"><thead><tr><th>Player</th><th>Played</th><th>Won</th><th>Lost</th><th>Ties</th></tr></thead>
      <tbody>${[...rec.standings].sort((a, b) => b.wins - a.wins || a.losses - b.losses).map((s) => `<tr class="${s.name === me ? 'me' : ''}"><th>${esc(s.name)}</th><td>${s.played}</td><td>${s.wins}</td><td>${s.losses}</td><td>${s.ties}</td></tr>`).join('')}</tbody></table>
      <p class="hint">Games with Claude at the table aren't in these standings.</p>` : '';
    const h2hHtml = !h2h || !h2h.overall.played ? `<p class="empty">${opp ? `No finished games against ${esc(opp)} yet. The first win goes on the board here.` : 'Add family and friends under Settings to start keeping score.'}</p>` : `
      <div class="rec-score">${pair.map((p) => `<div class="${(h2h.overall.wins[p] || 0) === lead(h2h.overall.wins) && lead(h2h.overall.wins) > 0 ? 'ahead' : ''}"><b>${h2h.overall.wins[p] || 0}</b><span>${esc(p)}</span></div>`).join('')}</div>
      <p class="rec-note">${plural(h2h.overall.played, 'game')} played${h2h.overall.ties ? `, ${plural(h2h.overall.ties, 'tie')}` : ''}.${h2h.streak && h2h.streak.count > 1 ? ` ${esc(h2h.streak.player)} has won the last ${h2h.streak.count}.` : ''}</p>
      <table class="rec-table"><thead><tr><th>Game</th>${pair.map((p) => `<th>${esc(p)}</th>`).join('')}<th>Ties</th></tr></thead>
      <tbody>${h2h.games.map((gm) => `<tr><th>${esc(gm.name)}</th>${pair.map((p) => `<td class="${(gm.wins[p] || 0) === lead(gm.wins) && lead(gm.wins) > 0 ? 'ahead' : ''}">${gm.wins[p] || 0}</td>`).join('')}<td>${gm.ties}</td></tr>`).join('')}</tbody></table>
      <details class="rec-recent"><summary>Recent results</summary><ul>${h2h.recent.map((r) => `<li><span>${day(r.finishedAt)}</span> ${esc(r.name)}: ${r.winners.length === 1 ? `${esc(r.winners[0])} won` : r.teams && r.winners.length ? `${esc(listNames(r.winners))} won` : 'tie'}, ${r.players.map((p) => `${esc(p)} ${r.scores[p]}`).join(' to ')} <button class="link" data-unrecord="${r.id}">Remove</button></li>`).join('')}</ul></details>`;
    const done = list.filter((g) => g.status !== 'active');
    return `<section class="home record">
      <header class="sub-head"><h1>Record</h1></header>
      ${choices.length ? `<div class="chips" role="group" aria-label="Compare against">${choices.map((p) => `<button class="chip" data-recvs="${esc(p)}" aria-pressed="${p === opp}">${esc(label(p))}</button>`).join('')}</div>` : ''}
      ${opp ? `<h2 class="sec gold">You against ${esc(label(opp))}</h2>` : ''}
      ${h2hHtml}
      ${standingsHtml}
      ${done.length ? `<h2 class="sec">Finished games</h2><div class="wait-rows">${done.map((g) => `<div class="wait-row"><a class="wait-main" href="#/game/${g.id}"><span class="art-box art-48">${art(g.type)}</span><span class="wait-text"><b>${esc(g.name)}</b><span>${esc(withWhom(g))} · ${esc(g.summary)}</span></span><span class="wait-who">${ago(g.updatedAt)}</span></a>${delButton(g)}</div>`).join('')}</div>` : ''}
    </section>`;
  }

  function settingsPage() {
    return `<section class="home settings">
      <header class="sub-head"><h1>Settings</h1></header>
      <section class="set-sec">
        <h2 class="sec gold">Playing as</h2>
        <div class="set-row"><span class="avatar" style="background:${avatarColor(me)}">${esc(me[0].toUpperCase())}</span><b>${esc(me)}</b><button class="btn sm" data-switch>Switch player</button></div>
      </section>
      <section class="set-sec">
        <h2 class="sec gold">Turn chime</h2>
        <div class="set-row"><span>The chime is ${soundOn() ? 'on' : 'off'}.</span><button class="btn sm" data-sound="${soundOn() ? 'off' : 'on'}">Turn it ${soundOn() ? 'off' : 'on'}</button>${soundOn() ? '<button class="btn sm" data-sound="test">Play it</button>' : ''}</div>
        ${soundOn() ? `<div class="chips" role="group" aria-label="Turn chime sound">${CHIMES.map(([id, name]) => `<button class="chip" data-chime="${id}" aria-pressed="${id === chimeName()}">${name}</button>`).join('')}</div>` : ''}
        <p class="hint">Plays on this device when it becomes your turn while the app is open.</p>
      </section>
      <section class="set-sec look">
        <h2 class="sec gold">Card backs</h2>
        <div class="swatches">${T.decks.map((d) => `<button class="swatch" data-deck="${d.id}" data-set-deck="${d.id}" aria-pressed="${look.deck === d.id}"><span class="card back"></span>${esc(d.name)}</button>`).join('')}</div>
        <h2 class="sec gold">Background</h2>
        <div class="swatches">${T.backgrounds.map((b) => `<button class="swatch" data-bg="${b.id}" data-set-bg="${b.id}" aria-pressed="${look.bg === b.id}"><span class="bg-chip"></span>${esc(b.name)}</button>`).join('')}</div>
      </section>
      <section class="set-sec">
        <h2 class="sec gold">People</h2>
        <ul class="people-list">${config.players.map((p) => `<li><span class="avatar sm" style="background:${avatarColor(p)}">${esc(p[0].toUpperCase())}</span><span>${esc(p)}${p === me ? ' (you)' : ''}</span>${(config.core || []).includes(p) ? '<small>original player</small>' : `<button class="link danger" data-del-user="${esc(p)}">Delete</button>`}</li>`).join('')}</ul>
        <form class="add-person"><label for="new-person">Add someone</label><div><input id="new-person" maxlength="20" autocomplete="off" placeholder="Their name"><button class="btn sm">Add</button></div></form>
        <p class="hint">Everyone plays on this same server, so they need to be on your network. They pick their name the first time they open the app. Deleting someone also deletes their games, chats and results.</p>
      </section>
    </section>`;
  }

  function setTabs(page) {
    const show = HOME_PAGES.includes(page) && page !== 'setup';
    tabs.hidden = !show;
    document.body.classList.toggle('with-tabs', show);
    for (const a of tabs.querySelectorAll('a')) {
      const on = a.dataset.tab === (page === 'new' ? 'lobby' : page);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
  }

  async function renderLobby() {
    // Lists come fresh every time, so new games and new people just appear.
    const r0 = route();
    const [cfg, list, rec] = await Promise.all([api('GET', '/api/config'), api('GET', `/api/games?player=${encodeURIComponent(me)}`), api('GET', `/api/records?player=${encodeURIComponent(me)}`)]);
    config = cfg;
    const r = route();
    if (!HOME_PAGES.includes(r.page) || r.page !== r0.page || r.type !== r0.type) return;
    setTabs(r.page);
    const html = r.page === 'new' ? pickPage() : r.page === 'setup' ? setupPage(r.type) : r.page === 'record' ? recordPage(list, rec) : r.page === 'settings' ? settingsPage() : playPage(list, rec);
    if (!html) return;
    if (app.dataset.lobby === html && app.querySelector('.home')) return; // don't clobber focus on every poll
    const typing = app.querySelector('#new-person')?.value || '';
    const rulesOpen = app.querySelector('.rules-box')?.open;
    app.innerHTML = html;
    app.dataset.lobby = html;
    const rulesEl = app.querySelector('.rules-box');
    if (rulesEl && rulesOpen) rulesEl.open = true;
    const form = app.querySelector('.add-person');
    if (form) {
      app.querySelector('#new-person').value = typing;
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = app.querySelector('#new-person');
        const name = input.value.trim();
        if (!name) return input.focus();
        try {
          await api('POST', '/api/users', { player: me, name });
          input.value = '';
          toast(`${name} added. They can pick their name when they open the app.`);
          app.dataset.lobby = '';
          renderLobby();
        } catch (err) { toast(err.message); }
      });
    }
  }

  // While a card is being dragged, hold off redrawing (a poll that brings Claude's or your opponent's move
  // would otherwise rebuild the hand and drop the card from under your finger). Redraw when it's let go.
  let dragging = false;
  let redrawPending = false;
  function drawGame() {
    if (dragging) { redrawPending = true; return; }
    const ui = GameUI[current.data.view.type];
    ui.render(app, current.data, ctx);
    drawTaps(current.data);
    celebrate(current.data);
  }

  // Tap-tap: when you're down to your last tile or card (Mexican Train, Rummikub, Phase 10) you can tap it twice,
  // or hit the Tap tap button, and the other player hears a double knock and sees it on their screen.
  function drawTaps(data) {
    if (!data.taps) return;
    const noun = data.tapNoun || 'tile';
    const pills = Object.entries(data.taps).map(([p, at]) => `<div class="tap-pill ${p === me ? 'mine' : ''}" data-at="${at}"><span class="tap-hand" aria-hidden="true">👆👆</span>${p === me ? `You tapped your last ${noun}` : `<b>${esc(p)}</b> tapped: last ${noun}!`}</div>`).join('');
    const button = data.canTap ? `<button class="tap-tap" data-taptap><span class="tap-hand" aria-hidden="true">👆👆</span>Tap tap<small>down to your last ${noun}</small></button>` : '';
    if (!pills && !button) return;
    (app.querySelector('section') || app).insertAdjacentHTML('afterbegin', `<div class="tap-bar" role="status">${pills}${button}</div>`);
    // A new tap from the other player: knock and shake, once per device.
    const seenKey = `gn-tapseen-${current.id}`;
    const seen = store.get(seenKey, 0);
    const fresh = Object.entries(data.taps).filter(([p, at]) => p !== me && at > seen);
    if (fresh.length) {
      store.set(seenKey, Math.max(...fresh.map(([, at]) => at)));
      knock();
      for (const el of app.querySelectorAll('.tap-pill:not(.mine)')) el.classList.add('fresh');
      toast(`👆👆 ${fresh.map(([p]) => p).join(' and ')} tapped: down to the last ${noun}!`);
      if (navigator.vibrate) try { navigator.vibrate([60, 90, 60]); } catch {}
    }
  }
  async function sendTap() {
    if (busy || !current || !current.data.canTap) return;
    busy = true;
    try {
      const them = current.data.view.players.filter((p) => p !== me).join(' and ');
      const data = await api('POST', `/api/games/${current.id}/tap`, { player: me });
      current = { id: current.id, version: data.version, data };
      knock();
      drawGame();
      toast(`Tap tap! ${them} will know you're down to one.`);
    } catch (e) { toast(e.message); } finally { busy = false; }
  }
  app.addEventListener('click', (e) => { if (e.target.closest('[data-taptap]')) sendTap(); });
  // Double-tapping your last tile or card in your hand does it too.
  let lastHandTap = 0;
  app.addEventListener('pointerup', (e) => {
    if (!current || !current.data.canTap || route().page !== 'game') return;
    if (!e.target.closest('.mt-hand [data-tile], .rk-rack [data-tile], .fc-hand [data-card]')) return;
    const now = Date.now();
    if (now - lastHandTap < 380) { lastHandTap = 0; sendTap(); } else lastHandTap = now;
  });

  async function loadGame(id, force) {
    const fresh = !current || current.id !== id;
    const since = fresh || force ? '' : `&since=${current.version}`;
    const data = await api('GET', `/api/games/${id}?player=${encodeURIComponent(me)}${since}`);
    if (route().id !== id || data.unchanged) return;
    current = { id, version: data.version, data };
    drawGame();
  }

  // Drag to rearrange items in a wrapping row (cards, tiles). Works with mouse and touch.
  // A press that doesn't move is left alone, so tapping to select still works.
  // `targets` are places outside the row a card can be dropped on, e.g. the discard pile: [{ el, onDrop(id) }].
  function dragReorder(container, itemSelector, idOf, onReorder, targets = []) {
    if (!container) return;
    let drag = null;
    const others = () => [...container.querySelectorAll(itemSelector)].filter((el) => el !== drag.el);
    targets = targets.filter((t) => t.el);
    const clearMarks = () => {
      container.querySelectorAll('.drop-before,.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
      targets.forEach((t) => t.el.classList.remove('drop-target'));
    };
    const targetAt = (x, y) => targets.find((t) => { const r = t.el.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8; }) || null;
    const slotAt = (x, y) => {
      const list = others();
      for (let i = 0; i < list.length; i++) {
        const r = list[i].getBoundingClientRect();
        if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) return i;
      }
      return list.length;
    };
    container.addEventListener('pointerdown', (e) => {
      const el = e.target.closest(itemSelector);
      if (!el || !container.contains(el) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drag = { el, id: e.pointerId, x: e.clientX, y: e.clientY, sy: window.scrollY, moving: false, slot: -1 };
      // Follow the pointer anywhere on the page, not just inside the container: a small box (a Phase 10
      // phase box) is left within a few pixels, before the drag has even started.
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    });
    const onMove = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moving) {
        if (Math.hypot(dx, dy) < 8) return;
        drag.moving = true;
        dragging = true;
        try { drag.el.setPointerCapture(drag.id); } catch {}
        drag.el.classList.add('dragging');
      }
      // Near the top or bottom edge, scroll so a drop target that's off screen can be reached.
      if (e.clientY < 70) window.scrollBy(0, -14);
      else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      drag.el.style.transform = `translate(${dx}px, ${dy + window.scrollY - drag.sy}px) scale(1.08)`;
      const list = others();
      clearMarks();
      drag.target = targetAt(e.clientX, e.clientY);
      if (drag.target) { drag.target.el.classList.add('drop-target'); drag.slot = -1; return; }
      drag.slot = slotAt(e.clientX, e.clientY);
      if (list.length) drag.slot < list.length ? list[drag.slot].classList.add('drop-before') : list[list.length - 1].classList.add('drop-after');
    };
    const finish = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      const d = drag;
      drag = null;
      if (d.moving) {
        dragging = false;
        if (redrawPending) { redrawPending = false; setTimeout(() => current && drawGame(), 0); }
      }
      clearMarks();
      d.el.classList.remove('dragging');
      d.el.style.transform = '';
      if (!d.moving) return;
      // The release would otherwise count as a tap on the card.
      const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      container.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => container.removeEventListener('click', swallow, { capture: true }), 50);
      if (e.type === 'pointercancel') return;
      if (d.target) { const id = idOf(d.el); setTimeout(() => d.target.onDrop(id), 0); return; }
      if (d.slot < 0) return;
      const ids = [...container.querySelectorAll(itemSelector)].filter((el) => el !== d.el).map(idOf);
      ids.splice(d.slot, 0, idOf(d.el));
      setTimeout(() => onReorder(ids), 0);
    };

  }

  // Cards that just arrived in a hand (a draw, a pickup, a new deal) go where the player's last sort
  // would put them. `order` is the saved arrangement (ids); `cmp` compares two cards, or is null when the
  // player has arranged the hand by dragging, in which case new cards go on the end.
  function placeNew(order, cards, cmp) {
    const byId = new Map(cards.map((c) => [c.id, c]));
    for (const c of cards) {
      if (order.includes(c.id)) continue;
      const at = cmp ? order.findIndex((id) => byId.has(id) && cmp(byId.get(id), c) > 0) : -1;
      order.splice(at < 0 ? order.length : at, 0, c.id);
    }
    return order;
  }
  // The last sort button pressed in a game, remembered on this device. '' once you've dragged cards around.
  const sortMode = (gameId, fallback = '') => store.get(`gn-sort-${gameId}`, fallback);
  const setSortMode = (gameId, mode) => store.set(`gn-sort-${gameId}`, mode);

  // Helpers the game screens share for tables bigger than two.
  // Everyone but you, in seat order starting with the player after you.
  const othersAt = (players) => { const i = players.indexOf(me); return i < 0 ? players.slice() : [...players.slice(i + 1), ...players.slice(0, i)]; };
  // "A", "A and B", "A, B and C".
  function listNames(list) { return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`; }
  // One strip of the other hands. With one other player it's the familiar row of backs; with more it's a
  // compact panel per player: name, a few backs and the count, their score, and a ring on whoever's up.
  // opts: { count(p), back: 'card' | 'tile', note(p) -> html, turn, extra(p) -> html, cls }
  function oppsHtml(v, opts = {}) {
    const list = othersAt(v.players);
    const count = opts.count || ((p) => (v.handCounts ? v.handCounts[p] : 0));
    const back = opts.back === 'tile' ? '<span class="tile back small"></span>' : '<span class="card back small"></span>';
    const backs = (n, cap) => Array.from({ length: Math.min(n, cap) }, () => back).join('');
    if (list.length === 1 && !opts.always) {
      const p = list[0];
      return `<div class="${opts.cls || 'fc-opp'}" aria-label="${esc(p)} holds ${count(p)}">${backs(count(p), 40)}</div>`;
    }
    const turn = opts.turn !== undefined ? opts.turn : v.turn;
    return `<div class="opps" role="list">${list.map((p) => `<div class="opp ${p === turn ? 'up' : ''} ${opts.partner === p ? 'partner' : ''}" role="listitem" aria-label="${esc(p)}${p === turn ? ', their turn' : ''}, holds ${count(p)}">
        <span class="opp-name">${esc(label(p))}${opts.partner === p ? ' <em>partner</em>' : ''}</span>
        <span class="opp-backs">${backs(count(p), 6)}</span>
        <span class="opp-count">${count(p)}</span>
        ${opts.note ? `<span class="opp-note">${opts.note(p)}</span>` : ''}
      </div>`).join('')}</div>`;
  }
  // The end-of-game line: "You win, 120 to 98." / "Player2 wins, 120 to 98 and 77." / "You and Player2 win..." / "Tie game at 88."
  function resultLine(v, scoreOf) {
    const w = v.winners || [];
    if (!w.length) return 'Game over.';
    if (!oneSide(w, v)) return w.includes(me) ? `Tie game at ${scoreOf(me)}.` : `${esc(listNames(w))} tie at ${scoreOf(w[0])}.`;
    const team = Array.isArray(v.teams) ? v.teams : v.players.map((p) => [p]);
    const rest = team.filter((t) => !t.some((p) => w.includes(p))).map((t) => scoreOf(t[0]));
    const who = w.includes(me) ? (w.length > 1 ? `You and ${esc(listNames(w.filter((p) => p !== me)))} win` : 'You win') : `${esc(listNames(w))} ${w.length > 1 ? 'win' : 'wins'}`;
    return `${who}, ${scoreOf(w[0])} to ${[...new Set(rest)].join(' and ')}.`;
  }

  const ctx = {
    get me() { return me; },
    esc, store, toast, dragReorder, placeNew, sortMode, setSortMode,
    isBot, label, othersAt, listNames, oppsHtml, resultLine, oneSide,
    redraw: () => current && drawGame(),
    // For screens that send their own moves (Sudoku queues taps so none are dropped): hand back the newest reply.
    sync(data) {
      if (!current || !data || data.id !== current.id || data.version < current.version) return;
      current = { id: current.id, version: data.version, data };
      drawGame();
    },
    async move(action) {
      if (busy || !current) return;
      busy = true;
      try {
        const data = await api('POST', `/api/games/${current.id}/move`, { player: me, action });
        current = { id: current.id, version: data.version, data };
        // My own move just passed the turn: forget it, so the chime fires even if the reply comes before the next check.
        if (myTurns && data.view.turn !== me) myTurns.delete(current.id);
        drawGame();
        const seatsOfBots = (data.view.players || []).filter(isBot).length;
        if (seatsOfBots) followBot(current.id, seatsOfBots);
      } catch (e) {
        toast(e.message);
      } finally {
        busy = false;
      }
    },
  };

  // Against the bot, check back soon after a move instead of waiting for the next 4-second poll.
  // With several Claudes they take turns a second apart, so keep checking a little longer.
  function followBot(id, seats = 1) {
    const times = Array.from({ length: Math.min(8, seats + 1) }, (_, i) => 1300 * (i + 1));
    for (const ms of times) setTimeout(() => { if (route().id === id && !busy) refresh(); }, ms);
  }

  async function refresh(force) {
    try {
      if (!config) config = await api('GET', '/api/config');
      if (!me || !config.players.includes(me)) return renderPicker();
      await loadLook();
      if (myTurnsFor !== me) await watchTurns(); // take the starting picture now, not 4 seconds from now
      const r = route();
      nav.hidden = false;
      nav.dataset.page = r.page;
      // On the home screens the top bar only carries the "tap to turn on the chime" pill; the tabs do the rest.
      nav.classList.toggle('home', HOME_PAGES.includes(r.page));
      if (!HOME_PAGES.includes(r.page)) setTabs(r.page);
      const unreadDone = checkUnread().catch(() => {});
      if (r.page === 'chat') {
        current = null;
        await unreadDone; // so the person chips show who has unread messages
        await (ChatUI.isOpen() ? ChatUI.tick() : ChatUI.open(app, chatCtx));
        return;
      }
      if (r.page === 'game') await loadGame(r.id, force);
      else { current = null; await renderLobby(); }
    } catch (e) {
      // This device's player was deleted (or renamed in PLAYERS): forget it and ask who's holding the device.
      if (me && e.message === 'Pick who you are first.') {
        try { config = await api('GET', '/api/config'); } catch {}
        if (config && !config.players.includes(me)) {
          me = null;
          store.set('gn-me', null);
          location.hash = '#/';
          return renderPicker();
        }
      }
      if (!app.innerHTML || route().page === 'game' && !current) {
        app.innerHTML = `<section class="picker"><h1>Game night</h1><p>${esc(e.message)}</p><p><a class="btn" href="#/">Back to all games</a></p></section>`;
      }
    }
  }

  app.addEventListener('change', (e) => {
    const box = e.target.closest('[data-rule]');
    if (!box) return;
    const [type, id] = box.dataset.rule.split(':');
    const all = houseRules();
    all[type] = { ...(all[type] || {}), [id]: box.checked };
    store.set(`gn-rules-${me}`, all);
    app.dataset.lobby = '';
  });

  app.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-pick],[data-switch],[data-new],[data-unrecord],[data-del],[data-set-deck],[data-set-bg],[data-sound],[data-opp],[data-seat],[data-claudes],[data-partner],[data-del-user],[data-level],[data-chime],[data-filter],[data-recvs],[data-pickopt],[data-shelf]');
    if (!t) return;
    try {
      if (t.dataset.pick) { me = t.dataset.pick; store.set('gn-me', me); refresh(true); }
      else if (t.dataset.sound) {
        if (t.dataset.sound === 'test') { if (!chime(true)) toast("Your browser wouldn't play it. Check that the device isn't muted."); return; }
        store.set('gn-sound', t.dataset.sound === 'on');
        updateSoundHint();
        renderLobby();
      }
      else if ('switch' in t.dataset) { lookLoadedFor = null; me = null; store.set('gn-me', null); renderPicker(); }
      else if (t.dataset.chime) {
        store.set(`gn-chime-${me}`, t.dataset.chime);
        renderLobby();
        if (!chime(true, t.dataset.chime)) toast("Saved. Your browser wouldn't play it just now; check that the device isn't muted.");
      }
      else if (t.dataset.pickopt) {
        const [type, id, raw] = t.dataset.pickopt.split(':');
        const all = houseRules();
        all[type] = { ...(all[type] || {}), [id]: /^\d+$/.test(raw) ? Number(raw) : raw };
        store.set(`gn-rules-${me}`, all);
        renderLobby();
      }
      else if (t.dataset.level) { store.set(`gn-level-${me}`, t.dataset.level); renderLobby(); }
      else if (t.dataset.opp) { store.set(`gn-opp-${me}`, t.dataset.opp); renderLobby(); }
      else if (t.dataset.filter) { pickFilter = t.dataset.filter; renderLobby(); }
      else if (t.dataset.shelf) { store.set(`gn-shelf-${me}`, t.dataset.shelf); renderLobby(); }
      else if (t.dataset.recvs) { store.set(`gn-recvs-${me}`, t.dataset.recvs); renderLobby(); }
      else if (t.dataset.seat) {
        const tb = table();
        const p = t.dataset.seat;
        tb.people = tb.people.includes(p) ? tb.people.filter((x) => x !== p) : [...tb.people, p];
        if (tb.partner === p && !tb.people.includes(p)) tb.partner = null;
        setTable(tb);
        renderLobby();
      }
      else if (t.dataset.claudes !== undefined) { const tb = table(); tb.claudes = Math.max(0, Math.min(7, Number(t.dataset.claudes) || 0)); if (!tb.claudes && tb.partner === 'claude') tb.partner = null; setTable(tb); renderLobby(); }
      else if (t.dataset.partner) { const tb = table(); tb.partner = t.dataset.partner; setTable(tb); renderLobby(); }
      else if (t.dataset.delUser) {
        const who = t.dataset.delUser;
        if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = `Tap again to delete ${who} and their games`; return; }
        await api('DELETE', `/api/users/${encodeURIComponent(who)}?player=${encodeURIComponent(me)}`);
        toast(`${who} deleted.`);
        app.dataset.lobby = '';
        refresh(true);
      }
      else if (t.dataset.setDeck) { await setLook({ deck: t.dataset.setDeck }); renderLobby(); }
      else if (t.dataset.setBg) { await setLook({ bg: t.dataset.setBg }); renderLobby(); }
      else if (t.dataset.del) {
        if (!t.classList.contains('sure')) {
          t.classList.add('sure');
          const was = t.innerHTML;
          setTimeout(() => { if (t.isConnected) { t.classList.remove('sure'); t.innerHTML = was; } }, 5000);
          t.textContent = t.dataset.solo ? 'Tap again to delete' : t.dataset.many ? 'Tap again to delete for everyone' : `Tap again to delete for both of you`;
          return;
        }
        await api('DELETE', `/api/games/${t.dataset.del}?player=${encodeURIComponent(me)}`);
        app.dataset.lobby = '';
        refresh(true);
      }
      else if (t.dataset.unrecord) {
        if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'Tap again to remove it from the record'; return; }
        await api('DELETE', `/api/records/${t.dataset.unrecord}?player=${encodeURIComponent(me)}`);
        refresh(true);
      }
      else if (t.dataset.new) {
        const tb = table();
        const g = config.games.find((x) => x.type === t.dataset.new);
        const seats = tableSeats(tb);
        const body = { type: t.dataset.new, player: me, rules: houseRules()[t.dataset.new] || {} };
        if (!g.solo) {
          Object.assign(body, { opponents: tb.people, claudes: tb.claudes, ...(tb.claudes ? { level: level() } : {}) });
          if ((g.teamSizes || []).includes(seats.length)) body.partner = partnerFor(tb, seats);
        }
        const { id } = await api('POST', '/api/games', body);
        location.hash = `#/game/${id}`;
        if (!g.solo && tb.claudes) followBot(id, tb.claudes);
      }
    } catch (err) { toast(err.message); }
  });

  function start() {
    applyLook({});
    window.addEventListener('hashchange', () => { toastEl.hidden = true; app.innerHTML = ''; window.scrollTo(0, 0); refresh(true); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    setInterval(() => { watchTurns(); updateSoundHint(); if (!document.hidden && !busy) refresh(); }, 4000);
    setTimeout(updateSoundHint, 1500);
    refresh(true);
  }

  return { start, api: (...a) => api(...a), get config() { return config; } };
})();

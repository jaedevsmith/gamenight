'use strict';
// Risk, 2-6 players, the classic 42-territory world. Territories and starting armies are dealt out at
// random. Each turn: collect and place reinforcements (trade in card sets for more), attack as much as you
// like, then make one fortifying move. Conquer at least one territory to earn a card. Take the world to
// win — or, with a round limit, hold the most territories when time runs out.
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const CONT = {
  'North America': [5, ['Alaska', 'Northwest Territory', 'Greenland', 'Alberta', 'Ontario', 'Quebec', 'Western United States', 'Eastern United States', 'Central America']],
  'South America': [2, ['Venezuela', 'Peru', 'Brazil', 'Argentina']],
  Europe: [5, ['Iceland', 'Scandinavia', 'Great Britain', 'Northern Europe', 'Western Europe', 'Southern Europe', 'Ukraine']],
  Africa: [3, ['North Africa', 'Egypt', 'East Africa', 'Congo', 'South Africa', 'Madagascar']],
  Asia: [7, ['Ural', 'Siberia', 'Yakutsk', 'Kamchatka', 'Irkutsk', 'Mongolia', 'Japan', 'Afghanistan', 'China', 'Middle East', 'India', 'Siam']],
  Australia: [2, ['Indonesia', 'New Guinea', 'Western Australia', 'Eastern Australia']],
};
const EDGES = `Alaska-Northwest Territory,Alaska-Alberta,Alaska-Kamchatka,Northwest Territory-Alberta,Northwest Territory-Ontario,Northwest Territory-Greenland,Greenland-Ontario,Greenland-Quebec,Greenland-Iceland,Alberta-Ontario,Alberta-Western United States,Ontario-Western United States,Ontario-Eastern United States,Ontario-Quebec,Quebec-Eastern United States,Western United States-Eastern United States,Western United States-Central America,Eastern United States-Central America,Central America-Venezuela,Venezuela-Peru,Venezuela-Brazil,Peru-Brazil,Peru-Argentina,Brazil-Argentina,Brazil-North Africa,Iceland-Great Britain,Iceland-Scandinavia,Scandinavia-Great Britain,Scandinavia-Northern Europe,Scandinavia-Ukraine,Great Britain-Northern Europe,Great Britain-Western Europe,Northern Europe-Ukraine,Northern Europe-Southern Europe,Northern Europe-Western Europe,Western Europe-Southern Europe,Western Europe-North Africa,Southern Europe-Ukraine,Southern Europe-Middle East,Southern Europe-Egypt,Southern Europe-North Africa,Ukraine-Middle East,Ukraine-Afghanistan,Ukraine-Ural,North Africa-Egypt,North Africa-East Africa,North Africa-Congo,Egypt-Middle East,Egypt-East Africa,East Africa-Congo,East Africa-South Africa,East Africa-Madagascar,East Africa-Middle East,Congo-South Africa,South Africa-Madagascar,Ural-Siberia,Ural-China,Ural-Afghanistan,Siberia-Yakutsk,Siberia-Irkutsk,Siberia-Mongolia,Siberia-China,Yakutsk-Irkutsk,Yakutsk-Kamchatka,Kamchatka-Irkutsk,Kamchatka-Mongolia,Kamchatka-Japan,Irkutsk-Mongolia,Mongolia-Japan,Mongolia-China,Afghanistan-China,Afghanistan-India,Afghanistan-Middle East,China-Siam,China-India,Middle East-India,India-Siam,Siam-Indonesia,Indonesia-New Guinea,Indonesia-Western Australia,New Guinea-Eastern Australia,New Guinea-Western Australia,Western Australia-Eastern Australia`.split(',').map((e) => e.split('-'));
const T = Object.values(CONT).flatMap((c) => c[1]);
const ADJ = Object.fromEntries(T.map((t) => [t, []])); for (const [a, b] of EDGES) { ADJ[a].push(b); ADJ[b].push(a); }
const START = { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 };
const KINDS = ['Infantry', 'Cavalry', 'Artillery'];
const ROUNDS = ['World domination', '15 rounds', '25 rounds'];
const options = [{ id: 'rounds', label: 'Game length', choices: ROUNDS, default: 'World domination' }];

function create(players, opts = {}) {
  if (players.length < 2 || players.length > 6) throw new Error('Risk is for 2 to 6 players.');
  const own = {}; const army = {};
  const order = shuffle(T.slice()); order.forEach((t, i) => { own[t] = players[i % players.length]; army[t] = 1; });
  for (const p of players) { let left = START[players.length] - order.filter((t) => own[t] === p).length; const mine = order.filter((t) => own[t] === p); while (left-- > 0) army[mine[ri(mine.length)]]++; }
  const deck = shuffle([...T.map((t, i) => ({ t, kind: KINDS[i % 3] })), { t: null, kind: 'Wild' }, { t: null, kind: 'Wild' }]);
  const rounds = ROUNDS.includes((opts.rules || {}).rounds) ? opts.rules.rounds : ROUNDS[0];
  const s = { type: 'risk', players: [...players], rules: { rounds }, round: 1, own, army, deck, hands: Object.fromEntries(players.map((p) => [p, []])), trades: 0, turn: 0, phase: 'reinforce', reserve: 0, conquered: false, pendingMove: null, lastBattle: null, out: [], status: 'active', winners: [], moveNo: 0, log: [`Territories dealt. ${players[0]} goes first.`] };
  s.reserve = income(s, players[0]); return s;
}
const cur = (s) => s.players[s.turn];
const currentPlayer = (s) => (s.status === 'active' ? cur(s) : null);
const say = (s, t) => { s.log.push(t); if (s.log.length > 40) s.log.shift(); };
function income(s, p) {
  const mine = T.filter((t) => s.own[t] === p).length; let n = Math.max(3, Math.floor(mine / 3));
  for (const [, [bonus, ts]] of Object.entries(CONT)) if (ts.every((t) => s.own[t] === p)) n += bonus;
  return n;
}
const tradeValue = (k) => (k < 5 ? [4, 6, 8, 10, 12][k] : 15 + (k - 5) * 5);
function isSet(cards) { if (cards.length !== 3) return false; const k = cards.map((c) => c.kind); const w = k.filter((x) => x === 'Wild').length; const r = k.filter((x) => x !== 'Wild'); return w >= 1 || new Set(r).size === 1 || new Set(r).size === 3; }
function connected(s, p, a, b) { const seen = new Set([a]); const q = [a]; while (q.length) { const x = q.shift(); if (x === b) return true; for (const y of ADJ[x]) if (!seen.has(y) && s.own[y] === p) { seen.add(y); q.push(y); } } return false; }
function endCheck(s) {
  const alive = s.players.filter((p) => !s.out.includes(p));
  if (alive.length === 1) { s.status = 'finished'; s.winners = alive; say(s, `${alive[0]} conquers the world!`); return true; }
  return false;
}
function nextTurn(s) {
  const p = cur(s);
  if (s.conquered && s.deck.length) { s.hands[p].push(s.deck.pop()); }
  do { s.turn = (s.turn + 1) % s.players.length; if (s.turn === 0) s.round++; } while (s.out.includes(cur(s)));
  const lim = { '15 rounds': 15, '25 rounds': 25 }[s.rules.rounds];
  if (lim && s.round > lim) {
    s.status = 'finished'; const score = (q) => T.filter((t) => s.own[t] === q).length * 1000 + T.filter((t) => s.own[t] === q).reduce((n, t) => n + s.army[t], 0);
    const best = Math.max(...s.players.map(score)); s.winners = s.players.filter((q) => score(q) === best); say(s, `Time! ${s.winners.join(' and ')} hold${s.winners.length > 1 ? '' : 's'} the most territory.`); return;
  }
  s.phase = 'reinforce'; s.conquered = false; s.pendingMove = null; s.reserve = income(s, cur(s));
}
function battle(a, d) {
  const ra = Array.from({ length: a }, () => 1 + ri(6)).sort((x, y) => y - x); const rd = Array.from({ length: d }, () => 1 + ri(6)).sort((x, y) => y - x);
  let la = 0; let ld = 0; for (let k = 0; k < Math.min(a, d); k++) { if (ra[k] > rd[k]) ld++; else la++; }
  return { ra, rd, la, ld };
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (p !== cur(s)) throw new Error(`It's ${cur(s)}'s turn.`);
  s.moveNo++;
  if (a.type === 'trade') {
    if (s.phase !== 'reinforce') throw new Error('Trade cards in while reinforcing.');
    const idx = (a.cards || []).map(Number); const cards = idx.map((i) => s.hands[p][i]);
    if (new Set(idx).size !== 3 || cards.some((c) => !c) || !isSet(cards)) throw new Error('Three of a kind, one of each, or any two with a wild.');
    const val = tradeValue(s.trades++); s.reserve += val;
    for (const c of cards) if (c.t && s.own[c.t] === p) { s.army[c.t] += 2; }
    s.hands[p] = s.hands[p].filter((_, i) => !idx.includes(i)); s.deck.unshift(...cards); say(s, `${p} trades in cards for ${val} armies.`); return;
  }
  if (s.phase === 'reinforce') {
    if (a.type !== 'place') throw new Error('Place your reinforcements.');
    if (s.hands[p].length >= 5) throw new Error('Five or more cards: trade in a set first.');
    const n = Math.max(1, Math.min(Number(a.n) || 1, s.reserve)); if (s.own[a.t] !== p) throw new Error('Place on your own territory.');
    s.army[a.t] += n; s.reserve -= n; if (!s.reserve) { s.phase = 'attack'; say(s, `${p} reinforces.`); } return;
  }
  if (s.phase === 'occupy') {
    if (a.type !== 'occupy') throw new Error('Move armies into the conquered territory.');
    const m = s.pendingMove; const n = Math.max(m.min, Math.min(Number(a.n) || m.min, s.army[m.from] - 1));
    s.army[m.from] -= n; s.army[m.to] += n; s.pendingMove = null; s.phase = 'attack'; return;
  }
  if (s.phase === 'attack') {
    if (a.type === 'end-attack') { s.phase = 'fortify'; return; }
    if (a.type !== 'attack') throw new Error('Attack, or stop attacking.');
    const { from, to } = a; if (s.own[from] !== p || s.own[to] === p || !ADJ[from].includes(to)) throw new Error('Attack a neighbouring enemy territory from one of yours.');
    if (s.army[from] < 2) throw new Error('You need at least two armies to attack.');
    const blitz = !!a.blitz; let res;
    do {
      const ad = Math.min(3, s.army[from] - 1, Number(a.dice) || 3); const dd = Math.min(2, s.army[to]);
      res = battle(ad, dd); s.army[from] -= res.la; s.army[to] -= res.ld; s.lastBattle = { from, to, ...res, by: p };
    } while (blitz && s.army[to] > 0 && s.army[from] > 1);
    if (s.army[to] <= 0) {
      const loser = s.own[to]; s.own[to] = p; s.army[to] = 0; s.conquered = true;
      const ad = Math.min(3, s.army[from] - 1); say(s, `${p} takes ${to} from ${loser}.`);
      if (!T.some((t) => s.own[t] === loser)) { s.out.push(loser); s.hands[p].push(...s.hands[loser]); s.hands[loser] = []; say(s, `${loser} is wiped out!`); if (endCheck(s)) return; }
      const min = Math.max(1, Math.min(ad, s.army[from] - 1));
      if (s.army[from] - 1 <= min) { s.army[to] = s.army[from] - 1; s.army[from] = 1; } else { s.pendingMove = { from, to, min }; s.phase = 'occupy'; }
      if (s.hands[p].length >= 6) { s.phase = s.phase === 'occupy' ? 'occupy' : 'attack'; }
    } else say(s, `${p} attacks ${to} from ${from}: −${res.la} / −${res.ld}.`);
    return;
  }
  if (s.phase === 'fortify') {
    if (a.type === 'end') return nextTurn(s);
    if (a.type !== 'fortify') throw new Error('Fortify once, or end your turn.');
    const n = Number(a.n) || 0; if (s.own[a.from] !== p || s.own[a.to] !== p || a.from === a.to || !connected(s, p, a.from, a.to)) throw new Error('Move between your own connected territories.');
    if (n < 1 || n > s.army[a.from] - 1) throw new Error('Leave at least one army behind.');
    s.army[a.from] -= n; s.army[a.to] += n; say(s, `${p} fortifies ${a.to}.`); return nextTurn(s);
  }
  throw new Error('Not now.');
}
function view(s, p) {
  return {
    type: 'risk', players: s.players, turn: currentPlayer(s), phase: s.phase, reserve: s.reserve, round: s.round, rules: s.rules, status: s.status, winners: s.winners, moveNo: s.moveNo,
    own: s.own, army: s.army, adj: ADJ, continents: Object.fromEntries(Object.entries(CONT).map(([k, [b, ts]]) => [k, { bonus: b, ts }])),
    hand: s.players.includes(p) ? s.hands[p] : [], handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), nextTrade: tradeValue(s.trades),
    pendingMove: s.pendingMove, lastBattle: s.lastBattle, out: s.out, log: s.log.slice(-10),
    counts: Object.fromEntries(s.players.map((q) => [q, { t: T.filter((t) => s.own[t] === q).length, a: T.filter((t) => s.own[t] === q).reduce((n, t) => n + s.army[t], 0) }])),
  };
}
module.exports = {
  name: 'Risk', minPlayers: 2, maxPlayers: 6, options, create, move, view, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `${s.winners.join(' and ')} won.` : `Round ${s.round}: ${cur(s)}'s turn.`),
  turnMessage: () => 'Your turn in Risk.',
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, T.filter((t) => s.own[t] === q).length])), lowWins: false }),
  T, ADJ, CONT, isSet, connected,
};

'use strict';
// Fishing games: Scopa, Escoba and Casino. Play a card from your hand to capture table cards that
// match it (or add up to it), or lay it on the table. Clearing the table is a sweep. When the deck runs
// out, whoever captured last takes what's left, and the hand is scored.
const L = require('../lib');

// Italian/Spanish 40-card deck: ace to 7, jack (8), queen (9), king (10).
const deck40 = () => L.deck().filter((c) => c.r < 8 || c.r > 10).map((c, i) => ({ ...c, id: i }));
const v40 = (c) => (c.r === 14 ? 1 : c.r <= 7 ? c.r : c.r - 3);
const vCasino = (c) => (c.r === 14 ? 1 : c.r);

function subsets(cards, max = 1 << 12) {
  const out = []; const n = Math.min(cards.length, 12);
  for (let m = 1; m < (1 << n) && out.length < max; m++) { const g = []; for (let i = 0; i < n; i++) if (m & (1 << i)) g.push(cards[i]); out.push(g); }
  return out;
}
const sum = (g, val) => g.reduce((a, c) => a + val(c), 0);

const SPECS = {
  scopa: {
    name: 'Scopa', deck: deck40, hand: 3, table: 4, target: 11, sizes: [2, 4], sweep: 'scopa', val: v40,
    // A single card of equal value has to be taken if there is one; otherwise any set adding up to it.
    captures(card, table) {
      const v = v40(card);
      const single = table.filter((c) => v40(c) === v);
      if (single.length) return single.map((c) => [c]);
      return subsets(table).filter((g) => g.length > 1 && sum(g, v40) === v);
    },
    mustCapture: true,
    score(taken, sweeps, players, groups) {
      const pts = {}; const notes = [];
      const of = (g) => g.flatMap((p) => taken[p]);
      const most = (f, label) => { const vals = groups.map((g) => f(of(g))); const top = Math.max(...vals); if (vals.filter((x) => x === top).length === 1) { const g = groups[vals.indexOf(top)]; for (const p of g) pts[p] = (pts[p] || 0) + 1; notes.push(`${label}: ${g.join(' & ')}`); } };
      most((cs) => cs.length, 'Most cards');
      most((cs) => cs.filter((c) => c.s === 'D').length, 'Most coins (diamonds)');
      const sb = groups.find((g) => of(g).some((c) => c.s === 'D' && c.r === 7)); if (sb) { for (const p of sb) pts[p] = (pts[p] || 0) + 1; notes.push(`Settebello: ${sb.join(' & ')}`); }
      // Primiera, simplified: most 7s, then most 6s.
      most((cs) => cs.filter((c) => c.r === 7).length * 10 + cs.filter((c) => c.r === 6).length, 'Primiera (sevens)');
      for (const g of groups) { const n = g.reduce((a, p) => a + sweeps[p], 0); if (n) { for (const p of g) pts[p] = (pts[p] || 0) + n; notes.push(`${n} scopa${n > 1 ? 's' : ''}: ${g.join(' & ')}`); } }
      return { pts, notes };
    },
  },
  escoba: {
    name: 'Escoba', deck: deck40, hand: 3, table: 4, target: 21, sizes: [2, 4], sweep: 'escoba', val: v40,
    // Your card plus table cards must add up to 15.
    captures(card, table) { const need = 15 - v40(card); return need > 0 ? subsets(table).filter((g) => sum(g, v40) === need) : []; },
    mustCapture: false,
    score(taken, sweeps, players, groups) {
      const pts = {}; const notes = [];
      const of = (g) => g.flatMap((p) => taken[p]);
      const add = (g, n, label) => { for (const p of g) pts[p] = (pts[p] || 0) + n; notes.push(`${label}: ${g.join(' & ')}`); };
      const most = (f, label) => { const vals = groups.map((g) => f(of(g))); const top = Math.max(...vals); if (vals.filter((x) => x === top).length === 1) add(groups[vals.indexOf(top)], 1, label); };
      most((cs) => cs.length, 'Most cards');
      most((cs) => cs.filter((c) => c.s === 'D').length, 'Most coins (diamonds)');
      const sb = groups.find((g) => of(g).some((c) => c.s === 'D' && c.r === 7)); if (sb) add(sb, 1, 'Seven of coins');
      for (const g of groups) { const n = of(g).filter((c) => c.r === 7).length; if (n === 4) add(g, 2, 'All four sevens'); }
      most((cs) => cs.filter((c) => c.r === 7).length, 'Most sevens');
      for (const g of groups) { const n = g.reduce((a, p) => a + sweeps[p], 0); if (n) add(g, n, `${n} escoba${n > 1 ? 's' : ''}`); }
      return { pts, notes };
    },
  },
  casino: {
    name: 'Casino', deck: () => L.deck(), hand: 4, table: 4, target: 21, sizes: [2, 3, 4], sweep: 'sweep', val: vCasino,
    // Face cards only pair with the same rank. Number cards take any number of groups that each add up
    // to the card (a single card of the same rank counts as a group).
    captures(card, table) {
      if (card.r >= 11 && card.r <= 13) { const same = table.filter((c) => c.r === card.r); return same.length ? [same] : []; }
      const v = vCasino(card); const nums = table.filter((c) => !(c.r >= 11 && c.r <= 13));
      const groups = subsets(nums).filter((g) => sum(g, vCasino) === v);
      // Best combination of disjoint groups: greedy by size, then all single options too.
      const out = groups.map((g) => g);
      const used = new Set(); const big = [];
      for (const g of [...groups].sort((a, b) => a.length - b.length)) if (g.every((c) => !used.has(c.id))) { g.forEach((c) => used.add(c.id)); big.push(...g); }
      if (big.length && !out.some((g) => g.length === big.length)) out.push(big);
      return out;
    },
    // A chosen set is legal when it splits into groups that each add up to the card.
    valid(card, take) {
      if (card.r >= 11 && card.r <= 13) return take.every((c) => c.r === card.r);
      if (take.some((c) => c.r >= 11 && c.r <= 13)) return false;
      const v = vCasino(card);
      const go = (rest) => { if (!rest.length) return true; const [f, ...others] = rest; for (const g of subsets(others)) { if (vCasino(f) + sum(g, vCasino) === v && go(others.filter((c) => !g.includes(c)))) return true; } return vCasino(f) === v && go(others); };
      return go(take);
    },
    mustCapture: false,
    score(taken, sweeps, players, groups) {
      const pts = {}; const notes = [];
      const of = (g) => g.flatMap((p) => taken[p]);
      const add = (g, n, label) => { for (const p of g) pts[p] = (pts[p] || 0) + n; notes.push(`${label}: ${g.join(' & ')}`); };
      const most = (f, n, label) => { const vals = groups.map((g) => f(of(g))); const top = Math.max(...vals); if (vals.filter((x) => x === top).length === 1) add(groups[vals.indexOf(top)], n, label); };
      most((cs) => cs.length, 3, 'Most cards (3)');
      most((cs) => cs.filter((c) => c.s === 'S').length, 1, 'Most spades');
      for (const g of groups) {
        const cs = of(g);
        if (cs.some((c) => c.s === 'D' && c.r === 10)) add(g, 2, 'Big Casino (10♦)');
        if (cs.some((c) => c.s === 'S' && c.r === 2)) add(g, 1, 'Little Casino (2♠)');
        const aces = cs.filter((c) => c.r === 14).length; if (aces) add(g, aces, `${aces} ace${aces > 1 ? 's' : ''}`);
        const n = g.reduce((a, p) => a + sweeps[p], 0); if (n) add(g, n, `${n} sweep${n > 1 ? 's' : ''}`);
      }
      return { pts, notes };
    },
  },
};

function make(type) {
  const S = SPECS[type];
  function create(players, opts = {}) {
    if (!S.sizes.includes(players.length)) throw new Error(`${S.name} is for ${S.sizes.join(' or ')} players.`);
    const s = { type, players: [...players], teams: players.length === 4 ? [[players[0], players[2]], [players[1], players[3]]] : null, scores: Object.fromEntries(players.map((p) => [p, 0])), dealer: L.rand(players.length), handNo: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: [] };
    void opts; deal(s); return s;
  }
  function deal(s) {
    s.deck = L.shuffle(S.deck()); s.table = s.deck.splice(0, S.table);
    // Scopa and Escoba redeal if the table starts with too many kings/sweep-able cards; keep it simple:
    s.hands = {}; for (const p of s.players) s.hands[p] = s.deck.splice(0, S.hand);
    s.taken = Object.fromEntries(s.players.map((p) => [p, []])); s.sweeps = Object.fromEntries(s.players.map((p) => [p, 0]));
    s.lastTaker = null; s.turn = (s.dealer + 1) % s.players.length;
    s.log.push(`Hand ${s.handNo + 1} dealt.`);
  }
  const groupsOf = (s) => s.teams || s.players.map((p) => [p]);
  function endHand(s) {
    if (s.table.length && s.lastTaker) { s.taken[s.lastTaker].push(...s.table); s.log.push(`${s.lastTaker} takes the last ${s.table.length} card${s.table.length > 1 ? 's' : ''}.`); s.table = []; }
    const { pts, notes } = S.score(s.taken, s.sweeps, s.players, groupsOf(s));
    for (const p of s.players) s.scores[p] += pts[p] || 0;
    s.history.push({ hand: s.handNo, notes, results: Object.fromEntries(s.players.map((p) => [p, { points: pts[p] || 0, total: s.scores[p], cards: s.taken[p].length }])) });
    s.log.push(notes.join(', ') || 'No points this hand.');
    const top = Math.max(...Object.values(s.scores));
    if (top >= S.target) {
      const lead = groupsOf(s).filter((g) => s.scores[g[0]] === top);
      if (lead.length === 1) { s.status = 'finished'; s.winners = [...lead[0]]; s.log.push(`${s.winners.join(' and ')} win${s.winners.length > 1 ? '' : 's'}!`); return; }
    }
    s.handNo++; s.dealer = (s.dealer + 1) % s.players.length; deal(s);
  }
  function legalTakes(s, card) { return S.captures(card, s.table); }
  function move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    if (a.type !== 'play') throw new Error('Play a card.');
    const card = s.hands[p].find((c) => c.id === a.cardId); if (!card) throw new Error("That card isn't in your hand.");
    const options = legalTakes(s, card);
    let take = null;
    if (Array.isArray(a.take) && a.take.length) {
      take = a.take.map((id) => s.table.find((c) => c.id === id));
      if (take.some((c) => !c) || new Set(a.take).size !== a.take.length) throw new Error('Pick cards that are on the table.');
      const ok = S.valid ? S.valid(card, take) : options.some((g) => g.length === take.length && g.every((c) => take.includes(c)));
      if (!ok) throw new Error(type === 'escoba' ? 'Your card and the ones you take must add up to 15.' : "Those cards don't match or add up to your card.");
    } else if (a.trail) {
      if (S.mustCapture && options.length) throw new Error('You have to capture when you can.');
    } else if (options.length) {
      // No pick: take the best-looking capture (most cards, then point cards).
      const worth = (g) => g.length * 10 + g.filter((c) => c.s === 'D').length * 2 + g.filter((c) => c.r === 7 || (c.s === 'D' && c.r === 10) || (c.s === 'S' && c.r === 2) || c.r === 14).length * 3;
      take = [...options].sort((x, y) => worth(y) - worth(x))[0];
    }
    s.hands[p] = s.hands[p].filter((c) => c !== card); s.moveNo++;
    const lastPlay = !s.deck.length && s.players.every((q) => !s.hands[q].length);
    if (take) {
      s.table = s.table.filter((c) => !take.includes(c)); s.taken[p].push(card, ...take); s.lastTaker = p;
      const swept = !s.table.length && !lastPlay;
      if (swept) s.sweeps[p]++;
      s.last = { player: p, card, took: take, sweep: swept };
      s.log.push(`${p} played ${L.describe ? L.describe(card) : card.r} and took ${take.length} card${take.length > 1 ? 's' : ''}${swept ? ` — ${S.sweep}!` : ''}.`);
    } else {
      s.table.push(card); s.last = { player: p, card, took: [] }; s.log.push(`${p} laid a card on the table.`);
    }
    if (s.players.every((q) => !s.hands[q].length)) {
      if (s.deck.length) { for (const q of s.players) s.hands[q] = s.deck.splice(0, S.hand); }
      else return endHand(s);
    }
    s.turn = (s.turn + 1) % s.players.length;
  }
  const waitingOn = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
  function view(s, p) {
    const mine = s.status === 'active' && s.players[s.turn] === p;
    const opts = mine ? Object.fromEntries(s.hands[p].map((c) => [c.id, legalTakes(s, c).map((g) => g.map((x) => x.id))])) : {};
    return { type, players: s.players, teams: s.teams, partner: s.teams ? s.teams.find((t) => t.includes(p)).find((q) => q !== p) : null, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s), dealer: s.players[s.dealer], hand: s.hands[p] || [], table: s.table, captures: opts, mustCapture: S.mustCapture, deckCount: s.deck.length, takenCounts: Object.fromEntries(s.players.map((q) => [q, s.taken[q].length])), sweeps: s.sweeps, handCounts: Object.fromEntries(s.players.map((q) => [q, s.hands[q].length])), scores: s.scores, target: S.target, history: s.history, handNo: s.handNo, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
  }
  return {
    name: S.name, minPlayers: Math.min(...S.sizes), maxPlayers: Math.max(...S.sizes), sizes: S.sizes, teamSizes: [4], teamsFor: (pl) => [[pl[0], pl[2]], [pl[1], pl[3]]],
    create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null,
    summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `${S.name}, hand ${s.handNo + 1}: ${groupsOf(s).map((g) => `${g.join(' & ')} ${s.scores[g[0]]}`).join(', ')}`),
    turnMessage: () => `Your turn in ${S.name}.`, finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }),
    fishSpec: S,
  };
}

module.exports = { scopa: make('scopa'), escoba: make('escoba'), casino: make('casino'), v40, vCasino };

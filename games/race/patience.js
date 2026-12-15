'use strict';
// Card solitaires built from one engine (tableau columns, free cells, foundations, stock and waste),
// each a race: everyone gets the same deal. Score = cards on the foundations.
const { makeRace, shuffle, rngFrom } = require('./core');
const RED = { H: 1, D: 1 };
function deck(n = 1, suits = ['S', 'H', 'D', 'C']) { const d = []; let id = 0; for (let k = 0; k < n; k++) for (const s of suits) for (let r = 1; r <= 13; r++) d.push({ id: id++, r, s, up: true }); return d; }
const top = (a) => a[a.length - 1];

// ---------- the variants ----------
// build: how tableau cards stack (alt colors / same suit / any suit / same suit up or down)
// groups: which runs move together: 'one', 'run' (any proper run), 'seq' (a proper run, limited by free cells), 'any' (any
//   face-up cards, like Yukon), 'suitrun' (a same-suit run, like Spider)
// empty: what may go in an empty column: 'any', 'king' or 'none'
// found: 'up' (ace to king by suit), 'runs' (complete king-to-ace runs leave the table), 'crescent'
const V = {
  klondike: { name: 'Solitaire', build: 'alt', groups: 'run', empty: 'king', cells: 0, found: 'up', stock: { draw: 1, redeals: Infinity },
    deal: (d) => { const t = []; let k = 0; for (let i = 0; i < 7; i++) { const col = d.slice(k, k + i + 1); k += i + 1; col.forEach((c, j) => { c.up = j === i; }); t.push(col); } return { tableau: t, stock: d.slice(k) }; },
    rules: ['Classic Klondike: seven columns, the last card of each face up; the rest is the stock.', 'Build down in alternating colours; move any face-up run. Only a king can fill an empty column.', 'Turn the stock one card at a time, as often as you like. Foundations go ace to king by suit.'] },
  freecell: { name: 'FreeCell', build: 'alt', groups: 'seq', empty: 'any', cells: 4, found: 'up',
    deal: (d) => ({ tableau: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => d.filter((_, k) => k % 8 === i)) }),
    rules: ['All 52 cards are dealt face up into eight columns. Four free cells hold one card each.', 'Build down in alternating colors. Move a run only as long as your free cells and empty columns would allow one card at a time.', 'Any card can fill an empty column. Get everything to the foundations, ace to king by suit.'] },
  'eight-off': { name: 'Eight Off', build: 'suit', groups: 'seq', empty: 'king', cells: 8, found: 'up',
    deal: (d) => ({ tableau: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => d.slice(i * 6, i * 6 + 6)), cells: [d[48], null, d[49], null, d[50], null, d[51], null] }),
    rules: ['Eight columns of six, all face up, and eight free cells — four already holding a card.', 'Build down in the same suit, one card at a time (runs move as far as free cells allow).', 'Only a king can fill an empty column. Foundations go ace to king by suit.'] },
  'seahaven-towers': { name: 'Seahaven Towers', build: 'suit', groups: 'seq', empty: 'king', cells: 4, found: 'up',
    deal: (d) => ({ tableau: Array.from({ length: 10 }, (_, i) => d.slice(i * 5, i * 5 + 5)), cells: [null, d[50], d[51], null] }),
    rules: ['Ten columns of five, face up, and four free cells (two start filled).', 'Build down in the same suit. Runs move as far as free cells allow.', 'Only a king can fill an empty column. Foundations go ace to king by suit.'] },
  'bakers-dozen': { name: "Baker's Dozen", build: 'any', groups: 'one', empty: 'none', cells: 0, found: 'up',
    deal: (d) => ({ tableau: Array.from({ length: 13 }, (_, i) => { const col = d.slice(i * 4, i * 4 + 4); const k = col.filter((c) => c.r === 13); return [...k, ...col.filter((c) => c.r !== 13)]; }) }),
    rules: ['Thirteen columns of four, face up; any kings are tucked to the bottom of their column.', 'Move one card at a time, building down regardless of suit.', 'Empty columns stay empty. Foundations go ace to king by suit.'] },
  'beleaguered-castle': { name: 'Beleaguered Castle', build: 'any', groups: 'one', empty: 'any', cells: 0, found: 'up',
    deal: (d) => { const aces = d.filter((c) => c.r === 1); const rest = d.filter((c) => c.r !== 1); return { tableau: Array.from({ length: 8 }, (_, i) => rest.slice(i * 6, i * 6 + 6)), found: aces.map((a) => [a]) }; },
    rules: ['The aces start on the foundations. The rest go face up into eight columns of six.', 'Move one card at a time, building down regardless of suit. Any card can fill an empty column.', 'Build the foundations up by suit to the kings.'] },
  'forty-thieves': { name: 'Forty Thieves', decks: 2, build: 'suit', groups: 'one', empty: 'any', cells: 0, found: 'up', stock: { draw: 1, redeals: 0 },
    deal: (d) => ({ tableau: Array.from({ length: 10 }, (_, i) => d.slice(i * 4, i * 4 + 4)), stock: d.slice(40) }),
    rules: ['Two decks. Ten columns of four, face up; the rest is the stock.', 'Build down in the same suit, one card at a time. Any card can fill an empty column.', 'Turn the stock one card at a time onto the waste — once through only. Eight foundations, ace to king by suit.'] },
  yukon: { name: 'Yukon', build: 'alt', groups: 'any', empty: 'king', cells: 0, found: 'up',
    deal: (d) => { let k = 0; const t = []; for (let i = 0; i < 7; i++) { const n = i === 0 ? 1 : i + 5; const col = d.slice(k, k + n); k += n; col.forEach((c, j) => { c.up = i === 0 || j >= i; }); t.push(col); } return { tableau: t }; },
    rules: ['Seven columns like Klondike, but all the cards are dealt: some face down, five face up in every column but the first.', 'Build down in alternating colors. You can move any face-up card together with everything on top of it, in order or not.', 'Only a king can fill an empty column. Foundations go ace to king by suit.'] },
  'russian-solitaire': { name: 'Russian Solitaire', build: 'suit', groups: 'any', empty: 'king', cells: 0, found: 'up',
    deal: (d) => V.yukon.deal(d),
    rules: ['Laid out like Yukon: all cards dealt into seven columns, face up from the second card on.', 'Build down in the same suit. Any face-up card can move together with everything on top of it.', 'Only a king can fill an empty column. Foundations go ace to king by suit.'] },
  scorpion: { name: 'Scorpion', build: 'suit', groups: 'any', empty: 'king', cells: 0, found: 'runs', stock: { deal3: true },
    deal: (d) => { const t = []; for (let i = 0; i < 7; i++) { const col = d.slice(i * 7, i * 7 + 7); col.forEach((c, j) => { c.up = i >= 4 || j >= 3; }); t.push(col); } return { tableau: t, stock: d.slice(49) }; },
    rules: ['Seven columns of seven; in the first four, three cards start face down. Three cards wait in the stock.', 'Build down in the same suit. Any face-up card can move with everything on top of it.', 'Only a king can fill an empty column. Tap the stock once to deal its three cards onto the first three columns.', 'A complete king-to-ace run in one suit leaves the table. Clear all four suits.'] },
  spider: { name: 'Spider', decks: 2, build: 'any', groups: 'suitrun', empty: 'any', cells: 0, found: 'runs', stock: { dealRow: true }, options: [{ id: 'suits', label: 'Suits', choices: ['1', '2', '4'], default: '2' }],
    deal: (d) => { const t = []; let k = 0; for (let i = 0; i < 10; i++) { const n = i < 4 ? 6 : 5; const col = d.slice(k, k + n); k += n; col.forEach((c, j) => { c.up = j === n - 1; }); t.push(col); } return { tableau: t, stock: d.slice(k).map((c) => ({ ...c, up: true })) }; },
    rules: ['Two decks\' worth of cards (in one, two or four suits). Ten columns, only the top card face up; 50 cards in the stock.', 'Build down regardless of suit, but only a run in one suit moves together.', 'Tap the stock to deal one card onto every column. A full king-to-ace run in one suit leaves the table. Clear all eight.'] },
  canfield: { name: 'Canfield', build: 'alt', groups: 'all', empty: 'reserve', cells: 0, found: 'base', wrap: true, stock: { draw: 3, redeals: Infinity },
    deal: (d) => ({ reserve: d.slice(0, 13).map((c, i) => ({ ...c, up: i === 12 })), found: [[d[13]], [], [], []], tableau: [[d[14]], [d[15]], [d[16]], [d[17]]], stock: d.slice(18) }),
    rules: ['Thirteen cards in the reserve (top card showing), one card starts the foundations and sets their base rank, four tableau cards, and the rest is the stock.', 'Build the tableau down in alternating colors, turning the corner from ace to king. Move whole columns only. An empty column is filled from the reserve.', 'Turn the stock three at a time, as often as you like. Foundations build up by suit from the base rank, wrapping king to ace.'] },
  crescent: { name: 'Crescent', decks: 2, build: 'updown', groups: 'one', empty: 'none', cells: 0, found: 'crescent', redeals: 3,
    deal: (d) => { const aces = []; const kings = []; const rest = []; for (const c of d) { if (c.r === 1 && aces.filter((a) => a.s === c.s).length === 0) aces.push(c); else if (c.r === 13 && kings.filter((a) => a.s === c.s).length === 0) kings.push(c); else rest.push(c); } return { found: [...aces.map((a) => [a]), ...kings.map((k) => [k])], tableau: Array.from({ length: 16 }, (_, i) => rest.slice(i * 6, i * 6 + 6)) }; },
    rules: ['Two decks. One ace and one king of each suit start the eight foundations: the aces build up, the kings build down, by suit.', 'Sixteen piles of six, face up. Move the top card of a pile onto another pile\'s top card of the same suit, one rank higher or lower.', 'Empty piles stay empty. Three times you can shuffle the piles: each pile\'s bottom card moves to its top.'] },
  'la-belle-lucie': { name: 'La Belle Lucie', build: 'suit', groups: 'one', empty: 'none', cells: 0, found: 'up', redeals: 2, fans: true,
    deal: (d) => ({ tableau: Array.from({ length: 18 }, (_, i) => d.slice(i * 3, i * 3 + 3)).filter((x) => x.length) }),
    rules: ['Seventeen fans of three cards and one of one, all face up.', 'Only the top card of a fan moves. Build down in the same suit. Empty fans stay empty.', 'Twice you can gather the fans, shuffle, and deal them again in threes. Foundations go ace to king by suit.'] },
};

// ---------- the engine ----------
function fits(rule, under, card) {
  if (!under) return false;
  if (rule.build === 'updown') return under.s === card.s && Math.abs(under.r - card.r) === 1;
  const down = under.r === card.r + 1 || (rule.wrap && under.r === 1 && card.r === 13);
  if (!down) return false;
  if (rule.build === 'alt') return !RED[under.s] !== !RED[card.s];
  if (rule.build === 'suit') return under.s === card.s;
  return true;
}
function isRun(rule, cards) {
  for (let i = 1; i < cards.length; i++) {
    const a = cards[i - 1]; const b = cards[i];
    if (rule.groups === 'suitrun' ? !(a.s === b.s && a.r === b.r + 1) : !fits(rule, a, b)) return false;
  }
  return cards.every((c) => c.up);
}
function foundFor(b, rule, card) {
  for (let i = 0; i < b.found.length; i++) {
    const f = b.found[i];
    if (rule.found === 'crescent') { if (!f.length) continue; const t = top(f); const upPile = f[0].r === 1; if (t.s === card.s && (upPile ? card.r === t.r + 1 : card.r === t.r - 1)) return i; continue; }
    if (rule.found === 'base') { const base = b.found[0][0].r; if (!f.length) { if (card.r === base) return i; continue; } const t = top(f); if (t.s === card.s && (t.r % 13) + 1 === card.r) return i; continue; }
    if (!f.length) { if (card.r === 1) return i; continue; }
    const t = top(f); if (t.s === card.s && t.r + 1 === card.r) return i;
  }
  return -1;
}
function maxMove(b, rule, toEmpty) {
  if (rule.groups !== 'seq') return Infinity;
  const freeCells = b.cells.filter((c) => !c).length; const emptyCols = b.tableau.filter((c) => !c.length).length - (toEmpty ? 1 : 0);
  return (freeCells + 1) * 2 ** Math.max(0, emptyCols);
}
function settle(b, rule) {
  for (const col of b.tableau) if (col.length && !top(col).up) top(col).up = true;
  if (rule.found === 'runs') {
    for (const col of b.tableau) {
      if (col.length >= 13) { const run = col.slice(-13); if (run[0].r === 13 && isRun({ ...rule, groups: 'suitrun' }, run)) { col.splice(-13); b.runs++; b.found.push(run); } }
    }
    for (const col of b.tableau) if (col.length && !top(col).up) top(col).up = true;
  }
  if (rule.empty === 'reserve') b.tableau.forEach((col, i) => { if (!col.length) { if (b.reserve.length) { col.push({ ...b.reserve.pop(), up: true }); if (b.reserve.length) top(b.reserve).up = true; } } });
}
// For the games that clear whole runs, partial progress counts too: each card sitting on the next card
// up in its own suit (face up) is worth a point, a cleared run 100.
function linked(b) { let n = 0; for (const col of b.tableau) for (let i = 1; i < col.length; i++) { const a = col[i - 1]; const c = col[i]; if (a.up && c.up && a.s === c.s && a.r === c.r + 1) n++; } return n; }
function homeCount(b, rule) { return rule.found === 'runs' ? b.runs * 13 : b.found.reduce((a, f) => a + f.length, 0); }
function source(b, rule, from, n) {
  // Returns { cards, take() } for the cards picked up.
  if (from[0] === 't') { const col = b.tableau[Number(from.slice(1))]; if (!col) throw new Error('Pick a column.'); const k = n || 1; if (k > col.length) throw new Error('Not that many cards.'); const cards = col.slice(-k); return { cards, take: () => col.splice(-k), col: true }; }
  if (from[0] === 'c') { const i = Number(from.slice(1)); const c = b.cells[i]; if (!c) throw new Error('That cell is empty.'); return { cards: [c], take: () => { b.cells[i] = null; return [c]; } }; }
  if (from === 'w') { if (!b.waste.length) throw new Error('The waste is empty.'); return { cards: [top(b.waste)], take: () => [b.waste.pop()] }; }
  if (from === 'r') { if (!b.reserve.length) throw new Error('The reserve is empty.'); return { cards: [top(b.reserve)], take: () => { const c = b.reserve.pop(); if (b.reserve.length) top(b.reserve).up = true; return [{ ...c, up: true }]; } }; }
  throw new Error('Pick some cards to move.');
}
function makeVariant(type) {
  const rule = V[type];
  const spec = {
    type, name: rule.name, options: rule.options || [], noun: 'deal',
    init(rand, rules) {
      const suits = rule.options && rules.suits ? { 1: ['S'], 2: ['S', 'H'], 4: ['S', 'H', 'D', 'C'] }[rules.suits] : ['S', 'H', 'D', 'C'];
      let d;
      if (type === 'spider') { d = []; let id = 0; const per = 104 / (suits.length * 13); for (let k = 0; k < per; k++) for (const s of suits) for (let r = 1; r <= 13; r++) d.push({ id: id++, r, s, up: true }); }
      else d = deck(rule.decks || 1);
      shuffle(d, rand);
      const nFound = rule.found === 'runs' ? 0 : (rule.decks || 1) * 4;
      const b = { tableau: [], cells: Array(rule.cells || 0).fill(null), found: Array.from({ length: nFound }, () => []), stock: [], waste: [], reserve: [], runs: 0, redealsLeft: rule.redeals || 0, redealSeed: Math.floor(rand() * 2 ** 31), passes: 0, stuckPasses: 0, last: null, total: d.length, deal3Used: false };
      Object.assign(b, rule.deal(d.map((c) => ({ ...c }))));
      if (rule.found === 'runs') b.found = [];
      settle(b, rule); return b;
    },
    move(b, a) {
      if (a.type === 'draw') {
        if (rule.stock && rule.stock.dealRow) { if (!b.stock.length) throw new Error('The stock is empty.'); for (const col of b.tableau) if (b.stock.length) col.push({ ...b.stock.pop(), up: true }); settle(b, rule); b.last = null; return; }
        if (rule.stock && rule.stock.deal3) { if (!b.stock.length) throw new Error('The stock is empty.'); for (let i = 0; i < 3 && b.stock.length; i++) b.tableau[i].push({ ...b.stock.pop(), up: true }); settle(b, rule); return; }
        if (!rule.stock) throw new Error('There is no stock in this game.');
        if (!b.stock.length) {
          if (!b.waste.length) throw new Error('Nothing left to turn.');
          if (b.passes >= (rule.stock.redeals === Infinity ? 1e9 : rule.stock.redeals)) throw new Error('No more passes through the stock.');
          b.stock = b.waste.reverse(); b.waste = []; b.passes++; b.stuckPasses++; return;
        }
        for (let i = 0; i < rule.stock.draw && b.stock.length; i++) b.waste.push(b.stock.pop());
        return;
      }
      if (a.type === 'redeal') {
        if (!b.redealsLeft) throw new Error('No redeals left.'); b.redealsLeft--;
        if (type === 'crescent') { for (const col of b.tableau) if (col.length > 1) col.push(col.shift()); return; }
        const all = b.tableau.flat(); shuffle(all, rngFrom(b.redealSeed + b.redealsLeft)); b.tableau = []; for (let i = 0; i < all.length; i += 3) b.tableau.push(all.slice(i, i + 3)); return;
      }
      if (a.type !== 'move') throw new Error('Move some cards.');
      const src = source(b, rule, String(a.from), Number(a.n) || 1);
      const cards = src.cards;
      if (src.col && cards.length > 1) {
        if (rule.groups === 'one') throw new Error('Move one card at a time.');
        if (rule.groups === 'all' && cards.length !== b.tableau[Number(a.from.slice(1))].length) throw new Error('Move the whole column.');
        if (rule.groups !== 'any' && rule.groups !== 'all' && !isRun(rule, cards)) throw new Error("Those cards aren't a run you can move together.");
        if (!cards[0].up) throw new Error("You can't move face-down cards.");
      }
      if (!cards[0].up) throw new Error("That card is face down.");
      const to = String(a.to);
      if (to === 'f' || to[0] === 'f') {
        if (cards.length !== 1) throw new Error('One card at a time to the foundations.');
        if (rule.found === 'runs') throw new Error('Complete runs leave the table by themselves.');
        const fi = to === 'f' ? foundFor(b, rule, cards[0]) : (foundFor(b, rule, cards[0]) === Number(to.slice(1)) ? Number(to.slice(1)) : -1);
        if (fi < 0) throw new Error("That card can't go on a foundation yet.");
        src.take(); b.found[fi].push({ ...cards[0], up: true }); b.stuckPasses = 0;
      } else if (to[0] === 'c') {
        const i = Number(to.slice(1)); if (!(i >= 0 && i < b.cells.length)) throw new Error('Pick a free cell.'); if (b.cells[i]) throw new Error('That cell is taken.'); if (cards.length !== 1) throw new Error('One card per cell.');
        src.take(); b.cells[i] = cards[0];
      } else if (to[0] === 't') {
        const i = Number(to.slice(1)); const col = b.tableau[i]; if (!col) throw new Error('Pick a column.');
        if (String(a.from) === to) throw new Error('Pick a different column.');
        if (!col.length) {
          if (rule.empty === 'none' || (rule.empty === 'reserve' && b.reserve.length)) throw new Error(rule.empty === 'reserve' ? 'Empty columns fill from the reserve.' : "Empty columns can't be filled here.");
          if (rule.empty === 'king' && cards[0].r !== 13) throw new Error('Only a king can go in an empty column.');
          if (cards.length > maxMove(b, rule, true)) throw new Error('Not enough free cells to move that many.');
        } else {
          if (!fits(rule, top(col), cards[0])) throw new Error(rule.build === 'alt' ? 'Build down in alternating colors.' : rule.build === 'suit' ? 'Build down in the same suit.' : rule.build === 'updown' ? 'Same suit, one higher or lower.' : 'Build down, one rank lower.');
          if (cards.length > maxMove(b, rule, false)) throw new Error('Not enough free cells to move that many.');
        }
        src.take(); col.push(...cards.map((c) => ({ ...c, up: true })));
      } else throw new Error('Pick where to put them.');
      b.last = { from: String(a.from), to, n: cards.length };
      settle(b, rule);
    },
    done: (b) => homeCount(b, rule) === b.total,
    score: (b) => (rule.found === 'runs' ? b.runs * 100 + linked(b) : homeCount(b, rule)),
    scoreText: (b) => (homeCount(b, rule) === b.total ? 'solved it' : rule.found === 'runs' ? `${b.runs} of ${b.total / 13} runs, ${linked(b)} cards in suit order` : `${homeCount(b, rule)} of ${b.total} cards home`),
    progress: (b) => (rule.found === 'runs' ? `${b.runs}/${b.total / 13} runs` : `${homeCount(b, rule)}/${b.total}`),
    view(b) {
      const hide = (c) => (c.up ? c : { id: c.id, up: false });
      return { variant: type, rules: rule.rules, build: rule.build, groups: rule.groups, empty: rule.empty, found: rule.found, wrap: !!rule.wrap, fans: !!rule.fans,
        tableau: b.tableau.map((col) => col.map(hide)), cells: b.cells, foundations: b.found.map((f) => (f.length ? top(f) : null)), foundCounts: b.found.map((f) => f.length), base: rule.found === 'base' && b.found[0][0] ? b.found[0][0].r : null,
        stock: b.stock.length, waste: b.waste.slice(-3), reserve: b.reserve.length ? top(b.reserve) : null, reserveCount: b.reserve.length, runs: b.runs,
        hasStock: !!rule.stock, stockKind: rule.stock ? (rule.stock.dealRow ? 'row' : rule.stock.deal3 ? 'three' : 'waste') : null, redealsLeft: b.redealsLeft, canRedeal: !!rule.redeals,
        passesLeft: rule.stock && rule.stock.redeals !== undefined ? (rule.stock.redeals === Infinity ? 99 : rule.stock.redeals - b.passes) : 0, stuckPasses: b.stuckPasses,
        home: homeCount(b, rule), total: b.total, last: b.last };
    },
  };
  return makeRace(spec);
}
module.exports = Object.fromEntries(Object.keys(V).map((k) => [k, makeVariant(k)]));
module.exports._internals = { V, fits, isRun, foundFor, maxMove };

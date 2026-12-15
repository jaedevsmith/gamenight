'use strict';
// Coup, 2 to 6 players. Everyone has two face-down influence cards and 2 coins. Lose both and you're
// out; the last one standing wins. 15 cards: three each of Duke, Assassin, Captain, Ambassador, Contessa.
// On your turn take one action:
//   Income +1. Foreign aid +2 (any Duke can block). Coup: pay 7, someone loses an influence (must, at 10+).
//   Claim a role (true or not): Duke tax +3; Assassin pays 3 to make someone lose an influence (their
//   Contessa blocks); Captain steals 2 (their Captain or Ambassador blocks); Ambassador draws 2 and puts 2 back.
// Anyone can challenge a claim (a role or a block). If the claim was true, the challenger loses an
// influence and the card is swapped for a new one; if it was a bluff, the bluffer loses one and it fails.
// Everyone answers at once: challenges come before blocks.
const L = require('../lib');
const ROLES = ['Duke', 'Assassin', 'Captain', 'Ambassador', 'Contessa'];
const ACTS = {
  income: { name: 'Income' }, aid: { name: 'Foreign aid', blockBy: ['Duke'], anyBlock: true }, coup: { name: 'Coup', cost: 7, target: true },
  tax: { name: 'Tax', role: 'Duke' }, assassinate: { name: 'Assassinate', role: 'Assassin', cost: 3, target: true, blockBy: ['Contessa'] },
  steal: { name: 'Steal', role: 'Captain', target: true, blockBy: ['Captain', 'Ambassador'] }, exchange: { name: 'Exchange', role: 'Ambassador' },
};

function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('Coup is for 2 to 6 players.');
  const d = []; let id = 0; for (const r of ROLES) for (let i = 0; i < 3; i++) d.push({ id: id++, r });
  const s = { type: 'coup', players: [...players], deck: L.shuffle(d), cards: {}, coins: {}, turn: L.rand(players.length), cur: null, queue: [], wait: null, moveNo: 0, last: null, status: 'active', winners: [], log: [] };
  for (const p of players) { s.cards[p] = s.deck.splice(0, 2).map((c) => ({ ...c, up: false })); s.coins[p] = players.length === 2 ? 1 : 2; }
  return s;
}
const alive = (s, p) => s.cards[p].some((c) => !c.up);
const living = (s) => s.players.filter((p) => alive(s, p));
const holds = (s, p, r) => s.cards[p].some((c) => !c.up && c.r === r);
function proveAndSwap(s, p, r) {
  const i = s.cards[p].findIndex((c) => !c.up && c.r === r); const [c] = s.cards[p].splice(i, 1);
  s.deck.push({ id: c.id, r: c.r }); s.deck = L.shuffle(s.deck); const n = s.deck.pop(); s.cards[p].push({ ...n, up: false });
}
function nextTurn(s) {
  const left = living(s);
  if (left.length <= 1) { s.status = 'finished'; s.winners = left; s.log.push(`${left[0]} is the last one standing!`); return; }
  let i = s.turn; do { i = (i + 1) % s.players.length; } while (!alive(s, s.players[i]));
  s.turn = i; s.cur = null;
}
// Run queued steps until someone has to decide something.
function run(s) {
  while (s.queue.length && s.status === 'active') {
    const t = s.queue[0];
    if (t.k === 'lose') {
      if (!alive(s, t.p)) { s.queue.shift(); continue; }
      const hidden = s.cards[t.p].filter((c) => !c.up);
      if (hidden.length === 1) { hidden[0].up = true; s.queue.shift(); s.log.push(`${t.p} loses the ${hidden[0].r}${alive(s, t.p) ? '' : ' and is out'}.`); if (living(s).length <= 1) { s.queue = []; nextTurn(s); return; } continue; }
      s.wait = { k: 'lose', p: t.p }; return;
    }
    if (t.k === 'exchange') {
      if (!alive(s, t.p)) { s.queue.shift(); continue; }
      if (!s.drawn) s.drawn = [s.deck.pop(), s.deck.pop()];
      s.wait = { k: 'exchange', p: t.p }; return;
    }
    s.queue.shift();
    if (t.k === 'effect') effect(s);
    else if (t.k === 'blocks') blockStage(s);
    else if (t.k === 'fail') { if (s.cur.refund) s.coins[s.cur.actor] += s.cur.refund; s.log.push(`The ${ACTS[s.cur.act].name.toLowerCase()} fails.`); }
    else if (t.k === 'next') { nextTurn(s); return; }
    if (s.wait) return;
  }
}
function effect(s) {
  const { act, actor, target } = s.cur;
  if (act === 'aid') s.coins[actor] += 2;
  else if (act === 'tax') s.coins[actor] += 3;
  else if (act === 'steal') { const n = Math.min(2, s.coins[target]); s.coins[target] -= n; s.coins[actor] += n; s.log.push(`${actor} steals ${n} from ${target}.`); }
  else if (act === 'assassinate' || act === 'coup') s.queue.unshift({ k: 'lose', p: target });
  else if (act === 'exchange') s.queue.unshift({ k: 'exchange', p: actor });
}
function blockStage(s) {
  const c = s.cur; const blocks = Object.entries(c.responses).filter(([, r]) => r.type === 'block');
  if (!blocks.length || (c.target && !alive(s, c.target))) { s.queue.unshift({ k: 'effect' }); return; }
  const order = (p) => (s.players.indexOf(p) - s.players.indexOf(c.actor) + s.players.length) % s.players.length;
  const [blocker, r] = blocks.sort((a, b) => order(a[0]) - order(b[0]))[0];
  c.block = { by: blocker, as: r.as }; c.stage = 'block'; c.responses = {};
  c.refund = 0; // a blocked assassination keeps the coins spent
  s.log.push(`${blocker} blocks, claiming the ${r.as}.`);
  s.wait = { k: 'respond' };
}
const responders = (s) => {
  const c = s.cur; if (!c || !s.wait || s.wait.k !== 'respond') return [];
  const claimant = c.stage === 'block' ? c.block.by : c.actor;
  return living(s).filter((p) => p !== claimant && !(p in c.responses));
};
function options(s, p) {
  const c = s.cur; const A = ACTS[c.act]; const out = ['allow'];
  if (c.stage === 'block') { out.push('challenge'); return out; }
  if (A.role) out.push('challenge');
  if (A.blockBy && (A.anyBlock || p === c.target)) out.push('block');
  return out;
}
function settleResponses(s) {
  const c = s.cur; s.wait = null;
  const order = (p) => (s.players.indexOf(p) - s.players.indexOf(c.actor) + s.players.length) % s.players.length;
  const challenger = Object.entries(c.responses).filter(([, r]) => r.type === 'challenge').map(([p]) => p).sort((a, b) => order(a) - order(b))[0];
  if (c.stage === 'block') {
    if (!challenger) { s.queue = [{ k: 'fail' }, { k: 'next' }]; return run(s); }
    const b = c.block; c.lastChallenge = { by: challenger, of: b.by, role: b.as };
    if (holds(s, b.by, b.as)) { s.log.push(`${challenger} challenges ${b.by}'s ${b.as} — and it was real!`); c.lastChallenge.real = true; proveAndSwap(s, b.by, b.as); s.queue = [{ k: 'lose', p: challenger }, { k: 'fail' }, { k: 'next' }]; }
    else { s.log.push(`${challenger} challenges ${b.by}'s ${b.as} — a bluff!`); c.lastChallenge.real = false; s.queue = [{ k: 'lose', p: b.by }, { k: 'effect' }, { k: 'next' }]; }
    return run(s);
  }
  const role = ACTS[c.act].role;
  if (challenger) {
    c.lastChallenge = { by: challenger, of: c.actor, role };
    if (holds(s, c.actor, role)) { s.log.push(`${challenger} challenges ${c.actor}'s ${role} — and it was real!`); c.lastChallenge.real = true; proveAndSwap(s, c.actor, role); s.queue = [{ k: 'lose', p: challenger }, { k: 'blocks' }, { k: 'next' }]; }
    else { s.log.push(`${challenger} challenges ${c.actor}'s ${role} — a bluff!`); c.lastChallenge.real = false; s.queue = [{ k: 'lose', p: c.actor }, { k: 'fail' }, { k: 'next' }]; }
    // Blocks only count if the claim survived; drop challenges from the list so blockStage sees blocks only.
    return run(s);
  }
  s.queue = [{ k: 'blocks' }, { k: 'next' }]; return run(s);
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  s.moveNo++;
  if (s.wait && s.wait.k === 'lose') {
    if (s.wait.p !== p) throw new Error(`Waiting on ${s.wait.p} to lose an influence.`);
    const c = s.cards[p].find((x) => !x.up && x.id === a.cardId); if (a.type !== 'lose' || !c) throw new Error('Pick one of your face-down cards to turn up.');
    c.up = true; s.log.push(`${p} loses the ${c.r}${alive(s, p) ? '' : ' and is out'}.`); s.queue.shift(); s.wait = null;
    if (living(s).length <= 1) { s.queue = []; nextTurn(s); return; }
    return run(s);
  }
  if (s.wait && s.wait.k === 'exchange') {
    if (s.wait.p !== p) throw new Error(`Waiting on ${p} to exchange.`);
    const hidden = s.cards[p].filter((c) => !c.up); const pool = [...hidden, ...s.drawn];
    const keep = (a.keep || []).map((id) => pool.find((c) => c.id === id));
    if (a.type !== 'exchange' || keep.length !== hidden.length || keep.some((c) => !c) || new Set(a.keep).size !== keep.length) throw new Error(`Keep ${hidden.length} card${hidden.length > 1 ? 's' : ''}.`);
    for (const c of pool) if (!keep.includes(c)) s.deck.push({ id: c.id, r: c.r });
    s.deck = L.shuffle(s.deck); s.cards[p] = [...s.cards[p].filter((c) => c.up), ...keep.map((c) => ({ id: c.id, r: c.r, up: false }))];
    s.drawn = null; s.wait = null; s.queue.shift(); s.log.push(`${p} exchanged cards.`);
    return run(s);
  }
  if (s.wait && s.wait.k === 'respond') {
    if (!responders(s).includes(p)) throw new Error("You don't need to answer this.");
    const ok = options(s, p); if (!ok.includes(a.type)) throw new Error(`You can ${ok.join(', ')}.`);
    if (a.type === 'block') { const A = ACTS[s.cur.act]; if (!A.blockBy.includes(a.as)) throw new Error(`Block with the ${A.blockBy.join(' or ')}.`); }
    s.cur.responses[p] = { type: a.type, as: a.as };
    if (a.type === 'challenge') return settleResponses(s); // one challenge settles it
    if (!responders(s).length) settleResponses(s);
    return;
  }
  // A new action.
  if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
  const A = ACTS[a.act]; if (a.type !== 'act' || !A) throw new Error('Choose an action.');
  if (s.coins[p] >= 10 && a.act !== 'coup') throw new Error('With 10 or more coins you have to coup.');
  if (A.cost && s.coins[p] < A.cost) throw new Error(`${A.name} costs ${A.cost}.`);
  if (A.target && (!s.players.includes(a.target) || a.target === p || !alive(s, a.target))) throw new Error('Pick another player who is still in.');
  if (a.act === 'steal' && s.coins[a.target] === 0) throw new Error('They have no coins to steal.');
  s.coins[p] -= A.cost || 0;
  s.cur = { act: a.act, actor: p, target: A.target ? a.target : null, responses: {}, stage: 'act', refund: a.act === 'assassinate' ? 3 : 0 };
  s.last = { player: p, act: a.act, target: s.cur.target };
  s.log.push(`${p}: ${A.name}${A.target ? ` on ${a.target}` : ''}${A.role ? ` (claims the ${A.role})` : ''}.`);
  if (a.act === 'income') { s.coins[p] += 1; nextTurn(s); return; }
  if (a.act === 'coup') { s.queue = [{ k: 'lose', p: a.target }, { k: 'next' }]; return run(s); }
  s.wait = { k: 'respond' };
}
function waitingOn(s) {
  if (s.status !== 'active') return [];
  if (s.wait) return s.wait.k === 'respond' ? responders(s) : [s.wait.p];
  return [s.players[s.turn]];
}
function view(s, p) {
  const c = s.cur;
  return {
    type: 'coup', players: s.players, turn: s.players[s.turn], waitingOn: waitingOn(s),
    mine: s.cards[p] || [], table: Object.fromEntries(s.players.map((q) => [q, s.cards[q].map((x) => (x.up || q === p || s.status !== 'active' ? { r: x.r, up: x.up } : { up: false }))])),
    coins: s.coins, deckCount: s.deck.length, wait: s.wait ? { k: s.wait.k, p: s.wait.p || null } : null,
    cur: c ? { act: c.act, actor: c.actor, target: c.target, stage: c.stage, block: c.block || null, responses: Object.keys(c.responses), lastChallenge: c.lastChallenge || null } : null,
    options: s.wait && s.wait.k === 'respond' && responders(s).includes(p) ? options(s, p) : [], blockBy: c ? ACTS[c.act].blockBy || [] : [],
    drawn: s.wait && s.wait.k === 'exchange' && s.wait.p === p ? s.drawn : null,
    alive: Object.fromEntries(s.players.map((q) => [q, alive(s, q)])),
    last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-10),
  };
}
module.exports = { name: 'Coup', minPlayers: 2, maxPlayers: 6, create, move, view, waitingOn, currentPlayer: (s) => waitingOn(s)[0] || null, summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners[0]} won.` : `Coup: ${living(s).map((p) => `${p} ${s.coins[p]}¢`).join(', ')}`), turnMessage: (s) => (s.wait && s.wait.k === 'respond' ? 'Challenge, block or allow in Coup.' : 'Your move in Coup.'), finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.cards[p].filter((c) => !c.up).length])), lowWins: false }), ACTS, ROLES };

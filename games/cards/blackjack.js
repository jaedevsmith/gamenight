'use strict';
// Blackjack against the house, 1 to 7 players. Everyone starts with 500 chips. Each hand: bet 10, 25,
// 50 or 100, get two cards, then hit, stand, double down (first two cards: double the bet, one more card)
// or split a pair (once). The dealer draws to 17 and stands on soft 17. Blackjack pays 3 to 2. After the
// set number of hands (or when everyone is broke), most chips wins.
const L = require('../lib');
const BETS = [10, 25, 50, 100];
const HANDS = ['5 hands', '10 hands', '20 hands'];
const val = (cards) => { let t = 0; let aces = 0; for (const c of cards) { if (c.r === 14) { aces++; t += 11; } else t += Math.min(c.r, 10); } while (t > 21 && aces) { t -= 10; aces--; } return { total: t, soft: aces > 0 }; };
const isBJ = (cards) => cards.length === 2 && val(cards).total === 21;
function shoe(s) { if (s.shoe.length < 30) { s.shoe = L.shuffle([...L.deck(), ...L.deck(), ...L.deck(), ...L.deck()]); s.log.push('Fresh shoe.'); } return s.shoe.pop(); }
function create(players, opts = {}) {
  if (players.length < 1 || players.length > 7) throw new Error('Blackjack is for 1 to 7 players.');
  const h = HANDS.includes((opts.rules || {}).hands) ? opts.rules.hands : HANDS[1];
  return { type: 'blackjack', players: [...players], rules: { hands: h }, total: Number(h.split(' ')[0]), handNo: 0, chips: Object.fromEntries(players.map((p) => [p, 500])), shoe: [], phase: 'bet', bets: {}, seats: {}, dealer: [], turn: 0, history: [], last: null, moveNo: 0, status: 'active', winners: [], log: ['Place your bets.'] };
}
const inPlay = (s) => s.players.filter((p) => s.chips[p] > 0 || s.seats[p]);
function waitingOn(s) {
  if (s.status !== 'active') return [];
  if (s.phase === 'bet') return s.players.filter((p) => s.chips[p] >= BETS[0] && s.bets[p] === undefined);
  const p = s.order[s.turn]; return p ? [p] : [];
}
function deal(s) {
  s.order = s.players.filter((p) => s.bets[p]);
  s.seats = {}; s.dealer = [shoe(s), shoe(s)];
  for (const p of s.order) { s.chips[p] -= s.bets[p]; s.seats[p] = [{ cards: [shoe(s), shoe(s)], bet: s.bets[p], done: false }]; s.seats[p].active = 0; }
  s.phase = 'play'; s.turn = 0;
  if (isBJ(s.dealer)) return settle(s);
  for (const p of s.order) if (isBJ(s.seats[p][0].cards)) s.seats[p][0].done = true;
  advance(s);
}
function advance(s) {
  while (s.turn < s.order.length) {
    const seat = s.seats[s.order[s.turn]];
    const i = seat.findIndex((h) => !h.done);
    if (i >= 0) { seat.active = i; return; }
    s.turn++;
  }
  settle(s);
}
function settle(s) {
  const anyLive = s.order.some((p) => s.seats[p].some((h) => val(h.cards).total <= 21 && !(isBJ(h.cards) && !h.split)));
  if (anyLive && !isBJ(s.dealer)) while (val(s.dealer).total < 17) s.dealer.push(shoe(s));
  const d = val(s.dealer).total; const dBJ = isBJ(s.dealer);
  const results = {};
  for (const p of s.order) {
    let net = 0; const outs = [];
    for (const h of s.seats[p]) {
      const t = val(h.cards).total; const bj = isBJ(h.cards) && !h.split;
      let pay = 0; let what;
      if (t > 21) what = 'bust';
      else if (bj && !dBJ) { pay = h.bet * 2.5; what = 'blackjack!'; }
      else if (dBJ && !bj) what = 'dealer blackjack';
      else if (d > 21 || t > d) { pay = h.bet * 2; what = 'win'; }
      else if (t === d) { pay = h.bet; what = 'push'; }
      else what = 'lose';
      s.chips[p] += Math.floor(pay); net += Math.floor(pay) - h.bet; outs.push(what);
    }
    results[p] = { net, outs, points: net, total: s.chips[p] };
  }
  s.history.push({ hand: s.handNo, dealer: s.dealer, dealerTotal: d, results });
  s.log.push(`Dealer ${dBJ ? 'has blackjack' : d > 21 ? 'busts' : `stands on ${d}`}. ${s.order.map((p) => `${p} ${results[p].net >= 0 ? '+' : ''}${results[p].net}`).join(', ')}.`);
  s.last = { dealer: s.dealer, results, seats: s.seats };
  s.handNo++; s.bets = {}; s.phase = 'bet'; s.order = []; s.moveNo++;
  if (s.handNo >= s.total || s.players.every((p) => s.chips[p] < BETS[0])) {
    const best = Math.max(...s.players.map((p) => s.chips[p]));
    s.status = 'finished'; s.winners = s.players.filter((p) => s.chips[p] === best);
    s.log.push(`That's the last hand. ${s.winners.join(' and ')} ${s.winners.length > 1 ? 'tie' : 'wins'} with ${best} chips.`);
  }
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (!waitingOn(s).includes(p)) throw new Error("It isn't your turn.");
  if (s.phase === 'bet') {
    if (a.type !== 'bet' || !BETS.includes(a.amount)) throw new Error('Bet 10, 25, 50 or 100.');
    if (a.amount > s.chips[p]) throw new Error("You don't have that many chips.");
    s.bets[p] = a.amount;
    if (!waitingOn(s).length) deal(s);
    return;
  }
  const seat = s.seats[p]; const h = seat[seat.active];
  s.moveNo++;
  if (a.type === 'hit') { h.cards.push(shoe(s)); if (val(h.cards).total >= 21) h.done = true; }
  else if (a.type === 'stand') h.done = true;
  else if (a.type === 'double') { if (h.cards.length !== 2) throw new Error('Double down only on your first two cards.'); if (s.chips[p] < h.bet) throw new Error('Not enough chips to double.'); s.chips[p] -= h.bet; h.bet *= 2; h.cards.push(shoe(s)); h.done = true; }
  else if (a.type === 'split') {
    if (seat.length > 1 || h.cards.length !== 2 || Math.min(h.cards[0].r, 10) !== Math.min(h.cards[1].r, 10)) throw new Error('Split a pair, once.');
    if (s.chips[p] < h.bet) throw new Error('Not enough chips to split.');
    s.chips[p] -= h.bet;
    const second = { cards: [h.cards.pop(), shoe(s)], bet: h.bet, done: false, split: true };
    h.cards.push(shoe(s)); h.split = true; seat.push(second);
    if (h.cards[0].r === 14) { h.done = true; second.done = true; } // split aces get one card each
  } else throw new Error('Hit, stand, double or split.');
  s.last = null;
  advance(s);
}
function view(s, p) {
  const playing = s.phase === 'play';
  return { type: s.type, players: s.players, rules: s.rules, total: s.total, handNo: s.handNo, phase: s.phase, turn: waitingOn(s)[0] || null, waitingOn: waitingOn(s),
    chips: s.chips, bets: s.bets, bet: s.bets[p], seats: playing ? s.seats : {}, dealer: playing ? [s.dealer[0]] : [], dealerHidden: playing,
    values: playing ? Object.fromEntries(Object.entries(s.seats).map(([q, hs]) => [q, hs.map((h) => val(h.cards))])) : {},
    canSplit: playing && s.seats[p] && s.seats[p].length === 1 && s.seats[p][0].cards.length === 2 && Math.min(s.seats[p][0].cards[0].r, 10) === Math.min(s.seats[p][0].cards[1].r, 10) && s.chips[p] >= s.seats[p][0].bet,
    last: s.last ? { ...s.last, dealerVal: val(s.last.dealer) } : null, history: s.history, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) };
}
module.exports = { name: 'Blackjack', minPlayers: 1, maxPlayers: 7, options: [{ id: 'hands', label: 'Length', choices: HANDS, default: HANDS[1] }], create, move, view, summary: (s) => `Hand ${Math.min(s.handNo + 1, s.total)} of ${s.total}. ${s.players.map((p) => `${p} ${s.chips[p]}`).join(', ')}`, turnMessage: (s) => (s.phase === 'bet' ? 'Place your bet in Blackjack.' : 'Your hand in Blackjack.'), currentPlayer: (s) => waitingOn(s)[0] || null, waitingOn, finalScores: (s) => ({ scores: { ...s.chips }, lowWins: false }), val, BETS };

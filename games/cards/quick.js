'use strict';
// Quick card games: Beggar-my-Neighbour, Higher or Lower, Red Dog and Three Card Poker.
const L = require('../lib');
const waitOne = (s) => (s.status === 'active' ? [s.players[s.turn]] : []);
const base = (type, players) => ({ type, players: [...players], turn: 0, moveNo: 0, last: null, status: 'active', winners: [], log: [] });
const best = (s, f) => { const top = Math.max(...s.players.map(f)); return s.players.filter((p) => f(p) === top); };

// ---------- Beggar-my-Neighbour, 2 to 4. The whole deck is dealt face down. Take turns turning your top
// card onto the pile. Turn up a jack, queen, king or ace and the next player has to pay 1, 2, 3 or 4
// cards. If one of those is a face card or ace, the payment passes on; if not, whoever turned the last
// face card or ace takes the pile. Run out and you're out. Whoever ends up with every card wins.
const PAY = { 11: 1, 12: 2, 13: 3, 14: 4 };
const beggar = {
  name: 'Beggar-my-Neighbour', minPlayers: 2, maxPlayers: 4,
  create(players) {
    const s = base('beggar-my-neighbour', players); const d = L.shuffle(L.deck());
    s.piles = Object.fromEntries(players.map((p) => [p, []])); d.forEach((c, i) => s.piles[players[i % players.length]].push(c));
    s.pile = []; s.owed = 0; s.claimer = null; s.flips = 0; s.turn = L.rand(players.length); return s;
  },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    if (a.type !== 'flip') throw new Error('Turn over your top card.');
    const live = () => s.players.filter((q) => s.piles[q].length);
    const nextLive = (i) => { for (let k = 1; k <= s.players.length; k++) { const j = (i + k) % s.players.length; if (s.piles[s.players[j]].length) return j; } return i; };
    const c = s.piles[p].shift(); s.pile.push(c); s.moveNo++; s.flips++; s.last = { player: p, card: c };
    const claim = () => { s.piles[s.claimer].push(...s.pile); s.log.push(`${s.claimer} takes the pile of ${s.pile.length}.`); s.last.took = s.claimer; s.pile = []; s.turn = s.players.indexOf(s.claimer); s.claimer = null; s.owed = 0; };
    if (PAY[c.r]) { s.owed = PAY[c.r]; s.claimer = p; s.turn = nextLive(s.turn); if (s.players[s.turn] === p) claim(); }
    else if (s.owed) { s.owed--; if (!s.owed || !s.piles[p].length) claim(); }
    else s.turn = nextLive(s.turn);
    const left = live();
    if (left.length <= 1) { if (s.pile.length) s.piles[left[0]].push(...s.pile); s.pile = []; s.status = 'finished'; s.winners = left; s.log.push(`${left[0]} has every card!`); }
    else if (s.flips >= 2000) { s.status = 'finished'; s.winners = best(s, (q) => s.piles[q].length); s.log.push('After 2,000 flips, the biggest pile wins.'); }
  },
  view(s, p) { return { type: s.type, players: s.players, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), counts: Object.fromEntries(s.players.map((q) => [q, s.piles[q].length])), pile: s.pile.slice(-5), pileCount: s.pile.length, owed: s.owed, claimer: s.claimer, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null,
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Beggar-my-Neighbour: ${s.players.map((p) => `${p} ${s.piles[p].length}`).join(', ')}`),
  turnMessage: () => 'Your turn in Beggar-my-Neighbour.', finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((p) => [p, s.piles[p].length])), lowWins: false }),
};

// ---------- Higher or Lower, 1 to 6. One deck between everyone. On your turn, guess whether the next card
// is higher or lower than the one showing (aces high; the same rank is a free pass). Each right guess
// adds to your streak: bank it into your score, or keep going and risk it. A wrong guess loses the
// streak and ends your turn. When the deck runs out, high score wins.
const hilo = {
  name: 'Higher or Lower', minPlayers: 1, maxPlayers: 6,
  create(players) { const s = base('higher-or-lower', players); s.deck = L.shuffle(L.deck()); s.card = s.deck.pop(); s.streak = 0; s.scores = Object.fromEntries(players.map((p) => [p, 0])); s.turn = 0; return s; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    s.moveNo++;
    const pass = () => { s.streak = 0; s.turn = (s.turn + 1) % s.players.length; };
    if (a.type === 'bank') { if (!s.streak) throw new Error('Nothing to bank yet.'); s.scores[p] += s.streak; s.log.push(`${p} banked ${s.streak}.`); s.last = { player: p, banked: s.streak }; pass(); return; }
    if (a.type !== 'guess' || !['higher', 'lower'].includes(a.guess)) throw new Error('Guess higher or lower.');
    const next = s.deck.pop(); const prev = s.card; s.card = next;
    const right = next.r === prev.r ? null : (next.r > prev.r) === (a.guess === 'higher');
    s.last = { player: p, guess: a.guess, prev, card: next, right };
    if (right === false) { s.log.push(`${p} guessed ${a.guess} and lost a streak of ${s.streak}.`); pass(); }
    else if (right) s.streak++;
    if (!s.deck.length) { if (s.streak) s.scores[s.players[s.turn]] += s.streak; s.status = 'finished'; s.winners = best(s, (q) => s.scores[q]); s.log.push('The deck is done.'); }
  },
  view(s) { return { type: s.type, players: s.players, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), card: s.card, deckCount: s.deck.length, streak: s.streak, scores: s.scores, seen: 52 - s.deck.length, last: s.last, moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null,
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Higher or Lower: ${s.players.map((p) => `${p} ${s.scores[p]}`).join(', ')}`),
  turnMessage: () => 'Your turn in Higher or Lower.', finalScores: (s) => ({ scores: { ...s.scores }, lowWins: false }),
};

// Shared shape for the house games: everyone starts with 500 chips and plays a set number of rounds
// against the house, one player at a time. Most chips at the end wins.
const ROUNDS = ['5', '10', '20']; const BETS = ['10', '25', '50'];
const houseOpts = [{ id: 'rounds', label: 'Rounds', choices: ROUNDS, default: '10' }, { id: 'bet', label: 'Bet', choices: BETS, default: '25' }];
function houseCreate(type, players, opts) {
  const r = opts.rules || {}; const s = base(type, players);
  s.rules = { rounds: ROUNDS.includes(String(r.rounds)) ? String(r.rounds) : '10', bet: BETS.includes(String(r.bet)) ? String(r.bet) : '25' };
  s.chips = Object.fromEntries(players.map((p) => [p, 500])); s.round = 0; s.history = []; return s;
}
function houseNext(s, deal) {
  s.turn++;
  if (s.turn >= s.players.length) { s.turn = 0; s.round++; }
  if (s.round >= Number(s.rules.rounds)) { s.status = 'finished'; s.winners = best(s, (q) => s.chips[q]); s.log.push(`${s.winners.join(' and ')} finish${s.winners.length > 1 ? '' : 'es'} with the most chips.`); return; }
  deal(s);
}

// ---------- Red Dog, 1 to 6 against the house. Two cards are turned up. If they're next to each other in
// rank it's a push. A pair: a third card is turned, and three of a kind pays 11 to 1. Otherwise the gap
// is announced and you can double your bet or not. The third card has to fall between the two: a gap
// of 1 pays 5 to 1, 2 pays 4 to 1, 3 pays 2 to 1, more pays even money. Outside or equal: you lose.
const RD_PAY = (gap) => (gap === 1 ? 5 : gap === 2 ? 4 : gap === 3 ? 2 : 1);
function rdDeal(s) {
  if (!s.deck || s.deck.length < 10) s.deck = L.shuffle(L.deck());
  const a = s.deck.pop(); const b = s.deck.pop(); const [lo, hi] = a.r <= b.r ? [a, b] : [b, a];
  s.cards = [lo, hi]; s.third = null; const p = s.players[s.turn]; const bet = Number(s.rules.bet);
  if (hi.r - lo.r === 1) return settle(s, p, 0, 'Next to each other: a push.');
  if (hi.r === lo.r) { const c = s.deck.pop(); s.third = c; return settle(s, p, c.r === lo.r ? bet * 11 : 0, c.r === lo.r ? 'Three of a kind! 11 to 1.' : 'A pair: push.'); }
  s.gap = hi.r - lo.r - 1; s.phase = 'decide';
}
function settle(s, p, won, note) {
  s.chips[p] += won; s.history.push({ round: s.round, player: p, cards: s.cards, third: s.third, won, note });
  s.last = { player: p, cards: s.cards, third: s.third, won, note }; s.log.push(`${p}: ${note}${won ? ` ${won > 0 ? '+' : ''}${won}` : ''}`);
  s.phase = 'next'; houseNext(s, rdDeal);
}
const redDog = {
  name: 'Red Dog', minPlayers: 1, maxPlayers: 6, options: houseOpts,
  create(players, opts = {}) { const s = houseCreate('red-dog', players, opts); rdDeal(s); return s; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    if (a.type !== 'stand' && a.type !== 'raise') throw new Error('Raise or stand.');
    s.moveNo++; const bet = Number(s.rules.bet) * (a.type === 'raise' ? 2 : 1);
    const c = s.deck.pop(); s.third = c; const [lo, hi] = s.cards;
    if (c.r > lo.r && c.r < hi.r) settle(s, p, bet * RD_PAY(s.gap), `${a.type === 'raise' ? 'Raised, and it' : 'It'} fell in the gap: pays ${RD_PAY(s.gap)} to 1.`);
    else settle(s, p, -bet, `${a.type === 'raise' ? 'Raised, but' : ''} ${c.r === lo.r || c.r === hi.r ? 'it matched' : 'it missed'}.`.trim());
  },
  view(s) { return { type: s.type, players: s.players, rules: s.rules, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), cards: s.cards, gap: s.gap, round: s.round, chips: s.chips, last: s.last, history: s.history.slice(-12), moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null,
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Red Dog round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.chips[p]}`).join(', ')}`),
  turnMessage: () => 'Your turn in Red Dog.', finalScores: (s) => ({ scores: { ...s.chips }, lowWins: false }),
};

// ---------- Three Card Poker, 1 to 6 against the dealer. Ante, look at your three cards, then play (bet the
// same again) or fold. The dealer needs a queen high to qualify. If not, your ante pays even money and
// your play bet is returned. If so, the better hand wins both bets at even money. Straights, three of a
// kind and straight flushes also earn an ante bonus (1, 4 and 5 to 1).
// Hands: straight flush, three of a kind, straight, flush, pair, high card.
function tcp(cards) {
  const rs = cards.map((c) => c.r).sort((a, b) => b - a);
  const flush = cards.every((c) => c.s === cards[0].s);
  const wheel = rs[0] === 14 && rs[1] === 3 && rs[2] === 2;
  const straight = (rs[0] - rs[1] === 1 && rs[1] - rs[2] === 1) || wheel;
  const top = wheel ? [3, 2, 1] : rs;
  const pairR = rs[0] === rs[1] ? rs[0] : rs[1] === rs[2] ? rs[1] : 0;
  let cat; let name;
  if (straight && flush) { cat = 5; name = 'straight flush'; } else if (rs[0] === rs[2]) { cat = 4; name = 'three of a kind'; } else if (straight) { cat = 3; name = 'straight'; } else if (flush) { cat = 2; name = 'flush'; } else if (pairR) { cat = 1; name = 'pair'; } else { cat = 0; name = 'high card'; }
  const order = pairR && cat === 1 ? [pairR, pairR, rs.find((r) => r !== pairR)] : top;
  return { cat, name, score: cat * 1e6 + order[0] * 1e4 + order[1] * 100 + order[2] };
}
function tcDeal(s) { s.deck = L.shuffle(L.deck()); s.hand = s.deck.splice(0, 3); s.dealer = s.deck.splice(0, 3); }
const threeCard = {
  name: 'Three Card Poker', minPlayers: 1, maxPlayers: 6, options: houseOpts,
  create(players, opts = {}) { const s = houseCreate('three-card-poker', players, opts); tcDeal(s); return s; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    if (a.type !== 'play' && a.type !== 'fold') throw new Error('Play or fold.');
    s.moveNo++; const ante = Number(s.rules.bet); const me = tcp(s.hand); const d = tcp(s.dealer);
    let won; let note;
    if (a.type === 'fold') { won = -ante; note = 'Folded.'; }
    else {
      const bonus = me.cat === 5 ? 5 : me.cat === 4 ? 4 : me.cat === 3 ? 1 : 0;
      const qualifies = d.cat > 0 || Math.max(...s.dealer.map((c) => c.r)) >= 12;
      if (!qualifies) { won = ante; note = "Dealer doesn't qualify: ante pays."; }
      else if (me.score > d.score) { won = ante * 2; note = `Your ${me.name} beats the dealer's ${d.name}.`; }
      else if (me.score === d.score) { won = 0; note = 'A tie: push.'; }
      else { won = -ante * 2; note = `The dealer's ${d.name} wins.`; }
      if (bonus) { won += ante * bonus; note += ` Ante bonus ${bonus} to 1.`; }
    }
    s.chips[p] += won; s.last = { player: p, hand: s.hand, dealer: s.dealer, won, note, mine: me.name, theirs: d.name, folded: a.type === 'fold' };
    s.history.push({ round: s.round, player: p, won, note }); s.log.push(`${p}: ${note} ${won >= 0 ? '+' : ''}${won}`);
    houseNext(s, tcDeal);
  },
  view(s, p) { const mine = s.players[s.turn] === p; return { type: s.type, players: s.players, rules: s.rules, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), hand: mine && s.status === 'active' ? s.hand : [], handName: mine && s.status === 'active' ? tcp(s.hand).name : null, round: s.round, chips: s.chips, last: s.last, history: s.history.slice(-12), moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null,
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Three Card Poker round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.chips[p]}`).join(', ')}`),
  turnMessage: () => 'Your turn in Three Card Poker.', finalScores: (s) => ({ scores: { ...s.chips }, lowWins: false }),
  tcp,
};

// ---------- Pai Gow Poker, 1 to 6 against the dealer. Seven cards each. Split them into a five-card hand
// and a two-card hand; the five-card hand has to beat the two-card hand. Win both against the dealer's
// hands and you win your bet; win one each and it's a push; lose both (ties go to the dealer) and you lose.
const R = require('../../public/games/poker-rules');
const two = (cs) => { const [a, b] = cs.map((c) => c.r).sort((x, y) => y - x); return a === b ? 1000 + a : a * 15 + b; };
const five = (cs) => R.evaluate(cs).score;
function splits(cards) {
  const out = [];
  for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) {
    const lo = [cards[i], cards[j]]; const hi = cards.filter((_, k) => k !== i && k !== j);
    const loS = two(lo); const hiE = R.evaluate(hi);
    // The five has to beat the two: a two-card pair needs at least a bigger pair (or better) above it.
    const ok = loS >= 1000 ? hiE.cat > 1 || (hiE.cat === 1 && pairRank(hi) >= loS - 1000) : hiE.cat >= 1 || topCards(hi) > loS;
    if (ok) out.push({ lo, hi, loS, hiS: hiE.score, hiName: R.describe(hiE) });
  }
  return out;
}
function pairRank(cs) { const n = {}; for (const c of cs) n[c.r] = (n[c.r] || 0) + 1; return Math.max(...Object.keys(n).filter((r) => n[r] >= 2).map(Number), 0); }
function topCards(cs) { const rs = cs.map((c) => c.r).sort((a, b) => b - a); return rs[0] * 15 + rs[1]; }
// The "house way", roughly: keep the best kind of five-card hand, then the best two-card hand that still fits.
function houseWay(cards) { const opts = splits(cards); const cat = (x) => R.evaluate(x.hi).cat; return opts.sort((a, b) => cat(b) - cat(a) || b.loS - a.loS || b.hiS - a.hiS)[0]; }
function pgDeal(s) { s.deck = L.shuffle(L.deck()); s.hand = s.deck.splice(0, 7); s.dealer = s.deck.splice(0, 7); }
const paiGow = {
  name: 'Pai Gow Poker', minPlayers: 1, maxPlayers: 6, options: houseOpts,
  create(players, opts = {}) { const s = houseCreate('pai-gow-poker', players, opts); pgDeal(s); return s; },
  move(s, p, a) {
    if (s.status !== 'active') throw new Error('This game is over.');
    if (s.players[s.turn] !== p) throw new Error(`It's ${s.players[s.turn]}'s turn.`);
    if (a.type !== 'set') throw new Error('Pick two cards for your low hand.');
    const lo = (a.low || []).map((id) => s.hand.find((c) => c.id === id));
    if (lo.length !== 2 || lo.some((c) => !c) || lo[0] === lo[1]) throw new Error('Pick exactly two cards for your low hand.');
    const mine = splits(s.hand).find((x) => x.lo.includes(lo[0]) && x.lo.includes(lo[1]));
    if (!mine) throw new Error('Your five-card hand has to beat your two-card hand.');
    s.moveNo++; const house = houseWay(s.dealer); const bet = Number(s.rules.bet);
    const winHi = mine.hiS > house.hiS; const winLo = mine.loS > house.loS;
    const won = winHi && winLo ? bet : !winHi && !winLo ? -bet : 0;
    const note = winHi && winLo ? 'You won both hands.' : !winHi && !winLo ? 'The dealer won both hands.' : 'One each: a push.';
    s.chips[p] += won;
    s.last = { player: p, mine: { hi: mine.hi, lo: mine.lo, name: mine.hiName }, house: { hi: house.hi, lo: house.lo, name: house.hiName }, won, note };
    s.history.push({ round: s.round, player: p, won, note }); s.log.push(`${p}: ${note} ${won >= 0 ? '+' : ''}${won}`);
    houseNext(s, pgDeal);
  },
  view(s, p) { const mine = s.players[s.turn] === p && s.status === 'active'; return { type: s.type, players: s.players, rules: s.rules, turn: waitOne(s)[0] || null, waitingOn: waitOne(s), hand: mine ? s.hand : [], suggestion: mine ? houseWay(s.hand).lo.map((c) => c.id) : null, round: s.round, chips: s.chips, last: s.last, history: s.history.slice(-12), moveNo: s.moveNo, status: s.status, winners: s.winners, log: s.log.slice(-8) }; },
  waitingOn: waitOne, currentPlayer: (s) => waitOne(s)[0] || null,
  summary: (s) => (s.status === 'finished' ? `Finished. ${s.winners.join(' and ')} won.` : `Pai Gow round ${s.round + 1}: ${s.players.map((p) => `${p} ${s.chips[p]}`).join(', ')}`),
  turnMessage: () => 'Set your hands in Pai Gow Poker.', finalScores: (s) => ({ scores: { ...s.chips }, lowWins: false }),
  splits, houseWay,
};

module.exports = { 'pai-gow-poker': paiGow, 'beggar-my-neighbour': beggar, 'higher-or-lower': hilo, 'red-dog': redDog, 'three-card-poker': threeCard, tcp };

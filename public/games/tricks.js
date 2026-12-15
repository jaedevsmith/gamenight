'use strict';
// One table for the trick-taking games: Hearts, Euchre, Oh Hell!, Whist, German Whist, Briscola, Sueca, Pitch.
(() => {
  const K = Kit;
  const T = TricksRules;
  const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };
  let sel = null;
  let picks = []; // Hearts: cards chosen to pass

  const NAMES = { hearts: 'Hearts', euchre: 'Euchre', 'oh-hell': 'Oh Hell!', whist: 'Whist', 'german-whist': 'German Whist', briscola: 'Briscola', sueca: 'Sueca', pitch: 'Pitch', manni: 'Manni', tarneeb: 'Tarneeb' };
  const SIMPLE = new Set(['whist', 'german-whist', 'briscola', 'sueca', 'pitch', 'manni', 'tarneeb']);
  const POINTS40 = { 14: 11, 3: 10, 13: 4, 12: 3, 11: 2 };

  function rulesFor(v) {
    if (v.type === 'hearts') return [
      'Don\'t take hearts (1 point each) or the queen of spades (13 points). Low score wins when someone reaches 100.',
      'Before each hand you pass three cards: left, then right, then across (at four), then a hand with no passing.',
      'The lowest club leads the first trick, and nobody can throw points on it unless that\'s all they hold.',
      'Follow suit if you can. Hearts can\'t be led until someone has played one, unless you hold only hearts.',
      'Take every point in a hand and you shoot the moon: you take 0 and everyone else takes 26.',
      v.players.length !== 4 ? `With ${v.players.length} players some low cards are out so the deck splits evenly.` : '',
    ].filter(Boolean);
    if (v.type === 'euchre') return [
      'Two against two with partners across. 24 cards (9 through ace), five each. One card is turned up.',
      'First time round, each player can order the turned card up (it becomes trump and the dealer picks it up and throws one away) or pass. If everyone passes, each can name another suit or pass; the dealer has to name one.',
      'Whoever names trump can go alone: their partner sits the hand out.',
      'The jack of trump (right bower) is the top card, then the other jack of the same color (left bower), then ace, king, queen, 10, 9 of trump. The left bower counts as trump.',
      'Makers take 3 or 4 tricks: 1 point. All 5: 2 points (4 alone). Fewer than 3: euchred, and the other side scores 2. First to 10 wins.',
    ];
    if (v.type === 'whist') return [
      'Two against two with partners across. 13 cards each. The dealer\'s last card sets trump.',
      'Follow suit if you can. Otherwise play anything, including a trump. Highest trump wins, else the highest card of the suit led.',
      `Every trick your side takes over six scores a point. First side to ${v.target} wins.`,
    ];
    if (v.type === 'german-whist') return [
      'Two players, 13 cards each. The top card of the stock is face up, and the first one turned up sets trump.',
      'Follow suit if you can. For the first 13 tricks the winner takes the face-up card and the loser takes the next one (unseen). Those tricks don\'t count: they\'re a fight for good cards.',
      'Once the stock runs out, the last 13 tricks count. Take more of them to win the hand. First to win 3 hands.',
    ];
    if (v.type === 'briscola') return [
      '40 cards (no 8s, 9s or 10s). Three in your hand. The card under the stock sets trump (the briscola).',
      'You don\'t have to follow suit. The highest trump wins, else the highest card of the suit led. Order: ace, 3, king, queen, jack, 7, 6, 5, 4, 2.',
      'After each trick everyone draws, winner first. Points: ace 11, three 10, king 4, queen 3, jack 2. More than 60 of the 120 wins the hand. First to 2 hands.',
      v.players.length === 4 ? 'At four, partners sit across and share their points.' : '',
    ].filter(Boolean);
    if (v.type === 'sueca') return [
      'Two against two, partners across. 40 cards (no 8s, 9s or 10s), ten each. The dealer\'s last card sets trump, and everyone sees it.',
      'Follow suit if you can. Order and points: ace 11, 7 10, king 4, queen 3, jack 2, then 6, 5, 4, 3, 2.',
      'More than 60 of the 120 points wins the hand: 1 game, 91 or more is 2, all 120 is 4. First to 4 games.',
    ];
    if (v.type === 'tarneeb') return [
      'Two against two, partners across. 13 cards each.',
      'Bid how many tricks your team will take, 7 to 13, or pass (once you pass you\'re out of the bidding). All four pass: redeal.',
      'The top bidder names trump and leads. Follow suit if you can.',
      `Make the bid and score every trick your team took. Fall short and lose the bid, and the defenders score their tricks. First team to ${v.target} wins.`,
    ];
    if (v.type === 'manni') return [
      'Three players, 48 cards (no 2s). 12 each, and 12 face down in the middle: the Manni.',
      'Trump goes clubs, diamonds, hearts, spades, then no trump, one hand at a time.',
      'Before play, starting left of the dealer, each player can swap their whole hand for the Manni without looking. Only one player can.',
      'Follow suit if you can. Every trick over four scores a point. First to 10 wins.',
    ];
    if (v.type === 'pitch') return [
      'Six cards each. Bid 2, 3 or 4, or pass. If everyone passes, the dealer has to bid 2.',
      'The high bidder leads, and that first card sets trump. Follow suit or play a trump; only play something else when you can\'t follow.',
      'Points: High (top trump played), Low (lowest trump played, to whoever took it), Jack (of trump, to whoever took it), and Game (most card points: 10 = 10, ace 4, king 3, queen 2, jack 1).',
      'Make your bid or lose that many points. First to 11 wins.',
    ];
    return [
      `Every hand has a different number of cards (${v.plan.join(', ')}). After the deal the next card is turned up for trump; when the whole deck is dealt there's no trump.`,
      'Bid exactly how many tricks you\'ll take. The dealer bids last and can\'t make the bids add up to the number of tricks.',
      'Follow suit if you can. Trump beats any other suit.',
      'Hit your bid exactly: 10 points plus your bid. Miss by any amount: nothing. High score after the last hand wins.',
    ];
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const name = NAMES[v.type];
    const active = v.status === 'active';
    const myTurn = active && v.waitingOn.includes(me);
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const L = T.lens(v.type, v.trump);
    const byId = new Map(v.hand.map((c) => [c.id, c]));
    if (sel !== null && !byId.has(sel)) sel = null;
    picks = picks.filter((id) => byId.has(id));
    const passing = v.type === 'hearts' && v.phase === 'pass' && myTurn;
    if (!passing) picks = [];

    const orderKey = `tk-order-${g.id}-${v.handNo}`;
    const cmp = (mode) => (mode === 'rank' ? (x, y) => L.power(y) - L.power(x) || SUIT_ORDER[x.s] - SUIT_ORDER[y.s]
      : mode === 'suit' ? (x, y) => SUIT_ORDER[L.suit(x)] - SUIT_ORDER[L.suit(y)] || L.power(y) - L.power(x) : null);
    const order = ctx.placeNew(store.get(orderKey, []).filter((id) => byId.has(id)), v.hand, cmp(ctx.sortMode(g.id, 'suit')));
    const hand = order.map((id) => byId.get(id));
    const playing = myTurn && v.phase === 'play';
    const discarding = myTurn && v.phase === 'discard';
    const legal = new Set(v.legal || []);
    const received = new Set(v.received || []);

    // Status line.
    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (v.phase === 'pass') status = myTurn ? `Pick three cards to pass ${v.passName} to ${esc(v.passTo)}. ${picks.length}/3 picked.` : v.passed ? `Waiting on ${esc(ctx.listNames(v.waitingOn))} to pass.` : `Waiting on ${esc(them)}.`;
    else if (v.phase === 'order1') status = myTurn ? `${K.cardName(v.upcard)} is turned up. Order it up${v.dealer === me ? ' (you pick it up)' : ''} or pass?` : `Waiting on ${esc(them)} to call.`;
    else if (v.phase === 'order2') status = myTurn ? `Name trump${v.dealer === me ? ' (you\'re the dealer, so you have to)' : ', or pass'}. ${K.SUIT_NAME[v.upcard.s]} was turned down.` : `Waiting on ${esc(them)} to call.`;
    else if (v.phase === 'discard') status = myTurn ? 'You picked up the trump card. Tap a card to throw away.' : `Waiting on ${esc(them)} to throw a card away.`;
    else if (v.phase === 'bid' && v.type === 'tarneeb') status = myTurn ? (v.awaitTrump ? `You won the bid with ${v.high.bid}. Name trump.` : `Your bid.${v.high ? ` ${esc(v.high.p)} has ${v.high.bid}.` : ''}`) : `Waiting on ${esc(them)} to ${v.awaitTrump ? 'name trump' : 'bid'}.`;
    else if (v.phase === 'bid' && v.type === 'manni') status = myTurn ? 'Swap your hand for the Manni, sight unseen, or keep it?' : `Waiting on ${esc(them)} to decide on the Manni.`;
    else if (v.phase === 'bid' && v.type === 'pitch') status = myTurn ? `Your bid.${v.high ? ` ${esc(v.high.p)} has ${v.high.bid}.` : ''}${v.dealer === me && !v.high ? ' Everyone passed: you have to bid.' : ''}` : `Waiting on ${esc(them)} to bid.`;
    else if (v.phase === 'bid') status = myTurn ? `Your bid. ${v.handSize} trick${v.handSize > 1 ? 's' : ''} this hand.${v.banned !== null && v.banned !== undefined ? ` As dealer you can't bid ${v.banned}.` : ''}` : `Waiting on ${esc(them)} to bid.`;
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (v.trick.length) status = `${esc(v.trick[0].p === v.partner ? 'Your partner' : v.trick[0].p)} led ${K.SUIT_NAME[L.suit(v.trick[0].card)]}. Tap a card, then tap again to play.`;
    else status = 'Your lead. Tap a card, then tap again to play.';

    // Top strip: what each game needs at a glance.
    let info = '';
    if (v.type === 'hearts') info = `Hand ${v.handNo + 1}${v.phase === 'pass' ? ` · passing ${v.passName}` : ''}${v.broken ? ' · hearts broken' : ''}`;
    else if (v.type === 'euchre') info = `Hand ${v.handNo + 1} · first to ${v.target}${v.trump ? ` · trump ${K.SUIT[v.trump]} ${K.SUIT_NAME[v.trump]} (called by ${esc(v.maker === me ? 'you' : v.maker)}${v.alone ? ', alone' : ''})` : ''}`;
    else if (SIMPLE.has(v.type)) info = `Hand ${v.handNo + 1} · first to ${v.target}${v.trump ? ` · trump ${K.SUIT[v.trump]} ${K.SUIT_NAME[v.trump]}` : v.type === 'pitch' ? ' · first lead sets trump' : v.type === 'manni' ? ' · no trump' : v.type === 'tarneeb' ? ' · bidding' : ''}${v.stockCount ? ` · ${v.stockCount} in stock` : ''}`;
    else info = `Hand ${Math.min(v.handNo + 1, v.hands)} of ${v.hands} · ${v.handSize} card${v.handSize > 1 ? 's' : ''} · ${v.trump ? `trump ${K.SUIT[v.trump]} ${K.SUIT_NAME[v.trump]}` : 'no trump'}`;

    const note = (p) => {
      if (v.type === 'hearts') return `${v.points[p]} this hand`;
      if (v.type === 'euchre') return `${v.out === p ? 'sitting out' : `took ${v.won[p]}`}`;
      if (v.type === 'german-whist') return v.upcard || v.stockCount ? `${v.handCounts[p]} cards` : `took ${v.late[p]} of 13`;
      if (v.cardPoints) return `${v.cardPoints[p]} pts taken`;
      if (v.type === 'tarneeb') return v.phase === 'bid' ? (v.passed[p] ? 'passed' : v.bids[p] ? `bid ${v.bids[p]}` : '…') : `${v.high && v.high.p === p ? `bid ${v.high.bid} · ` : ''}took ${v.won[p]}`;
      if (v.type === 'pitch') return v.phase === 'bid' ? (v.bids[p] === undefined ? '…' : v.bids[p] ? `bid ${v.bids[p]}` : 'passed') : `${v.high && v.high.p === p ? `bid ${v.high.bid} · ` : ''}took ${v.won[p]}`;
      if (v.type === 'whist' || v.type === 'manni') return `${v.swapped === p ? 'swapped · ' : ''}took ${v.won[p]}`;
      return `bid ${v.bids[p] === null ? '…' : v.bids[p]} · took ${v.won[p]}`;
    };
    const scoreOf = (p) => v.scores[p];

    // Trick area.
    let trickHtml = '';
    if (v.phase === 'play' || v.lastTrick) {
      const showing = v.trick.length ? v.trick : v.phase === 'play' && v.lastTrick ? v.lastTrick.cards : [];
      const done = !v.trick.length && v.lastTrick && v.phase === 'play';
      const lastP = showing.length ? showing[showing.length - 1].p : null;
      const slot = (p) => {
        const t = showing.find((x) => x.p === p);
        return `<div class="sp-slot"><small>${esc(p === me ? 'You' : p)}</small>${t ? K.card(t.card, { glow: p !== me && p === lastP }) : `<span class="card empty${v.out === p ? ' out' : ''}"></span>`}</div>`;
      };
      trickHtml = `<div class="sp-trick ${done ? 'done' : ''} seats-${v.players.length}">${[...opps, me].map(slot).join('')}</div>
        ${done ? `<p class="sp-took">${K.who(ctx, v.lastTrick.winner)} took that trick${v.lastTrick.points ? ` (${v.lastTrick.points} point${v.lastTrick.points > 1 ? 's' : ''})` : ''}.</p>` : ''}`;
    }

    // Middle: calling, bidding, turned-up cards.
    let middle = '';
    if (active && (v.phase === 'order1' || v.phase === 'order2')) {
      middle = `<div class="tk-call">${v.phase === 'order1' ? `<div class="tk-up">${K.card(v.upcard)}<small>Turned up</small></div>` : ''}
        ${myTurn ? (v.phase === 'order1'
          ? `<div class="group"><button class="btn primary" data-call="order">Order it up</button><button class="btn" data-call="order-alone">Order up, go alone</button><button class="btn" data-call="pass">Pass</button></div>`
          : `<div class="group">${['S', 'H', 'C', 'D'].filter((s) => s !== v.upcard.s).map((s) => `<button class="btn tk-suit s-${s}" data-name="${s}">${K.SUIT[s]} ${K.SUIT_NAME[s]}</button>`).join('')}</div>
             <label class="rule-opt"><input type="checkbox" data-alone ${store.get('tk-alone', false) ? 'checked' : ''}> Go alone</label>
             ${v.dealer === me ? '' : '<div class="group"><button class="btn" data-call="pass">Pass</button></div>'}`) : ''}</div>`;
    } else if (active && v.phase === 'bid' && myTurn) {
      middle = `<div class="sp-bids">${Array.from({ length: v.handSize + 1 }, (_, n) => `<button class="btn" data-bid="${n}" ${n === v.banned ? 'disabled' : ''}>${n}</button>`).join('')}</div>`;
    }
    if (active && v.type === 'pitch' && v.phase === 'bid' && myTurn) {
      middle = `<div class="sp-bids">${[2, 3, 4].map((n) => `<button class="btn" data-bid="${n}" ${v.high && n <= v.high.bid ? 'disabled' : ''}>${n}</button>`).join('')}${v.dealer === me && !v.high ? '' : '<button class="btn" data-call="pass">Pass</button>'}</div>`;
    }
    if (active && v.type === 'tarneeb' && v.phase === 'bid' && myTurn) middle = v.awaitTrump ? `<div class="group">${['S', 'H', 'C', 'D'].map((x) => `<button class="btn tk-suit s-${x}" data-tsuit="${x}">${K.SUIT[x]} ${K.SUIT_NAME[x]}</button>`).join('')}</div>` : `<div class="sp-bids">${[7, 8, 9, 10, 11, 12, 13].map((n) => `<button class="btn" data-bid="${n}" ${v.high && n <= v.high.bid ? 'disabled' : ''}>${n}</button>`).join('')}<button class="btn" data-call="pass">Pass</button></div>`;
    if (active && v.type === 'manni' && v.phase === 'bid' && myTurn) middle = '<div class="group"><button class="btn primary" data-call="keep">Keep my hand</button><button class="btn" data-call="swap">Swap for the Manni</button></div>';
    if (active && v.type === 'german-whist' && v.upcard) middle = `<div class="tk-up">${K.card(v.upcard, { small: true })}<small>Up for grabs</small></div>${middle}`;
    if (active && SIMPLE.has(v.type) && v.trumpCard) middle = `<div class="tk-up">${K.card(v.trumpCard, { small: true })}<small>Trump</small></div>${middle}`;
    if (v.type === 'oh-hell' && v.trumpCard && active) middle = `<div class="tk-up">${K.card(v.trumpCard, { small: true })}<small>Trump</small></div>${middle}`;

    const dimmed = (c) => (playing && !legal.has(c.id));
    const sheet = K.roundSheet(ctx, g, 'tk', (h) => `Hand ${h.hand + 1} results`, (h) => {
      if (v.type === 'euchre') return `<p class="sub">${esc(h.maker)} called ${K.SUIT[h.trump]} ${K.SUIT_NAME[h.trump]}${h.alone ? ' alone' : ''}. ${esc(h.scorers.join(' & '))} ${esc(h.how)}.</p>
        ${v.teams.map((t) => `<div class="sum-player"><h3>${esc(t.join(' & '))}<span>+${h.results[t[0]].points}</span></h3><p class="sub">Total: ${h.results[t[0]].total}</p></div>`).join('')}`;
      if (SIMPLE.has(v.type)) return `<p class="sub">${esc(h.note)}</p>${(v.teams || v.players.map((p) => [p])).map((t) => `<div class="sum-player"><h3>${esc(t.join(' & '))}<span>${h.results[t[0]].points >= 0 ? '+' : ''}${h.results[t[0]].points}</span></h3><p class="sub">Total: ${h.results[t[0]].total}</p></div>`).join('')}`;
      if (v.type === 'hearts') return `${h.moon ? `<p class="sub">${esc(h.moon)} shot the moon!</p>` : ''}${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">Took ${h.results[p].took} · total ${h.results[p].total}</p></div>`).join('')}`;
      return v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">Bid ${h.results[p].bid}, took ${h.results[p].won}${h.results[p].made ? ': made it' : ''} · total ${h.results[p].total}</p></div>`).join('');
    });

    const histTable = `<table class="fc-sheet"><thead><tr><th>Hand</th>${v.players.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
      <tbody>${v.history.map((h) => `<tr><th>${h.hand + 1}</th>${v.players.map((p) => `<td>${v.type === 'oh-hell' ? `${h.results[p].bid}/${h.results[p].won}: ` : ''}${h.results[p].points >= 0 ? '+' : ''}${h.results[p].points}</td>`).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><th>Total</th>${v.players.map((p) => `<td>${v.scores[p]}</td>`).join('')}</tr></tfoot></table>`;

    let actions = K.backToGames;
    if (active) {
      actions = `<div class="fc-actions"><div class="group"><button class="btn sm" data-act="sort-suit">Sort by suit</button><button class="btn sm" data-act="sort-rank">Sort by rank</button></div>
        ${passing ? `<div class="group"><button class="btn primary" data-act="pass" ${picks.length === 3 ? '' : 'disabled'}>Pass ${picks.length === 3 ? 'these three' : `${3 - picks.length} more`}</button></div>` : ''}
        ${v.phase === 'play' ? `<div class="group"><button class="btn primary" data-act="play" ${playing && sel !== null && legal.has(sel) ? '' : 'disabled'}>Play card</button></div>` : ''}
        ${discarding ? `<div class="group"><button class="btn primary" data-act="discard" ${sel !== null ? '' : 'disabled'}>Throw it away</button></div>` : ''}</div>`;
    }

    root.innerHTML = `<section class="fc std sp tk">
      <header class="fc-top"><span class="fc-round">${esc(name)} · ${info}</span></header>
      ${K.scores(ctx, v, scoreOf, { partner: v.partner, dealer: v.dealer, note })}
      <div class="fc-table">
        ${v.phase === 'pass' ? '' : ctx.oppsHtml(v, { partner: v.partner, turn: v.waitingOn.length === 1 ? v.waitingOn[0] : null, note })}
        ${trickHtml}${middle}
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        <div class="fc-hand">${hand.map((c) => K.card(c, { button: true, selected: sel === c.id || picks.includes(c.id), dim: dimmed(c), glow: received.has(c.id) && v.first })).join('')}</div>
        ${actions}
      </div>
      ${K.drawer(ctx, v, rulesFor(v), histTable)}
      ${sheet.html}
    </section>`;

    const play = (id) => { sel = null; ctx.move({ type: 'play', cardId: id }); };
    ctx.dragReorder(root.querySelector('.fc-hand'), '[data-card]', (el) => Number(el.dataset.card), (next) => { ctx.setSortMode(g.id, ''); store.set(orderKey, next); ctx.redraw(); }, [{
      el: root.querySelector('.sp-trick'),
      onDrop: (id) => (playing ? (legal.has(id) ? play(id) : ctx.toast("You can't play that one right now.")) : ctx.toast(`It's ${them}'s turn.`)),
    }]);
    store.set(orderKey, order);
    K.wire(root, g, ctx, 'tk');
    K.wireSheet(root, ctx, sheet);

    root.querySelector('.tk').addEventListener('click', (e) => {
      const cardEl = e.target.closest('.fc-hand [data-card]');
      if (cardEl) {
        const id = Number(cardEl.dataset.card);
        if (passing) { picks = picks.includes(id) ? picks.filter((x) => x !== id) : picks.length < 3 ? [...picks, id] : picks; return ctx.redraw(); }
        if (sel === id && playing && legal.has(id)) return play(id);
        if (sel === id && discarding) { sel = null; return ctx.move({ type: 'discard', cardId: id }); }
        sel = sel === id ? null : id;
        if (playing && !legal.has(id)) ctx.toast(v.type === 'pitch' ? 'Follow suit or play a trump.' : v.type === 'hearts' && !v.trick.length ? (v.first ? 'The lowest club leads the first trick.' : "Hearts aren't broken yet.") : 'Follow suit.');
        return ctx.redraw();
      }
      const bid = e.target.closest('[data-bid]');
      if (bid) return ctx.move({ type: 'bid', bid: Number(bid.dataset.bid) });
      const call = e.target.closest('[data-call]')?.dataset.call;
      if (call === 'pass') return ctx.move({ type: 'pass' });
      if (call === 'keep' || call === 'swap') return ctx.move({ type: call });
      const ts = e.target.closest('[data-tsuit]'); if (ts) return ctx.move({ type: 'trump', suit: ts.dataset.tsuit });
      if (call === 'order' || call === 'order-alone') return ctx.move({ type: 'order', alone: call === 'order-alone' });
      const named = e.target.closest('[data-name]');
      if (named) return ctx.move({ type: 'name', suit: named.dataset.name, alone: !!root.querySelector('[data-alone]')?.checked });
      if (e.target.matches('[data-alone]')) { store.set('tk-alone', e.target.checked); return; }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'pass') ctx.move({ type: 'pass', cardIds: picks });
      else if (act === 'play') play(sel);
      else if (act === 'discard') { const id = sel; sel = null; ctx.move({ type: 'discard', cardId: id }); }
      else if (act === 'sort-suit' || act === 'sort-rank') {
        const mode = act === 'sort-rank' ? 'rank' : 'suit';
        ctx.setSortMode(g.id, mode);
        const c = cmp(mode);
        order.sort((a, b) => c(byId.get(a), byId.get(b)));
        store.set(orderKey, order);
        ctx.redraw();
      }
    });
  }
  for (const t of Object.keys(NAMES)) GameUI[t] = { render };
})();

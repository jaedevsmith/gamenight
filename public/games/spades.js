'use strict';
// Spades table (two-handed).
(() => {
  const R = SpadesRules;
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const rank = (r) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] || String(r));
  const label = (c) => `${{ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' }[c.r] || c.r} of ${SUIT_NAME[c.s]}`;
  const bidText = (b) => (b === null || b === undefined ? '…' : b === 0 ? 'Nil' : String(b));
  let sel = null;

  function cardHtml(c, o = {}) {
    const cls = `card s-${c.s}${o.selected ? ' selected' : ''}${o.small ? ' small' : ''}${o.dim ? ' dim' : ''}${o.glow ? ' sp-glow' : ''}`;
    const inner = `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    return o.button ? `<button class="${cls}" data-card="${c.id}" aria-pressed="${!!o.selected}" aria-label="${label(c)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${label(c)}">${inner}</span>`;
  }

  const sidesOf = (v) => (Array.isArray(v.teams) && v.teams.length ? v.teams : v.players.map((p) => [p]));

  function summaryHtml(h, g, ctx, last) {
    const { esc } = ctx;
    // Partnerships: one block per team. Their bids add up to one contract; nil bids stand alone.
    if (g.view.teams) {
      const blocks = sidesOf(g.view).map((team) => {
        const r = h.results[team[0]];
        const contract = team.filter((p) => h.results[p].bid !== 0);
        const bid = contract.reduce((a, p) => a + h.results[p].bid, 0);
        const won = contract.reduce((a, p) => a + h.results[p].won, 0);
        const lines = [
          team.map((p) => `${esc(p)} bid ${bidText(h.results[p].bid)}, took ${h.results[p].won}`).join('<br>'),
          ...team.filter((p) => h.results[p].bid === 0).map((p) => (h.results[p].won === 0 ? `${esc(p)} made nil: +100` : `${esc(p)}'s nil broken: -100`)),
          bid ? (won >= bid ? `Made ${bid} with ${won}: +${bid * 10}` : `Set: ${won} of ${bid}, -${bid * 10}`) : '',
          r.newBags ? `${r.newBags} bag${r.newBags === 1 ? '' : 's'}` : '',
          r.penalty ? `Ten bags: -${r.penalty}` : '',
          `Bags now: ${r.bags}`,
        ].filter(Boolean);
        return `<div class="sum-player"><h3>${esc(team.join(' & '))}<span>${r.points >= 0 ? '+' : ''}${r.points}</span></h3><p class="sub">${lines.join('<br>')}<br>Total: ${r.total}</p></div>`;
      }).join('');
      return `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Hand ${h.hand + 1} results">
      <h2>Hand ${h.hand + 1} results</h2>
      ${blocks}
      <button class="btn primary" data-act="seen">${last && g.view.status === 'finished' ? 'See final score' : 'Next hand'}</button>
    </div></div>`;
    }
    const blocks = g.view.players.map((p) => {
      const r = h.results[p];
      const lines = [
        `Bid ${bidText(r.bid)}, took ${r.won}`,
        r.bid === 0 ? (r.made ? 'Made nil: +100' : 'Nil broken: -100') : r.made ? `Made it: +${r.bid * 10}` : `Set: -${r.bid * 10}`,
        r.newBags ? `${r.newBags} bag${r.newBags === 1 ? '' : 's'}${r.bid === 0 ? '' : `: +${r.newBags}`}` : '',
        r.penalty ? `Ten bags: -${r.penalty}` : '',
        `Bags now: ${r.bags}`,
      ].filter(Boolean);
      const pts = r.points;
      return `<div class="sum-player"><h3>${esc(p)}<span>${pts >= 0 ? '+' : ''}${pts}</span></h3><p class="sub">${lines.join('<br>')}<br>Total: ${r.total}</p></div>`;
    }).join('');
    return `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Hand ${h.hand + 1} results">
      <h2>Hand ${h.hand + 1} results</h2>
      ${blocks}
      <button class="btn primary" data-act="seen">${last && g.view.status === 'finished' ? 'See final score' : 'Next hand'}</button>
    </div></div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const partner = v.partner || null;
    const most = v.handSize || 13;
    const active = v.status === 'active';
    const myTurn = active && v.waitingOn.includes(me);
    const byId = new Map(v.hand.map((c) => [c.id, c]));
    if (sel !== null && !byId.has(sel)) sel = null;

    // Hand order: your own arrangement if you've dragged cards, otherwise by suit, high to low.
    const orderKey = `sp-order-${g.id}-${v.handNo}`;
    const cardCmp = (mode) => (mode === 'rank' ? (x, y) => y.r - x.r || SUIT_ORDER[x.s] - SUIT_ORDER[y.s] : mode === 'suit' ? (x, y) => SUIT_ORDER[x.s] - SUIT_ORDER[y.s] || y.r - x.r : null);
    // Newly picked cards slot in where your last sort would put them (by suit until you pick another).
    const order = ctx.placeNew(store.get(orderKey, []).filter((id) => byId.has(id)), v.hand, cardCmp(ctx.sortMode(g.id, 'suit')));
    const hand = order.map((id) => byId.get(id));

    const led = v.trick.length ? v.trick[0].card.s : null;
    const playing = myTurn && v.phase === 'play';
    const legal = playing ? new Set(R.legal(v.hand, led, v.broken).map((c) => c.id)) : new Set();

    const seenKey = `sp-seen-${g.id}`;
    const seen = Math.min(store.get(seenKey, 0), v.history.length);
    const pending = seen < v.history.length ? v.history[seen] : null;

    let status;
    const bidsSoFar = opps.filter((p) => v.bids[p] !== null).map((p) => `${esc(p)}${p === partner ? ' (partner)' : ''} bid ${bidText(v.bids[p])}`);
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (v.phase === 'draft') status = v.offer ? `${v.picked ? `${13 - v.picked} more to pick.` : 'Pick your 13 cards.'} Keep this card, or pass and take the next one blind.` : `You've got your 13. Waiting on ${esc(them)} to finish picking.`;
    else if (v.phase === 'bid') status = myTurn ? `Your bid.${bidsSoFar.length ? ` ${bidsSoFar.join(', ')}.` : ''} How many tricks will you take${partner ? ' (your bid and your partner\'s add up)' : ''}?` : `Waiting on ${esc(them)} to bid.`;
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (led) status = `${v.trick[0].p === partner ? 'Your partner' : esc(v.trick[0].p)} led ${SUIT_NAME[led]}. ${v.hand.some((c) => c.s === led) ? 'Follow suit.' : `You're out of ${SUIT_NAME[led]}, so play anything. A spade wins it.`}`;
    else status = `Your lead.${v.broken ? '' : ' Spades aren\'t broken yet.'} Tap a card, then tap it again to play it.`;

    const backs = (n) => Array.from({ length: n }, () => '<span class="card back small"></span>').join('');
    const seat = (p) => `<div class="score ${v.waitingOn.includes(p) ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : p === partner ? ' (partner)' : ''}${p === v.dealer ? ' · deals' : ''}<br><small>Bid ${bidText(v.bids[p])} · took ${v.won[p]} · ${v.bags[p]} bag${v.bags[p] === 1 ? '' : 's'}</small></span><b>${v.scores[p]}</b></div>`;

    // The trick area: the trick in progress, or the last finished one so you can see what happened.
    let trickHtml = '';
    if (v.phase === 'play' || v.lastTrick) {
      const showing = v.trick.length ? v.trick : v.phase === 'play' && v.lastTrick ? v.lastTrick.cards : [];
      const done = !v.trick.length && v.lastTrick && v.phase === 'play';
      const slot = (p) => {
        const t = showing.find((x) => x.p === p);
        // Glow on the card played most recently, when someone else played it.
        const lastP = showing.length ? showing[showing.length - 1].p : null;
        const theirLatest = t && p !== me && p === lastP;
        return `<div class="sp-slot"><small>${esc(p === me ? 'You' : p)}</small>${t ? cardHtml(t.card, { glow: theirLatest }) : '<span class="card empty"></span>'}</div>`;
      };
      trickHtml = `<div class="sp-trick ${done ? 'done' : ''} seats-${v.players.length}">${[...opps, me].map(slot).join('')}</div>
        ${done ? `<p class="sp-took">${v.lastTrick.winner === me ? 'You' : esc(v.lastTrick.winner)} took trick ${v.lastTrick.n}.</p>` : ''}`;
    }

    let middle = '';
    if (v.phase === 'draft' && active) {
      middle = v.offer ? `<div class="sp-draft">
          ${cardHtml(v.offer)}
          <div class="group">
            <button class="btn primary" data-act="keep">Keep it</button>
            <button class="btn" data-act="pass">Pass, take the next</button>
          </div>
          <p class="rk-hint">Card ${v.picked + 1} of 13.${v.passed.length ? ` Out of play: ${v.passed.map((c) => `${rank(c.r)}${SUIT[c.s]}`).join(' ')}` : ''}</p>
        </div>` : `<div class="sp-draft"><p class="rk-hint">${opps.map((p) => `${esc(p)} has ${v.handCounts[p]} of 13.`).join(' ')}</p></div>`;
    } else if (v.phase === 'bid' && active) {
      middle = myTurn ? `<div class="sp-bids">${Array.from({ length: most + 1 }, (_, n) => `<button class="btn ${n === 0 ? 'nil' : ''}" data-bid="${n}">${n === 0 ? 'Nil' : n}</button>`).join('')}</div>` : '';
    }

    root.innerHTML = `<section class="fc std sp">
      <header class="fc-top"><span class="fc-round">Spades, hand ${v.handNo + 1}, first to ${v.target}</span></header>
      <div class="fc-scores">${v.players.map(seat).join('')}</div>
      <div class="fc-table">
        ${v.phase !== 'draft' ? ctx.oppsHtml(v, { partner, turn: v.waitingOn.length === 1 ? v.waitingOn[0] : null, note: (p) => `bid ${bidText(v.bids[p])} · took ${v.won[p]}` }) : ''}
        ${trickHtml}
        ${middle}
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        <div class="fc-hand">${hand.map((c) => cardHtml(c, { button: true, selected: sel === c.id, dim: playing && !legal.has(c.id) })).join('')}</div>
        <div class="fc-actions">
          <div class="group">
            <button class="btn sm" data-act="sort-suit">Sort by suit</button>
            <button class="btn sm" data-act="sort-rank">Sort by rank</button>
          </div>
          ${active ? (v.phase !== 'play' ? '' : `<div class="group"><button class="btn primary" data-act="play" ${playing && sel !== null && legal.has(sel) ? '' : 'disabled'}>Play card</button></div>`)
            : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
      </div>
      <details class="fc-more"><summary>Rules, scores and recent moves</summary>
        <ul class="fc-log">
          ${v.players.length === 2 ? `<li>The draw: you each pick 13 cards from your own half of the deck, at the same time. You see the top card: keep it and the next one goes out of play, or pass on it and you get the next card instead. Cards out of play stay hidden from the other player.</li>` : v.players.length === 3 ? '<li>Three-handed (cutthroat): the two of clubs comes out and everyone gets 17 cards. Everyone plays for themselves.</li>' : `<li>Four-handed: partners sit across the table (${sidesOf(v).map((t) => esc(t.join(' & '))).join(' against ')}) and everyone gets 13 cards. Partners' bids add up to one contract and both partners' tricks count toward it.</li>`}
          <li>Bidding: starts left of the dealer and goes round. Bid how many of the ${most} tricks you'll take, or nil (0) to take none.</li>
          <li>Play: the player left of the dealer leads first, then whoever won the last trick leads. Follow suit if you can. Spades are trump and can't be led until someone has played one, unless spades are all you have.</li>
          <li>Make your bid: 10 a trick, plus 1 for each extra trick (a bag). Miss it: lose 10 a trick. Nil: +100 if you take no tricks, -100 if you take any (those tricks count as bags)${v.teams ? '; a nil is made or broken by that player alone, and their tricks don\'t help the partner\'s bid' : ''}.</li>
          <li>Every 10 bags costs 100 points. First to ${v.target} wins; if the top ${v.teams ? 'teams are' : 'scores are'} tied at or over it, play another hand.</li>
        </ul>
        <table class="fc-sheet"><thead><tr><th>Hand</th>${v.players.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
        <tbody>${v.history.map((h) => `<tr><th>${h.hand + 1}</th>${v.players.map((p) => `<td>${bidText(h.results[p].bid)}/${h.results[p].won}: ${h.results[p].points >= 0 ? '+' : ''}${h.results[p].points}</td>`).join('')}</tr>`).join('')}</tbody>
        <tfoot><tr><th>Total</th>${v.players.map((p) => `<td>${v.scores[p]}</td>`).join('')}</tr></tfoot></table>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? summaryHtml(pending, g, ctx, seen === v.history.length - 1) : ''}
    </section>`;

    const play = (cardId) => { sel = null; ctx.move({ type: 'play', cardId }); };
    ctx.dragReorder(root.querySelector('.fc-hand'), '[data-card]', (el) => Number(el.dataset.card), (next) => { ctx.setSortMode(g.id, ''); store.set(orderKey, next); ctx.redraw(); }, [{
      el: root.querySelector('.sp-trick'),
      onDrop: (cardId) => (playing ? (legal.has(cardId) ? play(cardId) : ctx.toast(led ? `Follow suit with ${SUIT_NAME[led]}.` : "Spades aren't broken yet.")) : ctx.toast(`It's ${them}'s turn.`)),
    }]);
    store.set(orderKey, order);

    const more = root.querySelector('.fc-more');
    more.open = store.get('sp-more-open', false);
    more.addEventListener('toggle', () => store.set('sp-more-open', more.open));

    root.querySelector('.fc').addEventListener('click', async (e) => {
      const cardEl = e.target.closest('.fc-hand [data-card]');
      if (cardEl) {
        const id = Number(cardEl.dataset.card);
        if (sel === id && playing && legal.has(id)) return play(id);
        sel = sel === id ? null : id;
        if (playing && !legal.has(id)) ctx.toast(led ? `Follow suit with ${SUIT_NAME[led]}.` : "Spades aren't broken yet. Lead something else.");
        return ctx.redraw();
      }
      const bid = e.target.closest('[data-bid]');
      if (bid) return ctx.move({ type: 'bid', bid: Number(bid.dataset.bid) });
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'keep') ctx.move({ type: 'draft', keep: true });
      else if (act === 'pass') ctx.move({ type: 'draft', keep: false });
      else if (act === 'play') play(sel);
      else if (act === 'seen') { store.set(seenKey, seen + 1); ctx.redraw(); }
      else if (act === 'sort-suit' || act === 'sort-rank') {
        const mode = act === 'sort-rank' ? 'rank' : 'suit';
        ctx.setSortMode(g.id, mode);
        const cmp = cardCmp(mode);
        order.sort((a, b) => cmp(byId.get(a), byId.get(b)));
        store.set(orderKey, order);
        ctx.redraw();
      } else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }
  GameUI.spades = { render };
})();

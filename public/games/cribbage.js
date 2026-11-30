'use strict';
// Cribbage table.
(() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const rank = (r) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const label = (c) => `${{ 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }[c.r] || c.r} of ${SUIT_NAME[c.s]}`;
  const value = (c) => Math.min(c.r, 10);
  let sel = new Set();
  let selFor = null;

  function cardHtml(c, o = {}) {
    const cls = `card s-${c.s}${o.selected ? ' selected' : ''}${o.small ? ' small' : ''}${o.dim ? ' dim' : ''}`;
    const inner = `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    return o.button ? `<button class="${cls}" data-card="${c.id}" aria-pressed="${!!o.selected}" aria-label="${label(c)}${o.dim ? ", can't be played right now" : ''}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${label(c)}">${inner}</span>`;
  }

  function summaryHtml(h, g, ctx, last) {
    const { esc, me } = ctx;
    const blocks = h.counts.map((c) => `<div class="sum-player"><h3>${c.player === me ? 'Your' : `${esc(c.player)}'s`} ${c.label}<span>+${c.total}</span></h3>
      <div class="melds"><div class="meld">${c.cards.map((x) => cardHtml(x, { small: true })).join('')}</div></div>
      <p class="sub">${c.parts.length ? c.parts.map((p) => `${p.what} for ${p.points}`).join(', ') : 'Nothing.'}</p></div>`).join('');
    const cut = h.counts.length < g.view.players.length + 1 ? `<p class="sub">The game ended before the rest could be counted.</p>` : '';
    return `<div class="overlay"><div class="sheet std" role="dialog" aria-modal="true" aria-label="Hand ${h.hand + 1} count">
      <h2>Hand ${h.hand + 1}: the count</h2>
      <div class="cb-starter"><span>Starter</span>${cardHtml(h.starter, { small: true })}</div>
      ${blocks}${cut}
      <button class="btn primary" data-act="seen">${last && g.view.status === 'finished' ? 'See final score' : 'Continue'}</button>
    </div></div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const toss = v.toss || 2;
    const tossWords = toss === 2 ? 'two cards' : 'a card';
    const team = (v.teams || []).find((t) => t.includes(me)) || [me];
    const partner = team.find((p) => p !== me) || null;
    // Pegging tracks: one per partnership in a four-handed game, otherwise one each.
    const sides = Array.isArray(v.teams) && v.teams.length ? v.teams : v.players.map((p) => [p]);
    const active = v.status === 'active';
    const myTurn = v.turn === me && active;
    const byId = new Map(v.hand.map((c) => [c.id, c]));
    const scope = `${g.id}:${v.handNumber}:${v.phase}`;
    if (selFor !== scope) { sel = new Set(); selFor = scope; }
    sel = new Set([...sel].filter((id) => byId.has(id)));
    const orderKey = `cb-order-${g.id}-${v.handNumber}`;
    const order = store.get(orderKey, []).filter((id) => byId.has(id));
    for (const c of v.hand) if (!order.includes(c.id)) order.push(c.id);
    const hand = order.map((id) => byId.get(id));
    const pegging = v.phase === 'peg';
    const playable = (c) => v.count + value(c) <= 31;
    const one = sel.size === 1 ? byId.get([...sel][0]) : null;
    const myCrib = v.dealer === me;
    const ourCrib = team.includes(v.dealer);
    const cribName = myCrib ? 'your crib' : `${esc(v.dealer)}'s crib`;

    const seenKey = `cb-seen-${g.id}`;
    const seen = Math.min(store.get(seenKey, 0), v.history.length);
    const pending = seen < v.history.length ? v.history[seen] : null;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}${pegging ? ' to play a card' : ` to pick ${tossWords} for the crib`}.`;
    else if (!pegging) status = sel.size === toss ? `Send ${toss === 2 ? 'those two' : 'it'} to ${cribName}.` : `Pick ${tossWords} for ${cribName}.${myCrib ? ' The crib counts for you.' : ourCrib ? ` The crib counts for you and ${esc(v.dealer)}.` : ` The crib counts for ${esc(v.teams ? sides.find((t) => t.includes(v.dealer)).join(' and ') : v.dealer)}.`}`;
    else if (one) status = playable(one) ? `Play it to make the count ${v.count + value(one)}.` : `That would go past 31. The count is ${v.count}.`;
    else status = `Your play. The count is ${v.count}. Pick a card that keeps it at 31 or under.`;

    const current = v.pegged.slice(v.pegged.length - v.seqLength);
    const earlier = v.pegged.slice(0, v.pegged.length - v.seqLength);
    const pegHtml = (list, old) => list.map((x) => `<span class="cb-peg ${old ? 'old' : ''} ${x.by === me ? 'mine' : ''}">${cardHtml(x.card, { small: true })}<em>${x.by === me ? 'You' : esc(x.by)}${x.points ? `, +${x.points}` : ''}</em></span>`).join('');
    const track = (t) => { const p = t[0]; return `<div class="cb-track ${t.includes(v.turn) ? 'active' : ''}"><span class="who">${t.map((x) => `${esc(x)}${x === me ? ' (you)' : ''}${v.dealer === x ? ', dealer' : ''}`).join(' & ')}</span><span class="bar"><i style="width:${(v.scores[p] / v.target) * 100}%"></i><b class="mark" style="left:${(61 / v.target) * 100}%"></b><b class="mark" style="left:${(91 / v.target) * 100}%"></b></span><b class="pts">${v.scores[p]}</b></div>`; };
    const backs = (n) => Array.from({ length: n }, () => '<span class="card back small"></span>').join('');

    root.innerHTML = `<section class="fc std cb">
      <header class="fc-top"><span class="fc-round">Cribbage to ${v.target}, hand ${v.handNumber + 1}</span></header>
      <div class="cb-board">${sides.map(track).join('')}</div>
      <div class="fc-table">
        ${ctx.oppsHtml(v, { partner, note: (p) => (p === v.dealer ? 'deals' : '') })}
        <div class="cb-mid">
          <div class="cb-slot"><em>Starter</em>${v.starter ? cardHtml(v.starter) : '<span class="card back"></span>'}</div>
          ${pegging ? `<div class="fc-wild"><span>${v.count}</span>the count</div>` : ''}
          <div class="cb-slot"><em>${myCrib ? 'Your crib' : `${esc(v.dealer)}'s crib`}</em><span class="cb-crib">${backs(v.cribCount) || '<span class="card empty small"></span>'}</span></div>
        </div>
        ${pegging || v.pegged.length ? `<div class="cb-played">${pegHtml(earlier, true)}${earlier.length && current.length ? '<span class="cb-gap"></span>' : ''}${pegHtml(current, false)}</div>` : ''}
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        <div class="fc-hand">${hand.map((c) => cardHtml(c, { button: true, selected: sel.has(c.id), dim: pegging && myTurn && !playable(c) })).join('')}</div>
        <div class="fc-actions">
          ${active ? `<div class="group">${pegging
            ? `<button class="btn primary" data-act="play" ${myTurn && one && playable(one) ? '' : 'disabled'}>Play card</button>`
            : `<button class="btn primary" data-act="crib" ${myTurn && sel.size === toss ? '' : 'disabled'}>Send to ${myCrib ? 'your' : `${esc(v.dealer)}'s`} crib</button>`}</div>` : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
      </div>
      <details class="fc-more"><summary>Rules and recent moves</summary>
        <ul class="fc-log">
          <li>${v.players.length === 2 ? 'You each get six cards and put two in the crib' : v.players.length === 3 ? 'Three-handed: five cards each and one dealt straight to the crib; everyone puts one card in it' : 'Four-handed: five cards each, and everyone puts one card in the crib'}, an extra hand that counts for the dealer${v.teams ? ' and their partner' : ''}. Then a starter card is turned up.</li>
          ${v.teams ? `<li>Partners sit across the table and peg together on one score: ${sides.map((t) => esc(t.join(' & '))).join(' against ')}.</li>` : ''}
          <li>The play: take turns round the table laying a card and adding to the count, never past 31. You peg 2 for making 15 or 31, 2 for a pair (6 for three, 12 for four), and a point per card for a run of three or more in any order. If you can't play, you say go and the next player who can keeps going; the last one to lay a card pegs 1 for the go. "Go" is called for you automatically.</li>
          <li>The count: after the play, each hand is counted with the starter. Fifteens are 2 each, pairs 2 each, runs a point per card, a flush 4 (5 with the starter), and a jack matching the starter's suit is 1. Counting starts left of the dealer and goes round to the dealer, then the crib. It's all counted for you.</li>
          <li>A jack as the starter gives the dealer 2. First to ${v.target} wins, the moment they get there.</li>
          <li>The marks on the board are at 61 and 91.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? summaryHtml(pending, g, ctx, seen === v.history.length - 1) : ''}
    </section>`;

    ctx.dragReorder(root.querySelector('.fc-hand'), '[data-card]', (el) => Number(el.dataset.card), (next) => { store.set(orderKey, next); ctx.redraw(); });
    const more = root.querySelector('.fc-more');
    more.open = store.get('cb-more-open', false);
    more.addEventListener('toggle', () => store.set('cb-more-open', more.open));

    root.querySelector('.fc').addEventListener('click', async (e) => {
      const cardEl = e.target.closest('.fc-hand [data-card]');
      if (cardEl) {
        const id = Number(cardEl.dataset.card);
        if (pegging) sel = sel.has(id) ? new Set() : new Set([id]);
        else if (sel.has(id)) sel.delete(id);
        else if (toss === 1) sel = new Set([id]);
        else if (sel.size < toss) sel.add(id);
        else return ctx.toast('Only two cards go in the crib. Tap one to put it back first.');
        return ctx.redraw();
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'crib') { const cardIds = [...sel]; sel = new Set(); ctx.move({ type: 'discard', cardIds }); }
      else if (act === 'play') { const cardId = one.id; sel = new Set(); ctx.move({ type: 'play', cardId }); }
      else if (act === 'seen') { store.set(seenKey, seen + 1); ctx.redraw(); }
      else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }
  GameUI.cribbage = { render };
})();

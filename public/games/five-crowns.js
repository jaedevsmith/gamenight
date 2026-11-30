'use strict';
// Five Crowns table.
(() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣', T: '★', J: '♛' };
  const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3, T: 4, J: 5 };
  const rank = (r) => ({ 0: 'Joker', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const rankWord = (r) => ({ 11: 'Jacks', 12: 'Queens', 13: 'Kings' }[r] || `${r}s`);
  const label = (c) => (c.r === 0 ? 'Joker' : `${rank(c.r)} of ${{ S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs', T: 'stars' }[c.s]}`);

  let selected = null; // card id
  let selectedFor = null; // game id + round the selection belongs to

  function cardHtml(c, wr, opts = {}) {
    const wild = c.r === 0 || c.r === wr;
    const cls = `card s-${c.s}${wild ? ' wild' : ''}${opts.selected ? ' selected' : ''}${opts.small ? ' small' : ''}${opts.drawn ? ' just-drawn' : ''}`;
    const inner = c.r === 0
      ? `<span class="c-rank">Jkr</span><span class="c-pip">♛</span>`
      : `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    const aria = `${label(c)}${wild ? ', wild' : ''}${opts.drawn ? ', just drawn' : ''}`;
    return opts.button
      ? `<button class="${cls}" data-card="${c.id}" aria-pressed="${!!opts.selected}" aria-label="${aria}">${inner}</button>`
      : `<span class="${cls}" role="img" aria-label="${aria}">${inner}</span>`;
  }

  // How each sort orders cards; wilds always go to the right end.
  function sortCmp(mode, wr) {
    const wildLast = (c) => (c.r === 0 || c.r === wr ? 1 : 0);
    if (mode === 'rank') return (a, b) => wildLast(a) - wildLast(b) || a.r - b.r || SUIT_ORDER[a.s] - SUIT_ORDER[b.s];
    if (mode === 'suit') return (a, b) => wildLast(a) - wildLast(b) || SUIT_ORDER[a.s] - SUIT_ORDER[b.s] || a.r - b.r;
    if (mode === 'wilds') return (a, b) => wildLast(a) - wildLast(b);
    return null;
  }

  function orderedHand(g, ctx) {
    const key = `fc-order-${g.id}-${g.view.round}`;
    const saved = ctx.store.get(key, []);
    const byId = new Map(g.view.hand.map((c) => [c.id, c]));
    const ids = ctx.placeNew(saved.filter((id) => byId.has(id)), g.view.hand, sortCmp(ctx.sortMode(g.id), g.view.wildRank));
    return { key, ids, cards: ids.map((id) => byId.get(id)) };
  }

  function summaryHtml(h, g, ctx, isLast) {
    const { esc } = ctx;
    const blocks = g.view.players.map((p) => {
      const r = h.results[p];
      const melds = r.melds.map((m) => `<div class="meld">${m.map((c) => cardHtml(c, h.wildRank, { small: true })).join('')}</div>`).join('');
      const left = r.leftover.length ? `<div class="meld stuck">${r.leftover.map((c) => cardHtml(c, h.wildRank, { small: true })).join('')}</div>` : '';
      return `<div class="sum-player"><h3>${esc(p)}${h.outBy === p ? ' went out' : ''}<span>+${r.points}</span></h3><div class="melds">${melds}${left}</div></div>`;
    }).join('');
    const totals = g.view.players.map((p) => `${esc(p)} ${g.view.scores[p].slice(0, h.round + 1).reduce((a, b) => a + b, 0)}`).join(', ');
    return `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Round ${h.round + 1} results">
      <h2>Round ${h.round + 1} results</h2>
      <p class="sub">${rankWord(h.wildRank)} were wild. Cards set apart on the right didn't fit a book or run and count against you.</p>
      ${blocks}
      <p class="sum-total">Running total: ${totals}</p>
      <button class="btn primary" data-act="seen">${isLast && g.view.status === 'finished' ? 'See final score' : `Continue to round ${h.round + 2}`}</button>
    </div></div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    // Who you're waiting on (or, for a message about everyone else, all of them).
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const myTurn = v.turn === me;
    const scope = `${g.id}-${v.round}`;
    if (selectedFor !== scope) { selected = null; selectedFor = scope; }
    const { key, ids, cards } = orderedHand(g, ctx);
    if (selected !== null && !ids.includes(selected)) selected = null;

    const seenKey = `fc-seen-${g.id}`;
    const seen = Math.min(ctx.store.get(seenKey, 0), v.history.length);
    const pending = seen < v.history.length ? v.history[seen] : null;

    let status;
    if (v.status === 'finished') status = ctx.resultLine(v, (p) => v.totals[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.${v.wentOut === me ? ` You went out, so ${opps.length > 1 ? 'everyone else gets one last turn' : 'this is their last turn'}.` : ''}`;
    else if (v.phase === 'draw') status = `${v.wentOut ? `${esc(v.wentOut)} went out. Last turn: draw` : 'Your turn. Draw'} from the deck or take the discard.`;
    else status = selected === null ? 'Pick a card to discard, or drag one onto the discard pile.' : v.wentOut ? 'Discard to finish the round.' : 'Discard it, or go out if everything else is in books and runs.';

    // Someone going out is the moment that matters most: a banner for the whole last turn,
    // plus a one-time pop-up the first time you see it.
    const outKey = `fc-out-seen-${g.id}`;
    const outMark = `${v.round}:${v.wentOut}`;
    const lastTurn = v.status === 'active' && v.wentOut && v.wentOut !== me;
    const outBanner = v.status !== 'active' || !v.wentOut ? '' : lastTurn
      ? `<div class="fc-out" role="alert"><strong>${esc(v.wentOut)} went out!</strong><span>This is your last turn of the round. Get your points down.</span></div>`
      : `<div class="fc-out mine"><strong>You went out!</strong><span>${opps.length > 1 ? 'Everyone else gets' : `${esc(them)} gets`} one last turn.</span></div>`;
    const outPopup = lastTurn && !pending && store.get(outKey) !== outMark
      ? `<div class="overlay"><div class="sheet fc-out-sheet" role="alertdialog" aria-modal="true" aria-label="${esc(v.wentOut)} went out"><h2>${esc(v.wentOut)} went out!</h2><p>You get one last turn this round. Whatever doesn't fit in a book or run after you discard counts against you.</p><button class="btn primary" data-act="out-ok">Take my last turn</button></div></div>` : '';
    const canDraw = myTurn && v.phase === 'draw' && v.status === 'active';
    const canDiscard = myTurn && v.phase === 'discard' && v.status === 'active';
    const backs = (n) => Array.from({ length: n }, () => '<span class="card back small"></span>').join('');
    const sheetRows = Array.from({ length: v.rounds }, (_, i) => `<tr class="${i === v.round && v.status === 'active' ? 'now' : ''}"><th>${rankWord(i + 3)}</th>${v.players.map((p) => `<td>${v.scores[p][i] ?? ''}</td>`).join('')}</tr>`).join('');

    root.innerHTML = `<section class="fc">
      <header class="fc-top">
        <span class="fc-round">Five Crowns, round ${v.round + 1} of ${v.rounds}</span>
      </header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : ''}</span><b>${v.totals[p]}</b></div>`).join('')}
      </div>
      ${outBanner}
      <div class="fc-table">
        ${ctx.oppsHtml(v, { note: (p) => (v.wentOut === p ? 'went out' : '') })}
        <div class="fc-mid">
          <div class="fc-wild"><span>${rankWord(v.wildRank)}</span> and Jokers are wild</div>
          <div class="fc-piles">
            <button class="pile" data-act="draw-deck" ${canDraw ? '' : 'disabled'}><span class="card back"></span><em>Deck, ${v.deckCount} left</em></button>
            <button class="pile" data-act="draw-discard" ${canDraw && v.discardTop ? '' : 'disabled'}>${v.discardTop ? cardHtml(v.discardTop, v.wildRank) : '<span class="card empty"></span>'}<em>Discard pile</em></button>
          </div>
        </div>
        <p class="fc-status ${myTurn && v.status === 'active' ? 'go' : ''}">${status}</p>
        <div class="fc-hand">${cards.map((c) => cardHtml(c, v.wildRank, { button: true, selected: c.id === selected, drawn: (v.drawn || []).includes(c.id) })).join('')}</div>
        <div class="fc-actions">
          <div class="group">
            <button class="btn sm" data-act="sort-rank">Sort by rank</button>
            <button class="btn sm" data-act="sort-suit">Sort by suit</button>
            <button class="btn sm" data-act="wilds">Wilds together</button>
            <button class="btn sm" data-act="left" aria-label="Move selected card left" ${selected === null ? 'disabled' : ''}>◀</button>
            <button class="btn sm" data-act="right" aria-label="Move selected card right" ${selected === null ? 'disabled' : ''}>▶</button>
          </div>
          ${v.status === 'active' ? `<div class="group">
            <button class="btn" data-act="discard" ${canDiscard && selected !== null ? '' : 'disabled'}>Discard</button>
            ${v.wentOut ? '' : `<button class="btn primary" data-act="go-out" ${canDiscard && selected !== null ? '' : 'disabled'}>Discard and go out</button>`}
          </div>` : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
      </div>
      <details class="fc-more"><summary>Score sheet and recent moves</summary>
        <table class="fc-sheet"><thead><tr><th>Wild</th>${v.players.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead><tbody>${sheetRows}</tbody>
        <tfoot><tr><th>Total</th>${v.players.map((p) => `<td>${v.totals[p]}</td>`).join('')}</tr></tfoot></table>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? summaryHtml(pending, g, ctx, seen === v.history.length - 1) : ''}
      ${outPopup}
    </section>`;

    ctx.dragReorder(root.querySelector('.fc-hand'), '[data-card]', (el) => Number(el.dataset.card), (next) => { ctx.setSortMode(g.id, ''); ctx.store.set(key, next); ctx.redraw(); }, [{
      el: root.querySelector('[data-act=draw-discard]'), // drop a card on the discard pile to discard it
      onDrop: (cardId) => {
        if (!canDiscard) return ctx.toast(myTurn ? 'Draw a card before you discard.' : `It's ${them}'s turn.`);
        selected = null;
        ctx.move({ type: 'discard', cardId, goOut: false });
      },
    }]);

    const more = root.querySelector('.fc-more');
    more.open = ctx.store.get('fc-more-open', false);
    more.addEventListener('toggle', () => ctx.store.set('fc-more-open', more.open));

    root.querySelector('.fc').addEventListener('click', async (e) => {
      const cardEl = e.target.closest('[data-card]');
      if (cardEl) {
        const id = Number(cardEl.dataset.card);
        selected = selected === id ? null : id;
        return ctx.redraw();
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      const setOrder = (next) => { ctx.store.set(key, next); ctx.redraw(); };
      if (act === 'draw-deck') ctx.move({ type: 'draw', from: 'deck' });
      else if (act === 'draw-discard') ctx.move({ type: 'draw', from: 'discard' });
      else if (act === 'discard' || act === 'go-out') ctx.move({ type: 'discard', cardId: selected, goOut: act === 'go-out' });
      else if (act === 'out-ok') { store.set(outKey, outMark); ctx.redraw(); }
      else if (act === 'seen') { ctx.store.set(seenKey, seen + 1); ctx.redraw(); }
      else if (act === 'sort-rank' || act === 'sort-suit') {
        const mode = act === 'sort-rank' ? 'rank' : 'suit';
        ctx.setSortMode(g.id, mode);
        setOrder([...cards].sort(sortCmp(mode, v.wildRank)).map((c) => c.id));
      } else if (act === 'wilds') {
        // Slide every wild to the right end without disturbing the order of anything else.
        const wild = (c) => c.r === 0 || c.r === v.wildRank;
        if (!['rank', 'suit'].includes(ctx.sortMode(g.id))) ctx.setSortMode(g.id, 'wilds');
        setOrder([...cards.filter((c) => !wild(c)), ...cards.filter(wild)].map((c) => c.id));
      } else if (act === 'left' || act === 'right') {
        const i = ids.indexOf(selected);
        const j = i + (act === 'left' ? -1 : 1);
        if (i < 0 || j < 0 || j >= ids.length) return;
        const next = [...ids];
        [next[i], next[j]] = [next[j], next[i]];
        ctx.setSortMode(g.id, '');
        setOrder(next);
      } else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }

  GameUI['five-crowns'] = { render };
})();

'use strict';
// Hand and Foot table.
(() => {
  const R = HandFootRules;
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣', J: '♛' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const rank = (r) => ({ 0: 'Jkr', 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const label = (c) => (c.r === 0 ? 'Joker, wild' : `${{ 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }[c.r] || c.r} of ${SUIT_NAME[c.s]}${c.r === 2 ? ', wild' : ''}`);
  const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  let sel = new Set();
  let draft = null; // { scope, round, groups: [[id]] } melds set aside, not yet laid down

  function cardHtml(c, o = {}) {
    const cls = `card s-${c.s}${R.isWild(c) ? ' wild' : ''}${o.selected ? ' selected' : ''}${o.small ? ' small' : ''}${o.drawn ? ' just-drawn' : ''}`;
    const inner = c.r === 0 ? `<span class="c-rank">Jkr</span><span class="c-pip">♛</span>` : `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    return o.button ? `<button class="${cls}" data-card="${c.id}" aria-pressed="${!!o.selected}" aria-label="${label(c)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${label(c)}">${inner}</span>`;
  }
  // A meld on the table, shown compactly: one card of the rank, how many, and how many wilds.
  function meldHtml(m, plus) {
    const wilds = m.cards.filter(R.isWild).length;
    const book = R.isBook(m);
    const face = m.cards.find((c) => !R.isWild(c));
    return `<div class="hf-meld ${book ? (R.isClean(m) ? 'book clean' : 'book dirty') : ''}" aria-label="${R.describeMeld(m)}">
      ${cardHtml(face, { small: true })}
      <span class="hf-count">${book ? (R.isClean(m) ? 'Clean book' : 'Dirty book') : `${m.cards.length} of 7`}${wilds && !book ? `<small>${n(wilds, 'wild')}</small>` : ''}</span>${plus || ''}
    </div>`;
  }

  // Sides: partnerships (four or six players), otherwise everyone on their own. Melds are kept under sideOf[player].
  const sidesOf = (v) => (Array.isArray(v.teams) && v.teams.length ? v.teams : v.players.map((p) => [p]));
  const meldsOf = (v, p) => v.melds[(v.sideOf && v.sideOf[p]) || p] || [];

  function summaryHtml(h, g, ctx, last) {
    const { esc } = ctx;
    // One block per side: a partnership scores as one, so its block covers both partners.
    const sides = sidesOf(g.view);
    const blocks = sides.map((team) => {
      const r = h.results[team[0]];
      const leftCount = team.reduce((a, p) => a + h.results[p].left.length, 0);
      const out = team.some((p) => h.results[p].out);
      const lines = [
        r.clean ? `${n(r.clean, 'clean book')}: +${r.clean * 500}` : '', r.dirty ? `${n(r.dirty, 'dirty book')}: +${r.dirty * 300}` : '',
        `Cards on the table: +${r.melded}`, out ? `Went out${team.length > 1 ? ` (${esc(team.find((p) => h.results[p].out))})` : ''}: +100` : '', r.held ? `Still holding ${n(leftCount, 'card')}: -${r.held}` : '',
      ].filter(Boolean);
      return `<div class="sum-player"><h3>${esc(team.join(' & '))}<span>${r.points >= 0 ? '+' : ''}${r.points}</span></h3><p class="sub">${lines.join('<br>')}</p></div>`;
    }).join('');
    const totals = sides.map((team) => `${esc(team.join(' & '))} ${g.view.scores[team[0]].slice(0, h.round + 1).reduce((a, b) => a + b, 0)}`).join(', ');
    return `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Round ${h.round + 1} results">
      <h2>Round ${h.round + 1} results</h2>
      <p class="sub">${h.outBy ? `${esc(h.outBy)} went out.` : 'The stock ran out, so nobody gets the going-out bonus.'}</p>
      ${blocks}
      <p class="sum-total">Running total: ${totals}</p>
      <button class="btn primary" data-act="seen">${last && g.view.status === 'finished' ? 'See final score' : `Continue to round ${h.round + 2}`}</button>
    </div></div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const team = sidesOf(v).find((t) => t.includes(me)) || [me];
    const partner = team.find((p) => p !== me) || null;
    // The other sides at the table, in turn order after you.
    const otherSides = sidesOf(v).filter((t) => !t.includes(me)).sort((a, b) => opps.indexOf(a[0]) - opps.indexOf(b[0]));
    const active = v.status === 'active';
    const myTurn = v.turn === me && active;
    const playing = myTurn && v.step === 'play';
    const byId = new Map(v.hand.map((c) => [c.id, c]));
    const scope = `${g.id}:${g.version}`;
    const draftKey = `hf-draft-${g.id}`;
    const orderKey = `hf-order-${g.id}-${v.round}`;
    if (!draft || draft.scope !== scope) {
      const saved = store.get(draftKey);
      const groups = saved && saved.round === v.round ? saved.groups.map((gr) => gr.filter((id) => byId.has(id))).filter((gr) => gr.length) : [];
      draft = { scope, round: v.round, groups };
      sel = new Set([...sel].filter((id) => byId.has(id)));
    }
    const staged = new Set(draft.groups.flat());
    sel = new Set([...sel].filter((id) => !staged.has(id)));
    const rankKey = (c) => (R.isThree(c) ? -1 : R.isWild(c) ? 100 + c.r : c.r === 1 ? 14 : c.r); // threes first, wilds last
    const rankCmp = (x, y) => rankKey(x) - rankKey(y) || x.s.localeCompare(y.s);
    const order = ctx.placeNew(store.get(orderKey, []).filter((id) => byId.has(id)), v.hand, ctx.sortMode(g.id) === 'rank' ? rankCmp : null);
    const hand = order.filter((id) => !staged.has(id)).map((id) => byId.get(id));
    const save = () => { draft.groups = draft.groups.filter((gr) => gr.length); store.set(draftKey, draft); store.set(orderKey, order); ctx.redraw(); };

    const picked = [...sel].map((id) => byId.get(id));
    const one = picked.length === 1 ? picked[0] : null;
    const myMelds = meldsOf(v, me);
    const openRanks = new Set(myMelds.filter((m) => !R.isBook(m)).map((m) => m.r));
    const built = draft.groups.map((ids) => R.checkMeld(ids.map((id) => byId.get(id))));
    const stagedRanks = new Set(built.filter(Boolean).map((m) => m.r));
    const newMeld = R.checkMeld(picked);
    const canStage = !!newMeld && !openRanks.has(newMeld.r) && !stagedRanks.has(newMeld.r);
    const worth = built.reduce((a, m) => a + (m ? R.meldValue(m.cards) : 0), 0);
    const stagedOk = built.length > 0 && built.every(Boolean) && (v.opened[me] || worth >= v.minimum);
    const top = v.discardTop;
    const canPickup = myTurn && v.step === 'draw' && top && !R.isWild(top) && !R.isThree(top) && v.opened[me] && v.hand.filter((c) => c.r === top.r).length >= 2;

    const seenKey = `hf-seen-${g.id}`;
    const seen = Math.min(store.get(seenKey, 0), v.history.length);
    const pending = seen < v.history.length ? v.history[seen] : null;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.totals[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (v.step === 'draw') status = `Your turn. Draw two from the stock${canPickup ? ', or pick up the pile with your two matching cards' : ''}.`;
    else if (draft.groups.length && !stagedOk) status = built.every(Boolean) ? `Your first melds this round need ${v.minimum} points. You have ${worth} set aside.` : 'One of the melds you set aside is no longer valid. Tap its cards to take them back.';
    else if (draft.groups.length) status = `Ready to lay down ${n(draft.groups.length, 'meld')}${v.opened[me] ? '' : ` worth ${worth}`}.`;
    else if (canStage) status = 'Those make a meld. Set them aside, then lay down when you\'re ready.';
    else if (picked.length && newMeld) status = `You already have ${R.RANK_NAME[newMeld.r].toLowerCase()} going. Add these to that meld with its +.`;
    else if (one) status = 'Discard it, or pick more cards to build a meld.';
    else status = v.opened[me] ? 'Build melds, add to the ones you have, then discard to end your turn.' : `Build melds worth ${v.minimum} or more to get on the table, or just discard.`;

    const where = (p) => `${v.inFoot[p] ? 'In the foot' : 'In the hand'}, ${n(v.handCounts[p], 'card')}${v.inFoot[p] ? '' : ', foot waiting'}`;
    const myMeldHtml = myMelds.map((m, i) => meldHtml(m, playing && v.opened[me] && picked.length && R.addTo(m, picked) ? `<button class="rk-drop" data-add="${i}" aria-label="Add the selected cards to your ${R.RANK_NAME[m.r].toLowerCase()}">+</button>` : '').replace('<div class="hf-meld', `<div data-drop-meld="${i}" class="hf-meld`)).join('');
    const need = (p) => { const b = meldsOf(v, p).filter(R.isBook); const c = b.some(R.isClean); const d = b.some((m) => !R.isClean(m)); return c && d ? 'Has the books to go out' : `Needs ${[c ? '' : 'a clean book', d ? '' : 'a dirty book'].filter(Boolean).join(' and ')} to go out`; };

    root.innerHTML = `<section class="fc std hf">
      <header class="fc-top"><span class="fc-round">Hand and Foot, round ${v.round + 1} of ${v.rounds}. First melds need ${v.minimum}</span></header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : p === partner ? ' (partner)' : ''}<br><small>${where(p)}</small></span><b>${v.totals[p]}</b></div>`).join('')}
      </div>
      ${v.teams ? `<p class="bot-note hf-teams">Partners: ${sidesOf(v).map((t) => esc(t.join(' & '))).join(' against ')}. Partners share melds and score together.</p>` : ''}
      <div class="fc-table">
        ${otherSides.map((t) => `<div class="hf-side"><h3>${esc(t.join(' & '))}'s melds<span>${need(t[0])}</span></h3><div class="hf-melds">${meldsOf(v, t[0]).map((m) => meldHtml(m)).join('') || '<span class="rk-hint">Nothing down yet.</span>'}</div></div>`).join('')}
        <div class="hf-side"><h3>${partner ? `Your team's melds (with ${esc(partner)})` : 'Your melds'}<span>${need(me)}</span></h3><div class="hf-melds">${myMeldHtml || '<span class="rk-hint">Nothing down yet.</span>'}</div></div>
        <div class="fc-piles">
          <button class="pile" data-act="draw" ${myTurn && v.step === 'draw' ? '' : 'disabled'}><span class="card back"></span><em>Stock, ${v.stockCount} left. Draw 2</em></button>
          <button class="pile" data-act="pickup" ${canPickup ? '' : 'disabled'}>${top ? cardHtml(top) : '<span class="card empty"></span>'}<em>Discard pile, ${v.pileCount}${canPickup ? '. Pick up' : ''}</em></button>
        </div>
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        ${draft.groups.length || playing ? `<div class="p10-slots">${draft.groups.map((ids, i) => `<div class="p10-slot ${built[i] ? 'ok' : ''}" data-drop-group="${i}"><h3>${built[i] ? `${R.RANK_NAME[built[i].r]}, worth ${R.meldValue(built[i].cards)}` : 'Not a meld'}<span>Tap a card to take it back</span></h3><div class="meld">${ids.map((id) => cardHtml(byId.get(id), { small: true, button: true })).join('')}</div></div>`).join('')}${playing ? `<div class="p10-slot hf-new" data-drop-new><h3>New meld<span>Drag cards here to start one</span></h3></div>` : ''}</div>` : ''}
        <div class="fc-hand">${hand.map((c) => cardHtml(c, { button: true, selected: sel.has(c.id), drawn: (v.drawn || []).includes(c.id) })).join('')}</div>
        <div class="fc-actions">
          <div class="group">
            <button class="btn sm" data-act="sort">Sort by rank</button>
            <button class="btn sm" data-act="clear" ${sel.size ? '' : 'disabled'}>Clear selection</button>
          </div>
          ${active ? `<div class="group">
            <button class="btn" data-act="stage" ${playing && canStage ? '' : 'disabled'}>Set aside as a meld</button>
            <button class="btn primary" data-act="lay" ${playing && stagedOk ? '' : 'disabled'}>Lay down${draft.groups.length ? ` ${n(draft.groups.length, 'meld')}` : ''}</button>
            <button class="btn" data-act="discard" ${playing && one ? '' : 'disabled'}>Discard</button>
          </div>` : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
      </div>
      <details class="fc-more"><summary>Rules, scores and recent moves</summary>
        <ul class="fc-log">
          <li>You each have a hand and a foot of 11 cards. Play your hand first. When it's gone you pick up your foot: straight away if you melded your last card, next turn if you discarded it.</li>
          <li>Each turn: draw two, lay down what you like, discard one.</li>
          <li>A meld is three to seven cards of one rank, fours through aces. Twos and jokers are wild, and a meld always needs more real cards than wilds. Threes can't be melded.</li>
          <li>Seven cards make a book: clean with no wilds (500), dirty with wilds (300). A book is finished; start a new meld of that rank if you get more.</li>
          <li>Your first melds each round have to total ${R.MINIMUMS.join(', ')} points in rounds 1 to 4. Jokers are 50, twos and aces 20, eights through kings 10, fours through sevens 5.</li>
          <li>Once you're on the table you can pick up the discard pile instead of drawing, if you hold two cards matching the top one. You take the top seven and the three matching cards are melded. A wild or a three on top blocks the pile.</li>
          <li>To go out you need a clean book and a dirty book, and you discard your last foot card. Going out is worth 100.</li>
          <li>At the end of a round, cards on the table count for you and cards still in your hand and foot count against you. A red three in your hand costs 500.</li>
        </ul>
        <table class="fc-sheet"><thead><tr><th>Round</th>${v.players.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
        <tbody>${Array.from({ length: v.rounds }, (_, i) => `<tr class="${i === v.round && active ? 'now' : ''}"><th>${i + 1} (needs ${R.MINIMUMS[i]})</th>${v.players.map((p) => `<td>${v.scores[p][i] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody>
        <tfoot><tr><th>Total</th>${v.players.map((p) => `<td>${v.totals[p]}</td>`).join('')}</tr></tfoot></table>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? summaryHtml(pending, g, ctx, seen === v.history.length - 1) : ''}
    </section>`;

    const discard = (cardId) => { sel = new Set(); ctx.move({ type: 'discard', cardId }); };
    ctx.dragReorder(root.querySelector('.fc-hand'), '[data-card]', (el) => Number(el.dataset.card), (next) => {
      const rest = order.filter((id) => !next.includes(id));
      order.splice(0, order.length, ...next, ...rest);
      ctx.setSortMode(g.id, '');
      save();
    }, [
      { el: root.querySelector('[data-act=pickup]'), onDrop: (cardId) => (playing ? discard(cardId) : ctx.toast(myTurn ? 'Draw before you discard.' : `It's ${them}'s turn.`)) },
      // Drag cards into a meld you're building, into the "New meld" box, or onto one of your melds on the table.
      // Dragging one of several selected cards takes them all.
      ...[...root.querySelectorAll('[data-drop-group],[data-drop-new]')].map((el) => ({
        el,
        onDrop: (cardId) => {
          const ids = sel.has(cardId) && sel.size > 1 ? [...sel] : [cardId];
          draft.groups = draft.groups.map((gr) => gr.filter((x) => !ids.includes(x)));
          if ('dropNew' in el.dataset) draft.groups.push(ids);
          else draft.groups[Number(el.dataset.dropGroup)].push(...ids);
          sel = new Set();
          save();
        },
      })),
      ...[...root.querySelectorAll('[data-drop-meld]')].map((el) => ({
        el,
        onDrop: (cardId) => {
          if (!playing) return ctx.toast(myTurn ? 'Draw first.' : `It's ${them}'s turn.`);
          if (!v.opened[me]) return ctx.toast(`Lay down your first melds (${v.minimum} points) before adding to them.`);
          const ids = sel.has(cardId) && sel.size > 1 ? [...sel] : [cardId];
          const i = Number(el.dataset.dropMeld);
          if (!R.addTo(myMelds[i], ids.map((id) => byId.get(id)))) return ctx.toast(R.isBook(myMelds[i]) ? 'That book is finished.' : "Those don't fit on that meld.");
          sel = new Set();
          ctx.move({ type: 'add', meld: i, cardIds: ids });
        },
      })),
    ]);

    const more = root.querySelector('.fc-more');
    more.open = store.get('hf-more-open', false);
    more.addEventListener('toggle', () => store.set('hf-more-open', more.open));

    root.querySelector('.fc').addEventListener('click', async (e) => {
      const stagedCard = e.target.closest('.p10-slot [data-card]');
      if (stagedCard) { const id = Number(stagedCard.dataset.card); draft.groups = draft.groups.map((gr) => gr.filter((x) => x !== id)); return save(); }
      const cardEl = e.target.closest('.fc-hand [data-card]');
      if (cardEl) { const id = Number(cardEl.dataset.card); sel.has(id) ? sel.delete(id) : sel.add(id); return ctx.redraw(); }
      const add = e.target.closest('[data-add]');
      if (add) { const cardIds = [...sel]; sel = new Set(); return ctx.move({ type: 'add', meld: Number(add.dataset.add), cardIds }); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'draw') ctx.move({ type: 'draw' });
      else if (act === 'pickup') ctx.move({ type: 'pickup' });
      else if (act === 'stage') { draft.groups.push([...sel]); sel = new Set(); save(); }
      else if (act === 'lay') { const groups = draft.groups; ctx.move({ type: 'meld', groups }); }
      else if (act === 'discard') discard(one.id);
      else if (act === 'clear') { sel = new Set(); ctx.redraw(); }
      else if (act === 'seen') { store.set(seenKey, seen + 1); ctx.redraw(); }
      else if (act === 'sort') {
        ctx.setSortMode(g.id, 'rank');
        order.sort((a, b) => rankCmp(byId.get(a), byId.get(b)));
        save();
      } else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }
  GameUI['hand-and-foot'] = { render };
})();

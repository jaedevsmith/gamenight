'use strict';
// Phase 10 table.
(() => {
  const R = Phase10Rules;
  const COLOR_ORDER = { r: 0, b: 1, g: 2, y: 3, w: 4, s: 5 };
  const COLOR_NAME = { r: 'red', b: 'blue', g: 'green', y: 'yellow' };
  const label = (c) => (R.isSkip(c) ? 'Skip' : R.isWild(c) ? 'Wild' : `${COLOR_NAME[c.c]} ${c.n}`);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  let draft = null; // { scope, slots: [[id]] } cards set aside for the phase
  let sel = new Set();

  function cardHtml(c, o = {}) {
    const cls = `card p-${c.c}${o.selected ? ' selected' : ''}${o.small ? ' small' : ''}${o.drawn ? ' just-drawn' : ''}`;
    const face = R.isSkip(c) ? '⊘' : R.isWild(c) ? 'W' : c.n;
    const inner = `<span class="c-rank">${face}</span><span class="c-pip">${R.isSkip(c) ? 'Skip' : R.isWild(c) ? 'Wild' : c.n}</span>`;
    return o.button ? `<button class="${cls}" data-card="${c.id}" aria-pressed="${!!o.selected}" aria-label="${label(c)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${label(c)}">${inner}</span>`;
  }

  function summaryHtml(h, g, ctx, last) {
    const { esc } = ctx;
    const blocks = g.view.players.map((p) => {
      const r = h.results[p];
      return `<div class="sum-player"><h3>${esc(p)} ${r.done ? `finished phase ${r.phase}` : `is still on phase ${r.phase}`}${h.outBy === p ? ' and went out' : ''}<span>+${r.points}</span></h3>
        <div class="melds">${r.left.length ? `<div class="meld stuck">${r.left.map((c) => cardHtml(c, { small: true })).join('')}</div>` : ''}</div></div>`;
    }).join('');
    return `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Round ${h.round + 1} results">
      <h2>Round ${h.round + 1} results</h2>
      <p class="sub">Cards left in hand count against you: 5 for 1 to 9, 10 for 10 to 12, 15 for a Skip, 25 for a Wild.</p>
      ${blocks}
      <button class="btn primary" data-act="seen">${last && g.view.status === 'finished' ? 'See final score' : 'Continue'}</button>
    </div></div>`;
  }

  let skipAsk = null; // { game, cardId } while picking who a Skip goes to
  const myTurnNow = (v, me) => v.status === 'active' && v.turn === me && v.step === 'play';
  const byIdHas = (v, id) => v.hand.some((c) => c.id === id);

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const active = v.status === 'active';
    // With more than one other player, a Skip asks who to skip. One choice (or two players) needs no question.
    const targets = v.skipTargets || [];
    if (skipAsk && (skipAsk.game !== g.id || !myTurnNow(v, me) || !byIdHas(v, skipAsk.cardId))) skipAsk = null;
    const myTurn = v.turn === me && active;
    const playing = myTurn && v.step === 'play';
    const laidMine = !!v.laid[me];
    const reqs = R.PHASES[Math.min(v.phase[me], 10) - 1];
    const byId = new Map(v.hand.map((c) => [c.id, c]));
    const scope = `${g.id}:${g.version}`;
    const draftKey = `p10-draft-${g.id}`;
    const orderKey = `p10-order-${g.id}-${v.round}`;

    if (!draft || draft.scope !== scope) {
      const saved = store.get(draftKey);
      // Keep cards set aside across draws and reloads, as long as they're still in hand.
      const slots = saved && saved.round === v.round && saved.slots.length === reqs.length ? saved.slots.map((s) => s.filter((id) => byId.has(id))) : reqs.map(() => []);
      draft = { scope, round: v.round, slots: laidMine ? reqs.map(() => []) : slots };
      sel = new Set([...sel].filter((id) => byId.has(id)));
    }
    const inSlots = new Set(draft.slots.flat());
    const numKey = (c) => (c.n <= 0 ? 99 - c.n : c.n); // wilds, then skips, after the numbers
    const sortCmp = (mode) => (mode === 'num' ? (x, y) => numKey(x) - numKey(y) || COLOR_ORDER[x.c] - COLOR_ORDER[y.c] : mode === 'color' ? (x, y) => COLOR_ORDER[x.c] - COLOR_ORDER[y.c] || numKey(x) - numKey(y) : null);
    const order = ctx.placeNew(store.get(orderKey, []).filter((id) => byId.has(id)), v.hand, sortCmp(ctx.sortMode(g.id)));
    const handCards = order.filter((id) => !inSlots.has(id)).map((id) => byId.get(id));
    const save = () => { store.set(draftKey, draft); store.set(orderKey, order); ctx.redraw(); };

    const built = draft.slots.map((ids, i) => R.checkGroup(reqs[i], ids.map((id) => byId.get(id))));
    // Cards dropped into a box sort themselves: runs in number order with wilds filling the gaps (spares on
    // the high end), sets by color, color groups by number, wilds last. You can drag them around after that;
    // for a run, the order you leave is the order it's laid down in.
    const slotSort = (req, ids) => {
      const cards = ids.map((id) => byId.get(id)).filter(Boolean);
      const wilds = cards.filter(R.isWild);
      const nat = cards.filter((c) => !R.isWild(c));
      if (req.kind === 'set') nat.sort((a, b) => COLOR_ORDER[a.c] - COLOR_ORDER[b.c]);
      else nat.sort((a, b) => a.n - b.n || COLOR_ORDER[a.c] - COLOR_ORDER[b.c]);
      if (req.kind !== 'run') return [...nat, ...wilds].map((c) => c.id);
      const out = [];
      nat.forEach((c, k) => {
        if (k) for (let gap = c.n - nat[k - 1].n - 1; gap > 0 && wilds.length; gap--) out.push(wilds.shift());
        out.push(c);
      });
      return [...out, ...wilds].map((c) => c.id);
    };
    const putInSlot = (i, ids) => {
      draft.slots = draft.slots.map((s) => s.filter((x) => !ids.includes(x)));
      draft.slots[i] = slotSort(reqs[i], [...draft.slots[i], ...ids]);
    };
    const canLay = playing && !laidMine && built.every(Boolean);
    const one = sel.size === 1 ? byId.get([...sel][0]) : null;
    const canHit = playing && laidMine && one;

    const seenKey = `p10-seen-${g.id}`;
    const seen = Math.min(store.get(seenKey, 0), v.history.length);
    const pending = seen < v.history.length ? v.history[seen] : null;

    let status;
    if (!active) status = `${v.winners.length > 1 ? (v.winners.includes(me) ? `Tie game: you and ${esc(ctx.listNames(v.winners.filter((p) => p !== me)))}.` : `${esc(ctx.listNames(v.winners))} tie.`) : `${v.winners[0] === me ? 'You win' : `${esc(v.winners[0])} wins`}.`} Final score ${v.players.map((p) => `${esc(p)} ${v.scores[p]}`).join(', ')}.`;
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (v.step === 'draw') status = `Your turn. Draw from the deck${v.discardTop && !R.isSkip(v.discardTop) ? ' or take the discard' : ''}.`;
    else if (!laidMine) status = canLay ? 'Your phase is ready. Lay it down, then discard.' : 'Set cards aside for your phase, or discard: pick a card, or drag one onto the discard pile.';
    else status = one ? 'Tap a + to add it to a group on the table, or discard it.' : 'Pick one card to add to a group on the table or to discard. You can also drag a card onto the discard pile.';

    const groupHtml = (owner, grp, i) => {
      const plus = (end) => (canHit && R.hit(grp, one, end) ? `<button class="rk-drop" data-hit="${esc(owner)}" data-group="${i}" data-end="${end}" aria-label="Add the selected card to this ${grp.kind}${grp.kind === 'run' ? `, ${end} end` : ''}">+</button>` : '');
      const lowOk = grp.kind === 'run' && canHit && (R.isWild(one) ? grp.lo > 1 : one.n === grp.lo - 1);
      const highOk = grp.kind !== 'run' || (canHit && (R.isWild(one) ? grp.hi < 12 : one.n === grp.hi + 1));
      return `<div class="rk-set" data-drop-owner="${esc(owner)}" data-drop-group="${i}">${lowOk ? plus('low') : ''}${grp.cards.map((c) => cardHtml(c, { small: true })).join('')}${highOk ? plus('high') : ''}</div>`;
    };
    const laidHtml = v.players.filter((p) => v.laid[p]).map((p) => `<div class="p10-laid"><h3>${p === me ? 'Your' : `${esc(p)}'s`} phase ${v.phase[p]}</h3><div class="melds">${v.laid[p].map((grp, i) => groupHtml(p, grp, i)).join('')}</div></div>`).join('');
    const slotsHtml = active && !laidMine ? `<div class="p10-slots">${reqs.map((r, i) => `<div class="p10-slot ${built[i] ? 'ok' : ''}" data-drop-slot="${i}">
        <h3>${cap(R.describeReq(r))}<span>${built[i] ? 'Good' : `${draft.slots[i].length} of ${r.size}`}</span></h3>
        <div class="meld" data-slot-cards="${i}">${draft.slots[i].map((id) => byId.get(id)).map((c) => cardHtml(c, { small: true, button: true })).join('')}
        ${sel.size ? `<button class="rk-drop" data-slot="${i}" aria-label="Set the selected cards aside for this ${r.kind}">+</button>` : ''}</div>
      </div>`).join('')}<p class="p10-tip">Drag cards from your hand into a box, or select them and tap a +. They sort themselves; drag them around inside a box to rearrange (a run is laid down in the order shown). Tap a card here, or drag it down to your hand, to take it back.</p></div>` : '';
    const canDraw = myTurn && v.step === 'draw';
    const backs = (n) => Array.from({ length: n }, () => '<span class="card back small"></span>').join('');

    root.innerHTML = `<section class="fc p10">
      <header class="fc-top"><span class="fc-round">Phase 10, round ${v.round + 1}</span></header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : ''}<br><small>${v.phase[p] > 10 ? 'All phases done' : `Phase ${v.phase[p]}${v.laid[p] ? ', laid down' : ''}`}</small></span><b>${v.scores[p]}</b></div>`).join('')}
      </div>
      <div class="fc-table">
        ${ctx.oppsHtml(v, { note: (p) => `Phase ${Math.min(v.phase[p], 10)}${v.laid[p] ? ', down' : ''}${v.skipped && v.skipped[p] ? ' · skipped next' : ''}` })}
        ${active ? `<div class="fc-wild"><span>Phase ${v.phase[me]}</span>${laidMine ? 'Laid down. Now get rid of your cards.' : cap(R.describePhase(v.phase[me]))}</div>` : ''}
        ${laidHtml ? `<div class="p10-table">${laidHtml}</div>` : ''}
        <div class="fc-piles">
          <button class="pile" data-act="draw-deck" ${canDraw ? '' : 'disabled'}><span class="card back"></span><em>Deck, ${v.deckCount} left</em></button>
          <button class="pile" data-act="draw-discard" ${canDraw && v.discardTop && !R.isSkip(v.discardTop) ? '' : 'disabled'}>${v.discardTop ? cardHtml(v.discardTop) : '<span class="card empty"></span>'}<em>Discard pile</em></button>
        </div>
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        ${slotsHtml}
        <div class="fc-hand">${handCards.map((c) => cardHtml(c, { button: true, selected: sel.has(c.id), drawn: (v.drawn || []).includes(c.id) })).join('')}</div>
        <div class="fc-actions">
          <div class="group">
            <button class="btn sm" data-act="sort-num">Sort by number</button>
            <button class="btn sm" data-act="sort-color">Sort by color</button>
          </div>
          ${active ? `<div class="group">
            ${laidMine ? '' : `<button class="btn primary" data-act="lay" ${canLay ? '' : 'disabled'}>Lay down phase</button>`}
            <button class="btn" data-act="discard" ${playing && one ? '' : 'disabled'}>${one && R.isSkip(one) ? (targets.length > 1 ? 'Discard and skip…' : targets.length ? `Discard and skip ${esc(targets[0])}` : 'Discard') : 'Discard'}</button>
          </div>` : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
      </div>
      <details class="fc-more"><summary>The ten phases, and recent moves</summary>
        <ol class="fc-log p10-phases">${R.PHASES.map((_, i) => `<li class="${v.phase[me] === i + 1 ? 'now' : ''}">${cap(R.describePhase(i + 1))}</li>`).join('')}</ol>
        <ul class="fc-log">
          <li>A set is cards of the same number. A run is numbers in a row, any colors. Wilds stand in for anything, but each group needs at least one real card.</li>
          <li>Once your phase is down you can add cards to any group on the table, yours or anyone else's.</li>
          <li>${opps.length > 1 ? "Discarding a Skip makes a player of your choice lose their next turn (not someone who's already being skipped)." : `Discarding a Skip makes ${esc(opps[0])} lose their next turn.`}</li>
          <li>First to finish phase 10 wins. If more than one of you finishes it in the same round, the lower score wins.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? summaryHtml(pending, g, ctx, seen === v.history.length - 1) : ''}
      ${skipAsk ? `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Who do you skip?"><h2>Who do you skip?</h2><p class="sub">They lose their next turn.</p>
        <div class="skip-pick">${targets.map((p) => `<button class="btn primary" data-skip-target="${esc(p)}">${esc(ctx.label(p))}<small> phase ${Math.min(v.phase[p], 10)}, ${v.handCounts[p]} cards</small></button>`).join('')}</div>
        <p><button class="link" data-act="skip-cancel">Keep the Skip for now</button></p></div></div>` : ''}
    </section>`;
    // Discard, asking who to skip when it's a Skip and there's a choice.
    const discard = (cardId) => {
      const c = v.hand.find((x) => x.id === cardId);
      if (c && R.isSkip(c) && targets.length > 1) { skipAsk = { game: g.id, cardId }; return ctx.redraw(); }
      sel = new Set();
      ctx.move({ type: 'discard', cardId });
    };

    ctx.dragReorder(root.querySelector('.fc-hand'), '[data-card]', (el) => Number(el.dataset.card), (next) => {
      const rest = order.filter((id) => !next.includes(id)); // cards set aside for the phase keep their place at the end
      order.splice(0, order.length, ...next, ...rest);
      ctx.setSortMode(g.id, '');
      save();
    }, [{
      el: root.querySelector('[data-act=draw-discard]'), // drop a card on the discard pile to discard it
      onDrop: (cardId) => {
        if (!playing) return ctx.toast(myTurn ? 'Draw a card before you discard.' : `It's ${them}'s turn.`);
        discard(cardId);
      },
    },
    // Drop cards into a phase box to set them aside. Dragging one of several selected cards takes them all.
    ...[...root.querySelectorAll('[data-drop-slot]')].map((el) => ({
      el,
      onDrop: (cardId) => {
        const ids = sel.has(cardId) && sel.size > 1 ? [...sel] : [cardId];
        putInSlot(Number(el.dataset.dropSlot), ids);
        sel = new Set();
        save();
      },
    })),
    // Once your phase is down, drop a card on any group on the table to add it.
    ...[...root.querySelectorAll('[data-drop-group]')].map((el) => ({
      el,
      onDrop: (cardId) => {
        if (!playing) return ctx.toast(myTurn ? 'Draw a card first.' : `It's ${them}'s turn.`);
        if (!laidMine) return ctx.toast('Lay down your own phase before adding to the table.');
        const owner = el.dataset.dropOwner;
        const i = Number(el.dataset.dropGroup);
        const grp = v.laid[owner][i];
        const card = byId.get(cardId);
        const end = R.hit(grp, card, 'high') ? 'high' : R.hit(grp, card, 'low') ? 'low' : null;
        if (!end) return ctx.toast(`That card doesn't fit on that ${grp.kind}.`);
        sel = new Set();
        ctx.move({ type: 'hit', cardId, owner, group: i, end });
      },
    }))]);

    // Inside each box: drag cards to rearrange them, into another box, or back down to your hand.
    root.querySelectorAll('[data-slot-cards]').forEach((box) => {
      const i = Number(box.dataset.slotCards);
      ctx.dragReorder(box, '[data-card]', (el) => Number(el.dataset.card), (next) => { draft.slots[i] = next; save(); }, [
        ...[...root.querySelectorAll('[data-drop-slot]')].filter((el) => Number(el.dataset.dropSlot) !== i).map((el) => ({ el, onDrop: (cardId) => { putInSlot(Number(el.dataset.dropSlot), [cardId]); save(); } })),
        { el: root.querySelector('.fc-hand'), onDrop: (cardId) => { draft.slots[i] = draft.slots[i].filter((x) => x !== cardId); save(); } },
      ]);
    });

    const more = root.querySelector('.fc-more');
    more.open = store.get('p10-more-open', false);
    more.addEventListener('toggle', () => store.set('p10-more-open', more.open));

    root.querySelector('.fc').addEventListener('click', async (e) => {
      const skipBtn = e.target.closest('[data-skip-target]');
      if (skipBtn && skipAsk) {
        const { cardId } = skipAsk;
        skipAsk = null;
        sel = new Set();
        return ctx.move({ type: 'discard', cardId, target: skipBtn.dataset.skipTarget });
      }
      const slotCard = e.target.closest('.p10-slot [data-card]');
      if (slotCard) {
        const id = Number(slotCard.dataset.card);
        draft.slots = draft.slots.map((s) => s.filter((x) => x !== id));
        return save();
      }
      const cardEl = e.target.closest('.fc-hand [data-card]');
      if (cardEl) {
        const id = Number(cardEl.dataset.card);
        sel.has(id) ? sel.delete(id) : sel.add(id);
        return ctx.redraw();
      }
      const slot = e.target.closest('[data-slot]');
      if (slot) {
        putInSlot(Number(slot.dataset.slot), [...sel]);
        sel = new Set();
        return save();
      }
      const hit = e.target.closest('[data-hit]');
      if (hit) {
        const cardId = [...sel][0];
        sel = new Set();
        return ctx.move({ type: 'hit', cardId, owner: hit.dataset.hit, group: Number(hit.dataset.group), end: hit.dataset.end });
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'draw-deck') ctx.move({ type: 'draw', from: 'deck' });
      else if (act === 'draw-discard') ctx.move({ type: 'draw', from: 'discard' });
      else if (act === 'lay') { sel = new Set(); ctx.move({ type: 'lay', groups: draft.slots }); }
      else if (act === 'discard') discard([...sel][0]);
      else if (act === 'skip-cancel') { skipAsk = null; ctx.redraw(); }
      else if (act === 'seen') { store.set(seenKey, seen + 1); ctx.redraw(); }
      else if (act === 'sort-num' || act === 'sort-color') {
        const mode = act === 'sort-num' ? 'num' : 'color';
        ctx.setSortMode(g.id, mode);
        const cmp = sortCmp(mode);
        order.sort((a, b) => cmp(byId.get(a), byId.get(b)));
        save();
      } else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }

  GameUI['phase-10'] = { render };
})();

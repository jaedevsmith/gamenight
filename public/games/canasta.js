'use strict';
// Canasta table.
(() => {
  const R = CanastaRules;
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣', J: '♛' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const rank = (r) => ({ 0: 'Jkr', 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const label = (c) => (c.r === 0 ? 'Joker, wild' : `${{ 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }[c.r] || c.r} of ${SUIT_NAME[c.s]}${c.r === 2 ? ', wild' : ''}`);
  const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const lower = (r) => R.RANK_NAME[r].toLowerCase();
  let sel = new Set();
  let draft = null; // { scope, hand, groups: [[id]] } melds set aside, not yet laid down

  function cardHtml(c, o = {}) {
    const cls = `card s-${c.s}${R.isWild(c) ? ' wild' : ''}${o.selected ? ' selected' : ''}${o.small ? ' small' : ''}${o.drawn ? ' just-drawn' : ''}`;
    const inner = c.r === 0 ? `<span class="c-rank">Jkr</span><span class="c-pip">♛</span>` : `<span class="c-rank">${rank(c.r)}<i>${SUIT[c.s]}</i></span><span class="c-pip">${SUIT[c.s]}</span>`;
    return o.button ? `<button class="${cls}" data-card="${c.id}" aria-pressed="${!!o.selected}" aria-label="${label(c)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${label(c)}">${inner}</span>`;
  }
  // A meld on the table, compactly: one card of the rank, how many, and how many wilds.
  function meldHtml(m, i, plus) {
    const wilds = m.cards.filter(R.isWild).length;
    const can = R.isCanasta(m);
    const face = m.cards.find((c) => !R.isWild(c));
    const word = can ? `${R.isNatural(m) ? 'Natural' : 'Mixed'} canasta${m.cards.length > R.CANASTA ? `, ${m.cards.length}` : ''}` : `${m.cards.length} of ${R.CANASTA}`;
    return `<div class="hf-meld ${can ? (R.isNatural(m) ? 'book clean' : 'book dirty') : ''}" ${i >= 0 ? `data-drop-meld="${i}"` : ''} aria-label="${R.describeMeld(m)}">
      ${cardHtml(face, { small: true })}
      <span class="hf-count">${word}${wilds ? `<small>${n(wilds, 'wild')}</small>` : ''}</span>${plus || ''}
    </div>`;
  }

  const sidesOf = (v) => (Array.isArray(v.teams) && v.teams.length ? v.teams : v.players.map((p) => [p]));
  const sideKey = (v, p) => v.sideOf[p];

  function summaryHtml(h, g, ctx, last) {
    const { esc } = ctx;
    const v = g.view;
    const blocks = sidesOf(v).map((team) => {
      const r = h.results[team[0]];
      const left = team.reduce((a, p) => a + h.results[p].left, 0);
      const outP = team.find((p) => h.results[p].out);
      const lines = [
        r.naturalCanastas ? `${n(r.naturalCanastas, 'natural canasta')}: +${r.naturalCanastas * 500}` : '',
        r.mixedCanastas ? `${n(r.mixedCanastas, 'mixed canasta')}: +${r.mixedCanastas * 300}` : '',
        `Cards on the table: +${r.melded}`,
        r.reds ? `${n(r.reds, 'red three')}: ${r.red >= 0 ? '+' : ''}${r.red}${r.red < 0 ? ' (no melds down)' : ''}` : '',
        outP ? `Went out${r.bonus > 100 ? ' concealed' : ''}${team.length > 1 ? ` (${esc(outP)})` : ''}: +${r.bonus}` : '',
        r.held ? `Still holding ${n(left, 'card')}: -${r.held}` : '',
      ].filter(Boolean);
      return `<div class="sum-player"><h3>${esc(team.join(' & '))}<span>${r.points >= 0 ? '+' : ''}${r.points}</span></h3><p class="sub">${lines.join('<br>')}</p></div>`;
    }).join('');
    const totals = sidesOf(v).map((team) => `${esc(team.join(' & '))} ${v.scores[team[0]].slice(0, h.hand + 1).reduce((a, b) => a + b, 0)}`).join(', ');
    return `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Hand ${h.hand + 1} results">
      <h2>Hand ${h.hand + 1} results</h2>
      <p class="sub">${h.outBy ? `${esc(h.outBy)} went out.` : 'The stock ran out, so nobody gets the going-out bonus.'}</p>
      ${blocks}
      <p class="sum-total">Running total: ${totals}. Playing to ${v.target.toLocaleString('en-US')}.</p>
      <button class="btn primary" data-act="seen">${last && v.status === 'finished' ? 'See final score' : `Continue to hand ${h.hand + 2}`}</button>
    </div></div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const team = sidesOf(v).find((t) => t.includes(me)) || [me];
    const partner = team.find((p) => p !== me) || null;
    const otherSides = sidesOf(v).filter((t) => !t.includes(me)).sort((a, b) => opps.indexOf(a[0]) - opps.indexOf(b[0]));
    const active = v.status === 'active';
    const myTurn = v.turn === me && active;
    const drawing = myTurn && v.step === 'draw';
    const playing = myTurn && v.step === 'play';
    const byId = new Map(v.hand.map((c) => [c.id, c]));
    const scope = `${g.id}:${g.version}`;
    const draftKey = `cn-draft-${g.id}`;
    const orderKey = `cn-order-${g.id}-${v.handNo}`;
    if (!draft || draft.scope !== scope) {
      const saved = store.get(draftKey);
      const groups = saved && saved.hand === v.handNo ? saved.groups.map((gr) => gr.filter((id) => byId.has(id))).filter((gr) => gr.length) : [];
      draft = { scope, hand: v.handNo, groups };
      sel = new Set([...sel].filter((id) => byId.has(id)));
    }
    const staged = new Set(draft.groups.flat());
    sel = new Set([...sel].filter((id) => !staged.has(id)));
    const rankKey = (c) => (R.isRedThree(c) ? -2 : R.isBlackThree(c) ? -1 : R.isWild(c) ? 100 + c.r : c.r === 1 ? 14 : c.r);
    const rankCmp = (x, y) => rankKey(x) - rankKey(y) || x.s.localeCompare(y.s);
    const order = ctx.placeNew(store.get(orderKey, []).filter((id) => byId.has(id)), v.hand, ctx.sortMode(g.id) === 'rank' ? rankCmp : null);
    const hand = order.filter((id) => !staged.has(id)).map((id) => byId.get(id));
    const save = () => { draft.groups = draft.groups.filter((gr) => gr.length); store.set(draftKey, draft); store.set(orderKey, order); ctx.redraw(); };

    const k = sideKey(v, me);
    const myMelds = v.melds[k] || [];
    const opened = v.opened[me];
    const picked = [...sel].map((id) => byId.get(id));
    const one = picked.length === 1 ? picked[0] : null;
    const downRanks = new Set(myMelds.map((m) => m.r));
    const built = draft.groups.map((ids) => R.checkMeld(ids.map((id) => byId.get(id))));
    const stagedRanks = new Set(built.filter(Boolean).map((m) => m.r));
    const newMeld = R.checkMeld(picked);
    const canStage = !!newMeld && !downRanks.has(newMeld.r) && !stagedRanks.has(newMeld.r);
    const worth = built.reduce((a, m) => a + (m ? R.meldValue(m.cards) : 0), 0);
    const allOk = built.length > 0 && built.every(Boolean);
    const stagedOk = allOk && (opened || worth >= v.minimum);
    const top = v.discardTop;
    // Taking the pile before your side has melded: the top card plus two naturals count toward the minimum,
    // and any melds you've set aside go down with it.
    const topWorth = top && !opened && v.pileOk ? R.cardValue(top) + 2 * R.cardValue(top) : 0;
    const pickupWorth = topWorth + (allOk || !draft.groups.length ? worth : 0);
    const canPickup = drawing && v.pileOk && (opened || (pickupWorth >= v.minimum && (!draft.groups.length || allOk)));
    const myCanastas = v.canastas[k] || 0;
    const needWord = v.need === 1 ? 'a canasta' : 'two canastas';

    const seenKey = `cn-seen-${g.id}`;
    const seen = Math.min(store.get(seenKey, 0), v.history.length);
    const pending = seen < v.history.length ? v.history[seen] : null;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.totals[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (drawing) {
      if (canPickup) status = `Your turn. Draw ${v.drawCount} from the stock, or take the discard pile.`;
      else if (v.pileOk && !opened) status = `Your turn. To take the pile now, set aside melds so the top card, your two matching cards and those melds reach ${v.minimum} (${pickupWorth} so far). Or draw ${v.drawCount}.`;
      else status = `Your turn. Draw ${v.drawCount} from the stock.${top && v.pileWhy ? ` ${esc(v.pileWhy)}` : ''}`;
    } else if (draft.groups.length && !stagedOk) status = allOk ? `Your side's first meld needs ${v.minimum} points. You have ${worth} set aside.` : 'One of the melds you set aside isn\'t valid. Tap its cards to take them back.';
    else if (draft.groups.length) status = `Ready to lay down ${n(draft.groups.length, 'meld')}${opened ? '' : ` worth ${worth}`}.`;
    else if (canStage) status = 'Those make a meld. Set them aside, then lay down when you\'re ready.';
    else if (picked.length && newMeld) status = `Your side already has ${lower(newMeld.r)} down. Add these to that meld with its +.`;
    else if (one) status = 'Discard it, or pick more cards to build a meld.';
    else status = opened ? 'Meld, add to your side\'s melds, then discard to end your turn.' : `Build melds worth ${v.minimum} or more to get your side on the table, or just discard.`;

    const sideInfo = (t) => {
      const s = sideKey(v, t[0]);
      const reds = (v.red3[s] || []).length;
      const c = v.canastas[s] || 0;
      return `${n(c, 'canasta')}${c >= v.need ? ', can go out' : ''}${reds ? `. ${n(reds, 'red three')}` : ''}`;
    };
    const redsHtml = (t) => { const reds = v.red3[sideKey(v, t[0])] || []; return reds.length ? `<div class="cn-reds">${reds.map((c) => cardHtml(c, { small: true })).join('')}</div>` : ''; };
    const myMeldHtml = myMelds.map((m, i) => meldHtml(m, i, playing && opened && picked.length && m.r !== 3 && R.addTo(m, picked) ? `<button class="rk-drop" data-add="${i}" aria-label="Add the selected cards to your ${lower(m.r)}">+</button>` : '')).join('');

    root.innerHTML = `<section class="fc std hf cn">
      <header class="fc-top"><span class="fc-round">Canasta, hand ${v.handNo + 1}. Playing to ${v.target.toLocaleString('en-US')}. ${partner ? 'Your side' : 'Your'} first meld needs ${v.minimum}</span></header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : p === partner ? ' (partner)' : ''}<br><small>${n(v.handCounts[p], 'card')}${p === v.dealer ? ', dealer' : ''}</small></span><b>${v.totals[p]}</b></div>`).join('')}
      </div>
      ${v.teams ? `<p class="bot-note hf-teams">Partners: ${sidesOf(v).map((t) => esc(t.join(' & '))).join(' against ')}. Partners share melds and score together.</p>` : ''}
      <div class="fc-table">
        ${otherSides.map((t) => `<div class="hf-side"><h3>${esc(t.join(' & '))}'s melds<span>${sideInfo(t)}</span></h3>${redsHtml(t)}<div class="hf-melds">${(v.melds[sideKey(v, t[0])] || []).map((m) => meldHtml(m, -1)).join('') || '<span class="rk-hint">Nothing down yet.</span>'}</div></div>`).join('')}
        <div class="hf-side"><h3>${partner ? `Your side's melds (with ${esc(partner)})` : 'Your melds'}<span>${sideInfo(team)}</span></h3>${redsHtml(team)}<div class="hf-melds">${myMeldHtml || '<span class="rk-hint">Nothing down yet.</span>'}</div></div>
        <div class="fc-piles">
          <button class="pile" data-act="draw" ${drawing ? '' : 'disabled'}><span class="card back"></span><em>Stock, ${v.stockCount} left. Draw ${v.drawCount}</em></button>
          <button class="pile ${v.frozen ? 'cn-frozen' : ''}" data-act="pickup" ${canPickup ? '' : 'disabled'}>${top ? cardHtml(top) : '<span class="card empty"></span>'}<em>Discard pile, ${v.pileCount}${v.frozen ? '. Frozen' : ''}${canPickup ? '. Take it' : ''}</em></button>
        </div>
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        ${draft.groups.length || myTurn ? `<div class="p10-slots">${draft.groups.map((ids, i) => `<div class="p10-slot ${built[i] ? 'ok' : ''}" data-drop-group="${i}"><h3>${built[i] ? `${R.RANK_NAME[built[i].r]}, worth ${R.meldValue(built[i].cards)}` : 'Not a meld'}<span>Tap a card to take it back</span></h3><div class="meld">${ids.map((id) => cardHtml(byId.get(id), { small: true, button: true })).join('')}</div></div>`).join('')}${myTurn ? `<div class="p10-slot hf-new" data-drop-new><h3>New meld<span>Drag cards here to start one</span></h3></div>` : ''}</div>` : ''}
        <div class="fc-hand">${hand.map((c) => cardHtml(c, { button: true, selected: sel.has(c.id), drawn: (v.drawn || []).includes(c.id) })).join('')}</div>
        <div class="fc-actions">
          <div class="group">
            <button class="btn sm" data-act="sort">Sort by rank</button>
            <button class="btn sm" data-act="clear" ${sel.size ? '' : 'disabled'}>Clear selection</button>
          </div>
          ${active ? `<div class="group">
            <button class="btn" data-act="stage" ${myTurn && canStage ? '' : 'disabled'}>Set aside as a meld</button>
            <button class="btn primary" data-act="lay" ${playing && stagedOk ? '' : 'disabled'}>Lay down${draft.groups.length ? ` ${n(draft.groups.length, 'meld')}` : ''}</button>
            <button class="btn" data-act="discard" ${playing && one ? '' : 'disabled'}>Discard</button>
          </div>` : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
      </div>
      <details class="fc-more"><summary>Rules, scores and recent moves</summary>
        <ul class="fc-log">
          <li>${v.decks === 3 ? 'Three packs' : 'Two packs'} with jokers. Each player gets ${v.handSize} cards. Each turn: draw ${v.drawCount} from the stock (or take the whole discard pile), meld what you like, then discard one.</li>
          <li>A meld is three or more cards of one rank, fours through aces. Twos and jokers are wild: a meld needs at least two natural cards and can hold at most three wilds. There's no limit on size.</li>
          <li>Seven or more cards make a canasta: natural with no wilds (500), mixed with wilds (300). You can keep adding to it.</li>
          <li>Red threes are laid out as soon as you get them and replaced from the stock: 100 each, ${v.decks === 3 ? '1,000 for five and 1,200 for all six' : '800 for all four'}. They count against you if your side hasn't melded by the end of the hand.</li>
          <li>Black threes can't be melded except when going out (three or four of them, no wilds). Discarding one blocks the next player from taking the pile.</li>
          <li>Your side's first meld has to be worth ${R.minimumFor(-1)} while your score is below zero, 50 below 1,500, 90 below 3,000, and 120 after that. Jokers are 50, twos and aces 20, eights through kings 10, fours through sevens and black threes 5.</li>
          <li>To take the pile, the top card has to go down: with two natural cards of its rank from your hand, or, once your side has melded and the pile isn't frozen, onto a meld you have or with one natural and a wild. Before your side melds, the pile counts as frozen.</li>
          <li>Discarding a wild freezes the pile: you then need two naturals matching the top card to take it. A wild or black three on top can't be taken.</li>
          <li>To go out your side needs ${needWord}. Going out is worth 100, or 200 if you lay your whole hand down in one turn without having melded before.</li>
          <li>At the end of a hand, cards on the table count for your side and cards still in hand count against you. If the stock runs out, the hand ends.</li>
        </ul>
        <table class="fc-sheet"><thead><tr><th>Hand</th>${v.players.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
        <tbody>${v.history.map((h, i) => `<tr><th>${i + 1}</th>${v.players.map((p) => `<td>${v.scores[p][i] ?? ''}</td>`).join('')}</tr>`).join('') || `<tr><th>1</th>${v.players.map(() => '<td></td>').join('')}</tr>`}</tbody>
        <tfoot><tr><th>Total</th>${v.players.map((p) => `<td>${v.totals[p]}</td>`).join('')}</tr></tfoot></table>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? summaryHtml(pending, g, ctx, seen === v.history.length - 1) : ''}
    </section>`;

    const discard = (cardId) => { sel = new Set(); ctx.move({ type: 'discard', cardId }); };
    const pickup = () => ctx.move(opened ? { type: 'pickup' } : { type: 'pickup', groups: draft.groups });
    ctx.dragReorder(root.querySelector('.fc-hand'), '[data-card]', (el) => Number(el.dataset.card), (next) => {
      const rest = order.filter((id) => !next.includes(id));
      order.splice(0, order.length, ...next, ...rest);
      ctx.setSortMode(g.id, '');
      save();
    }, [
      { el: root.querySelector('[data-act=pickup]'), onDrop: (cardId) => (playing ? discard(cardId) : ctx.toast(myTurn ? 'Draw before you discard.' : `It's ${them}'s turn.`)) },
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
          if (!opened) return ctx.toast(`Lay down your side's first meld (${v.minimum} points) before adding to melds.`);
          const ids = sel.has(cardId) && sel.size > 1 ? [...sel] : [cardId];
          const i = Number(el.dataset.dropMeld);
          if (!R.addTo(myMelds[i], ids.map((id) => byId.get(id)))) return ctx.toast(myMelds[i].r === 3 ? "Black threes can't be added to." : "Those don't fit on that meld.");
          sel = new Set();
          ctx.move({ type: 'add', meld: i, cardIds: ids });
        },
      })),
    ]);

    const more = root.querySelector('.fc-more');
    more.open = store.get('cn-more-open', false);
    more.addEventListener('toggle', () => store.set('cn-more-open', more.open));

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
      else if (act === 'pickup') pickup();
      else if (act === 'stage') { draft.groups.push([...sel]); sel = new Set(); save(); }
      else if (act === 'lay') ctx.move({ type: 'meld', groups: draft.groups });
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
  GameUI.canasta = { render };
})();

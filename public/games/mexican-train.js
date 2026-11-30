'use strict';
// Mexican Train table.
(() => {
  let selected = null;
  let selectedFor = null;
  let lastTap = null; // { id, at, before } to spot a double tap on the same tile
  let justFlipped = null;
  const DOUBLE_TAP_MS = 350;
  let pickerOpen = false;

  // Train marker colors (the server keeps the same list). The Mexican train's marker is always silver.
  const TRAIN_COLORS = [['red', 'Red'], ['orange', 'Orange'], ['yellow', 'Yellow'], ['green', 'Green'], ['blue', 'Blue'], ['purple', 'Purple'], ['pink', 'Pink'], ['white', 'White'], ['black', 'Black'], ['brown', 'Brown']];
  const colorName = (c) => (TRAIN_COLORS.find(([id]) => id === c) || [c, c])[1];
  // A little side-on locomotive; the body takes the train's color from --train.
  const loco = (color, label) => `<span class="mt-loco" data-train-color="${color}" role="img" aria-label="${label}"><svg viewBox="0 0 64 40" aria-hidden="true">
      <rect x="30" y="4" width="22" height="22" rx="3" class="body"/><rect x="34" y="8" width="14" height="9" rx="1.5" class="glass"/>
      <rect x="6" y="14" width="28" height="12" rx="3" class="body"/><rect x="12" y="4" width="7" height="10" rx="1.5" class="trim"/>
      <path d="M2 26 L8 20 L8 26 Z" class="trim"/><rect x="4" y="26" width="52" height="4" rx="1" class="trim"/>
      <circle cx="16" cy="33" r="5" class="wheel"/><circle cx="31" cy="33" r="5" class="wheel"/><circle cx="46" cy="33" r="5" class="wheel"/>
    </svg></span>`;

  const half = (n) => `<i class="pip-${n}">${n}</i>`;
  // A tile on a train reads inward number first, so the chain is easy to follow.
  const domHtml = (a, b, o = {}) => {
    const cls = `dom${a === b ? ' double' : ''}${o.selected ? ' selected' : ''}${o.dim ? ' dim' : ''}${o.engine ? ' engine' : ''}${o.flipping ? ' flipping' : ''}${o.drawn ? ' just-drawn' : ''}`;
    const inner = `${half(a)}${half(b)}`;
    return o.id !== undefined ? `<button class="${cls}" data-tile="${o.id}" aria-pressed="${!!o.selected}" aria-label="${a} and ${b}${o.dim ? ', does not fit right now' : ''}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${o.engine ? 'Starting double ' : ''}${a} and ${b}">${inner}</span>`;
  };

  // The longest string of hand tiles that can be laid end to end from `end` (ties: more pips).
  // Returns [{ tile, from }] in play order, `from` being the number that touches the previous tile.
  function longestChain(hand, end) {
    let best = [];
    let bestPips = -1;
    let budget = 50000;
    const used = new Set();
    const path = [];
    const go = (e, pips) => {
      if (--budget < 0) return;
      if (path.length > best.length || (path.length === best.length && pips > bestPips)) { best = [...path]; bestPips = pips; }
      for (const t of hand) {
        if (used.has(t.id) || (t.a !== e && t.b !== e)) continue;
        used.add(t.id);
        path.push({ tile: t, from: e });
        go(t.a === e ? t.b : t.a, pips + t.a + t.b);
        path.pop();
        used.delete(t.id);
      }
    };
    go(end, 0);
    return best;
  }

  function summaryHtml(h, g, ctx, last) {
    const { esc } = ctx;
    const blocks = g.view.players.map((p) => {
      const r = h.results[p];
      return `<div class="sum-player"><h3>${esc(p)}${h.outBy === p ? ' went out' : ''}<span>+${r.points}</span></h3>
        <div class="melds">${r.left.map((t) => domHtml(t.a, t.b)).join('')}</div></div>`;
    }).join('');
    const totals = g.view.players.map((p) => `${esc(p)} ${g.view.scores[p].slice(0, h.round + 1).reduce((a, b) => a + b, 0)}`).join(', ');
    return `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-label="Round ${h.round + 1} results">
      <h2>Round ${h.round + 1} results</h2>
      <p class="sub">${h.outBy ? '' : 'Nobody could move and the boneyard was empty. '}Every dot left in your hand counts against you.</p>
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
    const active = v.status === 'active';
    const myTurn = v.turn === me && active;
    const scope = `${g.id}:${v.round}`;
    if (selectedFor !== scope) { selected = null; selectedFor = scope; }
    if (selected !== null && !v.hand.some((t) => t.id === selected)) selected = null;
    const playable = new Set(v.legal.map((m) => m.tileId));
    const targets = new Set(v.legal.filter((m) => m.tileId === selected).map((m) => m.train));
    // Sorted unless you've dragged tiles around; a drawn tile slots into place, or goes on the end if you've arranged them yourself.
    const orderKey = `mt-order-${g.id}-${v.round}`;
    const byId = new Map(v.hand.map((t) => [t.id, t]));
    const tileCmp = (x, y) => x.a - y.a || x.b - y.b;
    const sorted = [...v.hand].sort(tileCmp);
    const savedOrder = store.get(orderKey);
    const order = savedOrder ? ctx.placeNew(savedOrder.filter((id) => byId.has(id)), v.hand, ctx.sortMode(g.id, 'num') === 'num' ? tileCmp : null) : sorted.map((t) => t.id);
    const hand = order.map((id) => byId.get(id));
    // Tiles you've turned around with a double tap. Only changes how they look in your hand;
    // the train always lays a tile the right way round.
    const flipKey = `mt-flip-${g.id}-${v.round}`;
    const flipped = new Set(store.get(flipKey, []).filter((id) => byId.has(id)));
    const face = (t) => (flipped.has(t.id) ? [t.b, t.a] : [t.a, t.b]);
    const flipping = justFlipped;
    justFlipped = null;
    const stuck = myTurn && !v.legal.length;
    const doubleOn = v.openDouble ? (v.openDouble === v.mex ? 'the Mexican train' : v.openDouble === me ? 'your train' : `${esc(v.openDouble)}'s train`) : '';

    const seenKey = `mt-seen-${g.id}`;
    const seen = Math.min(store.get(seenKey, 0), v.history.length);
    const pending = seen < v.history.length ? v.history[seen] : null;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.totals[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (v.chaining) status = selected === null ? 'First-turn train: keep adding tiles to your train, or tap Done.' : (targets.size ? 'Tap "Play here" on your train.' : "That tile doesn't fit on your train.");
    else if (stuck) status = v.boneyardCount ? `Nothing fits${doubleOn ? ` the double on ${doubleOn}` : ''}. Draw a tile.` : 'Nothing fits and the boneyard is empty. Pass.';
    else if (doubleOn) status = `The double on ${doubleOn} has to be covered before anything else.`;
    else if (selected === null) status = `Your turn. Drag a tile onto a train, or tap one${v.drew ? ' (you have to play now that one fits)' : ''}.${v.mayChain ? ' First turn of the round: you can lay a whole train on your own train.' : ''}`;
    else status = targets.size ? 'Now tap "Play here" on a train.' : "That tile doesn't fit anywhere right now.";

    const trainHtml = (key, title, note) => {
      const tr = v.trains[key];
      const end = tr.tiles.length ? tr.tiles[tr.tiles.length - 1].out : v.engine;
      // The train marker sits at the left end when the train is open (the Mexican train's always is).
      const marker = key === v.mex || tr.open;
      const who = key === v.mex ? 'Mexican train' : key === me ? 'your train' : `${esc(key)}'s train`;
      return `<div class="mt-train ${v.openDouble === key ? 'must' : ''}" data-drop-train="${esc(key)}" data-train-color="${colorOf(key)}">
        <h3>${title}<span>${note}</span></h3>
        <div class="mt-tiles">
          ${marker ? loco(colorOf(key), `${key === v.mex ? 'Mexican train marker' : `Train marker: ${who} is open`}`) : ''}
          ${domHtml(v.engine, v.engine, { engine: true })}
          ${tr.tiles.map((t) => domHtml(t.out === t.b ? t.a : t.b, t.out)).join('')}
          ${targets.has(key) ? `<button class="rk-new" data-play="${esc(key)}">Play here</button>` : `<span class="mt-end">needs ${end}</span>`}
        </div>
      </div>`;
    };
    const colors = g.trainColors || {};
    const colorOf = (key) => (key === v.mex ? 'silver' : colors[key] || 'green');
    const openNote = (p) => (v.trains[p].open ? (p === me ? `Open: ${opps.length > 1 ? 'anyone' : esc(opps[0])} can play here until you do` : 'Open: you can play here') : p === me ? 'Only you can play here' : 'Closed to you');
    // Everyone else's trains first (in turn order after you), then the Mexican train, then yours nearest your hand.
    // With a crowd, a small tag shows how many tiles each of them holds.
    const held = (p) => (opps.length > 1 ? ` · ${v.handCounts[p]} in hand${v.turn === p ? ' · their turn' : ''}` : '');

    root.innerHTML = `<section class="mt">
      <header class="fc-top"><span class="fc-round">Mexican Train, round ${v.round + 1} of ${v.rounds}, ${v.boneyardCount} in the boneyard</span></header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : ''}<br><small>${v.handCounts[p]} tile${v.handCounts[p] === 1 ? '' : 's'} left</small></span><b>${v.totals[p]}</b></div>`).join('')}
      </div>
      <div class="mt-trains">
        ${opps.map((p) => trainHtml(p, `${esc(ctx.label(p))}'s train`, openNote(p) + held(p))).join('')}
        ${trainHtml(v.mex, 'Mexican train', 'Anyone can play here')}
        ${trainHtml(me, 'Your train', openNote(me))}
      </div>
      <div class="rk-dock">
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        <div class="mt-hand">${hand.map((t) => domHtml(...face(t), { id: t.id, selected: t.id === selected, dim: myTurn && !playable.has(t.id), flipping: t.id === flipping, drawn: (v.drawn || []).includes(t.id) })).join('') || '<span class="rk-hint">No tiles left.</span>'}</div>
        <div class="fc-actions">
          <div class="group"><button class="btn sm" data-act="sort">Sort tiles</button><button class="btn sm" data-act="line-up">Line up my train</button><button class="btn sm" data-act="color" aria-expanded="${pickerOpen}"><span class="mt-dot" data-train-color="${colorOf(me)}"></span>Train color</button></div>
          ${active && v.chaining ? `<div class="group"><button class="btn primary" data-act="done">Done with my train</button></div>` : active ? `<div class="group"><button class="btn ${stuck ? 'primary' : ''}" data-act="draw" ${stuck ? '' : 'disabled'}>${v.boneyardCount ? 'Draw a tile' : 'Pass'}</button></div>` : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
        ${pickerOpen ? `<div class="mt-colors" role="group" aria-label="Your train color">
          ${TRAIN_COLORS.map(([id, name]) => `<button class="mt-swatch" data-set-train="${id}" data-train-color="${id}" aria-pressed="${colorOf(me) === id}"><span class="mt-dot"></span>${name}${opps.filter((p) => colors[p] === id).map((p) => ` <small>(${esc(p)})</small>`).join('')}</button>`).join('')}
        </div>` : ''}
      </div>
      <details class="fc-more"><summary>Rules, score sheet and recent moves</summary>
        <ul class="fc-log">
          <li>One tile per turn: on your own train, the Mexican train, or ${opps.length > 1 ? "anyone else's" : `${esc(opps[0])}'s`} train while it's open.</li>
          ${v.rules && v.rules.firstTrain ? `<li><b>House rule, this game:</b> on your first turn of each round you can lay as many tiles as connect on your own train, then tap Done (it stops by itself when nothing else fits). Doubles inside that train don't need covering, but if it ends on a double, that double has to be covered next. Playing on the Mexican train first instead is a normal one-tile turn.</li>` : '<li>House rule for a first-turn train is off in this game (it can be turned on for new games under House rules on the home screen).</li>'}
          <li>Drag a tile onto a train to play it there, or tap it and then "Play here".</li>
          <li>Double-tap a tile in your hand to turn it around. Drag tiles to put them in any order. Neither changes how a tile is laid on a train; that's always done the right way round for you.</li>
          <li>If nothing fits you draw one tile. If that doesn't fit either, your train opens until you next play on it.</li>
          <li>A double gives you another turn, and it has to be covered before anyone plays anywhere else.</li>
          <li>Each round starts from the next double down, 12 through blank. Lowest total after 13 rounds wins.</li>
        </ul>
        <table class="fc-sheet"><thead><tr><th>Double</th>${v.players.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
        <tbody>${Array.from({ length: v.rounds }, (_, i) => `<tr class="${i === v.round && active ? 'now' : ''}"><th>${v.rounds - 1 - i}</th>${v.players.map((p) => `<td>${v.scores[p][i] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody>
        <tfoot><tr><th>Total</th>${v.players.map((p) => `<td>${v.totals[p]}</td>`).join('')}</tr></tfoot></table>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
      ${pending ? summaryHtml(pending, g, ctx, seen === v.history.length - 1) : ''}
    </section>`;

    // Drag a tile onto a train to play it there.
    const trainName = (key) => (key === v.mex ? 'the Mexican train' : key === me ? 'your train' : `${key}'s train`);
    const dropOnTrain = (el) => ({
      el,
      onDrop: (tileId) => {
        const key = el.dataset.dropTrain;
        if (!myTurn) return ctx.toast(`It's ${them}'s turn.`);
        if (v.legal.some((m) => m.tileId === tileId && m.train === key)) { selected = null; return ctx.move({ type: 'play', tileId, train: key }); }
        const t = byId.get(tileId);
        const tr = v.trains[key];
        const end = tr.tiles.length ? tr.tiles[tr.tiles.length - 1].out : v.engine;
        if (v.chaining && key !== me) return ctx.toast("You're laying your first-turn train: only your own train for now, or tap Done.");
        if (v.openDouble && key !== v.openDouble) return ctx.toast(`The double on ${trainName(v.openDouble)} has to be covered first.`);
        if (key !== me && key !== v.mex && !tr.open) return ctx.toast(`${key}'s train isn't open.`);
        ctx.toast(t && t.a !== end && t.b !== end ? `That tile doesn't have a ${end} for ${trainName(key)}.` : "That tile can't go there right now.");
      },
    });
    ctx.dragReorder(root.querySelector('.mt-hand'), '[data-tile]', (el) => Number(el.dataset.tile), (next) => { ctx.setSortMode(g.id, ''); store.set(orderKey, next); ctx.redraw(); },
      [...root.querySelectorAll('[data-drop-train]')].map(dropOnTrain));

    const more = root.querySelector('.fc-more');
    more.open = store.get('mt-more-open', false);
    more.addEventListener('toggle', () => store.set('mt-more-open', more.open));

    root.querySelector('.mt').addEventListener('click', async (e) => {
      const tileEl = e.target.closest('[data-tile]');
      if (tileEl) {
        const id = Number(tileEl.dataset.tile);
        const now = Date.now();
        if (lastTap && lastTap.id === id && now - lastTap.at < DOUBLE_TAP_MS) {
          // Double tap: turn the tile around, and undo the selection change the first tap made.
          selected = lastTap.before;
          lastTap = null;
          flipped.has(id) ? flipped.delete(id) : flipped.add(id);
          store.set(flipKey, [...flipped]);
          justFlipped = id;
          return ctx.redraw();
        }
        lastTap = { id, at: now, before: selected };
        if (!myTurn) return;
        selected = selected === id ? null : id;
        return ctx.redraw();
      }
      const playEl = e.target.closest('[data-play]');
      if (playEl) { const tileId = selected; selected = null; return ctx.move({ type: 'play', tileId, train: playEl.dataset.play }); }
      const colorEl = e.target.closest('[data-set-train]');
      if (colorEl) {
        const c = colorEl.dataset.setTrain;
        g.trainColors = { ...colors, [me]: c };
        pickerOpen = false;
        ctx.redraw();
        try { await GameNight.api('POST', '/api/prefs', { player: me, train: c }); ctx.toast(`Your train is ${colorName(c).toLowerCase()} now.`); } catch (err) { ctx.toast(err.message); }
        return;
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'color') { pickerOpen = !pickerOpen; return ctx.redraw(); }
      if (act === 'draw') ctx.move({ type: 'draw' });
      else if (act === 'done') { selected = null; ctx.move({ type: 'done' }); }
      else if (act === 'line-up') {
        // Put the longest train you could lay from the end of your own train first, in order, each tile
        // turned so its numbers meet the next one. Everything else follows, sorted.
        const tr = v.trains[me].tiles;
        const end = tr.length ? tr[tr.length - 1].out : v.engine;
        const chain = longestChain(v.hand, end);
        const inChain = new Set(chain.map((c) => c.tile.id));
        const rest = sorted.filter((t) => !inChain.has(t.id));
        for (const { tile, from } of chain) {
          // Shown left-to-right as [from | out]: flip it if its first number isn't `from`.
          if ((tile.a === from) === flipped.has(tile.id) && tile.a !== tile.b) flipped.has(tile.id) ? flipped.delete(tile.id) : flipped.add(tile.id);
        }
        store.set(flipKey, [...flipped]);
        ctx.setSortMode(g.id, '');
        store.set(orderKey, [...chain.map((c) => c.tile.id), ...rest.map((t) => t.id)]);
        ctx.toast(chain.length ? `Your longest train from ${end}: ${chain.length} tile${chain.length === 1 ? '' : 's'}, lined up on the left.` : `Nothing in your hand connects to ${end} on your train.`);
        ctx.redraw();
      }
      else if (act === 'sort') { ctx.setSortMode(g.id, 'num'); store.set(orderKey, sorted.map((t) => t.id)); ctx.redraw(); }
      else if (act === 'seen') { store.set(seenKey, seen + 1); ctx.redraw(); }
      else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }

  GameUI['mexican-train'] = { render };
})();

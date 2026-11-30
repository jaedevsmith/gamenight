'use strict';
// Rummikub table. Tap tiles to select them, then tap where they go. You rearrange freely
// during your turn; nothing is sent to the server until you press "Play tiles".
(() => {
  const { analyze, rackPoints, COLOR_ORDER } = RummikubRules;
  const COLOR_NAME = { r: 'red', b: 'blue', k: 'black', o: 'orange', j: 'joker' };
  let draft = null; // { scope, sets: [[id]], rack: [id] }
  let sel = new Set();

  const tileHtml = (t, o = {}) => {
    const cls = `tile t-${t.c}${o.selected ? ' selected' : ''}${o.mine ? ' mine' : ''}${o.fresh ? ' fresh' : ''}${o.drawn ? ' drawn' : ''}`;
    const face = t.n === 0 ? '☺' : t.n;
    const aria = `${t.n === 0 ? 'Joker' : `${COLOR_NAME[t.c]} ${t.n}`}${o.fresh ? ', just played' : ''}${o.drawn ? ', the tile you just drew' : ''}`;
    return o.button ? `<button class="${cls}" data-tile="${t.id}" aria-pressed="${!!o.selected}" aria-label="${aria}">${face}</button>` : `<span class="${cls}" role="img" aria-label="${aria}">${face}</span>`;
  };

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const myTurn = v.turn === me && v.status === 'active';
    const tiles = new Map([...v.table.flat(), ...v.rack].map((t) => [t.id, t]));
    const fromRack = new Set(v.rack.map((t) => t.id));
    const draftKey = `rk-draft-${g.id}`;
    const orderKey = `rk-rack-${g.id}`;
    const scope = `${g.id}:${g.version}`;

    const tileCmp = (mode) => (mode === 'num' ? (x, y) => (x.n || 99) - (y.n || 99) || COLOR_ORDER[x.c] - COLOR_ORDER[y.c] : mode === 'color' ? (x, y) => COLOR_ORDER[x.c] - COLOR_ORDER[y.c] || (x.n || 99) - (y.n || 99) : null);
    const freshDraft = () => {
      // A drawn tile slots in where your last sort would put it.
      const saved = ctx.placeNew(store.get(orderKey, []).filter((id) => fromRack.has(id)), v.rack, tileCmp(ctx.sortMode(g.id)));
      return { scope, sets: v.table.map((s) => s.map((t) => t.id)), rack: saved };
    };
    if (!draft || draft.scope !== scope) {
      const saved = store.get(draftKey);
      draft = saved && saved.scope === scope ? saved : freshDraft();
      sel = new Set();
    }
    const commit = () => {
      draft.sets = draft.sets.filter((s) => s.length);
      store.set(draftKey, draft);
      store.set(orderKey, [...draft.rack, ...draft.sets.flat().filter((id) => fromRack.has(id))]);
      ctx.redraw();
    };

    const sets = draft.sets.map((ids) => ({ ids, ...analyze(ids.map((id) => tiles.get(id))) }));
    const placed = draft.sets.flat().filter((id) => fromRack.has(id));
    const invalid = sets.filter((s) => !s.valid).length;
    const firstPoints = sets.filter((s) => s.valid && s.ids.every((id) => fromRack.has(id))).reduce((a, s) => a + s.value, 0);
    const melded = v.melded[me];
    const canPlay = myTurn && placed.length > 0 && !invalid && (melded || firstPoints >= v.firstPlayMin);
    // The latest play stays lit until the next one: gold dots on the tiles that came off a rack,
    // a glow around every set that is new or was changed.
    const justPlayed = new Set(v.lastPlay ? v.lastPlay.ids : []);
    const keyOf = (ids) => [...ids].sort((a, b) => a - b).join(',');
    const changedSets = new Set(v.lastPlay ? v.lastPlay.changed || v.table.filter((s) => s.some((t) => justPlayed.has(t.id))).map((s) => keyOf(s.map((t) => t.id))) : []);
    const whoPlayed = v.lastPlay ? (v.lastPlay.player === me ? 'you' : esc(v.lastPlay.player)) : '';
    const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

    let status;
    if (v.status === 'finished') {
      const iWon = v.winners.includes(me);
      status = v.winners.length > 1 ? (iWon ? `Tie game: you and ${esc(ctx.listNames(v.winners.filter((p) => p !== me)))} were left holding the same points.` : `${esc(ctx.listNames(v.winners))} tie.`) : `${iWon ? 'You win' : `${esc(v.winners[0])} wins`}, ${Math.abs(v.scores[me])} points ${iWon ? 'to you' : 'against you'}.`;
    } else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (!placed.length) status = melded ? `Your turn. Tap tiles to pick them up, then tap where they go. Or ${v.poolCount ? 'draw a tile' : 'pass'}.` : `Your turn. Your first play has to be new sets from your rack worth ${v.firstPlayMin} or more. Or ${v.poolCount ? 'draw a tile' : 'pass'}.`;
    else if (invalid) status = `${n(invalid, 'set')} outlined in red ${invalid === 1 ? "isn't" : "aren't"} valid yet.`;
    else if (!melded && firstPoints < v.firstPlayMin) status = `Your first play needs ${v.firstPlayMin} points. You have ${firstPoints} down.`;
    else status = `Ready to play ${n(placed.length, 'tile')}.`;

    const setHtml = (s, i) => `<div class="rk-set ${s.valid ? '' : 'bad'}${changedSets.has(keyOf(s.ids)) ? ' latest' : ''}">${s.ordered.map((t) => tileHtml(t, { button: true, selected: sel.has(t.id), mine: fromRack.has(t.id), fresh: justPlayed.has(t.id), drawn: t.id === v.lastDrawn })).join('')}${sel.size && myTurn ? `<button class="rk-drop" data-add="${i}" aria-label="Add selected tiles to this set">+</button>` : '<span class="rk-drop spacer" aria-hidden="true"></span>'}</div>`;
    const rackTiles = draft.rack.map((id) => tiles.get(id));
    const finalRack = v.finalRacks ? opps.filter((p) => v.finalRacks[p].length).map((p) => `<p class="rk-left">${esc(p)} was left holding ${rackPoints(v.finalRacks[p])} points:</p><div class="rk-set plain">${[...v.finalRacks[p]].sort((a, b) => COLOR_ORDER[a.c] - COLOR_ORDER[b.c] || a.n - b.n).map((t) => tileHtml(t)).join('')}</div>`).join('') : '';

    root.innerHTML = `<section class="rk">
      <header class="fc-top"><span class="fc-round">Rummikub, ${v.poolCount} in the pool</span></header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : ''}</span><b>${v.rackCounts[p]}<small> tiles</small></b></div>`).join('')}
      </div>
      <div class="rk-table">
        ${sets.length ? sets.map(setHtml).join('') : `<p class="empty">The table is empty. Sets are 3 or 4 of one number in different colors, or 3 or more in a row in one color.</p>`}
        ${sel.size && myTurn ? `<button class="rk-new" data-act="new">Start a new set here</button>` : '<span class="rk-new spacer" aria-hidden="true">Start a new set here</span>'}
      </div>
      ${finalRack}
      ${changedSets.size || v.lastDrawn !== null ? `<p class="rk-legend">${changedSets.size ? `<span class="item"><span class="key latest"></span>What ${whoPlayed} just played</span>` : ''}${v.lastDrawn !== null ? `<span class="item"><span class="key drawn"></span>The tile you just drew</span>` : ''}</p>` : ''}
      <div class="rk-dock">
        <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
        <div class="rk-rack" data-act="to-rack">${rackTiles.map((t) => tileHtml(t, { button: true, selected: sel.has(t.id), drawn: t.id === v.lastDrawn })).join('') || `<span class="rk-hint">${v.status === 'finished' ? 'Rack empty.' : 'All your tiles are on the table.'}</span>`}</div>
        <div class="fc-actions">
          <div class="group">
            <button class="btn sm" data-act="sort-num">Sort by number</button>
            <button class="btn sm" data-act="sort-color">Sort by color</button>
            ${myTurn && [...sel].some((id) => fromRack.has(id) && !draft.rack.includes(id)) ? `<button class="btn sm" data-act="to-rack">Back to my rack</button>` : ''}
            ${myTurn ? `<button class="btn sm" data-act="reset" ${placed.length || JSON.stringify(draft.sets) !== JSON.stringify(v.table.map((s) => s.map((t) => t.id))) ? '' : 'disabled'}>Undo everything</button>` : ''}
          </div>
          ${v.status === 'active' ? `<div class="group">
            <button class="btn" data-act="draw" ${myTurn && !placed.length ? '' : 'disabled'}>${v.poolCount ? 'Draw a tile' : 'Pass'}</button>
            <button class="btn primary" data-act="play" ${canPlay ? '' : 'disabled'}>Play tiles</button>
          </div>` : `<div class="group"><a class="btn primary" href="#/">Back to all games</a></div>`}
        </div>
      </div>
      <details class="fc-more"><summary>How to move tiles, and recent moves</summary>
        <ul class="fc-log">
          <li>Tap one or more tiles to select them. Tap the + on a set to add them to it, or "Start a new set here".</li>
          <li>To split a run, select the tiles you're pulling off and start a new set with them.</li>
          <li>Tiles with a gold bar came from your rack this turn. Select them and tap your rack to take them back.</li>
          <li>A gold glow surrounds every set that was new or changed in the latest play, with a gold dot on the tiles that came off the rack.</li>
          <li>A blue glow marks the tile you most recently drew.</li>
          <li>Jokers can be moved like any tile, as long as every set is valid when you play.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
    </section>`;

    ctx.dragReorder(root.querySelector('.rk-rack'), '[data-tile]', (el) => Number(el.dataset.tile), (next) => { ctx.setSortMode(g.id, ''); draft.rack = next; commit(); });

    const more = root.querySelector('.fc-more');
    more.open = store.get('rk-more-open', false);
    more.addEventListener('toggle', () => store.set('rk-more-open', more.open));

    const moveSelected = (target) => {
      const ids = [...sel];
      draft.sets = draft.sets.map((s) => (s === target ? s : s.filter((id) => !sel.has(id))));
      draft.rack = draft.rack.filter((id) => !sel.has(id));
      for (const id of ids) if (!target.includes(id)) target.push(id);
      sel = new Set();
      commit();
    };

    root.querySelector('.rk').addEventListener('click', async (e) => {
      const tileEl = e.target.closest('[data-tile]');
      if (tileEl) {
        if (!myTurn) return;
        const id = Number(tileEl.dataset.tile);
        if (!melded && !fromRack.has(id)) return ctx.toast(`Tiles on the table are off limits until you've made your first play of ${v.firstPlayMin} or more.`);
        sel.has(id) ? sel.delete(id) : sel.add(id);
        return ctx.redraw();
      }
      const add = e.target.closest('[data-add]');
      if (add) {
        const target = draft.sets[Number(add.dataset.add)];
        if (!melded && target.some((id) => !fromRack.has(id))) return ctx.toast(`You can't add to sets on the table until you've made your first play of ${v.firstPlayMin} or more.`);
        return moveSelected(target);
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'new') { const fresh = []; draft.sets.push(fresh); moveSelected(fresh); }
      else if (act === 'to-rack') {
        if (!sel.size) return;
        const back = [...sel].filter((id) => fromRack.has(id) && !draft.rack.includes(id));
        if ([...sel].some((id) => !fromRack.has(id))) ctx.toast('Tiles that were already on the table have to stay there.');
        draft.sets = draft.sets.map((s) => s.filter((id) => !back.includes(id)));
        draft.rack.push(...back);
        sel = new Set();
        commit();
      } else if (act === 'reset') { draft = freshDraft(); sel = new Set(); commit(); }
      else if (act === 'sort-num' || act === 'sort-color') {
        const mode = act === 'sort-num' ? 'num' : 'color';
        ctx.setSortMode(g.id, mode);
        const cmp = tileCmp(mode);
        draft.rack.sort((a, b) => cmp(tiles.get(a), tiles.get(b)));
        commit();
      } else if (act === 'play') ctx.move({ type: 'play', table: draft.sets });
      else if (act === 'draw') ctx.move({ type: 'draw' });
      else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }

  GameUI.rummikub = { render };
})();

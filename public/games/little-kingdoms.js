'use strict';
// Kingdomino table: the row being built, the new row to pick from, and your 5 x 5 kingdom.
(() => {
  const K = Kit;
  const LAND = { W: ['#e8c547', 'wheat'], F: ['#2f7a3c', 'forest'], L: ['#3a8bd1', 'lake'], G: ['#8fd16a', 'grass'], S: ['#7d8a5a', 'swamp'], M: ['#6b5a4a', 'mine'], castle: ['#f3ead6', 'castle'] };
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let at = null; // { x, y }
  let dir = 0;
  let pick = null;
  let stepFor = null;

  const half = (h) => `<span class="lk-sq" style="--l:${LAND[h.t][0]}" title="${LAND[h.t][1]}">${h.c ? '♛'.repeat(h.c) : ''}</span>`;
  const tileHtml = (t, o = {}) => `<${o.btn ? 'button' : 'div'} class="lk-tile ${o.sel ? 'sel' : ''} ${o.taken ? 'taken' : ''}" ${o.btn ? `data-pick="${o.i}"` : ''}><small>${t.n}</small>${half(t.a)}${half(t.b)}${o.owner ? `<em>${o.owner}</em>` : ''}</${o.btn ? 'button' : 'div'}>`;

  function landGrid(v, p, o = {}) {
    const land = v.lands[p];
    const keys = Object.keys(land).map((k) => k.split(',').map(Number));
    const xs = keys.map((c) => c[0]);
    const ys = keys.map((c) => c[1]);
    // Show the 9 x 9 around the castle when building, otherwise just what's built plus a margin.
    const [x0, x1, y0, y1] = o.full ? [-4, 4, -4, 4] : [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const lim = [Math.max(...xs) - 4, Math.min(...xs) + 4, Math.max(...ys) - 4, Math.min(...ys) + 4];
    const prev = new Map((o.preview || []).map((s) => [`${s.x},${s.y}`, s]));
    const fresh = new Set(v.last && v.last.player === p && v.last.cells ? v.last.cells : []);
    let h = '';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = `${x},${y}`;
      const sq = land[k];
      const pv = prev.get(k);
      const out = x < lim[0] || x > lim[1] || y < lim[2] || y > lim[3];
      if (sq) h += `<div class="lk-c ${sq.t === 'castle' ? 'castle' : ''} ${fresh.has(k) ? 'fresh' : ''}" style="--l:${LAND[sq.t][0]}">${sq.t === 'castle' ? '🏰' : sq.c ? '♛'.repeat(sq.c) : ''}</div>`;
      else if (pv) h += `<button class="lk-c preview ${o.ok ? 'ok' : 'bad'}" style="--l:${LAND[pv.t][0]}" data-x="${x}" data-y="${y}">${pv.c ? '♛'.repeat(pv.c) : ''}</button>`;
      else h += `<${o.click && !out ? 'button' : 'div'} class="lk-c empty ${out ? 'out' : ''}" ${o.click && !out ? `data-x="${x}" data-y="${y}"` : ''}></${o.click && !out ? 'button' : 'div'}>`;
    }
    return `<div class="lk-grid ${o.small ? 'small' : ''}" style="grid-template-columns: repeat(${x1 - x0 + 1}, var(--lk))">${h}</div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const key = `${g.id}:${v.moveNo}`;
    if (stepFor !== key) { at = null; dir = 0; pick = null; stepFor = key; }
    const building = myTurn && v.phase === 'build' && v.current;
    const tile = v.current;
    const preview = building && at ? [{ x: at.x, y: at.y, ...tile.a }, { x: at.x + DIRS[dir][0], y: at.y + DIRS[dir][1], ...tile.b }] : null;
    const ok = !!(preview && v.canPlace.some((p) => p.x === at.x && p.y === at.y && p.dir === dir));
    const needPick = v.next.length > 0;
    const openPicks = v.next.map((s, i) => (s.owner ? -1 : i)).filter((i) => i >= 0);
    if (pick !== null && !openPicks.includes(pick)) pick = null;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (v.phase === 'first') status = 'Pick a tile from the row. The lower the number, the sooner you choose next round.';
    else if (!v.canPlace.length) status = `Tile ${tile.n} can't fit anywhere, so it goes away.${needPick ? ' Pick your next tile.' : ''}`;
    else if (!at) status = `Build tile ${tile.n}: tap a square for its first half. It has to touch your castle or a matching land.`;
    else if (!ok) status = "It doesn't fit like that. Rotate it, or tap another square.";
    else status = needPick && pick === null ? 'Looks good. Now pick a tile from the new row.' : 'Looks good. Tap Build.';

    const canGo = building && (v.canPlace.length ? ok : true) && (!needPick || pick !== null);
    root.innerHTML = `<section class="fc std lk">
      <header class="fc-top"><span class="fc-round">Kingdomino · ${v.phase === 'first' ? 'first picks' : `round ${v.roundNo}`}</span><span>${v.tilesLeft} tiles left</span></header>
      ${K.scores(ctx, v, (p) => v.scores[p])}
      ${v.line.length ? `<div class="lk-row"><small>Building now</small>${v.line.map((s, i) => tileHtml(s.tile, { owner: s.owner ? esc(s.owner === me ? 'you' : s.owner) : '', sel: i === v.at, taken: i < v.at })).join('')}</div>` : ''}
      ${v.next.length ? `<div class="lk-row"><small>Next row: pick one</small>${v.next.map((s, i) => tileHtml(s.tile, { btn: myTurn && !s.owner, i, sel: pick === i, owner: s.owner ? esc(s.owner === me ? 'you' : s.owner) : '' })).join('')}</div>` : ''}
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${landGrid(v, me, { full: building, click: building && v.canPlace.length, preview, ok })}
      ${active && myTurn && v.phase !== 'first' ? `<div class="fc-actions"><div class="group">
        ${v.canPlace.length ? `<button class="btn" data-act="rotate" ${at ? '' : 'disabled'}>Rotate</button>` : ''}
        <button class="btn primary" data-act="go" ${canGo ? '' : 'disabled'}>${v.canPlace.length ? 'Build' : 'Throw it away'}${needPick ? ' and pick' : ''}</button></div></div>` : ''}
      ${active && myTurn && v.phase === 'first' ? `<div class="fc-actions"><div class="group"><button class="btn primary" data-act="first" ${pick !== null ? '' : 'disabled'}>Pick it</button></div></div>` : ''}
      ${active ? '' : K.backToGames}
      <div class="lk-others">${ctx.othersAt(v.players).map((p) => `<div><h3>${esc(ctx.label(p))} · ${v.scores[p]}</h3>${landGrid(v, p, { small: true })}</div>`).join('')}</div>
      ${K.drawer(ctx, v, [
        'Each round a row of numbered tiles comes out. Everyone picks one (two each with two players). The lower the number you take, the earlier you pick next round; higher numbers have more crowns ♛.',
        'On your turn, build the tile you picked last round, then pick from the new row.',
        'A tile must touch your castle or the same land (wheat to wheat, lake to lake...), and your whole kingdom must fit in a 5 x 5 square. If it can\'t go anywhere, it\'s thrown away.',
        'Score every connected patch of one land: squares times crowns in it. A patch with no crowns scores nothing.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'lk');
    root.querySelector('.lk').addEventListener('click', (e) => {
      const pk = e.target.closest('[data-pick]');
      if (pk) { pick = Number(pk.dataset.pick); return ctx.redraw(); }
      const c = e.target.closest('[data-x]');
      if (c && building) {
        const x = Number(c.dataset.x);
        const y = Number(c.dataset.y);
        if (at && at.x === x && at.y === y) dir = (dir + 1) % 4;
        else {
          at = { x, y };
          // Turn it to the first way that fits from this square.
          const d = [0, 1, 2, 3].find((dd) => v.canPlace.some((p) => p.x === x && p.y === y && p.dir === dd));
          dir = d === undefined ? 0 : d;
        }
        return ctx.redraw();
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'rotate') { dir = (dir + 1) % 4; ctx.redraw(); }
      else if (act === 'first') ctx.move({ type: 'pick', pick });
      else if (act === 'go') ctx.move(v.canPlace.length ? { type: 'place', x: at.x, y: at.y, dir, pick: pick === null ? undefined : pick } : { type: 'discard', pick: pick === null ? undefined : pick });
    });
  }
  GameUI['little-kingdoms'] = { render };
})();

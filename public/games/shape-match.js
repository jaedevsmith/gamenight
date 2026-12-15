'use strict';
// Qwirkle table: the open grid, your six tiles, and tiles you've laid this turn (not sent yet).
(() => {
  const K = Kit;
  const R = ShapeMatchRules;
  const HEX = ['#e2483d', '#f08a24', '#f2c230', '#3aa85a', '#3a7fd8', '#8e52c9'];
  const PATH = {
    0: '<circle cx="20" cy="20" r="12"/>',
    1: '<rect x="8" y="8" width="24" height="24" rx="2"/>',
    2: '<path d="M20 5 35 20 20 35 5 20z"/>',
    3: '<path d="M20 4l4.5 11.5L36 20l-11.5 4.5L20 36l-4.5-11.5L4 20l11.5-4.5z"/>',
    4: '<circle cx="20" cy="11" r="7"/><circle cx="11" cy="23" r="7"/><circle cx="29" cy="23" r="7"/><rect x="17" y="20" width="6" height="14"/>',
    5: '<path d="M20 3l3.4 8.8 8.6-3.6-3.6 8.6L37 20l-8.6 3.4 3.6 8.6-8.6-3.6L20 37l-3.4-8.6-8.6 3.6 3.6-8.6L3 20l8.6-3.4-3.6-8.6 8.6 3.6z"/>',
  };
  const tileSvg = (t) => `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="${HEX[t.c]}">${PATH[t.sh]}</g></svg>`;
  const tileName = (t) => `${R.COLORS[t.c]} ${R.SHAPES[t.sh]}`;
  let staged = []; // [{ id, x, y }]
  let sel = null;
  let swapping = false;
  let swapPick = [];
  let stagedFor = null;

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const turnKey = `${g.id}:${v.moveNo}`;
    if (stagedFor !== turnKey) { staged = []; sel = null; swapping = false; swapPick = []; stagedFor = turnKey; }
    const byId = new Map(v.hand.map((t) => [t.id, t]));
    staged = staged.filter((s) => byId.has(s.id));
    const stagedIds = new Set(staged.map((s) => s.id));
    const board = { ...v.board };
    for (const s of staged) board[R.key(s.x, s.y)] = byId.get(s.id);
    const check = staged.length ? R.check(v.board, staged.map((s) => ({ x: s.x, y: s.y, tile: byId.get(s.id) }))) : null;

    // Bounds: everything on the table plus a ring of empty squares.
    const cells = Object.keys(board).map((k) => k.split(',').map(Number));
    if (!cells.length) cells.push([0, 0]);
    const xs = cells.map((c) => c[0]);
    const ys = cells.map((c) => c[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...ys) - 1, Math.max(...ys) + 1];
    const lastCells = new Set(v.last && v.last.cells ? v.last.cells : []);
    const stagedAt = new Map(staged.map((s) => [R.key(s.x, s.y), s]));
    let grid = '';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = R.key(x, y);
      const t = board[k];
      if (t) grid += `<button class="sm-cell sm-tile ${stagedAt.has(k) ? 'staged' : ''} ${lastCells.has(k) ? 'fresh' : ''}" data-x="${x}" data-y="${y}" aria-label="${tileName(t)}${stagedAt.has(k) ? ', yours this turn: tap to take it back' : ''}">${tileSvg(t)}</button>`;
      else grid += `<button class="sm-cell empty" data-x="${x}" data-y="${y}" aria-label="Empty square" ${myTurn && sel !== null ? '' : 'tabindex="-1"'}></button>`;
    }

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (swapping) status = `Tap tiles to trade back into the bag (${swapPick.length} picked), then Swap.`;
    else if (check && !check.ok) status = check.error;
    else if (check) status = `That's worth ${check.points}${check.sixes ? ', with a line of six!' : ''}. Add more, or tap Play.`;
    else if (sel !== null) status = `Tap a square for the ${tileName(byId.get(sel))}.`;
    else status = `Your turn. Tap a tile, then a square. Lines are one color or one shape, never a repeat.`;

    const hand = v.hand.filter((t) => !stagedIds.has(t.id));
    root.innerHTML = `<section class="fc std smx">
      <header class="fc-top"><span class="fc-round">Qwirkle</span><span>${v.bagCount} in the bag</span></header>
      ${K.scores(ctx, v, (p) => v.scores[p])}
      <div class="sm-board-wrap"><div class="sm-board" style="grid-template-columns: repeat(${x1 - x0 + 1}, var(--sm))">${grid}</div></div>
      ${v.last && v.last.player !== me && v.last.points ? `<p class="rk-hint">${esc(v.last.player)} scored ${v.last.points} (glowing).</p>` : ''}
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      <div class="sm-hand">${hand.map((t) => `<button class="sm-cell sm-tile ${sel === t.id || swapPick.includes(t.id) ? 'picked' : ''}" data-tile="${t.id}" aria-pressed="${sel === t.id || swapPick.includes(t.id)}" aria-label="${tileName(t)}">${tileSvg(t)}</button>`).join('')}</div>
      ${active ? `<div class="fc-actions">
        ${swapping ? `<div class="group"><button class="btn primary" data-act="do-swap" ${swapPick.length ? '' : 'disabled'}>Swap ${swapPick.length || ''}</button><button class="btn" data-act="cancel">Cancel</button></div>`
          : `<div class="group"><button class="btn primary" data-act="play" ${myTurn && check && check.ok ? '' : 'disabled'}>Play${check && check.ok ? ` for ${check.points}` : ''}</button><button class="btn" data-act="clear" ${staged.length ? '' : 'disabled'}>Take back</button></div>
             <div class="group">${v.bagCount ? `<button class="btn sm" data-act="swap" ${myTurn && !staged.length ? '' : 'disabled'}>Swap tiles</button>` : `<button class="btn sm" data-act="pass" ${myTurn ? '' : 'disabled'}>Pass</button>`}</div>`}
      </div>` : K.backToGames}
      ${K.drawer(ctx, v, [
        'Lay tiles in one straight line, touching what\'s on the table. Every line on the table is either one color with no shape repeated, or one shape with no color repeated, so no line is longer than six.',
        'You score one point per tile in every line you add to (your tiles can make two lines at once). Finish a line of six for 6 more.',
        'Instead of laying tiles you can swap any of yours with the bag. Once the bag is empty, the first to use every tile scores 6 more and ends the game.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'sm');
    const wrap = root.querySelector('.sm-board-wrap');
    if (wrap && !staged.length) { wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2; wrap.scrollTop = (wrap.scrollHeight - wrap.clientHeight) / 2; }

    root.querySelector('.smx').addEventListener('click', (e) => {
      const t = e.target.closest('[data-tile]');
      if (t) {
        const id = Number(t.dataset.tile);
        if (swapping) swapPick = swapPick.includes(id) ? swapPick.filter((x) => x !== id) : [...swapPick, id];
        else sel = sel === id ? null : id;
        return ctx.redraw();
      }
      const cell = e.target.closest('[data-x]');
      if (cell && myTurn && !swapping) {
        const x = Number(cell.dataset.x);
        const y = Number(cell.dataset.y);
        const at = staged.findIndex((s) => s.x === x && s.y === y);
        if (at >= 0) { staged.splice(at, 1); return ctx.redraw(); }
        if (sel !== null && cell.classList.contains('empty')) { staged.push({ id: sel, x, y }); sel = null; return ctx.redraw(); }
        return;
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'play') ctx.move({ type: 'place', tiles: staged });
      else if (act === 'clear') { staged = []; ctx.redraw(); }
      else if (act === 'swap') { swapping = true; sel = null; ctx.redraw(); }
      else if (act === 'cancel') { swapping = false; swapPick = []; ctx.redraw(); }
      else if (act === 'do-swap') { const ids = swapPick; swapPick = []; swapping = false; ctx.move({ type: 'swap', ids }); }
      else if (act === 'pass') ctx.move({ type: 'pass' });
    });
  }
  GameUI['shape-match'] = { render };
})();

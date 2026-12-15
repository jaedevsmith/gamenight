'use strict';
// Azul table: displays and the middle up top, your board (pattern lines, wall, floor) below,
// everyone else's boards small underneath.
(() => {
  const K = Kit;
  const COLORS = ['#2f6fd6', '#f2c230', '#d9453b', '#2b2731', '#5fc7b4'];
  const NAMES = ['blue', 'yellow', 'red', 'black', 'teal'];
  const wallCol = (row, color) => (color + row) % 5;
  const colorAt = (row, col) => (col - row + 5) % 5;
  let pick = null; // { from, color }

  const chip = (c, o = {}) => (c === 'first' ? '<span class="mo-t mo-first" title="First player">1</span>'
    : o.btn ? `<button class="mo-t ${o.on ? 'on' : ''}" style="--c:${COLORS[c]}" data-from="${o.from}" data-color="${c}" aria-label="${NAMES[c]}"></button>`
      : `<span class="mo-t ${o.ghost ? 'ghost' : ''} ${o.cls || ''}" style="--c:${COLORS[c]}"></span>`);

  function boardHtml(v, p, me, o = {}) {
    const b = v.boards[p];
    const canRow = (r) => o.mine && pick && (() => {
      const line = b.lines[r];
      return !b.wall[r][wallCol(r, pick.color)] && (!line.n || line.color === pick.color) && line.n < r + 1;
    })();
    const lines = b.lines.map((line, r) => {
      const slots = Array.from({ length: r + 1 }, (_, k) => (k < line.n ? chip(line.color) : '<span class="mo-t empty"></span>')).reverse().join('');
      const wall = Array.from({ length: 5 }, (_, c) => (b.wall[r][c] ? chip(colorAt(r, c), { cls: 'set' }) : chip(colorAt(r, c), { ghost: true }))).join('');
      const tag = canRow(r) ? 'button' : 'div';
      return `<${tag} class="mo-row ${canRow(r) ? 'can' : ''}" ${canRow(r) ? `data-row="${r}" aria-label="Row ${r + 1}"` : ''}><span class="mo-line">${slots}</span><span class="mo-arrow">›</span><span class="mo-wall">${wall}</span></${tag}>`;
    }).join('');
    const floor = Array.from({ length: 7 }, (_, k) => `<span class="mo-fl"><small>-${v.floorCosts[k]}</small>${b.floor[k] !== undefined ? chip(b.floor[k]) : '<span class="mo-t empty"></span>'}</span>`).join('');
    return `<div class="mo-board ${o.mine ? 'mine' : 'small'} ${v.turn === p ? 'up' : ''}">
      ${o.mine ? '' : `<h3>${p === me ? 'You' : o.esc(p)} <b>${v.scores[p]}</b></h3>`}
      ${lines}
      ${o.mine && pick ? '<button class="mo-floor can" data-row="-1" aria-label="Floor">' : '<div class="mo-floor">'}${floor}${o.mine && pick ? '</button>' : '</div>'}
    </div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    if (!myTurn) pick = null;
    if (pick) {
      const src = pick.from === 'middle' ? v.middle : v.displays[pick.from];
      if (!src || !src.includes(pick.color)) pick = null;
    }
    const src = (from) => (from === 'middle' ? v.middle : v.displays[from]);
    const count = pick ? src(pick.from).filter((t) => t === pick.color).length : 0;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (!pick) status = 'Your turn. Tap a tile in a display or the middle to take every tile of that color.';
    else status = `${count} ${NAMES[pick.color]}${pick.from === 'middle' && v.markerIn ? ' (plus the first-player marker)' : ''}. Tap a row on your board, or the floor.`;

    const disp = v.displays.map((d, i) => `<div class="mo-disp ${d.length ? '' : 'gone'}">${d.map((c) => chip(c, { btn: myTurn, from: i, on: pick && pick.from === i && pick.color === c })).join('')}</div>`).join('');
    const mid = `<div class="mo-mid">${v.markerIn ? chip('first') : ''}${[...v.middle].sort().map((c) => chip(c, { btn: myTurn, from: 'middle', on: pick && pick.from === 'middle' && pick.color === c })).join('') || (v.markerIn ? '' : '<small>empty</small>')}</div>`;

    const sheet = K.roundSheet(ctx, g, 'mo', (h) => (h.final ? `Final round (${h.round + 1})` : `Round ${h.round + 1} scoring`), (h) => v.players.map((p) => {
      const r = h.results[p];
      return `<div class="sum-player"><h3>${esc(p)}<span>${r.points >= 0 ? '+' : ''}${r.points}</span></h3><p class="sub">Wall: +${r.gained}${r.lost ? ` · floor: -${r.lost}` : ''}${r.bonus ? ` · bonuses: +${r.bonus}` : ''} · total ${r.total}</p></div>`;
    }).join(''));

    root.innerHTML = `<section class="fc std mo">
      <header class="fc-top"><span class="fc-round">Azul · round ${v.roundNo + 1}</span><span>${v.bagCount} in the bag</span></header>
      ${K.scores(ctx, v, (p) => v.scores[p])}
      <div class="mo-factory">${disp}${mid}</div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${boardHtml(v, me, me, { mine: true, esc })}
      ${myTurn && pick ? '<div class="fc-actions"><div class="group"><button class="btn sm" data-act="cancel">Put them back</button></div></div>' : ''}
      ${active ? '' : K.backToGames}
      <div class="mo-others">${ctx.othersAt(v.players).map((p) => boardHtml(v, p, me, { esc })).join('')}</div>
      ${K.drawer(ctx, v, [
        'Take every tile of one color from one display (the rest slide to the middle), or every tile of one color from the middle. The first to take from the middle also takes the first-player marker onto their floor.',
        'Put them all in one row on the left: row 1 holds one tile, row 5 holds five, one color per row, and not a color that row of your wall already has. Extras fall to the floor (-1, -1, -2, -2, -2, -3, -3).',
        'When every display and the middle are empty, each full row moves one tile across to the wall. A tile scores 1, or the run it joins across plus the run it joins down.',
        'The game ends after a round where someone finishes a row across. Bonuses: 2 per full row, 7 per full column, 10 per color placed five times.',
      ])}
      ${sheet.html}
    </section>`;
    K.wire(root, g, ctx, 'mo');
    K.wireSheet(root, ctx, sheet);

    root.querySelector('.mo').addEventListener('click', (e) => {
      const t = e.target.closest('[data-color]');
      if (t && myTurn) {
        const from = t.dataset.from === 'middle' ? 'middle' : Number(t.dataset.from);
        const color = Number(t.dataset.color);
        pick = pick && pick.from === from && pick.color === color ? null : { from, color };
        return ctx.redraw();
      }
      const row = e.target.closest('[data-row]');
      if (row && pick) { const p = pick; pick = null; return ctx.move({ type: 'take', from: p.from, color: p.color, row: Number(row.dataset.row) }); }
      if (e.target.closest('[data-act="cancel"]')) { pick = null; ctx.redraw(); }
    });
  }
  GameUI.mosaic = { render };
})();

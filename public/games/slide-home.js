'use strict';
// Sorry! board: a 16 x 16 grid whose edge is the 60-square track. Tap a move to preview it,
// tap again to make it.
(() => {
  const K = Kit;
  const HEX = { red: '#d9332b', blue: '#1f6fd1', yellow: '#e8b100', green: '#2e9b47' };
  const SEAT_COLOR = ['red', 'blue', 'yellow', 'green'];
  let pick = null;
  let pickFor = null;

  // Track square n -> [x, y].
  const trackXY = (n) => (n < 15 ? [n, 0] : n < 30 ? [15, n - 15] : n < 45 ? [15 - (n - 30), 15] : [0, 15 - (n - 45)]);
  // Safety square i (1-5) and home for seat j.
  const safeXY = (j, i) => [[2, i], [15 - i, 2], [13, 15 - i], [i, 13]][j];
  const homeXY = (j) => safeXY(j, 6);
  const startXY = (j) => [[4, 2], [13, 4], [11, 13], [2, 11]][j];

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const key = `${g.id}:${v.moveNo}`;
    if (pickFor !== key) { pick = null; pickFor = key; }
    const pawns = pick !== null && v.options[pick] ? v.options[pick].pawns : v.pawns;

    const cells = new Map(); // "x,y" -> { cls, html }
    const put = (x, y, cls, html = '') => { const k = `${x},${y}`; const c = cells.get(k) || { cls: '', html: '' }; c.cls += ` ${cls}`; c.html += html; cells.set(k, c); };
    for (let n = 0; n < 60; n++) put(...trackXY(n), 'track');
    for (const [s, e, owner] of v.slides) {
      for (let n = s; n <= e; n++) put(...trackXY(n % 60), `slide sl-${SEAT_COLOR[owner]}${n === s ? ' sl-start' : ''}${n === e ? ' sl-end' : ''}`);
    }
    for (let j = 0; j < 4; j++) {
      for (let i = 1; i <= 5; i++) put(...safeXY(j, i), `safe sf-${SEAT_COLOR[j]}`);
      put(...homeXY(j), `home sf-${SEAT_COLOR[j]}`, '<small>Home</small>');
      put(...startXY(j), `start sf-${SEAT_COLOR[j]}`);
    }
    const pawnHtml = (p, k, moved) => `<i class="sh-pawn ${moved ? 'moved' : ''}" style="--pc:${HEX[v.colors[p]]}">${k + 1}</i>`;
    for (const p of v.players) {
      const j = v.seats[p];
      const enter = 15 * j + 4;
      const inStart = [];
      const atHome = [];
      pawns[p].forEach((prog, k) => {
        const moved = pick !== null && v.pawns[p][k] !== prog;
        if (prog === -1) inStart.push(pawnHtml(p, k, moved));
        else if (prog === 106) atHome.push(pawnHtml(p, k, moved));
        else if (prog > 100) put(...safeXY(j, prog - 100), '', pawnHtml(p, k, moved));
        else put(...trackXY((enter + prog) % 60), '', pawnHtml(p, k, moved));
      });
      put(...startXY(j), '', `<span class="sh-stack">${inStart.join('')}</span>`);
      put(...homeXY(j), '', `<span class="sh-stack">${atHome.join('')}</span>`);
    }
    let grid = '';
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = cells.get(`${x},${y}`); grid += `<div class="sh-c ${c ? c.cls : ''}">${c ? c.html : ''}</div>`; }

    const cardTxt = v.card === 'sorry' ? 'Sorry!' : v.card;
    const CARD_HELP = { 1: 'Leave Start, or move 1.', 2: 'Leave Start, or move 2. Then draw again.', 3: 'Move 3.', 4: 'Move back 4.', 5: 'Move 5.', 7: 'Move 7, or split it between two pawns.', 8: 'Move 8.', 10: 'Move 10, or back 1.', 11: 'Move 11, or swap with someone else\'s pawn.', 12: 'Move 12.', sorry: 'Take a pawn from Start and bump anyone\'s pawn on the track back to their Start.' };
    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.home[p]);
    else if (!myTurn) status = `${esc(them)} drew ${cardTxt}. Waiting on ${esc(them)}.`;
    else if (!v.options.length) status = `You drew ${cardTxt}, and it doesn't move anything. Pass.`;
    else status = pick === null ? `You drew ${cardTxt}. Pick a move to preview it.` : 'Tap it again to make the move, or pick another.';

    root.innerHTML = `<section class="fc std sh">
      <header class="fc-top"><span class="fc-round">Sorry!</span></header>
      <div class="fc-scores">${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span><i class="sh-dot" style="--pc:${HEX[v.colors[p]]}"></i> ${esc(p === me ? 'You' : ctx.label(p))}</span><b>${v.home[p]}/4</b></div>`).join('')}</div>
      ${v.last && v.last.player !== me ? `<p class="rk-hint">${esc(v.last.player)} drew ${v.last.card === 'sorry' ? 'Sorry!' : v.last.card}: ${esc(v.last.desc)}${v.last.bumped && v.last.bumped.includes(me) ? ' — and bumped you!' : ''}.</p>` : ''}
      <div class="sh-wrap"><div class="sh-board">${grid}</div>
        <div class="sh-card ${v.card === 'sorry' ? 'sorry' : ''}"><b>${cardTxt}</b><small>${CARD_HELP[v.card]}</small></div></div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${myTurn ? `<div class="sh-opts">${v.options.length ? v.options.map((o, i) => `<button class="btn ${pick === i ? 'primary' : ''}" data-opt="${i}">${esc(o.desc)}</button>`).join('') : '<button class="btn primary" data-act="pass">Pass</button>'}</div>` : ''}
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, [
        'Get all four pawns from Start, once round the board, up your colored safety zone and Home (exact count).',
        '1 or 2 brings a pawn out of Start. A 2 also gives you another card. 4 goes back. 7 can be split between two pawns. 10 can be back 1. 11 can swap with someone. Sorry! sends someone home to Start.',
        'Landing on someone sends them back to Start. You can\'t land on your own pawn.',
        'Land on the first square of a slide in someone else\'s color and you zoom to its end, bumping everyone on it.',
        'You have to use the card if any move works.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'sh');
    root.querySelector('.sh').addEventListener('click', (e) => {
      const o = e.target.closest('[data-opt]');
      if (o) { const i = Number(o.dataset.opt); if (pick === i) { pick = null; return ctx.move({ type: 'option', i }); } pick = i; return ctx.redraw(); }
      if (e.target.closest('[data-act="pass"]')) ctx.move({ type: 'pass' });
    });
  }
  GameUI['slide-home'] = { render };
})();

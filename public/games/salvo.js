'use strict';
// Battleship: place your fleet, then fire at the other grid.
(() => {
  const K = Kit;
  const N = 10;
  const LETTERS = 'ABCDEFGHIJ';
  let draft = null; // ships being placed: [{ x, y, len, dir }]
  let draftFor = null;
  let pickShip = 0;

  const cellsOf = (s) => Array.from({ length: s.len }, (_, i) => [s.x + (s.dir === 'h' ? i : 0), s.y + (s.dir === 'v' ? i : 0)]);
  function randomFleet(fleet) {
    for (;;) {
      const taken = new Set();
      const ships = [];
      let ok = true;
      for (const [, len] of fleet) {
        let done = false;
        for (let t = 0; t < 200 && !done; t++) {
          const dir = Math.random() < 0.5 ? 'h' : 'v';
          const s = { len, dir, x: Math.floor(Math.random() * (N - (dir === 'h' ? len - 1 : 0))), y: Math.floor(Math.random() * (N - (dir === 'v' ? len - 1 : 0))) };
          if (cellsOf(s).every(([x, y]) => !taken.has(`${x},${y}`))) { cellsOf(s).forEach(([x, y]) => taken.add(`${x},${y}`)); ships.push(s); done = true; }
        }
        if (!done) { ok = false; break; }
      }
      if (ok) return ships;
    }
  }
  function fits(ships, i, s) {
    const others = new Set(ships.filter((_, j) => j !== i).flatMap((o) => cellsOf(o).map(([x, y]) => `${x},${y}`)));
    return cellsOf(s).every(([x, y]) => x >= 0 && y >= 0 && x < N && y < N && !others.has(`${x},${y}`));
  }

  function grid(cells, label, o = {}) {
    let h = `<div class="sv-grid ${o.cls || ''}" role="grid" aria-label="${label}"><span></span>${[...LETTERS].map((l) => `<b>${l}</b>`).join('')}`;
    for (let y = 0; y < N; y++) {
      h += `<b>${y + 1}</b>`;
      for (let x = 0; x < N; x++) {
        const c = cells(x, y);
        h += o.click ? `<button class="sv-c ${c}" data-x="${x}" data-y="${y}" aria-label="${LETTERS[x]}${y + 1} ${c}"></button>` : `<span class="sv-c ${c}"></span>`;
      }
    }
    return `${h}</div>`;
  }

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const foe = v.players.find((p) => p !== me);
    const active = v.status === 'active';
    const myTurn = active && v.waitingOn.includes(me);
    const fleetNames = v.fleetNames;

    if (v.phase === 'setup' && !v.fleet) {
      if (draftFor !== g.id || !draft) { draft = randomFleet(fleetNames); draftFor = g.id; pickShip = 0; }
      const owner = new Map();
      draft.forEach((s, i) => cellsOf(s).forEach(([x, y]) => owner.set(`${x},${y}`, i)));
      root.innerHTML = `<section class="fc std sv">
        <header class="fc-top"><span class="fc-round">Battleship · place your fleet</span></header>
        <p class="fc-status go">Tap a ship below, then tap a square to move it there. Rotate turns it. Ready when you are.</p>
        <div class="sv-ships">${fleetNames.map(([name, len], i) => `<button class="chip ${pickShip === i ? '' : ''}" data-ship="${i}" aria-pressed="${pickShip === i}">${name} (${len})</button>`).join('')}</div>
        ${grid((x, y) => (owner.has(`${x},${y}`) ? `ship ${owner.get(`${x},${y}`) === pickShip ? 'picked' : ''}` : ''), 'Your waters', { click: true, cls: 'big' })}
        <div class="fc-actions"><div class="group"><button class="btn" data-act="rotate">Rotate ${esc(fleetNames[pickShip][0])}</button><button class="btn" data-act="shuffle">Shuffle all</button></div>
          <div class="group"><button class="btn primary" data-act="ready">Ready</button></div></div>
        ${K.drawer(ctx, v, ['Five ships: 5, 4, 3, 3 and 2 long. They can touch but not overlap.', 'Then take turns firing one shot at the other grid. Sink the whole fleet to win.'])}
      </section>`;
      K.wire(root, g, ctx, 'sv');
      root.querySelector('.sv').addEventListener('click', (e) => {
        const ship = e.target.closest('[data-ship]');
        if (ship) { pickShip = Number(ship.dataset.ship); return ctx.redraw(); }
        const c = e.target.closest('[data-x]');
        if (c) {
          const x = Number(c.dataset.x);
          const y = Number(c.dataset.y);
          if (owner.has(`${x},${y}`) && owner.get(`${x},${y}`) !== pickShip) { pickShip = owner.get(`${x},${y}`); return ctx.redraw(); }
          const s = { ...draft[pickShip], x, y };
          if (fits(draft, pickShip, s)) { draft[pickShip] = s; return ctx.redraw(); }
          return ctx.toast("It won't fit there.");
        }
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'rotate') {
          const s = { ...draft[pickShip], dir: draft[pickShip].dir === 'h' ? 'v' : 'h' };
          if (fits(draft, pickShip, s)) { draft[pickShip] = s; ctx.redraw(); } else ctx.toast('No room to turn it. Move it first.');
        } else if (act === 'shuffle') { draft = randomFleet(fleetNames); ctx.redraw(); }
        else if (act === 'ready') ctx.move({ type: 'place', ships: draft });
      });
      return;
    }

    const myShots = v.shots[me];
    const theirShots = v.shots[foe];
    const shipAt = new Set((v.fleet || []).flatMap((s) => cellsOf(s).map(([x, y]) => `${x},${y}`)));
    const foeShips = new Set((v.foeFleet || []).flatMap((s) => cellsOf(s).map(([x, y]) => `${x},${y}`)));
    const last = v.last;
    const isLast = (p, x, y) => last && last.player === p && last.x === x && last.y === y;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.afloat[p].length);
    else if (v.phase === 'setup') status = `Your fleet is ready. Waiting on ${esc(foe)} to place theirs.`;
    else if (myTurn) status = `${last && last.player === foe ? `${esc(foe)} fired at ${LETTERS[last.x]}${last.y + 1}: ${last.sank ? `sank your ${last.sank}!` : last.hit ? 'hit.' : 'miss.'} ` : last && last.player === me && last.hit ? `${last.sank ? `You sank the ${last.sank}!` : 'Hit!'} Go again. ` : ''}Your shot: tap a square on their grid.`;
    else status = `${last && last.player === me ? `${last.sank ? `You sank the ${last.sank}!` : last.hit ? 'Hit!' : 'Miss.'} ` : ''}Waiting on ${esc(foe)}.`;

    root.innerHTML = `<section class="fc std sv">
      <header class="fc-top"><span class="fc-round">Battleship</span><span>Afloat: you ${v.afloat[me].length}, ${esc(foe)} ${v.afloat[foe].length}</span></header>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      <div class="sv-boards">
        <div><h3>${esc(foe)}'s waters</h3>${grid((x, y) => `${myShots[`${x},${y}`] || (foeShips.has(`${x},${y}`) ? 'ship' : '')} ${isLast(me, x, y) ? 'last' : ''}`, `${foe}'s waters`, { click: myTurn && v.phase === 'battle', cls: 'big' })}
          <p class="rk-hint">Still afloat: ${v.afloat[foe].join(', ')}</p></div>
        <div><h3>Your fleet</h3>${grid((x, y) => `${shipAt.has(`${x},${y}`) ? 'ship' : ''} ${theirShots[`${x},${y}`] || ''} ${isLast(foe, x, y) ? 'last' : ''}`, 'Your fleet')}</div>
      </div>
      ${active ? '' : K.backToGames}
      ${K.drawer(ctx, v, ['Take turns firing one shot at the other grid. The last hit on a ship tells you which ship sank.', v.rules.again ? 'House rule this game: a hit earns another shot.' : 'One shot per turn, hit or miss.', 'Sink the whole fleet to win.'])}
    </section>`;
    K.wire(root, g, ctx, 'sv');
    root.querySelector('.sv').addEventListener('click', (e) => {
      const c = e.target.closest('[data-x]');
      if (!c || !myTurn) return;
      const x = Number(c.dataset.x);
      const y = Number(c.dataset.y);
      if (myShots[`${x},${y}`]) return ctx.toast("You've already fired there.");
      ctx.move({ type: 'fire', x, y });
    });
  }
  GameUI.salvo = { render };
})();

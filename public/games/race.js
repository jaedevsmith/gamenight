'use strict';
// Screens: Ludo, Trouble, Snakes and Ladders, Candy Land.
(() => {
  const { frame } = ClassicCards;
  const K = Kit;
  const SEAT_COL = ['#e2443a', '#3fae5a', '#f2c230', '#3a7bd5'];
  const FACE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const who = (ctx, q) => ctx.esc(q === ctx.me ? 'You' : q);

  function trackGame(name, rules) {
    return (root, g, ctx) => {
      const v = g.view; const C = v.cfg; const active = v.status === 'active'; const my = active && v.turn === ctx.me;
      const i = v.players.indexOf(ctx.me);
      const startOf = (j) => (v.seats[j] * C.T) / 4;
      const pos = (k, rad) => { const a = (k / C.T) * Math.PI * 2 - Math.PI / 2; return [50 + rad * Math.cos(a), 50 + rad * Math.sin(a)]; };
      const movable = new Set(v.legal.map((m) => m.token));
      const tok = (j, t, x, y) => `<button class="lu-tok ${j === i && movable.has(t) ? 'can' : ''}" style="left:${x}%;top:${y}%;--c:${SEAT_COL[v.seats[j]]}" data-tok="${j === i ? t : ''}"></button>`;
      let html = '';
      for (let k = 0; k < C.T; k++) { const [x, y] = pos(k, 42); const seatStart = [0, 1, 2, 3].find((s) => (s * C.T) / 4 === k); html += `<i class="lu-sq ${C.safe.includes(k) ? 'safe' : ''}" style="left:${x}%;top:${y}%;${seatStart !== undefined ? `background:${SEAT_COL[seatStart]}55` : ''}"></i>`; }
      // Home columns point inward from just before each start.
      v.seats.forEach((seat, j) => { const k = (startOf(j) - 1 + C.T) % C.T; for (let h = 0; h < C.home; h++) { const [x, y] = pos(k, 36 - h * (C.finishSlots ? 5 : 4.5)); html += `<i class="lu-sq lhome" style="left:${x}%;top:${y}%;background:${SEAT_COL[seat]}88"></i>`; } });
      v.players.forEach((p, j) => {
        const seat = v.seats[j];
        v.tokens[j].forEach((r, t) => {
          let x; let y;
          if (r === -1) { const [bx, by] = pos(startOf(j) + C.T / 8, 50); const off = [[-3, -3], [3, -3], [-3, 3], [3, 3]][t]; x = Math.min(96, Math.max(4, bx + off[0])); y = Math.min(96, Math.max(4, by + off[1])); }
          else if (r < C.main) { [x, y] = pos((startOf(j) + r) % C.T, 42); x += (t % 2) * 1.2; y += t > 1 ? 1.2 : 0; }
          else { const k = (startOf(j) - 1 + C.T) % C.T; [x, y] = pos(k, 36 - (r - C.main) * (C.finishSlots ? 5 : 4.5)); }
          html += tok(j, t, x, y); void seat;
        });
      });
      const L = v.last;
      const status = !active ? `${v.winners.includes(ctx.me) ? 'You win!' : `${ctx.esc(v.winners[0])} wins.`}` : !my ? `Waiting on ${ctx.esc(v.turn)}.` : v.phase === 'roll' ? 'Roll the die.' : `You rolled ${v.roll}. Tap a glowing token.`;
      frame(root, g, ctx, {
        key: name, title: name, go: my, status,
        scores: K.scores(ctx, v, (p) => `${v.tokens[v.players.indexOf(p)].filter((r) => r >= C.main).length}/4`, { note: (p) => `<i class="du-dot" style="--c:${SEAT_COL[v.seats[v.players.indexOf(p)]]}"></i> home` }),
        top: `<div class="lu-board">${html}<div class="lu-die">${v.roll ? FACE[v.roll] : '🎲'}</div></div>${L && L.player !== ctx.me ? `<p class="rk-hint">${who(ctx, L.player)} rolled ${L.roll}${L.hit ? ` and sent ${who(ctx, L.hit)} home` : ''}.</p>` : ''}`,
        actions: my && v.phase === 'roll' ? '<div class="group"><button class="btn primary" data-a="roll">Roll</button></div>' : '',
        rules,
        click(e) { if (!my) return; if (e.target.closest('[data-a="roll"]')) return ctx.move({ type: 'roll' }); const t = e.target.closest('[data-tok]'); if (t && t.dataset.tok !== '' && movable.has(Number(t.dataset.tok))) ctx.move({ type: 'move', token: Number(t.dataset.tok) }); },
      });
    };
  }
  GameUI.ludo = { render: trackGame('Ludo', ['Four tokens each. Roll a 6 to bring a token onto your start square; a 6 also rolls again.', 'Move one token by the roll. Land on a lone opposing token to send it back home, except on a safe square (★).', 'After going around, turn up your home column; you need the exact roll to reach home. First to bring all four home wins.']) };
  GameUI.trouble = { render: trackGame('Trouble', ['Four pegs each. Roll a 6 to move a peg onto your start; a 6 also rolls again.', 'Land on an opponent to send it back. You can\'t land on your own peg.', 'After one lap, move into your four finish holes with an exact roll. First to fill them wins.']) };

  GameUI['snakes-and-ladders'] = { render(root, g, ctx) {
    const v = g.view; const active = v.status === 'active'; const my = active && v.turn === ctx.me;
    const cells = [];
    for (let row = 9; row >= 0; row--) for (let c = 0; c < 10; c++) { const n = row * 10 + (row % 2 ? 9 - c : c) + 1; const j = v.jumps[n]; const here = v.players.filter((p) => v.pos[p] === n); cells.push(`<div class="sl-c ${j ? (j > n ? 'lad' : 'snk') : ''}"><small>${n}</small>${j ? `<b>${j > n ? '🪜' : '🐍'}${j}</b>` : ''}${here.map((p) => `<i class="du-dot" style="--c:${SEAT_COL[v.players.indexOf(p) % 4]}"></i>`).join('')}</div>`); }
    const L = v.last;
    frame(root, g, ctx, {
      key: 'sl', title: 'Snakes and Ladders', go: my,
      status: !active ? `${v.winners.includes(ctx.me) ? 'You win!' : `${ctx.esc(v.winners[0])} wins.`}` : my ? 'Roll the die.' : `Waiting on ${ctx.esc(v.turn)}.`,
      scores: K.scores(ctx, v, (p) => v.pos[p], { note: (p) => `<i class="du-dot" style="--c:${SEAT_COL[v.players.indexOf(p) % 4]}"></i> square` }),
      top: `<div class="sl-board">${cells.join('')}</div>${L ? `<p class="rk-hint">${who(ctx, L.player)} rolled ${FACE[L.roll]}${L.jump ? (L.jump.to > L.jump.from ? ' and climbed a ladder' : ' and slid down a snake') : ''} to ${L.to}.</p>` : ''}`,
      actions: my ? '<div class="group"><button class="btn primary" data-a="roll">Roll</button></div>' : '',
      rules: ['Roll and move. Land at the foot of a ladder to climb it; land on a snake\'s head to slide down.', 'A 6 rolls again. You need the exact roll to land on 100.'],
      click(e) { if (my && e.target.closest('[data-a]')) ctx.move({ type: 'roll' }); },
    });
  } };

  GameUI['candy-land'] = { render(root, g, ctx) {
    const v = g.view; const active = v.status === 'active'; const my = active && v.turn === ctx.me;
    const COL = { red: '#e2443a', purple: '#8a4ab8', yellow: '#f2c230', blue: '#3a7bd5', orange: '#f28a3a', green: '#3fae5a', pic: '#f6d0e8' };
    const picAt = Object.fromEntries(Object.entries(v.pics).map(([k, i]) => [i, k]));
    const PE = { 'Gingerbread Man': '🍪', 'Candy Cane': '🍬', Gumdrop: '🟣', Peanut: '🥜', Lollipop: '🍭', 'Ice Cream': '🍦' };
    const sq = v.board.map((c, i) => { const here = v.players.filter((p) => v.pos[p] === i); return `<div class="cl-sq" style="--c:${COL[c]}">${picAt[i] ? PE[picAt[i]] : v.licorice.includes(i) ? '⚫' : v.shortcuts[i] ? '🌈' : ''}${here.map((p) => `<i class="du-dot" style="--c:${SEAT_COL[v.players.indexOf(p)]}"></i>`).join('')}</div>`; });
    const L = v.last; const card = L ? (L.card.pic ? `${PE[L.card.pic]} ${L.card.pic}` : `<span class="cl-card" style="--c:${COL[L.card.c]}">${L.card.double ? '■ ■' : '■'}</span>`) : '';
    frame(root, g, ctx, {
      key: 'cl', title: 'Candy Land', go: my,
      status: !active ? `${v.winners.includes(ctx.me) ? 'You reached the Candy Castle!' : `${ctx.esc(v.winners[0])} reached the Candy Castle.`}` : my ? 'Draw a card.' : `Waiting on ${ctx.esc(v.turn)}.`,
      scores: K.scores(ctx, v, (p) => v.pos[p] + 1, { note: (p) => `<i class="du-dot" style="--c:${SEAT_COL[v.players.indexOf(p)]}"></i>${v.stuck[p] ? ' stuck!' : ' square'}` }),
      top: `<div class="cl-path">${sq.join('')}<div class="cl-sq castle">🏰</div></div>${L ? `<p class="rk-hint">${who(ctx, L.player)} drew ${card}.</p>` : ''}`,
      actions: my ? '<div class="group"><button class="btn primary" data-a="draw">Draw a card</button></div>' : '',
      rules: ['Draw a card and move to the next square of that color (the second one for a double).', 'Picture cards send you straight to that picture, forward or back.', 'Licorice (⚫) makes you miss a turn. Land exactly on a rainbow (🌈) to take the shortcut. First to the castle wins.'],
      click(e) { if (my && e.target.closest('[data-a]')) ctx.move({ type: 'draw' }); },
    });
  } };
})();

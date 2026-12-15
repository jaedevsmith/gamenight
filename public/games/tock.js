'use strict';
// Screen: Tock.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const COL = ['#e2443a', '#3fae5a', '#f2c230', '#3a7bd5'];
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v); const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const T = v.T; const S = v.SEAT;
    const pos = (k, rad) => { const a = (k / T) * Math.PI * 2 - Math.PI / 2; return [50 + rad * Math.cos(a), 50 + rad * Math.sin(a)]; };
    const selCard = st.sel; const opts = v.legal.filter((m) => m.card === selCard);
    const movable = new Set(opts.map((m) => m.peg)); const swapTargets = st.extra !== null && st.extra !== undefined ? opts.filter((m) => m.peg === st.extra && m.swap) : [];
    let html = '';
    for (let k = 0; k < T; k++) { const [x, y] = pos(k, 43); const seat = [0, 1, 2, 3].find((s) => s * S === k); html += `<i class="lu-sq tk-h" style="left:${x}%;top:${y}%;${seat !== undefined ? `background:${COL[seat]}66` : ''}"></i>`; }
    v.seats.forEach((seat) => { const k = (seat * S - 2 + T) % T; for (let h = 0; h < 4; h++) { const [x, y] = pos(k, 37 - h * 5); html += `<i class="lu-sq lhome" style="left:${x}%;top:${y}%;background:${COL[seat]}55"></i>`; } });
    v.pegs.forEach((ps, j) => {
      const seat = v.seats[j];
      ps.forEach((r, k) => {
        let x; let y;
        if (r === -1) { const [bx, by] = pos(seat * S + S / 2, 50); const off = [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]][k]; x = Math.min(96, Math.max(4, bx + off[0])); y = Math.min(96, Math.max(4, by + off[1])); }
        else if (r < T) [x, y] = pos((seat * S + r) % T, 43);
        else [x, y] = pos((seat * S - 2 + T) % T, 37 - (r - T) * 5);
        const canPick = j === v.actingFor && movable.has(k); const isTarget = swapTargets.some((m) => m.swap.j === j && m.swap.k === k);
        html += `<button class="lu-tok ${canPick ? 'can' : ''} ${isTarget ? 'tgt' : ''} ${st.extra === k && j === v.actingFor ? 'sel' : ''}" style="left:${x}%;top:${y}%;--c:${COL[seat]}" data-j="${j}" data-k="${k}"></button>`;
      });
    });
    const L = v.last;
    const status = !active ? (v.winners.includes(me) ? 'You win!' : `${esc(ctx.listNames(v.winners))} win.`) : !my ? `Waiting on ${esc(v.turn)}.` : !v.legal.length ? 'Nothing can move. Throw a card away.' : !selCard ? `Pick a card${v.actingFor !== v.players.indexOf(me) ? ' (you\'re moving your partner\'s pegs)' : ''}.` : swapTargets.length ? 'Pick the opponent\'s peg to swap with.' : movable.size ? 'Tap a glowing peg.' : "That card can't move anything. Pick another.";
    frame(root, g, ctx, {
      key: 'tock', title: 'Tock', go: my, status,
      scores: K.scores(ctx, v, (p) => `${v.pegs[v.players.indexOf(p)].filter((r) => r >= T).length}/4`, { note: (p) => `<i class="du-dot" style="--c:${COL[v.seats[v.players.indexOf(p)]]}"></i> home · ${v.handCounts[p]} cards` }),
      top: `<div class="lu-board">${html}</div>${L ? `<p class="rk-hint">${esc(L.player === me ? 'You' : L.player)} ${L.discard ? 'threw a card away' : `played ${K.cardName(L.card)}${L.hit ? ` and sent ${esc(L.hit)} home` : ''}`}.</p>` : ''}`,
      hand: v.hand.map((c) => K.card(c, { button: my, selected: selCard === c.id, dim: my && v.legal.length && !v.legal.some((m) => m.card === c.id) })).join(''),
      actions: my && !v.legal.length && selCard !== null ? '<div class="group"><button class="btn primary" data-a="discard">Throw it away</button></div>' : '',
      rules: ['Two players, or four in partnerships. Each has four pegs in start, a lap of the 72-hole track, then four home holes.', 'Cards are dealt five at a time. Play one per turn: A brings a peg out or moves 1; K brings a peg out; Q moves 12; J swaps one of your pegs with an opponent\'s; 4 moves back 4; other cards move their number.', 'Land on any peg and it goes back to its start. A peg on its own starting hole can\'t be passed or landed on. You can\'t land on your own peg, and home needs an exact count.', 'Once your pegs are all home, you play for your partner. First side with every peg home wins. (Here the 7 isn\'t split.)'],
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]'); if (c) { st.sel = Number(c.dataset.card); st.extra = null; return ctx.redraw(); }
        if (e.target.closest('[data-a="discard"]')) { const id = st.sel; st.sel = null; return ctx.move({ type: 'discard', card: id }); }
        const t = e.target.closest('[data-k]'); if (!t || selCard === null) return;
        const j = Number(t.dataset.j); const k = Number(t.dataset.k);
        if (swapTargets.length) { const m = swapTargets.find((x) => x.swap.j === j && x.swap.k === k); if (m) { st.sel = null; st.extra = null; return ctx.move({ type: 'play', card: m.card, peg: m.peg, swap: m.swap }); } }
        if (j === v.actingFor && movable.has(k)) { const ms = opts.filter((m) => m.peg === k); if (ms.length === 1 && !ms[0].swap) { st.sel = null; return ctx.move({ type: 'play', card: ms[0].card, peg: k }); } st.extra = k; ctx.redraw(); }
      },
    });
  }
  GameUI.tock = { render };
})();

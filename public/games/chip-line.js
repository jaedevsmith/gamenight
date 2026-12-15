'use strict';
// Sequence board: tap a card in your hand to light up where it can go, then tap the space.
(() => {
  const K = Kit;
  const N = 10;
  const SIDE_COLORS = ['#2f6fd6', '#2e9b47', '#d9332b'];
  const SIDE_NAMES = ['blue', 'green', 'red'];
  let sel = null;
  const corner = (i) => { const x = i % N; const y = Math.floor(i / N); return (x === 0 || x === N - 1) && (y === 0 || y === N - 1); };
  const isWild = (c) => c.r === 11 && (c.s === 'D' || c.s === 'C');
  const isRemover = (c) => c.r === 11 && (c.s === 'H' || c.s === 'S');

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    if (sel !== null && !v.hand.some((c) => c.id === sel)) sel = null;
    const card = sel !== null ? v.hand.find((c) => c.id === sel) : null;
    const locked = new Set(v.lines.flatMap((l) => l.cells));
    const targets = new Set();
    if (card && myTurn) {
      v.board.forEach((b, i) => {
        if (corner(i)) return;
        if (isRemover(card)) { if (v.chips[i] !== null && v.chips[i] !== v.side && !locked.has(i)) targets.add(i); }
        else if (v.chips[i] === null && (isWild(card) || b === `${card.r}${card.s}`)) targets.add(i);
      });
    }
    const dead = (c) => c.r !== 11 && v.board.every((b, i) => b !== `${c.r}${c.s}` || v.chips[i] !== null);
    const lastCell = v.last ? v.last.cell : -1;

    const cells = v.board.map((b, i) => {
      if (corner(i)) return '<div class="cl-c corner">★</div>';
      const r = Number(b.slice(0, -1));
      const s = b.slice(-1);
      const chip = v.chips[i] !== null ? `<i class="cl-chip ${locked.has(i) ? 'locked' : ''}" style="--chip:${SIDE_COLORS[v.chips[i]]}"></i>` : '';
      const t = targets.has(i);
      return `<${t ? 'button' : 'div'} class="cl-c s-${s} ${t ? 'can' : ''} ${i === lastCell ? 'last' : ''}" ${t ? `data-cell="${i}"` : ''}><span>${K.rank(r)}<b>${K.SUIT[s]}</b></span>${chip}</${t ? 'button' : 'div'}>`;
    }).join('');

    let status;
    if (!active) status = v.winners.length === v.players.length ? 'A draw: nobody finished.' : ctx.resultLine(v, (p) => v.lineCounts[v.sides.findIndex((t) => t.includes(p))]);
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (!card) status = `Your turn (you're ${SIDE_NAMES[v.side]}). Tap a card in your hand.`;
    else if (isRemover(card)) status = targets.size ? "One-eyed jack: tap someone else's chip to take it off." : 'No chips to take off right now.';
    else if (isWild(card)) status = 'Two-eyed jack: tap any open space.';
    else status = targets.size ? 'Tap a glowing space.' : 'Both spaces for that card are taken. Trade it in.';

    root.innerHTML = `<section class="fc std cl">
      <header class="fc-top"><span class="fc-round">Sequence · ${v.need} line${v.need > 1 ? 's' : ''} to win</span><span>${v.pileCount} in the deck</span></header>
      <div class="fc-scores">${v.sides.map((t, s) => `<div class="score ${t.includes(v.turn) ? 'active' : ''}"><span><i class="cl-dot" style="--chip:${SIDE_COLORS[s]}"></i> ${esc(t.map((p) => (p === me ? 'You' : ctx.label(p))).join(' & '))}</span><b>${v.lineCounts[s]}</b></div>`).join('')}</div>
      ${v.last && v.last.player !== me ? `<p class="rk-hint">${esc(v.last.player)} ${v.last.removed ? 'took a chip off with a one-eyed jack' : `played ${K.cardName(v.last.card)}`}${v.last.lines ? ' and made a line!' : ''} (outlined).</p>` : ''}
      <div class="cl-board">${cells}</div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      <div class="fc-hand">${v.hand.map((c) => K.card(c, { button: true, selected: sel === c.id, glow: isWild(c) || isRemover(c), dim: dead(c) })).join('')}</div>
      ${active ? `<div class="fc-actions"><div class="group">${card && dead(card) && myTurn ? `<button class="btn primary" data-act="trade" ${v.traded ? 'disabled' : ''}>Trade in this dead card</button>` : ''}</div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [
        'Play a card, put a chip on one of its two spaces on the board, then draw. The four ★ corners count for everyone.',
        'Two-eyed jacks (♦ ♣) are wild: put a chip anywhere open. One-eyed jacks (♥ ♠) take one of someone else\'s chips off, unless it\'s in a finished line.',
        'Five in a row (across, down or diagonal) makes a line. Two lines can share one chip. With two sides you need two lines; with three sides, one.',
        'If both spaces for a card are taken, it\'s dead: trade it in (once a turn) and draw another.',
        'The board layout is the same every game.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'cl');
    root.querySelector('.cl').addEventListener('click', (e) => {
      const c = e.target.closest('.fc-hand [data-card]');
      if (c) { const id = Number(c.dataset.card); sel = sel === id ? null : id; return ctx.redraw(); }
      const cell = e.target.closest('[data-cell]');
      if (cell && card) { const id = sel; sel = null; return ctx.move({ type: 'play', cardId: id, cell: Number(cell.dataset.cell) }); }
      if (e.target.closest('[data-act="trade"]') && card) { const id = sel; sel = null; ctx.move({ type: 'trade', cardId: id }); }
    });
  }
  GameUI['chip-line'] = { render };
})();

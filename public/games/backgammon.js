'use strict';
// Backgammon board, drawn from your side: your home board bottom right, you move counterclockwise.
(() => {
  const K = Kit;
  const BG = BackgammonRules;
  let from = null;
  let fromFor = null;

  const W = 380;
  const H = 300;
  const PW = 26; // point width
  const LEFT = 8;
  const BAR = 22;
  const colX = (col) => LEFT + col * PW + (col >= 6 ? BAR : 0); // col 0-11 across the board
  // Where my point i sits: top row 13-24 left to right, bottom row 12-1 left to right.
  const spot = (i) => (i >= 13 ? { col: i - 13, top: true } : { col: 12 - i, top: false });

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const foe = v.players.find((p) => p !== me);
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const mine = v.pos[me];
    const theirs = v.pos[foe];
    const steps = v.steps || [];
    const key = `${g.id}:${v.turnNo}:${v.moved.length}:${v.left.join('')}`;
    if (fromFor !== key) { from = null; fromFor = key; }
    const froms = new Set(steps.map((s) => s.from));
    if (from !== null && !froms.has(from)) from = null;
    if (myTurn && from === null && froms.size === 1) from = [...froms][0];
    const targets = from !== null ? steps.filter((s) => s.from === from) : [];
    const targetTo = new Map(targets.map((s) => [s.to, s]));

    let svg = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#6b4226"/><rect x="${LEFT - 2}" y="8" width="${12 * PW + BAR + 4}" height="${H - 16}" rx="6" fill="#d9c49a"/>`;
    svg += `<rect x="${LEFT + 6 * PW}" y="8" width="${BAR}" height="${H - 16}" fill="#6b4226"/>`;
    const offX = LEFT + 12 * PW + BAR + 10;
    svg += `<rect x="${offX}" y="8" width="${W - offX - 6}" height="${H - 16}" rx="5" fill="#4a2d19"/>`;
    for (let i = 1; i <= 24; i++) {
      const { col, top } = spot(i);
      const x = colX(col);
      const tip = top ? 8 + 118 : H - 8 - 118;
      const base = top ? 8 : H - 8;
      const fill = (col % 2) ^ (top ? 1 : 0) ? '#a23b2c' : '#f3ead6';
      const hot = targetTo.has(i);
      svg += `<path d="M${x + 1} ${base} L${x + PW - 1} ${base} L${x + PW / 2} ${tip} Z" fill="${fill}" ${hot ? 'stroke="#f2b33d" stroke-width="3"' : ''}/>`;
      if (i <= 12 && i >= 1) svg += `<text x="${x + PW / 2}" y="${H - 1}" font-size="7" text-anchor="middle" fill="#e9dcc0">${i}</text>`;
      else svg += `<text x="${x + PW / 2}" y="7" font-size="7" text-anchor="middle" fill="#e9dcc0">${i}</text>`;
      // Checkers: mine on my point i, theirs on their point 25 - i.
      const n = mine[i] || theirs[25 - i];
      const color = mine[i] ? 'mine' : 'theirs';
      for (let k = 0; k < Math.min(n, 5); k++) {
        const cy = top ? 8 + 12 + k * 22 : H - 8 - 12 - k * 22;
        const sel = color === 'mine' && from === i && k === Math.min(n, 5) - 1;
        svg += `<circle cx="${x + PW / 2}" cy="${cy}" r="11" class="bg-ck ${color} ${sel ? 'sel' : ''}"/>`;
      }
      if (n > 5) svg += `<text x="${x + PW / 2}" y="${top ? 8 + 12 + 4 * 22 + 4 : H - 8 - 12 - 4 * 22 + 4}" font-size="11" font-weight="700" text-anchor="middle" fill="${color === 'mine' ? '#17302f' : '#fff'}">${n}</text>`;
      svg += `<rect x="${x}" y="${top ? 8 : H / 2}" width="${PW}" height="${H / 2 - 8}" fill="transparent" data-pt="${i}" class="bg-hit"/>`;
    }
    // Bars: mine at the bottom half, theirs at the top.
    const barX = LEFT + 6 * PW + BAR / 2;
    for (let k = 0; k < mine[25]; k++) svg += `<circle cx="${barX}" cy="${H / 2 + 22 + k * 16}" r="10" class="bg-ck mine ${from === 25 ? 'sel' : ''}"/>`;
    for (let k = 0; k < theirs[25]; k++) svg += `<circle cx="${barX}" cy="${H / 2 - 22 - k * 16}" r="10" class="bg-ck theirs"/>`;
    if (mine[25]) svg += `<rect x="${barX - 11}" y="${H / 2}" width="22" height="${H / 2 - 8}" fill="transparent" data-pt="25" class="bg-hit"/>`;
    // Borne off: stacks of thin bars.
    const offW = W - offX - 10;
    for (let k = 0; k < mine[0]; k++) svg += `<rect x="${offX + 2}" y="${H - 14 - k * 7}" width="${offW}" height="6" rx="2" class="bg-off mine"/>`;
    for (let k = 0; k < theirs[0]; k++) svg += `<rect x="${offX + 2}" y="${10 + k * 7}" width="${offW}" height="6" rx="2" class="bg-off theirs"/>`;
    if (targetTo.has(0)) svg += `<rect x="${offX - 2}" y="${H / 2}" width="${offW + 8}" height="${H / 2 - 10}" rx="5" fill="rgba(242,179,61,.35)" stroke="#f2b33d" stroke-width="3" data-pt="0" class="bg-hit"/>`;

    const diceHtml = v.dice.map((d, i) => `<span class="bg-die ${v.left.includes(d) || (v.dice[0] === v.dice[1] && v.left.length > i) ? '' : 'used'}">${d}</span>`).join('') + (v.dice[0] === v.dice[1] ? `<small>doubles: ${v.left.length} move${v.left.length === 1 ? '' : 's'} left</small>` : '');
    const lt = v.lastTurn;
    const lastLine = lt && lt.player !== me ? `${esc(lt.player)} rolled ${lt.dice.join('-')}: ${lt.moved.length ? lt.moved.map((m) => `${m.from === 25 ? 'bar' : 25 - m.from}→${m.to ? 25 - m.to : 'off'}${m.hit ? ' (hit!)' : ''}`).join(', ') : 'no move'}.` : '';

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p]);
    else if (!myTurn) status = `Waiting on ${esc(foe)}.`;
    else if (mine[25]) status = `You rolled ${v.dice.join('-')}. You're on the bar: ${targets.length ? 'tap a gold point to come in.' : 'tap the bar.'}`;
    else if (from === null) status = `You rolled ${v.dice.join('-')}. Tap one of your checkers.`;
    else status = targets.some((t) => t.to === 0) ? 'Tap a gold point, or the gold tray to bear off.' : 'Tap a gold point to move there, or another checker.';

    const sheet = K.roundSheet(ctx, g, 'bg', (h) => `Game ${h.game + 1}`, (h) => `<p class="sub">${esc(h.winner)} won ${h.kind === 'win' ? 'the game' : `a ${h.kind}`}.</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">Match: ${h.results[p].total} of ${v.target}</p></div>`).join('')}`);

    root.innerHTML = `<section class="fc std bgm">
      <header class="fc-top"><span class="fc-round">Backgammon${v.target > 1 ? ` · match to ${v.target}` : ''}</span><span>Pips: you ${v.pips[me]}, ${esc(foe)} ${v.pips[foe]}</span></header>
      ${v.target > 1 ? K.scores(ctx, v, (p) => v.scores[p]) : ''}
      ${lastLine ? `<p class="rk-hint">${lastLine}</p>` : ''}
      <div class="bg-wrap"><svg viewBox="0 0 ${W} ${H}" class="bg-board" role="img" aria-label="Backgammon board">${svg}</svg></div>
      <div class="bg-dice">${active ? diceHtml : ''}</div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn" data-act="undo" ${myTurn && v.moved.length ? '' : 'disabled'}>Undo this turn</button></div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [
        'You\'re the light checkers, moving from the top left round to your home board at the bottom right. Get all 15 home, then bear them off. First off wins.',
        'The dice roll for you. Each die is a separate move (doubles count four times). You have to use as many dice as you can, and the bigger one if only one fits.',
        'You can\'t land on a point with two or more of the other color. Land on a single one and it\'s hit: it goes to the bar and has to come back in before anything else moves.',
        'Bearing off: once all yours are home, take a checker off with an exact roll, or with a bigger roll from your farthest-back checker.',
        'A gammon (the loser bore off none) counts 2; a backgammon (and still has one on the bar or in your home board) counts 3.',
      ])}
      ${sheet.html}
    </section>`;
    K.wire(root, g, ctx, 'bg');
    K.wireSheet(root, ctx, sheet);

    root.querySelector('.bgm').addEventListener('click', (e) => {
      const pt = e.target.closest('[data-pt]');
      if (pt && myTurn) {
        const i = Number(pt.dataset.pt);
        if (from !== null && targetTo.has(i)) { const s = targetTo.get(i); from = null; return ctx.move({ type: 'step', from: s.from, d: s.d }); }
        if (froms.has(i)) { from = from === i ? null : i; return ctx.redraw(); }
        if (i !== 0 && mine[i]) ctx.toast("That checker can't move with these dice.");
        return;
      }
      if (e.target.closest('[data-act="undo"]')) ctx.move({ type: 'undo' });
    });
  }
  GameUI.backgammon = { render };
})();

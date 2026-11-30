'use strict';
// Stratego table. Your army is always at the bottom. Tap to swap pieces during setup;
// tap a piece and then a highlighted square to move.
(() => {
  const R = StrategoRules;
  // Original icons, keyed by strength: rank insignia for the officers, a tool or symbol for the rest.
  // All drawn in a 24x24 box in the piece's text color.
  const I = {
    10: '<path d="M3 17.5 4.6 7.5l4.6 4.2L12 4.5l2.8 7.2 4.6-4.2 1.6 10z"/><rect x="3" y="18.8" width="18" height="2.4" rx="1"/>', // crown
    9: '<path d="M12 2.8l2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.8l-5.8 3.3 1.5-6.4-4.9-4.3 6.5-.6z"/>', // star
    8: '<g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5.5 18.5 19 5M18.5 18.5 5 5M4.5 14.5l5 5M14.5 19.5l5-5"/></g>', // crossed sabers
    7: '<path d="M12 2.5c1.6 1.4 1.4 2.8.6 3.6 1.9-.4 3.3.3 3.1 1.9-.1.8-.9 1.4-1.6 1.6 2.1 0 3.5 1 3.1 2.8-.3 1.2-1.6 1.7-2.8 1.6 1.5.9 2 2.2 1 3.3-1 1.1-2.8.6-3.6-.2.2 1.4-.2 2.6-.9 3.3V22h-.8v-1.9c-.7-.7-1.1-1.9-.9-3.3-.8.8-2.6 1.3-3.6.2-1-1.1-.5-2.4 1-3.3-1.2.1-2.5-.4-2.8-1.6-.4-1.8 1-2.8 3.1-2.8-.7-.2-1.5-.8-1.6-1.6-.2-1.6 1.2-2.3 3.1-1.9-.8-.8-1-2.2.6-3.6z"/>', // oak leaf
    6: '<rect x="5.5" y="4" width="4.5" height="16" rx="1"/><rect x="14" y="4" width="4.5" height="16" rx="1"/>', // two bars
    5: '<rect x="9.75" y="4" width="4.5" height="16" rx="1"/>', // one bar
    4: '<g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9.5l7-5 7 5M5 14.5l7-5 7 5M5 19.5l7-5 7 5"/></g>', // three chevrons
    3: '<g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M4 9C8 4.6 16 4.6 20 9M12 6.4V21"/></g>', // pickaxe
    2: '<rect x="4.2" y="4.5" width="6.2" height="9.5" rx="2"/><rect x="13.6" y="4.5" width="6.2" height="9.5" rx="2"/><rect x="10" y="8" width="4" height="3" /><g fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="7.3" cy="16.4" r="3.5"/><circle cx="16.7" cy="16.4" r="3.5"/></g>', // binoculars
    1: '<path fill-rule="evenodd" d="M2.5 10c0-2 2-3.2 4.5-3.2h10c2.5 0 4.5 1.2 4.5 3.2 0 3.6-2.5 6.6-5.5 6.6-2 0-3-1.5-4-1.5s-2 1.5-4 1.5C5 16.6 2.5 13.6 2.5 10zM5.8 11.2a2.4 1.7 0 1 0 4.8 0 2.4 1.7 0 1 0-4.8 0zm7.6 0a2.4 1.7 0 1 0 4.8 0 2.4 1.7 0 1 0-4.8 0z"/>', // mask
    B: '<circle cx="10.5" cy="14.5" r="6.8"/><path d="M13.8 6.8l2.6 2.6-1.8 1.8-2.6-2.6z"/><path d="M16.2 7.4c.8-1.6 2.2-2.3 3.4-1.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M20.6 2.6l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z" fill="#f4b942"/>', // bomb
    F: '<rect x="5" y="3" width="2.2" height="19" rx="1"/><path d="M7.2 4h12l-3 4.2 3 4.2h-12z"/>', // flag
  };
  const icon = (rank) => `<svg class="ico${rank === 'B' || rank === 'F' ? ' solo' : ''}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${I[rank]}</svg>`;
  // A piece face: icon in the middle, its number in the top-left corner (bombs and the flag have none).
  // Two looks, picked per device: icons with a small number in the corner, or just a big number.
  // Bombs and the flag always show their icon, since they have no number.
  let style = 'icons';
  const face = (rank) => {
    if (rank === 'B' || rank === 'F') return icon(rank);
    if (style === 'numbers') return `<b class="big">${R.label(rank)}</b>`;
    return `${icon(rank)}<b class="num">${R.label(rank)}</b>`;
  };
  const named = R.titled;
  let pick = null; // setup: index into the layout; play: "r,c" of the selected piece
  let pickFor = null;

  // Replays the opponent's last move: their piece slides from where it was to where it went, and a
  // battle resolves when it arrives (the loser shrinks away; a defender that held gives a little shake).
  // Copies ("ghosts") of the pieces do the moving, so the real board underneath never changes.
  function replayMove(root, v, me) {
    const last = v.last;
    const boardEl = root.querySelector('.st-board');
    const fromEl = boardEl && boardEl.querySelector(`[data-sq="${last.from.join(',')}"]`);
    const toEl = boardEl && boardEl.querySelector(`[data-sq="${last.to.join(',')}"]`);
    if (!fromEl || !toEl || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const b = boardEl.getBoundingClientRect();
    const f = fromEl.getBoundingClientRect();
    const t = toEl.getBoundingClientRect();
    const steps = Math.abs(last.to[0] - last.from[0]) + Math.abs(last.to[1] - last.from[1]);
    const slide = 380 + 110 * Math.min(steps, 6);
    const settle = 380;
    const ghost = (rect, html) => {
      const el = document.createElement('div');
      el.className = 'st-ghost';
      Object.assign(el.style, { left: `${rect.left - b.left}px`, top: `${rect.top - b.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      el.innerHTML = html;
      boardEl.append(el);
      return el;
    };
    const battle = last.battle;
    const attackerWon = !battle || battle.outcome === 'attacker';
    const realMover = attackerWon ? toEl.querySelector('.pc.theirs') : null;
    const moverHtml = realMover ? realMover.outerHTML : `<span class="pc theirs">${face(battle.attacker)}</span>`;
    // My piece that was lost stays visible where it stood until the attacker gets there.
    if (battle && battle.outcome !== 'defender') {
      const lost = ghost(t, `<span class="pc mine">${face(battle.defender)}</span>`);
      lost.animate([{ opacity: 1 }, { opacity: 1, transform: 'none', offset: slide / (slide + settle) }, { opacity: 0, transform: 'scale(.3) rotate(-12deg)' }], { duration: slide + settle, fill: 'forwards' }).onfinish = () => lost.remove();
    }
    const dx = t.left - f.left;
    const dy = t.top - f.top;
    const mover = ghost(f, moverHtml);
    mover.classList.add('moving');
    if (realMover) realMover.style.visibility = 'hidden';
    const at = slide / (slide + settle);
    const frames = attackerWon
      ? [{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px)`, offset: at }, { transform: `translate(${dx}px, ${dy}px)` }]
      : [{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px)`, offset: at, opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.3) rotate(12deg)`, opacity: 0 }];
    mover.animate(frames, { duration: slide + settle, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'forwards' }).onfinish = () => {
      mover.remove();
      if (realMover) realMover.style.visibility = '';
      if (battle && battle.outcome === 'defender') {
        const held = toEl.querySelector('.pc.mine');
        if (held) held.animate([{ transform: 'none' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(-2px)' }, { transform: 'none' }], { duration: 320 });
      }
    };
  }

  // A glowing arrow from where the last move started to where it ended, drawn over the board.
  // Their moves glow gold; your own are dimmer. When their move is being replayed, the arrow draws in after the slide.
  let arrowArgs = null;
  function drawArrow(root, v, me, delay) {
    arrowArgs = [root, v, me, 0];
    const boardEl = root.querySelector('.st-board');
    if (!boardEl || !v.last) return;
    boardEl.querySelector('.st-arrow')?.remove();
    const fromEl = boardEl.querySelector(`[data-sq="${v.last.from.join(',')}"]`);
    const toEl = boardEl.querySelector(`[data-sq="${v.last.to.join(',')}"]`);
    if (!fromEl || !toEl) return;
    const b = boardEl.getBoundingClientRect();
    const f = fromEl.getBoundingClientRect();
    const t = toEl.getBoundingClientRect();
    const sq = t.width;
    const sx = f.left - b.left + f.width / 2;
    const sy = f.top - b.top + f.height / 2;
    const cx = t.left - b.left + t.width / 2;
    const cy = t.top - b.top + t.height / 2;
    const len = Math.hypot(cx - sx, cy - sy);
    const ux = (cx - sx) / len;
    const uy = (cy - sy) / len;
    const tipX = cx - ux * sq * 0.22; // stop at the edge of the piece, not on top of its number
    const tipY = cy - uy * sq * 0.22;
    const head = sq * 0.36;
    const wing = sq * 0.24;
    const bx = tipX - ux * head;
    const by = tipY - uy * head;
    const pts = [[tipX, tipY], [bx - uy * wing, by + ux * wing], [bx + uy * wing, by - ux * wing]].map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
    const lineLen = Math.max(0, Math.hypot(bx - sx, by - sy));
    const theirs = v.last.by !== me;
    const wrap = document.createElement('div');
    wrap.innerHTML = `<svg class="st-arrow ${theirs ? 'theirs' : 'mine'}${delay ? ' drawing' : ''}" width="${b.width}" height="${b.height}" viewBox="0 0 ${b.width} ${b.height}" aria-hidden="true" style="--len:${lineLen.toFixed(1)}px; --delay:${delay || 0}ms">
      <line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke-width="${Math.max(3, sq * 0.11).toFixed(1)}" />
      <polygon points="${pts}" />
    </svg>`;
    boardEl.append(wrap.firstElementChild);
  }
  window.addEventListener('resize', () => { if (arrowArgs && arrowArgs[0].isConnected) drawArrow(...arrowArgs); });

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // A random setup that isn't silly: flag on the back row, bombs tucked around it, the rest shuffled.
  function quickSetup() {
    const out = Array(40).fill(null);
    const fc = Math.floor(Math.random() * 10);
    out[30 + fc] = 'F';
    const guard = [20 + fc]; // in front of the flag, then either side of it
    if (fc > 0) guard.push(30 + fc - 1);
    if (fc < 9) guard.push(30 + fc + 1);
    let bombs = 6;
    for (const k of guard) { out[k] = 'B'; bombs--; }
    const spots = shuffle([...Array(30).keys()].map((k) => k + 10).filter((k) => out[k] === null));
    while (bombs-- > 0) out[spots.pop()] = 'B';
    const rest = shuffle(R.ARMY.filter(([r]) => r !== 'B' && r !== 'F').flatMap(([r, n]) => Array(n).fill(r)));
    for (let k = 0; k < 40; k++) if (out[k] === null) out[k] = rest.pop();
    return out;
  }
  const validLayout = (a) => Array.isArray(a) && a.length === 40 && R.ARMY.every(([r, n]) => a.filter((x) => x === r).length === n);

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    style = store.get('st-style', 'icons') === 'numbers' ? 'numbers' : 'icons';
    const them = v.players.find((p) => p !== me);
    const active = v.status === 'active';
    const setup = v.phase === 'setup';
    const myTurn = active && !setup && v.turn === me;
    const at = (dr, dc) => (v.flip ? [9 - dr, 9 - dc] : [dr, dc]); // display square -> board square
    const scope = `${g.id}:${v.phase}:${v.moves}`;
    if (pickFor !== scope) { pick = null; pickFor = scope; }

    // ---- setup ----
    const draftKey = `st-setup-${g.id}`;
    const lastKey = `st-last-setup-${me}`;
    let draft = null;
    if (setup && !v.ready[me]) {
      draft = store.get(draftKey);
      if (!validLayout(draft)) { draft = validLayout(store.get(lastKey)) ? store.get(lastKey) : quickSetup(); store.set(draftKey, draft); }
    }
    const lastSetup = store.get(lastKey);

    // ---- play ----
    const board = v.board;
    const sel = !setup && pick ? pick.split(',').map(Number) : null;
    const selPiece = sel && board[sel[0]][sel[1]];
    const targets = new Map(sel && selPiece ? R.targets(board, sel[0], sel[1], selPiece.rank, me).map((t) => [t.join(','), board[t[0]][t[1]] ? 'attack' : 'step']) : []);
    const last = v.last;
    const lastFrom = last ? last.from.join(',') : null;
    const lastTo = last ? last.to.join(',') : null;

    const squares = [];
    for (let dr = 0; dr < 10; dr++) for (let dc = 0; dc < 10; dc++) {
      const [r, c] = at(dr, dc);
      const key = `${r},${c}`;
      if (R.isLake(r, c)) { squares.push('<div class="sq lake" aria-hidden="true"></div>'); continue; }
      const cls = ['sq'];
      let inner = '';
      let label = '';
      if (draft) {
        if (dr >= 6) {
          const k = (dr - 6) * 10 + dc;
          inner = `<span class="pc mine">${face(draft[k])}</span>`;
          label = R.NAME[draft[k]];
          if (pick === k) cls.push('picked');
          squares.push(`<button class="${cls.join(' ')}" data-slot="${k}" aria-label="${label}${pick === k ? ', picked' : ''}">${inner}</button>`);
          continue;
        }
        cls.push(dr < 4 ? 'their-side' : 'no-mans');
        squares.push(`<div class="${cls.join(' ')}"></div>`);
        continue;
      }
      const cell = board[r][c];
      if (setup && !cell) cls.push(dr < 4 ? 'their-side' : dr >= 6 ? '' : 'no-mans');
      if (key === lastFrom) cls.push('last-from');
      if (key === lastTo) cls.push('last-to');
      if (pick === key) cls.push('picked');
      const t = targets.get(key);
      if (t) cls.push(t === 'attack' ? 'can-attack' : 'can-step');
      if (cell) {
        const marks = cell.mine ? (cell.known ? `<i class="seen" title="${esc(them)} knows what this is"></i>` : '') : cell.moved && cell.rank === null ? '<i class="moved" title="Has moved, so it isn\'t a bomb or the flag"></i>' : '';
        inner = `<span class="pc ${cell.mine ? 'mine' : 'theirs'}${cell.rank === null ? ' hidden' : ''}">${cell.rank === null ? '' : face(cell.rank)}${marks}</span>`;
        label = cell.mine ? `Your ${R.NAME[cell.rank]}${cell.known ? `, known to ${them}` : ''}` : cell.rank === null ? `${them}'s unknown piece${cell.moved ? ', has moved' : ''}` : `${them}'s ${R.NAME[cell.rank]}`;
      } else label = 'Empty square';
      if (t === 'attack') label += ', attack it';
      else if (t === 'step') label += ', move here';
      // A pulsing ring marks where the other player just moved, for as long as it's your turn to answer.
      const pulse = key === lastTo && last.by !== me && active ? '<i class="st-pulse" aria-hidden="true"></i>' : '';
      if (pulse) label += `, where ${them} just moved`;
      squares.push(`<button class="${cls.join(' ')}" data-sq="${key}" aria-label="${esc(label)}">${inner}${pulse}</button>`);
    }

    // What just happened, told from your side.
    let battleHtml = '';
    if (last && last.battle && !setup) {
      const b = last.battle;
      const mine = last.by === me;
      const att = `${mine ? 'Your' : `${esc(last.by)}'s`} ${named(b.attacker)}`;
      const def = `${mine ? `${esc(them)}'s` : 'your'} ${named(b.defender)}`;
      const result = { attacker: b.defender === 'F' ? 'The flag is captured!' : b.defender === 'B' ? 'The miner defused it.' : `${R.NAME[b.attacker]} wins.`, defender: b.defender === 'B' ? 'Boom. The bomb held.' : `${R.NAME[b.defender]} holds.`, neither: 'Both pieces are lost.' }[b.outcome];
      const good = (b.outcome === 'attacker') === mine && b.outcome !== 'neither';
      battleHtml = `<p class="st-battle ${b.outcome === 'neither' ? '' : good ? 'good' : 'bad'}">${att} attacked ${def}. ${result}</p>`;
    } else if (last && !setup) {
      battleHtml = `<p class="st-battle quiet">${last.by === me ? 'You' : esc(last.by)} moved a piece${last.by === me ? '' : ' (outlined)'}.</p>`;
    }

    let status;
    if (!active) status = v.winners.length === 1 ? `${v.winners[0] === me ? 'You win' : `${esc(v.winners[0])} wins`}: ${esc(v.endReason)}.` : `It's a draw: ${esc(v.endReason)}.`;
    else if (draft) status = pick === null ? 'Arrange your army. Tap two pieces to swap them. Your front row faces the lakes.' : `${R.NAME[draft[pick]]} picked. Tap another piece to swap with it.`;
    else if (setup) status = `Your army is in place. Waiting for ${esc(them)} to finish setting up.`;
    else if (!myTurn) status = `Waiting on ${esc(them)}.`;
    else if (selPiece) status = targets.size ? `${named(selPiece.rank)}. Tap a highlighted square${[...targets.values()].includes('attack') ? ', or a red ring to attack' : ''}.` : `Your ${R.NAME[selPiece.rank]} is boxed in. Pick another piece.`;
    else status = 'Your move. Tap one of your pieces, then where it goes.';

    const lost = (p) => v.captured[p];
    const graveyard = (p) => (lost(p).length ? [...lost(p)].sort((a, b) => (typeof b === 'number' ? b : 11) - (typeof a === 'number' ? a : 11)).map((r) => `<span class="pc ${p === me ? 'mine' : 'theirs'} mini" title="${R.NAME[r]}">${face(r)}</span>`).join('') : '<span class="none">none yet</span>');
    const left = (p, rank, n) => n - lost(p).filter((x) => x === rank).length;
    const table = R.ARMY.map(([rank, n]) => `<tr><th><span class="pc mine mini">${face(rank)}</span>${R.NAME[rank]}</th><td>${left(me, rank, n)}</td><td>${left(them, rank, n)}</td></tr>`).join('');

    root.innerHTML = `<section class="st">
      <header class="fc-top"><span class="fc-round">Stratego${setup ? ', setting up' : `, move ${v.moves + 1}`}</span><button class="link st-style" data-act="style">${style === 'icons' ? 'Show numbers' : 'Show icons'}</button></header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.waitingOn.includes(p) ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : ''}<br><small>${setup ? (v.ready[p] ? 'Ready' : 'Setting up') : `${40 - lost(p).length} pieces left`}</small></span><b class="st-swatch ${p === me ? 'mine' : 'theirs'}"></b></div>`).join('')}
      </div>
      ${battleHtml}
      <div class="st-board ${draft ? 'arranging' : ''}" role="grid" aria-label="Stratego board, your army at the bottom">${squares.join('')}</div>
      <p class="fc-status ${myTurn || draft ? 'go' : ''}">${status}</p>
      ${draft ? `<div class="fc-actions"><div class="group">
          <button class="btn sm" data-act="shuffle">Shuffle</button>
          ${validLayout(lastSetup) && lastSetup.join() !== draft.join() ? '<button class="btn sm" data-act="last">Use my last setup</button>' : ''}
          <button class="btn primary" data-act="ready">I'm ready</button>
        </div></div>
        <p class="st-note">${v.ready[them] ? `${esc(them)} is ready and waiting.` : `${esc(them)} is still setting up.`} Shuffle keeps your flag on the back row with bombs next to it.</p>` : ''}
      ${setup && !draft && active ? `<div class="fc-actions"><div class="group"><button class="btn sm" data-act="unready">Change my setup</button></div></div>` : ''}
      ${!setup ? `<div class="st-lost">
          <div><h3>You've lost</h3><div>${graveyard(me)}</div></div>
          <div><h3>${esc(them)} has lost</h3><div>${graveyard(them)}</div></div>
        </div>` : ''}
      ${!active ? `<div class="fc-actions"><div class="group"><a class="btn primary" href="#/">Back to all games</a></div></div>` : ''}
      <details class="fc-more"><summary>Pieces, rules and recent moves</summary>
        <table class="fc-sheet st-table"><thead><tr><th>Piece</th><th>Yours left</th><th>${esc(them)}'s left</th></tr></thead><tbody>${table}</tbody></table>
        <ul class="fc-log">
          <li>Capture ${esc(them)}'s flag to win. You also win if ${esc(them)} has no piece left that can move.</li>
          <li>Pieces move one square up, down, left or right, never into the lakes. Scouts (9) can run any distance in a straight line through empty squares and attack at the end of the same move. Bombs and the flag never move.</li>
          <li>Move onto an enemy piece to attack. Both ranks are shown, the lower number wins (1, the Marshal, is strongest), and equal ranks are both lost. The Spy takes the Marshal, but only when the Spy attacks. Anything that hits a bomb is lost, except a Miner (8), which defuses it.</li>
          <li>Pieces revealed in a battle stay revealed. A dot on one of ${esc(them)}'s pieces means it has moved, so it isn't a bomb or the flag. A bar under one of yours means ${esc(them)} knows what it is.</li>
          <li>You can't move one piece back and forth between the same two squares more than three times in a row.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        ${active && !setup ? '<button class="link danger" data-act="resign">Surrender</button><br>' : ''}
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
    </section>`;

    // Play the opponent's move once per device, the first time you see it, even if that's hours later.
    const replayKey = `st-replayed-${g.id}`;
    const replaying = last && !setup && last.by !== me && store.get(replayKey) !== v.moves;
    if (replaying) {
      store.set(replayKey, v.moves);
      requestAnimationFrame(() => replayMove(root, v, me));
    }
    if (last && !setup) {
      const steps = Math.abs(last.to[0] - last.from[0]) + Math.abs(last.to[1] - last.from[1]);
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => drawArrow(root, v, me, replaying && !reduced ? 380 + 110 * Math.min(steps, 6) : 0));
    }

    const more = root.querySelector('.fc-more');
    more.open = store.get('st-more-open', false);
    more.addEventListener('toggle', () => store.set('st-more-open', more.open));

    root.querySelector('.st').addEventListener('click', async (e) => {
      const slot = e.target.closest('[data-slot]');
      if (slot) {
        const k = Number(slot.dataset.slot);
        if (pick === null) pick = k;
        else {
          if (pick !== k) [draft[pick], draft[k]] = [draft[k], draft[pick]];
          pick = null;
          store.set(draftKey, draft);
        }
        return ctx.redraw();
      }
      const sq = e.target.closest('[data-sq]');
      if (sq) {
        if (!myTurn) return;
        const key = sq.dataset.sq;
        const [r, c] = key.split(',').map(Number);
        const cell = board[r][c];
        if (sel && targets.has(key)) { const from = sel; pick = null; return ctx.move({ type: 'move', from, to: [r, c] }); }
        if (cell && cell.mine) {
          if (!R.movable(cell.rank)) return ctx.toast(`${R.NAME[cell.rank]}s can't move.`);
          pick = pick === key ? null : key;
          return ctx.redraw();
        }
        if (pick) { pick = null; return ctx.redraw(); }
        return;
      }
      const btn = e.target.closest('[data-act]');
      const act = btn && btn.dataset.act;
      if (!act) return;
      if (act === 'style') { store.set('st-style', style === 'icons' ? 'numbers' : 'icons'); return ctx.redraw(); }
      if (act === 'shuffle') { store.set(draftKey, quickSetup()); pick = null; ctx.redraw(); }
      else if (act === 'last') { store.set(draftKey, [...lastSetup]); pick = null; ctx.redraw(); }
      else if (act === 'ready') { store.set(lastKey, draft); pick = null; ctx.move({ type: 'setup', layout: draft }); }
      else if (act === 'unready') ctx.move({ type: 'unready' });
      else if (act === 'resign') {
        if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = `Really surrender to ${them}? Tap again.`; return; }
        ctx.move({ type: 'resign' });
      } else if (act === 'delete') {
        if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'Really delete it for both of you? Tap again to confirm.'; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }
  GameUI.stratego = { render };
})();

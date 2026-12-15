'use strict';
// Screens: Cheat, President, Sevens, Concentration.
(() => {
  const K = Kit;
  const { st, frame, seatsRow, sortHand, rankName, fresh } = ClassicCards;
  const S = {};
  const byRank = (h) => [...h].sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
  const mini = (c, cls = '') => `<span class="mini-face s-${c.s} ${cls}">${K.rank(c.r)}<i>${K.SUIT[c.s]}</i></span>`;
  const toggle = (id) => { st.multi = st.multi.includes(id) ? st.multi.filter((x) => x !== id) : [...st.multi, id]; };

  // ---------- Cheat ----------
  S.cheat = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const L = v.last;
    const lastLine = L ? (L.called ? `${K.who(ctx, L.player)} called Cheat on ${L.called === me ? 'you' : esc(L.called)}: ${L.honest ? 'it was true' : 'caught'}! ${K.who(ctx, L.loser)} picked up ${L.took}. ${L.shown ? `<span class="ch-shown">${L.shown.map((c) => K.card(c, { small: true })).join('')}</span>` : ''}` : `${K.who(ctx, L.player)} said "${L.played} ${rankName(L.rank)}${L.played > 1 ? 's' : ''}".`) : '';
    const status = !active ? (v.winners.includes(me) ? 'You got rid of everything. You win!' : `${esc(v.winners[0])} wins.`) : !my ? `Waiting on ${esc(v.turn)}.` : `Your turn: play 1 to 4 cards as <b>${rankName(v.need)}${v.need === 6 ? 'es' : 's'}</b> (you can lie).${v.claim && v.claim.by !== me ? ` Or call Cheat on ${esc(v.claim.by)}'s "${v.claim.count} ${rankName(v.claim.rank)}s".` : ''}`;
    frame(root, g, ctx, {
      key: 'ch', title: 'Cheat', right: `${v.pileCount} in the pile`, go: my, status,
      scores: seatsRow(ctx, v, (p) => v.handCounts[p], () => 'cards'),
      top: lastLine ? `<p class="rk-hint">${lastLine}</p>` : '',
      hand: byRank(v.hand).map((c) => K.card(c, { button: true, selected: st.multi.includes(c.id), glow: my && c.r === v.need })).join(''),
      actions: my ? `<div class="group">${v.claim && v.claim.by !== me ? `<button class="btn danger-btn" data-act="call">Cheat!</button>` : ''}<button class="btn primary" data-act="play" ${st.multi.length >= 1 && st.multi.length <= 4 ? '' : 'disabled'}>Play ${st.multi.length || ''} as ${rankName(v.need)}${st.multi.length > 1 ? 's' : ''}</button></div>` : '',
      rules: ['Players take turns laying 1 to 4 cards face down, claiming they\'re the next rank: aces, 2s, 3s ... kings, then aces again.', 'You can lie. The next player may call "Cheat!" before playing: if any card wasn\'t that rank, the liar picks up the whole pile; if they were all true, the caller does.', 'First to get rid of every card (without being caught on the last play) wins.', 'Cards glowing in your hand are the real thing for this turn.'],
      click(e) { const c = e.target.closest('.fc-hand [data-card]'); if (c && my) { toggle(Number(c.dataset.card)); return ctx.redraw(); } const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'call') ctx.move({ type: 'call' }); else if (a === 'play') ctx.move({ type: 'play', cardIds: st.multi }); },
    });
  };

  // ---------- President ----------
  const prRank = (r) => (r === 2 ? 15 : r);
  S.president = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p]) : !v.handCounts[me] ? `You're out (${v.finish.indexOf(me) + 1}). Waiting for the others.` : !my ? `Waiting on ${esc(v.turn)}.` : v.table ? `Beat ${v.table.count > 1 ? `${v.table.count} ` : 'the '}${rankName(v.table.rank)}${v.table.count > 1 ? 's' : ''} with ${v.table.count} higher, or pass.` : 'You lead: play a single, pair, three or four of a kind.';
    const sheet = K.roundSheet(ctx, g, 'pr', (h) => `Round ${h.round + 1}`, (h) => h.order.map((p, k) => `<div class="sum-player"><h3>${k + 1}. ${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">${h.results[p].title} · total ${h.results[p].total}</p></div>`).join(''));
    frame(root, g, ctx, {
      key: 'pr', title: `President · round ${Math.min(v.roundNo + 1, v.total)} of ${v.total}`, go: my, status,
      scores: seatsRow(ctx, v, (p) => v.scores[p], (p) => `${v.titles[p] ? `${v.titles[p]} · ` : ''}${v.handCounts[p] ? `${v.handCounts[p]} cards` : `out ${v.finish.indexOf(p) + 1}`}${v.passed.includes(p) ? ' · passed' : ''}`),
      top: `<div class="cc-table pr-table">${v.table ? v.table.cards.map((c) => K.card(c)).join('') + `<small>by ${esc(v.table.by === me ? 'you' : v.table.by)}</small>` : '<p class="rk-hint">Table is clear.</p>'}</div>`,
      hand: [...v.hand].sort((a, b) => prRank(a.r) - prRank(b.r)).map((c) => K.card(c, { button: true, selected: st.multi.includes(c.id) })).join(''),
      actions: my ? `<div class="group"><button class="btn" data-act="pass" ${v.table ? '' : 'disabled'}>Pass</button><button class="btn primary" data-act="play" ${st.multi.length ? '' : 'disabled'}>Play ${st.multi.length || ''}</button></div>` : '',
      rules: ['The leader plays a single card, a pair, three or four of a kind. Each player plays the same number of a higher rank, or passes. 2s are highest, then aces, down to 3s.', 'When everyone passes, whoever played last leads. Playing a 2 clears the table.', 'First out is President, last is Scum. Next round the Scum gives the President their two best cards and gets the two worst back.', 'Points each round: the President gets the most, the Scum none. Most points after the last round wins.'],
      sheet: sheet.html,
      click(e) { const c = e.target.closest('.fc-hand [data-card]'); if (c && my) { toggle(Number(c.dataset.card)); return ctx.redraw(); } const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'pass') ctx.move({ type: 'pass' }); else if (a === 'play') ctx.move({ type: 'play', cardIds: st.multi }); },
    });
    K.wireSheet(root, ctx, sheet);
  };

  // ---------- Sevens ----------
  S.sevens = (root, g, ctx) => {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const play = new Set(v.playable);
    const rowHtml = (s) => { const r = v.rows[s]; const cells = []; for (let n = 1; n <= 13; n++) { const rank = n === 1 ? 14 : n; const down = r && n >= r.lo && n <= r.hi; cells.push(down ? mini({ r: rank, s }) : `<span class="sv-gap ${n === 7 ? 'seven' : ''}"></span>`); } return `<div class="sv-row">${cells.join('')}</div>`; };
    const status = !active ? ctx.resultLine(v, (p) => -v.handCounts[p]) : !my ? `Waiting on ${esc(v.turn)}.` : !play.size ? 'Nothing you can play. Pass.' : !v.rows.D ? 'You have the 7 of diamonds: play it to start.' : 'Play a 7, or a card next to one already down. Tap a card twice.';
    frame(root, g, ctx, {
      key: 'sv7', title: 'Sevens', go: my, status,
      scores: seatsRow(ctx, v, (p) => v.handCounts[p], () => 'cards'),
      top: `<div class="sv-rows">${['S', 'H', 'C', 'D'].map(rowHtml).join('')}</div>${v.last && v.last.player !== me ? `<p class="rk-hint">${esc(v.last.player)} ${v.last.passed ? 'passed' : `played the ${K.cardName(v.last.card)}`}.</p>` : ''}`,
      hand: sortHand(v.hand).map((c) => K.card(c, { button: true, selected: st.sel === c.id, dim: my && !play.has(c.id) })).join(''),
      actions: my ? `<div class="group"><button class="btn" data-act="pass" ${play.size ? 'disabled' : ''}>Pass</button><button class="btn primary" data-act="play" ${st.sel !== null && play.has(st.sel) ? '' : 'disabled'}>Play</button></div>` : '',
      rules: ['Whoever has the 7 of diamonds starts with it. Then play a 7 to start another suit, or a card right next to one already down in its suit (6, 5 ... ace below the 7; 8, 9 ... king above).', 'If you can play, you must. Otherwise pass.', 'First to run out of cards wins.'],
      click(e) { const c = e.target.closest('.fc-hand [data-card]'); if (c) { const id = Number(c.dataset.card); if (st.sel === id && my && play.has(id)) { st.sel = null; return ctx.move({ type: 'play', cardId: id }); } st.sel = st.sel === id ? null : id; return ctx.redraw(); } const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'pass') ctx.move({ type: 'pass' }); else if (a === 'play' && st.sel !== null) ctx.move({ type: 'play', cardId: st.sel }); },
    });
  };

  // ---------- Concentration ----------
  S.concentration = (root, g, ctx) => {
    const v = g.view;
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const up = new Map(v.up.map((u) => [u.i, u.card]));
    const shown = new Map(!v.up.length && v.last && !v.last.hit ? v.last.shown.map((x) => [x.i, x.card]) : []);
    const cells = v.taken.map((t, i) => {
      if (t !== null) return '<span class="co-c gone"></span>';
      if (up.has(i)) return `<span class="co-c">${mini(up.get(i), 'glow')}</span>`;
      if (shown.has(i)) return `<button class="co-c" data-i="${i}" ${my ? '' : 'disabled'}>${mini(shown.get(i), 'dim')}</button>`;
      return `<button class="co-c" data-i="${i}" ${my ? '' : 'disabled'}><span class="mini-back"></span></button>`;
    }).join('');
    const L = v.last;
    const status = !active ? (v.players.length > 1 ? ctx.resultLine(v, (p) => v.pairs[p]) : `Cleared in ${v.turns} turns.`) : !my ? `Waiting on ${esc(v.turn)}.` : v.up.length ? 'Turn over a second card.' : `${L && L.player !== me ? `${esc(L.player)} ${L.hit ? 'found a pair' : 'missed'} (the dimmed cards). ` : L && !L.hit ? 'No match (dimmed). ' : ''}Turn over a card.`;
    frame(root, g, ctx, {
      key: 'co', title: 'Concentration', right: v.players.length === 1 ? `${v.turns} turns` : '', go: my, status,
      scores: v.players.length > 1 ? seatsRow(ctx, v, (p) => v.pairs[p], () => 'pairs') : '',
      middle: `<div class="co-grid">${cells}</div>`,
      rules: ['All 52 cards are face down. Turn over two. Same rank and same color (two red queens, two black 4s) is a pair: keep it and go again.', 'No match: they turn back over (they stay dimmed until the next turn so you can remember them) and the next player goes.', 'Most pairs when the table is clear wins.'],
      click(e) { const c = e.target.closest('[data-i]'); if (c && my) ctx.move({ type: 'flip', index: Number(c.dataset.i) }); },
    });
  };

  for (const [t, render] of Object.entries(S)) GameUI[t] = { render };
})();

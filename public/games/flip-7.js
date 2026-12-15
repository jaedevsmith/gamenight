'use strict';
// Screen: Flip 7.
(() => {
  const K = Kit;
  const { frame } = ClassicCards;
  const NAME = { freeze: 'Freeze', three: 'Flip Three', spare: 'Second Chance', x2: '×2' };
  const COLORS = ['#9aa0a6', '#c9b18a', '#7bc4e8', '#e8c36b', '#9be38a', '#f2a65a', '#e87b9b', '#b18ae8', '#5fd3c0', '#e86b6b', '#6b9be8', '#d3e86b', '#e8e8e8'];
  const chip = (c) => {
    if (c.k === 'num') return `<span class="f7c num" style="--c:${COLORS[c.n]}">${c.n}</span>`;
    if (c.k === 'plus') return `<span class="f7c mod">+${c.n}</span>`;
    if (c.k === 'x2') return '<span class="f7c mod">×2</span>';
    return `<span class="f7c act ${c.k}">${NAME[c.k]}</span>`;
  };
  function render(root, g, ctx) {
    const v = g.view; const { esc, me } = ctx; const active = v.status === 'active';
    const my = active && v.turn === me;
    const pend = v.pending && v.pending.by === me ? v.pending : null;
    const stateWord = { in: 'in', stayed: 'stayed', bust: 'BUST' };
    const LC = v.lastCard;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : pend ? `You drew ${NAME[pend.card.k]}. ${pend.card.k === 'freeze' ? 'Who stops and banks their row?' : pend.card.k === 'three' ? 'Who has to take three cards?' : 'Who gets your spare Second Chance?'}`
      : v.pending ? `Waiting on ${esc(v.pending.by)} to play their ${NAME[v.pending.card.k]}.`
      : !my ? `Waiting on ${esc(v.turn)}.`
      : `Your row is worth ${v.live[me]}. Hit or stay?`;
    const rows = v.players.map((p) => {
      const r = v.rows[p];
      return `<div class="f7-row ${v.state[p]} ${v.turn === p ? 'turn' : ''}"><div class="f7-who"><b>${esc(p === me ? 'You' : p)}</b><small>${stateWord[v.state[p]]} · ${v.live[p]}${r.spare ? ' · 🛟' : ''}</small></div><div class="f7-cards">${[...r.nums].sort((a, b) => a.n - b.n).map(chip).join('')}${r.x2 ? chip({ k: 'x2' }) : ''}${r.mods.map(chip).join('')}</div></div>`;
    }).join('');
    const sheet = K.roundSheet(ctx, g, 'f7', (h) => `Round ${h.round + 1}`, (h) => v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">${h.results[p].bust ? 'Busted' : h.results[p].row.join(', ') || '—'} · total ${h.results[p].total}</p></div>`).join(''));
    frame(root, g, ctx, {
      key: 'f7', title: `Flip 7 · round ${v.round + 1} · to 200`, right: `${v.deckCount} in the deck`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { dealer: v.dealer, note: (p) => `${stateWord[v.state[p]]}` }),
      top: `${LC ? `<p class="rk-hint">${esc(LC.player === me ? 'You' : LC.player)} drew ${chip(LC.card)}</p>` : ''}<div class="f7-rows">${rows}</div>`,
      actions: pend ? `<div class="group">${pend.options.map((p) => `<button class="btn" data-t="${esc(p)}">${esc(p === me ? 'Me' : p)}</button>`).join('')}</div>`
        : my ? '<div class="group"><button class="btn" data-act="stay">Stay</button><button class="btn primary" data-act="hit">Hit</button></div>' : '',
      rules: ['Everyone gets a card. Then, in turn, hit (take another card) or stay (bank your row and sit out the rest of the round).', 'Draw a number already in your row and you bust: nothing this round.', 'Seven different numbers ends the round for everyone and scores 15 extra.', 'The deck has one 0, one 1, two 2s ... twelve 12s, plus +2 to +10 and ×2 bonus cards, and three each of Freeze (pick someone to stop now), Flip Three (pick someone to take three cards) and Second Chance (saves you from one repeat).', 'Score: your numbers, doubled with ×2, plus the + cards and any bonus. First past 200 at the end of a round, with the most, wins.'],
      sheet: sheet.html,
      click(e) {
        const t = e.target.closest('[data-t]'); if (t && pend) return ctx.move({ type: 'target', player: t.dataset.t });
        const a = e.target.closest('[data-act]')?.dataset.act; if (my && !v.pending && (a === 'hit' || a === 'stay')) ctx.move({ type: a });
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  GameUI['flip-7'] = { render };
})();

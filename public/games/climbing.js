'use strict';
// Screens: Big Two and Thirteen.
(() => {
  const K = Kit;
  const { st, frame, fresh } = ClassicCards;
  const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 2];
  const SUITS = { 'big-two': ['D', 'C', 'H', 'S'], thirteen: ['S', 'C', 'D', 'H'] };
  const NAMES = { 'big-two': 'Big Two', thirteen: 'Thirteen' };
  const KIND = { single: 'single', pair: 'pair', triple: 'three of a kind', quad: 'four of a kind', seq: 'run', dseq: 'run of pairs' };
  const RULES = {
    'big-two': ['13 cards each. 2s are the highest rank, then aces, kings and so on down to 3s. Suits break ties: ♦ lowest, then ♣, ♥, ♠.', 'Whoever has the 3♦ (or the lowest card dealt) starts, and their first play must include it.', 'Plays: a single, a pair, three of a kind, or a five-card poker hand (straight, flush, full house, four of a kind plus one, straight flush, in that order). Beat the table with the same number of cards, or pass for the rest of that trick.', 'When everyone passes, the last player to play leads anything.', 'First out wins the hand. Everyone else scores a point per card left (doubled with 10+, tripled with all 13). Low total wins.'],
    thirteen: ['13 cards each. 2s are the highest rank, then aces down to 3s. Suits break ties: ♠ lowest, then ♣, ♦, ♥.', 'The 3♠ (or the lowest card dealt) starts the first hand.', 'Plays: single, pair, triple, four of a kind, a run of 3+ singles, or a run of 3+ pairs (no 2s in runs). Beat the table with the same kind and length, or pass for the rest of that trick.', 'Bombs: four of a kind or three pairs in a row beat a single 2; four of a kind or four pairs in a row beat a pair of 2s.', 'First out wins the hand. Everyone else scores a point per card left. Low total wins.'],
  };
  function render(root, g, ctx) {
    const v = g.view; fresh(g, v);
    const { esc, me } = ctx; const active = v.status === 'active'; const my = active && v.turn === me;
    const key = (c) => RANKS.indexOf(c.r) * 4 + SUITS[v.type].indexOf(c.s);
    const hand = [...v.hand].sort((a, b) => key(a) - key(b));
    const sel = st.multi;
    const t = v.trick;
    const status = !active ? ctx.resultLine(v, (p) => v.scores[p])
      : !my ? `Waiting on ${esc(v.turn)}.`
      : !t ? (v.mustLead !== null ? `You start: your play must include the ${K.cardName(v.hand.find((c) => c.id === v.mustLead))}.` : 'Your lead: play anything.')
      : `Beat the ${KIND[t.combo.kind] ? (t.combo.name || KIND[t.combo.kind]) : t.combo.name}${t.combo.kind === 'seq' || t.combo.kind === 'dseq' ? ` of ${t.combo.n}` : ''}, or pass.`;
    const sheet = K.roundSheet(ctx, g, 'clb', (h) => `Hand ${h.hand + 1}`, (h) => `<p class="sub">${esc(h.winner)} went out first.</p>${v.players.map((p) => `<div class="sum-player"><h3>${esc(p)}<span>+${h.results[p].points}</span></h3><p class="sub">${h.results[p].left} left · total ${h.results[p].total}</p></div>`).join('')}`);
    frame(root, g, ctx, {
      key: 'clb', title: `${NAMES[v.type]} · hand ${Math.min(v.handNo + 1, Number(v.rules.hands))} of ${v.rules.hands}`, go: my, status,
      scores: K.scores(ctx, v, (p) => v.scores[p], { note: (p) => `${v.handCounts[p]} cards${v.passed[p] ? ' · passed' : ''}` }),
      top: `<div class="clb-trick">${t ? `<small>${esc(t.by === me ? 'You' : t.by)}</small><div class="clb-cards">${t.cards.map((c) => K.card(c, {})).join('')}</div>` : '<p class="rk-hint">Nothing on the table.</p>'}</div>`,
      hand: hand.map((c) => K.card(c, { button: true, selected: sel.includes(c.id), glow: c.id === v.mustLead })).join(''),
      actions: my ? `<div class="group">${sel.length ? '<button class="btn sm" data-act="clear">Clear</button>' : ''}${t ? '<button class="btn" data-act="pass">Pass</button>' : ''}<button class="btn primary" data-act="play" ${sel.length ? '' : 'disabled'}>Play ${sel.length || ''}</button></div>` : '',
      rules: RULES[v.type], sheet: sheet.html,
      click(e) {
        if (!my) return;
        const c = e.target.closest('.fc-hand [data-card]');
        if (c) { const id = Number(c.dataset.card); st.multi = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; return ctx.redraw(); }
        const a = e.target.closest('[data-act]')?.dataset.act;
        if (a === 'clear') { st.multi = []; ctx.redraw(); }
        else if (a === 'pass') { st.multi = []; ctx.move({ type: 'pass' }); }
        else if (a === 'play') { const ids = sel; st.multi = []; ctx.move({ type: 'play', cardIds: ids }); }
      },
    });
    K.wireSheet(root, ctx, sheet);
  }
  for (const t of Object.keys(NAMES)) GameUI[t] = { render };
})();

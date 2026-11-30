'use strict';
// Five Dice table.
(() => {
  const R = DiceRules;
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  let held = [false, false, false, false, false];
  let heldFor = null;
  let lastRollSeen = null;

  const dieHtml = (n, i, o = {}) => {
    const dots = Array.from({ length: 9 }, (_, k) => `<i class="${n && PIPS[n].includes(k) ? 'on' : ''}"></i>`).join('');
    const cls = `die${o.held ? ' held' : ''}${o.fresh ? ' fresh' : ''}${n ? '' : ' blank'}`;
    return o.button ? `<button class="${cls}" data-die="${i}" aria-pressed="${!!o.held}" aria-label="${n ? `${n}${o.held ? ', kept' : ''}` : 'not rolled yet'}">${dots}</button>` : `<span class="${cls}" role="img" aria-label="${n || 'not rolled yet'}">${dots}</span>`;
  };

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me, store } = ctx;
    const opps = ctx.othersAt(v.players);
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(opps);
    const active = v.status === 'active';
    const myTurn = v.turn === me && active;
    const rolled = v.rollsLeft < 3;
    const turnKey = `${g.id}:${v.players.map((p) => R.CATEGORIES.filter((c) => v.cards[p][c] != null).length).join('-')}`;
    if (heldFor !== turnKey) { held = [false, false, false, false, false]; heldFor = turnKey; }
    const canHold = myTurn && rolled && v.rollsLeft > 0;
    const fresh = lastRollSeen !== `${turnKey}:${v.rollsLeft}` && rolled; // animate dice that were just rolled
    const prevSeen = lastRollSeen;
    lastRollSeen = `${turnKey}:${v.rollsLeft}`;
    const done = R.CATEGORIES.filter((c) => v.cards[me][c] != null).length;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.totals[p].total);
    else if (!myTurn) status = rolled ? `${esc(them)} is rolling.` : `Waiting on ${esc(them)}.`;
    else if (!rolled) status = 'Your turn. Roll the dice.';
    else if (v.rollsLeft) status = `Tap dice to keep them, then roll again, or pick a box on your card. ${v.rollsLeft} roll${v.rollsLeft > 1 ? 's' : ''} left.`;
    else status = 'No rolls left. Pick a box on your card.';

    const cell = (p, c) => {
      const val = v.cards[p][c];
      if (val != null) return `<td class="${v.last && v.last.player === p && v.last.category === c ? 'just' : ''}">${val}</td>`;
      if (p === me && myTurn && rolled) return `<td><button class="fd-pick" data-score="${c}" aria-label="Score ${R.score(c, v.dice, v.cards[me])} in ${R.LABEL[c]}">${R.score(c, v.dice, v.cards[me])}</button></td>`;
      return '<td class="open"></td>';
    };
    const rows = (cats) => cats.map((c) => `<tr><th>${R.LABEL[c]}</th>${v.players.map((p) => cell(p, c)).join('')}</tr>`).join('');
    const sumRow = (label, fn, cls = '') => `<tr class="sum ${cls}"><th>${label}</th>${v.players.map((p) => `<td>${fn(v.totals[p], p)}</td>`).join('')}</tr>`;

    root.innerHTML = `<section class="fd">
      <header class="fc-top"><span class="fc-round">Five Dice, turn ${Math.min(done + 1, 13)} of 13</span></header>
      <div class="fc-scores">
        ${v.players.map((p) => `<div class="score ${v.turn === p ? 'active' : ''}"><span>${esc(p)}${p === me ? ' (you)' : ''}</span><b>${v.totals[p].total}</b></div>`).join('')}
      </div>
      <div class="fd-dice ${fresh && prevSeen !== null ? 'rolling' : ''}">${v.dice.map((n, i) => dieHtml(n, i, { button: canHold, held: canHold && held[i], fresh: !(canHold && held[i]) })).join('')}</div>
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${active ? `<div class="fc-actions"><div class="group"><button class="btn primary" data-act="roll" ${myTurn && v.rollsLeft > 0 ? '' : 'disabled'}>${!rolled ? 'Roll the dice' : v.rollsLeft ? `Roll again (${v.rollsLeft} left)` : 'No rolls left'}</button></div></div>` : `<div class="fc-actions"><div class="group"><a class="btn primary" href="#/">Back to all games</a></div></div>`}
      ${v.last ? `<p class="fd-last">${v.last.player === me ? 'You' : esc(v.last.player)} scored ${v.last.points} in ${R.LABEL[v.last.category]} with ${v.last.dice.join(' ')}.</p>` : ''}
      <div class="fd-card-wrap ${v.players.length > 3 ? 'many' : ''}"><table class="fd-card">
        <thead><tr><th></th>${v.players.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
        <tbody>${rows(R.UPPER)}
          ${sumRow(`Upper total (bonus at ${R.UPPER_BONUS_AT})`, (t) => t.upper)}
          ${sumRow(`Bonus ${R.UPPER_BONUS}`, (t) => t.bonus || '')}
          ${rows(R.LOWER)}
          ${sumRow('Extra five of a kind', (t) => t.extra || '')}
          ${sumRow('Total', (t) => t.total, 'grand')}
        </tbody>
      </table></div>
      <details class="fc-more"><summary>Rules and recent moves</summary>
        <ul class="fc-log">
          <li>Each turn you get up to three rolls. Keep any dice you like between rolls, then score the dice in one empty box. Every box gets used once, so sometimes you take a zero.</li>
          <li>Ones through Sixes: the total of that number. Reach ${R.UPPER_BONUS_AT} in those six boxes for a ${R.UPPER_BONUS}-point bonus.</li>
          <li>Three and four of a kind, and Chance: the total of all five dice. Full house 25, small straight (four in a row) 30, large straight (five in a row) 40, five of a kind 50.</li>
          <li>Roll another five of a kind after scoring 50 for the first and you get 100 extra. If that number's box up top is already used too, it counts as a full house or either straight.</li>
        </ul>
        <ol class="fc-log">${v.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
        <button class="link danger" data-act="delete">Delete this game</button>
      </details>
    </section>`;

    const more = root.querySelector('.fc-more');
    more.open = store.get('fd-more-open', false);
    more.addEventListener('toggle', () => store.set('fd-more-open', more.open));

    root.querySelector('.fd').addEventListener('click', async (e) => {
      const die = e.target.closest('[data-die]');
      if (die) { const i = Number(die.dataset.die); held[i] = !held[i]; return ctx.redraw(); }
      const pick = e.target.closest('[data-score]');
      if (pick) return ctx.move({ type: 'score', category: pick.dataset.score });
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'roll') {
        if (rolled && held.every(Boolean)) return ctx.toast("You're keeping all five. Let one go, or pick a box.");
        ctx.move({ type: 'roll', hold: held });
      } else if (act === 'delete') {
        if (!e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = `Really delete it for ${g.view.players.length > 2 ? 'everyone' : 'both of you'}? Tap again to confirm.`; return; }
        try { await GameNight.api('DELETE', `/api/games/${g.id}?player=${encodeURIComponent(me)}`); location.hash = '#/'; } catch (err) { ctx.toast(err.message); }
      }
    });
  }
  GameUI['five-dice'] = { render };
})();

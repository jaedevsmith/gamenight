'use strict';
// Farkle table.
(() => {
  const K = Kit;
  const FR = FarkleRules;
  let pick = [];
  let pickFor = null;

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const active = v.status === 'active';
    const myTurn = active && v.turn === me;
    const them = v.turn && v.turn !== me ? v.turn : ctx.listNames(ctx.othersAt(v.players));
    const key = `${g.id}:${v.turnNo}:${v.dice.join('')}:${v.kept.length}`;
    if (pickFor !== key) { pick = []; pickFor = key; }
    const keepPts = FR.score(pick.map((i) => v.dice[i]));
    const rollable = v.dice.length - pick.length;
    const best = v.rolled ? FR.best(v.dice) : 0;

    let status;
    if (!active) status = ctx.resultLine(v, (p) => v.scores[p].toLocaleString());
    else if (!myTurn) status = `Waiting on ${esc(them)}.${v.turnPts ? ` ${esc(them)} has ${v.turnPts} riding.` : ''}`;
    else if (!v.rolled) status = `Your turn${v.last && v.last.player !== me ? ` (${esc(v.last.player)} ${v.last.farkle ? 'farkled' : `banked ${v.last.banked}`})` : ''}. Roll six dice.`;
    else if (!pick.length) status = `Tap the scoring dice you want to set aside. This roll can score up to ${best}.`;
    else if (!keepPts) status = 'Every die you set aside has to score (1s, 5s, three of a kind or better).';
    else status = `Setting aside ${keepPts}: this turn is worth ${v.turnPts + keepPts}. Roll ${rollable ? `the other ${rollable}` : 'all six again (hot dice!)'}, or bank it.`;

    const lf = v.last && v.last.farkle && v.last.player !== me && !v.rolled;
    root.innerHTML = `<section class="fd fk">
      <header class="fc-top"><span class="fc-round">Farkle · first to ${v.target.toLocaleString()}${v.finalFrom ? ` · last turns (${esc(v.finalFrom)} passed it)` : ''}</span></header>
      ${K.scores(ctx, v, (p) => v.scores[p].toLocaleString())}
      ${v.kept.length ? `<div class="fk-kept"><small>Set aside</small>${v.kept.map((d) => K.die(d, 0, { small: true })).join('')}</div>` : ''}
      <div class="fd-dice">${v.rolled ? v.dice.map((d, i) => K.die(d, i, { button: myTurn, held: pick.includes(i) })).join('') : lf ? v.last.dice.map((d) => K.die(d, 0, { cls: 'fk-dead' })).join('') : Array.from({ length: 6 }, () => K.die(0, 0)).join('')}</div>
      ${v.turnPts ? `<p class="fk-pot">Riding this turn: <b>${v.turnPts}</b></p>` : ''}
      <p class="fc-status ${myTurn ? 'go' : ''}">${status}</p>
      ${active ? `<div class="fc-actions"><div class="group">
        ${!v.rolled ? `<button class="btn primary" data-act="roll" ${myTurn ? '' : 'disabled'}>Roll the dice</button>`
          : `<button class="btn primary" data-act="again" ${myTurn && keepPts ? '' : 'disabled'}>Keep and roll ${rollable || 6}</button><button class="btn" data-act="bank" ${myTurn && keepPts ? '' : 'disabled'}>Bank ${keepPts ? v.turnPts + keepPts : ''}</button>`}
      </div></div>` : K.backToGames}
      ${K.drawer(ctx, v, [
        'Roll six dice. Set aside at least one scoring die, then roll the rest or bank your points. Roll nothing that scores and you farkle: the turn\'s points are gone.',
        'Singles: 1 = 100, 5 = 50. Three of a kind = the number x 100 (three 1s = 1000). Four of a kind 1000, five 2000, six 3000.',
        'All six at once: a straight 1-6 = 1500, three pairs = 1500, four of a kind with a pair = 1500, two triples = 2500.',
        'Score with all six dice and you have hot dice: roll all six again and keep going.',
        `First past ${v.target.toLocaleString()} sets up one last turn for everyone else. High score wins.${v.rules.entry ? ' House rule: you need 500 in one turn to get on the board.' : ''}`,
      ])}
    </section>`;
    K.wire(root, g, ctx, 'fk');
    root.querySelector('.fk').addEventListener('click', (e) => {
      const d = e.target.closest('[data-die]');
      if (d && myTurn) { const i = Number(d.dataset.die); pick = pick.includes(i) ? pick.filter((x) => x !== i) : [...pick, i]; return ctx.redraw(); }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'roll') ctx.move({ type: 'roll' });
      else if (act === 'again' || act === 'bank') ctx.move({ type: 'keep', idx: pick, then: act === 'bank' ? 'bank' : 'roll' });
    });
  }
  GameUI.farkle = { render };
})();

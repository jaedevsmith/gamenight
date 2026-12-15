'use strict';
// Codenames Duet: the shared word grid, colored by your own key; give clues and guess for the other side.
(() => {
  const K = Kit;
  let clueWord = '';
  let clueCount = 1;

  function render(root, g, ctx) {
    const v = g.view;
    const { esc, me } = ctx;
    const other = v.players.find((p) => p !== me);
    const active = v.status === 'active';
    const giving = active && v.phase === 'clue' && v.giver === me;
    const guessing = active && v.phase === 'guess' && v.guesser === me;
    const myBy = new Set(v.bystanders[me] || []);
    const theirBy = new Set(v.bystanders[other] || []);

    const cell = (w, i) => {
      const role = v.key[i];
      const found = v.found[i];
      const cls = ['sd-c', `k-${role}`];
      if (found === 'g') cls.push('found');
      if (found === 'x') cls.push('boom');
      if (myBy.has(i)) cls.push('by-mine');
      if (theirBy.has(i)) cls.push('by-theirs');
      if (v.otherKey) cls.push(`o-${v.otherKey[i]}`);
      if (v.last && v.last.guess === i) cls.push('last');
      const can = guessing && found !== 'g' && !myBy.has(i);
      return `<${can ? 'button' : 'div'} class="${cls.join(' ')}" ${can ? `data-i="${i}"` : ''}><span>${esc(w)}</span>${theirBy.has(i) ? '<i class="tag them" title="A bystander for you">✕</i>' : ''}${myBy.has(i) ? '<i class="tag me" title="A bystander for them">✕</i>' : ''}</${can ? 'button' : 'div'}>`;
    };

    let status;
    if (!active) status = v.winners.length ? `You found all 15 agents with ${v.turnsLeft} turn${v.turnsLeft === 1 ? '' : 's'} to spare!` : v.found.includes('x') ? 'An assassin. The mission failed.' : `Out of turns. ${v.left} agents stayed hidden.`;
    else if (giving) status = `Your clue. The colors are your key: point ${esc(other)} at your green words, away from the black ones.`;
    else if (guessing) status = `${esc(other)} says <b>"${esc(v.clue.word)}", ${v.clue.count}</b>. Tap words. Green by ${esc(other)}'s key and you can keep going.${v.guesses ? ' Or stop.' : ''}`;
    else status = v.phase === 'clue' ? `Waiting on ${esc(other)} to give a clue.` : `${esc(other)} is guessing your clue "${esc(v.clue.word)}", ${v.clue.count}.`;

    root.innerHTML = `<section class="fc std sd">
      <header class="fc-top"><span class="fc-round">Codenames Duet · ${v.left} agents left</span><span>${v.turnsLeft} turn${v.turnsLeft === 1 ? '' : 's'} left</span></header>
      <p class="fc-status ${giving || guessing ? 'go' : ''}">${status}</p>
      <div class="sd-grid">${v.words.map(cell).join('')}</div>
      <p class="rk-hint">Colors show <b>your</b> key: green your agents, black your assassins, plain your bystanders. Dashed ✕ marks bystanders already touched.${v.otherKey ? ' Outlines show their key.' : ''}</p>
      ${giving ? `<form class="sd-clue"><input class="sd-word" maxlength="20" placeholder="One-word clue" value="${esc(clueWord)}" autocomplete="off" autocapitalize="none">
          <div class="stepper"><button type="button" data-n="-1" aria-label="Fewer">−</button><b>${clueCount}</b><button type="button" data-n="1" aria-label="More">+</button></div>
          <button class="btn primary">Give clue</button></form>` : ''}
      ${guessing && v.guesses ? '<div class="fc-actions"><div class="group"><button class="btn" data-act="stop">Stop guessing</button></div></div>' : ''}
      ${active ? '' : K.backToGames}
      ${v.clues.length ? `<p class="rk-hint">Clues so far: ${v.clues.map((c) => `${esc(c.by === me ? 'you' : c.by)} "${esc(c.word)}" ${c.count} (${c.hits} found)`).join(' · ')}</p>` : ''}
      ${K.drawer(ctx, v, [
        'A team game for the two of you. You each have a secret key for the same 25 words: 9 agents (green), 3 assassins (black), the rest bystanders.',
        'Your keys are different: 3 agents are on both, and some of your agents are the other person\'s assassins, so read the colors on your screen.',
        'Take turns giving one-word clues plus a number, pointing at your agents. The other person taps words: an agent keeps them going, a bystander ends the turn, an assassin ends the game.',
        'Find all 15 agents within 9 turns to win. When one of you has no agents left, the other gives every clue.',
      ])}
    </section>`;
    K.wire(root, g, ctx, 'sd');
    const form = root.querySelector('.sd-clue');
    if (form) {
      const inp = form.querySelector('.sd-word');
      inp.addEventListener('input', () => { clueWord = inp.value; });
      form.addEventListener('submit', (e) => { e.preventDefault(); const w = clueWord.trim(); if (!w) return ctx.toast('Type a clue.'); clueWord = ''; ctx.move({ type: 'clue', word: w, count: clueCount }); });
    }
    root.querySelector('.sd').addEventListener('click', (e) => {
      const n = e.target.closest('[data-n]');
      if (n) { clueCount = Math.max(0, Math.min(9, clueCount + Number(n.dataset.n))); return ctx.redraw(); }
      const c = e.target.closest('[data-i]');
      if (c) return ctx.move({ type: 'guess', index: Number(c.dataset.i) });
      if (e.target.closest('[data-act="stop"]')) ctx.move({ type: 'stop' });
    });
  }
  GameUI['spy-duo'] = { render };
})();

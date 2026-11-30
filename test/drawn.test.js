'use strict';
// The gold ring on just-drawn cards: only the drawer sees which cards are new, and it clears when their turn ends.
const assert = require('assert');
const G = require('../games');
const { playTurn } = require('../bots');

const P = ['Player1', 'Player2'];
const ids = (cards) => cards.map((c) => c.id);
const newIds = (before, after) => ids(after).filter((id) => !ids(before).includes(id));

function check(type, drawAction, endTurn) {
  for (let trial = 0; trial < 30; trial++) {
    const s = G[type].create(P);
    const p = G[type].currentPlayer(s);
    const other = P.find((x) => x !== p);
    const before = [...G[type].view(s, p).hand];
    let action = drawAction(s, p);
    if (!action) continue;
    G[type].move(s, p, action);
    const v = G[type].view(s, p);
    const fresh = newIds(before, v.hand);
    assert(fresh.length >= 1, `${type}: drew something`);
    assert.deepStrictEqual([...v.drawn].sort(), [...fresh].sort(), `${type}: drawn marks exactly the new cards`);
    assert.deepStrictEqual(G[type].view(s, other).drawn, [], `${type}: hidden from the other player`);
    if (endTurn) {
      endTurn(s, p);
      assert.deepStrictEqual(G[type].view(s, p).drawn, [], `${type}: cleared when the turn ends`);
    }
    return;
  }
  throw new Error(`${type}: never got to draw`);
}

const discardFirst = (type) => (s, p) => G[type].move(s, p, { type: 'discard', cardId: s.hands[p].find((c) => c.id !== s.tookDiscard).id });
check('five-crowns', () => ({ type: 'draw', from: 'deck' }), discardFirst('five-crowns'));
check('five-crowns', () => ({ type: 'draw', from: 'discard' }), discardFirst('five-crowns'));
check('phase-10', () => ({ type: 'draw', from: 'deck' }), discardFirst('phase-10'));
check('hand-and-foot', () => ({ type: 'draw' }), discardFirst('hand-and-foot'));
// Mexican Train: only when nothing fits.
check('mexican-train', (s, p) => {
  const e = 12 - s.round; // move every tile that would fit into the boneyard
  const fits = s.hands[p].filter((t) => t.a === e || t.b === e);
  s.hands[p] = s.hands[p].filter((t) => !fits.includes(t));
  s.boneyard.unshift(...fits);
  return { type: 'draw' };
}, null);

// Hand and Foot pickup: the cards taken from the pile are the new ones.
{
  const E = G['hand-and-foot'];
  let done = false;
  for (let trial = 0; trial < 400 && !done; trial++) {
    let s = E.create(P);
    // Let bots play until a pickup is possible for whoever's turn it is.
    for (let turn = 0; turn < 200 && s.status === 'active'; turn++) {
      const p = E.currentPlayer(s);
      const top = s.discard[s.discard.length - 1];
      if (s.step === 'draw' && s.opened[p] && top && s.discard.length > 2 && ![0, 2, 3].includes(top.r) && s.hands[p].filter((c) => c.r === top.r).length >= 2) {
        const before = [...s.hands[p]];
        try { E.move(s, p, { type: 'pickup' }); } catch { break; }
        const fresh = newIds(before, s.hands[p]).filter((id) => id !== top.id);
        if (s.inFoot[p] && !before.length) break;
        assert(fresh.length >= 1);
        assert.deepStrictEqual([...E.view(s, p).drawn].sort(), fresh.sort(), 'pickup marks the pile cards');
        done = true;
        break;
      }
      s = playTurn('hand-and-foot', E, s, p).state;
    }
  }
  assert(done, 'saw a pickup');
}
console.log('drawn-card ring tests passed');

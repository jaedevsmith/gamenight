'use strict';
// Gives a solo game a race mode: one player gets the solo game exactly as before (undo, hints, best
// times); two or more get the race version, where everyone plays the same deal or puzzle.
module.exports = function raceable(solo, race, type) {
  const pick = (s) => (s && s.race ? race : solo);
  return {
    ...solo, solo: false, minPlayers: 1, maxPlayers: 6, raceType: true,
    options: race.options && race.options.length ? (solo.options || []) : solo.options,
    create(players, opts = {}) { if (players.length > 1) { const s = race.create(players, opts); s.type = type; return s; } return solo.create(players, opts); },
    move: (s, p, a) => pick(s).move(s, p, a),
    view: (s, p) => { const v = pick(s).view(s, p); if (s.race) v.type = type; return v; },
    waitingOn: (s) => (s.race ? race.waitingOn(s) : solo.waitingOn ? solo.waitingOn(s) : [solo.currentPlayer(s)].filter(Boolean)),
    currentPlayer: (s) => pick(s).currentPlayer(s),
    summary: (s) => pick(s).summary(s),
    turnMessage: (s, p) => pick(s).turnMessage(s, p),
    finalScores: (s) => pick(s).finalScores(s),
    soloResult: solo.soloResult ? (s) => (s.race ? null : solo.soloResult(s)) : undefined,
  };
};

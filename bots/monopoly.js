'use strict';
// Claude for Monopoly.
//   Hard: buys almost everything it can afford while keeping a cash cushion, builds hard and fast on its sets, raises cash by selling buildings before mortgaging, judges trades by
//     what they do for sets, and offers cash for the last piece of a set now and then.
//   Medium: buys and builds with a smaller cushion, accepts trades that look fair.
//   Easy: buys on impulse, builds rarely, and turns down most trades.
const { GROUPS } = require('../games/monopoly');
const offered = new Map();
const RESERVE = { easy: 50, medium: 120, hard: 90 };

function propValue(v, i, owner) {
  const sq = v.board[i]; let val = sq.price || 0;
  if (sq.group) { const g = GROUPS[sq.group]; const mine = g.filter((k) => v.board[k].owner === owner || k === i).length; if (mine === g.length) val *= 2.5; else if (mine === g.length - 1) val *= 1.4; }
  if (sq.kind === 'rail') val *= 1 + 0.25 * v.board.filter((x) => x.kind === 'rail' && x.owner === owner).length;
  return val;
}
function raise(v, me, need) {
  if (v.canSell.length) return { type: 'sell', sq: v.canSell.sort((a, b) => v.board[b].houses - v.board[a].houses)[0] };
  const props = v.board.map((x, i) => i).filter((i) => v.board[i].owner === me && !v.board[i].mort && !(v.board[i].group && GROUPS[v.board[i].group].some((k) => v.board[k].houses)));
  if (props.length) return { type: 'mortgage', sq: props.sort((a, b) => propValue(v, a, me) - propValue(v, b, me))[0] };
  return { type: 'bankrupt' };
}
function choose(v, me, level) {
  if (v.turn !== me) return [];
  const pl = v.ps[me];
  if (v.phase === 'trade') {
    const t = v.trade; const gain = t.give.reduce((s, i) => s + propValue(v, i, me), 0) + t.cash; const loss = t.get.reduce((s, i) => s + propValue(v, i, me), 0) + t.ask;
    // What it hands the other player matters too: don't complete their set cheaply.
    const theirGain = t.get.reduce((s, i) => s + propValue(v, i, t.from), 0) - (level === 'hard' ? 0 : 1e9);
    const ok = level === 'easy' ? gain > loss * 1.6 : level === 'medium' ? gain >= loss * 1.05 : gain - loss >= Math.max(0, (theirGain - loss) * 0.5);
    return [{ type: 'answer', accept: ok }];
  }
  if (v.phase === 'debt') return [raise(v, me, v.debt.amount), { type: 'bankrupt' }];
  if (v.phase === 'buy') {
    const sq = v.board[pl.at]; const after = pl.cash - sq.price;
    const completes = sq.group && GROUPS[sq.group].every((k) => k === pl.at || v.board[k].owner === me);
    const buy = level === 'easy' ? Math.random() < 0.75 : after >= RESERVE[level] || completes || (level === 'hard' && after >= 0 && v.round < 8);
    return [{ type: buy ? 'buy' : 'pass' }, { type: 'pass' }];
  }
  if (v.phase === 'roll') {
    if (pl.jail) { const early = v.board.filter((x) => x.price && x.owner === null).length > 10; if (pl.free && (level !== 'hard' || early)) return [{ type: 'card-jail' }, { type: 'roll' }]; if ((level === 'hard' ? early : level === 'medium' && pl.cash > 500) && pl.cash >= 50) return [{ type: 'pay-jail' }, { type: 'roll' }]; }
    const um = v.board.map((x, i) => i).filter((i) => v.board[i].owner === me && v.board[i].mort);
    if (level !== 'easy' && um.length && pl.cash > Math.ceil(v.board[um[0]].price * 0.55) + RESERVE[level] * 3) return [{ type: 'unmortgage', sq: um[0] }, { type: 'roll' }];
    return [{ type: 'roll' }];
  }
  if (v.phase === 'post') {
    const cap = 5;
    const builds = v.canBuild.filter((i) => v.board[i].houses < cap || level !== 'hard' && v.board[i].houses < 5);
    if (builds.length && pl.cash - v.board[builds[0]].hc >= RESERVE[level] * (level === 'easy' ? 4 : 1.5) && !(level === 'easy' && Math.random() < 0.6)) return [{ type: 'build', sq: builds.sort((a, b) => v.board[b].price - v.board[a].price)[0] }, { type: 'end' }];
    if (level === 'hard' && builds.length === 0 && v.canBuild.length && pl.cash > 1200) return [{ type: 'build', sq: v.canBuild[0] }, { type: 'end' }];
    if (level === 'hard') {
      const key = `${me}:${v.round}`;
      if (!offered.has(key)) {
        offered.set(key, true); if (offered.size > 300) offered.clear();
        for (const [g, sqs] of Object.entries(GROUPS)) {
          const mine = sqs.filter((k) => v.board[k].owner === me); const missing = sqs.filter((k) => v.board[k].owner !== me);
          if (missing.length !== 1 || mine.length === 0) continue; const k = missing[0]; const o = v.board[k].owner;
          if (!o || o === me || v.ps[o].out || v.board[k].mort) continue;
          const theirSet = GROUPS[g].filter((x) => v.board[x].owner === o).length;
          if (theirSet > 1) continue;
          const cash = Math.round(v.board[k].price * 1.6); if (pl.cash - cash < RESERVE.hard) continue;
          return [{ type: 'offer', to: o, give: [], get: [k], cash, ask: 0 }, { type: 'end' }];
        }
      }
    }
    return [{ type: 'end' }];
  }
  return [{ type: 'end' }];
}
module.exports = { monopoly: { choose } };

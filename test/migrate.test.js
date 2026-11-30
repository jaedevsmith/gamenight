'use strict';
// Startup clean-up: the computer player's old name "Bot" becomes "Claude" in its games and results,
// a game of a removed type (Rummy) is dropped, and its finished result stays in the record.
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('../games');
const { playTurn } = require('../bots');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-mig-'));
  // An unfinished Five Crowns game against "Bot" where it's Bot's turn, after a few real moves.
  let state = G['five-crowns'].create(['Player1', 'Bot']);
  for (let i = 0; i < 6; i++) state = playTurn('five-crowns', G['five-crowns'], state, G['five-crowns'].currentPlayer(state)).state;
  if (G['five-crowns'].currentPlayer(state) === 'Player1') state = playTurn('five-crowns', G['five-crowns'], state, 'Player1', 'hard', 2).state;
  assert(state.log.some((l) => /^Bot /.test(l)));
  const games = {
    aaaaaaaaaaaa: { id: 'aaaaaaaaaaaa', type: 'five-crowns', version: 3, createdAt: 1, updatedAt: 2, bot: true, state },
    bbbbbbbbbbbb: { id: 'bbbbbbbbbbbb', type: 'rummy', version: 1, createdAt: 1, updatedAt: 2, state: { type: 'rummy', players: ['Player1', 'Player2'], status: 'active', winners: [] } },
  };
  const records = [
    { id: 'r1', type: 'five-dice', name: 'Five Dice', finishedAt: 5, players: ['Player1', 'Bot'], winners: ['Bot'], scores: { Player1: 180, Bot: 230 }, lowWins: false, bot: true },
    { id: 'r2', type: 'rummy', name: 'Rummy', finishedAt: 6, players: ['Player1', 'Player2'], winners: ['Player2'], scores: { Player1: 40, Player2: 104 }, lowWins: false },
  ];
  fs.writeFileSync(path.join(dir, 'games.json'), JSON.stringify(games));
  fs.writeFileSync(path.join(dir, 'records.json'), JSON.stringify(records));
  const env = { ...process.env, PORT: '18769', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', BOT_DELAY: '20' };
  for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) delete env[k];
  const srv = await new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const call = async (url) => (await fetch('http://127.0.0.1:18769' + url)).json();
  try {
    await new Promise((r) => setTimeout(r, 2600)); // the owed turn resumes 2 s after startup
    const list = await call('/api/games?player=Player1');
    assert.strictEqual(list.length, 1, 'the Rummy game is gone');
    assert.deepStrictEqual(list[0].players, ['Player1', 'Claude']);
    const { view } = await call('/api/games/aaaaaaaaaaaa?player=Player1');
    assert.strictEqual(view.handCounts.Bot, undefined);
    assert(view.handCounts.Claude > 0);
    assert(!JSON.stringify(view).includes('Bot'), 'no trace of the old name');
    assert.strictEqual(view.turn, 'Player1', 'Claude took the turn it owed');
    const rec = await call('/api/records?player=Player1');
    assert.strictEqual(rec.vs.Claude.overall.wins.Claude, 1, 'old result now against Claude');
    assert.strictEqual(rec.vs.Player2.overall.played, 1, 'finished Rummy result kept');
    const cfg = await call('/api/config');
    assert.strictEqual(cfg.bot, 'Claude');
    assert(!cfg.games.some((g) => g.type === 'rummy'));
    console.log('migration tests passed');
  } finally {
    srv.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });

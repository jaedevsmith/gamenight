'use strict';
// Bigger tables over HTTP (v29): several people and several Claudes at one game, partner seating,
// Claudes taking their turns one after another, alerts only to people, and team wins in the record.
const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const pushes = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { pushes.push({ url: req.url, title: req.headers.title, body: b }); res.end('{}'); }); });
  await new Promise((r) => fake.listen(0, r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-table-'));
  const env = { ...process.env, PORT: '18769', DATA_DIR: dir, PLAYERS: 'Player1,Player2', TRAIN_COLORS: 'Player1=blue,Player2=brown', BOT_DELAY: '15', NTFY_URL: `http://127.0.0.1:${fake.address().port}` };
  delete env.HTTP_PROXY; delete env.HTTPS_PROXY; delete env.http_proxy; delete env.https_proxy;
  const srv = await new Promise((resolve) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env }); p.stdout.on('data', () => resolve(p)); p.stderr.pipe(process.stderr); });
  const base = 'http://127.0.0.1:18769';
  const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    await call('POST', '/api/users', { player: 'Player1', name: 'Player4' });
    assert.strictEqual((await call('POST', '/api/users', { player: 'Player1', name: 'Claude 3' })).status, 400, 'Claude seat names are reserved');
    const cfg = (await call('GET', '/api/config')).body;
    assert.deepStrictEqual(cfg.bots.slice(0, 3), ['Claude', 'Claude 2', 'Claude 3']);
    const mt = cfg.games.find((g) => g.type === 'mexican-train');
    assert.deepStrictEqual([mt.min, mt.max], [2, 8]);
    assert.deepStrictEqual(cfg.games.find((g) => g.type === 'spades').teamSizes, [4]);

    // Too many or too few seats are refused with the game's range.
    let r = await call('POST', '/api/games', { type: 'rummikub', player: 'Player1', opponents: ['Player2', 'Player4'], claudes: 2 });
    assert.strictEqual(r.status, 400);
    assert.match(r.body.error, /2 to 4 players\. You picked 5/);
    r = await call('POST', '/api/games', { type: 'stratego', player: 'Player1', opponents: ['Player2'], claudes: 1 });
    assert.strictEqual(r.status, 400);
    r = await call('POST', '/api/games', { type: 'five-dice', player: 'Player1', opponents: ['Nobody'] });
    assert.strictEqual(r.status, 400);
    // The old single-opponent request still works.
    r = await call('POST', '/api/games', { type: 'five-dice', player: 'Player1', opponent: 'Player2' });
    assert.strictEqual(r.status, 200);

    // Spades for four: Player1 partners Player2 (seated across), against two Claudes.
    pushes.length = 0;
    r = await call('POST', '/api/games', { type: 'spades', player: 'Player1', opponents: ['Player2'], claudes: 2, partner: 'Player2', level: 'hard' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const sp = r.body.id;
    let g = (await call('GET', `/api/games/${sp}?player=Player1`)).body;
    assert.deepStrictEqual(g.view.teams[0], ['Player1', 'Player2']);
    assert.ok(g.view.teams[1].length === 2 && g.view.teams[1].every((p) => cfg.bots.includes(p)) && g.view.teams[1][0] !== g.view.teams[1][1], 'two differently named Claudes');
    assert.strictEqual(g.view.partner, 'Player2');
    await sleep(200);
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');
    assert.strictEqual(pushes.length, 0, 'no phone alerts are ever sent');

    // Player1 and Player2 play the lowest legal card every time; the Claudes answer by themselves.
    const R = require('../public/games/spades-rules');
    let moves = 0;
    for (let spins = 0; spins < 20000; spins++) {
      g = (await call('GET', `/api/games/${sp}?player=Player1`)).body;
      if (g.view.status === 'finished') break;
      const who = g.view.waitingOn.find((p) => p === 'Player1' || p === 'Player2');
      if (!who) { await sleep(10); continue; }
      const v = (await call('GET', `/api/games/${sp}?player=${who}`)).body.view;
      let action;
      if (v.phase === 'bid') action = { type: 'bid', bid: 3 };
      else {
        const led = v.trick.length ? v.trick[0].card.s : null;
        const legal = R.legal(v.hand, led, v.broken).sort((a, b) => a.r - b.r);
        action = { type: 'play', cardId: legal[0].id };
      }
      const m = await call('POST', `/api/games/${sp}/move`, { player: who, action });
      assert.strictEqual(m.status, 200, JSON.stringify(m.body));
      moves++;
    }
    assert.strictEqual(g.view.status, 'finished', 'four-handed Spades finished over HTTP');
    assert.strictEqual(g.view.winners.length, 2, 'a team wins');
    const list = (await call('GET', '/api/games?player=Player1')).body.find((x) => x.id === sp);
    assert.strictEqual(list.bot, true);
    assert.strictEqual(list.allBots, false, 'a table with another person still chimes');
    const rec = (await call('GET', '/api/records?player=Player1')).body;
    const res = rec.vs.Claude.recent.find((x) => x.id === sp);
    assert.ok(res && res.teams, 'the result keeps the teams');
    const p1Won = g.view.winners.includes('Player1');
    assert.strictEqual(rec.vs.Claude.overall.ties, 0, 'a team win is not a tie');
    assert.strictEqual(rec.vs.Claude.overall.wins[p1Won ? 'Player1' : 'Claude'], 1);
    assert.strictEqual(rec.standings.find((s) => s.name === 'Player1').played, 0, 'games with Claude stay out of the people standings');
    console.log(`  Spades x4 over HTTP: ${g.view.winners.join(' & ')} won after ${moves} human moves`);

    // Cribbage for four people, partner Player4: Player2's turn alerts go to Player2, Claude-free.
    r = await call('POST', '/api/games', { type: 'cribbage', player: 'Player1', opponents: ['Player2', 'Player4'], claudes: 1, partner: 'Player4' });
    g = (await call('GET', `/api/games/${r.body.id}?player=Player1`)).body;
    assert.deepStrictEqual(g.view.teams.find((t) => t.includes('Player1')), ['Player1', 'Player4']);
    assert.strictEqual(g.view.toss, 1);
    // Partner 'Claude' means the first Claude seat.
    r = await call('POST', '/api/games', { type: 'hand-and-foot', player: 'Player1', opponents: ['Player2'], claudes: 2, partner: 'Claude' });
    g = (await call('GET', `/api/games/${r.body.id}?player=Player1`)).body;
    const mine = g.view.teams.find((t) => t.includes('Player1'));
    assert.strictEqual(mine[0], 'Player1');
    assert.ok(cfg.bots.includes(mine[1]), 'partnered with a Claude');

    // Mexican Train for eight: seven Claudes in a row take their turns, then it's back to Player1.
    r = await call('POST', '/api/games', { type: 'mexican-train', player: 'Player1', claudes: 7, level: 'easy' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    const big = r.body.id;
    g = (await call('GET', `/api/games/${big}?player=Player1`)).body;
    assert.strictEqual(g.view.players.length, 8);
    assert.strictEqual(new Set(Object.values(g.trainColors)).size, 8, 'eight different train colors');
    for (const p of g.view.players) assert.strictEqual(g.view.handCounts[p], 10);
    for (let spins = 0; spins < 400 && g.view.turn !== 'Player1'; spins++) { await sleep(15); g = (await call('GET', `/api/games/${big}?player=Player1`)).body; }
    assert.strictEqual(g.view.turn, 'Player1', 'the Claudes all played up to Player1');
    const l2 = (await call('GET', '/api/games?player=Player1')).body.find((x) => x.id === big);
    assert.strictEqual(l2.allBots, true);
    console.log('ok table-http');
  } finally {
    srv.kill();
    fake.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });

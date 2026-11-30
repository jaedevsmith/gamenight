'use strict';
// Office Trivia: question picking, hidden answers, scoring, bonus and streak bucks, Dundies, cast
// names for Claude seats, and bots that get better with the level.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../games/office-trivia');
const { BANK } = require('../games/office-trivia-questions');
const Bots = require('../bots');

const P = ['Player1', 'Player2', 'Player4'];
const answerOf = (s) => s.questions[s.index].answer;
const wrongOf = (s) => (answerOf(s) + 1) % 4;

test('the bank is well formed', () => {
  assert.ok(BANK.length >= 350, `only ${BANK.length} questions`);
  assert.strictEqual(new Set(BANK.map((x) => x.q)).size, BANK.length, 'duplicate question');
  for (const x of BANK) {
    assert.ok([1, 2, 3, 4].includes(x.diff), x.q);
    assert.strictEqual(new Set(x.a).size, 4, x.q);
    assert.ok(x.cat && x.q.length > 10, x.q);
  }
  // Every difficulty can fill even the longest game from its own tiers.
  for (const d of T.DIFFICULTIES) for (const tier of [1, 2, 3, 4]) {
    const need = Math.ceil(50 * T.MIX[d][tier]) + 1;
    assert.ok(BANK.filter((x) => x.diff === tier).length >= need, `${d}: tier ${tier} too small`);
  }
});

test('game length comes from the picker, defaulting to 20', () => {
  for (const n of T.LENGTHS) {
    const s = T.create(P, { rules: { length: n } });
    assert.strictEqual(s.questions.length, n);
    assert.strictEqual(new Set(s.questions.map((q) => q.q)).size, n, 'no repeats in a game');
  }
  assert.strictEqual(T.create(P).questions.length, 20);
  assert.strictEqual(T.create(P, { rules: { length: 7 } }).questions.length, 20);
  assert.throws(() => T.create(['Player1']), /2 to 8/);
  assert.deepStrictEqual(T.options.find((o) => o.id === 'length').choices, [10, 20, 30, 50]);
  assert.deepStrictEqual(T.options.find((o) => o.id === 'difficulty').choices, ['Easy', 'Medium', 'Hard', 'Superfan']);
});

test('difficulty sets the mix of questions', () => {
  const avg = {};
  for (const d of T.DIFFICULTIES) {
    let sum = 0;
    for (let i = 0; i < 20; i++) {
      const s = T.create(P, { rules: { length: 50, difficulty: d } });
      assert.strictEqual(s.questions.length, 50);
      assert.strictEqual(new Set(s.questions.map((q) => q.q)).size, 50);
      assert.strictEqual(T.view(s, 'Player1').difficulty, d);
      sum += s.questions.reduce((a, q) => a + q.diff, 0) / 50;
      if (d === 'Superfan') assert.ok(s.questions.every((q) => q.diff >= 3), 'Superfan is deep cuts only');
      if (d === 'Easy') assert.ok(s.questions.every((q) => q.diff <= 3), 'Easy has no superfan questions');
    }
    avg[d] = sum / 20;
  }
  assert.ok(avg.Easy < avg.Medium && avg.Medium < avg.Hard && avg.Hard < avg.Superfan, JSON.stringify(avg));
  assert.strictEqual(T.create(P).difficulty, 'Medium');
  assert.strictEqual(T.create(P, { rules: { difficulty: 'Impossible' } }).difficulty, 'Medium');
});

test('questions ramp up and every game has a bonus question', () => {
  let early = 0;
  let late = 0;
  for (let i = 0; i < 40; i++) {
    const s = T.create(P, { rules: { length: 30 } });
    early += s.questions.slice(0, 10).reduce((a, q) => a + q.diff, 0);
    late += s.questions.slice(-10).reduce((a, q) => a + q.diff, 0);
    assert.ok(s.bonus.some(Boolean));
    assert.strictEqual(s.bonus[0], false);
    for (const q of s.questions) assert.ok(q.answer >= 0 && q.answer < 4 && q.choices.length === 4);
  }
  assert.ok(late > early, 'later questions should be harder');
});

test('nobody can see the answer or anyone else\'s pick until the question closes', () => {
  const s = T.create(P, { rules: { length: 10 } });
  T.move(s, 'Player1', { type: 'answer', choice: 2 });
  const v = T.view(s, 'Player2');
  assert.strictEqual(v.question.answer, undefined);
  assert.ok(!JSON.stringify(v.question).includes('"answer"'));
  assert.strictEqual(v.mine, null);
  assert.deepStrictEqual(v.locked, { Player1: true, Player2: false, Player4: false });
  assert.strictEqual(T.view(s, 'Player1').mine, 2);
  assert.ok(!JSON.stringify(v).includes('"answers"'), 'no picks leak before the reveal');
  assert.deepStrictEqual(v.waitingOn, ['Player2', 'Player4']);
  assert.strictEqual(v.last, undefined);
});

test('locking in, the reveal, and Schrute Bucks', () => {
  const s = T.create(P, { rules: { length: 10 } });
  s.bonus = s.bonus.map(() => false);
  s.questions.forEach((q) => { q.diff = 2; });
  assert.throws(() => T.move(s, 'Player1', { type: 'answer', choice: 9 }), /Pick one/);
  assert.throws(() => T.move(s, 'Nobody', { type: 'answer', choice: 0 }), /not at this table/);
  T.move(s, 'Player1', { type: 'answer', choice: answerOf(s) });
  assert.throws(() => T.move(s, 'Player1', { type: 'answer', choice: 0 }), /already locked in/);
  T.move(s, 'Player2', { type: 'answer', choice: wrongOf(s) });
  assert.strictEqual(s.index, 0, 'still waiting on Player4');
  T.move(s, 'Player4', { type: 'answer', choice: answerOf(s) });
  assert.strictEqual(s.index, 1);
  const v = T.view(s, 'Player2');
  assert.deepStrictEqual(v.last.right, ['Player1', 'Player4']);
  assert.strictEqual(v.last.answers.Player2, (v.last.answer + 1) % 4);
  assert.deepStrictEqual(v.scores, { Player1: 200, Player2: 0, Player4: 200 });
  assert.deepStrictEqual(v.waitingOn, P);

  // Player1 keeps it up: right answers 2 and 3 in a row, so the third pays the streak bonus.
  for (let k = 0; k < 2; k++) for (const p of P) T.move(s, p, { type: 'answer', choice: p === 'Player1' ? answerOf(s) : wrongOf(s) });
  assert.strictEqual(s.scores.Player1, 200 + 200 + 200 + T.STREAK_BONUS);
  assert.strictEqual(s.streak.Player1, 3);
  assert.strictEqual(s.streak.Player4, 0);

  // A bonus question pays double.
  s.bonus[s.index] = true;
  const before = s.scores.Player2;
  for (const p of P) T.move(s, p, { type: 'answer', choice: p === 'Player2' ? answerOf(s) : wrongOf(s) });
  assert.strictEqual(s.scores.Player2 - before, 400);
});

test('the game ends after the last question with a winner and a Dundie for everyone', () => {
  const s = T.create(P, { rules: { length: 10 } });
  while (s.status === 'active') for (const p of P) T.move(s, p, { type: 'answer', choice: p === 'Player2' ? answerOf(s) : wrongOf(s) });
  assert.deepStrictEqual(s.winners, ['Player2']);
  assert.strictEqual(s.dundies.Player2.title, 'Hottest in the Office');
  for (const p of P) assert.ok(s.dundies[p] && s.dundies[p].title, `${p} got no Dundie`);
  assert.strictEqual(s.dundies.Player1.title, 'Whitest Sneakers');
  assert.strictEqual(s.dundies.Player4.title, 'Whitest Sneakers', 'tied for last');
  assert.throws(() => T.move(s, 'Player1', { type: 'answer', choice: 0 }), /over/);
  const v = T.view(s, 'Player1');
  assert.strictEqual(v.question, null);
  assert.strictEqual(v.last.n, 9);
  assert.deepStrictEqual(T.finalScores(s).scores, s.scores);
  assert.match(T.summary(s), /Player2 won/);
});

test('a tie at the top shares the win', () => {
  const s = T.create(['A', 'B'], { rules: { length: 10 } });
  while (s.status === 'active') for (const p of ['A', 'B']) T.move(s, p, { type: 'answer', choice: answerOf(s) });
  assert.deepStrictEqual(s.winners, ['A', 'B']);
  assert.strictEqual(s.dundies.A.title, 'Hottest in the Office');
  assert.strictEqual(s.dundies.B.title, 'Hottest in the Office');
});

test('Claude seats are shown under character names, everyone else keeps theirs', () => {
  const s = T.create(['Player1', 'Claude', 'Claude 2', 'Claude 3'], { bots: ['Claude', 'Claude 2', 'Claude 3'] });
  assert.deepStrictEqual(Object.keys(s.cast), ['Claude', 'Claude 2', 'Claude 3']);
  assert.strictEqual(new Set(Object.values(s.cast)).size, 3);
  for (const name of Object.values(s.cast)) assert.ok(T.CAST.includes(name));
  assert.ok(!('Player1' in s.cast));
  assert.ok(T.summary(s).includes(s.cast.Claude));
  assert.ok(!T.summary(s).includes('Claude 2 '));
  assert.deepStrictEqual(T.create(['A', 'B']).cast, {});
});

test('bots finish games at every level, and hard beats easy over time', () => {
  const avg = {};
  for (const level of Bots.LEVELS) {
    let total = 0;
    const runs = 40;
    for (let r = 0; r < runs; r++) {
      let s = T.create(['Claude', 'Claude 2'], { rules: { length: 20 }, bots: ['Claude', 'Claude 2'] });
      let guard = 0;
      while (s.status === 'active') {
        for (const seat of Bots.waitingOn(T, s)) {
          const res = Bots.playTurn('office-trivia', T, s, seat, level);
          assert.strictEqual(res.error, null);
          assert.ok(res.steps >= 1, 'the bot answered');
          s = res.state;
          if (s.status !== 'active') break;
        }
        assert.ok(++guard < 100);
      }
      total += s.scores.Claude;
    }
    avg[level] = total / runs;
  }
  assert.ok(avg.hard > avg.medium && avg.medium > avg.easy, JSON.stringify(avg));
});

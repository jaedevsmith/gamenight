'use strict';
// The Game of Life, 2-6 players. Spin 1-10 and drive along the road of life: choose college or a career,
// collect paydays, get married, buy a house, have kids, and retire. Whoever retires richest wins.
// Money is in thousands. Run short and the bank lends you 50 at a time (repay 60 each at the end).
const crypto = require('crypto');
const ri = (n) => crypto.randomInt(n);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const JOBS = [['Mechanic', 50], ['Police Officer', 60], ['Hairstylist', 40], ['Salesperson', 50], ['Entertainer', 60], ['Athlete', 70], ['Chef', 50]];
const DEGREE_JOBS = [['Doctor', 110], ['Lawyer', 90], ['Engineer', 80], ['Teacher', 50], ['Accountant', 70], ['Veterinarian', 90], ['Computer Programmer', 90]];
const HOUSES = [['Cozy Condo', 100], ['Starter Home', 120], ['Split-Level', 160], ['Farmhouse', 200], ['Beach House', 280], ['Victorian', 240], ['Log Cabin', 140], ['Mansion', 400]];

// The road. Each space: [kind, value, text]. 'stop' spaces halt you even if your spin is bigger.
const COLLEGE = [['lose', 0, 'Off to college — 100 in student loans'], ['gain', 10, 'Part-time job: +10'], ['lose', 5, 'Buy textbooks: −5'], ['gain', 20, 'Win a scholarship: +20'], ['lose', 10, 'Spring break: −10'], ['gain', 0, 'Study hard'], ['stop', 'graduate', 'Graduation! Pick a career']];
const CAREER = [['stop', 'job', 'Start your career'], ['gain', 10, 'Signing bonus: +10'], ['lose', 5, 'New work clothes: −5']];
const ROAD = [
  ['payday'], ['gain', 20, 'Win a talent show: +20'], ['lose', 10, 'Car repairs: −10'], ['payday'], ['gain', 10, 'Find a wallet... return it, reward +10'], ['lose', 20, 'Ski trip: −20'],
  ['stop', 'marry', 'Get married! Everyone sends a gift'], ['gain', 10, 'Honeymoon in Hawaii... wedding gifts +10'], ['baby', 1, 'Baby girl!'], ['payday'], ['lose', 15, 'Adopt a pet: −15'],
  ['gain', 30, 'Win a cooking contest: +30'], ['baby', 1, 'Baby boy!'], ['stop', 'house', 'Buy a house'], ['payday'], ['lose', 20, 'Flood damage: −20'], ['raise', 10, 'Promotion: salary +10'],
  ['baby', 2, 'Twins!'], ['gain', 20, 'Write a bestseller: +20'], ['payday'], ['lose', 30, 'Family vacation: −30'], ['gain', 15, 'Sell your old car: +15'], ['baby', 1, 'Adopt a baby!'],
  ['payday'], ['lose', 25, 'Kitchen remodel: −25'], ['gain', 40, 'Invention takes off: +40'], ['raise', 10, 'Big promotion: salary +10'], ['payday'], ['lose', 10, 'Charity run: −10'],
  ['gain', 25, 'Win the lottery (small one): +25'], ['baby', 1, 'Another baby!'], ['payday'], ['lose', 40, 'Midlife crisis sports car: −40'], ['gain', 30, 'Stock market rally: +30'],
  ['payday'], ['lose', 20, 'Tax audit: −20'], ['gain', 50, 'Your art sells at auction: +50'], ['payday'], ['lose', 15, 'Hot tub: −15'], ['gain', 20, 'Grandkids visit... with gifts? +20'],
  ['payday'], ['lose', 25, 'Roof replacement: −25'], ['gain', 35, 'Consulting gig: +35'], ['raise', 10, 'Corner office: salary +10'], ['lose', 15, 'Family reunion: −15'],
  ['payday'], ['gain', 20, 'Win a fishing tournament: +20'], ['lose', 35, 'Boat payment: −35'], ['baby', 1, 'Surprise! A baby'], ['gain', 25, 'Garage sale treasure: +25'],
  ['payday'], ['lose', 20, 'Volunteer abroad: −20'], ['gain', 45, 'Startup buyout: +45'], ['lose', 10, 'Concert tickets: −10'], ['payday'], ['gain', 15, 'Prize-winning garden: +15'],
  ['payday'], ['lose', 30, 'Pay for kids\' college: −30'], ['gain', 40, 'Retirement party: +40'], ['payday'], ['stop', 'retire', 'Retire!'],
];
const spin = () => 1 + ri(10);

function create(players) {
  if (players.length < 2 || players.length > 6) throw new Error('The Game of Life is for 2 to 6 players.');
  const ps = Object.fromEntries(players.map((p) => [p, { cash: 10, loans: 0, job: null, salary: 0, path: null, at: -1, married: false, kids: 0, house: null, retired: false, place: null }]));
  return { type: 'game-of-life', players: [...players], ps, turn: 0, phase: 'path', offer: null, lastSpin: null, retiredOrder: [], status: 'active', winners: [], moveNo: 0, log: [`${players[0]} goes first. Everyone starts with 10.`] };
}
const current = (s) => s.players[s.turn];
const currentPlayer = (s) => (s.status === 'active' ? current(s) : null);
const track = (pl) => (pl.path === 'college' ? COLLEGE : pl.path === 'career' ? CAREER : ROAD);
function pay(s, p, amt, why) { const pl = s.ps[p]; pl.cash += amt; while (pl.cash < 0) { pl.cash += 50; pl.loans++; } if (why) s.log.push(`${p}: ${why}`); }
function next(s) {
  if (s.players.every((p) => s.ps[p].retired)) return finish(s);
  do { s.turn = (s.turn + 1) % s.players.length; } while (s.ps[current(s)].retired);
  s.phase = s.ps[current(s)].path === null ? 'path' : 'spin'; s.offer = null;
}
function finish(s) {
  s.status = 'finished';
  for (const p of s.players) { const pl = s.ps[p]; pl.final = worth(pl); }
  const best = Math.max(...s.players.map((p) => s.ps[p].final)); s.winners = s.players.filter((p) => s.ps[p].final === best);
  s.log.push(`${s.winners.join(' and ')} retire${s.winners.length > 1 ? '' : 's'} richest, with ${best}.`);
}
function worth(pl) { return pl.cash - pl.loans * 60 + (pl.house ? pl.house.sale || pl.house.price : 0) + pl.kids * 50 + (pl.place ? [100, 60, 40, 20, 0, 0][pl.place - 1] : 0); }
function land(s, p) {
  const pl = s.ps[p]; const sp = track(pl)[pl.at];
  const [kind, v, text] = sp;
  if (kind === 'payday') return pay(s, p, pl.salary, `Payday: +${pl.salary}`);
  if (kind === 'gain') return pay(s, p, v, text);
  if (kind === 'lose') return pay(s, p, -v, text);
  if (kind === 'raise') { pl.salary += v; s.log.push(`${p}: ${text}`); return; }
  if (kind === 'baby') { if (pl.married) { pl.kids += v; s.log.push(`${p}: ${text}`); } return; }
  return null;
}
function stopAt(s, p, what) {
  const pl = s.ps[p];
  if (what === 'graduate' || what === 'job') {
    const pool = shuffle((what === 'graduate' ? DEGREE_JOBS : JOBS).slice()).slice(0, 3);
    s.phase = 'career'; s.offer = pool.map(([job, salary]) => ({ job, salary })); return true;
  }
  if (what === 'marry') { pl.married = true; for (const q of s.players) if (q !== p) { pay(s, q, -10); pay(s, p, 10); } s.log.push(`${p} gets married! Everyone chips in 10.`); return false; }
  if (what === 'house') { s.phase = 'house'; s.offer = shuffle(HOUSES.slice()).slice(0, 2).map(([name, price]) => ({ name, price })); return true; }
  if (what === 'retire') {
    pl.retired = true; pl.place = s.retiredOrder.length + 1; s.retiredOrder.push(p);
    if (pl.house) { const r = spin(); pl.house.sale = Math.round(pl.house.price * (0.7 + r * 0.08)); s.log.push(`${p} retires (${['1st', '2nd', '3rd', '4th', '5th', '6th'][pl.place - 1]}) and sells the ${pl.house.name} for ${pl.house.sale}.`); }
    else s.log.push(`${p} retires, ${['1st', '2nd', '3rd', '4th', '5th', '6th'][pl.place - 1]}.`);
    return false;
  }
  return false;
}
function move(s, p, a) {
  if (s.status !== 'active') throw new Error('This game is over.');
  if (p !== current(s)) throw new Error(`It's ${current(s)}'s turn.`);
  const pl = s.ps[p]; s.moveNo++;
  if (s.phase === 'path') {
    if (a.type !== 'path' || !['college', 'career'].includes(a.path)) throw new Error('College or straight to a career?');
    pl.path = a.path; pl.at = -1; if (a.path === 'college') { pl.loans += 2; s.log.push(`${p} heads to college (100 in loans).`); } else s.log.push(`${p} goes straight to work.`);
    s.phase = 'spin'; return;
  }
  if (s.phase === 'career') {
    const o = s.offer[Number(a.pick)]; if (a.type !== 'career' || !o) throw new Error('Pick a career.');
    pl.job = o.job; pl.salary = o.salary; s.log.push(`${p} becomes a ${o.job} (salary ${o.salary}).`);
    if (pl.path !== null && track(pl) !== ROAD && pl.at === track(pl).length - 1) { pl.path = 'road'; pl.at = -1; }
    s.phase = 'spin'; return next(s);
  }
  if (s.phase === 'house') {
    if (a.type !== 'house') throw new Error('Buy a house or pass.');
    if (a.pick !== null && a.pick !== undefined) { const o = s.offer[Number(a.pick)]; if (!o) throw new Error('Pick a house.'); pl.house = { ...o }; pay(s, p, -o.price, `buys the ${o.name} for ${o.price}.`); }
    else s.log.push(`${p} keeps renting.`);
    return next(s);
  }
  if (a.type !== 'spin') throw new Error('Spin!');
  const r = spin(); s.lastSpin = { by: p, n: r };
  for (let k = 0; k < r; k++) {
    const t = track(pl);
    if (pl.at === t.length - 1) { pl.path = 'road'; pl.at = -1; }
    pl.at++;
    const sp = track(pl)[pl.at];
    if (sp[0] === 'payday' && k < r - 1) pay(s, p, pl.salary); // passing a payday still pays
    if (sp[0] === 'stop') {
      s.log.push(`${p} spins ${r}: ${sp[2]}.`);
      if (stopAt(s, p, sp[1])) return; // waiting on a choice
      if (sp[1] === 'retire') return next(s);
      if (sp[1] === 'job') return; // unreachable (job uses the career phase)
      break;
    }
    if (k === r - 1) { s.log.push(`${p} spins ${r}.`); land(s, p); }
  }
  if (pl.path !== 'road' && pl.at === track(pl).length - 1 && track(pl)[pl.at][0] !== 'stop') { pl.path = 'road'; pl.at = -1; }
  return next(s);
}
function view(s, p) {
  return {
    type: 'game-of-life', players: s.players, turn: currentPlayer(s), phase: s.phase, offer: s.offer, lastSpin: s.lastSpin, status: s.status, winners: s.winners, moveNo: s.moveNo,
    ps: Object.fromEntries(s.players.map((q) => { const pl = s.ps[q]; const t = track(pl); return [q, { ...pl, where: pl.at >= 0 ? t[pl.at][2] || (t[pl.at][0] === 'payday' ? 'Payday' : '') : 'Start', progress: pl.path === 'road' || pl.path === 'retired' ? pl.at + (pl.retired ? 1 : 0) : -1, roadLen: ROAD.length, worth: worth(pl) }]; })),
    road: ROAD.map((x) => x[0]), log: s.log.slice(-10),
  };
}
module.exports = {
  name: 'The Game of Life', minPlayers: 2, maxPlayers: 6, create, move, view, currentPlayer,
  summary: (s) => (s.status === 'finished' ? `${s.winners.join(' and ')} retired richest.` : `${current(s)}'s spin.`),
  turnMessage: () => 'Your spin in The Game of Life.',
  finalScores: (s) => ({ scores: Object.fromEntries(s.players.map((q) => [q, s.ps[q].final ?? worth(s.ps[q])])), lowWins: false }),
  JOBS, DEGREE_JOBS, HOUSES,
};

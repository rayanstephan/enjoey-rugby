// Plays many whole matches and checks every step. Run: node tests/soak.test.js [matches per line, default 10]
import { newMatch, playMatch, idlePlayer, randomPlayer, randomPlayers, runnerPlayer, keenPlayer } from './helpers.js';

const N = +(process.argv[2] ?? 10), t0 = Date.now(), all = {}, few = Math.max(2, Math.round(N / 3));
let failed = 0, played = 0;
const COLS = { tries: 'try', con: 'g_conversion_true', miss: 'g_conversion_false', pgoal: 'g_penalty_true', fg: 'g_field_true', pens: 'penalty', scrum: 'scrum', six: 'sixagain', hand: 'handover', kicks: null, tackle: 'tackle', missed: 'miss', break: 'linebreak', err: null, touch: 'touch', '40/20': '4020', twenty: 'twenty', drop: 'dropout', held: 'heldup' };

function run(o, make, count, tag) {
  const T = {}, s = { a: 0, b: 0, ta: 0, tb: 0, sets: 0, kicks: 0, err: 0, min: 0, n: 0 };
  for (let k = 1; k <= count; k++) {
    const seed = k * 31 + o.format * 7 + (o.rules === 'full' ? 3 : 0) + tag.length * 101, m = newMatch({ ...o, seed, weather: k % 5 === 0 ? 'rain' : 'fine', humans: make ? (o.humans ?? [{ team: 0 }]) : [] }); for (const p of m.players) if (p.star) p.size = [1, 0.6, 1.55, 3.1][k % 4]; // Big Back Mode too
    played++;
    try {
      const n = playMatch(m, make?.(seed));
      for (const q in n) { T[q] = (T[q] ?? 0) + n[q]; all[q] = (all[q] ?? 0) + n[q]; }
      s.n++; s.a += m.score[0]; s.b += m.score[1]; s.ta += m.stats[0].tries; s.tb += m.stats[1].tries; s.min += n.ticks / 3600;
      for (const q of m.stats) { s.sets += q.sets; s.kicks += q.kicks; s.err += q.errors; }
    } catch (e) { failed++; console.log(`FAIL seed ${seed} ${tag}: ${e.message}`); if (failed > 8) process.exit(1); }
  }
  return { T, s };
}
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');
const head = () => console.log('per match'.padEnd(26) + 'score'.padEnd(12) + Object.keys(COLS).map((c) => c.padStart(6)).join('') + '  tk/set  min');
function row(tag, { T, s }) {
  const v = Object.entries(COLS).map(([c, k]) => (c === 'kicks' ? s.kicks : c === 'err' ? s.err : T[k] ?? 0) / s.n);
  console.log(tag.padEnd(26) + `${f1(s.a / s.n)}-${f1(s.b / s.n)}`.padEnd(12) + v.map((q) => f1(q).padStart(6)).join('') + f1((T.tackle ?? 0) / s.sets).padStart(8) + f1(s.min / s.n).padStart(5));
}
const need = (ok, why) => { if (!ok) { failed++; console.log('FAIL ' + why); } };

const combos = []; for (const format of [7, 9, 13]) for (const rules of ['arcade', 'full']) for (const difficulty of ['easy', 'medium', 'hard']) combos.push({ format, rules, difficulty });

console.log(`Computer v computer, 2 x 120 s, ${N} matches a line`); head();
for (const o of combos) {
  const tag = `${o.format} ${o.rules} ${o.difficulty}`, r = run({ ...o, half: 120 }, null, N, tag); row(tag, r);
  if (o.format === 13 && o.difficulty === 'medium' && N >= 10) { const t = (r.s.ta + r.s.tb) / 2 / r.s.n; need(t >= 1.6 && t <= 6, `${tag}: ${t.toFixed(1)} tries a side`); }
}
for (const [name, make] of [['no input', idlePlayer], ['random input', randomPlayer], ['a keen beginner', keenPlayer]]) {
  console.log(`\nA person on team 0, ${name}, 2 x 60 s, ${few} matches a line`); head();
  for (const o of combos) { const tag = `${o.format} ${o.rules} ${o.difficulty}`; row(tag, run({ ...o, half: 60 }, make, few, tag + name)); }
}
// Two people on one screen, each with random buttons (plays, dummies, cut-out passes included): one a side, and both on one side.
for (const [name, humans] of [['one a side', [{ team: 0 }, { team: 1 }]], ['together', [{ team: 0 }, { team: 0 }]]]) {
  console.log(`\nTwo people (${name}), random input for each, 2 x 60 s, ${few} matches a line`); head();
  for (const o of combos) { const tag = `${o.format} ${o.rules} ${o.difficulty}`; row(`${tag} ${name}`, run({ ...o, half: 60, humans }, randomPlayers, few, tag + name)); }
}
console.log(`\nOn easy, 2 x 120 s, ${N} matches a line: a child who only runs forward, and one who does nothing`); head();
for (const [name, make, limit] of [['runs', runnerPlayer, 2], ['nothing', idlePlayer, 3]]) {
  let lost = 0, n = 0;
  for (const o of combos.filter((c) => c.difficulty === 'easy')) { const r = run({ ...o, half: 120 }, make, N, name); row(`${o.format} ${o.rules} ${name}`, r); lost += r.s.tb - r.s.ta; n += r.s.n; }
  console.log(`  ${name}: behind by ${(lost / n).toFixed(2)} tries on average`);
  need(lost / n <= limit, `${name} on easy loses by ${(lost / n).toFixed(1)} tries`);
}
// Every kind of restart and decision should turn up somewhere.
for (const e of ['kickoff', 'scrum', 'penalty', 'sixagain', 'handover', 'knockon', 'forward', 'heldup', 'sinbin', 'back', 'golden', 'intercept', 'loose', 'fire', 'siren', 'post', 'twenty', 'dropout', 'carried', 'full', 'kick', '4020', '2040', 'g_conversion_true', 'g_conversion_false', 'g_penalty_true', 'g_field_true', 'g_field_false', 'p_high', 'p_offside', 'p_ruck', 'k_punt', 'k_grubber', 'k_bomb', 'k_drop', 'k_place']) need(N < 8 || all[e] > 0, `never saw ${e}`);
console.log('\nAll events:', Object.entries(all).filter(([k]) => k !== 'ticks').sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(`\n${played} matches, ${failed} failures, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exitCode = failed ? 1 : 0;

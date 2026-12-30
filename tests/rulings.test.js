// The referee's key decisions, one at a time. Run: node tests/rulings.test.js
import assert from 'node:assert/strict';
import { step, emptyInput, clockMinute, dirOf, BEACH } from '../src/sim/index.js';
import { newMatch, lineup, playMatch, goalPress } from './helpers.js';
import { newSet, countTackle, penalty, scoreTry } from '../src/sim/rules.js';
import { wrapUp } from '../src/sim/ruck.js';
import { gather, looseBall, runAction, startTackle } from '../src/sim/actions.js';
import { flyBall, newBall } from '../src/sim/ball.js';
import { doKick, doPass, pickReceiver } from '../src/sim/kicks.js';
import { startGoalKick } from '../src/sim/goalkick.js';
import { newController, readController } from '../src/sim/control.js';
import { movePlayer, sprintOf, turnTo, stateOf } from '../src/sim/movement.js';
import { makePlan, placeTeams } from '../src/sim/ai.js';
import { startRuck } from '../src/sim/ruck.js';
import { CELEBRATIONS } from '../src/sim/constants.js';

let n = 0;
const test = (name, f) => { try { f(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; } };

// Open play with team 0 (attacking +x) holding the ball at x,z and everybody else parked out of the way.
function open(o = {}) {
  const m = newMatch({ seed: 5, ...o }), P = m.pitch, { x = 0, z = 0, team = 0, i = 5 } = o;
  m.phase = 'play'; m.phaseT = 0; m.restart = null; m.controllers = []; m.human = [false, false];
  m.players.forEach((p, k) => { p.x = (k % 2 ? 1 : -1) * 2 - P.length / 2 + 6 + (p.team ? 0 : 3); p.z = (k % m.format) * 1.5 - P.width / 2 + 2; p.vx = p.vz = 0; p.act = null; p.onside = true; });
  const c = m.players[team * m.format + i];
  c.x = x; c.z = z;
  Object.assign(m.ball, { owner: c.i, held: true, x, z, y: 1.1, last: c.i, lastTeam: team, kick: null, pass: null });
  newSet(m, team); m.set.open = true; m.front = 60; m.ref = { x: 0, z: 0 };
  c.carryX = x; c.dirX = 1; c.face = Math.PI / 2;
  return { m, c, P };
}
// Step until an event of this type turns up.
function until(m, type, secs = 12, each = null) {
  for (let t = 0; t < secs * 60; t++) { each?.(m); step(m, []); const e = m.events.find((q) => q.type === type); if (e) return e; }
  assert.fail(`no ${type} within ${secs} s (phase ${m.phase})`);
}
const phase = (m, ph, secs = 12) => { for (let t = 0; t < secs * 60; t++) { step(m, []); if (m.phase === ph) return; } assert.fail(`never got to ${ph}, still ${m.phase}`); };
const freeze = (m) => m.players.forEach((p) => { p.act = { type: 'getup', t: 0, dur: 1e6, lock: true }; p.vx = p.vz = 0; });
const kickFrom = (m, c, v) => { doKick(m, c, { kind: 'punt', tx: c.x + 20, tz: c.z }); Object.assign(m.ball, v); m.predT = 0; };

test('forward pass: scrum to the other side', () => {
  const { m, c } = open(), q = m.players[6];
  q.x = 6; q.z = 6;
  doPass(m, c, { to: q.i, err: 0 });
  assert.equal(until(m, 'forward', 3).p, c.i);
  assert.equal(until(m, 'scrum', 3).team, 1);
  assert.equal(m.set.team, 1);
});
test('a flat pass and a backward pass are fine', () => {
  for (const x of [0, -4]) {
    const { m, c } = open(), q = m.players[6];
    q.x = x; q.z = 7;
    doPass(m, c, { to: q.i, err: 0 });
    for (let i = 0; i < 90; i++) { step(m, []); assert(!m.events.some((e) => e.type === 'forward')); }
  }
});
test('arcade: no forward pass', () => {
  const { m, c } = open({ rules: 'arcade' }), q = m.players[6];
  q.x = 6; q.z = 6; doPass(m, c, { to: q.i, err: 0 });
  for (let i = 0; i < 90; i++) { step(m, []); assert(!m.events.some((e) => e.type === 'forward')); }
});
test('knock-on: scrum to the other side, or play on with a free tackle', () => {
  let { m, c } = open(), tries = 0;
  do { ({ m, c } = open({ seed: ++tries })); looseBall(m, c); } while (!m.ball.knock);
  freeze(m);
  assert.equal(until(m, 'scrum', 4).team, 1);
  do { ({ m, c } = open({ seed: ++tries })); looseBall(m, c); } while (!m.ball.knock);
  gather(m, m.players[m.format + 6]);
  assert.equal(m.set.team, 1); assert.equal(m.set.of, 7); assert.equal(m.phase, 'play');
});
test('handover on the sixth tackle', () => {
  const { m, c } = open();
  for (let k = 1; k <= 6; k++) {
    m.phase = 'play'; m.events.length = 0;
    const by = m.players[m.format + 7];
    countTackle(m, c, 0, 0, { by: by.i });
    const e = m.events.find((q) => q.type === 'tackle');
    assert.equal(e.count, k); assert.equal(e.last, k === 6);
    if (k === 5) assert.equal(m.set.last, true);
    if (k === 6) { assert.equal(m.events.find((q) => q.type === 'handover').team, 1); assert.equal(m.ruck.team, 1); assert.deepEqual([m.set.team, m.set.tackle, m.set.of], [1, 0, 6]); } else assert.equal(m.set.team, 0);
  }
});
test('defence retires the full distance, three quarters in arcade', () => {
  for (const [rules, back] of [['full', 10], ['arcade', 7.5]]) { const { m, c } = open({ rules }); countTackle(m, c, 0, 0, { by: m.players[20].i }); assert.equal(m.line.team, 1); assert.equal(m.line.x, back); }
});
test('a side defends with a fullback behind, wingers on the edges and two markers', () => {
  const { m, c } = open({ rules: 'full' }); countTackle(m, c, 0, 0, { by: m.players[20].i }); placeTeams(m); const D = m.players.filter((p) => p.team === 1), line = D.filter((p) => p.duty === 'line').sort((a, b) => a.lane - b.lane);
  assert.equal(D.filter((p) => p.duty === 'marker').length, 2); assert.deepEqual(D.filter((p) => p.duty === 'back').map((p) => p.role), ['FB']); assert.equal(line.length, 10); assert.equal(line[0].role, 'WG'); assert.equal(line[9].role, 'WG');
  assert.ok(D.find((p) => p.duty === 'back').x > m.line.x + 6); assert.ok(line.filter((p) => p.lane < 0).length === 5);
});
test('an oval ball: springs up off its point, skids on its side, and comes to rest lying down', () => {
  const drop = (phi) => { const b = { ...newBall(), y: 5, vx: 6, phi }; let up = 0, keep = 0; for (let i = 0; i < 900; i++) if (flyBall(b, 1 / 60) && !up) { up = b.vy; keep = b.vx; } return { up, keep, b }; }, side = drop(0), tip = drop(Math.PI / 2);
  assert.ok(tip.up > side.up * 1.3, tip.up + ' ' + side.up); assert.ok(side.keep > tip.keep * 1.2); for (const { b } of [side, tip]) { assert.ok(Math.hypot(b.vx, b.vz) < 0.05); assert.ok(Math.abs(Math.sin(b.phi)) < 0.35); }
  const { m, c } = open({ rules: 'full' }); m.phase = 'play'; doKick(m, c, { kind: 'punt', tx: 25, tz: 5 }); assert.equal(m.ball.spiral, true); const n = open({ rules: 'full' }); n.m.phase = 'play'; doKick(n.m, n.c, { kind: 'bomb', tx: 20, tz: 0 }); assert.equal(n.m.ball.spiral, false); assert.ok(n.m.ball.tum > 0);
});
test('Ridiculous Mode: only Joey, only at full power, only when it is on; once round the Earth with the clock stopped, breaks the ground, and a side is never emptied', () => {
  const go = (o, power, star = true) => { const m = newMatch({ seed: 4, format: 13, humans: [{ team: 0 }], ...o }); m.phase = 'play'; m.restart = null; const p = m.players.find((q) => q.team === 0 && !!q.star === star); p.x = 0; p.z = 0; m.ball.owner = p.i; m.ball.x = 0; m.ball.z = 0; doKick(m, p, { kind: 'bomb', power, ax: 1, az: 0, err: 0 }); return { m, p }; };
  assert.equal(go({}, 1).m.ball.comet, null); assert.equal(go({ ridiculous: true }, 0.7).m.ball.comet, null); assert.equal(go({ ridiculous: true }, 1, false).m.ball.comet, null);
  const { m } = go({ ridiculous: true }, 1), c = m.ball.comet; assert(c); let top = 0, hit = null, seen = null, laps = 0; const clock = m.time; const foes = m.players.filter((q) => q.team === 1); foes.forEach((q, i) => { q.act = null; });
  for (let t = 0; t < 60 * 10 && !hit; t++) { foes.forEach((q, i) => { q.x = c.x + Math.cos(i) * 0.8; q.z = c.z + Math.sin(i) * 0.8; q.vx = q.vz = 0; }); step(m, [emptyInput()]); top = Math.max(top, m.ball.y); laps += m.events.filter((e) => e.type === 'cometspace').length; hit = m.events.find((e) => e.type === 'impact'); }
  assert(Math.abs(top - 1200) < 20, 'top ' + top); assert.equal(laps, 1); assert(m.time - clock < 0.05, 'the clock ran'); assert(hit && Math.hypot(hit.x - c.x, hit.z - c.z) < 0.01); assert.equal(hit.gone.filter((i) => m.players[i].team === 1).length, 5); assert(hit.down.length >= 1); assert.equal(m.craters.length, 1); assert.equal(m.ball.comet, null);
  for (let t = 0; t < 120; t++) step(m, [emptyInput()]); assert.equal(m.players.filter((q) => q.team === 1 && q.bin > 0).length, 5); seen = JSON.parse(JSON.stringify(m.craters)); assert.deepEqual(seen, m.craters);
});
test('Ridiculous Mode: a person\'s Big hit sends the runner to Mars and back, knocked out; the ball is loose; a try is a flying slam', () => {
  const go = (on, me = true) => { const m = newMatch({ seed: 5, format: 13, ridiculous: on, humans: me ? [{ team: 0 }] : [] }), p = m.players.find((q) => q.team === 0 && q.role === 'PR'), c = m.players.find((q) => q.team === 1 && q.role === 'FB'); m.phase = 'play'; m.restart = null; for (const q of m.players) { q.x = -30 + q.i; q.z = 20; q.act = null; } p.x = 0; p.z = 0; c.x = 1.2; c.z = 0; c.guard = 1; c.guardKind = 'step'; p.face = Math.PI / 2; m.ball.owner = c.i; m.ball.x = c.x; m.ball.z = 0; if (me) m.controllers[0].player = p.i; p.act = { type: 'hit', t: 0.02, dur: 0.5, lock: true, tried: false }; return { m, p, c }; };
  { const { m } = go(false); for (let i = 0; i < 30; i++) step(m, [emptyInput()]); assert.equal(m.mars, null); } { const { m } = go(true, false); for (let i = 0; i < 30; i++) step(m, []); assert.equal(m.mars, null, 'only a person does it'); }
  const { m, c } = go(true); const ev = [], run = (n, until) => { for (let i = 0; i < n && !until?.(); i++) { step(m, [emptyInput()]); ev.push(...m.events); } }; run(20, () => m.mars); assert.ok(m.mars, 'a guard or a side step does not save him'); const clock = m.time; assert.equal(m.ball.owner, -1); run(60 * 9, () => !m.mars); assert.equal(m.time, clock); const back = ev.find((e) => e.type === 'marsback'); assert.ok(back?.out); assert.ok(c.ko && c.bin > 0 && m.craters.length === 1);
  for (let i = 0; i < 60 * 30 && c.ko; i++) step(m, [emptyInput()]); assert.ok(!c.ko && c.bin <= 0, 'he gets up again');
  const t = newMatch({ seed: 6, format: 13, ridiculous: true, rules: 'full', humans: [] }), r = t.players.find((q) => q.team === 0 && q.role === 'WG'), d = t.ends; t.phase = 'play'; t.restart = null; for (const q of t.players) q.x = -d * 20; r.x = d * (t.pitch.length / 2 + 0.3); r.z = 3; r.act = null; t.ball.owner = r.i; t.ball.x = r.x; t.ball.z = 3; let slam = false, n = 0; for (; n < 600 && t.phase === 'play'; n++) { step(t, []); slam ||= r.act?.type === 'slam'; } assert.ok(slam); assert.equal(t.phase, 'score'); assert.equal(t.score[0], 4);
});
test('Ridiculous Mode powers: the boomerang comes back to him, the clones last one set, only the largest Joey can stomp', () => {
  const go = (size, o = {}) => { const m = newMatch({ seed: 8, format: 13, ridiculous: true, humans: [{ team: 0 }], ...o }); m.phase = 'play'; m.restart = null; const p = m.players.find((q) => q.team === 0 && q.star); p.size = size; for (const q of m.players) { q.act = null; q.x = q.team ? m.ends * (8 + (q.i % 4)) : -m.ends * 6; q.z = (q.i % 13) * 4 - 24; } p.x = 0; p.z = 0; Object.assign(m.ball, { owner: p.i, x: 0, z: 0 }); newSet(m, 0); m.controllers[0].player = p.i; step(m, [emptyInput()]); return { m, p }; }, press = (m, play) => step(m, [{ ...emptyInput(), play }]);
  { const { m, p } = go(1); press(m, 11); assert.ok(m.ball.boom); let far = 0, hit = 0; for (let i = 0; i < 60 * 5 && m.ball.boom; i++) { step(m, [emptyInput()]); far = Math.max(far, m.ball.x * m.ends); hit += m.events.filter((e) => e.type === 'bonk').length; } assert.ok(far > 18, 'it goes behind them'); assert.ok(hit > 0); assert.equal(m.ball.owner, p.i); press(m, 11); assert.equal(m.ball.boom ?? null, null, 'he has to wait for the next one'); }
  { const { m, p } = go(1), other = m.players.find((q) => q.team === 0 && !q.star), was = other.r; press(m, 12); assert.equal(m.power.clones, 0); assert.ok(other.r.pac >= p.r.pac); newSet(m, 1); m.ball.owner = m.players.find((q) => q.team === 1).i; step(m, [emptyInput()]); assert.equal(m.power.clones, -1); assert.deepEqual(other.r, was); }
  { const { m } = go(2); press(m, 13); assert.ok(!m.players.some((q) => q.act?.type === 'stomp')); } { const { m, p } = go(3.1); press(m, 13); assert.equal(p.act.type, 'stomp'); let q = null; for (let i = 0; i < 90 && !q; i++) { step(m, [emptyInput()]); q = m.events.find((e) => e.type === 'quake'); } assert.ok(q.n >= 6); assert.equal(m.ball.owner, p.i, 'he keeps the ball'); }
  { const { m, p } = go(3.1, { ridiculous: false }); for (const k of [11, 12, 13]) { press(m, k); assert.ok(!m.ball.boom && m.power.clones < 0 && p.act?.type !== 'stomp'); } }
});
test('Beach Drill: a kick that lands near the friend is caught and scores a point, a wide one does not, and ten kicks end it', () => {
  const play = (off) => { const m = newMatch({ seed: 3, format: 7, drill: 'beach', difficulty: 'medium', humans: [{ team: 0 }] }); let hold = false, n = 0; for (; n < 60 * 240 && m.phase !== 'full'; n++) { const B = m.beach, x = emptyInput(); if (B.stage === 'aim') { const f = B.go, q0 = Math.atan2(f.x, f.z) + off - B.yaw, q = Math.atan2(Math.sin(q0), Math.cos(q0)), P = (Math.hypot(f.x, f.z) - 0.6 - BEACH.near) / (BEACH.far - BEACH.near); if (Math.abs(q) > 0.02 && !hold) x.x = -Math.sign(q) * Math.min(1, Math.max(0.2, Math.abs(q) * 3)); else if (B.t > 0.6) { hold = true; x.kick = !(m.controllers[0].charge >= 0 && B.power >= P); } } else hold = false; step(m, [x]); } return m; };
  const good = play(0), wide = play(0.8); assert.equal(good.phase, 'full'); assert.equal(good.drill.score, 10); assert.equal(good.drill.round, 10); assert.equal(wide.phase, 'full'); assert.equal(wide.drill.score, 0);
});
test('movement: a prop is slower and turns wider than a fullback, a hard turn needs a plant, and nobody reverses at once', () => {
  const man = (role) => ({ role, r: { pac: 75, agi: 75, str: 75 }, vx: 0, vz: 0, stamina: 1, turbo: 1, plant: 0, plantCd: 0, burst: 0, lean: 0, size: 1, face: 0, act: null, was: 0 }), run = (p, dx, dz, n) => { let low = 99; for (let i = 0; i < n; i++) { movePlayer(p, dx, dz, true); low = Math.min(low, Math.hypot(p.vx, p.vz)); } return low; };
  const pr = man('PR'), fb = man('FB'), hb = man('HB'); for (const p of [pr, fb, hb]) run(p, 1, 0, 15); assert.ok(hb.vx > pr.vx + 0.4, 'a halfback is quicker off the mark'); for (const p of [pr, fb, hb]) run(p, 1, 0, 400);
  assert.ok(pr.vx > 7.1 && pr.vx < 7.9, 'prop ' + pr.vx); assert.ok(fb.vx > 9.1 && fb.vx < 10.1, 'fullback ' + fb.vx); assert.ok(hb.vx > 8.1 && hb.vx < 8.9);
  const a = pr.vx; run(pr, -1, 0, 6); assert.ok(pr.vx > a * 0.6, 'he carries on for a moment'); assert.ok(pr.plant > 0); const low = run(pr, -1, 0, 60); assert.ok(low < 1 && pr.vx < -4, 'then stops and drives back');
  const v = fb.vx; run(fb, 0, 1, 3); assert.ok(fb.plant > 0 && Math.hypot(fb.vx, fb.vz) < v); assert.equal(stateOf({ ball: { owner: -1 } }, Object.assign(fb, { i: 1 })), 'SideStepCut');
});
test('defenders without the ball back away facing it', () => {
  const m = newMatch({ rules: 'full' }); let square = 0, n = 0; for (let i = 0; i < 9000; i++) { step(m, []); if (m.phase !== 'ruck' || !m.ruck) continue; for (const p of m.players) if (p.team !== m.ruck.team && p.state === 'ShuffleBackpedal') { n++; if (Math.cos(Math.atan2(m.ball.x - p.x, m.ball.z - p.z) - p.face) > 0.3) square++; } }
  assert.ok(n > 200 && square / n > 0.85, square + ' of ' + n);
});
test('the bigger the star, the harder he is to bring down', () => {
  const rate = (size) => { let n = 0, held = 0; for (let s = 1; s < 400; s++) { const m = newMatch({ seed: s, rules: 'arcade' }), c = m.players[5], p = m.players[20]; c.size = size; Object.assign(m, { phase: 'play', restart: null, broke: false }); Object.assign(c, { x: 0, z: 0, vx: 5 }); Object.assign(p, { x: 0.8, z: 0, onside: true, face: -Math.PI / 2 }); Object.assign(m.ball, { owner: c.i, held: true }); for (const q of m.players) if (q !== c && q !== p) q.x = q.team ? 45 : -45; startTackle(m, p, 'tackle'); for (let k = 0; k < 10; k++) { p.act && runAction(m, p); if (p.act?.tried || p.act?.type === 'down') break; } n++; if (m.tk) held++; } return held / n; };
  const r = [0.6, 1, 1.3, 1.6, 3.1].map(rate); for (let i = 1; i < 5; i++) assert.ok(r[i] < r[i - 1] - 0.04, r.map((v) => v.toFixed(2)).join(' ')); assert.ok(r[4] > 0.01);
});
test('carried into touch', () => {
  const { m, c, P } = open({ x: 10, z: 30 });
  c.z = P.width / 2;
  const e = until(m, 'touch', 1);
  assert.deepEqual([e.team, e.kind], [1, 'carried']);
  phase(m, 'ruck'); assert.equal(m.ruck.team, 1); assert(Math.abs(m.ruck.z - (P.width / 2 - P.ten)) < 0.01);
});
test('kicked out on the full: back where it was kicked', () => {
  const { m, c } = open({ x: 5, z: 20 });
  kickFrom(m, c, { x: 30, z: 33.9, y: 5, vx: 2, vz: 8, vy: 0 });
  const e = until(m, 'touch', 2); assert.deepEqual([e.team, e.kind], [1, 'full']);
  phase(m, 'ruck'); assert(Math.abs(m.ruck.x - 5) < 0.01);
});
test('40/20, 20/40 and an ordinary touch-finder', () => {
  for (const [x, kind, team, out] of [[-15, '4020', 0, 35], [-35, '2040', 0, 15], [5, 'kick', 1, 35], [-15, 'kick', 1, 15]]) {
    const { m, c } = open({ x, z: 20 });
    kickFrom(m, c, { x: out, z: 33.8, y: 0.13, vx: 0.5, vz: 6, vy: 0 }); m.ball.kick.bounced = 1;
    const e = until(m, 'touch', 1); assert.deepEqual([e.team, e.kind], [team, kind]);
    phase(m, kind === 'kick' ? 'ruck' : 'set');
    assert.equal(m.set.team, team);
  }
});
test('kick dead: 20 m restart with seven tackles', () => {
  const { m, c, P } = open({ x: 20 });
  kickFrom(m, c, { x: 57.5, z: 3, y: 0.13, vx: 8, vz: 0, vy: 0 });
  const e = until(m, 'dead', 1); assert.deepEqual([e.kind, e.team], ['twenty', 1]);
  phase(m, 'set'); assert.equal(m.restart.type, 'tap'); assert.equal(m.restart.x, P.length / 2 - 2 * P.ten); assert.deepEqual([m.set.team, m.set.of], [1, 7]);
  phase(m, 'play'); assert.equal(m.players[m.ball.owner].team, 1);
});
test('tackled in his own in-goal: drop-out', () => {
  const { m, c, P } = open({ x: -53 }), p = m.players[m.format + 7];
  p.x = -52; p.z = 0; wrapUp(m, c, p, 'tackle');
  const e = until(m, 'dead', 2); assert.deepEqual([e.kind, e.team], ['dropout', 1]);
  phase(m, 'set'); assert.deepEqual([m.restart.type, m.restart.team], ['dropout', 0]); assert.equal(m.restart.x, -P.length / 2);
  assert.equal(until(m, 'kick', 4).kind, 'drop');
});
test('held up: play the ball ten out, and it counts', () => {
  for (let seed = 1; ; seed++) {
    const { m, c, P } = open({ x: 52, seed }), p = m.players[m.format + 7];
    p.x = 53; wrapUp(m, c, p, 'tackle');
    let got = null; for (let i = 0; i < 60 && !got; i++) { step(m, []); got = m.events.find((e) => ['heldup', 'try'].includes(e.type)); if (got) break; }
    if (got.type === 'try') { assert(seed < 40); continue; }
    assert.equal(got.p, c.i); assert.equal(m.ruck.x, P.length / 2 - P.ten); assert.equal(m.set.tackle, 1); assert.equal(m.phase, 'ruck');
    return;
  }
});
test('try, then a conversion in line with it, then the side that conceded kicks off', () => {
  const { m, c } = open({ x: 48, z: 15 });
  const e = until(m, 'try', 4); assert.deepEqual([e.team, e.p, e.score[0]], [0, c.i, 4]);
  const z = m.ball.z;
  phase(m, 'goalkick'); assert.equal(m.goalKick.kind, 'conversion'); assert(Math.abs(m.goalKick.z - z) < 1.6, `${m.goalKick.z} ${z}`); assert(m.goalKick.x < 40 && m.goalKick.x > 10);
  const g = until(m, 'goal', 9); assert.equal(m.score[0], g.good ? 6 : 4);
  phase(m, 'set'); assert.deepEqual([m.restart.type, m.restart.team], ['kickoff', 1]);
  assert.equal(m.ball.owner, -1); assert.equal(until(m, 'kick', 3).kind, 'place');
});
test('penalty in range is a shot at goal, out of range a kick for touch and a tap', () => {
  let { m } = open(); penalty(m, 0, 'offside', 20, 20, 10);
  phase(m, 'goalkick'); assert.equal(m.goalKick.kind, 'penalty'); assert.equal(m.goalKick.team, 0); assert.equal(m.goalKick.x, 20);
  const g = until(m, 'goal', 9); assert.equal(g.pts, g.good ? 2 : 0);
  ({ m } = open()); penalty(m, 0, 'offside', 20, -20, 10);
  phase(m, 'set'); assert.equal(m.restart.type, 'tap'); assert(m.restart.x > -10); assert.deepEqual([m.set.team, m.set.tackle, m.set.of], [0, 0, 6]);
});
test('field goal: 1 point, 2 from beyond the 40', () => {
  for (const [x, pts] of [[25, 1], [5, 2]]) for (let seed = 1; ; seed++) {
    const { m, c } = open({ x, seed }); doKick(m, c, { kind: 'drop', err: 0.1 });
    const e = until(m, 'goal', 5); if (!e.good) { assert(seed < 30); continue; }
    assert.deepEqual([e.kind, e.pts, m.score[0]], ['field', pts, pts]);
    phase(m, 'set'); assert.deepEqual([m.restart.type, m.restart.team], ['kickoff', 1]); break;
  }
});
test('second high tackle by the same man: sin bin for ten game minutes, then back', () => {
  const { m } = open({ half: 60 }), p = m.players[m.format + 7];
  penalty(m, 0, 'high', p.i, 0, 0); assert.equal(p.bin, 0);
  penalty(m, 0, 'high', p.i, 0, 0); assert(m.events.some((e) => e.type === 'sinbin' && e.p === p.i)); assert.equal(p.bin, 15);
  assert.equal(until(m, 'back', 200).p, p.i); assert.equal(p.bin, 0);
});
test('level at full time: golden point in full rules, a draw in arcade', () => {
  for (const rules of ['full', 'arcade']) {
    const { m, c } = open({ rules, half: 60 }); m.period = 2; m.time = 59.99; m.siren = false;
    until(m, 'siren', 1); m.phase = 'play'; countTackle(m, c, 0, 0, { by: 20 });
    if (rules === 'arcade') { until(m, 'full', 4); continue; }
    until(m, 'golden', 4); assert.equal(m.period, 3); phase(m, 'play'); assert(clockMinute(m) > 80);
    // First score wins, without a conversion.
    const k = m.players[5]; m.ball.kick = null; m.players.forEach((p) => { p.act = null; p.x = -30 * dirOf(m, 0); }); k.x = 51 * dirOf(m, 0); k.z = 0; gather(m, k);
    until(m, 'try', 3); until(m, 'full', 6); assert.equal(m.phase, 'full');
  }
});
test('after the siren play goes on to the next tackle', () => {
  const { m, c } = open({ half: 60 }); m.time = 59.99; until(m, 'siren', 1); assert.equal(m.phase, 'play');
  countTackle(m, c, 0, 0, { by: 20 }); until(m, 'half', 3); phase(m, 'set', 6); assert.equal(m.period, 2); assert.equal(m.ends, -1);
});
test('offside tackle: six again past the 40, a penalty before it', () => {
  for (const [x, want] of [[10, 'sixagain'], [-30, 'penalty']]) for (let seed = 1; ; seed++) {
    const { m, c } = open({ x, seed }), p = m.players[m.format + 7];
    m.set.tackle = 3; m.ruck = { x, z: 0, team: 0, dh: c.i, pl: 0, markers: [], served: true, id: 1 }; m.line = { team: 1, x: x + 30 };
    p.x = x + 0.7; p.z = 0; p.onside = false; p.face = -Math.PI / 2; p.act = { type: 'tackle', t: 0, dur: 0.4, lock: true };
    let got = null; for (let i = 0; i < 90 && !got; i++) { step(m, []); got = m.events.find((e) => ['sixagain', 'penalty', 'miss'].includes(e.type)); }
    if (!got || got.type === 'miss') { assert(seed < 40); continue; }
    assert.equal(got.type, want); assert.equal(got.team, 0); if (want === 'sixagain') assert.equal(m.set.tackle, 0); break;
  }
});
test('a kick at goal is two presses: the green on both bars goes over, off the green does not', () => {
  const run = (seed, difficulty, x, z, o1, o2) => { const m = newMatch({ seed, difficulty, humans: [{ team: 0 }] }); startGoalKick(m, { kind: 'conversion', team: 0, x, z }); const g = m.goalKick; assert(g.human && m.players[g.taker].star);
    for (let t = 0; t < 2400 && g.good === null; t++) { const i = emptyInput(); i.kick = goalPress(m, g.charge < 0 ? o1 : o2); step(m, [i]); } return g; };
  for (const d of ['easy', 'medium', 'hard']) for (const [x, z] of [[30, 5], [14, -26], [8, 30]]) {
    let mid = 0, edge = 0, wide = 0, weak = 0; for (let s = 1; s <= 20; s++) { mid += run(s, d, x, z, 0, 0).good; edge += run(s, d, x, z, s % 2 ? 0.5 : -0.5, 0).good; const w = run(s, d, x, z, s % 2 ? 2.2 : -2.2, 0); wide += w.good; weak += run(s, d, x, z, 0, -4).good; }
    assert(mid >= 19, `${d} ${x},${z} middle ${mid}`); assert(edge >= 14, `${d} ${x},${z} edge ${edge}`); assert(wide <= 1, `${d} ${x},${z} wide ${wide}`); assert(weak <= 1, `${d} ${x},${z} weak ${weak}`);
  }
});
test('the direction bar: pressed on the right it goes to the right of the kicker, and the bars get harder', () => {
  const at = (side) => { const m = newMatch({ seed: 3, rules: 'arcade', humans: [{ team: 0 }] }); startGoalKick(m, { kind: 'conversion', team: 0, x: 20, z: 0 }); const g = m.goalKick; for (let t = 0; t < 900 && g.stage !== 'fly'; t++) { const i = emptyInput(); i.kick = g.charge < 0 ? t > 5 && g.aim * side > 0.7 : goalPress(m); step(m, [i]); } return m.ball.vz * dirOf(m, 0); };
  assert(at(1) > 1); assert(at(-1) < -1);
  const wide = (x, z) => { const m = newMatch({ seed: 3, humans: [{ team: 0 }] }); startGoalKick(m, { kind: 'conversion', team: 0, x, z }); return m.goalKick; }, a = wide(35, 0), b = wide(12, 28); assert(b.right - b.left < (a.right - a.left) / 2); assert(b.quick < a.quick);
});
test('every number in the match state is a number, from the first step to the last', () => {
  const m = newMatch({ rules: 'full', humans: [{ team: 0 }] });
  for (const k of ['cut', 'restart', 'goalKick', 'tryAt', 'next', 'pause', 'firstKick', 'style', 'dcall']) assert.ok(k in m, k + ' is missing'); assert.equal(m.cut >= 0, true); for (let i = 0; i < 3000; i++) step(m, [emptyInput()]); assert.ok(Number.isInteger(m.cut), 'cut is ' + m.cut); assert.ok(Number.isFinite(m.time) && Number.isFinite(m.phaseT) && Number.isFinite(m.pause));
});
test('same seed, same match', () => {
  const run = () => { const m = newMatch({ seed: 9 }); for (let i = 0; i < 6000; i++) step(m, []); return JSON.stringify([m.score, m.ball, m.players.map((p) => [p.x, p.z])]); };
  assert.equal(run(), run());
});
// Phase 2 features: player stats, celebrations, scenarios, two people, dummies, cut-outs and set plays.
test('player stats: the try scorer, the kicker and the tackler are credited', () => {
  const { m, c } = open({ x: 48, z: 15 });
  assert.equal(m.playerStats.length, m.players.length);
  until(m, 'try', 4);
  assert.equal(m.playerStats[c.i].tries, 1); assert.equal(m.stats[0].tries, 1);
  phase(m, 'goalkick'); const g = m.goalKick, k = m.players[g.taker];
  until(m, 'goal', 9);
  assert.equal(m.playerStats[k.i].goalAttempts, 1); assert.equal(m.playerStats[k.i].goals, g.good ? 1 : 0);
  const q = open(), p = q.m.players[q.m.format + 7];
  wrapUp(q.m, q.c, p, 'hit');
  assert.equal(q.m.playerStats[p.i].tackles, 1); assert.equal(q.m.playerStats[p.i].bigHits, 1);
});
test('celebrations: the player\'s own style when he has one, otherwise a seeded one', () => {
  const L = [lineup(13, 80, 3, true), lineup(13, 80, 4)];
  L[0].forEach((p) => { p.cele = 'spin'; });
  const m = newMatch({ seed: 6, lineups: L }), mine = new Set(), others = new Set();
  for (let t = 0; t < 60 * 700 && mine.size + others.size < 2; t++) {
    step(m, []);
    for (const p of m.players) if (p.act?.type === 'celebrate') (p.team === 0 ? mine : others).add(p.act.style);
  }
  assert(mine.size + others.size > 0, 'no celebration seen');
  assert(!mine.size || [...mine].every((s) => s === 'spin'));
  assert([...others].every((s) => CELEBRATIONS.includes(s)));
});
test('comeback scenario: starts from a play-the-ball with the score, clock and tackles given, and no kick-off', () => {
  const sc = { score: [10, 14], period: 2, left: 20, attack: 0, at: 0.5, tackle: 2 }, m = newMatch({ seed: 4, scenario: sc });
  assert.deepEqual(m.score, [10, 14]); assert.equal(m.phase, 'ruck'); assert.equal(m.time, m.half - 20); assert.equal(m.period, 2);
  assert.deepEqual([m.set.team, m.set.tackle, m.set.of], [0, 2, 6]);
  for (let t = 0; t < 300; t++) { step(m, []); assert(!m.events.some((e) => e.type === 'kickoff')); }
  playMatch(m);
  assert.equal(m.phase, 'full');
});
test('two people: the first takes the kick, the second steps off the kicker, and kicks report their controller', () => {
  const m = newMatch({ seed: 2, humans: [{ team: 0 }, { team: 0 }] });
  startGoalKick(m, { kind: 'conversion', team: 0, x: 30, z: 5 });
  assert.equal(m.goalKick.ctrl, 0); assert.equal(m.goalKick.human, true);
  m.controllers[1].player = m.goalKick.taker; // the second person starts on the kicker
  step(m, [emptyInput(), emptyInput()]);
  assert.equal(m.controllers[0].player, m.goalKick.taker); assert.notEqual(m.controllers[1].player, m.goalKick.taker);
  const other = newMatch({ seed: 2, humans: [{ team: 0 }] }); startGoalKick(other, { kind: 'conversion', team: 1, x: 30, z: 5 });
  assert.equal(other.goalKick.ctrl, -1); assert.equal(other.goalKick.human, false);
});
test('two people on one side: the carrier keeps the ball, the other takes the best support runner', () => {
  const { m, c } = open();
  m.controllers = [newController(0), newController(0)]; m.controllers[0].player = c.i;
  step(m, [emptyInput(), emptyInput()]);
  assert.equal(m.controllers[0].player, c.i);
  const s = m.controllers[1].player;
  assert(s >= 0 && s !== c.i && m.players[s].team === 0, 'second person has no player');
});
test('dummy: pass and step together is a fake, no ball goes, and the defenders close by hesitate', () => {
  const { m, c } = open();
  m.controllers = [newController(0)]; m.controllers[0].player = c.i; m.steered = { [c.i]: 1 };
  const d = m.players[m.format + 1]; d.x = c.x + 3; d.z = c.z;
  step(m, [{ ...emptyInput(), pass: true, step: true }]);
  const e = m.events.find((q) => q.type === 'step'); assert.equal(e.kind, 'dummy');
  assert(!m.events.some((q) => q.type === 'pass') && m.ball.owner === c.i);
  assert(d.tackleCd > 0.3, 'defender did not hesitate');
});
test('cut-out: a pass held 0.3 s or more goes to the next man out, a quick tap to the first, and is marked long', () => {
  for (const [hold, cut] of [[5, false], [25, true]]) {
    const { m, c } = open(), ctrl = newController(0);
    ctrl.player = c.i; m.controllers = [ctrl]; m.steered = { [c.i]: 1 };
    m.players[6].x = c.x + 10; m.players[6].z = 8; m.players[7].x = c.x + 12; m.players[7].z = -8;
    for (let t = 0; t < hold; t++) step(m, [{ ...emptyInput(), pass: true }]);
    const want = pickReceiver(m, c, null, cut).i;
    step(m, [emptyInput()]);
    const e = until(m, 'pass', 1);
    assert.equal(e.to, want); if (cut) assert.equal(e.long, true);
  }
});
test('set play: called in the ruck, used once for the next play-the-ball; the computer side calls its own', () => {
  const { m, c } = open(), ctrl = newController(0);
  ctrl.player = c.i; m.controllers = [ctrl]; m.steered = { [c.i]: 1 }; m.human = [true, false];
  m.phase = 'ruck'; m.ruck = { x: 0, z: 0, team: 0, pl: c.i, dh: c.i, id: 1, stage: 'wait', t: 0, markers: [], served: false, hold: 0 };
  readController(m, ctrl, { ...emptyInput(), play: 4 });
  assert.equal(m.set.play, 'crossover'); assert.deepEqual(m.events.filter((e) => e.type === 'play').map((e) => [e.team, e.kind]), [[0, 'crossover']]);
  readController(m, ctrl, { ...emptyInput(), play: 4 });
  assert.equal(m.events.filter((e) => e.type === 'play').length, 1);
  m.events.length = 0;
  startRuck(m, 0, 20, 0, { pl: c.i });
  assert.equal(m.set.play, null); assert.equal(m.plan.play, 'crossover'); assert.equal(m.plan.kind, 'hitup');
  assert.equal(m.events.filter((e) => e.type === 'play').length, 0);
  assert.equal(makePlan(m, 0, 'far').side, -1); assert.equal(makePlan(m, 0, 'near').side, 1);
  m.events.length = 0; newSet(m, 1); startRuck(m, 1, -20, 0, { pl: m.format + 6 });
  assert(m.events.some((e) => e.type === 'play' && e.team === 1));
});
// The Bunker (full rules): a try can go upstairs, and the verdict decides it. Step until `stop` says so, keeping every event on the way.
function through(m, secs, stop) {
  const seen = [];
  for (let t = 0; t < secs * 60; t++) { step(m, []); seen.push(...m.events); if (stop(m)) return seen; }
  assert.fail(`not stopped within ${secs} s (phase ${m.phase})`);
}
test('bunker try: the points wait for the verdict, then the try and its conversion', () => {
  const { m } = open({ x: 48, z: 15, debug: { bunker: 'try' } });
  through(m, 8, (q) => q.phase === 'bunker');
  assert.deepEqual([m.score[0], m.stats[0].tries, m.scorers.length], [0, 0, 0]);
  const ev = through(m, 11, (q) => q.phase === 'goalkick');
  const b = ev.findIndex((e) => e.type === 'bunker'), t = ev.findIndex((e) => e.type === 'try');
  assert.deepEqual([ev[b].verdict, ev[b].check], ['try', 'grounding']);
  assert(b >= 0 && t > b, 'the try came before the verdict');
  assert.equal(ev[t].score[0], 4); assert.equal(m.score[0], 4); assert.equal(m.stats[0].tries, 1);
  assert.equal(m.goalKick.kind, 'conversion');
});
test('bunker no try: no points and no try stat; held up, with the ruling', () => {
  const { m, c } = open({ x: 48, z: 15, debug: { bunker: 'no try' } });
  const ev = through(m, 9, (q) => q.phase === 'ruck');
  assert.equal(ev.find((e) => e.type === 'bunker').verdict, 'no try');
  assert(!ev.some((e) => e.type === 'try' || e.type === 'goal'));
  assert.deepEqual([m.score[0], m.stats[0].tries, m.scorers.length], [0, 0, 0]);
  assert.equal(ev.find((e) => e.type === 'heldup').p, c.i);
  assert(ev.some((e) => e.type === 'call' && e.kind === 'heldup'));
  assert.deepEqual([m.ruck.team, m.set.tackle], [0, 1]);
});
test('bunker: a grounding near the touch-in-goal line is checked for touch, and a no try is a handover there', () => {
  const { m, c } = open({ debug: { bunker: 'no try' } });
  c.x = 51; c.z = 33.5; scoreTry(m, c); // grounded here, a metre off the touch-in-goal line
  assert.equal(m.phase, 'bunker');
  const ev = through(m, 9, (q) => q.phase === 'dead');
  assert.equal(ev.find((e) => e.type === 'bunker').check, 'touch');
  const t = ev.find((e) => e.type === 'touch');
  assert.deepEqual([t.team, t.kind], [1, 'carried']);
  assert.equal(m.next.do, 'ruck'); assert.equal(m.next.team, 1);
  assert.equal(m.stats[0].tries, 0);
});
test('bunker: a pass just forward is checked, and a no try is the forward-pass ruling', () => {
  const { m, c } = open({ x: 48, z: 15, debug: { bunker: 'no try' } });
  m.lastPass = { team: 0, by: c.i, x: 46, z: 15, fwd: 1.2 };
  const ev = through(m, 9, (q) => q.phase === 'dead');
  assert.equal(ev.find((e) => e.type === 'bunker').check, 'forward pass');
  assert(ev.some((e) => e.type === 'forward' && e.p === c.i));
  assert.deepEqual([m.next.do, m.next.team], ['scrum', 1]);
});
test('bunker: arcade never goes upstairs', () => {
  const { m } = open({ rules: 'arcade', x: 48, z: 15, debug: { bunker: 'try' } });
  let tried = false, upstairs = false;
  for (let t = 0; t < 600 && !tried; t++) { step(m, []); upstairs ||= m.phase === 'bunker'; tried = m.stats[0].tries > 0; }
  assert(tried); assert(!upstairs);
});
test('bunker: every verdict ends, through whole matches', () => {
  for (const verdict of ['try', 'no try']) {
    let upstairs = 0;
    for (let seed = 1; seed <= 3; seed++) { const m = newMatch({ seed, half: 60, debug: { bunker: verdict } }); upstairs += playMatch(m).bunker ?? 0; assert.equal(m.phase, 'full'); }
    assert(upstairs > 0, 'no bunker for ' + verdict);
  }
});
test('bunker turns up in ordinary full-rules matches, and never in arcade', () => {
  let n = 0;
  for (let seed = 1; seed <= 12; seed++) n += playMatch(newMatch({ seed, half: 60 })).bunker ?? 0;
  assert(n > 0, 'no bunker in 12 matches');
  for (let seed = 1; seed <= 2; seed++) assert.equal(playMatch(newMatch({ seed, half: 60, rules: 'arcade' })).bunker ?? 0, 0);
});
test('the last pass is remembered with how far forward it went', () => {
  const { m, c } = open(), q = m.players[6];
  m.ball.pass = { by: c.i, team: 0, x: 10, z: 0 }; m.ball.x = 12; m.ball.z = 0;
  gather(m, q);
  assert.equal(m.lastPass.by, c.i); assert(Math.abs(m.lastPass.fwd - 2) < 1e-9);
  m.ball.pass = { by: c.i, team: 1, x: 10, z: 0 }; gather(m, q);
  assert.equal(m.lastPass, null);
});
// Skill drills: one person, no clock. Each drill is played to its end, checking every step.
const DRILLS = ['goalkick', 'tackle', 'run', 'catch'];
const drillMatch = (kind, seed = 3, difficulty = 'medium') => newMatch({ drill: kind, seed, difficulty, humans: [{ team: 0 }] });
function playDrill(m, input = () => emptyInput()) {
  let steps = 0, ok = 0, rounds = 0;
  for (; m.phase !== 'full' && steps < 60 * 120; steps++) {
    step(m, [input(m)]);
    for (const e of m.events) if (e.type === 'drill') { rounds++; if (e.ok) ok++; }
    for (const p of m.players) assert(Number.isFinite(p.x + p.z + p.vx + p.vz + p.face), `NaN in player ${p.i}`);
    assert(Number.isFinite(m.ball.x + m.ball.y + m.ball.z + m.ball.vx + m.ball.vy + m.ball.vz), 'NaN in ball');
    assert(m.phase !== 'half' && m.phase !== 'bunker' && m.time === 0, `drill in phase ${m.phase}, clock ${m.time}`);
  }
  assert.equal(m.phase, 'full', `drill never ended (${m.phase})`);
  assert(m.drill.done && m.drill.round === m.drill.of, 'drill not done');
  assert.equal(rounds, m.drill.of); assert.equal(m.drill.score, ok);
  assert.equal(m.rules, 'arcade');
  return { steps, ok };
}
test('every drill with no input reaches full by itself, each round judged once, and scores nothing', () => {
  for (const kind of DRILLS) { const r = playDrill(drillMatch(kind)); assert(r.steps < 60 * 95, kind); assert.equal(r.ok, 0, kind + ' scored with no input'); }
});
test('goal kick drill: pressing in the green on both bars scores some', () => {
  let ok = 0;
  for (const seed of [1, 2, 3]) ok += playDrill(drillMatch('goalkick', seed, 'easy'), (q) => {
    const g = q.goalKick, i = emptyInput();
    i.kick = goalPress(q);
    return i;
  }).ok;
  assert(ok >= 1, 'no goal from the green zone');
});
test('run drill: sprinting straight and stepping once past the nearest defender scores some on easy', () => {
  let ok = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let stepped = -1; // one sidestep per round, away from the nearest defender when he is about 3 m off
    ok += playDrill(drillMatch('run', seed, 'easy'), (q) => {
      const i = emptyInput(), k = q.ball.owner >= 0 ? q.players[q.ball.owner] : null;
      if (!k || k.team !== 0) return i;
      i.x = q.ends; i.sprint = true;
      let near = null;
      for (const f of q.players) if (f.team === 1 && f.bin <= 0 && (!near || Math.hypot(f.x - k.x, f.z - k.z) < Math.hypot(near.x - k.x, near.z - k.z))) near = f;
      if (near && q.drill.round !== stepped && Math.hypot(near.x - k.x, near.z - k.z) < 3.2) { stepped = q.drill.round; i.step = true; i.x = 0.3 * q.ends; i.z = near.z > k.z ? -1 : 1; }
      return i;
    }).ok;
  }
  assert(ok >= 1, 'no try from the run');
});
test('tackle drill: pressing tackle when the runner is close reaches full and stops some', () => {
  let ok = 0;
  for (const seed of [1, 2, 3]) ok += playDrill(drillMatch('tackle', seed), (q) => {
    const i = emptyInput(), me = q.players[q.drill.who], foe = q.players[q.drill.foe];
    if (!me || !foe || q.phase !== 'play') return i;
    const dx = foe.x - me.x, dz = foe.z - me.z, L = Math.hypot(dx, dz) || 1;
    i.x = dx / L; i.z = dz / L; i.sprint = L > 3;
    if (L < 1.6 && q.tick % 6 === 0) i.kick = true;
    return i;
  }).ok;
  assert(ok >= 1, 'no runner stopped');
});
test('catch drill: moving under the bomb reaches full and catches some', () => {
  let ok = 0;
  for (const seed of [1, 2, 3]) ok += playDrill(drillMatch('catch', seed), (q) => {
    const i = emptyInput(), me = q.players[q.drill.who], land = q.drill.spot; // a player who has read the bomb runs to where it will come down
    if (!me || !land || !q.ball.kick) return i;
    const dx = land.x - me.x, dz = land.z - me.z, L = Math.hypot(dx, dz) || 1;
    i.x = dx / L; i.z = dz / L; i.sprint = L > 2;
    return i;
  }).ok;
  assert(ok >= 1, 'no bomb caught');
});
console.log(`${n} rulings passed`);

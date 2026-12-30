// The tackle from contact to ground, the play-the-ball, and scrums.
import { BALL_R, DT, TIMES, sized } from './constants.js';
import { clamp, dist, hyp, lerp, rnd, wrap } from './util.js';
import { newBall } from './ball.js';
import { dirOf, doPass, fit, other, pickReceiver, ready, rulesOf } from './kicks.js';
import { levelOf, makePlan, placeTeams, setDefence } from './ai.js';
import { call, countTackle, deadBall, heldUp, metres, newSet, penalty, scoreTry, sixAgain } from './rules.js';
import { looseBall } from './actions.js';
import { pst } from './players.js';
import { MOVE, massOf } from './movement.js';

// ---- In the tackle ------------------------------------------------------------------------------------

const SHOULDER = 0.3; // metres between the middles of two men when one has his shoulder in the other
// p has got hold of c. They go to ground together over the next moment.
export function wrapUp(m, c, p, kind) {
  const sp = hyp(c.vx, c.vz), big = kind === 'hit';
  const push = clamp((c.r.str - p.r.str * 0.5 - p.r.tac * 0.5) / 45 + sp * 0.32 + 0.7, 0.2, 3.6) * (big ? 0 : kind === 'dive' ? 0.6 : 1) + sized(c.size).drive;
  m.tk = { on: c.i, by: [p.i], t: 0, dur: big ? 0.28 : kind === 'dive' ? 0.42 : 0.6 + Math.max(0, push - 1) * 0.1 + sized(c.size).drive * 0.2, big, push, again: false,
    ox: p.x - c.x, oz: p.z - c.z, offload: levelOf(m, c.team).offload * (0.4 + c.r.han / 130) };
  // back: taken from behind, he goes down on his front.
  const back = !big && Math.sin(c.face) * (p.x - c.x) + Math.cos(c.face) * (p.z - c.z) < -0.05;
  c.act = { type: 'tackled', t: 0, dur: 30, lock: true, fall: true, big, back, side: Math.sign((p.x - c.x) * Math.cos(c.face) - (p.z - c.z) * Math.sin(c.face)) || 1 };
  c.guard = 0;
  // The two become one lump: its speed is theirs shared out by weight, so a prop at pace carries a halfback back and a big hit stops a runner dead.
  { const a = massOf(c), b = massOf(p) * (big ? 1.5 : 1), s = a + b; m.tk.mx = (c.vx * a + p.vx * b) / s; m.tk.mz = (c.vz * a + p.vz * b) / s; }
  p.act = { ...p.act, dur: 30, lock: true, tried: true, made: true, on: c.i };
  m.stats[p.team].tackles++; pst(m, p, 'tackles'); if (big) pst(m, p, 'bigHits');
}

// A second man in: quicker to ground.
export function joinTackle(m, p) {
  const k = m.tk;
  { const a = massOf(m.players[k.on]) + massOf(m.players[k.by[0]]), b = massOf(p); k.mx = (k.mx * a + p.vx * b * 0.6) / (a + b); k.mz = (k.mz * a + p.vz * b * 0.6) / (a + b); }
  k.by.push(p.i); k.dur = Math.max(k.t + 0.1, k.dur - 0.12); k.push *= 0.5;
  p.act = { ...p.act, dur: 30, lock: true, tried: true, made: true, on: k.on, second: true };
}

export function runTackle(m) {
  const k = m.tk;
  if (!k) return;
  const c = m.players[k.on], d = dirOf(m, c.team), lead = m.players[k.by[0]];
  k.t += DT;
  const g = clamp(1 - k.t / k.dur, 0, 1), f = g * g, w = 0.2; // driven a step or two, then down: nobody slides on
  { const T = MOVE.contact, e = Math.exp(-T.drag * DT); k.mx *= e; k.mz *= e; c.vx = lerp(c.vx, k.mx + d * k.push * f * T.legs, T.blend); c.vz = lerp(c.vz, k.mz, T.blend); } // their shared speed grinds away in the turf while the runner's legs drive on
  k.by.forEach((i, n) => {
    const p = m.players[i], L = hyp(k.ox, k.oz) || 1, r = SHOULDER * Math.max(1, (c.size ?? 1) * 0.8);
    const ox = n ? -k.oz / L * (n % 2 ? r : -r) : (k.ox / L) * r, oz = n ? (k.ox / L) * (n % 2 ? r : -r) : (k.oz / L) * r;
    // Head to one side, shoulder in the middle of him; the last half metre closes at once and from then on they move as one.
    const s = (i % 2 ? 0.12 : -0.12) * (n ? 0 : 1), hx = ox - (oz / r) * s, hz = oz + (ox / r) * s;
    p.vx = c.vx + (c.x + hx - p.x) * 15; p.vz = c.vz + (c.z + hz - p.z) * 15;
    const v = hyp(p.vx, p.vz); if (v > 11) { p.vx *= 11 / v; p.vz *= 11 / v; }
    p.face = Math.atan2(c.x - p.x || 0.01, c.z - p.z);
  });
  // The computer looks for a pass out of the tackle.
  if (!m.steered[c.i] && !k.tried && k.t > 0.16) {
    k.tried = true;
    if (rnd(m) < k.offload && Math.abs(c.x) < m.pitch.length / 2) offload(m, c, null);
  }
  // A big man may shake off the tackler, or for a really big one the tacklers, and run on.
  if (m.tk && k.t >= k.dur * 0.7 && k.by.length <= sized(c.size).men && !k.shook) { k.shook = true;
    if (c.size > 1 && rnd(m) < sized(c.size).shake) {
      m.tk = null; c.act = null; c.guard = 0.35; for (const i of k.by) { const q = m.players[i]; q.act = { type: 'down', t: 0, dur: 0.9, lock: true, fall: true }; q.tackleCd = 1.4; }
      m.stats[lead.team].missed++; pst(m, lead, 'missed'); pst(m, c, 'breaks'); m.events.push({ type: 'miss', p: lead.i, on: c.i }); return;
    } }
  if (m.tk && k.t >= k.dur) grounded(m, c, lead, k);
}

// Pass out of the tackle. Harder than a normal pass.
export function offload(m, c, aim) {
  const k = m.tk, q = pickReceiver(m, c, aim), d = dirOf(m, c.team);
  if (!q || k.gone || dist(q, c) > 15 || (q.x - c.x) * d > 1.2) return false;
  k.gone = true;
  if (rnd(m) < (k.big ? 0.3 : 0.1) + (75 - c.r.han) / 250) { letGo(m, 0.6); looseBall(m, c, true); return true; }
  letGo(m, 0.6);
  doPass(m, c, { to: q.i, err: levelOf(m, c.team).err, offload: true });
  return true;
}

// Everybody lets go: the carrier and tacklers get up.
export function letGo(m, dur = 0.5) {
  const k = m.tk;
  if (!k) return;
  m.tk = null;
  const c = m.players[k.on];
  c.act = { type: 'getup', t: 0, dur: dur + 0.15, lock: true };
  for (const i of k.by) m.players[i].act = { type: 'getup', t: 0, dur, lock: true };
}

function grounded(m, c, p, k) {
  const P = m.pitch, X = P.length / 2, d = dirOf(m, c.team), up = c.x * d;
  if (up > X - 0.9) {
    // At the line: does he get it down?
    const over = up > X + 0.2, force = (over ? 0.52 : 0.3) + (c.r.str - p.r.str) / 160 - (k.by.length - 1) * 0.16 - (k.big ? 0.12 : 0);
    if (rnd(m) < force) { c.x = Math.max(up, X + 0.3) * d; return scoreTry(m, c); }
    if (over) { m.tk = null; metres(m, c); release(m, k); return heldUp(m, c, p.i); }
  }
  if (up < -X) { m.tk = null; release(m, k); return deadBall(m, c.team, false); }
  metres(m, c); m.tk = null;
  let again = k.again;
  // Now and then a computer tackler lies on him too long.
  if (!again && rulesOf(m).penalties && !m.steered[p.i] && rnd(m) < 0.011 * levelOf(m, p.team).err) {
    if (up < -X + 4 * P.ten) { release(m, k); return penalty(m, c.team, 'ruck', p.i, c.x, c.z); }
    again = true;
  }
  if (again) sixAgain(m, c.team);
  m.held = k.by;
  countTackle(m, c, c.x, c.z, { by: p.i, big: k.big, again });
}
const release = (m, k) => { for (const i of [k.on, ...k.by]) m.players[i].act = { type: 'getup', t: 0, dur: 0.8, lock: true }; };

// ---- The play-the-ball -------------------------------------------------------------------------------------

/**
 * team plays the ball at x,z.
 * pl: the tackled player  from: the tackler who takes over after a handover  off: the beaten carrier
 * snap: put everyone in place at once (after a stoppage)  tap: index of the man taking a tap restart
 */
export function startRuck(m, team, x, z, { pl = -1, by = -1, from = -1, off = -1, snap = false, tap = -1 } = {}) {
  const P = m.pitch, X = P.length / 2, d = dirOf(m, team), rules = rulesOf(m), mates = m.players.filter((p) => p.team === team && fit(p));
  x = clamp(x, -X + 1, X - 1); z = clamp(z, -P.width / 2 + 0.8, P.width / 2 - 0.8);
  const near = (list, at) => list.reduce((a, p) => (!a || dist(p, at) < dist(a, at) ? p : a), null);
  if (tap < 0) {
    m.phase = 'ruck'; m.phaseT = 0; m.restart = null; m.next = null;
    if (pl < 0) pl = from >= 0 && m.players[from].team === team && fit(m.players[from]) ? from : near(mates.filter((p) => p.role !== 'HK' && p.role !== 'HB'), { x, z }).i;
  }
  const dh = tap >= 0 ? tap : pickDummyHalf(m, team, pl, x, z);
  m.ruck = { x, z, team, pl, dh, tap: tap >= 0, stage: 'held', t: 0, hold: TIMES.hold + rnd(m) * TIMES.holdMore, markers: [], served: false, id: (m.ruck?.id ?? 0) + 1 };
  m.line = { team: other(team), x: d * Math.min(x * d + rules.retire * P.ten, X) };
  m.front = m.line.x; m.broke = false; m.assist = -1; m.tk = null;
  const b = m.ball;
  b.target = -1; b.pass = null; b.kick = null; b.knock = null; b.tried = [];
  for (const p of m.players) if (fit(p) && !p.act?.lock) p.onside = true;

  // Who lies where. The man with the ball stays down, whoever tackled him rolls off.
  const held = m.held ?? []; m.held = null;
  for (const p of m.players) if (fit(p) && p.i !== pl && p.act && ['tackled', 'tackle', 'dive', 'hit'].includes(p.act.type)) {
    if (p.team === team) p.act = { type: 'getup', t: 0, dur: 0.7, lock: true };
    else if (held.includes(p.i)) p.act.dur = p.act.t + m.ruck.hold * 0.8;
    else if (p.act.made) p.act = { type: 'getup', t: 0, dur: 0.7, lock: true };
  }
  if (off >= 0) m.players[off].act = { type: 'getup', t: 0, dur: 0.8, lock: true };
  setDefence(m, other(team), { x, z }, { markers: tap < 0, by });
  // Set play: a person's call (made in the ruck or just before the tackle), or a computer side's own pick every time.
  const human = m.human[team], play = human ? (m.set.team === team ? m.set.play : null) : pickPlay(m, team);
  if (!human) m.events.push({ type: 'play', team, kind: play });
  m.set.play = null;
  m.plan = makePlan(m, team, play);

  if (tap < 0) {
    const p = m.players[pl];
    if (p.act?.type === 'tackled') { Object.assign(b, { owner: pl, held: true, last: pl, lastTeam: team }); m.ruck.x = x; }
    else { // handover, or play restarting: he walks to the mark with the ball
      m.ruck.stage = 'come';
      Object.assign(b, { owner: pl, held: true, last: pl, lastTeam: team, vx: 0, vy: 0, vz: 0 });
      p.act = null;
    }
  }
  if (snap || tap >= 0) placeTeams(m);
}

// The computer's set play: mostly hit-ups early in the set, shifts and tricks later.
function pickPlay(m, team) {
  const R = rnd(m);
  const d = dirOf(m, team), up = m.ruck.x * d, X = m.pitch.length / 2;
  if (m.set.team !== team || m.set.tackle < 2) return R < 0.56 ? 'hitup' : R < 0.7 ? 'dart' : R < 0.8 ? 'far' : R < 0.9 ? 'near' : R < 0.95 ? 'crossover' : 'back';
  if (X - up < 2.2 * m.pitch.ten) return R < 0.16 ? 'hitup' : R < 0.42 ? 'block' : R < 0.6 ? 'wide' : R < 0.7 ? 'far' : R < 0.8 ? 'near' : R < 0.9 ? 'crossover' : 'back'; // close to their line: the clever ones
  return R < 0.24 ? 'hitup' : R < 0.32 ? 'dart' : R < 0.46 ? 'far' : R < 0.6 ? 'near' : R < 0.76 ? 'block' : R < 0.86 ? 'wide' : R < 0.93 ? 'crossover' : 'back';
}

function pickDummyHalf(m, team, pl, x, z) {
  let best = null, bs = 1e9;
  for (const p of m.players) {
    if (p.team !== team || !fit(p) || p.i === pl) continue;
    const s = dist(p, { x, z }) - (p.role === 'HK' ? 9 : p.role === 'HB' ? 2 : 0) + (p.act?.lock ? 5 : 0) + (p.role === 'WG' ? 4 : 0);
    if (s < bs) { bs = s; best = p; }
  }
  return best.i;
}

const stage = (r, s) => { r.stage = s; r.t = 0; };

export function runRuck(m) {
  const r = m.ruck, b = m.ball, d = dirOf(m, r.team), p = m.players[r.pl];
  r.t += DT;
  if (r.scrum) return runScrum(m);
  let q = m.players[r.dh];
  const spot = { x: r.x - d * 1.15, z: r.z };
  if (r.stage === 'come') {
    if (dist(p, r) < 0.35 || r.t > 1.7) { p.x = r.x; p.z = r.z; p.vx = p.vz = 0; stage(r, 'heel'); startHeel(m, p, r, d); }
  } else if (r.stage === 'held') {
    p.vx *= 0.8; p.vz *= 0.8; p.x = lerp(p.x, r.x, 0.1); p.z = lerp(p.z, r.z, 0.1);
    if (r.t > r.hold) { stage(r, 'up'); p.act = { type: 'getup', t: 0, dur: TIMES.getup, lock: true, ptb: true }; }
  } else if (r.stage === 'up') {
    p.vx = p.vz = 0; p.x = lerp(p.x, r.x, 0.2); p.z = lerp(p.z, r.z, 0.2);
    p.face = wrap(p.face + wrap(Math.atan2(d, 0) - p.face) * 0.14); // he comes round as he gets up
    if (r.t > TIMES.getup) { stage(r, 'heel'); startHeel(m, p, r, d); }
  } else if (r.stage === 'heel') {
    const f = clamp((r.t - 0.12) / (TIMES.heel - 0.12), 0, 1);
    b.x = r.x + d * lerp(0.3, -0.75, f); b.z = r.z; b.y = BALL_R; b.sz = f > 0 && f < 1 ? d * 7 : 0;
    if (r.t > TIMES.heel) { stage(r, 'wait'); m.events.push({ type: 'ptb', team: r.team, count: m.set.tackle }); }
  } else if (r.stage === 'wait') {
    b.x = r.x - d * 0.75; b.z = r.z; b.y = BALL_R;
    if (r.t > 1.3 && dist(q, spot) > 5) { // somebody closer steps in
      let best = q;
      for (const o of m.players) if (o.team === r.team && ready(o) && o !== p && dist(o, spot) < dist(best, spot)) best = o;
      r.dh = best.i; q = best;
    }
    if (r.t > 3.2) { q.x = spot.x; q.z = spot.z; q.act = null; }
    if (dist(q, spot) < 0.75 && ready(q)) { stage(r, 'pick'); q.act = { type: 'pickup', t: 0, dur: 0.34, hit: 0.14, lock: true }; q.face = Math.atan2(d, 0); q.vx *= 0.4; q.vz *= 0.4; }
  } else if (r.stage === 'pick') {
    if (r.t >= 0.14) {
      q.act.lock = false; q.act.dur = 0.2;
      if (p.act?.type === 'ptb') p.act.dur = p.act.t + 0.15;
      take(m, q); goLive(m);
    }
  }
}
function startHeel(m, p, r, d) {
  const b = m.ball;
  p.act = { type: 'ptb', t: 0, dur: 5, lock: true }; p.face = Math.atan2(d, 0);
  Object.assign(b, { owner: -1, held: false, vx: 0, vy: 0, vz: 0, y: BALL_R, x: r.x + d * 0.3, z: r.z, block: r.pl, blockT: 0.5 });
}
function take(m, q) {
  Object.assign(m.ball, { owner: q.i, held: true, last: q.i, lastTeam: q.team, target: -1, kick: null, pass: null, knock: null });
}

// Ball in play from a ruck, tap or scrum: note who is offside and let everyone go.
export function goLive(m) {
  const r = m.ruck, d = dirOf(m, r.team), c = m.players[m.ball.owner];
  m.phase = 'play'; m.phaseT = 0; m.restart = null; m.predT = 0;
  c.carryX = c.x; c.gotT = 0; c.thinkT = 0; c.fromKick = false; c.dirX = d; c.dirZ = 0;
  for (const p of m.players) {
    if (p.team === r.team || !fit(p)) { p.onside = true; continue; }
    p.onside = !rulesOf(m).offside || r.markers.includes(p.i) || (p.x - m.line.x) * d > -0.9;
    p.offT = 0;
  }
  m.front = m.line.x; m.passes = 0;
}

// ---- Scrum -----------------------------------------------------------------------------------------------------

export function startScrum(m, { team, x, z }) {
  const P = m.pitch, X = P.length / 2, d = dirOf(m, team), op = other(team);
  x = clamp(x, -X + P.ten, X - P.ten); z = clamp(z, -P.width / 2 + P.ten, P.width / 2 - P.ten);
  newSet(m, team);
  m.events.push({ type: 'scrum', team });
  const half = m.players.filter((p) => p.team === team && fit(p) && p.pos !== 'FW').sort((a, b) => (b.role === 'HB') - (a.role === 'HB') || (b.pos === 'HF') - (a.pos === 'HF'))[0];
  Object.assign(m.ball, newBall(), { x, z });
  m.phase = 'scrum'; m.phaseT = 0; m.restart = null; m.next = null; m.tk = null;
  m.ruck = { x, z, team, pl: -1, dh: half.i, stage: 'scrum', t: 0, hold: 0, markers: [], served: false, scrum: true, id: (m.ruck?.id ?? 0) + 1 };
  m.line = { team: op, x: d * Math.min(x * d + P.ten * 0.5 + 1.6, X) };
  m.front = m.line.x; m.broke = false; m.assist = -1;
  setDefence(m, op, { x, z });
  m.plan = makePlan(m, team);
  placeTeams(m);
  for (const t of [team, op]) {
    const s = dirOf(m, t), pack = m.players.filter((p) => p.team === t && fit(p) && p.pos === 'FW');
    const row = pack.length > 4 ? [[0.5, -0.6], [0.46, 0], [0.5, 0.6], [1.4, -0.31], [1.4, 0.31], [2.3, 0]] : pack.length > 2 ? [[0.48, -0.32], [0.48, 0.32], [1.38, 0]] : [[0.48, -0.32], [0.48, 0.32]]; // heads go between the other side's heads: each pack stands 15 cm to its own right
    pack.forEach((p, k) => {
      const [bx, bz] = row[k] ?? [1.9, 0];
      p.x = x - s * bx; p.z = z + (bz + 0.15) * s; p.face = Math.atan2(s, 0); p.vx = p.vz = 0;
      p.act = { type: 'scrum', t: 0, dur: 30, lock: true };
    });
  }
  half.x = x - d * 3.1; half.z = z + (z > 0 ? -1.3 : 1.3); half.face = Math.atan2(x - half.x, z - half.z);
  call(m, 'scrum', team, 'SCRUM');
}
function runScrum(m) {
  const r = m.ruck, b = m.ball, d = dirOf(m, r.team), q = m.players[r.dh];
  const f = clamp((r.t - 0.5) / (TIMES.scrum - 0.75), 0, 1), back = m.format === 13 ? 2.75 : 1.9;
  b.x = r.x - d * lerp(0, back, f); b.z = r.z + (1 - Math.min(1, r.t / 0.5)) * 1.2; b.y = BALL_R;
  // The packs shove a little.
  const shove = Math.sin(r.t * 5) * 0.12 * DT * 5;
  for (const p of m.players) if (p.act?.type === 'scrum') { p.vx = p.vz = 0; p.x += d * shove * 0.4; }
  if (r.t < TIMES.scrum) return;
  q.x = lerp(q.x, b.x - d * 0.4, 0.8); q.z = lerp(q.z, b.z, 0.8);
  q.act = { type: 'pickup', t: 0.14, dur: 0.3, hit: 0.14 };
  for (const p of m.players) if (p.act?.type === 'scrum') p.act.dur = p.act.t + (p.team === r.team ? 0.7 : 0.55);
  take(m, q); goLive(m);
}

// The computer's brains: where everyone should stand, and what the man with the ball should do.
import { DT, DIFFICULTY, TEAMMATE } from './constants.js';
import { clamp, dist, hyp, lerp, rnd, rndN, segDist } from './util.js';
import { predictBall } from './ball.js';
import { topSpeed } from './players.js';
import { bombRange, dirOf, fit, kickScale, laneClear, nearestOpp, other, puntRange, ready, room } from './kicks.js';
import { orderBall, startTackle } from './actions.js';

// A drill can fix the skill level (the run drill's defenders are always medium).
export const levelOf = (m, team) => (m.human[team] ? TEAMMATE : DIFFICULTY)[m.drill?.skill ?? m.difficulty];

// A person's player with the stick at rest looks after himself.
export const resting = (m, p) => (m.controllers[(m.steered[p.i] ?? 0) - 1]?.rest ?? 0) > 0.35;

// Which side has, or is about to have, the ball.
export function attackers(m) {
  const b = m.ball;
  if (m.phase === 'ruck' || m.phase === 'scrum') return m.ruck.team;
  if (b.owner >= 0) return m.players[b.owner].team;
  if (b.target >= 0) return b.lastTeam;
  if (b.kick) return other(b.kick.team);
  return m.set.team;
}

// Refresh the shared view of a loose ball: where it is going and who gets there first.
export function readBall(m) {
  m.predT -= DT;
  if (m.predT > 0) return;
  m.predT = 0.1;
  const b = m.ball;
  if (b.owner >= 0) { m.pred = [{ x: b.x, y: b.y, z: b.z, t: 0 }]; for (const p of m.players) p.chase = { x: b.x, z: b.z, t: dist(p, b) / 7 }; return; }
  m.pred = predictBall(b, m.wind);
  const L = m.pitch.length / 2 + m.pitch.inGoal - 0.5, W = m.pitch.width / 2 - 0.3, high = b.kick ? 2.1 : 1.6;
  for (const p of m.players) {
    const v = topSpeed(p, true) * 0.9;
    let hit = null, t = 9;
    for (const s of m.pred) {
      if (s.y > high || Math.abs(s.x) > L || Math.abs(s.z) > W) continue;
      hit = s;
      if (Math.max(0, dist(p, s) - 0.5) / v + 0.08 <= s.t + 0.02) { t = s.t; break; }
    }
    hit ??= m.pred[m.pred.length - 1];
    if (t === 9) t = 5 + dist(p, hit) / v;
    p.chase = { x: clamp(hit.x, -L, L), z: clamp(hit.z, -W, W), t };
  }
}

// ---- Defence: who stands where ---------------------------------------------------------------------------

export function setDefence(m, team, ref, { markers = false, by = -1 } = {}) {
  const W = m.pitch.width / 2, list = m.players.filter((p) => p.team === team && fit(p));
  m.ref = { x: ref.x, z: ref.z };
  for (const p of list) p.duty = 'line';
  const fb = list.find((p) => p.role === 'FB' && p.i !== by) ?? list.find((p) => p.pos === 'BK' && p.i !== by) ?? list[0];
  fb.duty = 'back';
  const last = m.set.last && m.set.team !== team;
  if (last) for (const p of list) if (p.role === 'WG' && p !== fb && p.i !== by) p.duty = 'wing';
  if (markers) {
    // The tackler and the next man in.
    const near = list.filter((p) => p.duty === 'line' && p.role !== 'WG').sort((a, b) => (b.i === by) - (a.i === by) || dist(a, ref) - dist(b, ref));
    m.ruck.markers = near.slice(0, m.format === 7 ? 1 : 2).map((p) => p.i);
    near.slice(0, m.ruck.markers.length).forEach((p, k) => { p.duty = 'marker'; p.lane = k; });
  }
  spreadLine(m, list, ref, markers);
}

// Share the width out between the men in the line.
export function spreadLine(m, list, ref, markers) {
  const W = m.pitch.width / 2, line = list.filter((p) => p.duty === 'line').sort((a, b) => a.z + a.slot.z * W * 1.2 - b.z - b.slot.z * W * 1.2);
  const n = line.length, gap = n > 1 ? Math.min((W * 2 - 3) / (n - 1), 9) * (markers ? 0.84 : 0.95) : 0;
  const half = (gap * (n - 1)) / 2, mid = clamp(ref.z * 0.6, -W + 1.6 + half, W - 1.6 - half);
  line.forEach((p, k) => { p.lane = (n > 1 ? mid - half + gap * k : ref.z * 0.5); });
}

// ---- Attack: the plan for the next play ----------------------------------------------------------------------

export function makePlan(m, team, play = null) {
  const r = m.ruck, P = m.pitch, X = P.length / 2, W = P.width / 2, d = dirOf(m, team), up = r.x * d, s = m.set, S = clamp(W / 34, 0.66, 1);
  const free = m.players.filter((p) => p.team === team && fit(p) && p.i !== r.pl && p.i !== r.dh && !(r.scrum && p.pos === 'FW'));
  const open = Math.abs(r.z) > W * 0.3 ? -Math.sign(r.z) : rnd(m) < 0.5 ? -1 : 1;
  let side = rnd(m) < 0.82 || r.scrum ? open : -open; const R = rnd(m);
  const cost = (p) => dist(p, r) + p.carries * 2.4 + (p.act?.lock ? 6 : 0) + (p.pos === 'FW' ? 0 : p.role === 'CE' ? 9 : 16) - p.stamina * 4;
  const fw = [...free].sort((a, b) => cost(a) - cost(b)), halves = free.filter((p) => p.pos === 'HF').sort((a, b) => dist(a, r) - dist(b, r));
  const near = X - up < 1.3 * P.ten;
  let kind = 'hitup';
  if (s.last && !r.scrum) kind = X - up < 2 * P.ten && R < 0.4 ? (R < 0.22 ? 'shift' : 'hitup') : 'kick';
  else if (r.scrum) kind = R < 0.75 ? 'shift' : 'hitup';
  else if (near) kind = R < 0.38 ? 'hitup' : R < 0.8 ? 'shift' : 'dart';
  else if (s.tackle < 2) kind = R < 0.74 ? 'hitup' : R < 0.92 ? 'shift' : 'dart';
  else kind = R < 0.42 ? 'hitup' : R < 0.87 ? 'shift' : 'dart';
  // An early kick now and then to surprise them close to their line.
  if (!s.last && !r.scrum && s.tackle > 1 && X - up < 2.4 * P.ten && rnd(m) < 0.14) kind = 'kick';
  // Late in a tight match, set up for a field goal.
  if (wantsFieldGoal(m, team, r) && s.tackle >= 2) kind = 'kick';
  if (up < -X + 1.6 * P.ten && kind === 'shift' && !r.scrum) kind = 'hitup'; // play it safe on our own line
  if (!halves.length && kind !== 'dart') kind = 'hitup';
  // A called set play replaces the shape (but never a kick): far and near shift the ball to that touchline.
  if (play && kind !== 'kick') {
    if (play === 'far' || play === 'near') { side = play === 'far' ? -1 : 1; kind = halves.length && up >= -X + 1.6 * P.ten ? 'shift' : 'hitup'; } else kind = 'hitup';
  }
  const plan = { team, kind, side, first: -1, spots: {}, play };
  const put = (p, z, depth) => { if (p && !(p.i in plan.spots)) plan.spots[p.i] = { z: clamp(r.z + z * S, -W + 1.2, W - 1.2), depth }; };
  if (kind === 'kick') {
    const k = halves.concat(free.filter((p) => p.pos === 'BK' && dist(p, r) < 14)).sort((a, b) => b.r.kic - a.r.kic - (dist(a, r) < 25 ? 6 : 0) + (dist(b, r) < 25 ? 6 : 0))[0];
    plan.first = k.i; put(k, side * 4.5, 10);
    put(fw[0], side * 3, 4); put(fw[1], -side * 5, 5);
  } else if (kind === 'shift') {
    const h = halves[0], h2 = halves[1];
    plan.first = h.i; put(h, side * 6.5, 5);
    put(h2, side * 14, 7); put(fw.find((p) => p !== h && p !== h2), side * 4, 3.2);
    put(fw.filter((p) => p !== h && p !== h2)[1], -side * 6, 5.5);
    put(free.find((p) => p.role === 'FB'), side * 20, 10);
  } else {
    const f = fw[0];
    plan.first = f.i; put(f, side * 5.2, 6.5);
    put(fw[1], side * 9, 7); put(fw[2], -side * 5.5, 6.5);
    put(halves[0], side * 7.5, 10.5); put(halves[1], -side * 9, 9);
    put(free.find((p) => p.role === 'FB'), side * 2, 13);
  }
  // hitup: a forward runs hard and straight at the dummy half. crossover: a runner angles back inside, against the grain.
  // back: a decoy runs a flat line and the receiver stands deeper behind him.
  if (play && kind === 'hitup' && fw.length) {
    const f = fw[0], h = halves[0] ?? fw[1] ?? f, at = (z) => clamp(z, -W + 1.2, W - 1.2);
    if (play === 'hitup') { plan.first = f.i; plan.spots[f.i] = { z: r.z, depth: 1.2 }; }
    else if (play === 'crossover') { plan.first = h.i; plan.spots[h.i] = { z: at(r.z - side * 4.5 * S), depth: 2.2 }; }
    else { plan.first = h.i; plan.spots[h.i] = { z: r.z, depth: 7 }; if (f !== h) plan.spots[f.i] = { z: at(r.z + side * 6 * S), depth: 0.8 }; }
  }
  return plan;
}

function wantsFieldGoal(m, team, at) {
  const P = m.pitch, X = P.length / 2, L = hyp(X - at.x * dirOf(m, team), at.z), gap = m.score[team] - m.score[other(team)];
  if (L > 3.6 * P.ten || L < P.ten * 0.8 || Math.abs(at.z) > P.width * 0.3) return false;
  if (m.period > 2) return true;
  const late = m.time > m.half * 0.86 && (m.period === 2 ? gap >= -1 && gap <= 1 || gap === 6 : m.time > m.half * 0.94);
  return late;
}

// ---- Off the ball ----------------------------------------------------------------------------------------------

const go = (p, x, z, sprint) => { p.tx = x; p.tz = z; p.sprint = sprint; };

// Shape behind the ball while the ruck is being cleared.
function formUp(m, p) {
  const r = m.ruck, d = dirOf(m, p.team), W = m.pitch.width / 2, X = m.pitch.length / 2 + m.pitch.inGoal - 1, plan = m.plan;
  if (p.i === r.dh) return go(p, r.x - d * 1.1, r.z, dist(p, r) > 3);
  const s = plan.spots[p.i];
  let z, depth;
  if (s) ({ z, depth } = s);
  else { z = clamp(p.slot.z * (W - 1.4) + r.z * 0.12, -W + 1.2, W - 1.2); depth = 5 + Math.min(Math.abs(z - r.z), 30) * 0.12; }
  let x = r.x - d * depth;
  // The runner times his run to hit the ball on the move.
  if (plan.first === p.i && plan.kind === 'hitup' && !r.tap && ((r.stage === 'heel' && r.t > 0.14) || r.stage === 'wait' || r.stage === 'pick')) x = r.x - d * 1.4;
  x = clamp(x, -X, X);
  const far = hyp(x - p.x, z - p.z);
  go(p, x, z, far > 5 || (p.x - r.x) * d > 0 || (plan.first === p.i && far > 1.5));
}

// Support in open play: stay behind the ball, in a lane, and close to a man who has broken through.
function support(m, p, c, rank) {
  const d = dirOf(m, p.team), W = m.pitch.width / 2, X = m.pitch.length / 2 + m.pitch.inGoal - 1, s = m.plan?.team === p.team ? m.plan.spots[p.i] : null;
  let z = s ? s.z : clamp(p.slot.z * (W - 1.4) + c.z * 0.1, -W + 1.2, W - 1.2), depth;
  if (rank < 2 && (m.broke || !s)) {
    const w = p.z < c.z || (Math.abs(p.z - c.z) < 1 && p.i % 2) ? -1 : 1;
    z = clamp(c.z + w * (4.2 + rank * 2.5), -W + 1, W - 1);
    depth = 2.4 + rank * 1.2;
  } else {
    // Keep a pass width away from him.
    if (Math.abs(z - c.z) < 4) z = clamp(c.z + (z < c.z ? -4 : 4), -W + 1, W - 1);
    depth = 2.2 + Math.min(Math.abs(z - c.z), 34) * 0.17;
  }
  const x = clamp(c.x + c.vx * 0.3 - d * depth, -X, X), far = hyp(x - p.x, z - p.z);
  go(p, x, z, far > 1.6 && (Math.abs(p.z - c.z) < 26 || (p.x - c.x) * d > -1));
}

function defend(m, p, c, lv, info) {
  const d = dirOf(m, other(p.team)), P = m.pitch, X = P.length / 2, W = P.width / 2; // d: the way the attack is going
  const ahead = (p.x - c.x) * d, D = dist(p, c), late = m.phase !== 'play';
  if (late) {
    const r = m.ruck;
    if (p.duty === 'marker') {
      const k = p.lane, x = r.x + d * (1.25 + k * 0.95);
      return go(p, x, r.z + (k ? 0.35 : 0) * (m.plan?.side ?? 1), dist(p, r) > 4);
    }
    let x = m.line.x + d * 0.35, z = p.lane;
    if (p.duty === 'back') { x = d * Math.min(r.x * d + (m.set.last ? 30 : 21) * kickScale(m) + (P.ten - 6), X + 1); z = r.z * 0.6 + (m.plan?.side ?? 0) * 3; }
    if (p.duty === 'wing') { x = d * Math.min(m.line.x * d + 13 * kickScale(m), X + 0.5); z = Math.sign(p.slot.z) * (W - 6); }
    return go(p, x, z, hyp(x - p.x, z - p.z) > 2.2);
  }
  if (!p.onside) return go(p, m.line.x + d * 0.8, p.z, true); // get back first
  const hunter = info.hunters.indexOf(p);
  if (hunter >= 0 || (ahead < -0.4 && D < 14)) {
    // Run to where he will be. A man who has been passed chases across to cut him off.
    const v = topSpeed(p, true) * lv.speed;
    let t = D / v;
    for (let i = 0; i < 2; i++) t = Math.min(1.8, hyp(c.x + c.vx * t * lv.lead - p.x, c.z + c.vz * t * lv.lead - p.z) / v);
    let x = c.x + c.vx * t * lv.lead, z = c.z + c.vz * t * lv.lead;
    if (ahead > 2.5) x += d * 0.5; else if (ahead < -0.4) x += d * 0.8;
    return go(p, clamp(x, -X - P.inGoal, X + P.inGoal), clamp(z, -W, W), (ahead < 1 || D < lv.rush || m.broke || !m.plan));
  }
  if (p.duty === 'back') {
    const x = d * Math.min(c.x * d + 15 * kickScale(m), X - 0.5);
    return go(p, x, clamp(c.z * 0.82, -W + 2, W - 2), hyp(x - p.x, c.z * 0.82 - p.z) > 6);
  }
  if (p.duty === 'wing') {
    const x = d * Math.min(c.x * d + 12 * kickScale(m), X);
    return go(p, x, Math.sign(p.slot.z) * (W - 5), Math.abs(x - p.x) > 5);
  }
  if (p.duty === 'marker') return go(p, c.x + d * 1.4, lerp(p.z, c.z, 0.7), D > 5);
  // The line: come up together, slide with the ball, and look after the man opposite.
  let z = clamp(p.lane + clamp(c.z - m.ref.z, -20, 20) * (0.5 + 0.28 * lv.lead), -W + 1.4, W - 1.4), best = 5.5, man = null;
  for (const o of m.players) {
    if (o.team === p.team || o === c || !fit(o) || (o.x - c.x) * d < -14) continue;
    const g = Math.abs(o.z - z);
    if (g < best) { best = g; man = o; }
  }
  if (man) z = lerp(z, man.z + Math.sign(c.z - man.z) * 0.9, 0.3 + 0.35 * lv.lead);
  const x = d * Math.min(Math.max(m.front * d, c.x * d + 0.8), X + 0.3);
  go(p, x, z, hyp(x - p.x, z - p.z) > (lv.lead > 0.9 ? 1.6 : 2.6));
}

// The defensive line moves up as one.
export function moveLine(m) {
  const team = other(attackers(m)), d = dirOf(m, other(team)), lv = levelOf(m, team), b = m.ball;
  const to = b.x * d + 1, now = m.front * d;
  m.front = d * (now > to ? Math.max(to, now - lv.up * DT) : Math.min(to, now + 7 * DT));
}

// A ball in the air or on the ground: who goes for it, who covers.
function loose(m, team, lv) {
  const b = m.ball, k = b.kick, ours = k ? k.team === team : false, d = dirOf(m, team), P = m.pitch, X = P.length / 2;
  const mates = m.players.filter((p) => p.team === team && fit(p));
  const can = mates.filter((p) => p.onside && p.act?.type !== 'down').sort((a, c) => a.chase.t - c.chase.t || dist(a, a.chase) - dist(c, c.chase));
  const land = can[0]?.chase ?? b, n = k ? (ours ? 3 : 1) : b.pass ? 1 : 2, spot = { x: land.x, z: land.z, vx: 0, vz: 0 };
  let rank = 0;
  for (const p of mates) {
    const at = can.indexOf(p);
    if (at >= 0 && at < n) {
      let { x, z } = p.chase;
      if (at > 0 && !ours) x -= d * 3.5 * at;                       // cover behind the catcher
      if (at > 0 && ours) z += (at % 2 ? 1.6 : -1.6);
      go(p, x, z, hyp(x - p.x, z - p.z) > 0.8);
    } else if (ours) {
      if (!p.onside) { go(p, p.x, p.z, false); continue; }           // in front of the kicker: stand still
      const lead = X * 2;
      const x = d * Math.min(p.x * d + 5, land.x * d - 1.5, lead), z = p.duty === 'back' ? land.z * 0.4 : clamp(p.slot.z * (P.width / 2 - 4) * 0.8 + land.z * 0.25, -P.width / 2 + 2, P.width / 2 - 2);
      if (p.duty === 'back') go(p, d * Math.min(land.x * d - 18, p.x * d + 4), z, false); else go(p, x, z, true);
    } else support(m, p, spot, 2 + rank++);
  }
}

// ---- With the ball -----------------------------------------------------------------------------------------------

const S = (m) => clamp(m.pitch.width / 68, 0.6, 1);

// Pick a kick for the last tackle from where we are.
function chooseKick(m, p, lv) {
  const d = dirOf(m, p.team), P = m.pitch, X = P.length / 2, W = P.width / 2, up = p.x * d, to = X - up, R = rnd(m), err = lv.err;
  const o = { type: 'kick', err };
  if (wantsFieldGoal(m, p.team, p) && R < 0.8) return { ...o, kind: 'drop' };
  if (to < 3.1 * P.ten) {
    const wing = (rnd(m) < 0.5 ? -1 : 1) * (W - 5);
    if (R < 0.42) return { ...o, kind: 'grubber', tx: (X + P.inGoal * 0.25) * d, tz: clamp(p.z + (rnd(m) - 0.5) * 22 * S(m), -W + 3, W - 3) };
    const tz = Math.abs(wing - p.z) < bombRange(m, p) ? wing : p.z * 0.5;
    return { ...o, kind: 'bomb', tx: (X - 1 + rnd(m) * 3) * d, tz: R < 0.7 ? tz : clamp(p.z + rndN(m) * 8, -W + 4, W - 4) };
  }
  const reach = puntRange(m, p) * (0.86 + rnd(m) * 0.1);
  const own40 = up < -X + 4 * P.ten && up > -X + 1.2 * P.ten;
  if (own40 && p.r.kic > 62 && R < 0.16) {
    // 40/20: land it infield and let it run out.
    const zs = Math.sign(p.z) || (R < 0.08 ? 1 : -1), dz = W - 4.5 - p.z * zs, ax = Math.sqrt(Math.max(reach * reach * 1.12 - dz * dz, 100));
    return { ...o, kind: 'punt', tx: d * Math.min(up + ax, X - P.ten * 0.6), tz: zs * (W - 4.5 * S(m)) };
  }
  if (R > 0.86) return { ...o, kind: 'bomb', tx: d * Math.min(up + bombRange(m, p) * 0.95, X - 4), tz: clamp(p.z + rndN(m) * 14, -W + 6, W - 6) };
  // Long and to the corner their back men have left.
  let z = 0, bs = -1;
  for (const c of [-0.6, -0.3, 0.3, 0.6]) {
    let g = 40;
    for (const q of m.players) if (q.team !== p.team && fit(q)) g = Math.min(g, hyp(q.x - d * Math.min(up + reach, X - 4), q.z - c * W));
    g += rnd(m) * 6;
    if (g > bs) { bs = g; z = c * W; }
  }
  const dz = z - p.z, ax = Math.sqrt(Math.max(reach * reach - dz * dz, 60));
  return { ...o, kind: 'punt', tx: d * Math.min(up + ax, X - 3), tz: z };
}

// Decide what to do with the ball. Returns an order, or null.
function onBall(m, p, lv) {
  const d = dirOf(m, p.team), P = m.pitch, X = P.length / 2, W = P.width / 2, up = p.x * d, r = m.ruck, plan = m.plan, set = m.set;
  const press = nearestOpp(m, p), mine = set.team === p.team, last = mine && set.last;
  p.thinkT -= DT;
  go(p, p.x + p.dirX * 6, p.z + p.dirZ * 6, true);

  // In goal: theirs, put it down; ours, get out or make it dead.
  if (up > X + 0.25) {
    p.tx = p.x + d * 1.5; p.tz = p.z - Math.sign(p.z) * 5;
    return press < 5 || Math.abs(p.z) < 4 || up > X + P.inGoal * 0.6 ? { type: 'ground' } : null;
  }
  if (up < -X && p.fromKick && p.gotT > 0.15 && press < 6) {
    if (p.runOut !== m.set) { p.runOut = rnd(m) < 0.5 ? m.set : null; if (!p.runOut) return { type: 'ground' }; }
  }

  // Dummy half: straight away.
  if (r && !r.served && p.i === r.dh && r.team === p.team) {
    r.served = true;
    const f = m.players[plan.first];
    if (plan.kind !== 'dart' && f && ready(f) && (f.x - p.x) * d < 0.8 && dist(f, p) < 20) return { type: 'pass', to: f.i, err: lv.err * 0.8 };
    p.thinkT = 0.05; p.dirX = d; p.dirZ = (plan.side || 1) * 0.35;
    return null;
  }
  // The kicker lines it up unless somebody is on him.
  if (last || (plan?.kind === 'kick' && plan.first === p.i && mine)) {
    const kicker = plan?.first === p.i && plan.kind === 'kick';
    if ((kicker && (p.gotT > 0.3 || press < 4)) || (last && !kicker && p.r.kic > 45 && X - up > 0.9 * P.ten && (press < 5 || p.gotT > 0.8) && rnd(m) < 0.12)) return chooseKick(m, p, lv);
    if (kicker) { p.dirX = d * 0.4; p.dirZ = 0; p.sprint = false; return null; }
  }
  if (p.thinkT > 0) return null;
  p.thinkT = lv.think * (0.7 + rnd(m) * 0.6);

  // Look around for the best way forward.
  let bestDir = null, bs = -1e9;
  for (let k = -5; k <= 5; k++) {
    const a = k * 0.24, ux = Math.cos(a) * d, uz = Math.sin(a), len = 8;
    let s = Math.cos(a) * 2.6 + (ux * p.dirX + uz * p.dirZ) * 0.3;
    for (const o of m.players) {
      if (o.team === p.team || !ready(o)) continue;
      const g = segDist({ x: o.x + o.vx * 0.3, z: o.z + o.vz * 0.3 }, p, { x: p.x + ux * len, z: p.z + uz * len });
      if (g.d < 3) s -= (3 - g.d) * (1.2 - g.t * 0.6);
    }
    const ez = p.z + uz * 7;
    if (Math.abs(ez) > W - 1.5) s -= (Math.abs(ez) - W + 1.5) * 1.6;
    if (X - up < 14) s -= Math.abs(ez) * 0.015;
    if (s > bs) { bs = s; bestDir = { x: ux, z: uz }; }
  }

  // Pass? Only to somebody better off. Forwards on a hit-up mostly take the tackle.
  const mySpace = room(m, p), runner = plan?.kind === 'hitup' && plan.first === p.i && r?.team === p.team && !m.broke;
  let q = null, ps = -1e9;
  if (press > 0.9 && p.gotT > (p.pos === 'HF' ? 0.14 : 0.32)) for (const o of m.players) {
    if (o.team !== p.team || o === p || !ready(o)) continue;
    const back = (p.x - o.x) * d, L = dist(p, o);
    if (back < 0.3 || L < 2 || L > 21) continue;
    const clear = laneClear(m, p.team, p, o);
    if (clear < 0.9) continue;
    let s = Math.min(room(m, o), 12) - back * 0.35 - Math.max(0, L - 12) * 0.25 + rndN(m) * 0.8 * lv.err;
    if (plan?.kind === 'shift' && !m.broke && Math.sign(o.z - p.z) === plan.side) s += 1.6;
    if (o.pos === 'BK') s += 0.4;
    if (o.star && m.human[p.team]) s += 0.6; // look for Joey
    if (s > ps) { ps = s; q = o; }
  }
  if (q) {
    // The more often it has been thrown about already, the better the pass has to be.
    const spare = plan?.kind === 'shift' ? 2 : 0;
    const need = (press < 2.5 ? 1 : press < 5 ? 2 : 4) + (runner ? 7 : p.pos === 'FW' ? 2.5 : 0) + Math.max(0, m.passes - spare) * 1.4 + (m.broke && press > 4 ? 4 : 0);
    if (ps > mySpace + need && rnd(m) < 0.8) return { type: 'pass', to: q.i, err: lv.err };
  }
  p.dirX = bestDir.x; p.dirZ = bestDir.z;
  // Now and then a dummy: a fake pass that makes the defenders close by hesitate.
  if (press < 2.4 && p.skillCd <= 0 && rnd(m) < lv.step * 0.1) return { type: 'step', x: p.dirX, z: p.dirZ, dummy: true };
  // Feet or fend when somebody is about to arrive.
  if (press < 2.6 && p.skillCd <= 0 && rnd(m) < lv.step * (0.25 + (p.r.agi + p.r.str - 110) / 160)) {
    const strong = p.r.str > p.r.agi + 8;
    return { type: 'step', x: strong ? d : p.dirX * 0.3, z: strong ? 0 : Math.sign(p.dirZ || rnd(m) - 0.5) };
  }
  return null;
}

// ---- Running every brain -------------------------------------------------------------------------------------------

/**
 * Sets tx, tz and sprint for everyone, and gives orders for players no human is steering.
 * act false: only work out positions (used to place teams after a stoppage).
 */
export function runBrains(m, act = true) {
  const b = m.ball, play = m.phase === 'play', team = attackers(m), lvA = levelOf(m, team), lvD = levelOf(m, other(team));
  if (play && b.owner < 0 && b.target < 0) {
    loose(m, 0, levelOf(m, 0)); loose(m, 1, levelOf(m, 1));
    return;
  }
  // The defence sees a pass a moment late.
  let c = m.players[b.owner >= 0 ? b.owner : b.target] ?? { x: b.x, z: b.z, vx: 0, vz: 0, i: -1 };
  if (!play) c = { x: m.ruck.x, z: m.ruck.z, vx: 0, vz: 0, i: -1 };
  if (play) {
    if (m.seen !== c.i) { m.seenT += DT; if (m.seenT > lvD.react || !m.players[m.seen] || m.players[m.seen].team !== team) { m.seen = c.i; m.seenT = 0; } } else m.seenT = 0;
  } else { m.seen = -1; m.seenT = 0; }
  const seen = m.players[m.seen] ?? c, d = dirOf(m, team);

  const def = m.players.filter((p) => p.team !== team && fit(p)), info = { hunters: [] };
  if (play) {
    moveLine(m);
    const cost = (p) => dist(p, { x: seen.x + seen.vx * 0.35, z: seen.z + seen.vz * 0.35 }) + ((p.x - seen.x) * d < 0 ? 3 : 0) + (p.duty === 'back' && !m.broke ? 5 : 0) + (p.act?.lock ? 6 : 0);
    const close = def.filter((p) => p.onside && (!m.steered[p.i] || resting(m, p))).map((p) => [cost(p), p]).sort((a, z) => a[0] - z[0]);
    const n = lvD.press + (m.broke ? 2 : 0) + (m.plan ? 0 : 2), reach = m.broke ? 60 : (m.plan ? 5.5 : 17) + lvD.press * 1.5;
    info.hunters = close.slice(0, n).filter(([s]) => s < reach).map(([, p]) => p);
  }
  const mates = m.players.filter((p) => p.team === team && fit(p) && p.i !== c.i).sort((a, z) => dist(a, c) - dist(z, c));
  mates.forEach((p, k) => (play ? support(m, p, c, k) : formUp(m, p)));
  if (play && b.target >= 0 && b.owner < 0) { const p = m.players[b.target]; go(p, p.chase.x, p.chase.z, dist(p, p.chase) > 1); }
  for (const p of def) {
    defend(m, p, seen, lvD, info);
    if (!act || !play || m.steered[p.i] || p.act || b.owner < 0 || !p.onside) continue;
    const k = m.players[b.owner], D = dist(p, k);
    if (p.tackleCd > 0 || D > 2.1) continue;
    if (m.tk && m.tk.by.length > (k.r.str > 80 ? 2 : 1)) continue;
    const behind = (p.x - k.x) * d < -0.3;
    if (D < 1.45 || (behind && rnd(m) < 0.5)) {
      if (rnd(m) < lvD.tackle * DT * (k.guard > 0 ? 0.55 : 1)) startTackle(m, p, m.tk ? 'tackle' : !behind && rnd(m) < lvD.big ? 'hit' : D > 1.45 || rnd(m) < 0.14 ? 'dive' : 'tackle');
    }
  }
  if (!act || !play || b.owner < 0) return;
  const k = m.players[b.owner];
  if (m.steered[k.i] || k.act?.lock) return;
  const o = onBall(m, k, lvA);
  if (o) orderBall(m, k, o);
}

// After a stoppage: everybody straight to where the brains want them.
export function placeTeams(m) {
  runBrains(m, false);
  for (const p of m.players) {
    if (!fit(p)) { p.x = (p.team ? 1 : -1) * (5 + p.slot.num * 0.35); p.z = -m.pitch.width / 2 - 2.6; p.vx = p.vz = 0; continue; }
    p.act = null; p.guard = 0; p.vx = p.vz = 0; p.onside = true;
    if (p.i === m.ruck.pl || (m.ruck.tap && p.i === m.ruck.dh)) { p.x = m.ruck.x; p.z = m.ruck.z; } else { p.x = p.tx; p.z = p.tz; }
    p.face = p.i === m.ruck.pl || p.i === m.ruck.dh ? Math.atan2(dirOf(m, p.team), 0) : Math.atan2(m.ruck.x - p.x || 0.01, m.ruck.z - p.z);
  }
  m.cut++;
}

// Steering towards a spot, slowing down on arrival.
export function steer(p) {
  const dx = p.tx - p.x, dz = p.tz - p.z, L = hyp(dx, dz);
  if (L < 0.25) return { x: 0, z: 0 };
  const k = Math.min(1, L / 1.6) / L;
  return { x: dx * k, z: dz * k };
}

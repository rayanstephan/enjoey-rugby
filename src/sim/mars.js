// Ridiculous Mode, the other two: a person's Big hit sends the runner to Mars and back, and a try is a flying slam.
// Everybody stands still while he is away: match.js only calls runMars() until he has landed. What it looks like: src/render/mars.js.
import { DT } from './constants.js';
import { clamp, dist } from './util.js';
import { dirOf, fit } from './kicks.js';
import { COMET } from './comet.js';

export const MARS = {
  freeze: 0.6,   // seconds: the moment of the hit, held still
  up: 1.05,      // out of the stadium
  trip: 1.9,     // through space
  crash: 1.35,   // into Mars, and off it again
  home: 1.5,     // the way back
  down: 0.85,    // out of the sky on to the field
  reach: 0.5,    // metres: how much further than an ordinary big hit it reaches
  back: 6,       // metres from where he was hit to where he comes down
  out: 9,        // seconds he lies there, knocked out, and his side is a man short
};
const T = [MARS.freeze, MARS.up, MARS.trip, MARS.crash, MARS.home, MARS.down];
// Which part of it t is in, and how much of that part has gone: 0 hit, 1 up, 2 space, 3 Mars, 4 home, 5 down.
export function marsAt(t) { let i = 0; while (i < 5 && t >= T[i]) t -= T[i++]; return { part: i, k: clamp(t / T[i], 0, 1), t }; }
export const marsTime = T.reduce((a, b) => a + b, 0);
const LAST = marsTime - MARS.down;

export function toMars(m, p, c) {
  const b = m.ball, L = dist(p, c) || 1, ux = (c.x - p.x) / L, uz = (c.z - p.z) / L, X = m.pitch.length / 2 + m.pitch.inGoal - 2, Z = m.pitch.width / 2 - 2;
  m.tk = null; for (const q of m.players) if (q.act?.type === 'tackled' || (q.act?.made && q.i !== p.i)) q.act = { type: 'getup', t: 0, dur: 0.5, lock: true };
  Object.assign(b, { owner: -1, held: false, target: -1, pass: null, kick: null, knock: null, last: c.i, lastTeam: c.team, blockT: 0, tried: [], freeT: 0, vx: -ux * 1.2, vy: 2.5, vz: -uz * 1.2, tum: 6 }); b.y = Math.max(b.y, 0.9); m.predT = 0;
  c.act = { type: 'mars', t: 0, dur: 99, lock: true }; c.guard = 0; c.vx = c.vz = 0; c.face = Math.atan2(-ux, -uz);
  p.act = { type: 'hit', t: 0.12, dur: 0.5, lock: true, tried: true }; p.vx = p.vz = 0; p.face = Math.atan2(ux, uz);
  m.mars = { t: 0, on: c.i, by: p.i, x0: c.x, z0: c.z, ux, uz, x: clamp(c.x + ux * MARS.back, -X, X), z: clamp(c.z + uz * MARS.back, -Z, Z) };
  m.events.push({ type: 'mars', p: p.i, on: c.i, team: p.team });
}

// skip: the person playing alone has seen enough.
export function runMars(m, skip) {
  const k = m.mars, was = marsAt(k.t).part; if (skip && k.t > 1 && k.t < LAST) k.t = LAST; else k.t += DT;
  const now = marsAt(k.t).part; if (now !== was) m.events.push({ type: 'marspart', part: now });
  if (k.t < marsTime) return;
  const c = m.players[k.on], left = m.players.filter((q) => q.team === c.team && fit(q)).length; m.mars = null; m.cut++; c.x = k.x; c.z = k.z; c.vx = c.vz = 0; c.act = { type: 'down', t: 0, dur: 1.6, lock: true, fall: true };
  if (left > COMET.least[m.format]) { c.act.dur = 999; c.ko = true; c.bin = MARS.out; }
  (m.craters ??= []).push({ x: k.x, z: k.z }); if (m.craters.length > COMET.craters) m.craters.shift();
  for (const q of m.players) q.onside = true;
  m.events.push({ type: 'marsback', p: k.on, by: k.by, x: k.x, z: k.z, out: !!c.ko });
}

// ---- The flying try -------------------------------------------------------------------------------

export const SLAM = { crouch: 0.2, air: 1.5, high: 6.5, near: 3.4, into: 2.6, shove: 3.6 }; // seconds, seconds, metres up, how near the line he takes off, how far over it he comes down, whom he knocks over
export const nearLine = (m, p) => p.x * dirOf(m, p.team) > m.pitch.length / 2 - SLAM.near;
export function startSlam(m, p) {
  const d = dirOf(m, p.team), X = m.pitch.length / 2, up = p.x * d, to = clamp(Math.max(up + 1.5, X + SLAM.into), X + 1, Math.max(up, X + m.pitch.inGoal - 1.4));
  if (m.tk) { const by = m.tk.by; m.tk = null; for (const i of by) m.players[i].act = { type: 'down', t: 0, dur: 1, lock: true, fall: true }; }
  p.vx = (d * (to - up)) / SLAM.air; p.vz = clamp(-p.z * 0.25, -2, 2); if (Math.abs(p.z) > m.pitch.width / 2 - 1.5) p.vz = -Math.sign(p.z) * 1.5; p.guard = 0;
  p.act = { type: 'slam', t: 0, dur: SLAM.crouch + SLAM.air, lock: true, vx: p.vx, vz: p.vz }; p.face = Math.atan2(p.vx, p.vz); m.events.push({ type: 'slam', p: p.i, team: p.team });
}
// Down he comes: the ordinary grounding, from the last metre and a half.
export function runSlam(m, p, a) {
  if (a.t < SLAM.crouch) { p.vx = p.vz = 0; return; } p.vx = a.vx; p.vz = a.vz; if (a.t < a.dur) return;
  p.act = { type: 'ground', t: 0, dur: 0.95, hit: 0.1, lock: true, slam: true, order: { type: 'ground' } }; p.vx *= 0.3; p.vz *= 0.3;
}
export function shove(m, p) { for (const q of m.players) if (q.team !== p.team && fit(q) && dist(q, p) < SLAM.shove && !q.act?.lock) { const L = dist(q, p) || 1; q.vx = ((q.x - p.x) / L) * 6; q.vz = ((q.z - p.z) / L) * 6; q.act = { type: 'down', t: 0, dur: 1.2, lock: true, fall: true }; } }

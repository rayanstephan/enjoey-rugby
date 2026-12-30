// Ridiculous Mode, a person's three powers (the owner's picks, 31 December 2026). Pressed with their own buttons, sent as `play` 11, 12 and 13.
//   boomerang  thrown with the ball in hand: it flies once round behind the defence, knocks over whoever it meets, and comes back to him
//   clones     his whole team turns into Joeys, as good as he is, until the set is over
//   stomp      only a Joey of the largest size: he jumps, and when he lands the ground shakes and everybody near him falls over
// All of it is plain data in m.power: what is on, and how long until each can be used again. What it looks like: src/render/powers.js.
import { DT } from './constants.js';
import { dirOf, fit, release } from './kicks.js';
import { clamp, dist } from './util.js';

export const POWERS = {
  boomerang: { time: 2.5, out: 26, wide: 15, high: 2.0, hit: 1.5, wait: 14 },  // seconds in the air; metres forward and to the side; how high; how near it knocks a man over; seconds before the next
  clones: { wait: 45, bonus: 4 },                                            // seconds after they have gone; what each of them has on top of Joey's own ratings
  stomp: { size: 3.05, up: 0.3, land: 0.95, dur: 1.35, high: 3.2, near: 12, down: 2.1, wait: 9 }, // the smallest size that can; when he leaves the ground and lands; how high; how far the ground shakes; how long they stay down
};
export const KIND = { 11: 'boomerang', 12: 'clones', 13: 'stomp' };
export const newPower = () => ({ clones: -1, set: 0, wait: [{ boomerang: 0, clones: 0, stomp: 0 }, { boomerang: 0, clones: 0, stomp: 0 }] });

// Can player p of a person use it now? Used by the rules and by the buttons.
export function can(m, p, kind) {
  if (!m.ridiculous || !p || m.power.wait[p.team][kind] > 0 || m.mars || m.ball.comet) return false; const b = m.ball, mine = b.owner >= 0 ? m.players[b.owner].team === p.team : b.boom ? b.boom.team === p.team : false;
  if (kind === 'clones') return m.power.clones < 0 && m.players.some((q) => q.team === p.team && q.star) && (mine || (m.phase === 'ruck' && m.ruck?.team === p.team)) && ['play', 'ruck'].includes(m.phase);
  if (m.phase !== 'play' || p.act?.lock || m.tk?.on === p.i) return false;
  return kind === 'boomerang' ? b.owner === p.i : p.star && (p.size ?? 1) >= POWERS.stomp.size;
}
export function use(m, p, kind) {
  if (!can(m, p, kind)) return false; const W = m.power.wait[p.team]; W[kind] = POWERS[kind].wait;
  if (kind === 'boomerang') throwBoom(m, p); else if (kind === 'clones') { m.power.clones = p.team; const s = m.players.find((q) => q.team === p.team && q.star); for (const q of m.players) if (q.team === p.team && !q.star) { q.own = q.r; q.was1 = q.size ?? 1; q.size = s.size ?? 1; q.r = Object.fromEntries(Object.entries(s.r).map(([k, v]) => [k, typeof v === 'number' ? Math.min(99, v + POWERS.clones.bonus) : v])); } m.events.push({ type: 'clones', team: p.team, on: true }); }
  else { p.act = { type: 'stomp', t: 0, dur: POWERS.stomp.dur, lock: true, vx: p.vx * 0.5, vz: p.vz * 0.5 }; m.events.push({ type: 'stomp', p: p.i, team: p.team }); }
  return true;
}

function throwBoom(m, p) {
  const b = m.ball, d = dirOf(m, p.team), side = p.z > 0 ? -1 : 1; release(m, p, { vx: 0, vy: 0, vz: 0 }, { sx: 0, sy: 0, sz: 0 }, p.i);
  Object.assign(b, { pass: null, kick: null, knock: null, spiral: false, tum: 0, boom: { t: 0, by: p.i, team: p.team, x0: p.x, z0: p.z, d, side } }); p.act = { type: 'pass', side, t: 0, dur: 0.36, hit: 0.02 }; m.events.push({ type: 'boomerang', p: p.i, team: p.team });
}
// Out behind them and back, always ending in his hands wherever he has run to. Nobody else can catch it. catchIt: gather() of actions.js.
export function runBoom(m, catchIt) {
  const b = m.ball, o = b.boom, B = POWERS.boomerang, p = m.players[o.by], P = m.pitch; o.t += DT; const u = clamp(o.t / B.time, 0, 1), a = u * Math.PI * 2, home = u * u, X = P.length / 2 + P.inGoal, W = P.width / 2 + 4;
  const x = clamp(o.x0 + (p.x - o.x0) * home + (o.d * B.out * (1 - Math.cos(a))) / 2, -X, X), z = clamp(o.z0 + (p.z - o.z0) * home + o.side * B.wide * Math.sin(a), -W, W), y = 1.15 + (B.high - 1.15) * Math.sin(u * Math.PI); b.vx = (x - b.x) / DT; b.vz = (z - b.z) / DT; b.vy = 0; b.x = x; b.y = y; b.z = z; b.freeT = 0; b.target = p.i; b.phi = 0;
  if (u > 0.08) for (const q of m.players) if (q.team !== o.team && fit(q) && !q.act?.lock && dist(q, b) < B.hit) { const L = dist(q, b) || 1; q.vx = ((q.x - b.x) / L) * 4; q.vz = ((q.z - b.z) / L) * 4; q.act = { type: 'down', t: 0, dur: 1.3, lock: true, fall: true }; q.tackleCd = 1; m.events.push({ type: 'bonk', p: q.i }); }
  if (u < 1) return; if (!fit(p)) { b.boom = null; return; } if (p.act?.lock && o.t < B.time + 1.5) { b.x = p.x; b.z = p.z; b.y = 1.6; b.vx = b.vz = 0; return; }
  b.boom = null; b.vx = b.vy = b.vz = 0; p.act = null; catchIt(m, p); m.events.push({ type: 'catch', p: p.i });
}

export function runStomp(m, p, a) {
  const S = POWERS.stomp; if (a.t < S.land) { p.vx = a.t < S.up ? p.vx * 0.8 : a.vx; p.vz = a.t < S.up ? p.vz * 0.8 : a.vz; } else { p.vx *= 0.7; p.vz *= 0.7; } if (a.hit || a.t < S.land) return; a.hit = true; let n = 0; const b = m.ball;
  for (const q of m.players) { if (q === p || !fit(q)) continue; const L = dist(q, p); if (L > S.near) continue; const k = 1 - L / S.near; if (b.owner === q.i) { if (q.team === p.team) continue; release(m, q, { vx: (rnd3(m, q.i) - 0.5) * 4, vy: 4, vz: (rnd3(m, q.i + 7) - 0.5) * 4 }, { sx: 4, sy: 0, sz: 4 }); b.blockT = 0.8; m.set.open = false; m.events.push({ type: 'loose', p: q.i }); } n++; m.tk = null; q.vx = ((q.x - p.x) / (L || 1)) * (1 + 4 * k); q.vz = ((q.z - p.z) / (L || 1)) * (1 + 4 * k); q.act = { type: 'down', t: 0, dur: (q.team === p.team ? 0.7 : 1.1) + (S.down - 1.1) * k, lock: true, fall: true }; q.tackleCd = 1.5; }
  m.events.push({ type: 'quake', p: p.i, team: p.team, x: p.x, z: p.z, n });
}
const rnd3 = (m, i) => { const v = Math.sin((m.tick + i * 13.7) * 12.9898) * 43758.5453; return v - Math.floor(v); };

// Every step: the waits run down, and the clones go when the set is over.
export function runPowers(m) {
  const w = m.power; for (const t of w.wait) for (const k in t) if (t[k] > 0 && (k !== 'clones' || w.clones < 0) && ['play', 'ruck'].includes(m.phase)) t[k] = Math.max(0, t[k] - DT);
  const b = m.ball; if (b.boom && (b.owner >= 0 || (m.phase !== 'play' && m.phase !== 'dead'))) b.boom = null;
  if (w.clones >= 0) { const T = w.clones, over = (m.set.team !== T && b.owner >= 0 && m.players[b.owner].team !== T) || ['score', 'half', 'full', 'set', 'scrum', 'goalkick'].includes(m.phase); if (over) { for (const q of m.players) if (q.own) { q.r = q.own; q.own = null; q.size = q.was1; } w.clones = -1; m.events.push({ type: 'clones', team: T, on: false }); } }
}

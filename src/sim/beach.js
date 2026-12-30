// Beach Drill (the owner's idea, 31 December 2026): Joey stands on the sand at Huskisson Beach and kicks the ball out to a friend in the water.
// He turns any way he likes, holds Kick for the strength and lets go. The friend swims for it; each ball he catches is a point.
// It is played inside an ordinary match object (m.drill.kind 'beach'), so the panel, the result card and the medals are those of the other drills,
// but match.js hands every step to runBeach(). The sea is on the +x side: the water's edge is at x = BEACH.edge. What it looks like: src/render/beach.js.
import { DT, BALL_R } from './constants.js';
import { flyBall, newBall } from './ball.js';
import { clamp, dist, hyp, rnd, wrap } from './util.js';

export const BEACH = {
  edge: 7,                                   // where the water starts; Joey stands at 0, 0
  water: -0.2,                              // how far the sea lies below the sand he stands on
  turn: 1.5, fine: 0.35,                     // radians a second: how quickly he turns, and how gently at first
  near: 12, far: 46,                         // metres: the weakest and the strongest kick
  climb: 0.82,                               // radians: how steeply it goes up
  fill: 1.15,                                // seconds for the strength to fill; held on, it goes down again
  swim: { easy: 2.3, medium: 1.8, hard: 1.35 }, // metres a second: how quickly the friend gets to it
  reach: 1.05, high: 1.9,                    // how far he reaches sideways, and how high above the water
  rounds: 10, wait: 1.5, toss: 1.25,         // kicks; seconds after a miss; seconds for the ball to be thrown back
};
const deep = (x) => x > BEACH.edge + 5; // far enough out to swim

export function startBeach(m) {
  const d = m.drill; for (const p of m.players) { p.bin = 1e9; p.act = null; p.vx = p.vz = 0; }
  const me = m.players.find((p) => p.team === 0 && p.star) ?? m.players[0], pal = m.players[m.format];
  for (const p of [me, pal]) { p.bin = 0; p.onside = true; p.guard = 0; }
  Object.assign(me, { x: 0, z: 0, face: Math.PI / 2 }); d.who = me.i; d.foe = pal.i; const c = m.controllers[0]; c.player = me.i; c.charge = -1; c.buffer = null;
  Object.assign(pal, { x: 24, z: 0, face: -Math.PI / 2 }); m.phase = 'play'; m.phaseT = 0; m.restart = null; m.ruck = null; m.tk = null; m.cut++;
  m.beach = { stage: 'aim', t: 0, yaw: Math.PI / 2, power: 0, hold: 0, push: 0, spot: null, last: null, gone: 0 }; next(m);
}

// A new place for the friend, not too far from the last one: further out and further round as the drill goes on. He is told while the ball is on its way back.
function place(m, round) {
  const k = (round - 1) / (m.drill.of - 1), B = m.beach, wide = 0.35 + 0.6 * k, was = B.go ?? { x: 24, z: 0 }; let best = null, most = -1;
  for (let i = 0; i < 10; i++) { const a = (rnd(m) * 2 - 1) * wide, r = 18 + rnd(m) * (9 + 12 * k), q = { x: Math.max(BEACH.edge + 6, Math.cos(a) * r), z: Math.sin(a) * r }, L = dist(q, was), good = L < 17 ? L : 17 - L; if (deep(Math.cos(a) * r) && good > most) { most = good; best = q; } } B.go = best ?? { x: 24, z: 4 };
}
function next(m) {
  const d = m.drill, B = m.beach, pal = m.players[d.foe], me = m.players[d.who]; d.round++; d.open = true; d.t = 0; if (B.told !== d.round) place(m, d.round); B.told = d.round;
  B.stage = 'aim'; B.t = 0; B.hold = 0; B.power = 0; B.spot = null; pal.act = null; me.act = null; const c = m.controllers[0]; c.charge = -1;
  Object.assign(m.ball, newBall(), { owner: me.i, held: true, x: me.x, y: 1, z: me.z, last: me.i, lastTeam: 0 });
}

// The speed that makes a kick come down D metres away.
export function speedTo(D) { let lo = 4, hi = 40; for (let i = 0; i < 18; i++) { const v = (lo + hi) / 2, b = { ...newBall(), y: 0.8, vx: v * Math.cos(BEACH.climb), vy: v * Math.sin(BEACH.climb), spiral: true }; for (let n = 0; n < 600 && !flyBall(b, DT); n++); if (b.x > D) hi = v; else lo = v; } return (lo + hi) / 2; }

export function runBeach(m, inp) {
  const d = m.drill, B = m.beach, b = m.ball, me = m.players[d.who], pal = m.players[d.foe], c = m.controllers[0], was = c.prev, any = (i) => i.kick || i.bomb || i.pass || i.step; c.prev = { ...inp }; B.t += DT; d.t += DT;
  // The friend: swims to his place, then to the ball.
  { const to = B.spot && b.owner < 0 && B.stage === 'fly' ? B.spot : B.go, dx = to.x - pal.x, dz = to.z - pal.z, L = hyp(dx, dz), top = B.stage === 'fly' ? BEACH.swim[m.difficulty] : 8.5, v = pal.act?.type === 'catch' ? 0 : Math.min(top, L * 3), k = Math.min(1, DT * 5); pal.vx += ((L ? dx / L : 0) * v - pal.vx) * k; pal.vz += ((L ? dz / L : 0) * v - pal.vz) * k; pal.x = Math.max(BEACH.edge + 4, pal.x + pal.vx * DT); pal.z += pal.vz * DT; const want = v > 1.6 && B.stage !== 'fly' ? Math.atan2(dx, dz) : Math.atan2((b.owner < 0 ? b.x : me.x) - pal.x, (b.owner < 0 ? b.z : me.z) - pal.z); pal.face = wrap(pal.face + clamp(wrap(want - pal.face), -5 * DT, 5 * DT)); }
  for (const p of [me, pal]) if (p.act) { p.act.t += DT; if (p.act.t > p.act.dur) p.act = null; }

  if (B.stage === 'aim') {
    B.push = Math.abs(inp.x) > 0.15 ? Math.min(1, B.push + DT / 0.6) : 0; B.yaw = wrap(B.yaw - inp.x * (BEACH.fine + (BEACH.turn - BEACH.fine) * B.push) * DT * (c.charge >= 0 ? 0.4 : 1)); me.face = B.yaw; me.vx = me.vz = 0;
    if (any(inp) && !any(was) && B.t > 0.3) { B.hold = 0; c.charge = 0; }
    if (c.charge >= 0) { B.hold += DT; const u = (B.hold / BEACH.fill) % 2; B.power = u < 1 ? u : 2 - u; c.charge = B.power * 0.8; // the bar on the screen (CHARGE_TIME)
      if (!any(inp)) { B.stage = 'run'; B.t = 0; B.power = Math.max(0.03, B.power); c.charge = -1; me.act = { type: 'kick', kind: 'punt', t: 0, dur: 0.75, hit: 0.32, power: B.power }; } }
  } else if (B.stage === 'run') {
    if (B.t >= 0.32) { const D = BEACH.near + (BEACH.far - BEACH.near) * B.power, v = speedTo(D), h = v * Math.cos(BEACH.climb), ux = Math.sin(B.yaw), uz = Math.cos(B.yaw); Object.assign(b, { owner: -1, held: false, x: me.x + ux * 0.6, y: 0.8, z: me.z + uz * 0.6, vx: ux * h, vy: v * Math.sin(BEACH.climb), vz: uz * h, spiral: true, freeT: 0, target: pal.i, last: me.i, lastTeam: 0, kick: { by: me.i, team: 0, kind: 'punt', bounced: 0, t: 0, x: me.x, z: me.z } }); B.spot = { x: me.x + ux * (D + 0.6), z: me.z + uz * (D + 0.6) }; B.land = { ...B.spot }; B.stage = 'fly'; B.t = 0; m.events.push({ type: 'kick', p: me.i, kind: 'punt', power: B.power }); }
  } else if (B.stage === 'fly') {
    const sea = b.x > BEACH.edge; flyBall(b, DT); if (b.kick) b.kick.t += DT; const near = hyp(b.x - pal.x, b.z - pal.z), up = b.y - BEACH.water;
    if (b.vy < 0 && near < BEACH.reach && up > 0.1 && up < BEACH.high) { Object.assign(b, { owner: pal.i, held: true, target: -1, spiral: false, vx: 0, vy: 0, vz: 0, kick: null }); pal.act = { type: 'catch', high: up > 1.1, t: 0, dur: 0.6 }; d.score++; B.stage = 'got'; B.t = 0; m.events.push({ type: 'catch', p: pal.i, high: true }, { type: 'drill', round: d.round, ok: true }); d.open = false; }
    else if (sea && b.y < BALL_R + 0.06 && !B.wet) { B.wet = true; b.vx *= 0.12; b.vz *= 0.12; b.vy = 0; B.stage = 'miss'; B.t = 0; m.events.push({ type: 'splash', x: b.x, z: b.z }, { type: 'drill', round: d.round, ok: false }); d.open = false; }
    else if (!sea && B.t > 0.4 && hyp(b.vx, b.vz) < 2 && b.y < 0.4 || B.t > 9) { B.stage = 'miss'; B.t = 0; m.events.push({ type: 'drill', round: d.round, ok: false }); d.open = false; }
  } else if (B.stage === 'miss') {
    if (b.x > BEACH.edge) { b.x += b.vx * DT; b.z += b.vz * DT; b.vx *= 0.98; b.vz *= 0.98; b.y = BEACH.water + 0.07 + 0.05 * Math.sin(m.tick * 0.05); b.phi = 0; } else flyBall(b, DT);
    if (B.t > BEACH.wait) { B.wet = false; finish(m); }
  } else if (B.stage === 'got') { // he holds it up, then throws it back
    if (B.t > 0.95 && !B.back) { B.back = { x: pal.x, z: pal.z, y: 1.35 }; pal.act = { type: 'pass', side: 1, t: 0, dur: 0.36, hit: 0.02 }; b.owner = -1; b.held = false; b.spiral = true; if (d.round < d.of) { place(m, d.round + 1); B.told = d.round + 1; } }
    if (B.back) { const u = clamp((B.t - 0.95) / BEACH.toss, 0, 1), q = B.back, x = q.x + (me.x + Math.sin(B.yaw) * 0.3 - q.x) * u, z = q.z + (me.z + Math.cos(B.yaw) * 0.3 - q.z) * u, y = q.y + (1.1 - q.y) * u + 4 * 7 * u * (1 - u); b.vx = (x - b.x) / DT; b.vy = (y - b.y) / DT; b.vz = (z - b.z) / DT; b.x = x; b.y = y; b.z = z; b.target = me.i; if (u >= 1) { B.back = null; me.act = { type: 'catch', t: 0, dur: 0.3 }; finish(m); } }
  }
  if (b.owner >= 0) { const p = m.players[b.owner]; b.x = p.x + Math.sin(p.face) * 0.25; b.z = p.z + Math.cos(p.face) * 0.25; b.y = b.owner === d.foe ? 0.9 : 1.05; }
  return m;
}
function finish(m) { const d = m.drill; if (d.round < d.of) { const keep = m.players[d.who].act; next(m); m.players[d.who].act = keep; return; } d.done = true; m.phase = 'full'; m.phaseT = 0; m.events.push({ type: 'full', score: [...m.score] }); }

import { isComet, launchComet } from './comet.js';
import { BALL_R, RULES } from './constants.js';
import { pst } from './players.js';
import { clamp, dist, hyp, lerp, rnd, rndN, segDist } from './util.js';
import { solveKick } from './ball.js';
import { BALL } from './movement.js';

export const dirOf = (m, team) => (team === 0 ? 1 : -1) * m.ends; // which way a team attacks
export const other = (t) => 1 - t;
export const rulesOf = (m) => RULES[m.rules];
export const fit = (p) => p.bin <= 0;                              // on the field, not in the sin bin
export const ready = (p) => p.bin <= 0 && !p.act?.lock;            // and on his feet

export function nearestOpp(m, p, except = -1) {
  let best = 99;
  for (const o of m.players) if (o.team !== p.team && o.i !== except && ready(o)) best = Math.min(best, dist(o, p));
  return best;
}

// How much room there is just in front of a player: metres to the closest defender from a point ahead of him.
export function room(m, p, ahead = 3.5) {
  const d = dirOf(m, p.team), at = { x: p.x + d * ahead, z: p.z };
  let best = 20;
  for (const o of m.players) if (o.team !== p.team && ready(o) && (o.x - p.x) * d > -1.5) best = Math.min(best, dist(o, at));
  return best;
}

export function release(m, p, v, spin, target = -1) {
  const b = m.ball;
  Object.assign(b, v, spin);
  b.owner = -1; b.held = false; b.freeT = 0; b.spiral = false; b.phi = 0; b.tum = BALL.tumble.loose;
  b.last = p.i; b.lastTeam = p.team; b.block = p.i; b.blockT = 0.4;
  b.target = target; b.pass = null; b.kick = null; b.comet = null; b.knock = null; b.touched = null; b.tried = [];
  p.guard = 0; p.fromKick = false;
  m.predT = 0;
}

// How open the lane from a to b is, in metres of clearance.
export function laneClear(m, team, a, b) {
  let clear = 6;
  for (const o of m.players) {
    if (o.team === team || !ready(o)) continue;
    const s = segDist(o, a, b);
    if (s.t < 0.05) continue;
    clear = Math.min(clear, s.d - 0.05 * s.t * dist(a, b)); // defenders have longer to step in further along
  }
  return clear;
}

// Choose who a pass is meant for. aim is a direction the passer is pointing, or null.
// Team-mates behind the ball on that side come first; one in front is only picked when there is nobody else.
// cut: a cut-out pass skips the first choice and goes to the next man out (the first if there is no other).
export function pickReceiver(m, p, aim = null, cut = false) {
  let best = null, bs = -1e9, next = null, ns = -1e9;
  const d = dirOf(m, p.team), side = aim && Math.abs(aim.z) > 0.3 ? Math.sign(aim.z) : 0;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || !ready(q)) continue;
    const dx = (q.x - p.x) * d, dz = q.z - p.z, L = hyp(dx, dz);
    if (L < 1.2) continue;
    let s = Math.min(room(m, q), 8) * 0.35 - Math.abs(L - 8) * 0.22 - Math.max(0, -dx - 1.6) * 0.6;
    if (side) s += Math.sign(dz) === side ? (Math.abs(dz) > 1.5 ? 7 : 3) : -9;
    if (dx > 0.4 && rulesOf(m).forward) s -= 9 + dx * 2.5;
    if (L > 24) s -= L - 24;
    if (q.star) s += 0.5;
    if (s > bs) { next = best; ns = bs; bs = s; best = q; } else if (s > ns) { ns = s; next = q; }
  }
  return cut && next ? next : best;
}

// Throw to a team-mate. Led so that man and ball meet, and pulled back so it does not travel forward.
export function doPass(m, p, { to, err = 1, offload = false, fwd = 0, cut = false }) {
  const b = m.ball, q = m.players[to], d = dirOf(m, p.team), P = m.pitch;
  let L = dist(b, q), T = 0.3, x = q.x, z = q.z;
  for (let i = 0; i < 3; i++) {
    T = 0.1 + L / clamp(BALL.pass.slow + L * BALL.pass.more, BALL.pass.slow, BALL.pass.fast);
    const sp = hyp(q.vx, q.vz), run = (Math.min(sp, 6.5) / (sp || 1)) * BALL.pass.lead;
    x = q.x + q.vx * T * run; z = q.z + q.vz * T * run;
    if ((x - b.x) * d > -0.35 && (q.x - b.x) * d < 0.9) x = b.x - d * 0.35;   // keep it legal if he is not already in front
    L = hyp(x - b.x, z - b.z);
  }
  if (fwd) x = b.x + d * fwd;
  x = clamp(x, -P.length / 2 - P.inGoal + 0.6, P.length / 2 + P.inGoal - 0.6);
  z = clamp(z, -P.width / 2 + 0.6, P.width / 2 - 0.6);
  const skill = clamp((105 - p.r.pas) / 50, 0.15, 1.4), press = offload ? 2 : nearestOpp(m, p) < 1.6 ? 1.35 : 1;
  const wob = rndN(m) * 0.05 * err * skill * press, dx = x - b.x, dz = z - b.z;
  x = b.x + dx * Math.cos(wob) - dz * Math.sin(wob); z = b.z + dx * Math.sin(wob) + dz * Math.cos(wob);
  const y = 1.15 + rndN(m) * 0.12 * err * skill * press, ux = (x - b.x) / (L || 1), uz = (z - b.z) / (L || 1);
  const from = { by: p.i, team: p.team, x: b.x, z: b.z, offload };
  const pop = offload || L < BALL.pass.pop; release(m, p, solveKick(b, { x, y, z }, T, !pop), { sx: ux * 28, sy: 0, sz: uz * 28 }, q.i);
  b.spiral = !pop; b.tum = pop ? 5 : 0; b.blockT = 0.7; b.pass = from;
  q.tx = x; q.tz = z;
  m.passes++;
  if (offload) { m.stats[p.team].offloads++; pst(m, p, 'offloads'); }
  m.events.push({ type: 'pass', p: p.i, to: q.i, long: L > 14 || cut, offload });
}

export const kickScale = (m) => lerp(0.68, 1, (m.pitch.length - 60) / 40);
export const puntRange = (m, p) => (33 + p.r.kic * 0.27) * kickScale(m);
export const bombRange = (m, p) => (20 + p.r.kic * 0.2) * kickScale(m);

// A kick in general play, or a kick-off or drop-out (`restart`).
// Either tx,tz say where it should come down, or power 0..1 and a direction ax,az do.
export function doKick(m, p, o) {
  const b = m.ball, d = dirOf(m, p.team), P = m.pitch, { kind, restart = null, err = 1 } = o;
  const X = P.length / 2, skill = clamp((108 - p.r.kic) / 45, 0.25, 1.6), press = !restart && nearestOpp(m, p) < 1.6 ? 1.5 : 1;
  const e = err * skill * press;
  if (kind === 'drop' && !restart) return dropGoal(m, p, e);
  let { tx, tz } = o, L;
  if (tx == null) {
    let ax = (o.ax ?? 0) * d, az = o.az ?? 0;
    if (hyp(ax, az) < 0.25) { ax = 1; az = 0; }
    const wide = restart ? 0.85 : 1.3, a = clamp(Math.atan2(az, Math.max(ax, 0.05)), -wide, wide), pw = o.power ?? 0.5;
    L = kind === 'grubber' ? lerp(15, 28, pw) * kickScale(m) : kind === 'bomb' ? lerp(11, bombRange(m, p), pw) : lerp(16, puntRange(m, p), pw);
    if (restart) L = lerp(P.ten * 2.2, puntRange(m, p) * 0.94, pw);
    tx = b.x + d * Math.cos(a) * L; tz = b.z + Math.sin(a) * L;
    // Kick-offs are kept in the field on easy and only just helped on medium.
    if (restart) { const inside = P.width / 2 - { easy: 5, medium: 2.5, hard: 0 }[m.difficulty]; tz = clamp(tz, -inside, inside); }
  }
  L = hyp(tx - b.x, tz - b.z) || 1;
  const wob = rndN(m) * 0.075 * e, far = 1 + rndN(m) * 0.06 * e, dx = (tx - b.x) * far, dz = (tz - b.z) * far;
  tx = b.x + dx * Math.cos(wob) - dz * Math.sin(wob); tz = b.z + dx * Math.sin(wob) + dz * Math.cos(wob);
  L = hyp(tx - b.x, tz - b.z) || 1;
  const from = { by: p.i, team: p.team, kind, t: 0, x: b.x, z: b.z, bounced: 0, restart, opp: false }, ux = (tx - b.x) / L, uz = (tz - b.z) / L;
  b.y = Math.max(kind === 'grubber' ? 0.35 : 0.6, 0.3);
  if (kind === 'grubber') {
    const v = clamp(6.5 + L * 0.42, 9, 19);
    release(m, p, { vx: ux * v, vy: 1.6 + rnd(m) * 0.8, vz: uz * v }, { sx: uz * 30, sy: 0, sz: -ux * 30 });
  } else {
    const T = kind === 'bomb' ? 2.7 + L * 0.022 : restart ? 1.5 + L * 0.034 : 0.95 + L * 0.036;
    const spiral = kind === 'punt' && !restart; release(m, p, solveKick(b, { x: tx, y: BALL_R, z: tz }, T, spiral), { sx: uz * 16, sy: kind === 'bomb' ? 6 : 0, sz: -ux * 16 });
  }
  b.spiral = kind === 'punt' && !restart; b.tum = restart ? BALL.tumble.restart : kind === 'grubber' ? -BALL.tumble.grubber : BALL.tumble.bomb; b.phi = Math.PI / 2; // punts are struck to spiral, a bomb or kick-off goes end over end backwards, a grubber forwards
  b.blockT = 0.9; b.kick = from;
  // Team-mates standing in front of the kicker have to leave it alone.
  for (const q of m.players) if (q.team === p.team && q !== p) q.onside = (q.x - b.x) * d < 0.8;
  if (!restart) m.stats[p.team].kicks++;
  m.events.push({ type: 'kick', p: p.i, kind, power: clamp(L / 55, 0.15, 1) });
  if (isComet(m, p, o)) launchComet(m, p, tx, tz);
}

// Drop goal: aimed at the middle of the posts, spread by range, skill and pressure.
function dropGoal(m, p, e) {
  const b = m.ball, d = dirOf(m, p.team), P = m.pitch, gx = (d * P.length) / 2, L = hyp(gx - b.x, b.z);
  const wob = rndN(m) * 0.34 * e, lift = P.barH + 2.4 + rndN(m) * 0.1 * L * e, T = 0.75 + L * 0.036;
  const dx = gx - b.x, dz = -b.z;
  const from = { by: p.i, team: p.team, kind: 'drop', t: 0, x: b.x, z: b.z, bounced: 0, restart: null, opp: false };
  b.y = 0.3;
  const v = solveKick(b, { x: b.x + dx * Math.cos(wob) - dz * Math.sin(wob), y: Math.max(0.5, lift), z: b.z + dx * Math.sin(wob) + dz * Math.cos(wob) }, T);
  release(m, p, v, { sx: (dz / L) * 18, sy: 0, sz: (-dx / L) * 18 });
  b.tum = BALL.tumble.drop; b.phi = Math.PI / 2; b.blockT = 0.9; b.kick = from;
  for (const q of m.players) if (q.team === p.team && q !== p) q.onside = (q.x - b.x) * d < 0.8;
  m.stats[p.team].kicks++;
  m.events.push({ type: 'kick', p: p.i, kind: 'drop', power: clamp(L / 45, 0.3, 1), wild: m.ridiculous });
}

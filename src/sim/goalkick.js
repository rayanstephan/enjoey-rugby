// Conversions and penalty goals, and the posts themselves.
import { BALL, BALL_R, DRILL, DT, GOAL, HELP, POINTS, TIMES } from './constants.js';
import { clamp, hyp, lerp, rnd, rndN } from './util.js';
import { flyBall, newBall } from './ball.js';
import { dirOf, fit, other } from './kicks.js';
import { levelOf } from './ai.js';
import { pst } from './players.js';
import { addScore, brokenStreak, call, deadBall, drillRound, endPeriod, later, snapPlayers } from './rules.js';

// The best boot on the side. The star takes them when a person is playing for his team.
export function bestKicker(m, team) {
  let best = null;
  for (const p of m.players) {
    if (p.team !== team || !fit(p)) continue;
    if (p.star && m.human[team]) return p;
    if (!best || p.r.kic > best.r.kic) best = p;
  }
  return best;
}

// Height of a kick struck at v m/s when it gets to the posts, D metres away.
function heightAt(v, D) {
  const g = { x: 0, y: BALL_R, z: 0, vx: Math.cos(GOAL.elev) * v, vy: Math.sin(GOAL.elev) * v, vz: 0, sx: 0, sy: 0, sz: 0 };
  for (let i = 0; i < 160 && g.x < D; i++) { flyBall(g, 1 / 30); if (g.vy < 0 && g.y <= BALL_R + 0.01) return 0; }
  return g.x >= D ? g.y : 0;
}
// Least speed that clears the bar with a metre to spare.
function speedFor(D, barH) {
  let lo = 8, hi = 45;
  for (let i = 0; i < 11; i++) { const c = (lo + hi) / 2; if (heightAt(c, D) > barH + 1) hi = c; else lo = c; }
  return hi;
}
// The meter always reads the same whatever the distance: `need` clears the bar, less falls short, more flies further.
const speedOf = (g, power) => g.speed * (power < g.need ? 0.7 + 0.3 * (power / g.need) : 1 + (power - g.need) * 0.5);

export function startGoalKick(m, { kind, team, x, z }) {
  const P = m.pitch, d = dirOf(m, team), X = P.length / 2, t = bestKicker(m, team), gx = d * X;
  z = clamp(z, -P.width / 2 + 1.5, P.width / 2 - 1.5);
  const L = hyp(gx - x, z) || 1, fx = (gx - x) / L, fz = -z / L;
  const human = m.controllers.some((c) => c.team === team);
  Object.assign(m.ball, newBall(), { x, z, last: t.i, lastTeam: team });
  // Kicking side waits behind the ball; the others stand on their line, clear of the posts for a penalty.
  let a = 0, b = 0;
  snapPlayers(m, (p) => {
    if (p === t) return { x: x - fx * GOAL.runUp - fz * 0.9, z: z - fz * GOAL.runUp + fx * 0.9 };
    if (p.team === team) { a++; return { x: x - d * (9 + (a % 3) * 1.6), z: clamp(z * 0.5 + (a - m.format / 2) * 2.2, -P.width / 2 + 2, P.width / 2 - 2) }; }
    b++;
    return { x: gx + d * 0.9, z: (b % 2 ? 1 : -1) * (3.6 + b * 0.75) };
  });
  for (const p of m.players) if (p.act?.type === 'celebrate') p.act = null;
  t.face = Math.atan2(fx, fz);
  const [need, sweet] = GOAL.zone[m.difficulty];
  m.phase = 'goalkick'; m.phaseT = 0; m.restart = null; m.ruck = null; m.line = null; m.next = null; m.tk = null;
  m.goalKick = {
    team, taker: t.i, kind, x, z, aim: 0, power: 0, wind: m.wind.x * -fz + m.wind.z * fx, stage: 'aim', good: null, human,
    ctrl: m.controllers.findIndex((c) => c.team === team), // the first controller on the side takes it, -1 for the computer
    dir: t.face, dist: L, need, sweet, speed: speedFor(L, P.barH), t: 0, charge: -1, armed: false, down: false, held: 0, drift: 0, fx, fz,
  };
  if (human) {
    const g = m.goalKick, w = P.postW / 2 - GOAL.edge, at = (s) => { let q = t.face - Math.atan2(gx - x, s * w - z); q = Math.atan2(Math.sin(q), Math.cos(q)); return q / GOAL.spread; };
    g.drift = -aimFor(m, g); // how far the wind will push the ball, in units of aim: the green allows for it
    const a = at(-1) - g.drift, b = at(1) - g.drift; g.left = clamp(Math.min(a, b), -1, 0.9); g.right = clamp(Math.max(a, b), -0.9, 1); // the green on the direction bar
    g.quick = 1 - GOAL.far * clamp((L / P.ten - 1) / 3, 0, 1); g.swing = rnd(m) < 0.5 ? 0 : 2; g.aim = g.swing ? 1 : -1; g.wait = 0;
  }
  if (kind === 'conversion' || kind === 'penalty') { m.stats[team].goalAttempts++; pst(m, t, 'goalAttempts'); }
  for (const c of m.controllers) { c.charge = -1; c.buffer = null; }
}

// input: the kicker's controls, or null for the computer.
export function runGoalKick(m, input) {
  const g = m.goalKick, p = m.players[g.taker], b = m.ball;
  g.t += DT;
  if (g.stage === 'aim') {
    if (g.human) {
      // Two bars, one press each. The direction marker runs left and right until Kick is pressed; then the power runs up and
      // down until it is pressed again. charge: power so far, in sweeps (-1 while the direction is still moving).
      const hit = !!input?.kick && g.armed && !g.down; g.down = !!input?.kick; if (input && !input.kick) g.armed = true;
      if (g.charge < 0) {
        g.swing += (2 * DT) / (GOAL.sweep[m.difficulty] * g.quick); const q = g.swing % 4; g.aim = q < 2 ? q - 1 : 3 - q;
        if (hit) { g.charge = 0; g.wait = GOAL.wait; m.events.push({ type: 'lock', team: g.team }); }
      } else if (g.wait > 0) g.wait -= DT; // a breath between the two, so a double tap does not waste the kick
      else {
        g.charge += DT / (GOAL.charge[m.difficulty] * g.quick); const q = g.charge % 2; g.power = q < 1 ? q : 2 - q;
        if (hit) return strike(m, g);
      }
      if (g.t > (m.drill ? DRILL.kickAuto : TIMES.goalHuman) + (g.charge < 0 ? 0 : 2)) { g.power = (g.need + g.sweet) / 2; return strike(m, g, true); }
    } else if (g.t > TIMES.goalCpu) {
      g.aim = aimFor(m, g) * 0.85 + rndN(m) * 0.03 * levelOf(m, g.team).err;
      g.power = clamp((g.need + g.sweet) / 2 + rndN(m) * 0.08 * levelOf(m, g.team).err, 0.1, 1);
      return strike(m, g, true);
    }
    // He stands still while the marker runs, and lines himself up once the direction is set.
    const to = g.charge < 0 ? 0 : g.aim; g.turn = (g.turn ?? 0) + (to - (g.turn ?? 0)) * Math.min(1, DT * 9); g.dir = Math.atan2(g.fx, g.fz) - g.turn * GOAL.spread;
    p.face = g.dir; place(p, g, GOAL.runUp, 0.9);
  } else if (g.stage === 'run') {
    const k = clamp(g.t / GOAL.hit, 0, 1), e = k * k * (3 - 2 * k);
    place(p, g, lerp(GOAL.runUp, 0.42, e), lerp(0.9, 0.16, e), true);
    p.face = g.dir;
    if (g.t >= GOAL.hit) launch(m, g, p);
  } else if (g.stage === 'fly') {
    if (g.t > 5 || (g.good === null && passed(m, g))) finish(m, g, false);
  } else if (g.t > TIMES.goalDone) afterGoalKick(m, g);
}
// Where the aim should go to allow for the wind, -1..1: the kick is flown through it, and the aim turned by as much as it drifted.
function aimFor(m, g) {
  const v = speedOf(g, (g.need + g.sweet) / 2), h = Math.cos(GOAL.elev) * v; let a = 0;
  for (let k = 0; k < 3; k++) {
    const d = Math.atan2(g.fx, g.fz) - a, b = { x: 0, y: BALL_R, z: 0, vx: Math.sin(d) * h, vy: Math.sin(GOAL.elev) * v, vz: Math.cos(d) * h, sx: 0, sy: 0, sz: 0, kick: true };
    for (let i = 0; i < 300 && b.x * g.fx + b.z * g.fz < g.dist; i++) { flyBall(b, 1 / 60, m.wind); if (b.y <= BALL_R + 0.01) break; }
    a += Math.atan2(b.x * -g.fz + b.z * g.fx, b.x * g.fx + b.z * g.fz) * -1;
  }
  return clamp(a / GOAL.spread, -1, 1);
}
function place(p, g, back, side, run = false) {
  const fx = Math.sin(g.dir), fz = Math.cos(g.dir), x = g.x - fx * back - -fz * side * (p.left ? -1 : 1), z = g.z - fz * back - fx * side * (p.left ? -1 : 1);
  p.vx = run ? (x - p.x) / DT : 0; p.vz = run ? (z - p.z) / DT : 0;
  if (hyp(p.vx, p.vz) > 9) p.vx = p.vz = 0;
  p.stride += hyp(p.vx, p.vz) * DT; p.x = x; p.z = z;
}
function strike(m, g, auto = false) {
  const p = m.players[g.taker];
  g.auto = auto;
  g.dir = Math.atan2(g.fx, g.fz) - g.aim * GOAL.spread;
  g.stage = 'run'; g.t = 0; g.charge = -1; g.why = auto ? '' : g.power < g.need ? 'Not enough power' : g.power > g.sweet + 0.02 ? 'Too much power' : '';
  p.act = { type: 'place', t: 0, dur: GOAL.hit + 0.6, hit: GOAL.hit, power: g.power };
}
function launch(m, g, p) {
  // Off target grows with a poor boot, distance and over-hitting it.
  const b = m.ball, lv = levelOf(m, g.team), help = HELP[m.difficulty];
  const skill = clamp((112 - p.r.kic) / 40, 0.3, 1.7), over = Math.max(0, g.power - g.sweet) * 4;
  const err = GOAL.miss * skill * (0.55 + g.dist / 70) * (g.human && !g.auto ? help.err * 0.7 : lv.err) * (1 + over) * (m.weather === 'rain' ? 1.15 : 1);
  // Power in the green goes where it was aimed: always on easy, very nearly on the others: the bars are the test, not luck.
  const sure = g.human && !g.auto && g.power >= g.need && g.power <= g.sweet ? { easy: 0, medium: 0.07, hard: 0.12 }[m.difficulty] : 1;
  const a = g.dir + rndN(m) * err * sure, v = speedOf(g, g.power) * (1 + rndN(m) * 0.012 * skill * sure), h = Math.cos(GOAL.elev) * v;
  Object.assign(b, { vx: Math.sin(a) * h, vy: Math.sin(GOAL.elev) * v, vz: Math.cos(a) * h, sx: Math.cos(a) * 20, sz: -Math.sin(a) * 20, sy: 0, spiral: false, phi: Math.PI / 2, tum: BALL.tumble.place });
  b.kick = { by: p.i, team: g.team, kind: 'place', t: 0, x: g.x, z: g.z, bounced: 0, restart: 'goal', opp: false };
  b.last = p.i; b.lastTeam = g.team; b.freeT = 0; m.predT = 0;
  g.stage = 'fly'; g.t = 0;
  m.events.push({ type: 'kick', p: p.i, kind: 'place', power: g.power, wild: m.ridiculous });
}
const passed = (m, g) => {
  const b = m.ball, d = dirOf(m, g.team), X = m.pitch.length / 2;
  return b.x * d > X + 1.2 || (g.t > 0.4 && b.y < 0.3) || hyp(b.vx, b.vz) < 0.5;
};
export function finish(m, g, good) {
  if (g.good !== null) return;
  const pts = POINTS[g.kind];
  g.good = good; g.stage = 'done'; g.t = 0;
  if (good) { m.stats[g.team].goals++; pst(m, m.players[g.taker], 'goals'); addScore(m, g.team, g.kind, pts, g.taker); if (g.kind === 'penalty') brokenStreak(m, g.team); }
  m.events.push({ type: 'goal', team: g.team, p: g.taker, kind: g.kind, pts: good ? pts : 0, good, wild: m.ridiculous, why: good || !g.human ? '' : g.why || (g.aim < g.left ? 'Wide to the left' : g.aim > g.right ? 'Wide to the right' : 'Off target'), score: [...m.score] });
  call(m, good ? 'goal' : 'nogoal', g.team, good ? (g.kind === 'conversion' ? 'CONVERTED' : 'PENALTY GOAL') : 'NO GOAL');
}
function afterGoalKick(m, g) {
  m.goalKick = null;
  if (m.drill) return drillRound(m, g.good === true && !g.auto); // a kick the timer took for the person does not count
  if (m.over || m.siren) return endPeriod(m);
  if (g.kind === 'penalty' && !g.good) return deadBall(m, other(g.team), true);
  later(m, { do: 'kickoff', team: other(g.team) }, 0.2);
}

// ---- Posts --------------------------------------------------------------------------------------------------

/**
 * Uprights and bar at both ends. Bounces the ball off them, and says whether it went over between them.
 * Returns 0, or the side (-1 | 1) of the posts it has just gone over, from the field side.
 */
export function hitPosts(m, prev) {
  const b = m.ball, P = m.pitch, X = P.length / 2, W = P.postW / 2, R = BALL_R + 0.07;
  if (Math.abs(b.x) < X - 1.5 || Math.abs(b.x) > X + 1.5) return 0;
  const s = Math.sign(b.x), gx = s * X;
  const bounce = (c, nx, ny, nz, pen) => {
    b.x = c.x + nx * pen; b.y = c.y + ny * pen; b.z = c.z + nz * pen;
    const vn = b.vx * nx + b.vy * ny + b.vz * nz;
    if (vn < 0) {
      b.vx -= 1.45 * vn * nx; b.vy -= 1.45 * vn * ny; b.vz -= 1.45 * vn * nz;
      if (vn < -2) m.events.push({ type: 'post', power: -vn });
      m.predT = 0;
    }
    return 0;
  };
  // A fast ball can cross a post within one tick, so also test the point where it met the plane of the posts.
  const spots = [b];
  let cross = null;
  if ((b.x - gx) * (prev.x - gx) <= 0 && Math.abs(b.x - prev.x) > 1e-4) {
    const f = (gx - prev.x) / (b.x - prev.x);
    cross = { x: gx - Math.sign(b.x - prev.x) * 0.05, y: lerp(prev.y, b.y, f), z: lerp(prev.z, b.z, f) };
    spots.unshift(cross);
  }
  for (const c of spots) {
    for (const side of [-1, 1]) {
      const dx = c.x - gx, dz = c.z - side * W, D = hyp(dx, dz);
      if (D < R && c.y < P.postH && D > 1e-6) return bounce(c, dx / D, 0, dz / D, R - D);
    }
    const dx = c.x - gx, dy = c.y - P.barH, D = hyp(dx, dy);
    if (D < R && Math.abs(c.z) < W && D > 1e-6) return bounce(c, dx / D, dy / D, 0, R - D);
  }
  return cross && (b.x - prev.x) * s > 0 && cross.y > P.barH && Math.abs(cross.z) < W ? s : 0;
}

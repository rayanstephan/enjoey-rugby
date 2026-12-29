import { BALL, BALL_R, GRAVITY, DT } from './constants.js';
import { hyp } from './util.js';

export const newBall = () => ({
  x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0,
  sx: 0, sy: 0, sz: 0,        // spin, rad/s, for the drawing
  owner: -1,                  // player index, or -1 when loose
  held: false,                // true whenever somebody has it
  last: -1, lastTeam: 0,      // who touched it last
  block: -1, blockT: 0,       // player who may not touch it again just yet (he passed or kicked it)
  target: -1,                 // player a pass is meant for
  pass: null,                 // { by, team, x, z, offload } while a pass is in the air
  kick: null,                 // { by, team, kind, t, x, z, bounced, restart, opp } after a kick, until gathered
  knock: null,                // { by, team, x, z, t } knocked on, waiting for advantage
  touched: null,              // team that got a hand to it before it was gathered
  tried: [],                  // players who have already had their go at this ball
  freeT: 0,
});

// One step of free flight, bounce and roll. Used by the match and by every prediction,
// so what the computer expects is what really happens (apart from the odd bounce, see `oddBounce`).
export function flyBall(b, dt, wind = null) {
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  const air = b.y > BALL_R + 0.02 || b.vy > 0.3, k = BALL.drag * v;
  let ax = -k * b.vx, ay = -k * b.vy, az = -k * b.vz;
  if (air) {
    ay -= GRAVITY;
    if (wind && b.kick) { ax += wind.x * BALL.wind; az += wind.z * BALL.wind; }
  }
  b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const decay = 1 - BALL.spinDecay * dt;
  b.sx *= decay; b.sy *= decay; b.sz *= decay;
  let bounced = 0;
  if (b.y < BALL_R) {
    b.y = BALL_R;
    if (b.vy < -1.1) {
      bounced = -b.vy;
      b.vy *= -BALL.bounce; b.vx *= BALL.bounceGrip; b.vz *= BALL.bounceGrip;
    } else b.vy = 0;
  }
  if (!air) {
    const s = hyp(b.vx, b.vz);
    if (s > 0) {
      const f = Math.max(0, s - BALL.rollDecel * dt) / s;
      b.vx *= f; b.vz *= f;
      b.sx = b.vz / BALL_R; b.sz = -b.vx / BALL_R;
    }
  }
  return bounced;
}

// Launch velocity that carries the ball from b to target {x,y,z} in time T.
// Solves by flying the ball and correcting the miss, so drag is allowed for.
export function solveKick(b, target, T) {
  T = Math.max(T, 0.08);
  let vx = (target.x - b.x) / T, vz = (target.z - b.z) / T;
  let vy = (target.y - b.y) / T + 0.5 * GRAVITY * T;
  const n = Math.max(3, Math.round(T / DT)), dt = T / n;
  for (let i = 0; i < 4; i++) {
    const g = { x: b.x, y: b.y + 80, z: b.z, vx, vy, vz, sx: 0, sy: 0, sz: 0 }; // +80: ignore the ground while solving
    for (let j = 0; j < n; j++) flyBall(g, dt);
    vx += (target.x - g.x) / T; vy += (target.y + 80 - g.y) / T; vz += (target.z - g.z) / T;
  }
  return { vx, vy, vz };
}

// Where a loose ball will be, every 0.1 s for 5 s.
export function predictBall(b, wind) {
  const g = { ...b }, out = [{ x: g.x, y: g.y, z: g.z, t: 0 }];
  for (let i = 1; i <= 100; i++) {
    flyBall(g, 1 / 20, wind);
    if (i % 2 === 0) out.push({ x: g.x, y: g.y, z: g.z, t: i / 20 });
  }
  return out;
}

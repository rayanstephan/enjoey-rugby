// RIDICULOUS MODE: Joey's bomb at full power. It leaves the stadium, flies once round the whole Earth (render/globe.js) and comes down like a comet: it breaks the ground, whoever is
// under it is blasted out of the stadium, and whoever is near is knocked flat. Only when the match was made with `ridiculous`; everything
// here is plain data, so friends online see the same. All its numbers are here.
import { BALL_R, DT } from './constants.js';
import { clamp, dist, rnd } from './util.js';
import { fit } from './kicks.js';

export const COMET = {
  power: 0.94,             // how full the Bomb button's bar has to be, 0 to 1
  top: 1200, high: 200,    // metres: how high it is when it disappears into the clouds, and when it is seen again coming down
  up: 1.7, space: 5.2, down: 1.6, // seconds: rising, round the Earth, falling. The match clock stands still meanwhile
  over: 0.4,               // how much of the way across is done at the top; the rest it falls along, so it comes in at a slant
  hit: 2.6, near: 8,       // metres from the middle: blasted away, knocked down
  fly: 1.5,                // seconds a blasted player is seen flying
  out: 0.25,               // how long he is gone, as a share of a half (0.25 = 10 game minutes, like the sin bin)
  least: { 7: 4, 9: 6, 13: 8 }, // a side never has fewer than this left; the others are only knocked down
  craters: 8,              // most holes in the ground at once
};
export const flightTime = COMET.up + COMET.space + COMET.down;
// How much of the lap round the Earth is done, 0 to 1, or -1 when it is not up there.
export const lapOf = (t) => (t >= COMET.up && t < COMET.up + COMET.space ? (t - COMET.up) / COMET.space : -1);

const at = (c, t) => {
  const { up, space, down, high, top, over } = COMET, u = clamp(t / up, 0, 1), w = clamp((t - up - space) / down, 0, 1), s = over * u + (1 - over) * w * w;
  // Going up it is always faster: every moment so many times higher than the last, which is what makes the ground shrink away evenly.
  return { x: c.x0 + (c.x - c.x0) * s, y: t >= up + space ? Math.max(BALL_R, high * (1 - w * w)) : c.y0 * Math.pow(top / c.y0, 1 - (1 - u) ** 1.7), z: c.z0 + (c.z - c.z0) * s };
};

export const isComet = (m, p, o) => !!m.ridiculous && o.kind === 'bomb' && !o.restart && p.star && (o.power ?? 0) >= COMET.power;

// b has just left the boot (doKick): from here on it follows its own path to (x, z).
export function launchComet(m, p, x, z) {
  const b = m.ball, P = m.pitch; x = clamp(x, -P.length / 2 - P.inGoal + 3, P.length / 2 + P.inGoal - 3); z = clamp(z, -P.width / 2 + 3, P.width / 2 - 3);
  b.comet = { t: 0, x0: b.x, y0: b.y, z0: b.z, x, z, by: p.i, team: p.team, falling: false }; b.tum = 14; m.events.push({ type: 'comet', p: p.i, team: p.team });
}
// Where it will be: for everybody who looks where a ball is going to come down.
export function predictComet(b) { const c = b.comet, out = []; for (let t = c.t; t < flightTime; t += 0.1) out.push({ ...at(c, t), t: t - c.t }); out.push({ x: c.x, y: BALL_R, z: c.z, t: flightTime - c.t }); return out; }

export function runComet(m) {
  const b = m.ball, c = b.comet; c.t += DT; b.freeT = 0; if (b.kick) b.kick.t += DT;
  const was = lapOf(c.t - DT) >= 0, now = lapOf(c.t) >= 0, q = at(c, c.t), k = now || was ? 0 : 1 / DT; b.vx = (q.x - b.x) * k; b.vy = (q.y - b.y) * k; b.vz = (q.z - b.z) * k; b.x = q.x; b.y = q.y; b.z = q.z; b.phi += b.tum * DT;
  if (now && !was) m.events.push({ type: 'cometspace' });
  if (!c.falling && c.t >= COMET.up + COMET.space) { c.falling = true; m.events.push({ type: 'cometfall' }); }
  if (c.t >= flightTime) impact(m, c);
}

function impact(m, c) {
  const b = m.ball, gone = [], down = [], left = [0, 1].map((t) => m.players.filter((p) => p.team === t && fit(p)).length);
  for (const p of m.players) {
    if (!fit(p)) continue; const d = dist(p, c); if (d > COMET.near) continue; let ux = (p.x - c.x) / (d || 1), uz = (p.z - c.z) / (d || 1); if (d < 0.2) { const a = rnd(m) * Math.PI * 2; ux = Math.sin(a); uz = Math.cos(a); }
    if (d < COMET.hit && !p.star && left[p.team] > COMET.least[m.format]) { left[p.team]--; gone.push(p.i); p.act = { type: 'blasted', t: 0, dur: 9, lock: true, vx: ux * 16, vz: uz * 16 }; p.face = Math.atan2(-ux, -uz); }
    else { down.push(p.i); const k = 7 * (1 - d / COMET.near) + 1; p.vx = ux * k; p.vz = uz * k; p.act = { type: 'down', t: 0, dur: 1.1 + 0.9 * (1 - d / COMET.near), lock: true, fall: true }; p.tackleCd = 1.5; }
  }
  (m.craters ??= []).push({ x: c.x, z: c.z }); if (m.craters.length > COMET.craters) m.craters.shift();
  Object.assign(b, { comet: null, x: c.x, y: BALL_R + 0.1, z: c.z, vx: (rnd(m) - 0.5) * 5, vy: 8, vz: (rnd(m) - 0.5) * 5, tum: 11, freeT: 0, tried: [], blockT: 0 }); if (b.kick) { b.kick.bounced = 1; for (const p of m.players) p.onside = true; }
  m.predT = 0; m.events.push({ type: 'impact', x: c.x, z: c.z, team: c.team, p: c.by, gone, down });
}

// The ones who are flying. When they are out of sight they are off the field for a while.
export function runBlasted(m) {
  for (const p of m.players) if (p.act?.type === 'blasted') { p.vx = p.act.vx; p.vz = p.act.vz; if (p.act.t > COMET.fly) { p.act = null; p.vx = p.vz = 0; p.guard = 0; p.bin = m.half * COMET.out; } }
}

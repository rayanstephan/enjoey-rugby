import { DT, RUN, sized } from './constants.js';
import { clamp, hyp, lerp, wrap } from './util.js';

// Each player's own numbers for the season screens: index i in m.playerStats.
export const newStats = () => ({ tries: 0, goals: 0, goalAttempts: 0, fieldGoals: 0, tackles: 0, missed: 0, breaks: 0, metres: 0, offloads: 0, assists: 0, errors: 0, fortyTwenty: 0, intercepts: 0, bigHits: 0 });
// Add to one player's stat (p is a player object, or null for nobody).
export const pst = (m, p, key, n = 1) => { if (p && m.playerStats) m.playerStats[p.i][key] += n; };

// A player as the match sees them. Looks and names stay in the data; the match only needs
// numbers, so the whole state can be copied, sent over a network, or replayed.
export function newPlayer(i, team, slot, info) {
  return {
    i, team, slot, pos: slot.pos, role: slot.role,
    id: info.id, star: !!info.star, cele: info.cele || '', // cele: celebration style chosen in My player
    r: info.ratings,                 // { pac, str, tac, han, pas, kic, agi } 25..97
    height: info.height ?? 184, size: info.size ?? 1, left: info.foot === 'L',
    x: 0, z: 0, y: 0, vx: 0, vz: 0,
    face: 0,                         // heading: 0 looks along +z, PI/2 along +x
    lean: 0, stride: 0,              // for animation
    stamina: 1, turbo: 1, spent: false,
    act: null,                       // { type, t, dur, lock?, hit?, ... }
    guard: 0, guardKind: '',         // seconds of protection left from a step or fend
    skillCd: 0, tackleCd: 0,
    bin: 0, highs: 0,                // sin bin seconds left, high tackles given away
    onside: true, fromKick: false,   // fromKick: gathered an attacking kick in his own in-goal
    carryX: 0, carries: 0, gotT: 0,  // where this run began, runs made, seconds with the ball
    // computer brain
    duty: 'line', lane: 0, tx: 0, tz: 0, sprint: false, thinkT: 0, dirX: 0, dirZ: 0, chase: { x: 0, z: 0, t: 9 },
  };
}

export const topSpeed = (p, sprint, turbo = false) => {
  const pace = 0.74 + 0.26 * (p.r.pac / 75), tired = RUN.jog * 1.18;
  if (!sprint) return RUN.jog * pace;
  if (turbo) return tired * pace * (p.spent ? 1 : RUN.turbo);
  return lerp(tired, RUN.sprint, clamp(p.stamina * 2.5, 0, 1)) * pace;
};

// Move p towards the direction (dx,dz), length 0..1. Speed changes take time, and fast players
// cannot turn on the spot: that is where the feeling of weight comes from.
export function movePlayer(p, dx, dz, sprint, mult = 1, turbo = false) {
  const len = hyp(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  sprint = sprint && len > 0.3;
  const top = topSpeed(p, sprint, turbo) * mult;
  const wx = dx * top, wz = dz * top;
  const sp = hyp(p.vx, p.vz);
  let ex = wx - p.vx, ez = wz - p.vz;
  if (sp > 0.6) {
    // Split the wanted change into along-the-run and sideways parts with separate limits.
    const ux = p.vx / sp, uz = p.vz / sp;
    const along = ex * ux + ez * uz, side = -ex * uz + ez * ux;
    const agility = 0.8 + 0.25 * (p.r.agi / 75);
    const up = RUN.accel * Math.max(0.16, 1 - Math.pow(sp / (top + 0.6), 1.6));
    const a = clamp(along, -RUN.brake * DT, up * DT);
    const s = clamp(side, -RUN.turnGrip * agility * DT, RUN.turnGrip * agility * DT);
    p.vx += ux * a - uz * s; p.vz += uz * a + ux * s;
    p.lean = lerp(p.lean, clamp(s / DT / 15, -1, 1) * Math.min(1, sp / 6), 0.15);
  } else {
    const e = hyp(ex, ez), lim = RUN.accel * DT;
    if (e > lim) { ex *= lim / e; ez *= lim / e; }
    p.vx += ex; p.vz += ez;
    p.lean *= 0.85;
  }
  const fast = sprint && sp > 5;
  p.stamina = fast ? Math.max(0, p.stamina - DT / 14) : Math.min(1, p.stamina + DT / (len > 0.2 ? 20 : 9));
  if (turbo) {
    p.turbo = fast && !p.spent ? Math.max(0, p.turbo - DT / 3.6) : Math.min(1, p.turbo + DT / 8);
    if (p.turbo <= 0) p.spent = true; else if (p.turbo > 0.25) p.spent = false;
  }
}

export function turnTo(p, angle, rate = 11) {
  p.face = wrap(p.face + clamp(wrap(angle - p.face), -rate * DT, rate * DT));
}

export function integrate(p) {
  p.x += p.vx * DT; p.z += p.vz * DT;
  p.stride += hyp(p.vx, p.vz) * DT;
}

const CLOSE = { tackled: 1, tackle: 1, dive: 1, hit: 1, ptb: 1, pickup: 1, scrum: 1, down: 1, getup: 1, ground: 1, place: 1 };
// Keep bodies from passing through each other. People tangled up in a tackle or a scrum are left alone.
export function separate(players) {
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (a.bin > 0 || CLOSE[a.act?.type]) continue;
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j], dx = b.x - a.x;
      const R = a.size === 1 && b.size === 1 ? 0.6 : 0.3 * (sized(a.size).wide + sized(b.size).wide);
      if (dx > R || dx < -R || b.bin > 0 || CLOSE[b.act?.type]) continue;
      const dz = b.z - a.z, d2 = dx * dx + dz * dz;
      if (d2 > R * R || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), push = (R - d) * 0.5, ma = a.r.str + sized(a.size).mass, mb = b.r.str + sized(b.size).mass, wa = mb / (ma + mb), ux = dx / d, uz = dz / d;
      a.x -= ux * push * 2 * wa; a.z -= uz * push * 2 * wa;
      b.x += ux * push * 2 * (1 - wa); b.z += uz * push * 2 * (1 - wa);
    }
  }
}

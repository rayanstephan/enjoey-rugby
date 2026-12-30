// HOW PLAYERS MOVE: every number for weight, footwork and running, in one place.
// Too heavy? Raise accel, grip and plant.burst, or lower plant.time. Too floaty? Do the opposite, and raise contact.drag.
// Speeds are metres a second, forces metres a second per second, angles radians, times seconds. The match runs in fixed steps (DT, 60 a second).
import { DT } from './constants.js';
import { clamp, hyp, lerp, wrap } from './util.js';

export const MOVE = {
  // The four kinds of rugby league body. top: slowest and fastest full sprint, a player's own pace rating decides where he is between them.
  // accel: first steps (higher = quicker off the mark). brake: how hard he can stop. grip: how tightly he turns (lower = wider arcs). mass: kg, for contact.
  kinds: {
    prop: { roles: ['PR'], top: [7.2, 7.8], accel: 0.9, brake: 0.82, grip: 0.6, mass: 114 },          // hard to start, hard to turn, hard to stop
    edge: { roles: ['SR', 'LK'], top: [7.8, 8.4], accel: 1.0, brake: 0.95, grip: 0.86, mass: 105 },
    half: { roles: ['HK', 'HB', 'FE'], top: [8.2, 8.8], accel: 1.16, brake: 1.16, grip: 1.16, mass: 88 }, // quickest first step, turns on a coin
    back: { roles: ['CE', 'WG', 'FB'], top: [9.2, 10], accel: 1.04, brake: 1.06, grip: 1.06, mass: 94 },  // the fastest at full stretch
  },
  jog: 0.6,          // jogging speed as a share of his sprint. Higher: everybody hurries.
  tired: 0.78,       // sprint with no energy left, as a share of a fresh one
  turbo: 1.04,       // arcade sprint with turbo
  // Speeding up: a drive off the mark that fades towards top speed.
  accel: 10.8,       // from standing. Higher: snappier. Lower: heavier.
  drive: 1.18,       // how much stronger the first steps are, up to driveTo
  driveTo: 3.4,      // m/s: the end of the drive, about the first two metres
  fade: 1.45,        // how the push fades: higher keeps pushing for longer and reaches top speed sooner
  brake: 12.5,       // letting off or slowing down. Higher: stops on the spot. Lower: skids on.
  // Turning: the ground only gives so much sideways grip, so the faster he runs the wider he turns.
  grip: 13,          // Higher: tighter turns everywhere
  gripSlow: 1.3, gripFast: 0.56, // grip when walking and at full sprint, as a share of the above
  snap: 1.14,        // extra grip and first step for the player somebody is steering, so the stick feels sharp
  // The plant: a hard change of direction at speed needs a foot in the ground and a dip, then a burst out of it.
  plant: { from: 4.4, angle: 0.95, time: 0.2, brake: 20, burst: 1.45, burstFor: 0.32, again: 0.45 }, // from: slowest speed that needs one; angle: sharper than this (0.95 = 55 degrees); again: rest before the next
  // Which way the body points. Hips follow the run, chest and eyes the play.
  shuffle: 0.63,     // top speed sideways or backwards while facing the ball, as a share of his sprint (0.6 to 0.75)
  hipTurn: 9, hipTurnFast: 5.5,  // how fast hips come round, standing and at full sprint
  chest: 0.62, chestMax: 0.95, chestTurn: 7, // how much of the way to the ball the chest turns, its limit, and how fast
  look: 1.35,        // how far the head turns from the chest's way
  // Contact: both bodies end up sharing one speed, by weight, and grind to a stop.
  contact: { drag: 4.2, blend: 0.3, legs: 0.36, bump: 0.3 }, // drag: higher stops a tackle sooner; blend: how fast the two speeds become one; legs: how much a strong runner drives on; bump: speed passed on when shoulders meet without a tackle
  // Running lines in attack.
  lines: { curve: 1.7, hold: 0.5, gap: 3.2 }, // curve: metres an over or under line bends; hold: pace of a man who has got level with the ball; gap: least room between two support runners
};

// HOW THE BALL MOVES. An oval ball: it matters which way up it lands.
export const BALL = {
  drag: 0.0095, spiralDrag: 0.0072, // air resistance, 1/m: tumbling, and cutting through the air on a spiral. Higher: shorter, steeper kicks
  wind: 0.24,          // sideways push on a kick, m/s^2 for each m/s of wind
  belly: { up: 0.4, keep: 0.8, side: 0.06 },  // landing flat on its side: how much height and forward speed it keeps, how far it shoots off line. Low and straight
  point: { up: 0.62, keep: 0.6, side: 0.5 },  // landing on its point: springs up, loses pace, and goes anywhere
  rollDecel: 3.4,      // grass slowing a rolling ball, m/s^2. Higher: stops sooner
  wobble: 1.5,         // sideways weave of a slow rolling ball, m/s^2
  spinDecay: 0.4,      // per second
  tumble: { bomb: 9, grubber: 15, drop: 12, place: 12, restart: 11, loose: 8 }, // end over end, radians a second
  pass: { slow: 12, more: 0.5, fast: 24, lead: 1, pop: 4.6 }, // speed: slow + more x distance, up to fast (m/s); lead: how far ahead of a running man (1 = where he will be); pop: shorter than this it turns over gently instead of spiralling
  catch: 0.15,         // seconds from first touch to settled in his hands. Longer: softer hands
  // Where it is carried, metres on the chest of a 1.8 m man: [to his left, up, ahead]. A ball too close to or far from the jersey: change the last number.
  carry: { ready: [0, 0.02, 0.33], tuck: [0.245, -0.055, 0.16], brace: [0.02, -0.06, 0.275], topOut: 0.05 }, // both hands in front; one arm (the side is mirrored); hugged in contact; topOut: a little further out in the top view, to stand clear of the shirt
  shadow: { size: 0.2, grow: 0.05, dark: 0.6, gone: 16 }, // the patch right under it: radius on the grass, metres wider for each metre up, how dark, and the height at which it has faded out
};

const KIND = {}; for (const k in MOVE.kinds) for (const r of MOVE.kinds[k].roles) KIND[r] = { name: k, ...MOVE.kinds[k] };
export const kindOf = (p) => KIND[p.role] ?? KIND.SR;
export const massOf = (p) => kindOf(p).mass * (0.9 + (p.r.str - 60) / 300) * Math.max(0.5, p.size ?? 1) ** 1.5;
export const sprintOf = (p) => { const [a, b] = kindOf(p).top; return lerp(a, b, clamp((p.r.pac - 55) / 40, 0, 1)); };
export const topSpeed = (p, sprint, turbo = false) => { const top = sprintOf(p); return !sprint ? top * MOVE.jog : turbo ? top * (p.spent ? MOVE.tired : MOVE.turbo) : top * lerp(MOVE.tired, 1, clamp(p.stamina * 2.5, 0, 1)); };

// Move p towards (dx, dz), length 0 to 1. steered: somebody has him on a stick.
export function movePlayer(p, dx, dz, sprint, mult = 1, turbo = false, steered = false) {
  const len = hyp(dx, dz), K = kindOf(p), S = steered ? MOVE.snap : 1, L = MOVE.plant; if (len > 1) { dx /= len; dz /= len; }
  sprint = sprint && len > 0.3; const top = topSpeed(p, sprint, turbo) * mult, full = sprintOf(p), sp = hyp(p.vx, p.vz), ex = dx * top - p.vx, ez = dz * top - p.vz;
  p.plant = Math.max(0, p.plant - DT); p.plantCd = Math.max(0, p.plantCd - DT); p.burst = Math.max(0, p.burst - DT);
  const push = MOVE.accel * K.accel * S * (sp < MOVE.driveTo ? MOVE.drive : 1) * (p.burst > 0 ? L.burst : 1);
  if (sp > 0.6) {
    const ux = p.vx / sp, uz = p.vz / sp, along = ex * ux + ez * uz, side = -ex * uz + ez * ux, turn = len > 0.3 ? Math.acos(clamp((dx * ux + dz * uz) / Math.min(1, len), -1, 1)) : 0;
    if (p.plant > 0 && p.plant <= DT) p.burst = L.burstFor;                                   // out of the plant
    else if (p.plant <= 0 && p.plantCd <= 0 && sp > L.from && turn > L.angle) { p.plant = L.time * clamp(turn / 2, 0.6, 1.4) * clamp(sp / 7, 0.7, 1.3); p.plantCd = p.plant + L.again; p.plantSide = Math.sign(side) || 1; }
    const up = push * Math.max(0.1, 1 - Math.pow(sp / (top + 0.5), MOVE.fade)), down = (p.plant > 0 ? L.brake : MOVE.brake) * K.brake;
    const grip = MOVE.grip * K.grip * (0.85 + 0.2 * (p.r.agi / 75)) * S * lerp(MOVE.gripSlow, MOVE.gripFast, clamp(sp / full, 0, 1)) * (p.plant > 0 ? 1.15 : 1);
    const a = clamp(along, -down * DT, up * DT), s = clamp(side, -grip * DT, grip * DT);
    p.vx += ux * a - uz * s; p.vz += uz * a + ux * s; p.lean = lerp(p.lean, clamp(s / DT / 13, -1, 1) * Math.min(1, sp / 6), 0.15);
  } else {
    const e = hyp(ex, ez), lim = push * DT, k = e > lim ? lim / e : 1; p.vx += ex * k; p.vz += ez * k; p.lean *= 0.85; if (p.plant > 0) { p.plant = 0; p.burst = L.burstFor; }
  }
  const fast = sprint && sp > full * 0.62;
  p.stamina = fast ? Math.max(0, p.stamina - DT / 14) : Math.min(1, p.stamina + DT / (len > 0.2 ? 20 : 9));
  if (turbo) { p.turbo = fast && !p.spent ? Math.max(0, p.turbo - DT / 3.6) : Math.min(1, p.turbo + DT / 8); if (p.turbo <= 0) p.spent = true; else if (p.turbo > 0.25) p.spent = false; }
}

// Hips to an angle; at speed they come round more slowly.
export function turnTo(p, angle, rate = null) { const r = rate ?? lerp(MOVE.hipTurn, MOVE.hipTurnFast, clamp(hyp(p.vx, p.vz) / 8, 0, 1)) * (0.7 + 0.3 * kindOf(p).grip); p.face = wrap(p.face + clamp(wrap(angle - p.face), -r * DT, r * DT)); }

// Chest and head: towards `at` (the ball, or wherever he runs) as far as a body twists.
export function watch(p, angle) {
  const off = clamp(wrap(angle - p.face) * MOVE.chest, -MOVE.chestMax, MOVE.chestMax), k = MOVE.chestTurn * DT; if (Math.abs(wrap(angle - p.face)) > 2.7) { p.torso *= 1 - k; p.look *= 1 - k; return; } // right behind him: he looks where he goes
  p.torso += clamp(off - p.torso, -k, k); p.look += clamp(clamp(wrap(angle - p.face - p.torso), -MOVE.look, MOVE.look) - p.look, -k * 1.6, k * 1.6);
}

// What he is doing, as one word. The drawing blends between them; tests and tools read them.
export function stateOf(m, p) {
  const a = p.act, t = a?.type, sp = hyp(p.vx, p.vz), full = sprintOf(p), has = m.ball.owner === p.i;
  if (t === 'ptb' || t === 'pickup' || t === 'getup') return 'PlayTheBallReset';
  if (t === 'kick' || t === 'place') return 'KickApproach';
  if (t === 'pass') return 'PassOrOffload';
  if (t === 'tackled') return has ? 'BallCarryBrace' : 'GrappleDrive';
  if (t === 'tackle' || t === 'hit' || t === 'dive') return a.made ? 'GrappleDrive' : 'TackleShoot';
  if (t === 'step' || p.plant > 0) return 'SideStepCut';
  if (has && p.guard > 0) return 'BallCarryBrace';
  if (p.retreat) return 'RetreatTenMetres';
  if (sp < 0.5) return 'Idle';
  if (Math.abs(wrap(Math.atan2(p.vx, p.vz) - p.face)) > 0.8) return 'ShuffleBackpedal';
  if (sp > full * 0.86) return 'Sprint';
  if (p.burst > 0 || (p.sprint && sp > p.was + 2 * DT)) return 'Accelerate';
  return 'Jog';
}
export function note(m, p) { const s = stateOf(m, p); if (s !== p.state) { p.state = s; p.stateT = 0; } else p.stateT += DT; p.was = hyp(p.vx, p.vz); }

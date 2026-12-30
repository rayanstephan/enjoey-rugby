import { DT, sized } from './constants.js';
import { hyp } from './util.js';
import { MOVE, massOf } from './movement.js';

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
    torso: 0, look: 0,               // chest from hips, head from chest: which way they point (face is the hips)
    plant: 0, plantCd: 0, burst: 0, plantSide: 1, was: 0, // footwork (movement.js)
    state: 'Idle', stateT: 0, retreat: false, pace: 1,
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

export function integrate(p) {
  p.x += p.vx * DT; p.z += p.vz * DT;
  p.stride += hyp(p.vx, p.vz) * DT;
}

const CLOSE = { tackled: 1, tackle: 1, dive: 1, hit: 1, ptb: 1, pickup: 1, scrum: 1, down: 1, getup: 1, ground: 1, place: 1, blasted: 1 };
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
      const d = Math.sqrt(d2), push = (R - d) * 0.5, ma = massOf(a), mb = massOf(b), wa = mb / (ma + mb), ux = dx / d, uz = dz / d;
      a.x -= ux * push * 2 * wa; a.z -= uz * push * 2 * wa;
      b.x += ux * push * 2 * (1 - wa); b.z += uz * push * 2 * (1 - wa);
      // Shoulders that meet pass some of their speed on, by weight.
      const hit = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz; if (hit > 0.5 && a.team !== b.team) { const J = hit * MOVE.contact.bump; a.vx -= ux * J * wa; a.vz -= uz * J * wa; b.vx += ux * J * (1 - wa); b.vz += uz * J * (1 - wa); }
    }
  }
}

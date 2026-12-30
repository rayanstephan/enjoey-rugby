import { DEFENCES, DT, HELP, PLAYS } from './constants.js';
import { clamp, dist, hyp } from './util.js';
import { dirOf, fit, pickReceiver, ready, room } from './kicks.js';
import { orderBall, startTackle } from './actions.js';
import { offload } from './ruck.js';
import { attackers, makePlan, spreadLine } from './ai.js';
import { KIND, use } from './powers.js';

// What one person's device sends each tick. Directions are pitch directions: +x is screen right,
// +z is towards the camera. This small object is also all that online play needs to send.
// play: 0 none, or 1 hitup, 2 far, 3 near, 4 crossover, 5 back (a set play, see PLAYS).
export const emptyInput = () => ({ x: 0, z: 0, sprint: false, pass: false, kick: false, bomb: false, step: false, drop: false, play: 0 });

export const newController = (team, name = '') => ({
  team, name, player: -1, prev: emptyInput(), charge: -1, chargeKind: '', buffer: null, switchT: 0, ruckId: -1,
  passHold: -1, // seconds the pass button has been held (-1 when not held)
});

export const CHARGE_TIME = 0.8; // seconds to full power
const TAP = 0.17;               // a kick held for less than this is a grubber
const PASS_CUT = 0.3;           // a pass held this long (or more) is a cut-out
const PASS_AUTO = 0.45;         // and after this long it goes by itself

const setPlayer = (c, i) => { if (c.player !== i) { c.player = i; c.switchT = 0; } };
const controllerOf = (m, p) => m.controllers[(m.steered[p.i] ?? 0) - 1];

// A pass or kick pressed just before the ball arrives is used the moment it does.
export function takeBuffer(m, p) {
  const c = controllerOf(m, p), o = c?.buffer ?? null;
  if (o?.type === 'pass' && o.to === undefined) return null; // an aim-only pass (from the ruck) waits for him to have the ball
  if (c) c.buffer = null;
  return o;
}

export function autoSwitch(m, c) {
  const b = m.ball, taken = (i) => m.controllers.some((o) => o !== c && o.player === i);
  const mine = (i) => i >= 0 && m.players[i].team === c.team && fit(m.players[i]) && !taken(i);
  c.switchT += DT;
  // A restart or goal kick is taken by the first controller on the kicking side; a second one steps off the kicker.
  if (m.phase === 'goalkick') {
    const g = m.goalKick, first = m.controllers.find((o) => o.team === g.team);
    if (c === first && c.team === g.team && fit(m.players[g.taker])) return setPlayer(c, g.taker);
    if (c.player === g.taker) setPlayer(c, bestDefender(m, c, taken, g.taker));
    return;
  }
  if (m.phase === 'set' && m.players[m.restart.taker].team === c.team) {
    const t = m.restart.taker;
    if (c === m.controllers.find((o) => o.team === c.team) && fit(m.players[t])) return setPlayer(c, t);
    if (c.player === t) return setPlayer(c, bestDefender(m, c, taken, t));
  }
  if (m.phase === 'ruck' || m.phase === 'scrum') {
    if (mine(m.ruck.dh)) return setPlayer(c, m.ruck.dh);
    if (attackers(m) === c.team) { const cur = m.players[c.player]; if (!cur || cur.team !== c.team || !fit(cur)) setPlayer(c, spare(m, c, taken)); return; }
    if (c.ruckId === m.ruck.id && fit(m.players[c.player] ?? { bin: 1 })) return;
    // New ruck to defend: take a man in the line close to the ball, on the side it is likely to go.
    c.ruckId = m.ruck.id;
    const side = m.plan?.side ?? 1; let best = -1, bs = 1e9;
    for (const p of m.players) {
      if (p.team !== c.team || !fit(p) || taken(p.i) || p.duty !== 'line' || p.act?.lock) continue;
      const s = Math.abs(p.lane - m.ruck.z - side * 4.5) + dist(p, { x: m.line.x, z: p.lane }) * 0.25 - (p.star ? 3 : 0);
      if (s < bs) { bs = s; best = p.i; }
    }
    if (best >= 0) {
      setPlayer(c, best);
      // A person who is running about by himself leaves a gap: the others close up without him.
      if ((c.rest ?? 0) < 0.35) spreadLine(m, m.players.filter((p) => p.team === c.team && fit(p) && p.i !== best), m.ruck, !m.ruck.scrum);
    }
    return;
  }
  if (mine(b.owner)) return setPlayer(c, b.owner);
  if (b.owner < 0 && mine(b.target)) return setPlayer(c, b.target);
  const cur = m.players[c.player];
  if (!cur || !fit(cur)) return setPlayer(c, spare(m, c, taken));
  if (m.phase !== 'play') return;
  // Loose or kicked ball: hand over to someone who can reach it.
  if (b.owner < 0) {
    if (c.switchT < 0.45 && ready(cur)) return;
    let best = cur;
    for (const p of m.players) if (p.team === c.team && ready(p) && p.onside && !taken(p.i) && (p.chase.t < best.chase.t || !best.onside)) best = p;
    if (best !== cur && (best.chase.t < cur.chase.t - 0.4 || !cur.onside || !ready(cur))) setPlayer(c, best.i);
    return;
  }
  // On the ground, or out of it while somebody else is right there.
  const d = dirOf(m, m.players[b.owner].team), beaten = (cur.x - b.x) * d < -5 && dist(cur, b) > 7, far = dist(cur, b) > 17;
  if ((cur.act?.lock && !cur.act.made && cur.act.t > 0.45) || ((beaten || far) && c.switchT > 0.9)) {
    const i = bestDefender(m, c, taken, cur.i);
    if (i >= 0 && (dist(m.players[i], b) < dist(cur, b) - 3 || cur.act?.lock)) setPlayer(c, i);
  }
}

// The man a controller gets when his own player is out: in attack the best support runner, in defence another defender.
function spare(m, c, taken) {
  if (attackers(m) !== c.team) return bestDefender(m, c, taken);
  const b = m.ball, d = dirOf(m, c.team);
  let best = -1, bs = -1e9;
  for (const p of m.players) {
    if (p.team !== c.team || !fit(p) || taken(p.i) || p.i === b.owner) continue;
    const s = Math.min(room(m, p), 8) * 0.35 - Math.abs(dist(p, b) - 8) * 0.3 - (p.act?.lock ? 6 : 0) + ((p.x - b.x) * d < 1 ? 1.5 : 0);
    if (s > bs) { bs = s; best = p.i; }
  }
  return best;
}

// A set play called by a person on the side in possession: in the ruck, in the last second before a tackle lands, or for a tap.
// A tap has its ruck already, so it is laid out again now; otherwise the call waits in m.set.play for the next play-the-ball.
function callDefence(m, c, kind) { // stays until another is called; the same again gives it back to the team
  if (!kind || !['play', 'ruck', 'scrum', 'set'].includes(m.phase)) return;
  m.dcall ??= [null, null]; const off = m.dcall[c.team] === kind; m.dcall[c.team] = off ? null : kind; m.events.push({ type: 'play', team: c.team, kind: off ? 'auto' : kind, defence: true });
}
function callPlay(m, c, kind) {
  if (!kind) return;
  const ruck = m.phase === 'ruck' && m.ruck?.team === c.team;
  const tap = m.phase === 'set' && m.restart?.type === 'tap' && m.restart.team === c.team;
  const tackle = m.phase === 'play' && !!m.tk && m.set.team === c.team && m.players[m.tk.on]?.team === c.team && m.tk.t >= m.tk.dur - 1;
  if (!(ruck || tap || tackle) || m.set.play === kind) return;
  m.events.push({ type: 'play', team: c.team, kind });
  if (tap) m.plan = makePlan(m, c.team, kind);
  else m.set.play = kind;
}

function bestDefender(m, c, taken, except = -1) {
  const b = m.ball, d = -dirOf(m, c.team);
  let best = -1, bs = 1e9;
  for (const p of m.players) {
    if (p.team !== c.team || !fit(p) || p.i === except || taken(p.i)) continue;
    const s = dist(p, { x: b.x + b.vx * 0.3, z: b.z + b.vz * 0.3 }) + ((p.x - b.x) * d < -0.5 ? 5 : 0) + (p.act?.lock ? 8 : 0) + (p.onside ? 0 : 4);
    if (s < bs) { bs = s; best = p.i; }
  }
  return best;
}

// Read the buttons for one controller and turn them into orders.
export function readController(m, c, inp) {
  const p = m.players[c.player], b = m.ball, was = c.prev;
  const down = (k) => inp[k] && !was[k];
  c.prev = { ...inp };
  c.rest = hyp(inp.x, inp.z) > 0.2 ? 0 : (c.rest ?? 0) + DT; // seconds with the stick at rest
  if (c.buffer && (c.buffer.life -= DT) <= 0) c.buffer = null;
  const L = hyp(inp.x, inp.z), aim = L > 0.25 ? { x: inp.x / L, z: inp.z / L } : null;
  if (!p || !['play', 'set', 'ruck', 'scrum'].includes(m.phase)) { c.charge = -1; c.passHold = -1; return; }
  const err = HELP[m.difficulty].err, d = dirOf(m, c.team), has = b.owner === p.i && m.phase !== 'ruck';
  const kickOrder = (kind, power) => ({ type: 'kick', kind, power, ax: aim?.x ?? 0, az: aim?.z ?? 0, err });
  if (inp.play > 10) { if (was.play !== inp.play) use(m, p, KIND[inp.play]); }
  else if (inp.play > 0 && was.play !== inp.play) attackers(m) === c.team || (m.phase === 'set' && m.restart.team === c.team) ? callPlay(m, c, PLAYS[inp.play]) : callDefence(m, c, DEFENCES[inp.play]);

  // Kick-offs and drop-outs: aim, hold for power, let go.
  if (m.phase === 'set') {
    c.passHold = -1;
    if (m.restart.taker !== p.i || m.restart.type === 'tap' || p.act) { c.charge = -1; return; }
    if (down('kick') || down('bomb')) c.charge = 0;
    if (c.charge >= 0) {
      c.charge += DT;
      if (!(inp.kick || inp.bomb) || c.charge > CHARGE_TIME * 1.4) {
        orderBall(m, p, { ...kickOrder(m.restart.type === 'dropout' ? 'drop' : 'place', clamp(c.charge / CHARGE_TIME, 0.1, 1)), restart: m.restart.type });
        c.charge = -1;
      }
    }
    return;
  }

  if (attackers(m) === c.team) {
    c.attackT = (c.attackT ?? 1) + DT;
    if (m.phase === 'ruck' || m.phase === 'scrum') {
      // The dummy half is on his way: remember what to do when he picks it up.
      c.charge = -1; c.passHold = -1;
      if (down('pass')) c.buffer = { type: 'pass', aim, life: 1.6 };
      return;
    }
    if (m.tk?.on === p.i) { c.charge = -1; c.passHold = -1; if (down('pass')) offload(m, p, aim); return; }
    const X = m.pitch.length / 2;
    if (has && Math.abs(p.x) > X + 0.02 && ['pass', 'kick', 'bomb', 'step', 'drop'].some(down)) { c.charge = -1; c.passHold = -1; return orderBall(m, p, { type: 'ground' }); } // over the line every button is Touch down
    if (has && c.buffer?.aim !== undefined && c.buffer.type === 'pass') { const o = c.buffer; c.buffer = null; return throwTo(m, c, p, o.aim, true); }
    const send = (o) => { if (has) orderBall(m, p, o); else c.buffer = { ...o, life: 0.9 }; };
    if (inp.step && inp.pass && (down('step') || down('pass')) && has) { c.passHold = -1; return orderBall(m, p, { type: 'step', x: inp.x, z: inp.z, dummy: true }); }
    // The pass goes when the button comes up. Held for 0.3 s or more it is a cut-out; at 0.45 s it goes by itself.
    if (inp.pass && !was.pass) c.passHold = 0;
    else if (inp.pass && c.passHold >= 0) c.passHold += DT;
    if (c.passHold >= 0 && (!inp.pass || c.passHold >= PASS_AUTO)) { const held = c.passHold; c.passHold = -1; throwTo(m, c, p, aim, has, held >= PASS_CUT); }
    // Tackle and kick share a button: a tackle pressed just as the ball changes hands must not turn into a kick.
    const meant = c.attackT > 0.55 && (has || (b.pass && b.target === p.i));
    if (meant && (down('kick') || down('bomb'))) { c.charge = 0; c.chargeKind = down('bomb') ? 'bomb' : 'punt'; }
    if (c.charge >= 0) {
      c.charge += DT;
      const key = c.chargeKind === 'bomb' ? 'bomb' : 'kick';
      if (!inp[key] || c.charge > CHARGE_TIME * 1.3) {
        const power = clamp(c.charge / CHARGE_TIME, 0.12, 1), tap = key === 'kick' && c.charge < TAP;
        c.charge = -1;
        send(kickOrder(tap ? 'grubber' : c.chargeKind, tap ? 0.4 : power));
      }
    }
    if (down('drop') && has && hyp(d * X - p.x, p.z) < 4.6 * m.pitch.ten) send({ type: 'kick', kind: 'drop', err });
    if (down('step') && has) orderBall(m, p, { type: 'step', x: inp.x, z: inp.z });
  } else {
    c.charge = -1; c.buffer = null; c.attackT = 0; c.passHold = -1;
    if (down('pass')) {
      const i = bestDefender(m, c, (j) => m.controllers.some((o) => o !== c && o.player === j), p.i);
      if (i >= 0) setPlayer(c, i);
    } else if (m.phase !== 'play') return;
    else if (down('kick')) startTackle(m, p, 'tackle');
    else if (down('bomb')) startTackle(m, p, 'dive');
    else if (down('step')) startTackle(m, p, 'hit');
  }
}

function throwTo(m, c, p, aim, has, cut = false) {
  const q = pickReceiver(m, p, aim, cut), err = HELP[m.difficulty].err;
  if (!q) return;
  const o = { type: 'pass', to: q.i, err, cut };
  if (has) orderBall(m, p, o); else c.buffer = { ...o, life: 0.9 };
}

// The referee: sets and tackles, whistles, scoring, restarts and the clock.
import { BALL_R, DRILL, DT, POINTS, RULES, TIMES } from './constants.js';
import { clamp, dist, hyp, rnd } from './util.js';
import { newBall } from './ball.js';
import { pst } from './players.js';
import { dirOf, fit, kickScale, other, puntRange, rulesOf } from './kicks.js';
import { setDefence } from './ai.js';
import { startRuck, startScrum } from './ruck.js';
import { bestKicker, startGoalKick } from './goalkick.js';

const REACH = 1.3; // from a man's place to the ball under his hands when he dives for a try, for a man of 1.8 m

export const clockMinute = (m) => {
  const share = Math.min(1, m.time / m.half);
  return m.period > 2 ? Math.min(90, 81 + Math.floor((m.time / m.half) * 40)) : Math.min(40 * m.period, Math.floor((m.period - 1 + share) * 40) + 1);
};

export function call(m, type, team, text) {
  m.call = { type, team, text };
  m.events.push({ type: 'call', kind: type, team, text });
}

// Put everybody on given spots at once. m.cut tells the camera to cut rather than glide.
export function snapPlayers(m, spotOf) {
  for (const p of m.players) {
    const s = fit(p) ? spotOf(p) : benchSpot(m, p);
    p.x = s.x; p.z = s.z; p.vx = p.vz = 0; p.act = null; p.ko = false; p.guard = 0; p.onside = true; p.lean = 0;
    p.face = Math.atan2(m.ball.x - p.x || 0.01, m.ball.z - p.z);
  }
  m.cut++;
}
export const benchSpot = (m, p) => ({ x: (p.team ? 1 : -1) * (5 + p.slot.num * 0.35), z: -m.pitch.width / 2 - 2.6 });

// ---- What happens next --------------------------------------------------------------------------

// Whistle: stop play, then carry on with `next` after a pause.
export function later(m, next, pause = TIMES.dead, long = false) {
  m.phase = 'dead'; m.phaseT = 0; m.next = next; m.pause = pause;
  dropTackle(m);
  m.ball.target = -1; m.ball.pass = null; m.ball.knock = null;
  for (const c of m.controllers) { c.charge = -1; c.buffer = null; }
  m.events.push({ type: 'whistle', long });
}
export function dropTackle(m) {
  if (!m.tk) return;
  for (const i of [m.tk.on, ...m.tk.by]) { const q = m.players[i]; if (q.act?.lock && q.act.type !== 'ground') q.act = { type: 'getup', t: 0, dur: 0.5, lock: true }; }
  m.tk = null;
}

export function runDead(m) {
  if (m.phaseT < m.pause) return;
  const n = m.next;
  if (m.over) return endPeriod(m);
  if (m.siren && n.do !== 'goalkick') return endPeriod(m);
  if (n.do === 'kickoff') kickOff(m, n.team);
  else if (n.do === 'dropout') dropOut(m, n.team);
  else if (n.do === 'tap') tapRestart(m, n);
  else if (n.do === 'scrum') startScrum(m, n);
  else if (n.do === 'goalkick') startGoalKick(m, n);
  else if (n.do === 'touchkick') kickForTouch(m, n);
  else if (n.do === 'ruck') { newSet(m, n.team); Object.assign(m.ball, newBall(), { x: n.x, z: n.z }); startRuck(m, n.team, n.x, n.z, { snap: true }); }
}

// ---- Sets of six ----------------------------------------------------------------------------------

export function newSet(m, team, of = 6) {
  endSet(m, false);
  m.set = { team, tackle: 0, of, last: false, open: true, play: null }; // play: the set play called for the next play-the-ball
  m.stats[team].sets++;
}
export function endSet(m, ok) {
  if (!m.set.open) return;
  m.set.open = false;
  if (ok) m.stats[m.set.team].completed++;
}

// A tackle has been completed on c. Count it, and hand over on the last.
export function countTackle(m, c, x, z, { by = -1, big = false, again = false } = {}) {
  const s = m.set, team = c.team, op = other(team);
  if (again) { s.tackle = 0; s.of = 6; } else s.tackle++;
  const over = s.tackle >= s.of;
  s.last = !over && s.tackle === s.of - 1;
  m.events.push({ type: 'tackle', p: by, on: c.i, big, count: s.tackle, last: over });
  if (m.siren) return later(m, { do: 'end' }, 1.2, true);
  if (over) {
    endSet(m, true);
    m.events.push({ type: 'handover', team: op, why: 'last' });
    call(m, 'handover', op, 'HANDOVER');
    newSet(m, op);
    startRuck(m, op, x, z, { from: by, off: c.i });
  } else startRuck(m, team, x, z, { pl: c.i, by });
}

export function sixAgain(m, team) {
  m.set.tackle = 0; m.set.of = 6; m.set.last = false;
  m.events.push({ type: 'sixagain', team });
  call(m, 'sixagain', team, 'SIX AGAIN');
}

// ---- Errors ------------------------------------------------------------------------------------------

export function knockOn(m, p) {
  const b = m.ball;
  m.stats[p.team].errors++; pst(m, p, 'errors');
  b.knock = { by: p.i, team: p.team, x: b.x, z: b.z, t: 0 };
  m.events.push({ type: 'knockon', p: p.i });
}
export function whistleKnock(m) {
  const k = m.ball.knock, op = other(k.team);
  endSet(m, m.set.team !== k.team);
  call(m, 'knockon', op, 'KNOCK ON');
  later(m, { do: 'scrum', team: op, x: k.x, z: k.z });
}
export function forwardPass(m, pass) {
  const op = other(pass.team);
  m.stats[pass.team].errors++; pst(m, m.players[pass.by], 'errors'); endSet(m, false);
  m.events.push({ type: 'forward', p: pass.by });
  call(m, 'forward', op, 'FORWARD PASS');
  later(m, { do: 'scrum', team: op, x: pass.x, z: pass.z });
}

const WHY = { high: 'HIGH TACKLE', offside: 'OFFSIDE', full: 'OUT ON THE FULL', short: 'DID NOT GO TEN', ruck: 'HOLDING DOWN' };
// `team` gets the penalty. Owner's rule: in kicking range it is always a shot at goal.
export function penalty(m, team, why, by, x, z) {
  const P = m.pitch, d = dirOf(m, team), X = P.length / 2, op = other(team), p = m.players[by];
  m.stats[op].penalties++; endSet(m, team === m.set.team);
  m.events.push({ type: 'penalty', team, why, p: by });
  call(m, 'penalty', team, 'PENALTY: ' + WHY[why]);
  if (why === 'high' && p && ++p.highs >= 2) sinBin(m, p);
  x = clamp(x * d, -X + 1, X - 1); z = clamp(z, -P.width / 2 + 2, P.width / 2 - 2);
  if (hyp(X - x, z) <= 4.5 * P.ten) {
    // Too close to the line or too narrow: take it back in line with the mark.
    const back = Math.max(X - x, P.ten * 1.1 + Math.abs(z) * 0.4);
    return later(m, { do: 'goalkick', kind: 'penalty', team, x: d * (X - back), z }, 1.5);
  }
  later(m, { do: 'touchkick', team, x: x * d, z }, 1.5);
}

export function sinBin(m, p) {
  p.bin = m.half / 4; p.highs = 1; p.act = null; p.guard = 0; // 10 game minutes
  m.events.push({ type: 'sinbin', p: p.i });
  call(m, 'sinbin', other(p.team), 'SIN BIN');
}
export function runBin(m, dt) {
  for (const p of m.players) if (p.bin > 0 && (p.bin -= dt) <= 0) { p.bin = 0; p.act = p.ko ? { type: 'getup', t: 0, dur: 0.9, lock: true } : null; p.onside = true; if (p.ko) p.ko = false; else m.events.push({ type: 'back', p: p.i }); }
}

// Penalty out of range: a kick for touch that finds touch by itself, then a tap with a fresh set.
function kickForTouch(m, n) {
  const P = m.pitch, d = dirOf(m, n.team), X = P.length / 2, p = bestKicker(m, n.team), b = m.ball;
  const side = Math.sign(n.z) || 1, up = Math.min(n.x * d + puntRange(m, p) * 0.5, X - 1.8 * P.ten);
  p.x = n.x; p.z = n.z; p.vx = p.vz = 0; p.face = Math.atan2(d, side * 0.8);
  Object.assign(b, newBall(), { x: p.x, z: p.z, y: 1.1, owner: p.i, held: true, last: p.i, lastTeam: p.team });
  p.act = { type: 'kick', kind: 'punt', t: 0, dur: 0.6, hit: 0.24, power: 0.6, order: { type: 'kick', kind: 'punt', tx: up * d, tz: side * (P.width / 2 + 1.5), err: 0.2, restart: 'touch' } };
  m.cut++;
  m.phaseT = 0; m.pause = 2.2; m.next = { do: 'tap', team: n.team, x: up * d, z: side * (P.width / 2 - P.ten), why: 'penalty' };
}

// ---- Scoring -------------------------------------------------------------------------------------------

export function addScore(m, team, kind, pts, by) {
  m.score[team] += pts;
  m.scorers.push({ team, by, kind, pts, minute: clockMinute(m) });
  if (m.period > 2) m.over = true; // golden point
}

// A grounding may go upstairs first. Otherwise the try is awarded at once.
export function scoreTry(m, p) {
  const bk = m.ridiculous ? null : bunkerOf(m, p);
  if (bk) return upstairs(m, p, bk);
  awardTry(m, p);
}

// The Bunker (full rules only, never in drills). Four reasons to send a try upstairs: (a) tackled or a defender about a metre off,
// (b) about a metre from the touch-in-goal or dead-ball line, (c) a pass just forward, (d) a random one in five otherwise.
// debug.bunker forces it for tests: 'try' | 'no try' send every try upstairs with that verdict, 'never' sends none.
function bunkerOf(m, p) {
  const force = m.debug?.bunker ?? null;
  if (!RULES[m.rules].bunker || m.drill || force === 'never') return null;
  const P = m.pitch, X = P.length / 2, W = P.width / 2;
  let nearest = -1, gap = Infinity;
  for (const o of m.players) if (o.team !== p.team && fit(o) && dist(o, p) < gap) { gap = dist(o, p); nearest = o.i; }
  const held = m.tk?.on === p.i;
  let check = null, noTry = 0;
  if (held || gap < 1) { check = 'grounding'; noTry = held ? 0.3 : 0.15; }
  else if (Math.abs(p.z) > W - 1 || Math.abs(p.x) > X + P.inGoal - 1) { check = 'touch'; noTry = 0.25; }
  else if (m.lastPass && m.lastPass.team === p.team && m.lastPass.fwd >= 0.6) { check = 'forward pass'; noTry = 0.35; }
  else if (!force && rnd(m) < 0.2) { check = rnd(m) < 0.5 ? 'grounding' : 'onside'; noTry = 0; }
  if (!check) { if (!force) return null; check = 'grounding'; }
  if (force) noTry = force === 'no try' ? 1 : 0;
  return { check, noTry, by: held ? m.tk.by[0] : nearest, pass: check === 'forward pass' ? m.lastPass : null };
}

// Stop the play where the try was grounded, and hold the verdict. The verdict is drawn now, with the rest of the match.
function upstairs(m, p, bk) {
  const b = m.ball;
  dropTackle(m);
  Object.assign(b, { owner: -1, held: false, vx: 0, vy: 0, vz: 0, y: BALL_R, target: -1, pass: null, kick: null, knock: null, last: p.i, lastTeam: p.team });
  for (const c of m.controllers) { c.charge = -1; c.buffer = null; }
  m.phase = 'bunker'; m.phaseT = 0;
  m.bunker = { team: p.team, p: p.i, check: bk.check, onField: 'try', verdict: null, t: 0, by: bk.by, pass: bk.pass, result: rnd(m) < bk.noTry ? 'no try' : 'try' };
}

// The verdict at 3 s, then (at 4 s) a try is awarded as normal, or the fault is ruled as the restart.
export function runBunker(m) {
  const k = m.bunker;
  k.t = m.phaseT; underHands(m);
  if (k.verdict === null && m.phaseT >= TIMES.bunker) {
    k.verdict = k.result;
    m.events.push({ type: 'bunker', team: k.team, p: k.p, check: k.check, verdict: k.verdict });
  }
  if (m.phaseT < TIMES.bunkerEnd) return;
  if (k.verdict === 'try') return awardTry(m, m.players[k.p]);
  const p = m.players[k.p];
  if (k.check === 'touch') { metres(m, p); m.stats[k.team].errors++; pst(m, p, 'errors'); return handOut(m, other(k.team), 'carried', p.x, p.z); }
  if (k.check === 'forward pass' && k.pass) return forwardPass(m, k.pass);
  heldUp(m, p, k.by); // grounding: held up, a play-the-ball ten out
}

// The try itself: points, stats, the celebration, and the conversion to follow.
export function awardTry(m, p) {
  const team = p.team, b = m.ball, a = m.assist;
  const assist = a >= 0 && a !== p.i && m.players[a].team === team ? a : -1;
  metres(m, p); endSet(m, true);
  m.stats[team].tries++; pst(m, p, 'tries');
  if (assist >= 0) pst(m, m.players[assist], 'assists');
  addScore(m, team, 'try', POINTS.try, p.i);
  dropTackle(m);
  m.phase = 'score'; m.phaseT = 0; m.tryAt = { team, by: p.i, z: clamp(p.z, -m.pitch.width / 2 + 1.5, m.pitch.width / 2 - 1.5) };
  Object.assign(b, { owner: -1, held: false, vx: 0, vy: 0, vz: 0, y: BALL_R, target: -1, pass: null, kick: null, knock: null, last: p.i, lastTeam: team });
  m.events.push({ type: 'try', team, p: p.i, assist, wild: m.ridiculous, score: [...m.score] });
  call(m, 'try', team, 'TRY');
  // Arcade: two tries in a row and the side is on fire, until the others score.
  if (rulesOf(m).fire) {
    m.streak = m.streak.team === team ? { team, n: m.streak.n + 1 } : { team, n: 1 };
    if (m.fire === other(team)) m.fire = -1;
    if (m.streak.n >= 2 && m.fire !== team) { m.fire = team; m.events.push({ type: 'fire', team }); }
  }
}
// The ball where the scorer's hands have it, for as long as he lies there.
function underHands(m) {
  const b = m.ball, p = m.players[b.last]; if (b.owner >= 0 || p?.act?.type !== 'ground') return false;
  const far = REACH * (p.height / 180); b.x = p.x + Math.sin(p.face) * far; b.z = p.z + Math.cos(p.face) * far; b.y = BALL_R; b.vx = b.vy = b.vz = b.sx = b.sy = b.sz = 0; return true;
}
export function runScore(m) {
  // The ball stays under the scorer's hands until he gets up, and then rolls a little way off.
  { const b = m.ball, t = m.phaseT, d = dirOf(m, m.tryAt.team); if (!underHands(m) && b.owner < 0) { const s = t - (m.tryAt.up ??= t), v = s < 1.4 ? 1.1 * (1 - s / 1.4) : 0; b.vx = d * v; b.vz = (m.tryAt.z > 0 ? -0.7 : 0.7) * v; b.x += b.vx * DT; b.z += b.vz * DT; } }
  if (m.phaseT < TIMES.score) return;
  if (m.over) return endPeriod(m);
  const P = m.pitch, { team, z } = m.tryAt, d = dirOf(m, team), back = P.ten * 1.3 + Math.abs(z) * 0.55;
  startGoalKick(m, { kind: 'conversion', team, x: d * (P.length / 2 - back), z });
}

export function fieldGoal(m, good) {
  const k = m.ball.kick, P = m.pitch, d = dirOf(m, k.team);
  const far = hyp((d * P.length) / 2 - k.x, k.z) > 4 * P.ten, pts = far ? POINTS.longField : POINTS.field;
  k.judged = true;
  if (good) { m.stats[k.team].fieldGoals++; pst(m, m.players[k.by], 'fieldGoals'); addScore(m, k.team, 'field', pts, k.by); brokenStreak(m, k.team); }
  m.events.push({ type: 'goal', team: k.team, p: k.by, kind: 'field', pts: good ? pts : 0, good, wild: m.ridiculous, score: [...m.score] });
  if (!good) return;
  endSet(m, true);
  call(m, 'field', k.team, pts === 2 ? 'TWO-POINT FIELD GOAL' : 'FIELD GOAL');
  later(m, { do: 'kickoff', team: other(k.team) }, 2.2, m.over);
}
export function brokenStreak(m, team) { if (m.streak.team !== team) { m.streak = { team: -1, n: 0 }; if (m.fire === other(team)) m.fire = -1; } }

// The carrier has got the ball to the ground in an in-goal area.
export function groundBall(m, p) {
  const X = m.pitch.length / 2, up = p.x * dirOf(m, p.team);
  if (up > X - 0.7) return scoreTry(m, p);
  if (up < -X + 0.3) return deadBall(m, p.team, p.fromKick && rulesOf(m).grounded === 'twenty');
}

export function heldUp(m, c, by) {
  const P = m.pitch, d = dirOf(m, c.team);
  m.events.push({ type: 'heldup', p: c.i });
  call(m, 'heldup', other(c.team), 'HELD UP');
  countTackle(m, c, d * (P.length / 2 - P.ten), clamp(c.z, -P.width / 2 + 3, P.width / 2 - 3), { by });
}

// ---- Out of play -----------------------------------------------------------------------------------------

// Ball dead in the in-goal of `def`. twenty: tap for them on the 20 with seven tackles; otherwise they kick out from the line.
export function deadBall(m, def, twenty) {
  const op = other(def), d = dirOf(m, def), P = m.pitch;
  metres(m, m.players[m.ball.owner]);
  endSet(m, m.set.team === op);
  if (twenty) {
    m.events.push({ type: 'dead', kind: 'twenty', team: def });
    call(m, 'twenty', def, '20 METRE RESTART');
    later(m, { do: 'tap', team: def, x: -d * (P.length / 2 - 2 * P.ten), z: 0, of: 7, why: 'twenty' });
  } else {
    m.events.push({ type: 'dead', kind: 'dropout', team: op });
    call(m, 'dropout', op, 'GOAL-LINE DROP-OUT');
    later(m, { do: 'dropout', team: def });
  }
}

const inField = (m, x, z) => {
  const P = m.pitch, X = P.length / 2 - P.ten;
  return { x: clamp(x, -X, X), z: clamp(z, -P.width / 2 + P.ten, P.width / 2 - P.ten) };
};
export function handOut(m, team, kind, x, z) {
  endSet(m, kind === 'kick');
  m.events.push({ type: 'touch', team, kind });
  call(m, 'touch', team, { carried: 'INTO TOUCH', kick: 'TOUCH', full: 'OUT ON THE FULL' }[kind]);
  later(m, { do: 'ruck', team, ...inField(m, x, z) });
}

// A loose ball: has it left the field?
export function looseOut(m) {
  const b = m.ball, P = m.pitch, X = P.length / 2, Z = P.width / 2;
  const past = Math.abs(b.x) > X + P.inGoal, wide = Math.abs(b.z) > Z;
  if (!past && !wide) return;
  if (b.knock) return whistleKnock(m);
  const k = b.kick, side = Math.sign(b.x);
  if (past || Math.abs(b.x) > X) {
    const def = dirOf(m, 0) === side ? 1 : 0;
    // The attack put it in there unless the defence last had it without a kick coming at them.
    return deadBall(m, def, k ? k.team !== def : b.lastTeam !== def);
  }
  if (!k || (k.opp && b.lastTeam !== k.team)) {
    if (!k) { m.stats[b.lastTeam].errors++; pst(m, m.players[b.last], 'errors'); }
    return handOut(m, other(b.lastTeam), 'carried', b.x, b.z);
  }
  const team = other(k.team), d = dirOf(m, k.team);
  if (!k.bounced) {
    if (k.restart) {
      if (rulesOf(m).penalties) return penalty(m, team, 'full', k.by, k.x + d * 0.5, k.z);
      m.events.push({ type: 'touch', team, kind: 'full' }); call(m, 'touch', team, 'OUT ON THE FULL');
      return later(m, { do: 'tap', team, x: k.x + (k.restart === 'dropout' ? d * 2 * P.ten : 0), z: 0 });
    }
    return handOut(m, team, 'full', k.x, k.z);
  }
  if (!k.restart && !k.opp) {
    const from = k.x * d + X, to = X - b.x * d; // metres out from each try line
    const kind = from < 4 * P.ten && to < 2 * P.ten ? '4020' : from < 2 * P.ten && to < 4 * P.ten ? '2040' : null;
    if (kind) {
      endSet(m, true); pst(m, m.players[k.by], 'fortyTwenty');
      m.events.push({ type: 'touch', team: k.team, kind });
      call(m, kind, k.team, kind === '4020' ? '40/20!' : '20/40!');
      return later(m, { do: 'tap', team: k.team, x: b.x, z: Math.sign(b.z) * (Z - P.ten), why: kind }, 1.6);
    }
  }
  handOut(m, team, 'kick', b.x, b.z);
}

// The man with the ball: has he stepped out?
export function carriedOut(m, p) {
  const P = m.pitch, X = P.length / 2, d = dirOf(m, p.team), wide = Math.abs(p.z) > P.width / 2 - 0.12;
  if (!wide && Math.abs(p.x) < X + P.inGoal - 0.15) return;
  if (p.act?.type === 'ground' && !p.act.order) return;
  if (Math.abs(p.x) > X) { const own = p.x * d < 0; return deadBall(m, own ? p.team : other(p.team), own ? p.fromKick : true); }
  metres(m, p); m.stats[p.team].errors++; pst(m, p, 'errors');
  handOut(m, other(p.team), 'carried', p.x, p.z);
}

export function metres(m, p) {
  if (!p || p.carryX == null) return;
  const g = Math.max(0, (p.x - p.carryX) * dirOf(m, p.team));
  m.stats[p.team].metres += g; if (m.playerStats) m.playerStats[p.i].metres += g;
  p.carryX = p.x;
}

// ---- Restarts ---------------------------------------------------------------------------------------------

const DEEP = { FB: 0.86, WG: 0.7, CE: 0.52, FE: 0.6, HB: 0.62, PR: 0.27, HK: 0.4, SR: 0.36, LK: 0.45 };

export function setPiece(m, r) {
  const b = m.ball, t = m.players[r.taker];
  m.phase = 'set'; m.phaseT = 0; m.restart = r; m.ruck = null; m.line = null; m.assist = -1; m.tk = null; m.next = null;
  Object.assign(b, newBall(), { x: r.x, z: r.z, last: r.taker, lastTeam: r.team });
  if (r.type !== 'kickoff') Object.assign(b, { y: 1.1, owner: r.taker, held: true }); // a kick-off comes off the tee
  t.act = null; t.thinkT = 1; m.predT = 0; t.carryX = t.x; t.gotT = 0;
  for (const c of m.controllers) { c.charge = -1; c.buffer = null; }
}

// Both kinds of long restart: `team` kicks from x, the others wait at least ten away.
function lineUpForKick(m, team, x, taker) {
  const P = m.pitch, X = P.length / 2, d = dirOf(m, team), room = X - x * d, mates = m.players.filter((p) => p.team === team && fit(p) && p !== taker);
  mates.sort((a, b) => a.slot.z - b.slot.z || a.i - b.i);
  Object.assign(m.ball, newBall(), { x, z: 0 });
  snapPlayers(m, (p) => {
    if (p === taker) return { x: x - d * 0.35, z: 0 };
    if (p.team === team) {
      if (p.role === 'FB') return { x: d * Math.max(x * d - 14, -X - 1), z: 0 };
      const k = mates.indexOf(p), n = mates.length - 1 || 1;
      return { x: x - d * 1.2, z: ((k / n) * 2 - 1) * (P.width / 2 - 3) };
    }
    const deep = clamp(P.ten + 2 + (DEEP[p.role] ?? 0.5) * (Math.min(room, 58) - P.ten - 6), P.ten + 2, room - 1);
    return { x: x + d * deep, z: p.slot.z * (P.width / 2 - 4) * (p.role === 'WG' ? 0.85 : 1) };
  });
}

export function kickOff(m, team) {
  const taker = bestKicker(m, team);
  lineUpForKick(m, team, 0, taker);
  setPiece(m, { type: 'kickoff', team, x: 0, z: 0, taker: taker.i });
  newSet(m, other(team)); setDefence(m, team, { x: 0, z: 0 });
}
export function dropOut(m, team) {
  const taker = bestKicker(m, team), x = (-dirOf(m, team) * m.pitch.length) / 2;
  lineUpForKick(m, team, x, taker);
  setPiece(m, { type: 'dropout', team, x, z: 0, taker: taker.i });
  newSet(m, other(team)); setDefence(m, team, { x, z: 0 });
}
export function tapRestart(m, { team, x, z, of = 6 }) {
  const P = m.pitch, X = P.length / 2;
  x = clamp(x, -X + 2, X - 2); z = clamp(z, -P.width / 2 + 2, P.width / 2 - 2);
  let taker = null;
  for (const p of m.players) if (p.team === team && fit(p) && p.pos === 'HF' && (!taker || p.role === 'HB')) taker = p;
  taker ??= m.players.find((p) => p.team === team && fit(p));
  newSet(m, team, of);
  setPiece(m, { type: 'tap', team, x, z, taker: taker.i });
  startRuck(m, team, x, z, { tap: taker.i });
}

// The computer's kick-off or drop-out, also used when a person does not press anything.
export function autoRestart(m, err) {
  const r = m.restart, P = m.pitch, d = dirOf(m, r.team), p = m.players[r.taker], side = rnd(m) < 0.5 ? -1 : 1;
  const far = puntRange(m, p) * (0.74 + rnd(m) * 0.2), tz = side * (P.width / 2 - 7 * kickScale(m)) * (0.45 + rnd(m) * 0.5);
  const tx = clamp(r.x * d + Math.sqrt(Math.max(far * far - tz * tz, 200)), -99, P.length / 2 - 3) * d;
  return { type: 'kick', kind: r.type === 'dropout' ? 'drop' : 'place', restart: r.type, tx, tz, err: err * 0.7 };
}

// A skill-drill round is over: count it, tell the person, then the next round (or the end of the drill).
export function drillRound(m, ok) {
  const d = m.drill;
  d.open = false;
  if (ok) d.score++;
  m.events.push({ type: 'drill', round: d.round, ok });
  if (d.round < d.of) return later(m, { do: 'drill' }, DRILL.pause);
  d.done = true; m.goalKick = null; m.tk = null;
  m.phase = 'full'; m.phaseT = 0;
  m.events.push({ type: 'full', score: [...m.score] });
}

// ---- Periods -------------------------------------------------------------------------------------------------

export function endPeriod(m) {
  const level = m.score[0] === m.score[1];
  if (m.period === 2 && level && rulesOf(m).golden) {
    m.events.push({ type: 'golden' }); call(m, 'golden', -1, 'GOLDEN POINT');
    m.period = 3; m.time = 0; m.siren = false; m.ends = -m.ends;
    m.phase = 'dead'; m.phaseT = 0; m.pause = 2.6; m.next = { do: 'kickoff', team: rnd(m) < 0.5 ? 0 : 1 };
    return;
  }
  m.phase = m.period === 1 ? 'half' : 'full'; m.phaseT = 0; m.goalKick = null; m.next = null; m.tk = null;
  endSet(m, false);
  m.events.push({ type: 'whistle', long: true }, { type: m.phase, score: [...m.score] });
}
export function runHalf(m) {
  if (m.phaseT < TIMES.half) return;
  m.period = 2; m.time = 0; m.siren = false; m.ends = -m.ends;
  kickOff(m, other(m.firstKick));
}
export function runClock(m, dt) {
  if (m.ball.comet) return; // the clock waits for a ball that is flying round the world
  m.time += dt; runBin(m, dt);
  const limit = m.period > 2 ? m.half / 4 : m.half;
  if (!m.siren && m.time >= limit) { m.siren = true; m.events.push({ type: 'siren' }); }
  m.time = Math.min(m.time, limit);
}

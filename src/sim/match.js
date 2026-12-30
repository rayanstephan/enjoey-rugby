// The match itself: one plain-data state object and a step function that moves it on by 1/60 s.
// No drawing, sound or page code in here, so it can run in tests, or on a host for online play.
import { BALL, CELEBRATIONS, CLOCK, DT, FORMATS, GOAL, HELP, RUN, TIMES, JOIN_IN } from './constants.js';
import { clamp, dist, hyp, lerp, rnd } from './util.js';
import { flyBall, newBall } from './ball.js';
import { runBlasted, runComet } from './comet.js';
import { runMars } from './mars.js';
import { newPower, runBoom, runPowers } from './powers.js';
import { runBeach, startBeach } from './beach.js';
import { integrate, newPlayer, newStats, pst, separate } from './players.js';
import { MOVE, movePlayer, note, sprintOf, turnTo, watch } from './movement.js';
import { dirOf, fit, rulesOf } from './kicks.js';
import { FORMATIONS } from './formations.js';
import { levelOf, readBall, runBrains, steer } from './ai.js';
import { gather, meetBall, orderBall, runAction, startGround, startTackle } from './actions.js';
import { goLive, runRuck, runTackle, startRuck } from './ruck.js';
import { finish, hitPosts, runGoalKick } from './goalkick.js';
import { autoRestart, carriedOut, fieldGoal, forwardPass, kickOff, looseOut, newSet, runBunker, runClock, runDead, runHalf, runScore, whistleKnock } from './rules.js';
import { autoSwitch, newController, readController } from './control.js';
import { drillStep, newDrill, startRound } from './drill.js';

/**
 * @param {object} o
 * @param {7|9|13} o.format        players a side
 * @param {string} o.rules         arcade | full
 * @param {string} o.difficulty    easy | medium | hard
 * @param {number} o.half          real seconds per half
 * @param {number} o.seed
 * @param {object[][]} o.lineups   two arrays of players in formation order: { id, ratings, height, foot, star }
 * @param {object[]} o.humans      [{ team: 0|1, name }], one per person playing. Empty means computer v computer
 * @param {string} o.weather       fine | rain
 * @param {object} o.scenario     optional start: { score:[a,b], period, left, attack, at, tackle } (comeback challenges)
 * @param {string} o.drill        optional practice: goalkick | tackle | run | catch (no clock, arcade rules, one person)
 * @param {object} o.debug        optional, for tests: { bunker: 'try' | 'no try' | 'never' } forces the Bunker
 */
export function createMatch(o) {
  const format = o.format ?? 13, slots = FORMATIONS[format], drill = o.drill ? newDrill(o.drill) : null;
  const m = {
    format, rules: drill ? 'arcade' : (o.rules ?? 'full'), pitch: FORMATS[format], difficulty: o.difficulty ?? 'easy', weather: o.weather ?? 'fine',
    seed: o.seed ?? 1, half: o.half ?? 120,
    time: 0, period: 1, ends: 1, phase: 'set', phaseT: 0, siren: false, over: false,
    score: [0, 0], scorers: [], assist: -1, call: null, fire: -1, streak: { team: -1, n: 0 }, wind: { x: 0, z: 0 },
    stats: [0, 1].map(() => ({ tries: 0, goals: 0, goalAttempts: 0, fieldGoals: 0, tackles: 0, missed: 0, metres: 0, breaks: 0, errors: 0, penalties: 0, possession: 0, sets: 0, completed: 0, kicks: 0, offloads: 0 })),
    players: [], ball: newBall(), pred: [], predT: 0,
    set: { team: 0, tackle: 0, of: 6, last: false, open: false, play: null }, ruck: null, line: null, front: 0, ref: { x: 0, z: 0 }, plan: null, tk: null, broke: false, passes: 0,
    seen: -1, seenT: 0, style: 'slide', dcall: [null, null], /* how the side without the ball defends, and what a person has called */ restart: null, goalKick: null, tryAt: null, next: null, pause: 0, firstKick: 0, cut: 0,
    controllers: (drill ? [{ team: 0 }] : (o.humans ?? [])).map((h) => newController(h.team, h.name)),
    human: [false, false], steered: {}, events: [], tick: 0,
    lastPass: null, bunker: null, debug: o.debug ?? {}, drill, ridiculous: !!o.ridiculous && !drill, craters: [], mars: null, beach: null, power: newPower(), /* Ridiculous Mode: comet.js, mars.js */
  };
  for (const team of [0, 1]) slots.forEach((s, k) => m.players.push(newPlayer(m.players.length, team, s, o.lineups[team][k])));
  m.playerStats = m.players.map(() => newStats());
  for (const c of m.controllers) m.human[c.team] = true;
  if (rulesOf(m).wind) { const a = rnd(m) * Math.PI * 2, w = rnd(m) * 5; m.wind = { x: Math.cos(a) * w, z: Math.sin(a) * w }; }
  m.firstKick = rnd(m) < 0.5 ? 0 : 1;
  if (drill?.kind === 'beach') startBeach(m); else if (drill) startRound(m);
  else if (o.scenario) startScenario(m, o.scenario);
  else kickOff(m, m.firstKick);
  m.events.length = 0;
  return m;
}

// A comeback challenge: the score, the clock and a play-the-ball at a spot, instead of a kick-off.
function startScenario(m, sc) {
  const P = m.pitch, X = P.length / 2, team = sc.attack ?? 0, d = dirOf(m, team);
  m.score = [...(sc.score ?? m.score)];
  m.period = sc.period ?? 1;
  m.time = Math.max(0, m.half - (sc.left ?? m.half));
  const x = d * ((sc.at ?? 0.5) * P.length - X), tackle = Math.min(5, sc.tackle ?? 0);
  newSet(m, team);
  m.set.tackle = tackle; m.set.last = tackle === m.set.of - 1;
  Object.assign(m.ball, newBall(), { x, z: 0 });
  startRuck(m, team, x, 0, { snap: true });
}

function carryBall(m, p) {
  const b = m.ball, a = p.act;
  let up = 1.12, f = 0.3;
  if (a?.type === 'tackled') { up = Math.max(0.28, 1.1 - a.t * 1.7); f = 0.35; } else if (a?.type === 'ground') { up = Math.max(0.15, 0.95 - a.t * 3.5); f = 0.55; } else if (a?.type === 'pickup') { up = 0.5 + a.t * 2; f = 0.35; } else if (a?.type === 'kick') { up = 0.95; f = 0.42; } else if (a?.type === 'down' || a?.type === 'getup') up = 0.6;
  b.x = p.x + Math.sin(p.face) * f; b.z = p.z + Math.cos(p.face) * f; b.y = lerp(b.y, up * (p.height / 180), 0.3);
  b.vx = p.vx; b.vz = p.vz; b.vy = 0; b.sx = b.sy = b.sz = 0;
}

// Players when nothing is live: celebrate, walk back, or stand.
// The celebration: the player's own choice (cele) or a seeded pick.
const celeStyle = (m, p) => (p.cele && CELEBRATIONS.includes(p.cele) ? p.cele : CELEBRATIONS[Math.floor(rnd(m) * CELEBRATIONS.length)]);

function idle(m, p) {
  let v = { x: 0, z: 0 }, run = false, mult = 0.85;
  if (!fit(p)) { p.tx = (p.team ? 1 : -1) * (5 + p.slot.num * 0.35); p.tz = -m.pitch.width / 2 - 2.6; v = steer(p); mult = 0.6; }
  else if (m.phase === 'score') {
    const s = m.players[m.tryAt.by];
    if (p === s) { if (m.phaseT > 0.9 && !p.act) p.act = { type: 'celebrate', t: 0, dur: 4, lock: false, style: celeStyle(m, p) };
      if (p.act?.type === 'celebrate' && p.act.style === 'plane' && p.act.t < 2.2) { const a = (p.act.a ??= Math.atan2(-Math.sign(p.x) * 0.1, (p.z >= 0) === (Math.abs(p.z) < m.pitch.width * 0.3) ? 1 : -1)) + Math.sin(p.act.t * 2.4) * 0.8; v = { x: Math.sin(a) * 0.95, z: Math.cos(a) * 0.95 }; mult = 1; } } // arms out, swerving off across the in-goal
    else if (p.team === s.team) { // he has his moment first; then they come in and stand round him
      const a = p.i * 2.4, R = 1.7 + (p.i % 3) * 0.7, wait = m.phaseT < 2.2; p.tx = s.x + Math.sin(a) * R; p.tz = s.z + Math.cos(a) * R; const far = hyp(p.tx - p.x, p.tz - p.z);
      if (far > 0.6 && !p.act) { v = steer(p); run = !wait && far > 5 && far < 40; if (wait) mult = 0.6; } else if (!p.act) p.act = { type: 'celebrate', t: 0, dur: 2.4, lock: false, style: p.cele ? celeStyle(m, p) : JOIN_IN[(p.i + m.scorers.length) % JOIN_IN.length] }; }
    else { p.tx = dirOf(m, s.team) * (m.pitch.length / 2); p.tz = p.z * 0.6; v = steer(p); mult = 0.45; }
  }
  movePlayer(p, v.x, v.z, run, mult);
  if (hyp(p.vx, p.vz) > 0.6) turnTo(p, Math.atan2(p.vx, p.vz)); else if (m.phase !== 'half' && m.phase !== 'full' && fit(p)) turnTo(p, Math.atan2(m.ball.x - p.x || 0.01, m.ball.z - p.z), 4);
}

function moveLive(m, p, inp, ci) {
  const b = m.ball, has = b.owner === p.i, lv = levelOf(m, p.team), rules = rulesOf(m);
  const c = ci ? m.controllers[ci - 1] : null, wait = m.phase === 'ruck' || m.phase === 'scrum' || m.phase === 'set';
  // In a drill the person's player only moves on his own stick: no computer help when he is at rest.
  let v = m.drill && ci ? { x: 0, z: 0 } : steer(p), sprint = p.sprint, mult = ci ? 1 : lv.speed;
  if (inp) {
    const L = hyp(inp.x, inp.z), attack = wait ? m.ruck?.team === p.team : false;
    if (has && !wait) { v = { x: inp.x, z: inp.z }; sprint = inp.sprint; if (c.charge > 0) mult *= 0.92; }
    else if (attack) { /* dummy half: he gets there by himself */ }
    else if (b.owner < 0 && b.target === p.i) {
      // Help a receiver on to the ball: fully with the stick at rest, partly otherwise.
      const w = L < 0.2 ? 1 : 0.75; v = { x: lerp(inp.x, v.x, w), z: lerp(inp.z, v.z, w) }; sprint = sprint || inp.sprint;
    } else if (b.owner < 0 && b.kick && !wait) { if (L > 0.2) { const near = dist(p, p.chase) < 5 ? 0.6 : 0.3; v = { x: lerp(inp.x, v.x, near), z: lerp(inp.z, v.z, near) }; sprint = inp.sprint || sprint; } }
    else if (L > 0.2) {
      v = { x: inp.x, z: inp.z }; sprint = inp.sprint;
      // Chasing the man with the ball: while the stick points his way, run the line that cuts him off, and find a little extra pace.
      const c = m.players[b.owner], h = HELP[m.difficulty];
      if (m.phase === 'play' && c && c.team !== p.team && !m.tk) {
        const D = dist(p, c), t = clamp(D / 8.5, 0, 1.3), ix = c.x + c.vx * t - p.x, iz = c.z + c.vz * t - p.z, I = hyp(ix, iz) || 1, dot = (inp.x * (c.x - p.x) + inp.z * (c.z - p.z)) / (L * (D || 1)), k = D < 18 ? h.chase * clamp((dot - 0.15) / 0.5, 0, 1) : 0;
        v = { x: lerp(inp.x, (ix / I) * L, k), z: lerp(inp.z, (iz / I) * L, k) }; if (sprint && k > 0) mult *= h.hunt;
      }
    }
  }
  if (has) mult *= m.broke ? RUN.free : RUN.carry;
  if (m.fire === p.team && has) mult *= 1.06;
  if (p.act?.type === 'kick' || p.act?.type === 'pickup') mult *= 0.6;
  // The computer saves its turbo for when it matters.
  let turbo = rules.turbo;
  if (turbo && !inp && sprint && !(has || dist(p, b) < 12)) { sprint = sprint && p.turbo > 0.5; }
  // Without the ball his side defends facing the play: sideways and backwards at a shuffle. Only with real ground to make up does he turn and run.
  const toBall = Math.atan2(b.x - p.x || 0.01, b.z - p.z), foe = m.line ? m.line.team === p.team : b.owner >= 0 && m.players[b.owner].team !== p.team, square = !has && foe && !sprint;
  if (!ci) { v.x *= p.pace; v.z *= p.pace; }
  if (square) mult *= Math.min(1.13, MOVE.shuffle / MOVE.jog);
  if (p.act?.type !== 'step') movePlayer(p, v.x, v.z, sprint, mult, turbo, !!ci);
  p.retreat = foe && wait && !p.onside || (foe && wait && m.line && (p.x - m.line.x) * dirOf(m, m.ruck?.team ?? 1 - p.team) < -0.8);
  const sp = hyp(p.vx, p.vz);
  if (p.act?.type === 'step' && p.act.kind === 'spin') p.face += p.act.side * (2 * Math.PI) / p.act.dur * DT;
  else if (has && hyp(v.x, v.z) > 0.25) turnTo(p, Math.atan2(v.x, v.z), 12 - sp * 0.6);
  else if (!square && sp > 1.4) turnTo(p, Math.atan2(p.vx, p.vz));
  else turnTo(p, toBall);
  watch(p, has ? p.face : toBall);
}

// Kick-off: the ball is on the tee, the kicker comes at it from a few steps back.
function runUp(m, p, d) {
  const k = p.act?.type === 'place' ? Math.min(1, p.act.t / p.act.hit) : 0, e = k * k * (3 - 2 * k), x = m.restart.x - d * lerp(GOAL.runUp, 0.42, e);
  p.vx = k ? (x - p.x) / DT : 0; p.x = x - p.vx * DT; p.z = m.restart.z + d * lerp(0.9, 0.16, e) * (p.left ? 1 : -1);
  p.face = Math.atan2(d, 0);
}

// Things the referee watches while the ball is in someone's hands.
function watchCarrier(m, p) {
  const P = m.pitch, X = P.length / 2, d = dirOf(m, p.team), up = p.x * d;
  p.gotT += DT;
  if (p.fromKick && up > -X + 0.5) p.fromKick = false;
  carriedOut(m, p);
  if (m.phase !== 'play' || m.ball.owner !== p.i) return;
  if (up > X + 0.15) { m.inGoalT = (m.inGoalT ?? 0) + DT; const me = !!m.steered[p.i], near = m.players.some((o) => o.team !== p.team && fit(o) && dist(o, p) < 3.2); if (m.inGoalT > (me && !near ? TIMES.autoGroundHuman : me ? 0.03 : TIMES.autoGround) || up > X + P.inGoal - 1.2) startGround(m, p, true); } else m.inGoalT = 0;
  // Through the line with (almost) nobody left in front.
  if (!m.broke && p.gotT > 0.1 && X - up > 3 && m.set.team === p.team && !m.tk) {
    let ahead = 0;
    for (const o of m.players) if (o.team !== p.team && fit(o) && (o.x - p.x) * d > -0.4 && !(o.act?.type === 'down')) ahead++;
    if (ahead <= (m.format === 13 ? 2 : 1)) { m.broke = true; m.stats[p.team].breaks++; pst(m, p, 'breaks'); m.events.push({ type: 'linebreak', p: p.i }); }
  }
}

// A defender who is back behind the line, or has been left alone long enough, may join in again.
function watchOffside(m) {
  if (!m.line || !m.ruck) return;
  const d = dirOf(m, m.ruck.team);
  for (const p of m.players) if (!p.onside && p.team === m.line.team) {
    p.offT = (p.offT ?? 0) + DT;
    if ((p.x - m.line.x) * d > -0.3 || p.offT > HELP[m.difficulty].wait || m.ball.kick || (m.ball.x - m.line.x) * d > 0) { p.onside = true; p.offT = 0; }
  }
}

export function step(m, inputs = []) {
  m.events.length = 0;
  m.tick++; m.phaseT += DT;
  const b = m.ball, P = m.pitch;

  if (m.drill?.kind === 'beach') { if (m.phase !== 'full') runBeach(m, inputs[0] ?? m.controllers[0].prev); return m; } // the Beach Drill is a game of its own
  if (m.mars) { const C = m.controllers, press = C.length === 1 && ['pass', 'kick', 'bomb', 'step'].some((k) => inputs[0]?.[k] && !C[0].prev[k]); m.phaseT -= DT; C.forEach((c, i) => { c.prev = { ...(inputs[i] ?? c.prev) }; c.charge = -1; c.buffer = null; }); runMars(m, press); return m; } // everybody waits while he is on Mars

  // Who is steering whom.
  m.steered = {};
  for (const c of m.controllers) autoSwitch(m, c);
  m.controllers.forEach((c, i) => { if (c.player >= 0) m.steered[c.player] = i + 1; });
  if (m.phase === 'play' || m.phase === 'dead') readBall(m);
  const inputOf = (p) => { const ci = m.steered[p.i]; return ci ? inputs[ci - 1] ?? m.controllers[ci - 1].prev : null; };

  if (m.phase === 'play' || m.phase === 'ruck') {
    if (!m.drill) runClock(m, DT * CLOCK[m.phase]);
    if (b.owner >= 0) m.stats[m.players[b.owner].team].possession += DT;
  }
  m.controllers.forEach((c, i) => readController(m, c, inputs[i] ?? c.prev));

  // Stoppages and restarts.
  if (m.phase === 'dead') { if (m.drill) { if (!m.drill.open && m.phaseT >= m.pause) startRound(m); } else runDead(m); }
  else if (m.phase === 'score') runScore(m);
  else if (m.phase === 'bunker') runBunker(m);
  else if (m.phase === 'half') runHalf(m);
  else if (m.phase === 'goalkick') { const g = m.goalKick, i = g.ctrl; runGoalKick(m, i >= 0 ? inputs[i] ?? m.controllers[i].prev : null); if (i >= 0) m.controllers[i].charge = m.goalKick?.stage === 'aim' ? m.goalKick.charge : -1; }
  else if (m.phase === 'set') {
    const r = m.restart, t = m.players[r.taker];
    if (r.type === 'tap') { if (m.phaseT > TIMES.tap) goLive(m); }
    else if (!t.act && m.phaseT > (m.steered[t.i] ? TIMES.human : TIMES.kickoff) && !m.controllers.some((c) => c.player === t.i && c.charge >= 0)) orderBall(m, t, autoRestart(m, levelOf(m, r.team).err));
  } else if (m.phase === 'ruck' || m.phase === 'scrum') runRuck(m);

  const live = ['play', 'ruck', 'scrum'].includes(m.phase) || (m.phase === 'set' && m.restart.type === 'tap');
  if (live) runBrains(m);
  if (m.phase === 'play') { runTackle(m); watchOffside(m); }

  // A person's defender takes hold of a runner who comes straight at him, even with no button pressed.
  if (m.phase === 'play' && b.owner >= 0 && !m.drill) {
    const k = m.players[b.owner];
    for (const c of m.controllers) {
      const p = m.players[c.player];
      if (p && p.team !== k.team && p.onside && !p.act && p.tackleCd <= 0 && dist(p, k) < (c.rest > 0.35 ? 1.35 : 0.95) && rnd(m) < HELP[m.difficulty].grab * DT) startTackle(m, p, 'tackle');
    }
  }

  if (m.ridiculous) { runBlasted(m); runPowers(m); } if (b.comet && (b.owner >= 0 || (m.phase !== 'play' && m.phase !== 'dead'))) b.comet = null; // play has moved on without it

  // Move.
  for (const p of m.players) {
    p.guard = Math.max(0, p.guard - DT); p.skillCd = Math.max(0, p.skillCd - DT); p.tackleCd = Math.max(0, p.tackleCd - DT);
    const taker = (m.phase === 'set' && m.restart.taker === p.i) || (m.phase === 'goalkick' && m.goalKick.taker === p.i);
    if (taker) {
      if (m.phase === 'set') {
        p.vx = p.vz = 0;
        const inp = inputOf(p), d = dirOf(m, p.team);
        if (m.restart.type === 'kickoff') runUp(m, p, d);
        else if (m.restart.type !== 'tap') turnTo(p, inp && hyp(inp.x, inp.z) > 0.3 && inp.x * d > -0.2 ? Math.atan2(inp.x, inp.z) : Math.atan2(d, 0), 6);
      }
    } else if (p.act?.lock) { /* committed to a tackle, a fall or the ruck */ }
    else if (!fit(p) || !live) idle(m, p);
    else moveLive(m, p, inputOf(p), m.steered[p.i]);
    if (!live || p.act?.lock) { p.torso *= 0.9; p.look *= 0.9; }
    runAction(m, p);
    if (!(m.phase === 'goalkick' && taker)) integrate(p);
    const X = P.length / 2 + P.inGoal + 1.5, Z = P.width / 2 + 3;
    p.x = clamp(p.x, -X, X); p.z = clamp(p.z, -Z, Z);
  }
  separate(m.players); for (const p of m.players) note(m, p);

  // The ball.
  const prev = { x: b.x, y: b.y, z: b.z }, owner = m.players[b.owner];
  b.blockT = Math.max(0, b.blockT - DT);
  if (owner) {
    carryBall(m, owner);
    if (m.phase === 'play') watchCarrier(m, owner);
  } else if (m.phase === 'play' || m.phase === 'dead' || (m.phase === 'goalkick' && ['fly', 'done'].includes(m.goalKick.stage))) moveLoose(m, prev);
  if (m.drill) drillStep(m);
  return m;
}

function moveLoose(m, prev) {
  if (m.ball.comet) return runComet(m);
  if (m.ball.boom) return runBoom(m, gather);
  const b = m.ball, P = m.pitch, hit = flyBall(b, DT, m.wind);
  b.freeT += DT;
  if (b.kick) b.kick.t += DT;
  if (hit) {
    // An oval ball: on its side it skips on, on its point the bounce is a lottery.
    const tip = b.tip ?? 0, wild = lerp(BALL.belly.side, BALL.point.side, tip), s = hyp(b.vx, b.vz), a = (rnd(m) + rnd(m) - 1) * wild * 1.9, k = 1 + (rnd(m) - 0.5) * wild * 1.1, x = b.vx, z = b.vz;
    b.vx = (x * Math.cos(a) - z * Math.sin(a)) * k; b.vz = (x * Math.sin(a) + z * Math.cos(a)) * k; b.vy *= 1 + (rnd(m) - 0.5) * (0.2 + 0.7 * tip); b.tum *= 0.8 + rnd(m) * 0.5;
    b.sx += (rnd(m) - 0.5) * 14; b.sz += (rnd(m) - 0.5) * 14; b.sy = (rnd(m) - 0.5) * Math.min(s, 8);
    m.predT = 0;
    if (hit > 2) m.events.push({ type: 'bounce', power: hit });
  }
  const over = hitPosts(m, prev);
  // Hoardings round the ground.
  const X = P.length / 2 + P.inGoal + 8, Z = P.width / 2 + 6;
  if (Math.abs(b.x) > X) { b.x = Math.sign(b.x) * X; b.vx *= -0.3; }
  if (Math.abs(b.z) > Z) { b.z = Math.sign(b.z) * Z; b.vz *= -0.3; }

  if (m.phase === 'goalkick') { const g = m.goalKick; if (over && g.good === null && over === dirOf(m, g.team)) finish(m, g, true); return; }
  if (m.phase !== 'play') return;
  const k = b.kick;
  if (k && k.kind === 'drop' && !k.restart && !k.judged) {
    const d = dirOf(m, k.team);
    if (over === d && !k.bounced && !k.opp) return fieldGoal(m, true);
    if (hit || b.x * d > P.length / 2 + 0.5) fieldGoal(m, false);
  }
  if (hit || b.y < 0.2) {
    if (k) k.bounced++;
    // A pass that has gone to ground forward of where it was thrown.
    if (b.pass && rulesOf(m).forward && (b.x - b.pass.x) * dirOf(m, b.pass.team) > 1.1 + (m.human[b.pass.team] ? 0.9 : 0)) return forwardPass(m, b.pass);
    if (b.pass && b.freeT > 0.3) { m.assist = -1; b.target = -1; b.pass = null; b.tried = []; m.predT = 0; }
  }
  // He who dropped it may have another go once it has been down for a moment.
  if (b.tried.length && !b.pass && b.y < 0.5) { if ((b.triedT = (b.triedT ?? 0) + DT) > 0.6) { b.tried = []; b.triedT = 0; } } else b.triedT = 0;
  if (b.knock && (b.knock.t += DT) > 0.8) return whistleKnock(m);
  meetBall(m, prev);
  if (m.phase === 'play' && b.owner < 0) {
    looseOut(m);
    // Nobody can get it (should not happen): the nearest player picks it up.
    if (m.phase === 'play' && b.freeT > 9) { let q = null; for (const p of m.players) if (fit(p) && !p.act?.lock && (!q || dist(p, b) < dist(q, b))) q = p; if (q) gather(m, q); }
  }
}

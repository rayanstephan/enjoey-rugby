// Skill drills: one person practises one part of the game, with no clock and arcade rules. Each round is set up by hand,
// then judged from the events it makes (drillStep). The rounds use the normal phases, acts, tackles and kicks.
import { DRILL, DT } from './constants.js';
import { BEACH } from './beach.js';
import { newBall } from './ball.js';
import { rnd } from './util.js';
import { bestKicker, finish, startGoalKick } from './goalkick.js';
import { dirOf } from './kicks.js';
import { orderBall } from './actions.js';
import { drillRound, newSet, snapPlayers } from './rules.js';

// Rounds per drill.
const OF = { goalkick: 6, tackle: 6, run: 5, catch: 6, beach: BEACH.rounds }; // beach: src/sim/beach.js
// Goal kicks: [tens out from the posts, tens across]. The last one is out near the touchline.
const SPOTS = [[2, 0], [2.5, 0.6], [3, -1], [3.3, 1.4], [3.7, -2], [4, 'touch']];

export function newDrill(kind) {
  if (!OF[kind]) throw new Error('no drill called ' + kind);
  return { kind, round: 0, of: OF[kind], score: 0, done: false, open: false, t: 0, who: -1, foe: -1, spot: null, skill: kind === 'run' ? 'medium' : null };
}

// Only the people in `keep` take part; everybody else is on the bench (not fit, so the engine leaves them be).
function only(m, keep) { for (const p of m.players) p.bin = keep.includes(p) ? 0 : 1e9; }
const starOf = (m, team) => m.players.find((p) => p.team === team && p.star) ?? m.players[team * m.format];
const takeControl = (m, p) => { const c = m.controllers[0]; c.player = p.i; c.switchT = 0; };
// p has the ball and is going the way d points (the computer carrier needs to know which way to run).
function carry(p, d) { p.carryX = p.x; p.gotT = 0; p.fromKick = false; p.thinkT = 0; p.dirX = d; p.dirZ = 0; p.onside = true; }
// Ball into one player's hands, then everybody on their spots (the ball first, so that they all face it).
function hold(m, p, at) {
  Object.assign(m.ball, newBall(), { x: at.get(p).x, z: at.get(p).z, y: 1.1, owner: p.i, held: true, last: p.i, lastTeam: p.team });
  snapPlayers(m, (q) => at.get(q));
}

// The next round, from the step loop. Each round is set up by hand, then judged by drillStep.
export function startRound(m) {
  const d = m.drill;
  d.round++; d.t = 0; d.open = true;
  for (const p of m.players) p.bin = 0;
  for (const c of m.controllers) { c.charge = -1; c.buffer = null; c.passHold = -1; }
  m.tk = null; m.ruck = null; m.restart = null; m.line = null; m.goalKick = null; m.next = null; m.assist = -1; m.broke = false;
  m.phase = 'play'; m.phaseT = 0; m.predT = 0;
  SETUP[d.kind](m, d);
}

// Goal kick from a set spot. The person kicks (the star, if he is on the side); a computer defence stands on its line.
function goalkick(m, d) {
  const P = m.pitch, X = P.length / 2, d0 = dirOf(m, 0), [f, lat] = SPOTS[d.round - 1];
  const across = lat === 'touch' ? P.width / 2 - 2 : lat * P.ten;
  startGoalKick(m, { kind: 'penalty', team: 0, x: d0 * (X - f * P.ten), z: across });
  d.who = m.goalKick.taker; d.foe = -1;
  takeControl(m, m.players[d.who]);
}

// One person on his own line, a computer runner with the ball 3.5 tens out: stop him before he scores.
function tackle(m, d) {
  const P = m.pitch, X = P.length / 2, ten = P.ten, d0 = dirOf(m, 0);
  const me = starOf(m, 0), runner = m.players[m.format];
  only(m, [me, runner]);
  const at = new Map([[me, { x: -d0 * (X - 1.5 * ten), z: 0 }], [runner, { x: -d0 * (X - 3.5 * ten), z: (rnd(m) - 0.5) * ten * 1.2 }]]);
  hold(m, runner, at);
  runner.face = Math.atan2(-d0, 0);
  carry(runner, -d0);
  newSet(m, 1); m.front = runner.x;
  takeControl(m, me);
  d.who = me.i; d.foe = runner.i;
}

// The person has the ball 3 tens from the line, with three computer defenders spread across in front of him.
function run(m, d) {
  const P = m.pitch, X = P.length / 2, ten = P.ten, W = P.width / 2, d0 = dirOf(m, 0);
  const n = m.difficulty === 'easy' ? 2 : 3, lanes = n === 2 ? [-0.5, 0.5] : [-0.55, 0, 0.55];
  const me = starOf(m, 0), foes = m.players.filter((p) => p.team === 1).slice(1, 1 + n);
  only(m, [me, ...foes]);
  const at = new Map([[me, { x: d0 * (X - 3 * ten - 3), z: (rnd(m) - 0.5) * ten * 0.6 }]]);
  foes.forEach((p, k) => at.set(p, { x: d0 * (X - 1.8 * ten), z: lanes[k] * W + (rnd(m) - 0.5) * 2 }));
  hold(m, me, at);
  carry(me, d0);
  newSet(m, 0); m.front = me.x;
  takeControl(m, me);
  d.who = me.i; d.foe = -1;
}

// A computer kicker puts up a bomb from 3 tens away, landing a few metres either side of the person.
function catchBomb(m, d) {
  const P = m.pitch, ten = P.ten, W = P.width / 2, d0 = dirOf(m, 0);
  const me = starOf(m, 0), kicker = bestKicker(m, 1);
  only(m, [me, kicker]);
  const z = (rnd(m) - 0.5) * W * 0.5, a = rnd(m) * Math.PI * 2, r = 3 + rnd(m) * 2;
  const at = new Map([[me, { x: 0, z }], [kicker, { x: d0 * 3 * ten, z }]]);
  hold(m, kicker, at);
  kicker.face = Math.atan2(-d0, 0); me.face = Math.atan2(d0, 0);
  newSet(m, 1);
  d.spot = { x: me.x + Math.cos(a) * r, z: z + Math.sin(a) * r };
  orderBall(m, kicker, { type: 'kick', kind: 'bomb', tx: d.spot.x, tz: d.spot.z, power: 0.6, err: 0.3 });
  takeControl(m, me);
  d.who = me.i; d.foe = kicker.i;
}

const SETUP = { goalkick, tackle, run, catch: catchBomb };

// Judge the open round from this tick's events. Called at the end of every step.
export function drillStep(m) {
  const d = m.drill;
  if (d.done || !d.open) return;
  d.t += DT;
  const ev = m.events, me = d.who, foe = d.foe, b = m.ball;
  if (d.kind === 'goalkick') {
    const g = m.goalKick; // a kick that drags on is finished: the round is then ruled in afterGoalKick
    if (g && g.good === null && d.t > DRILL.limit) finish(m, g, false);
    return;
  }
  const has = (type, fn = () => true) => ev.some((e) => e.type === type && fn(e));
  let ok = null;
  if (d.kind === 'tackle') {
    // Stopped: tackled, forced into touch, or the ball knocked free. Scored: fail.
    if ((m.tk && m.tk.on === foe) || has('tackle', (e) => e.on === foe) || has('touch') || has('loose', (e) => e.p === foe)) ok = true;
    else if (has('try', (e) => e.team === 1)) ok = false;
  } else if (d.kind === 'run') {
    // A try by the person is the success. Any tackle, touch, dead ball or lost ball is a fail. (Defenders: 2 on easy, else 3.)
    if (has('try', (e) => e.team === 0)) ok = true;
    else if ((m.tk && m.tk.on === me) || has('tackle', (e) => e.on === me) || has('touch') || has('dead') || has('loose', (e) => e.p === me) || has('knockon', (e) => e.p === me)) ok = false;
  } else if (d.kind === 'catch') {
    // Clean catch in the air is the success. Dropped, or on the ground after a bounce, is a fail.
    if (has('catch', (e) => e.p === me)) ok = m.players[me].act?.type === 'catch';
    else if (has('loose', (e) => e.p === me) || has('touch') || has('dead') || (b.owner < 0 && b.kick && b.y < 0.5)) ok = false;
  }
  if (ok === null && (d.t > DRILL.limit || m.phase === 'dead')) ok = false;
  if (ok !== null) drillRound(m, ok);
}

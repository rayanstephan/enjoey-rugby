// Shared by the tests: made-up teams, and a checker that watches a match for anything that should not happen.
import { GOAL } from '../src/sim/constants.js';
import { createMatch, step, emptyInput, FORMATIONS } from '../src/sim/index.js';

export function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const SHAPE = {
  FB: { pac: 8, str: -10, tac: -6, han: 5, pas: -3, kic: -8, agi: 8 }, WG: { pac: 10, str: -6, tac: -8, han: 0, pas: -14, kic: -22, agi: 6 },
  CE: { pac: 5, str: 0, tac: -1, han: 0, pas: -6, kic: -20, agi: 4 }, FE: { pac: 1, str: -10, tac: -5, han: 4, pas: 7, kic: 5, agi: 6 },
  HB: { pac: 0, str: -13, tac: -7, han: 5, pas: 9, kic: 9, agi: 5 }, PR: { pac: -14, str: 11, tac: 4, han: -5, pas: -14, kic: -38, agi: -16 },
  HK: { pac: -3, str: -3, tac: 6, han: 4, pas: 6, kic: -8, agi: 1 }, SR: { pac: -4, str: 7, tac: 5, han: -2, pas: -9, kic: -32, agi: -5 }, LK: { pac: -6, str: 6, tac: 6, han: 0, pas: -2, kic: -25, agi: -5 },
};
export function lineup(format, overall, seed, star = false) {
  const r = rng(seed);
  return FORMATIONS[format].map((s, i) => {
    const o = overall + (r() - 0.5) * 8, ratings = {};
    for (const k in SHAPE[s.role]) ratings[k] = Math.round(Math.min(97, Math.max(25, o + SHAPE[s.role][k] + (r() - 0.5) * 8)));
    return { id: `${seed}-${i}`, ratings, height: 174 + Math.round(r() * 20), foot: r() < 0.2 ? 'L' : 'R', star: star && s.role === 'FE' };
  });
}
export const newMatch = (o = {}) => { const format = o.format ?? 13, seed = o.seed ?? 1; return createMatch({ format, rules: 'full', difficulty: 'medium', half: 120, humans: [], ...o, seed, lineups: o.lineups ?? [lineup(format, o.a ?? 80, seed * 2 + 1, true), lineup(format, o.b ?? 80, seed * 2 + 2)] }); };

export const EVENTS = 'boomerang bonk clones stomp quake splash mars marspart marsback slam comet cometspace cometfall impact lock kickoff pass kick tackle break miss step ptb handover knockon forward scrum penalty sixagain try goal post bounce touch dead heldup sinbin back linebreak intercept loose fire siren half full golden whistle call catch play bunker drill'.split(' ');
const LIMIT = { set: 9, play: 60, ruck: 8, scrum: 4, score: 6, bunker: 6, goalkick: 75, dead: 5, half: 6, full: 1e9 };

// Buttons pressed at random, but the way a person would: hold a direction for a while, tap or hold a button.
export function randomPlayer(seed) {
  const r = rng(seed); let i = emptyInput(), t = 0, hold = 0, key = null;
  return (m) => {
    if (--t <= 0) { t = 10 + r() * 50; const a = r() * Math.PI * 2, still = r() < 0.2, d = m.ends * (r() < 0.6 ? 1 : 0); i = { ...i, x: still ? 0 : Math.max(-1, Math.min(1, Math.cos(a) + d)), z: still ? 0 : Math.sin(a), sprint: r() < 0.5, play: r() < 0.2 ? 1 + Math.floor(r() * 8) : 0 }; }
    if (--hold <= 0) { if (key) { i = { ...i, [key]: false }; key = null; hold = r() * 40; } else { const R = r(); key = R < 0.35 ? 'pass' : R < 0.6 ? 'step' : R < 0.82 ? 'kick' : R < 0.92 ? 'bomb' : 'drop'; i = { ...i, [key]: true }; hold = key === 'step' ? 3 : key === 'pass' ? (r() < 0.5 ? 3 : 18 + r() * 30) : 4 + r() * 60; } }
    return i;
  };
}
// Two people on one screen: each gets his own random buttons.
export const randomPlayers = (seed) => { const a = randomPlayer(seed), b = randomPlayer(seed + 7); return (m) => [a(m), b(m)]; };
// Kick at goal, two presses: in the middle of the green for the direction, then for the strength. off: how far from the middle, in halves of the green.
export const goalPress = (m, off = 0) => { const g = m.goalKick, near = (v, a, b, w) => Math.abs(v - (a + b) / 2 - (off * (b - a)) / 2) < w; if (!g || g.stage !== 'aim' || !g.armed || g.down || g.wait > 0) return false; return g.charge < 0 ? near(g.aim, g.left, g.right, 0.017 / (GOAL.sweep[m.difficulty] * g.quick)) : near(g.power, g.need, g.sweet, 0.02); };
// A child who loves running: straight at the line with the ball, nothing at all in defence.
export const runnerPlayer = () => { const rest = emptyInput(), run = { ...emptyInput(), sprint: true }; return (m) => (m.ball.owner >= 0 && m.players[m.ball.owner].team === 0 && m.phase === 'play' ? { ...run, x: m.ends } : rest); };
// A keen beginner: hunts the ball in defence without waiting for the ruck and tackles when close; runs, steps and passes in attack, kicks on the last.
export const keenPlayer = (seed) => {
  const r = rng(seed); let t = 0, i = emptyInput();
  return (m) => {
    if (--t > 0) return i;
    t = 6; i = emptyInput();
    const c = m.controllers[0], p = m.players[c.player], b = m.ball, k = m.players[b.owner];
    if (!p) return i;
    if (m.phase === 'goalkick') { i.kick = goalPress(m, (r() - 0.5) * 0.25); t = 1; return i; }
    if (m.phase === 'set') { i.kick = (Math.floor(m.phaseT * 1.2) % 2) === 1; return i; }
    if (k?.team === 0 && k === p) {
      i.x = m.ends; i.z = (r() - 0.5) * 0.8; i.sprint = true;
      const near = Math.min(...m.players.filter((q) => q.team === 1).map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
      if (m.set.last && r() < 0.15) { i.kick = true; t = 25; } else if (near < 3) { const R = r(); if (R < 0.12) i.pass = true; else if (R < 0.3) i.step = true; }
      return i;
    }
    if ((k?.team ?? b.lastTeam) === 0) return i;
    const L = Math.hypot(b.x - p.x, b.z - p.z) || 1;
    i.x = (b.x - p.x) / L; i.z = (b.z - p.z) / L; i.sprint = L > 4;
    if (L < 2 && k?.team === 1 && r() < 0.5) i[r() < 0.7 ? 'kick' : r() < 0.6 ? 'bomb' : 'step'] = true;
    return i;
  };
};
export const idlePlayer = () => { const i = emptyInput(); return () => i; };

// Play to the end, checking every step. Returns the match and counts of what happened.
export function playMatch(m, player = null) {
  const n = { ticks: 0, tackles: 0, sets: 0 }, bad = (why) => { throw new Error(`${why} [${m.format} ${m.rules} ${m.difficulty} phase ${m.phase} t ${m.phaseT.toFixed(1)} tick ${m.tick}]`); };
  const X = m.pitch.length / 2 + m.pitch.inGoal + 2, Z = m.pitch.width / 2 + 3.5;
  let phase = m.phase, start = 0;
  const base = [...m.score]; // a scenario can start with points on the board
  while (m.phase !== 'full') {
    step(m, player ? [].concat(player(m)) : []);
    n.ticks++;
    if (m.phase !== phase || m.phaseT < 0.02) { phase = m.phase; start = m.tick; }
    if (m.mars || m.ball.comet) start++; // everybody waits
    if ((m.tick - start) / 60 > LIMIT[phase]) bad(`phase lasted too long: ${JSON.stringify(m.ruck)} ball ${JSON.stringify(m.ball)}`);
    if (n.ticks > 60 * (m.half * 14 + 200)) bad('match never ended');
    for (const e of m.events) {
      if (!EVENTS.includes(e.type)) bad('unknown event ' + e.type);
      n[e.type] = (n[e.type] ?? 0) + 1;
      const sub = { touch: e.kind, dead: e.kind, kick: 'k_' + e.kind, penalty: 'p_' + e.why, goal: `g_${e.kind}_${e.good}` }[e.type];
      if (sub) n[sub] = (n[sub] ?? 0) + 1;
    }
    for (const p of m.players) {
      if (!Number.isFinite(p.x + p.z + p.vx + p.vz + p.face + p.stamina + p.turbo + p.stride + p.lean + p.tx + p.tz)) bad('NaN in player ' + p.i);
      if (Math.abs(p.x) > X || Math.abs(p.z) > Z) bad(`player ${p.i} outside ${p.x} ${p.z}`);
      if (p.act?.type !== 'blasted' && Math.hypot(p.vx, p.vz) > 13) bad(`player ${p.i} too fast ${p.act?.type}`);
    }
    const b = m.ball;
    if (!Number.isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz + b.sx + b.sy + b.sz)) bad('NaN in ball');
    if (b.held !== b.owner >= 0) bad('held does not match owner');
    const [c0, c1] = m.controllers;
    if (c0 && c1 && c0.player >= 0 && c0.player === c1.player) bad('two controllers on one player');
    if (b.owner >= 0 && m.players[b.owner].bin > 0) bad('sin-binned player has the ball');
    if (m.phase === 'ruck' && !m.ruck) bad('ruck phase without a ruck');
  }
  for (const t of [0, 1]) {
    const sum = m.scorers.filter((s) => s.team === t).reduce((a, s) => a + s.pts, 0), s = m.stats[t];
    if (sum + base[t] !== m.score[t]) bad('score does not match scorers');
    if (s.tries !== m.scorers.filter((q) => q.team === t && q.kind === 'try').length) bad('tries do not match');
    if (s.goals !== m.scorers.filter((q) => q.team === t && ['conversion', 'penalty'].includes(q.kind)).length) bad('goals do not match');
    if (s.fieldGoals !== m.scorers.filter((q) => q.team === t && q.kind === 'field').length) bad('field goals do not match');
    if (s.goals > s.goalAttempts || s.completed > s.sets) bad('stats do not add up');
    for (const k in s) if (!Number.isFinite(s[k]) || s[k] < 0) bad('bad stat ' + k);
    // Player stats add up to the team stats.
    const ps = m.players.filter((p) => p.team === t).map((p) => m.playerStats[p.i]), psum = (k) => ps.reduce((a, q) => a + q[k], 0);
    for (const [k, v] of [['tries', s.tries], ['goals', s.goals], ['fieldGoals', s.fieldGoals], ['tackles', s.tackles], ['missed', s.missed], ['errors', s.errors], ['offloads', s.offloads]]) if (psum(k) !== v) bad(`player ${k} ${psum(k)} != team ${v}`);
    if (Math.abs(psum('metres') - s.metres) > 1e-6) bad(`player metres ${psum('metres')} != team ${s.metres}`);
  }
  return n;
}

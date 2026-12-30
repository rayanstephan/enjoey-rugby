// Things players do: passing, kicking, stepping, tackling, catching, grounding.
import { DT, GOAL, HELP, sized } from './constants.js';
import { clamp, dist, hyp, rnd, segDist, wrap } from './util.js';
import { dirOf, doKick, doPass, fit, nearestOpp, other, release, rulesOf } from './kicks.js';
import { levelOf, setDefence } from './ai.js';
import { joinTackle, wrapUp } from './ruck.js';
import { runStomp } from './powers.js';
import { MARS, nearLine, runSlam, shove, startSlam, toMars } from './mars.js';
import { call, endSet, forwardPass, groundBall, knockOn, metres, newSet, penalty, sixAgain, whistleKnock } from './rules.js';
import { takeBuffer } from './control.js';
import { pst } from './players.js';

const human = (m, p) => !!m.steered[p.i];

// ---- Starting an action -------------------------------------------------------------------

const HIT = { pass: 0.09, punt: 0.2, bomb: 0.24, grubber: 0.14, drop: 0.3 };

// Queue a pass, kick, step or grounding. The ball leaves a moment later, at `hit`, so the swing can be seen.
export function orderBall(m, p, o) {
  if (o.type === 'step') return startStep(m, p, o.x, o.z, o.dummy);
  if (o.type === 'ground') return startGround(m, p);
  if (p.act && !['step', 'pickup', 'catch'].includes(p.act.type)) return;
  if (o.type === 'pass') {
    const q = m.players[o.to], side = Math.sign((q.x - p.x) * Math.cos(p.face) - (q.z - p.z) * Math.sin(p.face)) || 1;
    p.act = { type: 'pass', side, t: 0, dur: 0.36, hit: o.first ? 0.04 : HIT.pass, order: o };
  } else {
    const hit = HIT[o.kind];
    if (o.kind === 'place') p.act = { type: 'place', t: 0, dur: GOAL.hit + 0.5, hit: GOAL.hit, power: o.power ?? 0.7, order: o };
    else p.act = { type: 'kick', kind: o.kind, t: 0, dur: hit + 0.36, hit, power: o.power ?? 0.6, order: o };
  }
}

export function startStep(m, p, x, z, dummy = false) {
  if ((p.act && p.act.type !== 'catch') || p.skillCd > 0 || m.ball.owner !== p.i || m.phase !== 'play') return;
  const a = hyp(x, z) > 0.3 ? Math.atan2(x, z) : p.face, rel = wrap(a - p.face), sp = hyp(p.vx, p.vz);
  const kind = dummy ? 'dummy' : Math.abs(rel) < 0.75 ? 'fend' : Math.abs(rel) < 2.2 ? 'sidestep' : 'spin';
  const agile = 0.86 + p.r.agi / 520;
  const v = { fend: Math.max(sp, 6), sidestep: Math.max(sp * 0.88, 5.8), spin: 4.8, dummy: Math.max(sp * 0.95, 4) }[kind] * agile;
  // A sidestep goes across and still forward a little.
  const way = kind === 'sidestep' ? p.face + rel * 0.72 : kind === 'dummy' || kind === 'spin' ? p.face : a;
  p.act = { type: 'step', kind, t: 0, dur: kind === 'spin' ? 0.48 : 0.34, a: way, v, side: Math.sign(rel) || (rnd(m) < 0.5 ? 1 : -1) };
  p.guard = { fend: 0.5, sidestep: 0.46, spin: 0.55, dummy: 0.34 }[kind]; p.guardKind = kind;
  p.skillCd = 1.1; p.stamina = Math.max(0, p.stamina - 0.04);
  // A dummy makes the defenders close by hesitate: no tackle attempt for a moment, and they slow down.
  if (dummy) for (const o of m.players) if (o.team !== p.team && fit(o) && !o.act?.lock && dist(o, p) < 4.2) { o.tackleCd = Math.max(o.tackleCd, 0.4); o.vx *= 0.6; o.vz *= 0.6; }
  m.events.push({ type: 'step', p: p.i, kind });
}

export function startGround(m, p, quick = false) {
  if (p.act?.type === 'ground' || p.act?.lock) return;
  if (m.ridiculous && nearLine(m, p)) return startSlam(m, p); // mars.js: he flies
  p.act = { type: 'ground', t: 0, dur: 0.95, hit: quick ? 0.06 : 0.2, lock: true, order: { type: 'ground' } };
}

// kind: 'tackle' (standing), 'dive' (longer reach), 'hit' (big hit)
export function startTackle(m, p, kind) {
  if (p.act?.lock || p.tackleCd > 0 || m.ball.owner === p.i) return;
  const c = m.players[m.ball.owner] ?? m.ball, me = human(m, p), run = hyp(c.vx, c.vz), gap = dist(p, c);
  // A runner just out of arm's reach is brought down with a dive at the legs: the tackle button picks the right tackle for a person.
  if (me && kind === 'tackle' && m.ball.owner >= 0 && gap > 1.7 + run * 0.06 && gap < 4.4) kind = 'dive';
  const lead = me ? clamp(gap / (run * 0.35 + 7.5), 0.08, 0.45) : 0.12, dx = c.x + c.vx * lead - p.x, dz = c.z + c.vz * lead - p.z, L = hyp(dx, dz) || 1; // go where he will be, not where he is
  // Lunge at the carrier if he is near, otherwise go the way we are facing.
  const near = L < (kind === 'dive' ? 4.2 : 3) + (me ? 0.8 : 0), ux = near ? dx / L : Math.sin(p.face), uz = near ? dz / L : Math.cos(p.face), sp = hyp(p.vx, p.vz);
  const v = kind === 'dive' ? Math.max(7.8, sp + 0.8) : kind === 'hit' ? Math.max(6.8, sp) : Math.max(5.6, sp * 0.95);
  const w = me && near ? Math.min(10.5, Math.max(v, run * 0.8 + (kind === 'dive' ? 3.4 : 2))) : v; // he throws himself at a fast runner
  p.vx = ux * w; p.vz = uz * w; p.face = Math.atan2(ux, uz);
  p.act = { type: kind, t: 0, dur: { tackle: 0.4, dive: 0.95, hit: 0.5 }[kind], lock: true, tried: false };
  p.tackleCd = { tackle: 0.65, dive: 1.5, hit: 1.2 }[kind] * (me ? 0.7 : 1);
}

// ---- Carrying it on, every tick -------------------------------------------------------------

export function runAction(m, p) {
  const a = p.act;
  if (!a) return;
  a.t += DT;
  if (a.order && a.t >= a.hit) {
    const o = a.order;
    a.order = null;
    if (m.ball.owner === p.i || (o.kind === 'place' && m.phase === 'set')) {
      if (o.type === 'ground') { p.vx *= 0.5; p.vz *= 0.5; a.down = true; if (a.slam) shove(m, p); groundBall(m, p); } else giveBall(m, p, o);
    }
  }
  if (a.type === 'slam') return runSlam(m, p, a);
  if (a.type === 'stomp') runStomp(m, p, a);
  if (a.type === 'tackle' || a.type === 'dive' || a.type === 'hit') {
    if (!a.made) {
      const late = a.t > (a.type === 'dive' ? 0.42 : 0.24), f = late ? 0.9 : 0.97;
      p.vx *= f; p.vz *= f;
      contest(m, p, a);
    }
    else if (!m.tk?.by.includes(p.i)) { p.vx *= 0.8; p.vz *= 0.8; } // the tackle is made: he stops with his man, he does not slide on
    if (a.type === 'dive' && a.t > 0.3) { p.vx *= 0.93; p.vz *= 0.93; } // chest on the grass
  } else if (['down', 'getup'].includes(a.type)) { p.vx *= 0.88; p.vz *= 0.88; }
  else if (a.type === 'ground') { p.vx *= 0.95; p.vz *= 0.95; }
  else if (a.type === 'step') { p.vx += (Math.sin(a.a) * a.v - p.vx) * 0.26; p.vz += (Math.cos(a.a) * a.v - p.vz) * 0.26; }
  if (p.act === a && a.t >= a.dur) p.act = a.type === 'ground' && a.down ? { type: 'getup', t: 0, dur: 0.8, lock: true } : a.type === 'down' ? { type: 'getup', t: 0, dur: a.fall ? 0.7 : 0.3, lock: true } : null;
}

// The ball leaves the hands, or the boot.
export function giveBall(m, p, o) {
  if (o.type === 'pass') { metres(m, p); m.assist = p.i;
    // Now and then the computer lets one go forward.
    if (rulesOf(m).forward && !human(m, p) && m.phase === 'play' && rnd(m) < 0.009 * (o.err ?? 1)) o = { ...o, fwd: 1.6 + rnd(m) * 1.4 };
    return doPass(m, p, o);
  }
  const set = m.phase === 'set';
  if (set) { m.phase = 'play'; m.phaseT = 0; if (m.restart.type === 'kickoff') m.events.push({ type: 'kickoff', team: p.team }); m.restart = null; m.front = p.x; }
  metres(m, p);
  if (m.phase === 'play') {
    if (m.set.team === p.team) endSet(m, true);
    setDefence(m, p.team, { x: p.x, z: p.z }); m.front = p.x; m.plan = null; m.broke = false; m.assist = -1;
  }
  doKick(m, p, o);
  if (o.restart) for (const q of m.players) if (q.team === p.team) q.onside = true;
}

function contest(m, p, a) {
  const c = m.players[m.ball.owner];
  if (a.tried || m.phase !== 'play' || !c || c.team === p.team || a.t < 0.03 || a.t > (a.type === 'dive' ? 0.5 : 0.3)) return;
  const at = { x: p.x + Math.sin(p.face) * 0.35, z: p.z + Math.cos(p.face) * 0.35 };
  if (c.act?.type === 'slam' || c.act?.type === 'stomp') return; // over their heads
  const mars = m.ridiculous && a.type === 'hit' && human(m, p); // Ridiculous Mode: a person's Big hit
  if (dist(at, c) > (mars ? MARS.reach : 0) + { tackle: 0.85, dive: 1.12, hit: 0.88 }[a.type] + (human(m, p) ? HELP[m.difficulty].reach : 0) + sized(c.size).reach + sized(p.size).reach) return;
  a.tried = true;
  let again = false;
  if (!p.onside && rulesOf(m).offside) {
    const own40 = m.pitch.length / 2 - 4 * m.pitch.ten;
    if (c.x * dirOf(m, c.team) < -own40) return penalty(m, c.team, 'offside', p.i, c.x, c.z);
    again = true;
  }
  if (mars && c.act?.type !== 'ground') { m.stats[p.team].tackles++; pst(m, p, 'tackles'); pst(m, p, 'bigHits'); metres(m, c); return toMars(m, p, c); }
  if (m.tk) { if (m.tk.on === c.i) { joinTackle(m, p); m.tk.again ||= again; } return; }
  const lv = levelOf(m, p.team), help = HELP[m.difficulty], sp = hyp(c.vx, c.vz);
  const vx = sp > 0.5 ? c.vx / sp : Math.sin(c.face), vz = sp > 0.5 ? c.vz / sp : Math.cos(c.face), L = dist(p, c) || 1;
  const front = (vx * (p.x - c.x) + vz * (p.z - c.z)) / L; // 1 head on, -1 from behind
  let chance = { tackle: 0.92, dive: 0.86, hit: 0.72 }[a.type] + (p.r.tac - c.r.str * 0.5 - c.r.agi * 0.5) / 130 + (p.r.str - c.r.str) / 280 - Math.max(0, sp - 5.5) * (human(m, p) ? 0.004 : 0.02); // a person who gets to a fast runner has done the hard part
  chance += human(m, p) ? help.win : lv.win;
  if (human(m, c)) chance -= help.slip;
  chance += sized(p.size).tackle - sized(c.size).hold;
  if (front < -0.3) chance -= a.type === 'hit' ? 0.25 : 0.05;
  chance -= (m.format - 7) * 0.005; // more tacklers about in the big game, so each is a little less sure
  if (m.broke) chance -= human(m, p) ? 0.03 : 0.14; // one on one in open field
  if (m.fire === c.team) chance -= 0.12;
  if (c.guard > 0) chance *= c.guardKind === 'fend' ? (a.type === 'dive' ? 0.85 : 0.5) : c.guardKind === 'dummy' ? 0.7 : 0.42;
  if (rnd(m) > clamp(chance, sized(c.size).least, 0.97)) {
    const down = a.type !== 'tackle' || rnd(m) < 0.55;
    p.act = down ? { type: 'down', t: 0, dur: { tackle: 0.6, dive: 0.8, hit: 0.9 }[a.type], lock: true, fall: true } : { type: 'down', t: 0, dur: 0.35, lock: true, fall: false };
    m.stats[p.team].missed++; pst(m, p, 'missed'); pst(m, c, 'breaks');
    m.events.push({ type: 'miss', p: p.i, on: c.i }, { type: 'break', p: c.i, on: p.i });
    c.vx *= 0.86; c.vz *= 0.86; c.guard = Math.max(c.guard, 0.22);
    return;
  }
  // Caught him. A pass or kick already on its way gets out.
  if (c.act?.order && ['pass', 'kick'].includes(c.act.type) && c.act.hit - c.act.t < 0.06) {
    const o = c.act.order; c.act.order = null;
    giveBall(m, c, { ...o, err: (o.err ?? 1) * 1.4 });
    if (o.type === 'kick') c.act = { type: 'down', t: 0, dur: 0.5, lock: true, fall: true };
    return;
  }
  const rules = rulesOf(m);
  if (a.type === 'hit' && rules.penalties && rnd(m) < (0.13 + (75 - p.r.tac) / 350 + (front < 0 ? 0.1 : 0)) * (human(m, p) ? { easy: 0.3, medium: 0.7, hard: 1 }[m.difficulty] : 1)) {
    c.act = { type: 'down', t: 0, dur: 1.2, lock: true, fall: true }; c.vx *= 0.3; c.vz *= 0.3;
    p.act = { ...a, dur: 0.8 };
    m.events.push({ type: 'tackle', p: p.i, on: c.i, big: true, count: m.set.tackle, last: false });
    return penalty(m, c.team, 'high', p.i, c.x, c.z);
  }
  // The ball can come out: often in an arcade big hit, now and then otherwise.
  const wet = m.weather === 'rain' ? 1.7 : 1, soft = clamp(1 + (75 - c.r.han) / 40, 0.4, 2) * (human(m, c) ? help.err : levelOf(m, c.team).err);
  const jolt = (a.type === 'hit' ? rules.jolt : 0.012) * wet * soft, X = m.pitch.length / 2;
  if (rnd(m) < jolt && Math.abs(c.x) < X) {
    c.act = { type: 'down', t: 0, dur: 0.8, lock: true, fall: true }; c.vx *= 0.4; c.vz *= 0.4;
    p.act = { ...a, dur: a.t + 0.45, made: true };
    m.stats[p.team].tackles++; pst(m, p, 'tackles'); if (a.type === 'hit') pst(m, p, 'bigHits'); metres(m, c);
    m.events.push({ type: 'tackle', p: p.i, on: c.i, big: a.type === 'hit', count: m.set.tackle, last: false });
    return looseBall(m, c, true);
  }
  // Over the line, or already diving for it: he gets the ball down with the tackler on his back. Now and then he is held up.
  const over = c.x * dirOf(m, c.team) > m.pitch.length / 2 - 0.1;
  if ((c.act?.type === 'ground' && c.act.order) || (over && rnd(m) < (human(m, c) ? 0.95 : human(m, p) ? 0.7 : 0.85))) {
    p.act = { ...a, dur: a.t + 0.9, made: true, on: c.i };
    if (c.act?.type !== 'ground') { c.act = null; startGround(m, c, true); }
    return;
  }
  wrapUp(m, c, p, a.type);
  m.tk.again = again;
}

// ---- Loose balls and catching -------------------------------------------------------------------

// p loses it. Mostly forward; in full rules that is a knock-on.
export function looseBall(m, p, hit = false) {
  const b = m.ball, d = dirOf(m, p.team), fwd = rnd(m) < 0.78, v = (hit ? 2.5 : 1.5) + rnd(m) * 2.5;
  release(m, p, { vx: d * (fwd ? v : -v * 0.8), vy: 1.2 + rnd(m) * 1.4, vz: (rnd(m) - 0.5) * 5 }, { sx: 4, sy: 3, sz: 6 });
  b.blockT = hit ? 0.8 : 0.35; b.y = Math.max(b.y, 0.6);
  if (rulesOf(m).knockOn && fwd) knockOn(m, p);
  else { m.stats[p.team].errors++; pst(m, p, 'errors'); m.events.push({ type: 'loose', p: p.i }); }
}

// A team-mate, opponent or nobody gets to a free ball.
export function meetBall(m, prev) {
  const b = m.ball, k = b.kick;
  if (b.y > 2.8) return;
  const found = [];
  for (const p of m.players) {
    if (!fit(p) || p.act?.lock || (b.block === p.i && b.blockT > 0) || b.tried.includes(p.i)) continue;
    // In the catch drill the person's player must be within 1.5 m of the spot to take it.
    if (m.drill?.spot && m.steered[p.i] && dist(p, m.drill.spot) > 1.5) continue;
    if (k && !p.onside && p.team === k.team) continue;
    const s = segDist(p, prev, b), foe = b.pass && p.team !== b.pass.team;
    const reach = b.target === p.i ? 1.05 : k ? 1.15 : foe ? 0.72 : b.pass ? 0.6 : 0.95;
    if (s.d < reach) found.push([s.d, p, foe]);
  }
  if (!found.length) return;
  found.sort((a, c) => a[0] - c[0]);
  if (k) {
    if (k.t < 0.3) { // charge-down
      const f = found.find(([g, p]) => p.team !== k.team && g < 0.8 && b.y < 2.2);
      if (!f || k.restart) return;
      b.tried.push(f[1].i);
      if (rnd(m) < 0.14) { b.vx *= -0.25; b.vz *= 0.4; b.vy = 1.5 + rnd(m) * 2; k.opp = true; k.t = 0.3; b.lastTeam = f[1].team; b.last = f[1].i; m.predT = 0; m.events.push({ type: 'loose', p: f[1].i }); }
      return;
    }
    const both = found.some(([, p]) => p.team !== found[0][1].team), high = b.vy < -5;
    if (b.y > (both ? 2.5 : high ? 1.75 : 1.4)) return;
    // Everyone under it has a go: hands, height, position and luck.
    let who = found[0][1], bs = -9;
    if (both) for (const [g, p] of found) {
      const s = p.r.han / 75 + Math.min(1.2, (p.height - 180) / 40) + (1.2 - g) * 0.9 + rnd(m) * 1.1 + (p.team !== k.team ? 0.25 : 0) + (human(m, p) ? 0.2 : 0);
      if (s > bs) { bs = s; who = p; }
    }
    return tryCatch(m, who, high, both);
  }
  for (const [, p, foe] of found) {
    if (b.y > 2.3) return;
    if (foe) {
      b.tried.push(p.i);
      const lv = levelOf(m, p.team);
      if (!p.onside && rulesOf(m).offside) continue;
      const R = rnd(m), pick = (human(m, p) ? 0.35 : lv.icpt) * (p.r.han / 75);
      if (R > pick * 1.5) continue;
      if (R > pick) { // got a hand to it
        b.vx *= 0.2; b.vz *= 0.2; b.vy = 1 + rnd(m); b.target = -1; b.pass = null; b.lastTeam = p.team; b.last = p.i; b.touched = p.team; m.predT = 0;
        m.events.push({ type: 'loose', p: p.i });
        return;
      }
    }
    return tryCatch(m, p, false, false);
  }
}

function tryCatch(m, p, high, contested) {
  const b = m.ball, k = b.kick, d = dirOf(m, p.team), X = m.pitch.length / 2, up = p.x * d;
  if (b.knock && b.knock.team === p.team) return whistleKnock(m);
  if (k?.restart && p.team === k.team && !k.opp && (b.x - k.x) * d < m.pitch.ten - 0.5) {
    if (rulesOf(m).penalties) return penalty(m, other(p.team), 'short', p.i, k.x, k.z);
    return;
  }
  // First to it over their line: straight down on it.
  if (up > X + 0.1 && !b.pass && b.y < 1.1) { gather(m, p); return startGround(m, p, true); }
  if (b.pass && rulesOf(m).forward && p.team === b.pass.team) {
    const s = b.pass, tol = 0.8 + 0.045 * dist(s, b) + (human(m, m.players[s.by]) || m.human[s.team] ? 0.9 : 0);
    if ((b.x - s.x) * d > tol) return forwardPass(m, s);
  }
  const rel = hyp(b.vx - p.vx, b.vz - p.vz), ground = b.y < 0.5, lv = levelOf(m, p.team);
  let miss = high ? 0.075 : ground ? 0.05 : 0.021;
  miss += Math.max(0, rel - 17) * 0.012 + (75 - p.r.han) / 700 + (nearestOpp(m, p) < 1.5 ? 0.02 : 0) + (contested ? 0.12 : 0) + (b.pass?.offload ? 0.03 : 0);
  if (m.weather === 'rain') miss += 0.03;
  miss = Math.max(0.003, miss) * (human(m, p) ? HELP[m.difficulty].err : lv.err);
  b.tried.push(p.i);
  if (rnd(m) < miss) {
    const opp = k && k.team !== p.team;
    metres(m, null);
    looseBall(m, p); b.tried = [p.i];
    if (opp && !b.knock) b.touched = p.team;
    return;
  }
  const pick = !!b.pass && p.team !== b.pass.team;
  if (pick) pst(m, p, 'intercepts');
  gather(m, p);
  p.act = ground ? { type: 'pickup', t: 0, dur: 0.4, hit: 0.1 } : { type: 'catch', high, t: 0, dur: high ? 0.4 : 0.2 };
  m.events.push(pick ? { type: 'intercept', p: p.i } : { type: 'catch', p: p.i, high });
  const want = takeBuffer(m, p);
  if (want) orderBall(m, p, { ...want, first: true });
}

// p has the ball now. Works out whose set it is.
export function gather(m, p) {
  const b = m.ball, k = b.kick, n = b.knock, s = m.set, turn = p.team !== s.team, d = dirOf(m, p.team), X = m.pitch.length / 2, was = m.players[b.last];
  if (!b.pass || b.pass.team !== p.team) m.assist = k && k.team === p.team && !k.restart && k.by !== p.i ? k.by : -1;
  // The pass that put the ball in his hands, and how far forward it went (the Bunker looks at this).
  m.lastPass = b.pass && b.pass.team === p.team ? { ...b.pass, fwd: (b.x - b.pass.x) * d } : null;
  if (n) { newSet(m, p.team, 7); call(m, 'advantage', p.team, 'PLAY ON'); }              // their knock-on: a free tackle
  else if (turn) newSet(m, p.team);
  else if ((k && k.opp) || (b.touched != null && b.touched !== p.team)) { newSet(m, p.team); if (rulesOf(m).penalties) sixAgain(m, p.team); }
  p.fromKick = !!k && k.team !== p.team && p.x * d < -X + 0.5;
  Object.assign(b, { owner: p.i, held: true, last: p.i, lastTeam: p.team, target: -1, pass: null, kick: null, knock: null, touched: null, tried: [] });
  p.gotT = 0; p.carryX = p.x; p.carries++; p.thinkT = 0.08; p.dirX = d; p.dirZ = 0; p.onside = true;
  // Possession changed in open play: the other side has to get its line together from where it stands.
  if (turn || k) {
    setDefence(m, other(p.team), { x: p.x, z: p.z });
    m.plan = null; m.broke = false; m.passes = 0; m.front = p.x + d * 8;
    for (const q of m.players) q.onside = true;
  }
  if (was && was !== p) m.predT = 0;
}

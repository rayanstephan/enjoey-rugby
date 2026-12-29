// A realistic player in a match. Two movers work together:
//   anim.js          recordings of real people: standing, waiting in the line, running, turning, stopping and kicking;
//   render/anim.js   the rugby movements made joint by joint: passes, tackles, falls, playing the ball, scrums, tries.
// The second one poses a bare skeleton nobody sees. Its joints are mixed into the visible body for as long as the movement
// lasts: all of them for a tackle or a fall, only the upper body for a pass on the run. Last, the arms are solved so that
// the hands are on the ball. view.js uses this exactly as it uses the Animator of render/anim.js.
import * as T from '../../vendor/three.js';
import { Animator as Recorded } from './anim.js';
import { Animator as Rugby } from '../render/anim.js';
import { BONES } from '../render/body.js';
import { Arms, HOLD, TUCK, hand, both } from './arms.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const TOP = ['spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'], LOW = ['hips', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'], CLAV = ['clavL', 'clavR'];
const NONE = new T.Quaternion(), GRIP = 1.12; // GRIP: the ball is drawn a little large in matches, so the hands are a little further apart
const flip = (h) => ({ p: V(-h.p.x, h.p.y, h.p.z), f: V(-h.f.x, h.f.y, h.f.z), n: V(-h.n.x, h.n.y, h.n.z), w: h.w });
const TUCKS = { R: { S: 'R', c: TUCK.c, a: TUCK.a, h: TUCK.R }, L: { S: 'L', c: V(-TUCK.c.x, TUCK.c.y, TUCK.c.z), a: V(-TUCK.a.x, TUCK.a.y, TUCK.a.z), h: flip(TUCK.R) } };
// How much of a movement comes from the hand-made pose: [legs and hips, upper body].
const SHARE = { pass: [0, 1], tackle: [1, 1], hit: [1, 1], dive: [1, 1], tackled: [1, 1], getup: [1, 1], ptb: [1, 1], pickup: [1, 1], down: [1, 1], ground: [1, 1], scrum: [1, 1], celebrate: [1, 1] };
// Celebrations that are recordings of real people: which one, from what second of it, where he is then, and how much of the ground it covers is shown.
const CLIPS = { flex: { clip: 'roar' }, slide: { clip: 'knees', from: 1.05, origin: [1.72, 4.95], travel: 0.5 }, leap: { clip: 'fly', travel: 0.5 } };
// Going to ground and getting up are recordings too. slow: seconds he fights to stay up first; rate: how much faster than recorded.
const FALLS = { slip: { rate: 1.55, down: 'back' }, sitback: { rate: 1.5, down: 'back' }, flat: { rate: 1.35, down: 'face' } };
const share = (a) => !a || (a.type === 'celebrate' && CLIPS[a.style]) ? [0, 0] : a.clip ? [0, 0] : a.type === 'celebrate' && (a.style ?? 'plane') === 'plane' ? [0, a.t < 2.2 ? 0.85 : 1] : a.type === 'catch' ? (a.high ? [1, 1] : [0, 1]) : a.type === 'step' ? (a.kind === 'fend' || a.kind === 'dummy' ? [0, 1] : [1, 1]) : SHARE[a.type] ?? [0, 0];

function skeleton(scale) { // the bones render/anim.js works on, without a body
  const bones = {}, group = new T.Group(), root = new T.Group(); group.add(root); root.scale.setScalar(scale);
  for (const n in BONES) { const [par, x, y, z] = BONES[n], q = par ? BONES[par] : [0, 0, 0, 0], b = new T.Bone(); b.position.set(x - q[1], y - q[2], z - q[3]); bones[n] = b; (par ? bones[par] : root).add(b); }
  return { group, bones, scale };
}

export class Player extends Arms {
  constructor(mesh, seed = 0) {
    super(mesh); this.seed = seed; this.real = new Recorded(mesh, seed); this.dummy = skeleton(mesh.scale); this.hand = new Rugby(this.dummy, seed);
    this.legs = this.top = this.grip = 0; this.pos = V(); this.dir = V(0, 0, 1); this.turn = 0; this.kick = {}; this.s2 = {};
    const B = mesh.bones, D = this.dummy.bones; // the shoulders, seen from the chest, sit differently on the two bodies
    this.shift = V(0, B.clavL.position.y + B.armL.position.y - D.armL.position.y, B.clavL.position.z + B.armL.position.z - D.armL.position.z); this.hip = mesh.dims.hips / 0.98;
    this.c = V(); this.a = V(); this.t1 = V(); this.t2 = V(); this.inv = new T.Matrix4(); this.hold = { L: hand([0, 0, 0], [0, 0, 1], [1, 0, 0]), R: hand([0, 0, 0], [0, 0, 1], [1, 0, 0]) };
  }
  // The recording that shows this movement, if there is one: { clip, t, ... } for anim.js, or null while the other mover shows it.
  take(a, seed) {
    const go = (clip, t, travel = 0.35, mirror = seed > 0.5) => { const k = (this.fall ??= {}); k.type = 'take'; k.clip = clip; k.t = t; k.dur = 9; k.travel = travel; k.mirror = mirror; k.origin = undefined; return k; };
    const drop = (clip, t) => { const f = FALLS[clip]; this.lies = f.down; return go(clip, t * f.rate); };
    switch (a?.type) {
      case 'tackled': { if (a.fall === false) return null; const slow = a.big ? 0.03 : 0.2; return a.t < slow ? null : drop(a.big ? 'slip' : a.back ? 'flat' : 'sitback', a.t - slow); }
      case 'down': return a.fall === false ? null : drop(a.back ? 'flat' : 'sitback', a.t);
      case 'tackle': case 'hit': if (!a.made || a.second) return null; this.since = this.madeAt === undefined ? ((this.madeAt = a.t), 0) : a.t - this.madeAt; return this.since < 0.24 ? null : drop('flat', this.since - 0.24);
      case 'getup': { if (!this.lies) return null; const q = clamp(a.t / a.dur, 0, 1); return this.lies === 'back' ? go('upback', 0.1 + q * 2.6, 0.2) : go('upface', 0.05 + q * 2.35, 0.2); }
      case 'scrum': return go(seed > 0.5 ? 'push' : 'push2', 0.2 + seed * 3 + a.t * 0.9, 0, false);
    }
    return null;
  }

  // After everybody has been posed: arms go round the man he has hold of, or bind on to the pack.
  // points: { L, R } in the world, each with the way the palm faces; k: how firmly.
  clasp(dt, L, R, on) {
    this.bound = (this.bound ?? 0) + ((on ? 1 : 0) - (this.bound ?? 0)) * (1 - Math.exp(-dt * 13)); if (this.bound < 0.02 || !on) return; const chest = this.m.bones.chest, q = this.m.group; q.updateMatrixWorld(true); this.inv.copy(chest.matrixWorld).invert();
    for (const [S, P] of [['L', L], ['R', R]]) { if (!P) continue; const h = this.hold[S], x = S === 'L' ? 1 : -1; h.p.copy(P.at).applyMatrix4(this.inv); h.n.copy(P.n).transformDirection(this.inv); h.f.set(-0.55 * x, 0.1, 0.8).normalize(); this.reach(S, h, h, 0, this.bound); }
  }

  get tuck() { return this.hand.tuck; } get arm() { return this.hand.arm; } set arm(v) { this.hand.arm = v; }

  update(dt, s) {
    const m = this.m, B = m.bones, D = this.dummy, g = m.group, H = this.hand, a = s.act, type = a?.type; if (!a?.made) this.madeAt = undefined; const real = this.take(a, this.seed); if (!a || type === 'step' || type === 'pass') this.lies = null;
    // Before the fall a tackler or a held runner is still on his own running legs, whatever his arms are doing.
    const [wl, wt] = real ? [0, 0] : (type === 'tackle' || type === 'tackled' || type === 'hit') && !a.second ? [type === 'hit' ? 0.5 : 0.15, type === 'tackled' ? 0.6 : 1] : share(a);
    D.group.position.copy(g.position); D.group.rotation.y = g.rotation.y; H.update(dt, s);
    // The recorded half. A kick from the hand or the tee is a recorded kick that meets the ball at the moment the match says.
    const r = Object.assign(this.s2, s); r.holding = false; r.act = null; r.ready = s.guard && !s.carrying ? 2 : 0; r.lookAt = wt || s.carrying ? null : s.lookAt; r.idle = !!s.idle;
    if (type === 'kick' || type === 'place') { const hit = a.hit ?? (type === 'place' ? 0.9 : 0.3); if (a.t > hit - 0.55) { const late = Math.max(0, hit - 0.55), k = this.kick; k.type = a.kind === 'grubber' ? 'pass' : 'shot'; k.t = a.t - late; k.hit = hit - late; k.dur = Math.max((a.dur || 0.6) - late, k.hit + 0.3); k.power = a.power ?? 0.7; r.act = k; } }
    if (type === 'celebrate' && CLIPS[a.style]) { const k = this.kick; const c = CLIPS[a.style]; r.act = Object.assign(this.party ??= {}, { type: 'celebrate', t: a.t + (c.from ?? 0), dur: a.dur, origin: undefined, travel: 1 }, c); } else if (real) r.act = real; else if (a?.clip) r.act = a;
    this.real.update(dt, r);
    if (m.mood) { m.mood.x = Math.min(m.mood.x, 0.35); if (type === 'celebrate') m.mood.w = Math.min(0.55, m.mood.w + dt * 2); }
    // Mix.
    const kl = 1 - Math.exp(-dt * (wl > this.legs ? 20 : 9)), kt = 1 - Math.exp(-dt * (wt > this.top ? 24 : 9)); this.legs += (wl - this.legs) * kl; this.top += (wt - this.top) * kt; if (this.legs < 0.004) this.legs = 0; if (this.top < 0.004) this.top = 0;
    const L = this.legs, U = Math.max(this.top, L);
    if (L) { for (const j of LOW) B[j].quaternion.slerp(D.bones[j].quaternion, L); const h = B.hips.position, d = D.bones.hips.position; h.x += (d.x - h.x) * L; h.y += (d.y * this.hip - h.y) * L; h.z += (d.z - h.z) * L; }
    if (U) { for (const j of TOP) B[j].quaternion.slerp(D.bones[j].quaternion, U); for (const j of CLAV) B[j].quaternion.slerp(NONE, U * 0.7); }
    g.updateMatrixWorld(true);
    if (L > 0.05) this.floor(L);
    this.ball(dt, s, U);
    if (real && this.lies === 'face' && a.made && this.over) { B.hips.position.y += 0.13 * this.over; g.updateMatrixWorld(true); } // he lies across the man, not through him
  }

  // Boots stand on the grass: neither in it nor, when he should be standing, above it.
  floor(k) {
    const B = this.m.bones, H = this.hand, sole = this.m.dims.ankle; let low = 9; for (const S of ['L', 'R']) for (const [y, z] of [[-sole, -0.05], [-sole, 0.15]]) low = Math.min(low, B['foot' + S].localToWorld(this.t1.set(0, y, z)).y);
    const down = H.free > 0.05 || H.wantOff[1] > 0.01, by = low < 0 ? -low : down ? 0 : -low; if (Math.abs(by) < 0.002) return;
    B.hips.position.y += (clamp(by, -0.25, 0.4) * k) / this.m.size; this.m.group.updateMatrixWorld(true);
  }

  // Where the ball is while it is his, and his hands on it.
  ball(dt, s, U) {
    const H = this.hand, D = this.dummy, a = s.act; this.grip += ((s.carrying ? 1 : 0) - this.grip) * (1 - Math.exp(-dt * (s.carrying ? 22 : 12))); if (!s.carrying) return;
    const t = ss(0.15, 0.85, H.tuck), k = TUCKS[H.arm > 0 ? 'L' : 'R'], c = this.c, axis = this.a, kick = a?.type === 'kick';
    D.group.updateMatrixWorld(true); this.turn = H.socket(this.pos, this.dir, 0); // where the hand-made pose has it
    c.copy(HOLD.c); axis.copy(HOLD.a);
    if (U > 0.01) { // the same place on the visible chest
      const q = this.t1.copy(this.pos); D.bones.chest.worldToLocal(q).add(this.shift); q.z = Math.max(q.z, 0.2); c.lerp(q, U); axis.lerp(this.t2.copy(this.dir).transformDirection(this.inv.copy(D.bones.chest.matrixWorld).invert()), U).normalize();
    }
    if (kick) c.lerp(this.t1.set(s.left ? 0.07 : -0.07, -0.06, 0.42), ss(0, 0.12, a.t));
    c.lerp(k.c, t); axis.lerp(k.a, t).normalize();
    const pos = this.place(c, this.pos), dir = this.way(axis, this.dir);
    const free = Math.max(H.toFoot, H.toFloor); if (H.toFoot > 0) pos.lerp(this.m.bones['foot' + (s.left ? 'L' : 'R')].localToWorld(this.t1.set(0, 0.07, 0.17)), H.toFoot);
    if (H.toFloor > 0) {
      const g = this.m.group, z = this.m.scale; pos.lerp(this.t1.set(H.floor[0] * z, 0, H.floor[1] * z).applyMatrix4(g.matrixWorld), H.toFloor);
      if (H.floor[2]) dir.lerp(this.t1.setFromMatrixColumn(g.matrixWorld, 0), H.toFloor).normalize(); else this.turn = 0;
    }
    // Hands. While the ball is on its way to boot or grass they let go of it.
    const w = this.grip * (1 - ss(0.02, 0.35, free)); if (w < 0.01) return;
    const at = free > 0 ? this.m.bones.chest.worldToLocal(this.t1.copy(pos)) : c, tucked = k.S;
    for (const S of ['L', 'R']) {
      const x = S === 'L' ? 1 : -1, h = this.hold[S]; h.p.set(at.x + x * 0.135 * GRIP, at.y - 0.075, at.z - 0.045); h.f.set(-0.3 * x, 0.62, 0.72); h.n.set(-0.92 * x, 0.3, -0.25);
      if (S === tucked) { this.reach(S, h, k.h, t, w); } else if (t < 0.98) this.reach(S, h, h, 0, w * (1 - t));
    }
  }

  // For view.js: the ball's place and long axis in the world. Returns how far it has rolled about its side.
  socket(pos, dir, lift = 0.095) { pos.copy(this.pos); dir.copy(this.dir); if (pos.y < lift || this.hand.toFloor > 0.99) pos.y = Math.max(lift, this.hand.toFloor > 0.99 ? lift : pos.y); return this.turn; }
}

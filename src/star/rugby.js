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
import { FIST, RELAXED } from './grip.js';
import { BALL } from '../sim/movement.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const TOP = ['spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'], LOW = ['hips', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'], CLAV = ['clavL', 'clavR'];
const tuckedSide = (S) => (S === 'L' ? 1 : -1);
const NONE = new T.Quaternion(), GRIP = 1.12; // GRIP: the ball is drawn a little large in matches, so the hands are a little further apart
const flip = (h) => ({ p: V(-h.p.x, h.p.y, h.p.z), f: V(-h.f.x, h.f.y, h.f.z), n: V(-h.n.x, h.n.y, h.n.z), w: h.w });
const TUCKS = { R: { S: 'R', c: TUCK.c, a: TUCK.a, h: TUCK.R }, L: { S: 'L', c: V(-TUCK.c.x, TUCK.c.y, TUCK.c.z), a: V(-TUCK.a.x, TUCK.a.y, TUCK.a.z), h: flip(TUCK.R) } };
// How much of a movement comes from the hand-made pose: [legs and hips, upper body].
const SHARE = { pass: [0, 1], tackle: [1, 1], hit: [1, 1], dive: [1, 1], tackled: [1, 1], getup: [1, 1], ptb: [1, 1], pickup: [1, 1], down: [1, 1], ground: [1, 1], scrum: [1, 1], celebrate: [1, 1] };
// Celebrations that are recordings of real people: which one, from what second of it, where he is then, and how much of the ground it covers is shown.
const CLIPS = { flex: { clip: 'roar' }, slide: { clip: 'knees', from: 1.05, origin: [1.72, 4.95], travel: 0.5 }, leap: { clip: 'fly', travel: 0.5 } };
// Going to ground and getting up are recordings too. slow: seconds he fights to stay up first; rate: how much faster than recorded.
const FALLS = { slip: { rate: 1.55, down: 'back' }, sitback: { rate: 1.5, down: 'back' }, flat: { rate: 1.35, down: 'face' } };
const BRACE = V(...BALL.carry.brace), CROSS = V(0.92, 0.3, 0.25).normalize(), CUP = 8.5; // the curl of a hand with the ball lying in it
const XA = new T.Vector3(1, 0, 0), YA = new T.Vector3(0, 1, 0), ZA = new T.Vector3(0, 0, 1);
const share = (a) => !a || (a.type === 'celebrate' && CLIPS[a.style]) ? [0, 0] : a.clip ? [0, 0] : a.type === 'celebrate' && (a.style ?? 'plane') === 'plane' ? [0, a.t < 2.2 ? 0.85 : 1] : a.type === 'catch' ? (a.high ? [1, 1] : [0, 1]) : a.type === 'step' ? [0, 1] /* on his own running legs, whose boots grip */ : SHARE[a.type] ?? [0, 0];

function skeleton(scale) { // the bones render/anim.js works on, without a body
  const bones = {}, group = new T.Group(), root = new T.Group(); group.add(root); root.scale.setScalar(scale);
  for (const n in BONES) { const [par, x, y, z] = BONES[n], q = par ? BONES[par] : [0, 0, 0, 0], b = new T.Bone(); b.position.set(x - q[1], y - q[2], z - q[3]); bones[n] = b; (par ? bones[par] : root).add(b); }
  return { group, bones, scale };
}

export class Player extends Arms {
  constructor(mesh, seed = 0) {
    super(mesh); this.seed = seed; this.held = { L: 0, R: 0 }; this.real = new Recorded(mesh, seed); this.dummy = skeleton(mesh.scale); this.hand = new Rugby(this.dummy, seed); this.real.move.split = this.real.feet.sure = true;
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
      case 'getup': { if (!this.lies) return null; const q = clamp(a.t / a.dur, 0, 1); if (a.ptb && q > 0.6) return null; /* stooping to put the ball down */ return this.lies === 'back' ? go('upback', 0.1 + q * 2.6, 0.2) : go('upface', 0.05 + q * 2.35, 0.2); }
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
    const m = this.m, B = m.bones, D = this.dummy, g = m.group, H = this.hand, a = s.act, type = a?.type; if (!a?.made) this.madeAt = undefined; if (type === 'ground' && a.t > 0.3) this.lies = 'face'; const real = this.take(a, this.seed); if (!a || type === 'step' || type === 'pass') this.lies = null;
    // Before the fall a tackler or a held runner is still on his own running legs, whatever his arms are doing.
    const [wl, wt] = real ? [0, 0] : (type === 'tackle' || type === 'tackled' || type === 'hit') && !a.second ? [type === 'hit' ? 0.5 : 0.15, type === 'tackled' ? 0.6 : 1] : share(a);
    D.group.position.copy(g.position); D.group.rotation.y = g.rotation.y; H.update(dt, s);
    // The recorded half. A kick from the hand or the tee is a recorded kick that meets the ball at the moment the match says.
    const r = Object.assign(this.s2, s); r.holding = false; r.act = null; r.ready = s.guard && !s.carrying ? 2 : 0; r.lookAt = null; r.idle = !!s.idle;
    if (type === 'kick' || type === 'place') { const hit = a.hit ?? (type === 'place' ? 0.9 : 0.3); if (a.t > hit - 0.55) { const late = Math.max(0, hit - 0.55), k = this.kick; k.type = a.kind === 'grubber' ? 'pass' : 'shot'; k.t = a.t - late; k.hit = hit - late; k.dur = Math.max((a.dur || 0.6) - late, k.hit + 0.3); k.power = a.power ?? 0.7; r.act = k; } }
    if (type === 'celebrate' && CLIPS[a.style]) { const k = this.kick; const c = CLIPS[a.style]; r.act = Object.assign(this.party ??= {}, { type: 'celebrate', t: a.t + (c.from ?? 0), dur: a.dur, origin: undefined, travel: 1 }, c); } else if (real) r.act = real; else if (a?.clip) r.act = a;
    this.real.move.dig = s.state === 'SideStepCut' || (s.low ?? 0) >= 0.6; this.real.update(dt, r);
    if (m.mood) { m.mood.x = Math.min(m.mood.x, 0.35); if (type === 'celebrate') m.mood.w = Math.min(0.55, m.mood.w + dt * 2); }
    // Mix.
    const kl = 1 - Math.exp(-dt * (wl > this.legs ? 20 : 9)), kt = 1 - Math.exp(-dt * (wt > this.top ? 24 : 9)); this.legs += (wl - this.legs) * kl; this.top += (wt - this.top) * kt; if (this.legs < 0.004) this.legs = 0; if (this.top < 0.004) this.top = 0;
    const L = this.legs, U = Math.max(this.top, L);
    if (L) { for (const j of LOW) B[j].quaternion.slerp(D.bones[j].quaternion, L); const h = B.hips.position, d = D.bones.hips.position; h.x += (d.x - h.x) * L; h.y += (d.y * this.hip - h.y) * L; h.z += (d.z - h.z) * L; }
    if (U) { for (const j of TOP) B[j].quaternion.slerp(D.bones[j].quaternion, U); for (const j of CLAV) B[j].quaternion.slerp(NONE, U * 0.7); }
    if (type === 'tackled' || a?.made) this.shock(a, type === 'tackled'); this.point(dt, s, real || type === 'ground' ? 0 : 1 - U); this.drive(dt, s, real ? 0 : 1 - L, U); g.updateMatrixWorld(true); this.rest(dt, s, a || real);
    { // Putting the ball down for the play-the-ball: knees and back bend until both hands reach the grass with it, then he comes up as the boot goes over it.
      const w = type === 'getup' && a.ptb ? ss(0.6, 0.95, a.t / a.dur) : type === 'ptb' ? 1 - ss(0.1, 0.32, a.t) : 0; this.bow = (this.bow ?? 0) + (w - (this.bow ?? 0)) * (1 - Math.exp(-dt * 22)); const k = this.bow;
      if (k > 0.01) { const X = (n, v) => B[n].quaternion.multiply(this.q[6].setFromAxisAngle(XA, v * k)); for (const S of ['L', 'R']) { X('leg' + S, -0.95); X('shin' + S, 1.5); X('foot' + S, -0.55); } X('spine', 0.42); X('chest', 0.28); X('neck', -0.4); g.updateMatrixWorld(true); this.floor(k, true); } }
    if (L > 0.05 && this.bow < 0.5) this.floor(L);
    { const w = type === 'step' && a.kind !== 'fend' && a.kind !== 'dummy' && a.kind !== 'spin' ? Math.sin(clamp(a.t / a.dur, 0, 1) * Math.PI) * (a.side || 1) : 0; this.cutting = (this.cutting ?? 0) + (w - (this.cutting ?? 0)) * (1 - Math.exp(-dt * 20)); if (Math.abs(this.cutting) > 0.01) { for (const [n, v] of [['spine', -0.2], ['chest', -0.1], ['head', 0.16]]) B[n].quaternion.multiply(this.q[6].setFromAxisAngle(ZA, v * this.cutting)); g.updateMatrixWorld(true); } } // his trunk goes the way he steps, his boot stays
    this.busy = !!a && type !== 'catch'; this.held = { L: 0, R: 0 }; this.ball(dt, s, U);
    { const fast = ss(2.5, 6, s.speed); for (const S of ['L', 'R']) if (this.held[S] < 0.05 && !(this.out > 0.05)) { this.keep = null; const open = type === 'step' && a.kind === 'fend' || type === 'tackle' || type === 'hit' || type === 'dive' || type === 'getup'; this.fingers(dt, S, open ? 5 : RELAXED + (FIST - RELAXED) * fast, open ? 0.6 : 0, 10); if (!a && U < 0.3) this.clear(S); this.limit(S); } }
    if (real && this.lies === 'face' && a.made && this.over) { B.hips.position.y += 0.13 * this.over; g.updateMatrixWorld(true); } // he lies across the man, not through him
  }

  // The moment of contact: the runner folds over the shoulder that hits him (a big one knocks him back, one from behind throws his chest out),
  // his head snaps after it; the tackler's back stays straight, eyes up, his head to the side of the man.
  shock(a, hit) {
    const B = this.m.bones, t = a.t - (hit ? 0 : 0), k = ss(0.0, 0.07, t) * (1 - ss(0.16, 0.55, t)), X = (b, ax, v) => b.quaternion.multiply(this.q[6].setFromAxisAngle(ax, v)); if (k < 0.01) return;
    if (hit) { const f = a.big ? -0.42 : a.back ? -0.26 : 0.36; X(B.spine, XA, f * k); X(B.chest, XA, f * 0.5 * k); X(B.spine, YA, (a.side || 1) * 0.3 * k); X(B.head, XA, (a.big ? 0.4 : -0.25) * k); }
    else { const sd = this.seed > 0.5 ? 1 : -1; X(B.neck, ZA, 0.3 * sd * k); X(B.head, XA, -0.2 * k); X(B.chest, YA, -0.28 * sd * k); }
  }
  // Hips run one way, chest and eyes another: a defender backing away square to the ball, a runner watching the pass come. The chest takes it
  // over the lower and upper back, the head the rest. Standing still, he breathes and shifts his weight.
  point(dt, s, k) {
    const B = this.m.bones, e = 1 - Math.exp(-dt * 10); this.chestAt = (this.chestAt ?? 0) + ((s.torso ?? 0) * k - (this.chestAt ?? 0)) * e; this.headAt = (this.headAt ?? 0) + ((s.look ?? 0) * k - (this.headAt ?? 0)) * e; const t = this.chestAt, h = this.headAt, Y = (b, a) => b.quaternion.multiply(this.q[6].setFromAxisAngle(YA, a));
    if (Math.abs(t) > 0.01) { Y(B.spine, t * 0.45); Y(B.chest, t * 0.5); } if (Math.abs(h) > 0.01) { Y(B.neck, h * 0.38); Y(B.head, h * 0.5); }
    const still = (1 - ss(0.3, 1.2, s.speed)) * k, c = (this.sigh = (this.sigh ?? this.seed * 9) + dt * (1.5 + 2.2 * (1 - (s.stamina ?? 1)))); if (still > 0.02) { const X = this.q[6]; B.chest.quaternion.multiply(X.setFromAxisAngle(XA, Math.sin(c * 1.9) * 0.014 * still)); B.spine.quaternion.multiply(X.setFromAxisAngle(ZA, Math.sin(c * 0.45) * 0.022 * still)); }
  }
  // Running hard. The recorded runs are slower than a match, so at speed he leans into it, lifts his knees, folds the trailing leg
  // and turns his shoulders against his hips.
  drive(dt, s, k, U) {
    const B = this.m.bones, v = s.speed / this.m.size, want = ss(3.6, 7.2, v) * (s.forward > 0.6 * s.speed ? 1 : 0) * k; this.hard = (this.hard ?? 0) + (want - (this.hard ?? 0)) * (1 - Math.exp(-dt * 6)); const d = this.hard; this.sway = B.legR.quaternion.x - B.legL.quaternion.x; if (d < 0.01) return;
    const X = (b, a) => b.quaternion.multiply(this.q[6].setFromAxisAngle(XA, a)), low = this.low ??= { L: 0, R: 0 }, up = 1 - U, sw = this.sway;
    B.spine.quaternion.premultiply(this.q[6].setFromAxisAngle(XA, 0.13 * d)); B.chest.quaternion.premultiply(this.q[6].setFromAxisAngle(XA, 0.09 * d)); X(B.neck, -0.1 * d); X(B.head, -0.09 * d);
    B.chest.quaternion.multiply(this.q[6].setFromAxisAngle(YA, -sw * 0.3 * d * (s.carrying ? 0.7 : up)));
    this.m.group.updateMatrixWorld(true);
    for (const S of ['L', 'R']) { const h = B['foot' + S].getWorldPosition(this.t1).y - this.m.dims.ankle, w = ss(0.1, 0.36, h) * d; low[S] += (w - low[S]) * (1 - Math.exp(-dt * 26)); const lift = low[S], front = clamp(-B['leg' + S].quaternion.x * 3, 0, 1); X(B['leg' + S], -0.34 * lift * (0.35 + 0.65 * front)); X(B['shin' + S], 0.42 * lift * (1 - 0.5 * front)); }
  }
  // Play has stopped: some stand with their hands on their hips, some bend over with their hands on their knees, getting their breath back. The rest stand as recorded.
  rest(dt, s, busy) {
    this.quiet = s.speed < 0.35 && !busy && !s.carrying && !s.guard ? (this.quiet ?? 0) + dt : 0; const kind = this.seed < 0.34 ? 1 : this.seed < 0.52 ? 2 : 0, on = kind && this.quiet > 0.7 + this.seed * 2 ? 1 : 0; this.easy = (this.easy ?? 0) + (on - (this.easy ?? 0)) * (1 - Math.exp(-dt * (on ? 3.5 : 9))); const k = this.easy; if (k < 0.01) return;
    const B = this.m.bones, puff = Math.sin((this.breath = (this.breath ?? 0) + dt * (2.6 + 2.2 * (1 - (s.stamina ?? 1))))) * 0.025;
    if (kind === 2) { B.spine.quaternion.multiply(this.q[6].setFromAxisAngle(XA, (0.42 + puff) * k)); B.chest.quaternion.multiply(this.q[6].setFromAxisAngle(XA, 0.3 * k)); B.neck.quaternion.multiply(this.q[6].setFromAxisAngle(XA, -0.3 * k)); for (const S of ['L', 'R']) { B['leg' + S].quaternion.multiply(this.q[6].setFromAxisAngle(XA, -0.3 * k)); B['shin' + S].quaternion.multiply(this.q[6].setFromAxisAngle(XA, 0.42 * k)); B['foot' + S].quaternion.multiply(this.q[6].setFromAxisAngle(XA, -0.12 * k)); } this.m.group.updateMatrixWorld(true); this.floor(1); }
    else B.chest.quaternion.multiply(this.q[6].setFromAxisAngle(XA, puff * k));
    this.m.group.updateMatrixWorld(true);
    for (const S of ['L', 'R']) {
      const x = S === 'L' ? 1 : -1, h = this.hold[S];
      if (kind === 1) { B.hips.localToWorld(h.p.set(0.185 * x, 0.075, 0.015)); B.chest.worldToLocal(h.p); h.f.set(-0.35 * x, -0.55, 0.75).normalize(); h.n.set(-0.85 * x, -0.3, 0.1).normalize(); }
      else { B['shin' + S].localToWorld(h.p.set(0.02 * x, 0.06, 0.1)); this.spot(h.p, h.p); h.f.set(-0.15 * x, -0.9, -0.1).normalize(); h.n.set(-0.2 * x, -0.1, -1).normalize(); }
      this.reach(S, h, h, 0, k);
    }
  }

  // A ball is on its way to him: both hands go out to it, the nearer it is the further. at: the ball, in the world, or null.
  await(dt, at, near) {
    this.out = (this.out ?? 0) + ((at ? near : 0) - (this.out ?? 0)) * (1 - Math.exp(-dt * (at ? 14 : 10))); const met = (this.met ??= V(0, 0, 0.4)); if (this.out < 0.02) return;
    if (at) { const p = this.m.group.worldToLocal(this.t1.copy(at)); this.twist = (this.twist ?? 0) + (clamp(Math.atan2(p.x, p.z), -1.25, 1.25) - (this.twist ?? 0)) * (1 - Math.exp(-dt * 12)); }
    { const B = this.m.bones, y = (this.twist ?? 0) * this.out; B.spine.quaternion.multiply(this.q[6].setFromAxisAngle(YA, y * 0.3)); B.chest.quaternion.multiply(this.q[6].setFromAxisAngle(YA, y * 0.34)); B.head.quaternion.multiply(this.q[6].setFromAxisAngle(YA, y * 0.25)); this.m.group.updateMatrixWorld(true); } // shoulders and eyes turn to a ball that comes from behind
    if (at) { const p = this.spot(at, this.t1); p.y -= 0.05; p.z = Math.max(p.z, 0.12); const l = p.length() || 1; p.multiplyScalar(Math.min(0.5, l) / l); p.x = clamp(p.x, -0.36, 0.36); p.y = clamp(p.y, -0.3, 0.62); p.z = Math.max(p.z, 0.26); met.lerp(p, 1 - Math.exp(-dt * 16)); }
    const open = 0.03 + 0.06 * (1 - near); for (const S of ['L', 'R']) { const x = S === 'L' ? 1 : -1, h = this.hold[S], up = ss(0.1, 0.4, met.y); h.p.set(met.x + x * (0.135 * GRIP + open), met.y - 0.075, met.z - 0.045); h.f.set(-0.2 * x, 0.62 + up * 0.3, 0.72 - up * 0.5).normalize(); h.n.set(-0.92 * x, 0.3, -0.05).normalize(); this.fingers(dt, S, this.reach(S, h, h, 0, this.out), this.out * 0.9, 14); this.held[S] = this.out; }
    this.fresh = this.clock ?? 0;
  }

  // Boots stand on the grass: neither in it nor, when he should be standing, above it.
  floor(k, stands = false) { // stands: he is certainly on his feet
    const B = this.m.bones, H = this.hand, sole = this.m.dims.ankle; let low = 9; for (const S of ['L', 'R']) for (const [y, z] of [[-sole, -0.05], [-sole, 0.15]]) low = Math.min(low, B['foot' + S].localToWorld(this.t1.set(0, y, z)).y);
    const down = !stands && (H.free > 0.05 || H.wantOff[1] > 0.01), by = low < 0 ? -low : down ? 0 : -low; if (Math.abs(by) < 0.002) return;
    B.hips.position.y += (clamp(by, stands ? -0.7 : -0.25, 0.4) * k) / this.m.size; this.m.group.updateMatrixWorld(true);
  }

  // Where the ball is while it is his, and his hands on it.
  ball(dt, s, U) {
    const H = this.hand, D = this.dummy, a = s.act; this.grip += ((s.carrying ? 1 : 0) - this.grip) * (1 - Math.exp(-dt * (s.carrying ? 22 : 12))); this.clock = (this.clock ?? 0) + dt; if (!s.carrying) { this.had = false; this.was0 = null; if (a?.type !== 'ptb' || a.t > 0.2) { this.turf = 0; return; } this.grip = 1; }
    const q0 = a?.type === 'getup' && a.ptb ? ss(0.64, 1, a.t / a.dur) : a?.type === 'ptb' && !s.carrying ? 1 : 0; // both hands take it down to the mark, and stay on it until the boot rolls it back
    if (!this.had) { this.had = true; this.took = this.clock - (this.fresh ?? -9) < 0.25 ? this.clock : -9; if (this.took > 0) this.grip = Math.max(this.grip, this.out ?? 0); this.out = 0; }
    const t = ss(0.15, 0.85, H.tuck), k = TUCKS[H.arm > 0 ? 'L' : 'R'], c = this.c, axis = this.a, kick = a?.type === 'kick';
    D.group.updateMatrixWorld(true); this.turn = H.socket(this.pos, this.dir, 0); // where the hand-made pose has it
    c.copy(HOLD.c); axis.copy(HOLD.a);
    if (U > 0.01) { // the same place on the visible chest
      const q = this.t1.copy(this.pos); D.bones.chest.worldToLocal(q).add(this.shift); q.z = Math.max(q.z, 0.2); c.lerp(q, U); axis.lerp(this.t2.copy(this.dir).transformDirection(this.inv.copy(D.bones.chest.matrixWorld).invert()), U).normalize();
    }
    if (!a && this.sway) { c.z += this.sway * 0.05; c.x += this.sway * 0.025; c.y += Math.abs(this.sway) * 0.03 - 0.01; } // the ball rides with his stride
    if (kick) c.lerp(this.t1.set(s.left ? 0.07 : -0.07, -0.06, 0.42), ss(0, 0.12, a.t));
    c.lerp(k.c, t); axis.lerp(k.a, t).normalize();
    // Contact: ball and forearms pulled in across his chest. Seen from above it is carried a little further out, clear of the shirt.
    const near0 = a?.type === 'tackled' || s.state === 'BallCarryBrace' ? 1 : 0; this.brace = (this.brace ?? 0) + (near0 - (this.brace ?? 0)) * (1 - Math.exp(-dt * 16)); if (this.brace > 0.01 && !kick) { c.lerp(BRACE, this.brace); axis.lerp(CROSS, this.brace).normalize(); } if (s.top && !a) { c.x += Math.sign(c.x) * BALL.carry.topOut * t; c.z += BALL.carry.topOut; }
    const give = 1 - ss(0, 0.26, this.clock - this.took); if (give > 0 && this.met) c.lerp(this.met, give); // it is taken where the hands met it, then drawn in
    const pos = this.place(c, this.pos), dir = this.way(axis, this.dir);
    let free = Math.max(H.toFoot, H.toFloor), flat = 0; if (H.toFoot > 0) pos.lerp(this.m.bones['foot' + (s.left ? 'L' : 'R')].localToWorld(this.t1.set(0, 0.07, 0.17)), H.toFoot);
    if (q0 > 0) { const g = this.m.group; pos.lerp(this.t1.set(0, 0, 0.3).applyQuaternion(g.quaternion).add(g.position).setY(0.112), q0); dir.lerp(this.t1.set(1, 0, 0).applyQuaternion(g.quaternion), q0).normalize(); this.turn = 0; free = s.carrying ? 0 : ss(0.09, 0.2, a.t); flat = q0;
      if (s.carrying) { const B = this.m.bones, m1 = B.armL.getWorldPosition(this.t1).add(B.armR.getWorldPosition(this.t2)).multiplyScalar(0.5), far = m1.distanceTo(pos), can = (B.foreL.position.length() + B.handL.position.length() + 0.035) * this.m.size; if (far > can) pos.lerp(m1, 1 - can / far); } } // no lower than his arms reach
    else if (!H.toFloor && !kick) flat = this.lay(dt, pos, dir, tuckedSide(k.S));
    if (H.toFloor > 0 && !q0) {
      const g = this.m.group, z = this.m.scale; pos.lerp(this.t1.set(H.floor[0] * z, 0, H.floor[1] * z).applyMatrix4(g.matrixWorld), H.toFloor);
      if (H.floor[2]) dir.lerp(this.t1.setFromMatrixColumn(g.matrixWorld, 0), H.toFloor).normalize(); else this.turn = 0;
    }
    // From one way of holding it to the next the ball is carried there: never further in one picture than hands can move it.
    let moved = false; if (!H.toFoot && !(H.toFloor > 0.99 && !s.carrying)) { const g = this.m.group, l = g.worldToLocal((this.t4 ??= V()).copy(pos)), o = this.was0, most = 8.5 * dt * this.m.size; if (o && dt > 0) { const d = l.distanceTo(o); if (d > most) { l.lerpVectors(o, l, most / d); g.localToWorld(pos.copy(l)); if (pos.y < 0.112) pos.y = 0.112; moved = true; } } (this.was0 ??= V()).copy(l); } else this.was0 = null;
    // Hands. While the ball is on its way to boot or grass they let go of it.
    const w = this.grip * (1 - ss(0.02, 0.35, free)); if (w < 0.01) return;
    const at = free > 0 || flat > 0 || moved ? this.spot(pos, this.t1) : c, tucked = k.S;
    const hug = (this.hug ??= { c: pos, a: dir, k: 1.18 }); hug.c = pos; hug.a = dir; const near = 1 - ss(0, 0.2, free);
    if (this.giant) { const S = tucked; this.fingers(dt, S, this.reach(S, this.under(S, at, 1.18, this.hold[S]), this.hold[S], 0, w) * 0 + CUP, 0.75 * w, 20); this.held[S] = w; return; }
    for (const S of ['L', 'R']) {
      const x = S === 'L' ? 1 : -1, h = this.hold[S]; h.p.set(at.x + x * 0.135 * GRIP, at.y - 0.075, at.z - 0.045); h.f.set(-0.3 * x, 0.62, 0.72); h.n.set(-0.92 * x, 0.3, -0.25);
      if (this.brace > 0.01) { const e = this.brace; h.p.lerp(this.t2.set(at.x + x * 0.125, at.y - 0.02 + x * 0.045, at.z + 0.1), e); h.f.lerp(this.t2.set(-0.95 * x, 0.1, 0.12), e).normalize(); h.n.lerp(this.t2.set(-0.15 * x, 0.05, -0.98), e).normalize(); } // both arms wrapped over it from in front
      if (flat > 0) this.around(S, tucked, pos, h, flat, q0 > 0);
      const t1 = t * (1 - this.brace) * (1 - flat); let on = 0; if (S === tucked) { this.fingers(dt, S, this.reach(S, h, k.h, t1, w, hug, near), w, 20); on = w; } else if (t1 < 0.98) { on = w * (1 - t1); this.fingers(dt, S, this.reach(S, h, h, 0, on, hug, near), on, 20); }
      this.held[S] = on;
    }
  }

  // Down on his front, the place in front of his chest is under the ground. The ball then lies on the grass by his shoulder, beyond his ribs and
  // beside his chin, and both arms go to where it really is. Returns how much of that there is, 0 to 1. side: 1 his left, -1 his right.
  lay(dt, pos, dir, side) {
    const M = this.m.bones.chest.matrixWorld, z = this.m.size, low = 0.112, deep = ss(-0.02, 0.1, low - pos.y); this.turf = (this.turf ?? 0) + (deep - (this.turf ?? 0)) * (1 - Math.exp(-dt * 18)); const f = this.turf; if (f < 0.01) { if (pos.y < low) pos.y = low; return 0; }
    const up = this.u1 ??= V(), out = this.u2 ??= V(), to = this.u3 ??= V(); up.setFromMatrixColumn(M, 1).setY(0); out.setFromMatrixColumn(M, 0).setY(0).multiplyScalar(side); if (up.lengthSq() < 1e-4) up.set(0, 0, 1); up.normalize(); out.addScaledVector(up, -out.dot(up)); if (out.lengthSq() < 0.05) out.crossVectors(up, YA).multiplyScalar(side); out.normalize();
    to.setFromMatrixPosition(M).addScaledVector(up, 0.27 * z).addScaledVector(out, 0.25 * z).setY(low); pos.lerp(to, f); if (pos.y < low) pos.y = low; dir.lerp(up, f).normalize(); return f;
  }
  // A hand on a ball that lies on the grass: from outside and from ahead, or, putting it down, one on either side.
  around(S, tucked, pos, h, f, down) {
    const x = S === 'L' ? 1 : -1, w = this.u4 ??= V(), n = this.u5 ??= V(), d = this.u6 ??= V(), A = this.u1, O = this.u2, z = this.m.size;
    if (down) { d.setFromMatrixColumn(this.m.group.matrixWorld, 2).normalize(); n.setFromMatrixColumn(this.m.group.matrixWorld, 0).normalize().multiplyScalar(-x); n.y = -0.45; n.normalize(); w.copy(pos).addScaledVector(n, -0.145).addScaledVector(d, -0.07); w.y += 0.05; d.y = -0.35; d.normalize(); }
    else if (S === tucked) { n.copy(O).multiplyScalar(-0.9); n.y = -0.35; n.normalize(); d.copy(A).multiplyScalar(0.9); d.y = 0.05; w.copy(pos).addScaledVector(n, -0.14).addScaledVector(A, -0.07); }
    else { n.copy(A).multiplyScalar(-0.55); n.y = -0.8; n.normalize(); d.copy(O).multiplyScalar(0.8).addScaledVector(A, 0.45).normalize(); w.copy(pos).addScaledVector(n, -0.14).addScaledVector(d, -0.08); }
    this.inv.copy(this.m.bones.chest.matrixWorld).invert(); const p = this.spot(w, this.t3 ??= V()); h.p.lerp(p, f); h.n.lerp(n.transformDirection(this.inv), f).normalize(); h.f.lerp(d.transformDirection(this.inv), f).normalize();
  }

  // For view.js: the ball's place and long axis in the world. Returns how far it has rolled about its side.
  socket(pos, dir, lift = 0.095) { pos.copy(this.pos); dir.copy(this.dir); if (pos.y < lift || this.hand.toFloor > 0.99) pos.y = Math.max(lift, this.hand.toFloor > 0.99 ? lift : pos.y); return this.turn; }
}

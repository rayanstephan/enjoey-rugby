// Joey's ball tricks on the menu: a loop of seven, in a shuffled order, each ending with both hands on the ball.
//
// Each trick is a few keyed tracks (where each hand and foot should be, how the hips, spine and head sit) plus a list
// of touches: which hand or foot has the ball at each moment, and whether it stays on that part (hold) or leaves it.
// Between touches the ball flies under gravity from one touch to the next, so it always meets a hand or foot. Hands
// and feet are put where their tracks say by two-bone IK, and the ball is put on the part that touches it. Positions
// are in the body's own frame (bone units: metres for a 1.8 m man; x his left, y up, z the way he faces).
import * as T from '../../vendor/three.js';

const { min, max, cos, sin, PI, acos, hypot } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
export const BALL_RAD = 0.095, G = 9.81; // real ball radius and gravity, in world metres
const ANKLE = 0.079, SIDE = 0.105, HOLD_Y = 1.12, HOLD_Z = 0.33;
const HL = [SIDE, HOLD_Y, HOLD_Z], HR = [-SIDE, HOLD_Y, HOLD_Z], FL = [0.12, ANKLE, 0], FR = [-0.12, ANKLE, 0], HIP = [0, 0.862, 0], ZERO = [0, 0, 0];
const KP = [-0.05, 0.306, 0.292]; // right ankle for a keep-up: the instep then sits about 0.42 m up
const REST = { hL: HL, hR: HR, fL: FL, fR: FR, hip: HIP, tilt: ZERO, spine: ZERO, chest: ZERO, head: ZERO };
// Where each touching part is: bone, and a point in its frame that sits on the ball's centre (feet, knee) or the palm.
const EFF = { hL: ['handL', [0, 0, 0]], hR: ['handR', [0, 0, 0]], fL: ['footL', [0, 0.114, 0.128]], fR: ['footR', [0, 0.114, 0.128]], kL: ['legL', [0, -0.27, 0.205]], kR: ['legR', [0, -0.27, 0.205]] };
// Where the ball's centre sits in a hand, when it is held: palm inside, towards the middle of the body.
const OFF = { hL: [-SIDE, 0, 0], hR: [SIDE, 0, 0], fL: [0, 0, 0], fR: [0, 0, 0], kL: [0, 0, 0], kR: [0, 0, 0] };
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
const Y = new T.Vector3(0, 1, 0), X = new T.Vector3(1, 0, 0);

// Keys [[time, value], ...]: a smooth (Hermite) curve through them, flat at the ends.
class Track {
  constructor(keys) { this.k = keys.slice().sort((a, b) => a[0] - b[0]); }
  at(t) {
    const k = this.k, n = k.length;
    if (t <= k[0][0]) return k[0][1].slice();
    if (t >= k[n - 1][0]) return k[n - 1][1].slice();
    let i = 0; while (k[i + 1][0] < t) i++;
    const [t0, p0] = k[i], [t1, p1] = k[i + 1], h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
    const a = i > 0 ? k[i - 1] : null, b = i + 2 < n ? k[i + 2] : null;
    return p0.map((v, c) => {
      const m0 = a ? ((p1[c] - a[1][c]) / (t1 - a[0])) * h : p1[c] - v;
      const m1 = b ? ((b[1][c] - p0[c]) / (b[0] - t0)) * h : p1[c] - v;
      return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * p1[c] + (u3 - u2) * m1;
    });
  }
}

// One trick. f(K, ev) adds keys to K (which start and end at rest) and touches with ev(t, who, hold, off, extra).
// hold: the ball stays on that part until the next touch. Otherwise it leaves it and flies to the next touch.
function build(dur, f) {
  const K = {}; for (const n in REST) K[n] = [[0, REST[n]], [dur, REST[n]]];
  const E = [];
  const ev = (t, who, hold, off, extra = {}) => E.push({ t, who, hold, off: off ?? OFF[who], ...extra });
  f(K, ev);
  return { dur, K, E, tracks: Object.fromEntries(Object.entries(K).map(([n, k]) => [n, new Track(k)])) };
}

const DEFS = [
  // 1. Spin on one fingertip, flick it up off the fingertip and catch it with the other hand.
  build(4.8, (K, ev) => {
    ev(0, 'hL', true);
    ev(1.0, 'hR', true, [0, 0.12, 0], { dir: [0, 1, 0], spin: { axis: 'long', rate: 14 } });
    ev(2.9, 'hR', false, [0, 0.12, 0], { spin: { axis: 'long', rate: 14 } });
    ev(3.5, 'hL', true, undefined, { dir: [0, 0.3, 1] });
    // The ball spins over the right hand at chest height, out from the face: the left hand brings it there, then lets go.
    K.hL.push([0.5, [0.04, 1.2, 0.3]], [1.0, [-0.015, 1.3, 0.28]], [1.6, [0.25, 1.3, 0.2]], [2.9, [0.25, 1.25, 0.25]], [3.5, HL]);
    K.hR.push([0.6, [-0.2, 1.15, 0.25]], [1.0, [-0.12, 1.18, 0.28]], [1.5, [-0.11, 1.18, 0.28]], [2.0, [-0.13, 1.19, 0.28]], [2.9, [-0.12, 1.18, 0.28]], [3.4, [-0.2, 1.1, 0.25]], [4.2, HR]);
    K.head.push([1.0, [-0.2, 0, 0]], [2.9, [-0.2, 0, 0]], [3.6, ZERO]);
  }),
  // 2. Toss it end over end with one hand, catch it with the other, and back again.
  build(4.4, (K, ev) => {
    ev(0, 'hL', true);
    ev(0.5, 'hL', false, undefined, { spin: { axis: 'lat', rate: 9 } });
    ev(1.2, 'hR', true);
    ev(1.9, 'hR', false, undefined, { spin: { axis: 'lat', rate: 9 } });
    ev(2.6, 'hL', true);
    K.hL.push([0.5, HL], [0.9, [0.22, 1.25, 0.2]], [2.2, [0.2, 1.2, 0.25]], [2.6, HL]);
    K.hR.push([0.9, [-0.2, 1.1, 0.25]], [1.2, [-SIDE, 1.3, 0.3]], [1.9, [-SIDE, 1.3, 0.3]], [2.4, [-0.2, 1.15, 0.25]], [3.0, HR]);
  }),
  // 3. Roll it round the back from hand to hand: right hand takes it, passes it behind, left hand carries it round.
  build(4.6, (K, ev) => {
    ev(0, 'hL', true);
    ev(0.9, 'hR', true);
    ev(2.3, 'hL', true);
    K.hL.push([0.9, HL], [1.5, [0.3, 1.15, 0.1]], [2.0, [0.25, 1.1, -0.2]], [2.3, [SIDE, 1.05, -0.36]], [2.9, [0.3, 1.15, -0.1]], [3.4, [0.25, 1.15, 0.2]], [4.0, HL]);
    K.hR.push([0.9, HR], [1.5, [-0.35, 1.1, 0]], [1.9, [-0.3, 1.1, -0.2]], [2.3, [-SIDE, 1.05, -0.36]], [2.8, [-0.3, 1.1, -0.1]], [3.4, [-0.25, 1.1, 0.15]], [4.0, HR]);
    K.chest.push([1.5, [0, -0.35, 0]], [2.8, [0, 0.35, 0]], [3.8, ZERO]);
  }),
  // 4. No-look pass to himself: flick it up over the shoulder from behind, catch it in front.
  build(3.9, (K, ev) => {
    ev(0, 'hL', true);
    ev(0.6, 'hR', true);
    ev(1.4, 'hR', false, undefined, { spin: { axis: 'long', rate: 10 } });
    ev(2.3, 'hL', true);
    K.hR.push([0.6, HR], [1.0, [-0.2, 1.15, 0]], [1.4, [-0.25, 1.3, -0.3]], [1.8, [-0.3, 1.2, -0.2]], [2.4, [-0.25, 1.1, 0.05]], [3.1, HR]);
    K.hL.push([0.6, HL], [1.6, [0.2, 1.2, 0.25]], [2.3, HL]);
    K.head.push([0.9, [0, 1.0, 0]], [1.8, [0, 1.0, 0]], [2.5, ZERO]);
  }),
  // 5. Keep-ups: drop it on the instep, kick it up twice, knee it, kick it again, then catch.
  build(6.0, (K, ev) => {
    ev(0, 'hL', true);
    ev(0.7, 'hL', false);
    ev(1.25, 'fR', false);
    ev(2.1, 'fR', false);
    ev(2.95, 'kR', false);
    ev(3.8, 'fR', false);
    ev(4.5, 'hL', true);
    K.hL.push([0.7, HL], [1.0, [0.2, 1.25, 0.2]], [2.0, [0.2, 1.3, 0.2]], [4.0, [0.2, 1.3, 0.25]], [4.5, HL]);
    K.fR.push([0.9, [-0.08, 0.2, 0.22]], [1.25, KP], [1.7, KP], [2.1, KP], [2.5, [-0.06, 0.25, 0.25]], [2.95, [-0.07, 0.55, 0.25]], [3.8, KP], [4.2, [-0.03, 0.2, 0.2]]);
    K.hip.push([0.9, [0.04, 0.85, 0]], [2.95, [0.05, 0.84, 0]], [3.8, [0.04, 0.85, 0]], [4.5, [0.02, 0.86, 0]]);
    K.tilt.push([0.9, [0, 0, 0.08]], [2.95, [0, 0, 0.1]], [4.0, ZERO]);
    K.head.push([0.9, [0.2, 0, 0]], [2.0, [0.2, 0, 0]], [4.0, ZERO]);
  }),
  // 6. Dummy pass: he swings the ball out across the body as if to pass, keeps it, then grins at the camera.
  build(4.4, (K, ev) => {
    ev(0, 'hL', true);
    K.hL.push([0.9, HL], [1.5, [-0.25, 1.18, 0.32]], [1.9, [-0.32, 1.22, 0.25]], [2.4, [-0.2, 1.18, 0.3]], [3.0, HL]);
    K.hR.push([0.9, HR], [1.6, [-0.5, 1.28, 0.15]], [2.3, [-0.5, 1.3, 0.12]], [2.9, [-0.2, 1.15, 0.25]], [3.2, HR]);
    K.chest.push([0.9, [0.05, 0, 0]], [1.5, [0.05, -0.45, 0]], [2.3, [0.05, -0.45, 0]], [3.0, ZERO]);
    K.head.push([1.5, [0, -0.5, 0]], [2.3, [0, -0.5, 0]], [2.9, [-0.1, 0, 0]], [3.9, [-0.15, 0, 0]], [4.2, ZERO]);
  }),
  // 7. Drop it, drop-kick it off the laces, and catch the small chip.
  build(3.2, (K, ev) => {
    ev(0, 'hL', true);
    ev(0.7, 'hL', false);
    ev(1.25, 'fR', false);
    ev(1.85, 'hL', true);
    K.hL.push([0.7, HL], [1.0, [0.2, 1.0, 0.2]], [1.85, HL]);
    K.hR.push([0.7, HR], [1.0, [-0.25, 1.0, 0.25]], [1.85, HR]);
    K.fR.push([0.5, [-0.1, 0.2, -0.1]], [0.9, [-0.05, 0.2, 0.05]], [1.25, [0, 0.19, 0.205]], [1.45, [0.02, 0.6, 0.42]], [2.0, [-0.1, 0.3, 0.05]]);
  }),
];
const NAMES = ['Spin on the fingertip', 'Toss end over end', 'Round the back', 'No-look flick', 'Keep-ups', 'Dummy and grin', 'Drop-kick chip'];

export class Tricks {
  constructor(mesh, seed = Math.random() * 1e9) {
    this.m = mesh; this.B = mesh.bones; this.k = mesh.scale; this.g = G / this.k; this.R = BALL_RAD / this.k;
    this.defs = DEFS; this.rnd = mulberry(seed); this.frozen = false; this.t = 0;
    this.pos = 0; this.order = []; this.shuffle(); this.def = this.defs[this.order[0]];
    this.base = BONES.map(() => new T.Quaternion()); this.trick = BONES.map(() => new T.Quaternion()); this.basePos = new T.Vector3(); this.trickPos = new T.Vector3();
    this.ballPos = new T.Vector3(); this.ballQuat = new T.Quaternion(); this.E = new T.Euler(); this.tmp = new T.Vector3(); this.tmp2 = new T.Vector3(); this.qa = new T.Quaternion(); this.qb = new T.Quaternion(); this.mat = new T.Matrix4();
    this.goal = new T.Vector3(); this.want = new T.Vector3(); this.ee = new T.Vector3();
    this.vA = new T.Vector3(); this.vB = new T.Vector3(); this.vC = new T.Vector3(); this.vD = new T.Vector3(); this.fr = { p: new T.Vector3(), q: new T.Quaternion() }; this.fr2 = { p: new T.Vector3(), q: new T.Quaternion() };
    for (const d of this.defs) this.prep(d);
  }
  // Seeded random, so the analysis and the dev pages repeat.
  shuffle() { // a new order of the seven, never the same trick twice in a row across the loop
    const o = [0, 1, 2, 3, 4, 5, 6];
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    if (this.order.length && o[0] === this.order[this.order.length - 1]) [o[0], o[1]] = [o[1], o[0]];
    this.order = o;
  }
  // Where each touch is, from the posed body, and how fast each flight has to go to meet the next touch.
  prep(d) {
    for (const e of d.E) { this.pose(e.t, d); e.P = this.eff(e.who).add(this.tmp.set(e.off[0], e.off[1], e.off[2])).clone(); }
    d.E.forEach((e, i) => {
      if (e.hold || i === d.E.length - 1) return;
      const n = d.E[i + 1], s = n.t - e.t;
      e.v = n.P.clone().sub(e.P).multiplyScalar(1 / s).addScaledVector(Y, 0.5 * this.g * s);
    });
  }
  // Clock: advances through the loop unless frozen (dev pages, or the body is close up or being turned).
  step(dt) {
    if (this.frozen) return;
    this.t += dt;
    while (this.t >= this.def.dur) { this.t -= this.def.dur; this.pos = (this.pos + 1) % this.order.length; if (this.pos === 0) this.shuffle(); this.def = this.defs[this.order[this.pos]]; }
  }
  set(name, t) { // dev: name is the index into DEFS (0 to 6); freezes the clock at t
    this.def = this.defs[name]; this.t = t; this.frozen = true; this.order[this.pos] = name;
  }
  name() { return NAMES[this.defs.indexOf(this.def)]; }

  // Place a joint's frame (position and rotation in the body) from the bones above it.
  frame(name, f = this.fr) {
    const chain = []; for (let b = this.B[name]; b && b.isBone; b = b.parent) chain.push(b);
    const p = f.p.set(0, 0, 0), q = f.q.identity();
    for (let i = chain.length - 1; i >= 0; i--) { const b = chain[i]; p.add(this.tmp2.copy(b.position).applyQuaternion(q)); q.multiply(b.quaternion); }
    return f;
  }
  // Where a touching part is in the body's frame.
  eff(who) { const [bone, o] = EFF[who], f = this.frame(bone, this.fr2); return this.vA.set(o[0], o[1], o[2]).applyQuaternion(f.q).add(f.p); }

  // Two-bone IK: put the end bone (F) at target, with the joint U under root and L between.
  solve(root, U, L, F, target, out, bend) {
    const B = this.B, fr = this.frame(root), inv = this.qa.copy(fr.q).invert();
    const d = this.vA.copy(target).sub(fr.p).applyQuaternion(inv).sub(B[U].position);
    const A = B[L].position.length(), Cc = B[F].position.length();
    const l = clamp(d.length(), 0.2, (A + Cc) * 0.998); d.normalize();
    const knee = PI - acos(clamp((A * A + Cc * Cc - l * l) / (2 * A * Cc), -1, 1));
    const lift = acos(clamp((A * A + l * l - Cc * Cc) / (2 * A * l), -1, 1));
    const y = this.vB.copy(d).negate(), x = this.vC.set(cos(out), 0, -sin(out)); x.addScaledVector(y, -x.dot(y)).normalize();
    const z = this.vD.crossVectors(x, y);
    this.mat.makeBasis(x, y, z);
    B[U].quaternion.setFromRotationMatrix(this.mat).multiply(this.qb.setFromAxisAngle(X, -lift));
    B[L].quaternion.setFromAxisAngle(X, bend * knee);
  }

  // The solver takes the bones as straight; the real bones have small sideways offsets, so the end is a few cm short.
  // Re-solve a few times with the miss added to the target until it lands.
  limb(root, U, L, F, arr, out, bend) {
    const goal = this.goal.set(arr[0], arr[1], arr[2]), want = this.want.copy(goal), e = this.ee;
    for (let i = 0; i < 5; i++) {
      this.solve(root, U, L, F, want, out, bend);
      e.copy(this.frame(F, this.fr2).p);
      want.add(this.tmp.copy(goal).sub(e));
    }
  }

  // Pose the whole body at time t of trick d. Writes the bones directly.
  pose(t, d = this.def) {
    const B = this.B, tr = d.tracks, E = this.E;
    const hp = tr.hip.at(t); B.hips.position.set(hp[0], hp[1], hp[2]);
    B.hips.quaternion.setFromEuler(E.set(...tr.tilt.at(t)));
    B.spine.quaternion.setFromEuler(E.set(...tr.spine.at(t)));
    B.chest.quaternion.setFromEuler(E.set(...tr.chest.at(t)));
    B.neck.quaternion.identity();
    B.head.quaternion.setFromEuler(E.set(...tr.head.at(t)));
    for (const S of ['L', 'R']) {
      this.limb('chest', 'arm' + S, 'fore' + S, 'hand' + S, tr['h' + S].at(t), PI, 1); // elbows back (out = PI)
      B['hand' + S].quaternion.identity();
      this.limb('hips', 'leg' + S, 'shin' + S, 'foot' + S, tr['f' + S].at(t), 0, 1);
      B['foot' + S].quaternion.copy(this.frame('shin' + S, this.fr2).q).invert(); // boot level
    }
  }

  // Ball centre and orientation (body frame) at time t, after pose(t) for the same trick.
  ballAt(t) {
    const d = this.def, Ev = d.E;
    let i = 0; while (i + 1 < Ev.length && Ev[i + 1].t <= t) i++;
    const e = Ev[i], s = t - e.t;
    let dir;
    if (e.hold || i === Ev.length - 1) {
      this.ballPos.copy(this.eff(e.who)).add(this.tmp.set(e.off[0], e.off[1], e.off[2]));
      dir = this.tmp2.set(...(e.dir ?? [0, 0.3, 1])).normalize();
    } else {
      this.ballPos.copy(e.P).addScaledVector(e.v, s).addScaledVector(Y, -0.5 * this.g * s * s);
      dir = this.tmp2.copy(e.v).addScaledVector(Y, -this.g * s).normalize();
    }
    this.ballQuat.setFromUnitVectors(Y, dir);
    if (e.spin) { const a = e.spin.rate * s; if (e.spin.axis === 'long') this.ballQuat.multiply(this.qa.setFromAxisAngle(Y, a)); else this.ballQuat.premultiply(this.qb.setFromAxisAngle(X, a)); }
    return this.ballPos;
  }

  // Called by the showroom each frame, after the animator. Blends the trick pose over the animator's by w (0 to 1).
  apply(w) {
    const B = this.B;
    BONES.forEach((n, i) => this.base[i].copy(B[n].quaternion)); this.basePos.copy(B.hips.position);
    this.pose(this.t);
    this.ballAt(this.t);
    BONES.forEach((n, i) => this.trick[i].copy(B[n].quaternion)); this.trickPos.copy(B.hips.position);
    BONES.forEach((n, i) => B[n].quaternion.copy(this.base[i]).slerp(this.trick[i], w));
    B.hips.position.lerpVectors(this.basePos, this.trickPos, w);
  }

  // Numeric check for the loop: reach error at each touch, ball jump across each touch, closest the ball
  // comes to the body's centre line in the air.
  analyse() {
    const rows = [], was = this.frozen;
    this.frozen = true;
    this.defs.forEach((d, di) => {
      let reach = 0, jump = 0, clear = Infinity, at = 0, top = 0; const a = new T.Vector3(), b = new T.Vector3(), goal = new T.Vector3();
      this.def = d;
      d.E.forEach((e, i) => {
        this.pose(e.t);
        // Hands and feet have a track to reach; the knee touch does not.
        if (/^[hf][LR]$/.test(e.who)) { const f = this.frame(EFF[e.who][0], this.fr2); reach = Math.max(reach, f.p.distanceTo(goal.fromArray(d.tracks[e.who].at(e.t)))); }
        this.ballAt(e.t - 1e-3); a.copy(this.ballPos);
        this.ballAt(e.t + 1e-3); b.copy(this.ballPos);
        jump = Math.max(jump, a.distanceTo(b));
        if (!e.hold && i < d.E.length - 1) {
          const T0 = d.E[i + 1].t - e.t;
          for (let s = 0.02; s < T0; s += 0.02) {
            this.pose(e.t + s); this.ballAt(e.t + s); const p = this.ballPos;
            top = Math.max(top, p.y);
            const hx = this.B.hips.position.x, hz = this.B.hips.position.z;
            if (p.y > 0.15 && p.y < 1.85) { const dd = hypot(p.x - hx, p.z - hz) - this.R; if (dd < clear) { clear = dd; at = e.t + s; } }
          }
        }
      });
      rows.push({ n: di + 1, name: NAMES[di], touches: d.E.length, reachMm: +(reach * 1000).toFixed(1), jumpMm: +(jump * 1000).toFixed(1), clearMm: +(clear * 1000).toFixed(0), clearAt: +at.toFixed(2), topM: +top.toFixed(2) });
    });
    this.frozen = was; this.def = this.defs[this.order[this.pos]];
    return rows;
  }
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export { NAMES, DEFS };

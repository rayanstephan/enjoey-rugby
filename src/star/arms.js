// Arms that hold a rugby ball: the ways to hold it, and the sums that put wrists, elbows and palms where they belong.
// Places are metres on the chest of a 1.8 m body: x his left, y up, z ahead. Used by skills.js (the title page) and rugby.js (matches).
import * as T from '../../vendor/three.js';
import { FIST, FLAT, RELAXED, inside, seat } from './grip.js';

const { min, max, sin, cos, PI, acos } = Math, clamp = (v, a, b) => min(b, max(a, v)), V = (x, y, z) => new T.Vector3(x, y, z), X = V(1, 0, 0);

// --- ways to hold the ball. c: its middle, a: its long axis; L, R: wrist, the way the fingers point, the way the palm faces, and how
// much the hand is on the job (0: it moves as recorded).
export const hand = (p, f, n, w = 1) => ({ p: V(...p), f: V(...f).normalize(), n: V(...n).normalize(), w });
export const FREE = { L: hand([0.3, -0.2, 0.1], [0, -1, 0.2], [-1, 0, 0], 0), R: hand([-0.3, -0.2, 0.1], [0, -1, 0.2], [1, 0, 0], 0) };
export const both = (c, a = [0, 0.45, 0.9], open = 0) => ({ c: V(...c), a: V(...a).normalize(),
  L: hand([c[0] + 0.135 + open, c[1] - 0.075, c[2] - 0.045], [-0.3, 0.62, 0.72], [-0.92, 0.3, -0.25]), R: hand([c[0] - 0.135 - open, c[1] - 0.075, c[2] - 0.045], [0.3, 0.62, 0.72], [0.92, 0.3, -0.25]) });
export const HOLD = both([0, 0.02, 0.33]), LOW = both([0.02, -0.1, 0.33]);
export const TUCK = { c: V(-0.272, -0.035, 0.1), a: V(0.16, 0.3, 0.94).normalize(), L: { ...FREE.L }, R: hand([-0.325, -0.07, 0.235], [0.62, 0.62, 0.45], [0.45, 0.35, -0.82]) };

export class Arms {
  constructor(mesh) { this.m = mesh; this.v = Array.from({ length: 16 }, () => V(0, 0, 0)); this.q = Array.from({ length: 8 }, () => new T.Quaternion()); this.mat = new T.Matrix4(); }
  // The place on the chest, in the world.
  place(p, out) { return this.m.bones.chest.localToWorld(out.copy(p)); }
  way(d, out) { return out.copy(d).transformDirection(this.m.bones.chest.matrixWorld); }

  // Which way the elbow points, as a direction square to the line from shoulder to wrist. Down and out by preference; but the
  // upper arm and forearm must pass round the chest, not through it, so other ways are tried and the best one is moved to gently.
  elbow(S, side, o, d, l, A, C, pole, w) {
    const M = this.inv2 ??= new T.Matrix4(), chest = this.m.bones.chest, E = (this.el ??= { L: null, R: null }), a = this.e1 ??= V(0, 0, 0), b = this.e2 ??= V(0, 0, 0), q = this.e3 ??= V(0, 0, 0), g = this.e4 ??= V(0, 0, 0); M.copy(chest.matrixWorld).invert();
    this.way(q.set(side * 0.55, -0.8, -0.2), q); const k = clamp((A * A + l * l - C * C) / (2 * A * l), -1, 1), up = A * k, out = A * Math.sqrt(1 - k * k);
    a.set(0, 1, 0).applyQuaternion(chest.getWorldQuaternion(this.q[7])); a.addScaledVector(d, -a.dot(d)); if (a.lengthSq() < 1e-4) a.set(0, 0, 1).addScaledVector(d, -d.z); a.normalize(); b.crossVectors(d, a);
    let best = 0, cost = 1e9; const near = E[S];
    for (let i = 0; i < 24; i++) {
      const an = (i / 24) * 2 * PI; pole.copy(a).multiplyScalar(cos(an)).addScaledVector(b, sin(an)); let c = 1 - pole.dot(q); if (near !== null) { const f = Math.abs(((an - near + 3 * PI) % (2 * PI)) - PI); c += 0.25 * f; }
      for (const t of [0.45, 0.7, 1, 1.3, 1.6]) { // points down the upper arm (to 1) and the forearm (from 1)
        if (t <= 1) g.copy(d).multiplyScalar(up * t).addScaledVector(pole, out * t); else g.copy(d).multiplyScalar(up + (l - up) * (t - 1)).addScaledVector(pole, out * (2 - t));
        g.add(o); if (this.keep) c += 5 * inside(this.keep, g, 0.043 * this.m.size); g.applyMatrix4(M); const y = g.y; if (y > 0.12 || y < -0.5) continue; const r = Math.hypot(g.x / 0.215, (g.z - 0.01) / (g.z > 0 ? 0.185 : 0.15)); if (r < 1) c += (1 - r) * 9 * (t < 0.6 ? 0.5 : 1);
      }
      if (c < cost) { cost = c; best = an; }
    }
    if (near === null || w < 0.05) E[S] = best; else { const f = ((best - near + 3 * PI) % (2 * PI)) - PI; E[S] = near + f * 0.22; }
    pole.copy(a).multiplyScalar(cos(E[S])).addScaledVector(b, sin(E[S])).normalize();
    // Reaching across the body brings the shoulder forward with it.
  }

  // How the fingers of a hand are: curl (one over the radius they follow), thumb out 0 to 1. Changes flow.
  fingers(dt, S, curl, thumb, fast = 16) { const g = this.m.grasp?.[S]; if (!g) return; const k = 1 - Math.exp(-dt * fast); g.x += (curl - g.x) * k; g.y += (thumb - g.y) * k; }
  // A free arm swings past shirt and shorts, not through them: when wrist or fingers come inside, the arm opens a little.
  clear(S) {
    const B = this.m.bones, side = S === 'L' ? 1 : -1, z = this.m.size, p = this.c1 ??= V(0, 0, 0), ax = this.c2 ??= V(0, 0, 0); let deep = 0;
    for (const y of [0.09, 0, -0.07, -0.14]) for (const [bone, cy, cz, rx, rz, lo, hi] of [['hips', 0.02, 0.01, 0.235, 0.2, -0.26, 0.2], ['chest', -0.12, 0.02, 0.235, 0.205, -0.3, 0.12]]) {
      p.set(0, y, 0); B['hand' + S].localToWorld(p); B[bone].worldToLocal(p); if (p.y < lo || p.y > hi) continue; const r = Math.hypot(p.x / rx, (p.z - cz) / rz); if (r < 1) deep = max(deep, (1 - r) * 0.22 * (p.x * side < 0 ? 1.8 : 1)); }
    const a = (this.wide ??= { L: 0, R: 0 }); a[S] += (min(0.55, deep / 0.45) - a[S]) * 0.3; if (a[S] < 0.004) return;
    ax.set(0, 0, 1).applyQuaternion(B.chest.getWorldQuaternion(this.q[7])); const arm = B['arm' + S], q = this.q[6]; arm.parent.getWorldQuaternion(q).invert(); ax.applyQuaternion(q); arm.quaternion.premultiply(q.setFromAxisAngle(ax, side * a[S])); arm.updateMatrixWorld(true);
  }

  // Two bones and an elbow: puts wrist and palm where they belong, and mixes that with the recorded arm by w. ball: { c, a, k } to
  // seat the palm on (grip.js), on: how firmly, 0 to 1. Returns the curl for the fingers.
  reach(S, h, j, k, w, ball = null, on = 1) {
    let curl = RELAXED; this.keep = ball;
    const B = this.m.bones, side = S === 'L' ? 1 : -1, arm = B['arm' + S], fore = B['fore' + S], hnd = B['hand' + S], [, , , , , , , o, d, pole, y, z] = this.v, [, , , qa, qb, qh, inv, qf] = this.q, s = this.m.size;
    const A = fore.position.length() * s, C = hnd.position.length() * s; arm.getWorldPosition(o); this.place(d.lerpVectors(h.p, j.p, k), d); const ff = this.way((this.f0 ??= V(0, 0, 0)).lerpVectors(h.f, j.f, k).normalize(), this.f0), nn = this.way((this.n0 ??= V(0, 0, 0)).lerpVectors(h.n, j.n, k).normalize(), this.n0);
    if (ball && on > 0) { const p2 = (this.p2 ??= V(0, 0, 0)).copy(d), f2 = (this.f2 ??= V(0, 0, 0)).copy(ff), n2 = (this.n2 ??= V(0, 0, 0)).copy(nn); const away = p2.clone().addScaledVector(ff, 0.056 * s).addScaledVector(nn, 0.03 * s).distanceTo(ball.c) / ball.k; on *= 1 - clamp((away - 0.19) / 0.07, 0, 1); const c2 = seat(ball, p2, f2, n2, s); d.lerp(p2, on); ff.lerp(f2, on).normalize(); nn.lerp(n2, on).normalize(); curl += (c2 - curl) * on; }
    d.sub(o); const l = clamp(d.length(), 0.12, (A + C) * 0.995); d.normalize();
this.elbow(S, side, o, d, l, A, C, pole, w);
    const lift = acos(clamp((A * A + l * l - C * C) / (2 * A * l), -1, 1)), bend = PI - acos(clamp((A * A + C * C - l * l) / (2 * A * C), -1, 1));
    y.copy(d).multiplyScalar(cos(lift)).addScaledVector(pole, sin(lift)).normalize(); // along the upper arm
    z.copy(d).addScaledVector(y, -d.dot(y)).normalize(); y.negate(); const x = o.crossVectors(y, z); this.mat.makeBasis(x, y, z); qa.setFromRotationMatrix(this.mat);
    arm.parent.getWorldQuaternion(inv).invert(); qb.copy(inv).multiply(qa); arm.quaternion.slerp(qb, w); // upper arm
    qf.setFromAxisAngle(X, -bend); qa.multiply(qf); fore.quaternion.slerp(qf, w);
    // The hand: fingers along f, palm towards n.
    const f = d.copy(ff), n = pole.copy(nn); y.copy(f).negate(); n.addScaledVector(f, -n.dot(f)).normalize(); x.copy(n).multiplyScalar(-side); z.crossVectors(x, y); this.mat.makeBasis(x, y, z); qh.setFromRotationMatrix(this.mat);
    qf.copy(qa).invert().multiply(qh); hnd.quaternion.slerp(qf, w); return curl;
  }
}

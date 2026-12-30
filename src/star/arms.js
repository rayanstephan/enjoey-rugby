// Arms that hold a rugby ball: the ways to hold it, and the sums that put wrists, elbows and palms where they belong.
// Places are metres on the chest of a 1.8 m body: x his left, y up, z ahead. Used by skills.js (the title page) and rugby.js (matches).
import * as T from '../../vendor/three.js';
import { DEEP, FIST, FLAT, RELAXED, inside, seat } from './grip.js';

import { BALL_RAD } from '../render/ball.js';
import { BALL } from '../sim/movement.js';

const { min, max, sin, cos, PI, acos } = Math, clamp = (v, a, b) => min(b, max(a, v)), V = (x, y, z) => new T.Vector3(x, y, z), X = V(1, 0, 0), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// --- ways to hold the ball. c: its middle, a: its long axis; L, R: wrist, the way the fingers point, the way the palm faces, and how
// much the hand is on the job (0: it moves as recorded).
export const hand = (p, f, n, w = 1) => ({ p: V(...p), f: V(...f).normalize(), n: V(...n).normalize(), w });
export const FREE = { L: hand([0.3, -0.2, 0.1], [0, -1, 0.2], [-1, 0, 0], 0), R: hand([-0.3, -0.2, 0.1], [0, -1, 0.2], [1, 0, 0], 0) };
export const both = (c, a = [0, 0.45, 0.9], open = 0) => ({ c: V(...c), a: V(...a).normalize(),
  L: hand([c[0] + 0.135 + open, c[1] - 0.075, c[2] - 0.045], [-0.3, 0.62, 0.72], [-0.92, 0.3, -0.25]), R: hand([c[0] - 0.135 - open, c[1] - 0.075, c[2] - 0.045], [0.3, 0.62, 0.72], [0.92, 0.3, -0.25]) });
export const HOLD = both(BALL.carry.ready), LOW = both([0.02, -0.1, 0.33]);
// Tucked: the forearm runs along the outside of the ball and the hand closes over its front end.
export const TUCK = { c: V(-BALL.carry.tuck[0], BALL.carry.tuck[1], BALL.carry.tuck[2]), a: V(0.24, 0.24, 0.94).normalize(), L: { ...FREE.L }, R: hand([-0.325, -0.112, 0.215], [0.42, 0.3, 0.86], [0.78, 0.5, -0.4]) };
// How far a wrist goes, in radians: towards the palm, back, and to either side.
const IN = 0.66, BACK = 0.8, ASIDE = 0.36;

export class Arms {
  constructor(mesh) { this.m = mesh; this.v = Array.from({ length: 16 }, () => V(0, 0, 0)); this.q = Array.from({ length: 8 }, () => new T.Quaternion()); this.mat = new T.Matrix4(); }
  // A giant (Big Back Mode) carries the ball on the open palm of one hand: between two such hands it could not be seen.
  get giant() { return this.m.scale > 1.42; }
  // The hand that lies under a ball at c, a place on the chest. k: the ball's size.
  under(S, c, k, h) {
    const x = S === 'L' ? 1 : -1; h.f.set(-0.12 * x, 0.2, 0.97).normalize(); h.n.set(-0.22 * x, 0.95, -0.17); h.n.addScaledVector(h.f, -h.n.dot(h.f)).normalize();
    h.p.copy(c).addScaledVector(h.f, -0.088).addScaledVector(h.n, -(DEEP + (BALL_RAD * k * 0.97) / this.m.size)); h.w = 1; return h;
  }
  // The place on the chest, in the world.
  // On a man with a thicker body than usual (stout, body.js) places ahead of him and at his sides are that much further out; spot() is the way back.
  place(p, out) { out.copy(p); const t = this.m.stout; if (t?.front) { out.z += t.front * ss(0.02, 0.18, p.z); out.x += Math.sign(p.x) * t.side * ss(0.15, 0.24, Math.abs(p.x)); } return this.m.bones.chest.localToWorld(out); }
  spot(world, out) { this.m.bones.chest.worldToLocal(out.copy(world)); const t = this.m.stout; if (t?.front) { out.z -= t.front * ss(0.02, 0.18 + t.front, out.z); out.x -= Math.sign(out.x) * t.side * ss(0.15, 0.24 + t.side, Math.abs(out.x)); } return out; }
  way(d, out) { return out.copy(d).transformDirection(this.m.bones.chest.matrixWorld); }

  // Which way the elbow points, as a direction square to the line from shoulder to wrist. Down and out by preference; but the
  // upper arm and forearm must pass round the chest, not through it, so other ways are tried and the best one is moved to gently.
  elbow(S, side, o, d, l, A, C, pole, w) {
    const M = this.inv2 ??= new T.Matrix4(), chest = this.m.bones.chest, E = (this.el ??= { L: null, R: null }), a = this.e1 ??= V(0, 0, 0), b = this.e2 ??= V(0, 0, 0), q = this.e3 ??= V(0, 0, 0), g = this.e4 ??= V(0, 0, 0), { side: ts = 0, front: tf = 0, back: tb = 0 } = this.m.stout ?? {}; M.copy(chest.matrixWorld).invert();
    { const b2 = this.back ?? 0, h2 = this.high ?? 0; this.way(q.set(side * (0.55 - 0.3 * b2 - 0.35 * h2), -0.8 + 0.42 * b2 - 0.2 * h2, -0.2 - 0.7 * b2 + 0.2 * h2), q).normalize(); } /* with the ball tucked the elbow goes back */ const k = clamp((A * A + l * l - C * C) / (2 * A * l), -1, 1), up = A * k, out = A * Math.sqrt(1 - k * k);
    a.set(0, 1, 0).applyQuaternion(chest.getWorldQuaternion(this.q[7])); a.addScaledVector(d, -a.dot(d)); if (a.lengthSq() < 1e-4) a.set(0, 0, 1).addScaledVector(d, -d.z); a.normalize(); b.crossVectors(d, a);
    let best = 0, cost = 1e9; const near = E[S];
    for (let i = 0; i < 24; i++) {
      const an = (i / 24) * 2 * PI; pole.copy(a).multiplyScalar(cos(an)).addScaledVector(b, sin(an)); let c = 1 - pole.dot(q); if (near !== null) { const f = Math.abs(((an - near + 3 * PI) % (2 * PI)) - PI); c += 0.25 * f; }
      for (const t of [0.45, 0.7, 1, 1.3, 1.6]) { // points down the upper arm (to 1) and the forearm (from 1)
        if (t <= 1) g.copy(d).multiplyScalar(up * t).addScaledVector(pole, out * t); else g.copy(d).multiplyScalar(up + (l - up) * (t - 1)).addScaledVector(pole, out * (2 - t));
        g.add(o); if (this.keep) c += 5 * inside(this.keep, g, 0.043 * this.m.size); g.applyMatrix4(M); const y = g.y; if (y > 0.12 || y < -0.5) continue; const r = Math.hypot(g.x / (0.215 + ts), (g.z - 0.01) / (g.z > 0 ? 0.185 + tf : 0.15 + tb)); if (r < 1) c += (1 - r) * 9 * (t < 0.6 ? 0.5 : 1);
      }
      if (c < cost) { cost = c; best = an; }
    }
    if (near === null || w < 0.05) E[S] = best; else { const f = ((best - near + 3 * PI) % (2 * PI)) - PI; E[S] = near + f * 0.22; }
    pole.copy(a).multiplyScalar(cos(E[S])).addScaledVector(b, sin(E[S])).normalize();
    // Reaching across the body brings the shoulder forward with it.
  }

  // Keeps the bend of a wrist to what a wrist can do. A free hand turns back towards the line of the forearm; a hand on the ball also slides
  // round it, so that the palm stays on the leather. d: comes in as the direction from shoulder to wrist, goes out as the whole way there.
  wrist(o, d, l, A, C, pole, want, f, n, ball, on, s) {
    const e = this.w1 ??= V(0, 0, 0), t = this.w2 ??= V(0, 0, 0), p2 = this.w3 ??= V(0, 0, 0), f2 = this.w4 ??= V(0, 0, 0), n2 = this.w5 ??= V(0, 0, 0);
    for (let i = 0; i < 6; i++) {
      n.addScaledVector(f, -n.dot(f)).normalize(); d.copy(want).sub(o); l = clamp(d.length(), 0.12, (A + C) * 0.995); d.normalize(); t.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); const k = clamp((A * A + l * l - C * C) / (2 * A * l), -1, 1);
      e.copy(d).multiplyScalar(l - A * k).addScaledVector(t, -A * Math.sqrt(1 - k * k)).normalize(); t.crossVectors(f, n); // the forearm; across the hand
      const flex = Math.atan2(-e.dot(n), e.dot(f)), dev = Math.asin(clamp(e.dot(t), -1, 1)), a = flex > IN ? flex - IN : flex < -BACK ? flex + BACK : 0, b = dev > ASIDE ? dev - ASIDE : dev < -ASIDE ? dev + ASIDE : 0; if (Math.abs(a) + Math.abs(b) < 0.02) break;
      f2.copy(f); f.multiplyScalar(cos(a)).addScaledVector(n, -sin(a)); n.multiplyScalar(cos(a)).addScaledVector(f2, sin(a)); f.multiplyScalar(cos(b)).addScaledVector(t, sin(b)).normalize();
      if (ball) { p2.copy(want).addScaledVector(f2, -a * 0.1 * ball.k); f2.copy(f); n2.copy(n); seat(ball, p2, f2, n2, s); want.lerp(p2, on); f.lerp(f2, on).normalize(); n.lerp(n2, on).normalize(); }
    }
    d.copy(want).sub(o);
  }

  // How the fingers of a hand are: curl (one over the radius they follow), thumb out 0 to 1. Changes flow.
  fingers(dt, S, curl, thumb, fast = 16) { const g = this.m.grasp?.[S]; if (!g) return; const k = 1 - Math.exp(-dt * fast); g.x += (curl - g.x) * k; g.y += (thumb - g.y) * k; }
  // A free arm swings past shirt and shorts, not through them: when forearm, wrist or fingers come inside, the arm opens a little.
  clear(S) {
    const B = this.m.bones, side = S === 'L' ? 1 : -1, z = this.m.size, { side: ts = 0, front: tf = 0 } = this.m.stout ?? {}, p = this.c1 ??= V(0, 0, 0), ax = this.c2 ??= V(0, 0, 0); let deep = 0;
    const L = B['hand' + S].position.length(); for (const y of [[-0.3 * L, 'fore'], [-0.55 * L, 'fore'], [-0.8 * L, 'fore'], [0, 'hand'], [-0.07, 'hand'], [-0.14, 'hand']]) for (const [bone, cy, cz, rx, rz, lo, hi] of [['hips', 0.02, 0.01, 0.235 + ts, 0.2, -0.26, 0.2], ['chest', -0.12, 0.02, 0.235 + ts, 0.205 + tf, -0.3, 0.12]]) {
      p.set(0, y[0], 0); B[y[1] + S].localToWorld(p); B[bone].worldToLocal(p); if (p.y < lo || p.y > hi) continue; const r = Math.hypot(p.x / rx, (p.z - cz) / rz); if (r < 1) deep = max(deep, (1 - r) * 0.22 * (p.x * side < 0 ? 1.8 : 1)); }
    const a = (this.wide ??= { L: 0, R: 0 }); a[S] += (min(0.8, deep / 0.25) - a[S]) * 0.4; if (a[S] < 0.004) return;
    ax.set(0, 0, 1).applyQuaternion(B.chest.getWorldQuaternion(this.q[7])); const arm = B['arm' + S], q = this.q[6]; arm.parent.getWorldQuaternion(q).invert(); ax.applyQuaternion(q); arm.quaternion.premultiply(q.setFromAxisAngle(ax, side * a[S])); arm.updateMatrixWorld(true);
  }

  // The same limit for a hand that nothing holds: recordings and hand-made poses can fold it further than a wrist goes.
  limit(S) {
    if (this.el) this.el[S] = null; // the next reach chooses its elbow afresh
    const h = this.m.bones['hand' + S], side = S === 'L' ? 1 : -1, q = h.quaternion, f = (this.l1 ??= V(0, 0, 0)).set(0, -1, 0).applyQuaternion(q), n = (this.l2 ??= V(0, 0, 0)).set(-side, 0, 0).applyQuaternion(q), t = (this.l3 ??= V(0, 0, 0)).crossVectors(f, n), g = this.l4 ??= V(0, 0, 0);
    const flex = Math.atan2(n.y, -f.y), dev = Math.asin(clamp(-t.y, -1, 1)), a = flex > IN ? flex - IN : flex < -BACK ? flex + BACK : 0, b = dev > ASIDE ? dev - ASIDE : dev < -ASIDE ? dev + ASIDE : 0; if (Math.abs(a) + Math.abs(b) < 0.01) return;
    g.copy(f); f.multiplyScalar(cos(a)).addScaledVector(n, -sin(a)); n.multiplyScalar(cos(a)).addScaledVector(g, sin(a)); f.multiplyScalar(cos(b)).addScaledVector(t, sin(b)).normalize(); n.addScaledVector(f, -n.dot(f)).normalize();
    f.negate(); n.multiplyScalar(-side); this.mat.makeBasis(n, f, t.crossVectors(n, f)); q.setFromRotationMatrix(this.mat); h.updateMatrixWorld(true);
  }

  // Two bones and an elbow: puts wrist and palm where they belong, and mixes that with the recorded arm by w. ball: { c, a, k } to
  // seat the palm on (grip.js), on: how firmly, 0 to 1. Returns the curl for the fingers.
  reach(S, h, j, k, w, ball = null, on = 1) {
    let curl = RELAXED; this.keep = ball;
    const B = this.m.bones, side = S === 'L' ? 1 : -1, arm = B['arm' + S], fore = B['fore' + S], hnd = B['hand' + S], [, , , , , , , o, d, pole, y, z] = this.v, [, , , qa, qb, qh, inv, qf] = this.q, s = this.m.size;
    const A = fore.position.length() * s, C = hnd.position.length() * s; arm.getWorldPosition(o); d.lerpVectors(h.p, j.p, k); this.back = ball ? clamp((d.x * side - 0.24) / 0.07, 0, 1) * clamp((0.32 - d.z) / 0.1, 0, 1) : 0; this.high = clamp((d.y - 0.1) / 0.12, 0, 1); this.place(d, d); const ff = this.way((this.f0 ??= V(0, 0, 0)).lerpVectors(h.f, j.f, k).normalize(), this.f0), nn = this.way((this.n0 ??= V(0, 0, 0)).lerpVectors(h.n, j.n, k).normalize(), this.n0);
    if (ball && on > 0) { const p2 = (this.p2 ??= V(0, 0, 0)).copy(d), f2 = (this.f2 ??= V(0, 0, 0)).copy(ff), n2 = (this.n2 ??= V(0, 0, 0)).copy(nn); const away = p2.clone().addScaledVector(ff, 0.056 * s).addScaledVector(nn, 0.03 * s).distanceTo(ball.c) / ball.k; on *= 1 - clamp((away - 0.19) / 0.07, 0, 1); const c2 = seat(ball, p2, f2, n2, s); d.lerp(p2, on); ff.lerp(f2, on).normalize(); nn.lerp(n2, on).normalize(); curl += (c2 - curl) * on; }
    const want = (this.g1 ??= V(0, 0, 0)).copy(d); d.sub(o); let l = clamp(d.length(), 0.12, (A + C) * 0.995); d.normalize();
    this.elbow(S, side, o, d, l, A, C, pole, w); this.wrist(o, d, l, A, C, pole, want, ff, nn, ball && on > 0.02 ? ball : null, on, s); l = clamp(d.length(), 0.12, (A + C) * 0.995); d.normalize(); pole.addScaledVector(d, -pole.dot(d)).normalize();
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

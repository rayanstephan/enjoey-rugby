// What Joey does on the title page: a routine of about 21 seconds that repeats. He tosses the ball end over end, runs at the
// camera and sidesteps, fends, throws a dummy, puts one up high and takes it, kicks downfield, and catches the next ball.
//
// Body and legs come from recordings of real people (motion.js, through anim.js). On top of that the arms are solved so
// that the hands sit on the ball, in places given on his chest, so they move with every breath and stride. In the air the
// ball only obeys gravity, from the hand it left to the hand that catches it.
// Places are metres on the chest of a 1.8 m body: x his left, y up, z ahead.
import * as T from '../../vendor/three.js';

const { min, max, sin, cos, PI, acos, atan2, hypot, exp } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new T.Vector3(x, y, z), Y = V(0, 1, 0), X = V(1, 0, 0), G = 9.81;
export const LENGTH = 21;

// --- ways to hold the ball. c: its middle, a: its long axis; L, R: wrist, the way the fingers point, the way the palm faces, and how
// much the hand is on the job (0: it moves as recorded).
const hand = (p, f, n, w = 1) => ({ p: V(...p), f: V(...f).normalize(), n: V(...n).normalize(), w });
const FREE = { L: hand([0.3, -0.2, 0.1], [0, -1, 0.2], [-1, 0, 0], 0), R: hand([-0.3, -0.2, 0.1], [0, -1, 0.2], [1, 0, 0], 0) };
const both = (c, a = [0, 0.45, 0.9], open = 0) => ({ c: V(...c), a: V(...a).normalize(),
  L: hand([c[0] + 0.135 + open, c[1] - 0.075, c[2] - 0.045], [-0.3, 0.62, 0.72], [-0.92, 0.3, -0.25]), R: hand([c[0] - 0.135 - open, c[1] - 0.075, c[2] - 0.045], [0.3, 0.62, 0.72], [0.92, 0.3, -0.25]) });
const HOLD = both([0, 0.02, 0.33]), LOW = both([0.02, -0.1, 0.33]);
const TUCK = { c: V(-0.245, 0.02, 0.135), a: V(0.12, 0.42, 0.9).normalize(), L: { ...FREE.L }, R: hand([-0.262, -0.02, 0.225], [0.2, 0.75, 0.62], [0.35, 0.25, -0.9]) };
const FEND = { ...TUCK, L: hand([0.27, 0.27, 0.5], [0.1, 0.92, 0.38], [-0.05, -0.25, 1]) };
const PALM = { c: V(-0.27, 0.06, 0.36), a: V(0.2, 0.95, 0.2).normalize(), L: hand([0.24, -0.02, 0.2], [-0.4, 0.2, 0.9], [-0.8, 0.5, 0]), R: hand([-0.27, -0.06, 0.27], [0.1, 0.15, 1], [0, 1, 0.1]) };
const up = (p, y, z = 0) => ({ ...p, c: p.c.clone().add(V(0, y, z)), L: { ...p.L, p: p.L.p.clone().add(V(0, y, z)) }, R: { ...p.R, p: p.R.p.clone().add(V(0, y, z)) } });
const HIGH = both([0.02, 0.5, 0.3], [0.1, 1, 0.15], 0.035), REACH = both([0.02, 0.47, 0.28], [0.1, 1, 0.15], 0.07);
const wide = (p, w) => ({ ...p, L: { ...p.L, p: p.L.p.clone().add(V(w, 0, 0)) }, R: { ...p.R, p: p.R.p.clone().add(V(-w, 0, 0)) } });
const THROWN = { ...both([-0.38, 0.06, 0.36], [0.75, 0.2, 0.6]) }, THROWN2 = { ...both([0.36, 0.05, 0.38], [-0.75, 0.2, 0.6]) };

// When he holds it how. Between two lines the hands travel smoothly from one to the other.
const KEYS = [
  [0, HOLD], [0.75, HOLD], [1.0, LOW], [1.16, up(HOLD, 0.08)], [1.3, wide(HOLD, 0.05)], [1.64, wide(HOLD, 0.045)], [1.78, HOLD], [2.05, LOW], // toss
  [2.5, HOLD], [2.75, LOW], [2.92, up(HOLD, 0.1)], [3.08, wide(HOLD, 0.05)], [3.62, wide(HOLD, 0.045)], [3.76, HOLD], [3.95, LOW], // a higher one
  [4.4, HOLD], [5.0, TUCK], [7.75, TUCK], [8.05, FEND], [8.75, FEND], [9.1, TUCK], [9.9, TUCK], [10.4, HOLD], // the run
  [10.75, both([0.2, -0.02, 0.3], [-0.4, 0.3, 0.85])], [10.98, THROWN], [11.16, THROWN], [11.5, HOLD], [11.72, both([-0.18, -0.02, 0.3], [0.4, 0.3, 0.85])], [11.95, THROWN2], [12.08, THROWN2], [12.45, HOLD], // two dummies
  [12.9, PALM], [13.15, up(PALM, -0.1)], [13.36, up(PALM, 0.26, 0.04)], [13.6, { ...REACH, L: { ...REACH.L, p: V(0.24, 0.2, 0.3) }, R: { ...REACH.R, p: V(-0.24, 0.2, 0.3) } }], [14.12, REACH], [14.36, HIGH], [14.8, HOLD], // one hand, up high, and taken overhead
  [15.45, both([-0.05, 0.0, 0.36], [0, 0.85, 0.5])], [15.72, both([-0.08, -0.06, 0.42], [0, 0.85, 0.5])], [15.95, { ...HOLD, L: FREE.L, R: FREE.R }], [18.3, { ...HOLD, L: FREE.L, R: FREE.R }], // the kick
  [18.95, wide(HOLD, 0.06)], [19.3, wide(HOLD, 0.03)], [19.42, both([0, 0, 0.29])], [19.7, HOLD], [LENGTH, HOLD],
];
// The ball on its own: from one moment to the next, how often it turns over, and about what (its flight decides the height).
const KICK = 16.05;
const AIR = [
  { from: 1.16, to: 1.7, turns: 1, about: X }, { from: 2.92, to: 3.7, turns: 2, about: X }, { from: 13.36, to: 14.3, turns: 4, about: 'long' },
  { from: 15.74, to: KICK, turns: 0, about: X, foot: true }, { from: KICK, to: 18.0, away: V(3.2, 12.5, 21) }, { from: 18.62, to: 19.38, turns: 3, about: 'long', in: V(4.6, 0.7, 5.2) },
];

// Smooth curves through [time, value], no overshoot.
const curve = (k) => (t) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * ss(k[i - 1][0], k[i][0], t); return k[k.length - 1][1]; };
const SPEED = curve([[0, 0], [4.45, 0], [5.6, 5.7], [9.2, 5.7], [10.5, 0], [15.0, 0], [15.55, 2.6], [16.2, 2.4], [16.9, 0], [LENGTH, 0]]);
const WAY = curve([[0, 0], [6.15, 0], [6.4, 0.85], [6.72, 0.85], [7.05, -0.72], [7.4, -0.72], [7.8, 0], [LENGTH, 0]]); // where he runs: two sidesteps
const FACE = curve([[0, 0], [6.22, 0], [6.55, 0.55], [6.8, 0.55], [7.2, -0.5], [7.45, -0.5], [7.95, 0], [LENGTH, 0]]); // where he faces follows a moment later
const TWIST = curve([[0, 0], [10.5, 0], [10.78, 0.35], [11.0, -0.5], [11.16, -0.5], [11.5, 0], [11.74, -0.35], [11.97, 0.5], [12.08, 0.5], [12.45, 0], [12.9, -0.12], [13.36, 0.1], [13.8, 0], [LENGTH, 0]]);
const BOW = curve([[0, 0], [1.0, 0.1], [1.2, -0.03], [1.5, 0], [2.75, 0.13], [2.95, -0.05], [3.3, 0], [3.95, 0.06], [4.3, 0], [10.6, 0], [11, 0.16], [12, 0.16], [12.4, 0], [13.15, 0.12], [13.4, -0.08], [14.2, -0.14], [14.6, 0.05], [14.9, 0], [15.6, 0.1], [16, 0], [19.35, 0], [19.5, 0.08], [19.9, 0], [LENGTH, 0]]);
const SINK = curve([[0, 0], [1.0, 0.035], [1.18, 0], [2.75, 0.05], [2.95, 0], [10.6, 0], [11, 0.06], [12, 0.06], [12.4, 0], [13.15, 0.075], [13.4, 0], [19.35, 0], [19.5, 0.03], [19.9, 0], [LENGTH, 0]]);
// Where he looks: 1 at the ball, 0 ahead. And how much to the side when he sells the dummy.
const EYES = curve([[0, 0.25], [0.6, 0.6], [1.2, 0.85], [2.0, 0.3], [2.4, 0], [2.7, 0.6], [3.0, 1], [3.8, 0.4], [4.4, 0], [12.9, 0], [13.2, 0.7], [13.4, 1], [14.4, 1], [14.8, 0.2], [15.3, 0.5], [15.7, 1], [16.3, 0.8], [17.2, 0.5], [17.8, 0], [18.3, 0.2], [18.6, 1], [19.5, 0.8], [20.1, 0.1], [LENGTH, 0.25]]);
const SELL = curve([[0, 0], [10.6, 0], [10.85, -0.65], [11.2, -0.65], [11.55, 0], [11.75, 0.65], [12.1, 0.65], [12.5, 0], [LENGTH, 0]]);
const SMILE = curve([[0, 0.12], [3.9, 0.12], [4.6, 0], [10.4, 0], [12.3, 0.1], [12.8, 0.4], [13.2, 0.1], [14.6, 0.15], [15, 0], [16.9, 0], [17.6, 0.5], [18.3, 0.3], [LENGTH, 0.12]]);
// The camera: round him, how far, how high it looks.
const CAMERA = [curve([[0, 0.34], [4, 0.2], [6, -0.18], [9, -0.36], [11, 0.1], [13.4, 0.42], [15.4, 0.75], [17.4, 0.62], [LENGTH, 0.34]]), curve([[0, 5.0], [4.2, 4.9], [6.2, 5.7], [9.4, 5.5], [11.2, 4.8], [14, 5.3], [16, 5.7], [18, 5.1], [LENGTH, 5.0]]), curve([[0, 0.95], [6, 0.9], [13, 0.95], [14, 1.08], [15.2, 0.92], [LENGTH, 0.95]])];

const at = (t) => { let i = 1; while (i < KEYS.length - 1 && KEYS[i][0] < t) i++; return [KEYS[i - 1][1], KEYS[i][1], ss(KEYS[i - 1][0], KEYS[i][0], t)]; };

export class Skills {
  constructor(mesh, anim) {
    this.m = mesh; this.anim = anim; this.t = 0; this.ball = V(0, 0, 0); this.turn = new T.Quaternion(); this.seen = true; this.go = { x: 0, z: 0 }; this.view = { around: 0, far: 5, look: 1 };
    this.v = Array.from({ length: 12 }, () => V(0, 0, 0)); this.q = Array.from({ length: 8 }, () => new T.Quaternion()); this.mat = new T.Matrix4(); this.left = V(0, 0, 0); this.leftTurn = new T.Quaternion(); this.fly = null; this.look = [0, 0]; this.boot = V(-0.1, 0.42, 0.62); this.kick = null;
  }
  // The place on the chest, in the world.
  place(p, out) { return this.m.bones.chest.localToWorld(out.copy(p)); }
  way(d, out) { return out.copy(d).transformDirection(this.m.bones.chest.matrixWorld); }

  // rest: he just stands there with the ball (My player).
  update(dt, rest = false) {
    this.t = rest ? 0 : (this.t + dt) % LENGTH; const t = this.t, m = this.m, B = m.bones, g = m.group, speed = SPEED(t), way = WAY(t), face = FACE(t);
    g.rotation.y = rest ? this.face ?? 0 : face; const vx = sin(way) * speed, vz = cos(way) * speed; this.go.x = vx * dt; this.go.z = vz * dt;
    if (t >= KICK - 0.62 && t < KICK + 0.75) this.kick = { type: 'shot', t: t - (KICK - 0.62), hit: 0.62, dur: 1.37, power: 1 }; else this.kick = null;
    this.anim.update(dt, { speed, forward: speed * cos(way - face), side: speed * sin(way - face), lean: 0, stamina: 1, act: this.kick, left: false, idle: speed < 0.2, ready: false, lookAt: null });
    // Shoulders turn into the pass, knees give under the toss.
    const [q0, q1] = this.q, tw = TWIST(t), bow = BOW(t), sink = SINK(t);
    q0.setFromEuler(E.set(bow * 0.5, tw * 0.4, 0)); B.spine.quaternion.premultiply(q0); B.chest.quaternion.premultiply(q0.setFromEuler(E.set(bow * 0.5, tw * 0.6, 0)));
    if (sink > 0.001) this.crouch(sink);
    if (m.mood) { m.mood.w = SMILE(t) * 0.3; m.mood.x = min(m.mood.x, speed > 3 ? 0.08 : -0.03); m.mood.z = min(m.mood.z, 0.2); } // lips together
    g.updateMatrixWorld(true);
    // The ball
    const [a, b, k] = at(t), [c, ax, p1] = this.v, held = this.place(c.lerpVectors(a.c, b.c, k), p1), axis = this.way(ax.lerpVectors(a.a, b.a, k).normalize(), ax), want = q1.setFromUnitVectors(Y, axis), air = AIR.find((f) => t >= f.from && t < f.to);
    if (!air) { this.ball.copy(held); this.turn.copy(want); this.fly = null; this.seen = !(t > 18.0 && t < 18.62); this.left.copy(this.ball); this.leftTurn.copy(this.turn); }
    else {
      if (this.fly !== air) { this.fly = air; if (air.in) this.left.copy(air.in); else if (!air.away) { /* leaves from where it was held */ } else this.left.copy(this.ball); if (air.away) this.leftTurn.copy(this.turn); }
      this.seen = true; const s = t - air.from, n = air.to - air.from, u = s / n;
      if (air.away) { this.ball.copy(this.left).addScaledVector(air.away, s); this.ball.y -= 0.5 * G * s * s; this.turn.copy(this.leftTurn).premultiply(this.q[2].setFromAxisAngle(X, -s * 15)); this.seen = s < 1.6; }
      else {
        const to = air.foot ? this.toe(this.v[3], u) : held; this.ball.lerpVectors(this.left, to, u); this.ball.y += 0.5 * G * s * (n - s);
        const q = this.turn.copy(this.leftTurn).slerp(want, ss(0.2, 1, u)); if (air.about === 'long') q.multiply(this.q[2].setFromAxisAngle(Y, u * air.turns * 2 * PI)); else q.premultiply(this.q[2].setFromAxisAngle(X, -u * air.turns * 2 * PI));
      }
    }
    // Eyes, then hands
    this.watch(dt, rest ? 0 : EYES(t), SELL(t)); g.updateMatrixWorld(true);
    for (const S of ['L', 'R']) { const h = a[S], j = b[S], w = h.w + (j.w - h.w) * k; if (w > 0.003) this.reach(S, h, j, k, w); }
    this.view.around = CAMERA[0](t); this.view.far = CAMERA[1](t); this.view.look = CAMERA[2](t);
  }
  // Where boot and ball will meet; in the last moments, where the boot really is.
  toe(out, u) {
    const g = this.m.group, s = this.m.size; out.copy(this.boot).multiplyScalar(s).applyQuaternion(g.quaternion).add(g.position);
    if (u > 0.8) { const f = this.m.bones.footR.localToWorld(this.v[4].set(0, 0.05, 0.17)); out.lerp(f, ss(0.8, 1, u)); } return out;
  }
  // Both knees bend a little and the hips come straight down.
  crouch(d) {
    const B = this.m.bones, a = acos(clamp(1 - d / 0.43 * 0.5, -1, 1)); B.hips.position.y -= d;
    for (const S of ['L', 'R']) { B['leg' + S].quaternion.multiply(this.q[2].setFromAxisAngle(X, -a)); B['shin' + S].quaternion.multiply(this.q[2].setFromAxisAngle(X, 2 * a)); B['foot' + S].quaternion.multiply(this.q[2].setFromAxisAngle(X, -a)); }
  }
  watch(dt, w, sell) {
    const B = this.m.bones, v = this.v[5].copy(this.ball); B.neck.worldToLocal(v); v.sub(this.v[6].set(0, 0.17, 0.08)); const yaw = clamp(atan2(v.x, max(0.12, v.z)), -0.9, 0.9) * w + sell, tip = clamp(-atan2(v.y, max(0.15, hypot(v.x, v.z))), -0.6, 0.6) * w, e = 1 - exp(-dt * 11);
    this.look[0] += (yaw - this.look[0]) * e; this.look[1] += (tip - this.look[1]) * e;
    B.neck.quaternion.multiply(this.q[2].setFromEuler(E.set(this.look[1] * 0.4, this.look[0] * 0.4, 0))); B.head.quaternion.multiply(this.q[2].setFromEuler(E.set(this.look[1] * 0.6, this.look[0] * 0.6, 0)));
  }
  // Two bones and an elbow: puts wrist and palm where they belong, and mixes that with the recorded arm by w.
  reach(S, h, j, k, w) {
    const B = this.m.bones, side = S === 'L' ? 1 : -1, arm = B['arm' + S], fore = B['fore' + S], hnd = B['hand' + S], [, , , , , , , o, d, pole, y, z] = this.v, [, , , qa, qb, qh, inv, qf] = this.q, s = this.m.size;
    const A = fore.position.length() * s, C = hnd.position.length() * s; arm.getWorldPosition(o); this.place(d.lerpVectors(h.p, j.p, k), d).sub(o); const l = clamp(d.length(), 0.12, (A + C) * 0.995); d.normalize();
    this.way(pole.set(side * 0.55, -0.75, -0.45), pole); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const lift = acos(clamp((A * A + l * l - C * C) / (2 * A * l), -1, 1)), bend = PI - acos(clamp((A * A + C * C - l * l) / (2 * A * C), -1, 1));
    y.copy(d).multiplyScalar(cos(lift)).addScaledVector(pole, sin(lift)).normalize(); // along the upper arm
    z.copy(d).addScaledVector(y, -d.dot(y)).normalize(); y.negate(); const x = o.crossVectors(y, z); this.mat.makeBasis(x, y, z); qa.setFromRotationMatrix(this.mat);
    arm.parent.getWorldQuaternion(inv).invert(); qb.copy(inv).multiply(qa); arm.quaternion.slerp(qb, w); // upper arm
    qf.setFromAxisAngle(X, -bend); qa.multiply(qf); fore.quaternion.slerp(qf, w);
    // The hand: fingers along f, palm towards n.
    const f = this.way(d.lerpVectors(h.f, j.f, k).normalize(), d), n = this.way(pole.lerpVectors(h.n, j.n, k).normalize(), pole); y.copy(f).negate(); n.addScaledVector(f, -n.dot(f)).normalize(); x.copy(n).multiplyScalar(-side); z.crossVectors(x, y); this.mat.makeBasis(x, y, z); qh.setFromRotationMatrix(this.mat);
    qf.copy(qa).invert().multiply(qh); hnd.quaternion.slerp(qf, w);
  }
}
const E = new T.Euler();

// What Joey does on the title page: a routine of about 21 seconds that repeats. He tosses the ball end over end, runs at the
// camera and sidesteps, fends, throws a dummy, puts one up high and takes it, kicks downfield, and catches the next ball.
//
// Body and legs come from recordings of real people (motion.js, through anim.js). On top of that the arms are solved so
// that the hands sit on the ball, in places given on his chest, so they move with every breath and stride. In the air the
// ball only obeys gravity, from the hand it left to the hand that catches it.
// Places are metres on the chest of a 1.8 m body: x his left, y up, z ahead.
import * as T from '../../vendor/three.js';
import { Arms, hand, both, FREE, HOLD, LOW, TUCK } from './arms.js';
import { FIST, FLAT as OPEN, RELAXED } from './grip.js';

const { min, max, sin, cos, PI, acos, atan2, hypot, exp } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new T.Vector3(x, y, z), Y = V(0, 1, 0), X = V(1, 0, 0), G = 9.81;
export const LENGTH = 21;

const FEND = { ...TUCK, L: hand([0.27, 0.3, 0.37], [0.0, 0.97, 0.22], [-0.12, -0.2, 0.97]) };
const PALM = { c: V(-0.27, 0.06, 0.36), a: V(0.2, 0.95, 0.2).normalize(), L: hand([0.24, -0.02, 0.2], [-0.4, 0.2, 0.9], [-0.8, 0.5, 0]), R: hand([-0.27, -0.06, 0.27], [0.1, 0.15, 1], [0, 1, 0.1]) };
const up = (p, y, z = 0) => ({ ...p, c: p.c.clone().add(V(0, y, z)), L: { ...p.L, p: p.L.p.clone().add(V(0, y, z)) }, R: { ...p.R, p: p.R.p.clone().add(V(0, y, z)) } });
const HIGH = both([0.02, 0.5, 0.3], [0.1, 1, 0.15], 0.035), REACH = both([0.02, 0.47, 0.28], [0.1, 1, 0.15], 0.07);
const wide = (p, w) => ({ ...p, L: { ...p.L, p: p.L.p.clone().add(V(w, 0, 0)) }, R: { ...p.R, p: p.R.p.clone().add(V(-w, 0, 0)) } });
const THROWN = { ...both([-0.38, 0.06, 0.36], [0.75, 0.2, 0.6]) }, THROWN2 = { ...both([0.36, 0.05, 0.38], [-0.75, 0.2, 0.6]) };

// A catch: hands reach out to meet the ball, open; they close on it well away from the body, and arms, knees and back give with it
// until it is at his chest. m: where they meet it, o: how it lies, t: when, from: when the hands set off, give: how low it carries on.
const caught = (t, m, o, { give = [0, -0.02, 0.37], home = HOLD, wait = 0.42, soft = 0.17, last = 0.4 } = {}) => [
  [t - wait * 0.5, wide(both([m[0] * 0.8, m[1] - 0.08, m[2] - 0.12], o), 0.09)], [t - 0.08, wide(both([m[0], m[1] + 0.01, m[2] - 0.015], o), 0.05)], [t + 0.015, both([m[0], m[1] - 0.012, m[2] - 0.01], o)],
  [t + soft, both(give, [0, 0.55, 0.85])], [t + last, home]];
// When he holds it how. Between two lines the hands travel smoothly from one to the other.
const KEYS = [
  [0, HOLD], [0.75, HOLD], [1.0, LOW], [1.16, up(HOLD, 0.12, 0.05)], [1.3, wide(up(HOLD, 0.16, 0.08), 0.06)], ...caught(1.7, [0.01, 0.2, 0.44], [0, 0.6, 0.8], { wait: 0.36, give: [0.01, -0.07, 0.37] }), // toss
  [2.5, HOLD], [2.75, LOW], [2.92, up(HOLD, 0.16, 0.05)], [3.08, wide(up(HOLD, 0.2, 0.08), 0.07)], ...caught(3.7, [-0.03, 0.28, 0.44], [0, 0.8, 0.6], { wait: 0.6, give: [-0.01, -0.08, 0.37], soft: 0.2 }), // a higher one
  [4.4, HOLD], [5.0, TUCK], [7.75, TUCK], [8.05, FEND], [8.75, FEND], [9.1, TUCK], [9.7, TUCK], [10.15, both([0.05, 0, 0.32])], // the run
  [10.45, both([0.17, -0.06, 0.29], [-0.3, 0.35, 0.9])], [10.72, both([0.21, -0.08, 0.27], [-0.35, 0.35, 0.85])], [10.95, both([-0.02, -0.02, 0.36], [0.2, 0.35, 0.9])], [11.06, both([-0.2, 0.03, 0.4], [0.5, 0.3, 0.8], 0.01)], [11.18, both([-0.3, 0.1, 0.42], [0.6, 0.3, 0.7], 0.03)], [11.4, { ...both([-0.24, 0.06, 0.4], [0.5, 0.3, 0.8], 0.03), L: { ...both([-0.24, 0.06, 0.4], [0.5, 0.3, 0.8], 0.03).L, w: 0.8 }, R: { ...both([-0.24, 0.06, 0.4], [0.5, 0.3, 0.8], 0.03).R, w: 0.8 } }], [11.68, { ...HOLD, L: { ...HOLD.L, w: 0.35 }, R: { ...HOLD.R, w: 0.35 } }], ...caught(12.32, [0.27, 0.1, 0.46], [-0.4, 0.3, 0.85], { wait: 0.72, give: [0.1, -0.03, 0.35], soft: 0.15, last: 0.36 }), // away to his right on the run, and one back from his left
  [12.85, HOLD], [13.0, PALM], [13.15, up(PALM, -0.1)], [13.36, up(PALM, 0.3, 0.06)], [13.52, { ...REACH, L: { ...REACH.L, p: V(0.24, 0.12, 0.34) }, R: { ...REACH.R, p: V(-0.24, 0.2, 0.36) } }], [13.95, wide(both([0.02, 0.44, 0.36], [0.1, 1, 0.15], 0.03), 0.09)], [14.22, wide(both([0.02, 0.6, 0.33], [0.1, 1, 0.15], 0.03), 0.045)], [14.315, both([0.02, 0.6, 0.32], [0.1, 1, 0.15], 0.012)], [14.52, both([0.02, 0.3, 0.4], [0.05, 0.9, 0.4], 0.004)], [14.72, both([0.01, 0.02, 0.35], [0, 0.6, 0.8])], [14.95, HOLD], // one hand, up high, and taken overhead at full stretch
  [15.45, both([-0.05, 0.0, 0.36], [0, 0.85, 0.5])], [15.72, both([-0.08, -0.06, 0.42], [0, 0.85, 0.5])], [15.95, { ...HOLD, L: FREE.L, R: FREE.R }], [18.45, { ...HOLD, L: FREE.L, R: FREE.R }], // the kick
  ...caught(19.38, [0.12, 0.24, 0.47], [-0.25, 0.5, 0.85], { wait: 0.78, give: [0.02, -0.03, 0.36], soft: 0.19, last: 0.46 }), [20.3, HOLD], [LENGTH, HOLD],
];
// The ball on its own: from one moment to the next, how often it turns over, and about what (its flight decides the height).
const STUD = 0.011, CUP = 8.5; // how deep the studs go into the turf; the curl of a hand with the ball lying in it
const KICK = 16.05;
const AIR = [
  { from: 1.16, to: 1.7, turns: 1, about: X }, { from: 2.92, to: 3.7, turns: 2, about: X }, { from: 11.08, to: 11.55, away: V(-8.5, 1.9, -1.2), spin: 1 }, { from: 11.55, to: 12.32, turns: 3, about: 'long', in: V(5.6, 1.3, 1.6) }, { from: 13.36, to: 14.315, turns: 4, about: 'long' },
  { from: 15.74, to: KICK, turns: 0, about: X, foot: true }, { from: KICK, to: 18.0, away: V(3.2, 12.5, 21) }, { from: 18.62, to: 19.38, turns: 3, about: 'long', in: V(4.6, 0.7, 5.2) },
];

// Smooth curves through [time, value]: they flow through every point without stopping there, and never overshoot.
const slopes = (T_, y) => { const n = y.length, d = [], m = Array(n).fill(0); for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (T_[i + 1] - T_[i])); for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = T_[i] - T_[i - 1], b = T_[i + 1] - T_[i], p = 2 * b + a, q = b + 2 * a; m[i] = (p + q) / (p / d[i - 1] + q / d[i]); } return m; };
const herm = (T_, y, m, i, t) => { const h = T_[i + 1] - T_[i], u = (t - T_[i]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * m[i + 1]; };
const curve = (k) => { const X_ = k.map((q) => q[0]), y = k.map((q) => q[1]), m = slopes(X_, y); return (t) => { if (t <= X_[0]) return y[0]; if (t >= X_[X_.length - 1]) return y[y.length - 1]; let i = 0; while (X_[i + 1] <= t) i++; return herm(X_, y, m, i, t); }; };
const SPEED = curve([[0, 0], [4.3, 0], [5.0, 1.9], [6.0, 5.7], [9.2, 5.7], [10.2, 4.0], [11.2, 3.6], [12.4, 2.2], [13.0, 0], [14.85, 0], [15.6, 2.3], [16.2, 2.4], [16.9, 0], [LENGTH, 0]]);
const WAY = curve([[0, 0], [6.15, 0], [6.4, 0.85], [6.72, 0.85], [7.05, -0.72], [7.4, -0.72], [7.8, 0], [LENGTH, 0]]); // where he runs: two sidesteps
const FACE = curve([[0, 0], [6.22, 0], [6.55, 0.55], [6.8, 0.55], [7.2, -0.5], [7.45, -0.5], [7.95, 0], [LENGTH, 0]]); // where he faces follows a moment later
const TWIST = curve([[0, 0], [10.15, 0], [10.68, 0.42], [11.06, -0.38], [11.2, -0.48], [11.7, -0.05], [12.0, 0.42], [12.32, 0.36], [12.6, 0], [12.9, -0.12], [13.36, 0.1], [13.8, 0], [18.5, 0], [19.0, 0.3], [19.38, 0.24], [19.75, 0], [LENGTH, 0]]);
const BOW = curve([[0, 0], [1.0, 0.1], [1.2, -0.03], [1.62, -0.02], [1.86, 0.11], [2.2, 0], [2.5, 0], [2.75, 0.13], [2.95, -0.06], [3.6, -0.04], [3.9, 0.13], [4.3, 0], [10.2, 0.05], [10.7, 0.16], [11.2, 0.1], [12.2, 0.02], [12.5, 0.09], [12.8, 0], [13.15, 0.12], [13.4, -0.08], [14.25, -0.15], [14.62, 0.13], [15.0, 0], [15.6, 0.1], [16, 0], [18.9, 0], [19.36, -0.03], [19.58, 0.14], [20.1, 0], [LENGTH, 0]]);
const SINK = curve([[0, 0], [1.0, 0.035], [1.18, 0], [1.66, 0.005], [1.87, 0.045], [2.25, 0], [2.5, 0], [2.75, 0.05], [2.95, 0], [3.66, 0.005], [3.91, 0.06], [4.3, 0], [12.7, 0], [13.15, 0.075], [13.4, 0], [14.25, 0], [14.6, 0.09], [15.0, 0], [18.8, 0.015], [19.34, 0.02], [19.58, 0.075], [20.15, 0], [LENGTH, 0]]);
// Where he looks: 1 at the ball, 0 ahead. And how much to the side when he sells the dummy.
const EYES = curve([[0, 0.25], [0.6, 0.6], [1.2, 0.85], [2.0, 0.3], [2.4, 0], [2.7, 0.6], [3.0, 1], [3.8, 0.4], [4.4, 0], [12.9, 0], [13.2, 0.7], [13.4, 1], [14.4, 1], [14.8, 0.2], [15.3, 0.5], [15.7, 1], [16.3, 0.8], [17.2, 0.5], [17.8, 0], [18.3, 0.2], [18.6, 1], [19.5, 0.8], [20.1, 0.1], [LENGTH, 0.25]]);
const SELL = curve([[0, 0], [10.1, 0], [10.55, -0.6], [11.3, -0.75], [11.6, 0.2], [11.8, 0.75], [12.2, 0.55], [12.6, 0], [LENGTH, 0]]);
const SMILE = curve([[0, 0.12], [3.9, 0.12], [4.6, 0], [10.4, 0], [12.3, 0.1], [12.8, 0.4], [13.2, 0.1], [14.6, 0.15], [15, 0], [16.9, 0], [17.6, 0.5], [18.3, 0.3], [LENGTH, 0.12]]);
// The camera: round him, how far, how high it looks.
const CAMERA = [curve([[0, 0.34], [4, 0.2], [6, -0.18], [9, -0.36], [11, 0.1], [13.4, 0.42], [15.4, 0.75], [17.4, 0.62], [LENGTH, 0.34]]), curve([[0, 5.0], [4.2, 4.9], [6.2, 5.7], [9.4, 5.5], [11.2, 4.8], [14, 5.3], [16, 5.7], [18, 5.1], [LENGTH, 5.0]]), curve([[0, 0.95], [6, 0.9], [13, 0.95], [14, 1.08], [15.2, 0.92], [LENGTH, 0.95]])];

// The hold at time t, every part of it on its own smooth curve.
const FLAT = KEYS.map(([, k]) => [...k.c, ...k.a, ...['L', 'R'].flatMap((S) => [...k[S].p, ...k[S].f, ...k[S].n, k[S].w])]), TIMES = KEYS.map((k) => k[0]), LINES = FLAT[0].map((_, c) => { const y = FLAT.map((f) => f[c]); return [y, slopes(TIMES, y)]; });
const NOW = { c: V(0, 0, 0), a: V(0, 0, 0), L: hand([0, 0, 0], [0, 0, 1], [1, 0, 0]), R: hand([0, 0, 0], [0, 0, 1], [1, 0, 0]) }, row = [];
const at = (t) => {
  let i = 0; while (i < TIMES.length - 2 && TIMES[i + 1] <= t) i++; LINES.forEach(([y, m], c) => { row[c] = herm(TIMES, y, m, i, clamp(t, TIMES[i], TIMES[i + 1])); });
  NOW.c.fromArray(row, 0); NOW.a.fromArray(row, 3).normalize(); let o = 6; for (const S of ['L', 'R']) { const h = NOW[S]; h.p.fromArray(row, o); h.f.fromArray(row, o + 3).normalize(); h.n.fromArray(row, o + 6).normalize(); h.w = clamp(row[o + 9], 0, 1); o += 10; } return NOW;
};

export class Skills extends Arms {
  constructor(mesh, anim) {
    super(mesh); this.anim = anim; this.t = 0; this.ball = V(0, 0, 0); this.turn = new T.Quaternion(); this.seen = true; this.go = { x: 0, z: 0 }; this.view = { around: 0, far: 5, look: 1 };
    this.left = V(0, 0, 0); this.leftTurn = new T.Quaternion(); this.fly = null; this.look = [0, 0]; this.boot = V(-0.1, 0.42, 0.62); this.kick = null;
  }
  // rest: he just stands there with the ball (My player).
  update(dt, rest = false) {
    this.rest = rest; this.t = rest ? 0 : (this.t + dt) % LENGTH; const t = this.t, m = this.m, B = m.bones, g = m.group, speed = SPEED(t), way = WAY(t), face = FACE(t);
    g.rotation.y = rest ? this.face ?? 0 : face; const vx = sin(way) * speed, vz = cos(way) * speed; this.go.x = vx * dt; this.go.z = vz * dt;
    if (t >= KICK - 0.62 && t < KICK + 0.75) this.kick = { type: 'shot', t: t - (KICK - 0.62), hit: 0.62, dur: 1.37, power: 1 }; else this.kick = null;
    this.anim.update(dt, { speed, forward: speed * cos(way - face), side: speed * sin(way - face), lean: 0, stamina: 1, act: this.kick, left: false, idle: speed < 0.2, ready: false, lookAt: null });
    // Shoulders turn into the pass, knees give under the toss.
    const [q0, q1] = this.q, tw = TWIST(t), bow = BOW(t), sink = SINK(t);
    q0.setFromEuler(E.set(bow * 0.5, tw * 0.4, 0)); B.spine.quaternion.premultiply(q0); B.chest.quaternion.premultiply(q0.setFromEuler(E.set(bow * 0.5, tw * 0.6, 0)));
    if (m.mood) { m.mood.w = SMILE(t) * (speed > 3 ? 0 : 0.12); m.mood.x = min(m.mood.x, speed > 3 ? 0.34 : -0.12); m.mood.z = min(m.mood.z, 0.2); } // lips together
    g.updateMatrixWorld(true); this.plant(dt, sink, speed);
    // The ball
    const now = at(t), [, ax, p1] = this.v, held = this.place(now.c, p1), axis = this.way(now.a, ax), want = q1.setFromUnitVectors(Y, axis), air = AIR.find((f) => t >= f.from && t < f.to);
    if (!air) { this.ball.copy(held); this.turn.copy(want); this.fly = null; this.seen = !(t > 18.0 && t < 18.62); this.left.copy(this.ball); this.leftTurn.copy(this.turn); }
    else {
      if (this.fly !== air) { this.fly = air; if (air.in) this.left.copy(air.in); else if (!air.away) { /* leaves from where it was held */ } else this.left.copy(this.ball); if (air.away) this.leftTurn.copy(this.turn); }
      this.seen = true; const s = t - air.from, n = air.to - air.from, u = s / n;
      if (air.away) { this.ball.copy(this.left).addScaledVector(air.away, s); this.ball.y -= 0.5 * G * s * s; if (air.spin) { this.turn.setFromUnitVectors(Y, this.v[3].copy(air.away).setY(air.away.y - G * s).normalize()).multiply(this.q[2].setFromAxisAngle(Y, s * 26)); return this.after(dt, t, g, now); } this.turn.copy(this.leftTurn).premultiply(this.q[2].setFromAxisAngle(X, -s * 15)); this.seen = s < 1.6; }
      else {
        const to = air.foot ? this.toe(this.v[3], u) : held; this.ball.lerpVectors(this.left, to, u); this.ball.y += 0.5 * G * s * (n - s);
        const q = this.turn.copy(this.leftTurn).slerp(want, ss(0.2, 1, u)); if (air.about === 'long') q.multiply(this.q[2].setFromAxisAngle(Y, u * air.turns * 2 * PI)); else q.premultiply(this.q[2].setFromAxisAngle(X, -u * air.turns * 2 * PI));
      }
    }
    this.after(dt, t, g, now);
  }
  after(dt, t, g, now) {
    // Eyes, then hands
    this.watch(dt, this.rest ? 0 : EYES(t), SELL(t)); g.updateMatrixWorld(true);
    // While a ball is on its way the open hands follow it: they lean to the line it comes in on, more the nearer it is.
    const f = this.fly, c = f && !f.away && !f.foot ? ss(f.to - 0.5, f.to - 0.12, t) * (1 - ss(f.to - 0.07, f.to, t)) : 0, o = (this.toward ??= V(0, 0, 0)); if (c > 0) { this.spot(this.ball, o).sub(now.c); const l = o.length(); o.multiplyScalar((c * min(0.13, l * 0.22)) / (l || 1)); }
    const speedNow = SPEED(t), big = this.giant, fend = t > 7.6 && t < 9.2; for (const S of ['L', 'R']) { let h = now[S]; if (big) { const held = max(now.L.w, now.R.w); if (S === 'R' && held > 0.003) { h = this.under('R', now.c, 1, this.palm ??= hand([0, 0, 0], [0, 0, 1], [0, 1, 0])); h.w = held; h.air = now.R.air; } else if (S === 'L' && !fend) { h = this.idle ??= hand([0.3, -0.2, 0.1], [0, -1, 0.2], [-1, 0, 0], 0); } } if (c > 0) h.p.add(o);
      // On the ball the palm lies on the leather; on its way to a catch the hand is open and closes as it arrives. A free hand is half closed, a running one a loose fist.
      const free = h.w < 0.003, gap = this.v[9].copy(this.ball).sub(this.place(h.p, this.v[10])).length(), arriving = f && !f.away, on = free || h.air ? 0 : arriving ? ss(f.to - 0.05, f.to + 0.0, t) : f ? 0 : 1; this.hug ??= { c: this.ball, a: this.v[11], k: 1 }; this.hug.a.set(0, 1, 0).applyQuaternion(this.turn);
      let curl = RELAXED, thumb = 0; if (!free) curl = this.reach(S, h, h, 0, h.w, on > 0 && !big ? this.hug : null, on * ss(0.2, 0.9, h.w)); else { curl += (FIST - curl) * ss(2.5, 6, speedNow); this.keep = null; this.clear(S); this.limit(S); }
      if (!free) { const open = on < 1 ? 1 - on : 0; curl += (5 - curl) * open; thumb = Math.max(on, open) * h.w; } if (S === 'L' && t > 7.95 && t < 8.85) { curl = OPEN; thumb = 0.5; } if (big && S === 'R' && !free) { curl = CUP; thumb = 0.75; } this.fingers(dt, S, curl, thumb, 18); }
    this.view.around = CAMERA[0](t); this.view.far = CAMERA[1](t); this.view.look = CAMERA[2](t);
  }
  // Where boot and ball will meet; in the last moments, where the boot really is.
  toe(out, u) {
    const g = this.m.group, s = this.m.size; out.copy(this.boot).multiplyScalar(s).applyQuaternion(g.quaternion).add(g.position);
    if (u > 0.8) { const f = this.m.bones.footR.localToWorld(this.v[4].set(0, 0.05, 0.17)); out.lerp(f, ss(0.8, 1, u)); } return out;
  }
  // Boots on the grass. The recordings, a knee bend or a bigger body can leave them hanging a little above it: the hips come down until the lower
  // boot stands (its studs in the turf), and when he is not running both boots are put down, each leg bending as much as it must.
  // Running, both feet may leave the ground, but no higher than a stride does. sink: how far the knees give under a toss or a catch.
  plant(dt, sink, speed) {
    const B = this.m.bones, z = this.m.size, S2 = ['L', 'R'], F = (this.boots ??= this.soles()), w = this.p0 ??= V(0, 0, 0), kick = this.kick && this.kick.t > 0.1 && this.kick.t < 1.0, run = ss(2.2, 4.5, speed), at = (this.stood ??= { L: V(0, 0, 0), R: V(0, 0, 0) }), q = (this.stoodQ ??= { L: new T.Quaternion(), R: new T.Quaternion() }), low = {};
    for (const S of S2) { let y = 1e9; for (const p of F[S]) y = min(y, B['foot' + S].localToWorld(w.copy(p)).y); low[S] = y / z; B['foot' + S].getWorldPosition(at[S]); B['foot' + S].getWorldQuaternion(q[S]); }
    const least = min(low.L, low.R), gap = least + STUD, up = gap > 0 ? gap - min(gap, 0.035 * run) : gap; this.settle = (this.settle ?? up) + (up - (this.settle ?? up)) * (up < (this.settle ?? up) ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 40));
    const down = gap < 0 ? min(this.settle, gap) : this.settle; for (const S of S2) { at[S].y -= down * z; const above = low[S] - least, flat = (1 - run) * (kick ? 0 : 1) * (1 - ss(0.015, 0.05, above)); at[S].y -= above * flat * z; }
    B.hips.position.y -= down + sink; this.m.group.updateMatrixWorld(true); for (const S of S2) this.leg(S, at[S], q[S]);
  }
  // Heel, ball and toe of each boot, the lowest corners there, seen from the foot bone.
  soles() {
    const mesh = this.m.mesh, P = mesh.geometry.attributes.position, I = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, bones = mesh.skeleton.bones, out = { L: [], R: [] }, p = V(0, 0, 0);
    for (const S of ['L', 'R']) { const f = bones.indexOf(this.m.bones['foot' + S]), best = [null, null, null]; for (let i = 0; i < P.count; i++) { if (P.getY(i) > 0.06) continue; let w = 0; for (let j = 0; j < 4; j++) if (I.getComponent(i, j) === f) w += W.getComponent(i, j); if (w < 0.6) continue; p.fromBufferAttribute(P, i).applyMatrix4(mesh.skeleton.boneInverses[f]); const e = p.z > 0.135 ? 2 : p.z > 0.05 ? 1 : 0; if (!best[e] || (e === 2 ? p.z - p.y * 0.5 > best[e].z - best[e].y * 0.5 : p.y < best[e].y)) best[e] = p.clone(); } out[S] = best.filter(Boolean); if (!out[S].length) out[S] = [V(0, -this.m.dims.ankle, -0.05), V(0, -this.m.dims.ankle, 0.13)]; }
    return out;
  }
  // Hip and knee turn until the ankle is at `to`; the boot keeps the way it points.
  leg(S, to, foot) {
    const B = this.m.bones, H = B['leg' + S], K = B['shin' + S], A = B['foot' + S], z = this.m.size, a = K.position.length() * z, b = A.position.length() * z, h = H.getWorldPosition(this.p1 ??= V(0, 0, 0)), n = A.getWorldPosition(this.p2 ??= V(0, 0, 0)), k = K.getWorldPosition(this.p3 ??= V(0, 0, 0)), q = this.q[2], u = this.q[3];
    const fold = (l) => PI - acos(clamp((a * a + b * b - l * l) / (2 * a * b), -1, 1)), want = min((a + b) * 0.9985, to.distanceTo(h)), turn = fold(want) - fold(n.distanceTo(h)); if (Math.abs(turn) > 1e-4) { K.quaternion.multiply(q.setFromAxisAngle(X, turn)); K.updateMatrixWorld(true); A.getWorldPosition(n); }
    q.setFromUnitVectors(n.sub(h).normalize(), k.copy(to).sub(h).normalize()); H.getWorldQuaternion(u); u.premultiply(q); H.parent.getWorldQuaternion(q).invert(); H.quaternion.copy(q.multiply(u)); H.updateMatrixWorld(true); K.getWorldQuaternion(q).invert(); A.quaternion.copy(q.multiply(foot)); A.updateMatrixWorld(true);
  }
  watch(dt, w, sell) {
    const B = this.m.bones, v = this.v[5].copy(this.ball); B.neck.worldToLocal(v); v.sub(this.v[6].set(0, 0.17, 0.08)); const yaw = clamp(atan2(v.x, max(0.12, v.z)), -0.9, 0.9) * w + sell, tip = clamp(-atan2(v.y, max(0.15, hypot(v.x, v.z))), -0.6, 0.6) * w, e = 1 - exp(-dt * 11);
    this.look[0] += (yaw - this.look[0]) * e; this.look[1] += (tip - this.look[1]) * e;
    B.neck.quaternion.multiply(this.q[2].setFromEuler(E.set(this.look[1] * 0.4, this.look[0] * 0.4, 0))); B.head.quaternion.multiply(this.q[2].setFromEuler(E.set(this.look[1] * 0.6, this.look[0] * 0.6, 0)));
  }
}
const E = new T.Euler();

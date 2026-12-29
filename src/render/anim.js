// Poses a body from what the match says a player is doing. All movement is made here from joint
// angles; there are no animation files. Angles in radians: for a leg or arm, negative x swings it
// forward; positive x bends a knee, negative x bends an elbow; positive z leans or lifts to their left.
// Where hands must be somewhere exact (on the ball, round a runner) reach() works the arm angles out.
// It also knows where the ball sits in a player's hands, under the arm, on the boot or at his feet: socket().
import * as T from '../../vendor/three.js';

const { sin, cos, max, min, abs, PI, acos } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Keyframes: key(t, [[time, value], ...]) with eased steps.
const key = (t, ks) => { if (t <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) if (t < ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], ss(ks[i - 1][0], ks[i][0], t)); return ks[ks.length - 1][1]; };

const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
const LEGS = [['L', 0, 1], ['R', PI, -1]];
const THIGH = 0.435, SHIN = 0.42, HIP = 0.94, UPPER = 0.302, LOWER = 0.325; // LOWER: elbow to the middle of the palm
const HEEL = 0.3; // seconds the match takes to heel the ball back (sim TIMES.heel)
const ON_GROUND = new Set(['dive', 'tackled', 'getup', 'down', 'ground']); // the body, not the feet, takes the weight
const _v = new T.Vector3(), _n = new T.Vector3(), _m = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3(), _c = new T.Vector3(), _A = new T.Matrix4(), _B = new T.Matrix4(), _e = new T.Euler();

export class Animator {
  constructor(mesh, seed = 0) {
    this.m = mesh; this.phase = seed * 6.28; this.seed = seed; this.t = seed * 10;
    this.cur = {}; this.want = {};
    for (const j of JOINTS) { this.cur[j] = [0, 0, 0]; this.want[j] = [0, 0, 0]; }
    this.off = [0, 0, 0]; this.wantOff = [0, 0, 0]; // whole-body offset: sideways, up, forward
    this.look = 0; this.speed = 0; this.free = 0; this.run = 0;
    this.side = seed < 0.5 ? 1 : -1; this.back = this.backs = (seed * 7.3) % 1 < 0.35; this.lain = 0; this.roll = 1; // which way he falls and how far, so tackled and getup agree
    // Ball: how far it is tucked under an arm (arm 1 = left, -1 = right), on the boot, on the grass (floor: x, z, turn).
    this.tuck = 0; this.wantTuck = 0; this.arm = (seed * 3.7) % 1 < 0.5 ? 1 : -1; this.toFoot = 0; this.toFloor = 0; this.floor = [0, 0, 0];
    this.inv = new T.Matrix4(); this.fresh = false;
  }

  // s: { speed, forward, side, lean, act, carrying, tuck, guard, stamina, left, lookAt, idle } all in the player's own frame
  update(dt, s) {
    this.t += dt; this.fresh = false; this.kicker = s.left ? 'L' : 'R';
    const W = this.want, down = !!s.act && ON_GROUND.has(s.act.type);
    for (const j of JOINTS) { W[j][0] = W[j][1] = W[j][2] = 0; }
    this.wantOff[0] = this.wantOff[1] = this.wantOff[2] = 0; this.toFoot = this.toFloor = 0; this.floor[2] = 0;
    this.speed = lerp(this.speed, s.speed, min(1, dt * 12));
    let snap = 16;
    this.move(dt, s);
    if (s.guard && !s.carrying) this.guard(s.guard);
    this.wantTuck = s.tuck ?? ss(5.6, 6.8, this.speed / this.m.scale);
    if (s.carrying) this.carry();
    if (s.act) snap = this.act(s) ?? snap;
    // Eyes on the ball.
    if (s.lookAt != null && !down) { const a = clamp(s.lookAt, -1.1, 1.1); this.look = lerp(this.look, a, min(1, dt * 6)); W.head[1] += this.look * 0.6; W.neck[1] += this.look * 0.35; }

    if (!down && this.free > 0.04) snap = min(snap, 8); // off the ground in a movement, not a jump cut
    const k = 1 - Math.exp(-dt * snap);
    for (const j of JOINTS) {
      const c = this.cur[j], w = W[j], b = this.m.bones[j];
      for (let i = 0; i < 3; i++) c[i] += (w[i] - c[i]) * k;
      b.rotation.set(c[0], c[1], c[2]);
    }
    for (let i = 0; i < 3; i++) this.off[i] += (this.wantOff[i] - this.off[i]) * k;
    this.free += ((down ? 1 : 0) - this.free) * k;
    this.tuck += (this.wantTuck - this.tuck) * (1 - Math.exp(-dt * 9));
    // Standing, the lower foot is on the grass, whatever the legs do. Going to ground, the body falls to its own height
    // but never so far that the feet sink.
    const h = 0.98 - HIP + max(this.legLen('L'), this.legLen('R')), y = lerp(h + this.off[1], max(0.98 + this.off[1], h - 0.13), this.free);
    this.m.bones.hips.position.set(this.off[0], y, this.off[2]);
  }

  legLen(S) {
    const c = this.cur, a = c['leg' + S][0] + c.hips[0], b = a + c['shin' + S][0], f = b + c['foot' + S][0];
    return (THIGH * cos(a) + SHIN * cos(b)) * cos(c['leg' + S][2] + c.hips[2]) + max(0.085 * cos(f), 0.085 * cos(f) + 0.17 * sin(f));
  }

  set(j, x, y = 0, z = 0) { const w = this.want[j]; w[0] = x; w[1] = y; w[2] = z; }
  mix(j, x, y, z, k) { const w = this.want[j]; w[0] = lerp(w[0], x, k); w[1] = lerp(w[1], y, k); w[2] = lerp(w[2], z, k); }

  // Bend one arm so the palm gets to (x, y, z) in the player's own frame (metres for a 1.80 m man, y up from the
  // grass, z ahead of him, x to his left), or as near as the arm is long. out, down: where the elbow points.
  reach(S, x, y, z, k = 1, out = 0.5, down = 1) {
    const B = this.m.bones, s = S === 'L' ? 1 : -1;
    if (!this.fresh) { B.hips.updateMatrix(); B.spine.updateMatrix(); B.chest.updateMatrix(); this.inv.multiplyMatrices(B.hips.matrix, B.spine.matrix).multiply(B.chest.matrix).invert(); this.fresh = true; }
    const v = _v.set(x, y, z).applyMatrix4(this.inv).sub(B['arm' + S].position), d = clamp(v.length(), 0.16, UPPER + LOWER - 0.012); v.normalize();
    const bend = PI - acos(clamp((UPPER * UPPER + LOWER * LOWER - d * d) / (2 * UPPER * LOWER), -1, 1)), a = acos(clamp((UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d), -1, 1));
    _n.set(s * out, -down, -0.4); _n.addScaledVector(v, -_n.dot(v)).normalize(); _m.crossVectors(v, _n);
    _A.makeBasis(v, _n, _m); _B.makeBasis(_a.set(0, -cos(a), sin(a)), _b.set(0, -sin(a), -cos(a)), _c.set(1, 0, 0)).transpose();
    _A.multiply(_B).multiply(_B.makeRotationZ(-s * 0.15)); _e.setFromRotationMatrix(_A);
    this.mix('arm' + S, _e.x > 1.7 ? _e.x - 2 * PI : _e.x, _e.y, _e.z, k); this.mix('fore' + S, -bend, 0, 0, k); this.set('hand' + S, -0.1);
  }
  // Both hands on a ball whose centre is at (x, y, z).
  hands(x, y, z, k = 1, gap = 0.105) { this.reach('L', x + gap, y, z, k); this.reach('R', x - gap, y, z, k); }

  move(dt, s) {
    const W = this.want, v = this.speed / this.m.scale, back = s.forward < -0.3 ? -1 : 1;
    const run = (this.run = ss(2.2, 5, v)), sprint = ss(5.4, 8, v), walk = ss(0.15, 1.2, v);
    const cycle = clamp(1.05 + v * 0.36, 1.2, 3.8);
    this.phase += ((v * dt) / cycle) * 2 * PI * back;
    const ph = this.phase, br = sin(this.t * (1.6 + (1 - (s.stamina ?? 1)) * 2.4));
    const amp = lerp(lerp(0, 0.42, walk), lerp(0.66, 0.98, sprint), run);
    const sideways = clamp(s.side / 3, -1, 1) * (1 - run * 0.7);

    // Ready stance when still, then a gait that lengthens and lifts with speed.
    const rest = 1 - walk;
    for (const [S, o, z] of LEGS) {
      const a = ph + o, f = sin(a);
      const drive = f > 0 ? f * 1.12 : f * 0.86;
      W['leg' + S][0] = -amp * drive - 0.1 * run - 0.14 * rest;
      W['leg' + S][2] = z * (0.085 * rest + 0.01) + sideways * 0.3 * cos(a);
      const swing = max(0, cos(a + 0.45));
      W['shin' + S][0] = 0.12 + 0.1 * run + lerp(0.72, lerp(1.35, 1.85, sprint), run) * walk * Math.pow(swing, 1.25) + 0.22 * run * max(0, -cos(a)) + 0.14 * rest;
      W['foot' + S][0] = -0.1 * rest - 0.02 + walk * (0.5 * max(0, -sin(a - 0.3)) * lerp(0.6, 1, run) - 0.22 * max(0, f) * (1 - sprint));
      // Arms swing against the legs with bent elbows.
      const g = sin(ph + o + PI);
      W['arm' + S][0] = -g * lerp(0.4 * walk, lerp(0.62, 0.95, sprint), run) + 0.08 * run;
      W['arm' + S][2] = z * (0.1 + 0.1 * run + 0.1 * rest);
      W['arm' + S][1] = -z * 0.15 * run;
      W['fore' + S][0] = -lerp(0.32 + 0.12 * rest, 1.45, run) - g * 0.28 * run;
      W['hand' + S][0] = -0.12;
    }
    W.hips[1] = -sin(ph) * lerp(0.05, 0.16, run) * walk;
    W.chest[1] = sin(ph) * lerp(0.08, 0.3, run) * walk;
    W.spine[0] = 0.03 + 0.05 * rest + 0.06 * run + 0.11 * sprint; W.chest[0] = 0.03 + 0.05 * sprint + br * 0.012;
    W.head[0] = -0.06 - 0.14 * sprint; W.neck[0] = 0.02;
    W.hips[2] = clamp(s.lean, -1, 1) * 0.3 + sin(ph) * 0.03 * walk;
    W.spine[2] = -clamp(s.lean, -1, 1) * 0.1;
    this.wantOff[1] = abs(sin(ph + 0.6)) * 0.05 * run; // both feet leave the ground when running
    if (s.idle) { // relaxed, for menus and before kick-off
      const w = sin(this.t * 0.6 + this.seed * 9);
      W.hips[2] += w * 0.03; W.legL[2] += -w * 0.03; W.legR[2] += -w * 0.03; W.chest[1] += w * 0.05; W.head[1] += sin(this.t * 0.43 + this.seed * 5) * 0.25;
    }
  }

  // A defender set in the line: knees bent, chest down, hands out in front.
  guard(g) {
    const W = this.want, k = g * (1 - this.run * 0.75);
    W.spine[0] += 0.3 * k; W.head[0] -= 0.28 * k;
    for (const [S, , z] of LEGS) { W['leg' + S][0] -= 0.34 * k; W['shin' + S][0] += 0.52 * k; W['foot' + S][0] -= 0.17 * k; W['leg' + S][2] += z * 0.09 * k; W['arm' + S][0] -= 0.42 * k; W['arm' + S][2] += z * 0.16 * k; W['fore' + S][0] -= 0.5 * k; }
  }

  // --- Carrying: two hands in front at a jog; tucked under one arm at a sprint while the other arm pumps.
  carry() {
    const t = ss(0.15, 0.85, this.tuck), S = this.arm > 0 ? 'L' : 'R', ph = this.phase, r = this.run;
    this.hands(sin(ph) * 0.05 * r, 1.12 + sin(ph * 2) * 0.02 * r, 0.33 + 0.05 * r);
    if (t > 0.01) { this.cradle(S, t); this.pump(S === 'L' ? 'R' : 'L', t); }
  }
  cradle(S, t) { const z = S === 'L' ? 1 : -1; this.mix('arm' + S, 0.46, -z * 0.28, z * 0.17, t); this.mix('fore' + S, -1.72, 0, 0, t); this.mix('hand' + S, -0.5, 0, 0, t); }
  pump(S, t) { const g = sin(this.phase + (S === 'L' ? PI : 0)), z = S === 'L' ? 1 : -1, r = this.run; this.mix('arm' + S, -g * r, -z * 0.1, z * 0.22, t); this.mix('fore' + S, -0.5 - r - g * 0.3 * r, 0, 0, t); }
  hug(k = 1) { this.mix('armL', -0.08, -0.8, 0.14, k); this.mix('armR', -0.08, 0.8, -0.14, k); this.mix('foreL', -1.85, 0, 0, k); this.mix('foreR', -1.85, 0, 0, k); this.wantTuck = 0; }

  // Lying on the grass, k = 1 all the way down. The ball, if he has it, is hugged to the chest.
  lie(k, ball) {
    const W = this.want, d = this.side;
    if (this.back) {
      this.set('hips', -1.42 * k, d * 0.35 * k, 0); this.wantOff[1] = -0.79 * k; this.wantOff[2] = -0.25 * k;
      W.spine[0] = 0.12 * k; W.chest[0] = 0.16 * k; W.neck[0] = 0.25 * k; W.head[0] = 0.3 * k;
      this.set('legL', -0.55 * k, 0, 0.16 * k); this.set('legR', -0.2 * k, 0, -0.14 * k); W.shinL[0] = 1.05 * k; W.shinR[0] = 0.5 * k; W.footL[0] = 0.3 * k; W.footR[0] = 0.3 * k;
    } else {
      this.set('hips', 1.42 * k, d * 1.05 * k * this.roll, 0); this.wantOff[1] = -0.775 * k; this.wantOff[2] = 0.12 * k;
      W.spine[0] = 0.25 * k; W.chest[0] = 0.1 * k; W.head[0] = -0.3 * k; W.neck[0] = -0.1 * k;
      this.set('legL', -0.5 * k, 0, 0.06); this.set('legR', -0.12 * k, 0, -0.06); W.shinL[0] = 0.85 * k; W.shinR[0] = 0.45 * k; W.footL[0] = W.footR[0] = 0.5 * k;
    }
    if (ball) this.hug(k); else if (this.back) { this.set('armL', 0.1 * k, 0, 1.05 * k); this.set('armR', -0.25 * k, 0, -0.7 * k); W.foreL[0] = -0.35 * k; W.foreR[0] = -1.1 * k; } else { this.set('armL', -1.5 * k, 0, 0.55 * k); this.set('armR', -1.15 * k, 0, -0.6 * k); W.foreL[0] = -0.8 * k; W.foreR[0] = -0.9 * k; }
  }
  // On one knee, folded over the man on the ground.
  kneel(f) {
    if (f <= 0) return; const S = this.kicker, O = S === 'L' ? 'R' : 'L', z = S === 'L' ? 1 : -1;
    this.mix('leg' + S, -1.75, 0, z * 0.14, f); this.mix('shin' + S, 1.5, 0, 0, f); this.mix('leg' + O, -0.35, 0, -z * 0.14, f); this.mix('shin' + O, 1.85, 0, 0, f); this.mix('foot' + O, 0.6, 0, 0, f);
    this.mix('hips', 0.42, 0, 0, f); this.mix('spine', 0.55, 0, 0, f); this.mix('chest', 0.1, 0, 0, f); this.mix('head', -0.15, 0, 0, f);
    this.reach('L', 0.2, 0.42, 0.52, f, 1, 0.2); this.reach('R', -0.2, 0.36, 0.52, f, 1, 0.2);
  }
  // Bent right over with the hands down at his feet, as for playing the ball.
  stoop(k) { const W = this.want; this.crouch(0.62 * k); this.mix('hips', 0.5, 0, 0, k); this.mix('spine', 0.5, 0, 0, k); W.chest[0] = 0.2 * k; }
  // Knees and hips bent so far (0 upright, 1 a deep squat). split: front (kicking-side) foot ahead of the other.
  crouch(k, split = 0) {
    for (const [Q, , zz] of LEGS) { const f = Q === this.kicker ? split : -split; this.set('leg' + Q, -1.25 * k - f, 0, zz * (0.1 + 0.12 * k)); this.want['shin' + Q][0] = 1.75 * k + 0.12 + max(0, -f) * 0.7; this.want['foot' + Q][0] = -0.5 * k; }
  }

  // Shapes the pose for p.act and returns how quickly to snap to it.
  act(s) {
    const W = this.want, a = s.act, t = a.t, D = a.dur || 0.6, q = clamp(t / D, 0, 1), S = this.kicker, O = s.left ? 'R' : 'L', z = s.left ? 1 : -1;
    switch (a.type) {
      case 'pass': {
        // Draw the ball back across the body, then swing it through and follow with the fingers. side 1: to his left.
        const h = a.hit ?? 0.16, d = a.side || 1, x = d * key(t, [[0, -0.12], [h * 0.55, -0.34], [h, 0.36], [h + 0.1, 0.55], [h + 0.32, 0.3]]), y = key(t, [[0, 1.08], [h * 0.55, 0.98], [h, 1.12], [h + 0.12, 1.3], [h + 0.35, 1.1]]);
        this.wantTuck = 0; W.chest[1] = d * key(t, [[0, -0.1], [h * 0.6, -0.5], [h + 0.08, 0.6], [D, 0.1]]); W.spine[1] = W.chest[1] * 0.35; W.spine[0] = 0.24;
        W.head[1] = d * 0.75; W.neck[1] = d * 0.25; W.hips[2] -= d * 0.05;
        this.hands(x, y, key(t, [[0, 0.32], [h * 0.55, 0.26], [h, 0.42], [h + 0.12, 0.46]]), 1 - ss(h + 0.14, max(D, h + 0.3), t), 0.09 + 0.05 * ss(h, h + 0.1, t));
        return 30;
      }
      case 'kick': case 'place': {
        const place = a.type === 'place', h = a.hit ?? (place ? 0.9 : 0.3), low = a.kind === 'grubber', bomb = a.kind === 'bomb';
        if (place && t < h - 0.24) { if (this.speed < 0.6) { W.spine[0] = 0.12; W.head[0] = 0.18; } return; } // running in: the gait does it
        const u = place ? t - (h - 0.24) : t, g = place ? 0.24 : h, p = (0.65 + 0.35 * (a.power ?? 0.6)) * (low ? 0.5 : bomb ? 1.2 : 1.05);
        this.set('leg' + S, key(u, [[0, 0.3], [g * 0.55, 0.9 * min(1, p + 0.2)], [g, -0.42], [g + 0.13, -1.62 * p], [g + 0.3, -1.3 * p], [g + 0.5, -0.1]]), 0, z * key(u, [[0, 0.16], [g, 0.1], [g + 0.15, -0.12]]));
        W['shin' + S][0] = key(u, [[0, 0.8], [g * 0.55, low ? 1.0 : 1.7], [g, 0.24], [g + 0.14, 0.06], [g + 0.5, 0.4]]); W['foot' + S][0] = 0.6;
        this.set('leg' + O, key(u, [[0, -0.4], [g * 0.6, -0.16], [g + 0.1, 0.1]]), 0, -z * 0.08); W['shin' + O][0] = 0.3; W['foot' + O][0] = key(u, [[g, -0.1], [g + 0.12, 0.35], [g + 0.4, 0]]);
        W.chest[1] = key(u, [[0, z * 0.4], [g, -z * 0.05], [g + 0.15, -z * 0.45]]); W.hips[1] = key(u, [[0, z * 0.35], [g + 0.1, -z * 0.35], [g + 0.4, 0]]);
        W.spine[0] = key(u, [[0, 0.05], [g, low || place ? 0.3 : 0.1], [g + 0.15, low ? 0.35 : bomb ? -0.02 : 0.2]]); W.hips[2] = -z * 0.1; W.head[0] = key(u, [[g, 0.3], [g + 0.2, low ? 0.25 : -0.15]]);
        this.wantOff[1] = low ? 0 : key(u, [[g, 0], [g + 0.15, 0.07 * p], [g + 0.36, 0]]);
        // Free arm sweeps for balance.
        this.set('arm' + O, key(u, [[0, -0.3], [g, -0.85], [g + 0.2, 0.3]]), 0, -z * key(u, [[0, 0.7], [g, 1.3], [g + 0.35, 0.5]])); W['fore' + O][0] = -0.35;
        this.set('arm' + S, key(u, [[0, 0.2], [g, 0.6], [g + 0.2, -0.4]]), 0, z * 0.55); W['fore' + S][0] = -0.6;
        if (!place) { // hold it out over the boot, then let it fall on to the foot (or the grass first, for a drop kick)
          const d = h - (a.kind === 'drop' ? 0.24 : 0.17); this.wantTuck = 0;
          this.hands(z * 0.09, key(t, [[0, 1.1], [d, 0.98]]), key(t, [[0, 0.36], [d, 0.44]]), 1 - ss(d - 0.02, h, t), 0.095);
          if (a.kind === 'drop') { this.toFloor = ss(d, h - 0.05, t); this.floor[0] = z * 0.1; this.floor[1] = 0.42; } else this.toFoot = ss(d, h, t);
        }
        return 34;
      }
      case 'tackle': {
        // Standing wrap: feet close in, arms shoot out wide and lock behind the runner, then drive and go down with him.
        const k = ss(0, 0.1, t), w = key(t, [[0, 0.5], [0.12, 0.42], [0.3, 0.05]]), st = sin(t * 13) * 0.35;
        this.set('leg' + S, -0.55 - st, 0, z * 0.1); W['shin' + S][0] = 0.75; this.set('leg' + O, 0.12 + st, 0, -z * 0.1); W['shin' + O][0] = 0.45;
        W.hips[0] = 0.2 * k; W.spine[0] = 0.34 * k; W.chest[1] = z * 0.25 * k; W.head[0] = -0.1; W.head[1] = -z * 0.4;
        this.reach('L', w, 1.22, 0.56, k, 1, 0.2); this.reach('R', -w, 1.02, 0.56, k, 1, 0.2);
        if (a.made || D > 0.55) this.kneel(ss(0.32, 0.6, t) * (1 - ss(D - 0.2, D, t)));
        return 24;
      }
      case 'hit': {
        // Shoulder first: load low, explode up and through, arm whipping round, then down on top of him.
        const k = key(t, [[0, 0.3], [0.1, 1], [0.28, 1], [0.6, 0.35]]), drive = key(t, [[0, 0], [0.1, 0], [0.24, 1], [0.6, 0.3]]);
        this.set('leg' + S, lerp(-1.25, -0.5, drive), 0, z * 0.1); W['shin' + S][0] = lerp(1.35, 0.7, drive); this.set('leg' + O, lerp(-0.1, 0.62, drive), 0, -z * 0.1); W['shin' + O][0] = lerp(0.9, 0.22, drive); W['foot' + O][0] = 0.3;
        W.hips[0] = 0.32 * k; W.hips[1] = -z * 0.45 * k; W.spine[0] = lerp(0.6, 0.28, drive) * k; W.spine[1] = -z * 0.3 * k; W.chest[1] = -z * 0.3 * k; W.chest[2] = -z * 0.12; W.head[0] = -0.35; W.head[1] = z * 0.8 * k; // shoulder leads, head to the safe side
        this.set('arm' + S, -0.75, z * 0.3, z * lerp(1.0, 0.35, drive)); W['fore' + S][0] = -1.35;
        this.reach(O, -z * lerp(0.6, 0.1, drive), 1.1, lerp(0.35, 0.62, drive), k, 1, 0.1);
        if (a.made) this.kneel(ss(0.28, 0.5, t) * (1 - ss(D - 0.2, D, t)));
        return 32;
      }
      case 'dive': {
        // Launch flat at the legs, arms out and closing, then stay down a moment.
        const k = key(t, [[0, 0.1], [0.16, 1], [D * 0.68, 1], [D, 0.25]]), w = key(t, [[0, 0.75], [0.22, 0.6], [0.4, -0.12]]);
        W.hips[0] = 1.45 * k; W.spine[0] = 0.02; W.chest[0] = -0.08; W.head[0] = -0.55 * k; W.neck[0] = -0.3 * k; this.wantOff[1] = key(t, [[0, 0], [0.14, -0.36], [0.3, -0.79], [max(0.32, D * 0.68), -0.79], [max(0.4, D), -0.25]]); this.wantOff[2] = 0.3 * k;
        this.lain = k; this.roll = 0; this.back = false;
        this.set('armL', -2.6 * k, 0, w); this.set('armR', -2.6 * k, 0, -w); W.foreL[0] = W.foreR[0] = -key(t, [[0.2, 0.15], [0.42, 0.7]]);
        this.set('leg' + S, 0.12, 0, z * 0.08); this.set('leg' + O, -0.35 * k, 0, -z * 0.12); W['shin' + S][0] = 0.25; W['shin' + O][0] = 0.75 * k; W.footL[0] = W.footR[0] = 0.6 * k;
        return 26;
      }
      case 'tackled': {
        const k = a.fall === false ? 0 : a.big ? key(t, [[0, 0.12], [0.12, 0.45], [0.32, 1]]) : key(t, [[0, 0.06], [0.28, 0.25], [0.6, 1]]), u = 1 - k, st = sin(t * 11) * 0.3;
        if (t < 0.1) this.back = !!a.big || this.backs; // a big hit puts him on his back
        this.lain = k; this.roll = 1; if (k > 0) this.lie(k, s.carrying);
        if (u > 0) { // still on his feet: hunched over the ball, legs fighting
          W.spine[0] += 0.45 * u; W.hips[0] += 0.12 * u; W.head[0] -= 0.2 * u; W.spine[2] += this.side * 0.18 * u;
          W.legL[0] += (-0.4 + st) * u; W.shinL[0] += 0.6 * u; W.legR[0] += (0.05 - st) * u; W.shinR[0] += 0.5 * u; W.legL[2] += 0.12 * u; W.legR[2] -= 0.12 * u; if (s.carrying) this.hug(1);
        }
        this.free = min(this.free, k); // feet on the grass until he goes over
        return 15;
      }
      case 'getup': {
        // From however far down he was, over on to hands and a knee, then up; bent over the ball if he is about to play it.
        const l = (1 - ss(0.05, 0.42, q)) * this.lain, u = ss(0.5, 1, q), mid = (1 - l) * (1 - u);
        if (l > 0) this.lie(l, s.carrying);
        W.hips[0] += 0.75 * mid; W.spine[0] += 0.35 * mid; W.head[0] -= 0.4 * mid; this.wantOff[1] += -0.4 * mid;
        W.legL[0] += -1.95 * mid; W.shinL[0] += 1.55 * mid; W.legR[0] += -0.55 * mid; W.shinR[0] += 1.75 * mid; W.footR[0] += 0.5 * mid;
        if (s.carrying) this.hug(1 - u * 0.6); else { W.armL[0] -= 0.75 * mid; W.armR[0] -= 0.8 * mid; }
        if (a.ptb && u > 0) { this.stoop(u * 0.85); this.hands(0, lerp(0.7, 0.2, u), 0.34, u, 0.1); }
        return 18;
      }
      case 'ptb': {
        // Stooped with the ball on the mark, then a boot over the top rolls it back between his feet to the dummy half,
        // and he straightens up. The roll takes as long as the match gives it: from 0.3 m ahead to 0.75 m behind.
        const T1 = D > 2 ? HEEL : D * 0.6, T0 = T1 * 0.4, p = key(t, [[0, 1], [T0, 0.8], [T1, 0.1], [T1 + 0.2, 0]]), r = key(t, [[0, 0], [T0, 1], [T1, 1], [T1 + 0.28, 0]]), roll = clamp((t - T0) / (T1 - T0), 0, 1);
        this.stoop(p); W.head[0] = 0.12; this.wantTuck = 0;
        this.mix('leg' + S, lerp(-0.85, 0.42, roll), 0, z * -0.05, r); this.mix('shin' + S, lerp(1.0, 0.75, roll), 0, 0, r); W['foot' + S][0] = lerp(-0.1, 0.3, roll) * r;
        this.mix('leg' + O, -0.24, 0, -z * 0.12, r); this.mix('shin' + O, 0.34, 0, 0, r);
        for (const [Q, , zz] of LEGS) { this.set('arm' + Q, -0.25, 0, zz * (0.25 + 0.4 * r)); W['fore' + Q][0] = -0.6; }
        if (t < T0) this.hands(0, 0.15, 0.36, 1 - t / T0, 0.1);
        this.toFloor = 1; this.floor[0] = 0; this.floor[1] = lerp(0.3, -0.75, roll); this.floor[2] = (this.floor[1] - 0.3) / 0.095;
        return 24;
      }
      case 'pickup': {
        // Dummy half, or anyone gathering a loose ball: down to it, both hands on it at `hit`, and away.
        const h = a.hit ?? 0.14, k = key(t, [[0, 0.8], [h, 1], [h + 0.05, 1], [h + 0.26, 0.05]]), up = ss(h + 0.03, h + 0.24, t);
        this.crouch(0.72 * k, 0.3 * k); W.hips[0] = 0.72 * k; W.spine[0] = 0.55 * k; W.chest[0] = 0.18 * k; W.head[0] = -0.4 * k; this.wantTuck = 0;
        this.hands(0, lerp(0.14, 1.02, up), lerp(0.42, 0.36, up), 1, 0.1); this.toFloor = 1 - ss(h, h + 0.05, t); this.floor[0] = 0; this.floor[1] = 0.42;
        return 30;
      }
      case 'catch': {
        this.wantTuck = 0;
        if (a.high) {
          const air = sin(clamp(q * 1.05, 0, 1) * PI), up = 1 - ss(0.45, 0.8, q);
          this.wantOff[1] = 0.42 * air; W.spine[0] = -0.08 * up + 0.2 * (1 - up); W.head[0] = -0.5 * up;
          this.set('leg' + S, -1.15 * air - 0.1, 0, z * 0.08); W['shin' + S][0] = 1.35 * air + 0.2; W['leg' + O][0] = 0.1; W['shin' + O][0] = 0.35 * air + 0.15; W.footL[0] = W.footR[0] = 0.4 * air;
          this.hands(0, lerp(1.2, 2.02, up) + 0.42 * air * up, lerp(0.26, 0.24, up), 1, 0.1);
        } else {
          const k = ss(0.1, 0.75, q); W.spine[0] += 0.12; W.head[0] += 0.12;
          this.hands(0, lerp(1.28, 1.12, k), lerp(0.48, 0.26, k), 1, lerp(0.13, 0.1, k));
        }
        return 28;
      }
      case 'step': {
        const k = sin(q * PI), d = a.side || 1, F = d > 0 ? 'L' : 'R', G = d > 0 ? 'R' : 'L'; // F: the side he goes to
        if (a.kind === 'fend') {
          // Straight arm into the tackler; the ball goes under the other arm.
          const e = key(t, [[0, 0.2], [0.12, 1], [D * 0.75, 1], [D, 0.3]]); this.arm = -d; this.wantTuck = 1; this.cradle(G, 1);
          this.reach(F, d * 0.5, 1.38, 0.55, e, 0.6, 0.6); W['hand' + F][0] = -1.1 * e; W.chest[1] = d * 0.35 * e; W.spine[0] += 0.08; W.hips[2] += -d * 0.1 * e; W.head[1] = d * 0.4;
        } else if (a.kind === 'spin') {
          // The match turns him; tight and low with the ball wrapped up.
          this.hug(1); this.crouch(0.3 * k + 0.06, 0.3 * k); W.spine[0] = 0.34 * k; W.hips[2] += d * 0.16 * k; W.chest[1] = d * 0.45 * k; W.head[1] = d * 0.7 * k;
        } else if (a.kind === 'dummy') {
          this.wantTuck = 0; W.chest[1] = d * key(q, [[0, -0.15], [0.45, 0.5], [1, 0]]); W.head[1] = d * 0.8 * k;
          this.hands(d * key(q, [[0, -0.08], [0.45, 0.42], [0.62, 0.4], [1, 0]]), key(q, [[0, 1.08], [0.5, 1.16], [1, 1.12]]), 0.36, 1, 0.1);
        } else {
          // Sidestep: plant wide on the far foot, drop the hips, push off to `side`.
          W.hips[2] += -d * 0.42 * k; W.chest[2] = d * 0.22 * k; W.chest[1] = -d * 0.25 * k; W.spine[0] += 0.12 * k;
          W['leg' + G][0] = lerp(W['leg' + G][0], -0.45, k); W['leg' + G][2] = -d * 0.25 * k; W['shin' + G][0] = lerp(W['shin' + G][0], 0.8, k); W['leg' + F][0] = lerp(W['leg' + F][0], -0.75, k); W['shin' + F][0] = lerp(W['shin' + F][0], 1.25, k);
          this.arm = d; this.wantTuck = 1; W['arm' + G][2] = -d * 0.9 * k;
        }
        return 26;
      }
      case 'down': {
        // Bumped off. He stays there; the getup that follows takes him from it.
        const k = (a.fall === false ? 0.35 : 1) * ss(0, 0.24, t), m = 4 * k * (1 - k); this.lain = k; this.roll = 1; if (t < 0.1) this.back = this.backs;
        this.lie(k, s.carrying); W.legL[0] -= 0.9 * m; W.shinL[0] += 0.9 * m; W.spine[0] += 0.3 * m; this.free = min(this.free, ss(0, 0.3, k));
        return 20;
      }
      case 'ground': {
        // Full-length dive with the ball reaching for the line, then planted under both hands.
        const k = key(t, [[0, 0.15], [0.2, 1], [1.4, 1], [2, 0.6]]);
        W.hips[0] = 1.5 * k; W.chest[0] = -0.12 * k; W.neck[0] = -0.35 * k; W.head[0] = -0.4 * k; this.wantOff[1] = key(t, [[0, 0], [0.16, -0.3], [0.38, -0.8]]); this.wantOff[2] = 0.35 * k; this.wantTuck = 0; this.lain = k; this.roll = 0; this.back = false;
        this.set('armL', -2.85 * k, 0, -0.02); this.set('armR', -2.85 * k, 0, 0.02); W.foreL[0] = W.foreR[0] = -0.12;
        this.set('legL', 0.12, 0, 0.12); this.set('legR', -0.1, 0, -0.14); W.shinL[0] = 0.5 * k; W.shinR[0] = 0.25; W.footL[0] = W.footR[0] = 0.7 * k;
        return 24;
      }
      case 'scrum': {
        // Bound over the next man's shoulders, back flat, legs pumping.
        const st = sin(this.t * 4.2 + this.seed * 5) * 0.16, p = sin(this.t * 1.9 + this.seed) * 0.04;
        W.hips[0] = 1.02 + p; W.spine[0] = 0.24; W.chest[0] = 0.08; W.head[0] = -0.35; W.neck[0] = -0.25; W.hips[1] = W.hips[2] = W.chest[1] = 0;
        this.set('legL', -1.32 + st, 0, 0.12); this.set('legR', -0.98 - st, 0, -0.12); W.shinL[0] = 0.85; W.shinR[0] = 0.68; W.footL[0] = -0.4; W.footR[0] = 0.15;
        this.set('armL', -0.55, 0, 1.25); this.set('armR', -0.55, 0, -1.25); W.foreL[0] = W.foreR[0] = -0.45;
        return 14;
      }
      case 'celebrate': {
        if (a.style && a.style !== 'plane' && a.style !== 'leap') return this.cheer(a.style, s, t);
        const k = ss(0, 0.35, t), jump = t > 2 ? max(0, sin((t - 2) * 6.5)) : 0, spread = t < 2;
        // Arms out like a plane on the run, then leaping with fists up. The ball, if he has it, stays under one arm.
        for (const [Q, , zz] of LEGS) { this.set('arm' + Q, spread ? -0.1 : -2.5, 0, zz * (spread ? 1.45 : 0.35) * k); W['fore' + Q][0] = spread ? -0.12 : -0.5 - jump * 0.3; }
        if (s.carrying) { this.wantTuck = 1; this.cradle(this.arm > 0 ? 'L' : 'R', 1); }
        W.head[0] = -0.3; W.spine[0] = -0.06; this.wantOff[1] = jump * 0.36;
        if (jump > 0) W.shinL[0] = W.shinR[0] = 0.75 * jump;
        return 14;
      }
    }
  }

  // Try celebrations other than the plane (act.style): slide, dance, flex, spin. Each eases in from the run and holds.
  cheer(style, s, t) {
    const W = this.want, k = ss(0, 0.5, t), S = this.arm > 0 ? 'L' : 'R';
    if (style === 'slide') { // down on to both knees, arms spread, head back, sliding on
      for (const [Q, , z] of LEGS) { this.mix('leg' + Q, 0.02, 0, z * 0.12, k); this.mix('shin' + Q, 1.5, 0, 0, k); this.mix('foot' + Q, 0.5, 0, 0, k); }
      this.mix('hips', 0, 0, 0, k); this.mix('spine', -0.12, 0, 0, k); this.mix('chest', -0.1, 0, 0, k); this.mix('head', -0.55, 0, 0, k);
      this.mix('armL', -0.2, 0, 1.4, k); this.mix('armR', -0.2, 0, -1.4, k); this.mix('foreL', -0.1, 0, 0, k); this.mix('foreR', -0.1, 0, 0, k);
      this.wantOff[2] = 0.35 * ss(0.6, 3, t);
    } else if (style === 'dance') { // hips swaying side to side, knees giving on the beat, fists pumping
      const w = sin(t * 5.2);
      this.mix('hips', 0.02, 0, w * 0.22, k); this.mix('spine', 0.04, -w * 0.12, -w * 0.1, k); this.mix('chest', 0.03, w * 0.22, 0, k); this.mix('head', -0.15, -w * 0.2, 0, k);
      for (const [Q, , z] of LEGS) {
        const bob = max(0, sin(t * 5.2 + (Q === 'L' ? 0 : PI))), pump = sin(t * 5.2 + (Q === 'L' ? PI : 0));
        this.mix('leg' + Q, -0.22 - 0.75 * bob, 0, z * (0.1 + 0.12 * bob), k); this.mix('shin' + Q, 0.42 + 1.15 * bob, 0, 0, k); this.mix('foot' + Q, -0.18 + 0.3 * bob, 0, 0, k); // knees up, one after the other
        this.mix('arm' + Q, -1.5 - 0.75 * pump, 0, z * 0.45, k); this.mix('fore' + Q, -1.35 + 0.35 * pump, 0, 0, k);
      }
      this.wantOff[1] = 0.05 * k * abs(w);
    } else if (style === 'flex') { // stops square, feet apart, arms bent up and out, chest out
      const pump = sin(t * 4) * 0.12;
      for (const [Q, , z] of LEGS) { this.mix('leg' + Q, 0, 0, z * 0.2, k); this.mix('shin' + Q, 0.02, 0, 0, k); this.mix('foot' + Q, 0, 0, 0, k); this.mix('arm' + Q, -0.1, 0, z * 1.05, k); this.mix('fore' + Q, 0, 0, z * (1.5 + pump), k); }
      this.mix('hips', 0, 0, 0, k); this.mix('spine', -0.14, 0, 0, k); this.mix('chest', -0.18, 0, 0, k); this.mix('head', -0.25, 0, 0, k);
    } else if (style === 'spin') { // a full turn on the spot with one arm up, then that arm points to the sky
      W.hips[0] = 0; W.hips[1] = key(t, [[0, 0], [0.4, 0], [2.2, 2 * PI], [4, 2 * PI]]); W.hips[2] = 0; W.spine[0] = 0; W.chest[0] = 0.02;
      this.set('armL', key(t, [[0, 0], [0.5, -2.9], [2.6, -2.9], [2.9, -3.05]]), 0, 0.12); W.foreL[0] = -0.05;
      this.set('armR', -0.25, 0, -0.5); W.foreR[0] = -0.4;
      return 26;
    } else return;
    if (s.carrying) { this.wantTuck = 1; this.cradle(S, 1); }
    return 16;
  }

  // Where the ball is while this player has it: pos (centre) and dir (its long axis), in the world. lift: how high
  // its centre sits on the grass. Returns the turn about its own axis, for the roll of a play-the-ball.
  socket(pos, dir, lift = 0.095) {
    const B = this.m.bones, g = this.m.group, k = this.m.scale, S = this.arm > 0 ? 'L' : 'R', t = ss(0.15, 0.85, this.tuck); let turn = 0;
    B.chest.updateWorldMatrix(true, false);
    for (const n of ARMS) B[n].updateWorldMatrix(false, false);
    const L = _a.set(0, -0.085, 0.015).applyMatrix4(B.handL.matrixWorld), R = _b.set(0, -0.085, 0.015).applyMatrix4(B.handR.matrixWorld);
    // Between the palms, pointing ahead and up.
    pos.addVectors(L, R).multiplyScalar(0.5); _v.subVectors(L, R).normalize();
    dir.setFromMatrixColumn(g.matrixWorld, 2); dir.y += 0.7; dir.addScaledVector(_v, -dir.dot(_v)).normalize();
    if (t > 0.01) { // along the forearm, against the ribs
      _n.setFromMatrixPosition(B['fore' + S].matrixWorld); _m.copy(S === 'L' ? L : R).sub(_n);
      _c.set(-this.arm * 0.88, 0.47, 0).transformDirection(B.chest.matrixWorld);
      pos.lerp(_n.addScaledVector(_m, 0.52).addScaledVector(_c, 0.118 * k), t); dir.lerp(_m.normalize(), t).normalize();
    }
    if (this.toFoot > 0) { const f = B['foot' + this.kicker]; f.updateWorldMatrix(true, false); pos.lerp(_n.set(0, 0.06, 0.2).applyMatrix4(f.matrixWorld), this.toFoot); }
    if (this.toFloor > 0) {
      _n.set(this.floor[0] * k, 0, this.floor[1] * k).applyMatrix4(g.matrixWorld); _n.y = lift; pos.lerp(_n, this.toFloor);
      if (this.floor[2]) { dir.lerp(_m.setFromMatrixColumn(g.matrixWorld, 0), this.toFloor).normalize(); turn = this.floor[2] * this.toFloor; }
    }
    if (pos.y < lift) pos.y = lift;
    return turn;
  }
}
const ARMS = ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'];

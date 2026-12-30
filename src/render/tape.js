// The replay: remembers how the last stretch of a match was drawn, and draws it again (from ComPete).
// It keeps the picture, not the match: where every bone, the ball and the camera were, 30 times a second. So it can stop,
// run slowly and go backwards, and the paused match is never touched.
//   view.tape = new Tape(view)   from then on view.js calls note() and record()
//   tape.open(); tape.seek(t); tape.running = true; tape.speed = 0.25; tape.close()
import * as T from '../../vendor/three.js';

const RATE = 30, HEAD = 24; // numbers a frame before the players: ball 8, camera 8, light 6, tee 2
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
const MARKED = { try: 'Try', field: 'Field goal' }; // moments with a name on the time line

// Turn a towards b, both quaternions, and leave the result in o.
function turn(o, a, b, k, u) {
  const s = a[k] * b[k] + a[k + 1] * b[k + 1] + a[k + 2] * b[k + 2] + a[k + 3] * b[k + 3] < 0 ? -u : u, r = 1 - u;
  return o.set(a[k] * r + b[k] * s, a[k + 1] * r + b[k + 1] * s, a[k + 2] * r + b[k + 2] * s, a[k + 3] * r + b[k + 3] * s).normalize();
}
const _q = new T.Quaternion(), _e = new T.Euler();

export class Tape {
  constructor(view) {
    this.v = view; this.keep = view.quality === 'low' ? 20 : 30; // seconds
    this.frames = []; this.marks = []; this.now = 0; this.playing = this.running = false; this.speed = 1; this.t = 0;
    this.names = Object.keys(view.players[0].mesh.bones); this.each = 14 + this.names.length * 4; this.size = HEAD + this.each * view.players.length;
    this.known = new WeakMap(); this.bones = (mesh) => { let l = this.known.get(mesh); if (!l) this.known.set(mesh, (l = this.names.map((n) => mesh.bones[n]))); return l; }; // a clone (powers.js) has a body of its own
  }
  get start() { return this.frames[0]?.t ?? 0; }
  get end() { return this.frames.at(-1)?.t ?? 0; }
  get length() { return this.end - this.start; }
  get moments() { return this.marks.filter((m) => m.t >= this.start); }

  note(ev) { for (const e of ev) { const name = e.type === 'try' ? MARKED.try : e.type === 'goal' && e.kind === 'field' && e.good ? MARKED.field : null; if (name) this.marks.push({ t: this.now, name }); } if (this.marks.length > 12) this.marks.shift(); }

  // Called after each picture of the running match.
  record(dt, cut) {
    if (!(dt > 0) || this.playing || this.over) return; this.now += dt; this.cut ||= cut; const last = this.frames.at(-1);
    if (last && this.now - last.t < 1 / RATE - 0.004) return;
    const v = this.v, m = v.m, old = this.frames[0] && this.now - this.frames[0].t > this.keep ? this.frames.shift() : null, d = old?.d ?? new Float32Array(this.size), b = v.ball, c = v.cam, s = v.sun;
    b.position.toArray(d, 0); b.quaternion.toArray(d, 3); d[7] = b.scale.x; c.position.toArray(d, 8); c.quaternion.toArray(d, 11); d[15] = c.fov; s.position.toArray(d, 16); s.target.position.toArray(d, 19); d[22] = v.tee.visible ? v.tee.position.x : 999; d[23] = v.tee.position.z;
    v.players.forEach((p, i) => {
      let k = HEAD + i * this.each; const g = p.mesh.group, G = p.mesh.grasp; d[k++] = m.players[i].bin > 0 && !m.players[i].ko ? 0 : m.players[i].ko ? 2 : 1; g.position.toArray(d, k); d[k + 3] = g.rotation.y; p.mesh.bones.hips.position.toArray(d, k + 4); k += 7;
      d[k++] = G?.L.x ?? 0; d[k++] = G?.L.y ?? 0; d[k++] = G?.R.x ?? 0; d[k++] = G?.R.y ?? 0; d[k++] = g.rotation.x; d[k++] = g.rotation.z;
      for (const B of this.bones(p.mesh)) { B.quaternion.toArray(d, k); k += 4; }
    });
    this.frames.push({ t: this.now, d, cut: !last || this.cut, joy: v.joy, sky: m.ball.comet?.t, mars: m.mars && { ...m.mars }, near: v.stadium.near.visible, hit: v.hit && { ...v.hit } }); this.cut = false;
  }

  // Start from a little before the last try, or else from ten seconds ago.
  open() {
    const v = this.v, c = v.cam, at = this.moments.at(-1)?.t; this.was = { ball: v.ball.position.clone(), turn: v.ball.quaternion.clone(), scale: v.ball.scale.x, fov: c.fov, tee: v.tee.visible, hips: v.players.map((p) => p.mesh.bones.hips.position.clone()) };
    this.playing = this.running = true; this.speed = 1; this.clock = performance.now(); this.seek(at === undefined ? this.end - 10 : at - 6);
  }
  seek(t) { this.t = clamp(t, this.start, this.end); }
  close() {
    if (!this.playing) return; const v = this.v, w = this.was; this.playing = this.running = false;
    v.ball.position.copy(w.ball); v.ball.quaternion.copy(w.turn); v.ball.scale.setScalar(w.scale); v.tee.visible = w.tee; v.players.forEach((p, i) => p.mesh.bones.hips.position.copy(w.hips[i])); v.lensW = 0; v.snap = true; this.cut = true;
  }

  // The last frame at or before t.
  find(t) { let a = 0, b = this.frames.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.frames[m].t <= t) a = m; else b = m - 1; } return a; }

  // Called by view.draw() in place of drawing the match.
  draw() {
    const v = this.v, now = performance.now(), real = Math.min(0.1, (now - this.clock) / 1000), from = this.t; this.clock = now;
    if (this.running) { this.t = Math.min(this.end, this.t + real * this.speed); if (this.t >= this.end) this.running = false; }
    const dt = this.t - from, n = this.find(this.t), f = this.frames[n], g = this.frames[n + 1] ?? f, u = g === f || g.cut ? 0 : clamp((this.t - f.t) / (g.t - f.t), 0, 1), a = f.d, b = g.d;
    const mid = (o, k, far) => { const w = Math.hypot(b[k] - a[k], b[k + 1] - a[k + 1], b[k + 2] - a[k + 2]) > far ? 0 : u; o.set(lerp(a[k], b[k], w), lerp(a[k + 1], b[k + 1], w), lerp(a[k + 2], b[k + 2], w)); return w; };
    mid(v.ball.position, 0, 4); turn(v.ball.quaternion, a, b, 3, u); v.ball.scale.setScalar(a[7]); v.tee.visible = a[22] < 900; if (v.tee.visible) v.tee.position.set(a[22], 0, a[23]);
    v.players.forEach((p, i) => {
      const G = p.mesh.group, H = p.mesh.grasp; let k = HEAD + i * this.each; G.visible = a[k++] > 0; G.rotation.set(0, 0, 0); if (!G.visible) return;
      const w = mid(G.position, k, 1.5), d = b[k + 3] - a[k + 3]; G.rotation.y = a[k + 3] + Math.atan2(Math.sin(d), Math.cos(d)) * w; mid(p.mesh.bones.hips.position, k + 4, 9); k += 7;
      if (a[k + 4] || a[k + 5] || b[k + 4] || b[k + 5]) { _q.setFromEuler(_e.set(b[k + 4], b[k - 4], b[k + 5])); G.rotation.set(a[k + 4], a[k - 4], a[k + 5]); G.quaternion.slerp(_q, w); } // turning over in the air
      if (H) { H.L.x = lerp(a[k], b[k], w); H.L.y = lerp(a[k + 1], b[k + 1], w); H.R.x = lerp(a[k + 2], b[k + 2], w); H.R.y = lerp(a[k + 3], b[k + 3], w); } k += 6;
      for (const B of this.bones(p.mesh)) { turn(B.quaternion, a, b, k, w); k += 4; }
    });
    v.comet?.again(f.sky === undefined ? -1 : f.sky + (g.sky > f.sky ? (g.sky - f.sky) * u : 0)); v.mars?.again(f.mars && { ...f.mars, t: g.mars ? lerp(f.mars.t, g.mars.t, u) : f.mars.t }); v.mars?.stunned((i) => a[HEAD + i * this.each] === 2); v.lamps?.update(v.players); for (const m of v.marks) m.visible = false;
    const c = v.cam; v.stadium.near.visible = !!v.free || f.near;
    if (v.free) v.free.place(v); else { const w = mid(c.position, 8, 2.5); turn(c.quaternion, a, b, 11, w); c.fov = lerp(a[15], b[15], w); c.updateProjectionMatrix(); v.lensW = 0; mid(v.sun.position, 16, 2.5); mid(v.sun.target.position, 19, 2.5); }
    v.stadium.update(this.running ? real * this.speed : 0, f.joy, f.hit && { ...f.hit, age: f.hit.age + this.t - f.t }); v.fx.update(dt || 1e-4); v.rain?.update(this.running ? real * this.speed : 0, c.position.x, c.position.z);
    v.show(this.running ? real : 0, f.cut || dt < 0);
  }
}

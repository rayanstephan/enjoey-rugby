// What Ridiculous Mode's comet bomb looks like: the fire round the ball, the big picture from far away, the hole in the ground, the earth thrown
// up, and the players blasted into the sky. view.js makes one of these only for a ridiculous match. How it flies: src/sim/comet.js.
import * as T from '../../vendor/three.js';
import { COMET, flightTime, lapOf } from '../sim/comet.js';
import { Globe, makeVeil } from './globe.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const P1 = new T.Vector3(), L1 = new T.Vector3(), M1 = new T.Matrix4(), Q1 = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), R = (a) => (Math.random() - 0.5) * 2 * a;

function paint(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
const glowMap = () => paint(128, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(0.18, 'rgba(255,226,120,.95)'); r.addColorStop(0.45, 'rgba(255,120,20,.5)'); r.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
// Bare earth, darkest in the middle, with cracks running out into the grass.
const holeMap = () => paint(512, (g, s) => {
  const m = s / 2, r = g.createRadialGradient(m, m, 4, m, m, m * 0.62); r.addColorStop(0, 'rgba(12,8,5,1)'); r.addColorStop(0.45, 'rgba(34,22,13,1)'); r.addColorStop(0.72, 'rgba(84,58,34,1)'); r.addColorStop(0.9, 'rgba(96,70,42,.75)'); r.addColorStop(1, 'rgba(96,70,42,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) { const a = Math.random() * 7, d = m * (0.25 + Math.random() * 0.42), q = 2 + Math.random() * 7; g.fillStyle = Math.random() < 0.5 ? 'rgba(40,26,15,.7)' : 'rgba(122,92,58,.6)'; g.beginPath(); g.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, q, 0, 7); g.fill(); }
  g.lineCap = 'round'; for (let i = 0; i < 17; i++) { let a = (i / 17) * Math.PI * 2 + R(0.12), x = m + Math.cos(a) * m * 0.3, y = m + Math.sin(a) * m * 0.3, w = 8 + Math.random() * 6; const n = 5 + ((Math.random() * 4) | 0); for (let k = 0; k < n; k++) { a += R(0.42); const l = m * 0.115, X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = 'rgba(16,10,6,.95)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; w *= 0.66; } }
});

export class CometShow {
  constructor(view) {
    this.v = view; const s = view.scene, low = view.quality === 'low';
    this.map = glowMap(); this.hole = holeMap(); const add = (o) => new T.Sprite(new T.SpriteMaterial({ map: this.map, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, transparent: true, opacity: o }));
    this.glow = add(1); this.flash = add(1); this.tail = Array.from({ length: low ? 16 : 26 }, () => add(1)); this.glow.visible = this.flash.visible = false; for (const t of this.tail) { t.visible = false; s.add(t); } s.add(this.glow, this.flash); this.past = [];
    this.ring = new T.Mesh(new T.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff3b1a', transparent: true, opacity: 0.9, depthWrite: false, fog: false, toneMapped: false })); this.ring.position.y = 0.05; this.ring.visible = false; this.ring.renderOrder = 2; s.add(this.ring);
    this.light = new T.PointLight('#ff8a30', 0, 60, 1.6); s.add(this.light);
    this.holes = []; this.clodGeo = new T.DodecahedronGeometry(1, 0); this.earth = [new T.MeshStandardMaterial({ color: '#4a3220', roughness: 1 }), new T.MeshStandardMaterial({ color: '#3f5a22', roughness: 1 })]; this.flying = []; this.age = 99; this.w = 0; this.far = view.cam.far; this.count = 0;
    this.globe = new Globe(this.map, low); this.veil = makeVeil(); s.add(this.veil); this.lap = -1; // the Earth, and the cloud it goes up through and comes down through
    this.cam = { p: new T.Vector3(), l: new T.Vector3(), fov: 50, on: false };
  }
  get on() { return !!this.v.m.ball.comet; }

  // --- the picture. Called after the ordinary camera has been placed; w is how much of this one is shown.
  shot(dt, bx, by, bz) {
    const v = this.v, c = v.m.ball.comet, C = this.cam; if (c) { this.last = c; this.age = 0; } else this.age += dt; const want = c || this.age < 1.5 ? 1 : 0;
    this.w = clamp(this.w + (want ? dt / 0.55 : -dt / 0.9), 0, 1); const air = v.scene.fog; this.fog ??= [air.near, air.far]; this.above = false; if (!this.w || !this.last) { this.lap = -1; this.veil.visible = false; if (this.k > 1) { this.scale(1); if (!v.look || v.look === 'side') [air.near, air.far] = this.fog; } return; } air.near = 3000; air.far = 6000;
    const k = this.last, t = c ? c.t : flightTime, dx = k.x - k.x0, dz = k.z - k.z0, D = Math.hypot(dx, dz) || 1, ux = dx / D, uz = dz / D, tall = v.w < v.h;
    // 1: up behind the kick and back until the whole flight is in the picture. 2: down with it, to stand near the place where it lands.
    const out = ss(0.1, COMET.up * 0.85, t), F0 = COMET.up + COMET.space, down = t >= F0, land = ss(F0 + 0.25, flightTime - 0.12, t), mx = (k.x + k.x0) / 2, mz = (k.z + k.z0) / 2, back = tall ? 470 : 430, up = tall ? 135 : 108, eye = tall ? 60 : 108; // held upright the buttons cover the bottom: the whole flight goes above them
    P1.set(lerp(k.x0 - ux * 16, mx - ux * back, out), lerp(7, up, out), lerp(k.z0 - uz * 16, mz - uz * back, out)); L1.set(lerp(bx, mx, out * 0.9), lerp(by, eye, out), lerp(bz, mz, out * 0.9));
    if (!down) { P1.set(k.x0 - ux * (15 + by * 0.42) + (bx - k.x0), 7 + by * 1.55, k.z0 - uz * (15 + by * 0.42) + (bz - k.z0)); L1.set(bx, by * lerp(1, 0.55, out), bz); } // up with it: straight up over the stadium, and the ground shrinks away
    if (land > 0) { P1.lerp(M1n.set(k.x - ux * 25 - uz * 9, 9.5, k.z - uz * 25 + ux * 9), land); L1.lerp(M2n.set(k.x, Math.min(by, 14) * 0.55 + 0.8, k.z), land); }
    C.p.copy(P1); C.l.copy(L1); C.fov = down ? lerp(tall ? 66 : 50, tall ? 62 : 42, land) : 58; this.space(t); this.veil.set(down ? 1 - ss(F0, F0 + 0.4, t) : ss(COMET.up - 0.4, COMET.up - 0.02, t), v.w / v.h, down ? 0 : ss(COMET.up - 0.6, COMET.up, t));
    this.above = P1.y > 24; /* from up there the near stand is seen too */ const e = this.w * this.w * (3 - 2 * this.w), q = v.shake; v.cam.position.lerp(P1, e); if (q > 0.02) { v.cam.position.x += R(q * 0.5) * e; v.cam.position.y += R(q * 0.4) * e; }
    M1.lookAt(v.cam.position, L1, UP); v.cam.quaternion.slerp(Q1.setFromRotationMatrix(M1), e); v.lens(lerp(v.cam.fov, C.fov, e)); v.lensW = 0; this.scale(1 + 5 * e + (down ? 0 : by / 60));
  }
  // While it is round the other side of the world the picture is the Earth. t: seconds since the kick.
  space(t) { const v = this.v, S = COMET.space, q = t - COMET.up; this.lap = lapOf(t); if (this.lap >= 0) this.globe.set(this.lap, v.w, v.h, Math.max(1 - ss(0, 0.45, q), ss(S - 0.36, S - 0.02, q)), q < 1 ? 1 - ss(0, 0.6, q) : ss(S - 0.5, S, q)); }
  // What to draw instead of the stadium, or null.
  get away() { return this.lap >= 0 && !this.v.free ? this.globe : null; }
  // From so far away the sky has to be further off, and the air clear.
  scale(k) { const v = this.v; if (Math.abs((this.k ?? 1) - k) < 0.01) return; v.cam.near = 0.5 * Math.max(1, k - 5); /* from high up, or grass and lines flicker through each other */ this.k = k; v.sky.scale.setScalar(k); v.cam.far = this.far * k; v.cam.updateProjectionMatrix(); }

  // --- every picture
  update(dt) {
    const v = this.v, m = v.m, c = m.ball.comet, B = v.ball.position, t = performance.now() / 1000, size = Math.max(1, v.cam.position.distanceTo(B) * 0.03);
    if (!c) this.lap = -1; this.glow.visible = !!c; this.ring.visible = !!c;
    if (c) {
      if (this.lap >= 0) this.past.length = 0; const fall = ss(COMET.up + COMET.space - 0.2, COMET.up + COMET.space + 0.5, c.t), s = lerp(1.1, 2.4, fall) * size * (1 + 0.12 * Math.sin(t * 41)); this.glow.position.copy(B); this.glow.scale.setScalar(s * 1.7);
      if (dt > 0) { this.past.unshift(B.clone()); if (this.past.length > 60) this.past.length = 60; }
      this.tail.forEach((q, i) => { const n = this.past.length - 1, go = Math.min(n, 0.4 + i * lerp(0.28, 0.9, fall)), i0 = Math.floor(go), at = this.past[i0]; q.visible = n > 1; if (!at) return; q.position.copy(at).lerp(this.past[Math.min(n, i0 + 1)], go - i0); q.position.x += R(0.18 * s); q.position.y += R(0.18 * s); q.position.z += R(0.18 * s); const f = 1 - i / this.tail.length; q.scale.setScalar(s * (0.35 + 1.1 * f)); q.material.opacity = f * lerp(0.35, 0.95, fall); });
      const near = clamp((flightTime - c.t) / flightTime, 0, 1), r = COMET.hit * (1 + 1.6 * near) * (1 + 0.08 * Math.sin(t * 16)) * Math.max(1, v.cam.position.distanceTo(P1.set(c.x, 0, c.z)) / 70); this.ring.position.set(c.x, 0.06, c.z); this.ring.scale.set(r, 1, r); this.ring.material.opacity = 0.55 + 0.4 * Math.sin(t * 16);
      this.light.position.copy(B); this.light.intensity = 900 * fall; if (fall > 0.3) v.shake = Math.max(v.shake, 0.25 * ss(0.4, 1, (c.t - COMET.up - COMET.space) / COMET.down));
    } else { if (this.past.length) { this.past.length = 0; for (const q of this.tail) q.visible = false; } this.light.intensity *= Math.exp(-dt * 6); if (this.light.intensity < 1) this.light.intensity = 0; }
    if (this.flash.visible) { this.boom += dt; const k = this.boom / 0.55; this.flash.scale.setScalar(5 + 34 * Math.sqrt(k)); this.flash.material.opacity = Math.max(0, 1 - k); if (k >= 1) this.flash.visible = false; if (this.boom < 0.45) v.shake = Math.max(v.shake, 1.5 * (1 - this.boom / 0.45)); }
    for (let i = this.flying.length - 1; i >= 0; i--) { const q = this.flying[i]; if (!(dt > 0)) break; q.v.y -= 15 * dt; q.o.position.addScaledVector(q.v, dt); q.o.rotation.x += q.s * dt; q.o.rotation.z += q.s * 0.7 * dt; if (q.o.position.y < q.r * 0.4 && q.v.y < 0) { q.o.position.y = q.r * 0.4; if (Math.abs(q.v.y) > 4) { q.v.y *= -0.25; q.v.x *= 0.5; q.v.z *= 0.5; } else { this.flying.splice(i, 1); } } }
    if (this.bits?.length && this.age > 7 && !c) { for (const o of this.bits) v.scene.remove(o); this.bits.length = 0; this.flying.length = 0; } // the loose earth is cleared away, the hole stays
    this.dig();
  }
  // In a replay (tape.js): the fire goes with the ball wherever it is that high.
  again(t = -1) { this.lap = -1; if (t >= 0) this.space(t); this.veil.visible = false; const B = this.v.ball.position, on = B.y > 14; for (const q of this.tail) q.visible = false; this.ring.visible = this.flash.visible = false; this.light.intensity = 0; this.glow.visible = on; if (on) { this.glow.position.copy(B); this.glow.scale.setScalar(Math.max(1, this.v.cam.position.distanceTo(B) * 0.03) * 3); } }
  // The holes in the ground are part of the match, so a friend who joins later sees them too.
  dig() {
    const list = this.v.m.craters ?? []; const key = list.map((h) => h.x.toFixed(1) + h.z.toFixed(1)).join(); if (key === this.key) return; this.key = key;
    for (const h of this.holes) if (!list.some((c) => Math.abs(c.x - h.x) + Math.abs(c.z - h.z) < 0.2)) h.dead = true; this.holes = this.holes.filter((h) => { if (h.dead) { this.v.scene.remove(h.g); h.mat.dispose(); h.geo.dispose(); } return !h.dead; });
    for (const c of list) if (!this.holes.some((h) => Math.abs(c.x - h.x) + Math.abs(c.z - h.z) < 0.2)) {
      const g = new T.Group(), mat = new T.MeshStandardMaterial({ map: this.hole, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), geo = new T.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), d = new T.Mesh(geo, mat); d.rotation.y = Math.random() * 6; d.receiveShadow = true; d.renderOrder = 1; d.position.y = 0.012; g.add(d);
      for (let i = 0; i < 34; i++) { const a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 1.5, s = 0.1 + Math.random() * Math.random() * 0.38, o = new T.Mesh(this.clodGeo, this.earth[Math.random() < 0.72 ? 0 : 1]); o.position.set(Math.cos(a) * r, s * 0.3, Math.sin(a) * r); o.scale.set(s, s * 0.7, s); o.rotation.set(Math.random() * 6, Math.random() * 6, 0); o.castShadow = this.v.quality !== 'low'; g.add(o); }
      g.position.set(c.x, 0, c.z); this.v.scene.add(g); this.holes.push({ x: c.x, z: c.z, g, mat, geo });
    }
  }
  hit(e) {
    const v = this.v, low = v.quality === 'low'; this.flash.visible = true; this.boom = 0; this.flash.position.set(e.x, 1.2, e.z); this.flash.scale.setScalar(5); this.light.position.set(e.x, 3, e.z); this.light.intensity = 2600; v.shake = 1.5;
    for (let i = 0; i < (low ? 40 : 90); i++) { const a = Math.random() * 6.3, s = 3 + Math.random() * 9; v.fx.emit(e.x + Math.cos(a), 0.3, e.z + Math.sin(a), Math.cos(a) * s, 2 + Math.random() * 9, Math.sin(a) * s, 1 + Math.random() * 1.3, 0.8, 4.5, Math.random() < 0.6 ? '#6b5136' : '#a08a66', 0.6, 0, -2, 1.6); }
    for (let i = 0; i < (low ? 26 : 46); i++) { const o = new T.Mesh(this.clodGeo, this.earth[Math.random() < 0.6 ? 0 : 1]), a = Math.random() * 6.3, s = 3 + Math.random() * 9, r = 0.09 + Math.random() * 0.3; o.scale.setScalar(r); o.position.set(e.x + Math.cos(a), 0.3, e.z + Math.sin(a)); v.scene.add(o); this.flying.push({ o, r, s: R(12), v: new T.Vector3(Math.cos(a) * s, 6 + Math.random() * 11, Math.sin(a) * s) }); this.bits = (this.bits ?? []); this.bits.push(o); }
    while (this.bits.length > 140) v.scene.remove(this.bits.shift());
  }
  // A player on his way out of the stadium: how high, and turning over and over. At the end he is a twinkle in the sky.
  static fly(t) { return { y: 23 * t - 3.2 * t * t, turn: -t * 9 }; }
  twinkle(x, y, z) { const f = this.v.fx; f.emit(x, y, z, 0, 0, 0, 0.7, 5, 0.3, '#ffffff', 1, 1, 0, 0); for (let i = 0; i < 8; i++) f.emit(x, y, z, R(7), R(7), R(7), 0.6, 0.9, 0.1, '#ffe9a0', 1, 1, 0, 1); }
  dispose() { const s = this.v.scene; this.globe.dispose(); s.remove(this.veil); this.veil.geometry.dispose(); this.veil.material.dispose(); for (const h of this.holes) { s.remove(h.g); h.mat.dispose(); h.geo.dispose(); } this.map.dispose(); this.hole.dispose(); this.clodGeo.dispose(); this.earth.forEach((e) => e.dispose()); this.ring.geometry.dispose(); this.ring.material.dispose(); for (const q of [this.glow, this.flash, ...this.tail]) q.material.dispose(); }
}
const M1n = new T.Vector3(), M2n = new T.Vector3();

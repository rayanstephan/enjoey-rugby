// Ridiculous Mode: what a person's Big hit looks like (the hit held still, up through the clouds, across space into Mars, and home again), the flying
// try, rocket fire and fireworks. view.js makes one only for a ridiculous match. When it all happens: src/sim/mars.js.
// Everything about the trip is worked out from m.mars.t, so a replay and a friend's screen show the same.
import * as T from '../../vendor/three.js';
import { SLAM, marsAt } from '../sim/mars.js';
import { POWERS } from '../sim/powers.js';
import { HOME } from './globe.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, R = (a) => (Math.random() - 0.5) * 2 * a, { PI, sin, cos, pow, exp, abs } = Math;
const O = new T.Vector3(0, 2000, 0), A = HOME.clone(), U = new T.Vector3(0, 1, 0).addScaledVector(A, -A.y).normalize(), S = new T.Vector3().crossVectors(A, U), UP = new T.Vector3(0, 1, 0); // space is far above the ground: A points from the Earth to Mars
const EARTH = 40, RED = 15, HIT = 0.24, OFF = 0.72; // how big the two are (a man is 1.8), and when in the third part he hits Mars and comes off it
const P = new T.Vector3(), L = new T.Vector3(), V = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), X = new T.Vector3(1, 0, 0);
const picture = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const VS = 'varying vec2 vU; varying vec3 vN, vP; void main() { vU = uv; vN = normalize(mat3(modelMatrix) * normal); vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }';
const MARSF = 'varying vec2 vU; varying vec3 vN, vP; uniform sampler2D map; uniform vec3 sun; void main() { vec3 n = normalize(vN), eye = normalize(cameraPosition - vP), c = texture2D(map, vU).rgb; float g = dot(c, vec3(0.3, 0.6, 0.1)), l = dot(n, sun); c = mix(vec3(g), c, 1.15) * vec3(1.75, 1.12, 0.85); c *= 0.10 + 1.25 * smoothstep(-0.15, 0.75, l); c += vec3(1.0, 0.5, 0.28) * pow(1.0 - max(dot(n, eye), 0.0), 3.0) * (0.15 + 0.7 * smoothstep(-0.2, 0.5, l)); gl_FragColor = vec4(c, 1.0);' + END;
// Speed lines that run to one point, as drawn in a comic, and the white flash. Over the whole picture.
const LINES = `varying vec2 v; uniform float amount, flash, wide, seed, dark; uniform vec2 mid; float h(float n) { return fract(sin(n * 127.1 + seed * 311.7) * 43758.5); }
  void main() { vec2 p = (v - mid) * vec2(wide, 1.0) * (wide < 1.0 ? 1.45 : 0.95); float a = atan(p.y, p.x) * 23.0, r = length(p), i = floor(a), f = abs(fract(a) - 0.5) * 2.0, q = h(i), on = step(0.36, q) * smoothstep(0.17 + q * 0.18, 0.42 + q * 0.3, r) * smoothstep(1.0, 0.35, f + 0.45 * (1.0 - min(r, 1.0)));
    float k = on * amount; vec3 c = mix(vec3(1.0), vec3(0.02, 0.02, 0.04), dark); c = mix(c, vec3(1.0), flash); gl_FragColor = vec4(c, max(k, flash)); }`;
// Fireworks, all in the shader: a point knows where and when it started, which way it went and how long it lasts.
const BURST = 'attribute vec3 way; attribute vec4 tint; attribute vec3 born; uniform float now, px; varying vec4 c; void main() { float t = now - born.x, k = t / born.y; if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; c = vec4(0.0); return; } vec3 p = position + way * (1.0 - exp(-1.9 * t)) / 1.9; p.y -= tint.a * t * t; vec4 q = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; float tw = 0.72 + 0.28 * sin(now * 38.0 + born.x * 900.0 + way.x * 40.0); gl_PointSize = clamp(born.z * (1.0 - 0.45 * k) * px / max(1.0, -q.z), 1.6, 40.0); c = vec4(mix(vec3(1.0), tint.rgb * 1.5, smoothstep(0.0, 0.10, k)) * (1.0 - k * k) * mix(1.0, tw, k), 1.0); }';
const GOLD = ['#ffd23c', '#ff5a3c', '#5ad1ff', '#7dff6a', '#ff6ad5', '#b07bff'];

export class Fireworks {
  constructor(scene, low) {
    const n = (this.n = low ? 3000 : 6500), g = (this.g = new T.BufferGeometry()), at = (name, k) => { const a = new T.BufferAttribute(new Float32Array(n * k), k); g.setAttribute(name, a); return a; };
    this.pos = at('position', 3); this.way = at('way', 3); this.tint = at('tint', 4); this.born = at('born', 3); this.born.array.fill(-99); this.i = 0; this.now = 0; this.last = 0; this.low = low; this.c = new T.Color();
    this.u = { now: { value: 0 }, px: { value: 900 } }; this.mesh = new T.Points(g, new T.ShaderMaterial({ vertexShader: BURST, fragmentShader: 'varying vec4 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c.rgb * (exp(-d * d * 3.2) * 1.25 - 0.05), 1.0); }', uniforms: this.u, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  put(x, y, z, a, b, c, t0, life, size, color, fall) { const i = this.i; this.i = (i + 1) % this.n; this.pos.setXYZ(i, x, y, z); this.way.setXYZ(i, a, b, c); this.c.set(color).convertLinearToSRGB(); this.tint.setXYZW(i, this.c.r, this.c.g, this.c.b, fall); this.born.setXYZ(i, t0, life, size); this.last = Math.max(this.last, t0 + life); }
  // One shell: a spark climbs from the stand, then the flower opens. at: seconds from now.
  shell(x, y, z, at, colors = GOLD, size = 1) {
    const t = this.now + at, a = colors[(Math.random() * colors.length) | 0], b = colors[(Math.random() * colors.length) | 0], n = Math.round((this.low ? 95 : 190) * size), ring = Math.random() < 0.3, v = (9 + Math.random() * 5) * size;
    for (let i = 0; i < 12; i++) { const k = i / 12; this.put(x + R(0.1), 4 + (y - 4) * (1 - (1 - k) ** 2), z + R(0.1), 0, -1, 0, t - 0.75 * (1 - k), 0.32, 0.5, '#ffd9a0', 0.4); }
    for (let i = 0; i < n; i++) { const h = ring ? R(0.12) : Math.random() * 2 - 1, q = Math.random() * PI * 2, r = Math.sqrt(1 - h * h), s = v * (ring ? 1 : 0.55 + 0.45 * Math.random()); this.put(x, y, z, cos(q) * r * s, h * s, sin(q) * r * s, t, 1.1 + Math.random() * 0.9, 0.95 * size, i % 3 ? a : b, 1.5); }
    this.put(x, y, z, 0, 0, 0, t, 0.18, 6 * size, '#ffffff', 0); this.touch = true;
  }
  update(dt, px) { this.now += dt; this.u.now.value = this.now; this.u.px.value = px; if (this.touch) { this.touch = false; for (const a of [this.pos, this.way, this.tint, this.born]) a.needsUpdate = true; } this.mesh.visible = this.now < this.last; if (!this.mesh.visible && this.now > 900) { this.now = this.last = 0; this.born.array.fill(-99); this.born.needsUpdate = true; } }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}

export class MarsShow {
  constructor(view, comet) {
    const s = view.scene, low = view.quality === 'low'; this.v = view; this.c = comet; this.works = new Fireworks(s, low); this.w = 0; this.k = null; this.part = -1;
    const sun = (this.sun = { value: new T.Vector3() }), blank = new T.DataTexture(new Uint8Array([150, 84, 48, 255]), 1, 1); blank.needsUpdate = true; this.map = { value: blank }; this.maps = [blank];
    new T.TextureLoader().load(new URL('../../assets/mars.jpg', import.meta.url).href, (t) => { t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; this.maps.push(t); if (this.gone) t.dispose(); else this.map.value = t; }, undefined, () => console.warn('The map of Mars did not load'));
    const g = (this.space = new T.Group()), N = low ? 64 : 112, G = comet.globe; g.visible = false; s.add(g);
    this.mars = new T.Group(); this.red = new T.Mesh(new T.SphereGeometry(1, N, N / 2), new T.ShaderMaterial({ vertexShader: VS, fragmentShader: MARSF, uniforms: { map: this.map, sun } })); this.red.rotation.set(0.35, 2.1, 0.2); this.mars.add(this.red);
    this.dent = new T.Mesh(new T.RingGeometry(0.001, 1, 40, 9), new T.MeshBasicMaterial({ map: comet.hole, color: '#a8553a', transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); { const q = this.dent.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const r2 = (q.getX(i) ** 2 + q.getY(i) ** 2) * 0.09; q.setZ(i, Math.sqrt(1 - r2) - 1); } } // bent to lie on the ball
    this.wave = new T.Mesh(new T.TorusGeometry(1, 0.05, 8, 60), new T.MeshBasicMaterial({ color: '#ffc08a', transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: T.AdditiveBlending })); this.mars.add(this.dent, this.wave);
    this.earth = new T.Group(); { const e = new T.Mesh(G.earth.geometry, G.earth.material), a = new T.Mesh(G.air.geometry, G.air.material); this.earth.add(e, a); } this.stars = new T.Points(G.stars.geometry, G.stars.material); this.stars.scale.setScalar(12); g.add(this.mars, this.earth, this.stars); this.earthSun = G.sun;
    const add = () => { const q = new T.Sprite(new T.SpriteMaterial({ map: comet.map, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, transparent: true })); q.visible = false; s.add(q); return q; };
    this.fire = Array.from({ length: low ? 14 : 24 }, add); this.halo = add(); this.pop = add(); this.pop.material.depthTest = false; this.lit = 0;
    this.dust = Array.from({ length: low ? 16 : 30 }, () => { const q = new T.Sprite(new T.SpriteMaterial({ map: (this.puff ??= picture(64, (c, z) => { const r = c.createRadialGradient(z / 2, z / 2, 2, z / 2, z / 2, z / 2); r.addColorStop(0, 'rgba(232,150,96,.85)'); r.addColorStop(1, 'rgba(200,110,60,0)'); c.fillStyle = r; c.fillRect(0, 0, z, z); })), depthWrite: false, fog: false, transparent: true })); q.a = Math.random() * PI * 2; q.r = 0.5 + Math.random(); q.h = Math.random(); g.add(q); return q; });
    this.star5 = picture(64, (c, z) => { c.translate(z / 2, z / 2); c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 12 : 29, a = (i / 10) * PI * 2 - PI / 2; c.lineTo(cos(a) * r, sin(a) * r); } c.closePath(); c.fillStyle = '#ffdf3a'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#a86a00'; c.stroke(); });
    this.dizzy = Array.from({ length: 15 }, () => { const q = new T.Sprite(new T.SpriteMaterial({ map: this.star5, transparent: true, depthWrite: false, fog: false, toneMapped: false })); q.visible = false; q.scale.setScalar(0.24); s.add(q); return q; });
    this.page = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: LINES, uniforms: { amount: { value: 0 }, flash: { value: 0 }, wide: { value: 1 }, seed: { value: 0 }, dark: { value: 0 }, mid: { value: new T.Vector2(0.5, 0.5) } }, transparent: true, depthTest: false, depthWrite: false, fog: false })); this.page.frustumCulled = false; this.page.renderOrder = 1000; this.page.visible = false; s.add(this.page);
    this.body = { p: new T.Vector3(), q: new T.Quaternion(), on: -1, pose: 0.4 }; this.eye = { p: new T.Vector3(), l: new T.Vector3(), fov: 45 }; this.at = new T.Vector3(); this.back = new T.Vector3(); this.slam = null; this.age = 9;
  }
  // Somewhere the stadium is not.
  get away() { return this.space.visible && !this.v.free; }
  lines(amount, flash = 0, dark = 0, x = 0.5, y = 0.5) { const u = this.page.material.uniforms; this.page.visible = amount > 0.01 || flash > 0.01; u.amount.value = amount; u.flash.value = flash; u.dark.value = dark; u.mid.value.set(x, y); u.wide.value = this.v.w / this.v.h; u.seed.value = Math.floor(performance.now() / 45) % 97; }
  // Fire behind something that flies: at, which way back, how fierce (0 none), how big.
  blaze(at, back, k, size) { this.at.copy(at); this.back.copy(back); this.lit = k; this.big = size; }

  // The trip at t seconds: where he is, where the two worlds are and where it is seen from. k: m.mars.
  pose(k, t, size) {
    const v = this.v, b = this.body, C = this.eye, { part, k: u } = marsAt(t), tall = v.w < v.h, h = 0.92 * size, g = this.space, d = v.dir(0); b.on = k.on; b.size = size; b.pose = 0.42; this.part = part; g.visible = part >= 2 && part <= 4; this.lit = 0; this.shake = 0; this.lines(0); this.c.veil.visible = false; this.k9 = part >= 2 ? 6 : 1; const aside = tall ? 0.45 : 1;
    const spin = (a) => { b.q.copy(this.base ??= new T.Quaternion().setFromRotationMatrix(M.makeBasis(V.crossVectors(U, P.copy(A).negate()).normalize().clone(), U, P.clone()))).premultiply(Q2.setFromAxisAngle(S, a)); };
    const face = Math.atan2(-k.ux, -k.uz), flat = (a) => b.q.setFromAxisAngle(UP, face).multiply(Q2.setFromAxisAngle(X, a));
    if (part === 0) { // the hit, held still: close, from the side, everything shaking
      const s = d * k.ux > 0 ? 1 : -1, q = 1 - u, j = 0.05 * q; b.p.set(k.x0 + k.ux * 0.35 * u + R(j), h + R(j), k.z0 + k.uz * 0.35 * u + R(j)); flat(-0.28 - 0.25 * u); b.pose = 0.18 + 0.12 * u;
      const huge = Math.max(size, v.m.players[k.by].size ?? 1), D = (tall ? 7.2 : 4.8) * (0.35 + 0.65 * huge); C.p.set(k.x0 - k.ux * 0.9 - k.uz * D * s, 1.1 * huge ** 0.6, k.z0 - k.uz * 0.9 + k.ux * D * s); C.l.set(k.x0 - k.ux * 0.6, 1.02 * huge ** 0.8, k.z0 - k.uz * 0.6); C.fov = lerp(tall ? 48 : 40, tall ? 40 : 32, u);
      this.lines(1, u < 0.1 ? 1 : u < 0.2 ? 0 : 0.55 * (1 - ss(0.2, 0.45, u)), u >= 0.1 && u < 0.24 ? 1 : 0, 0.5, 0.52); this.shake = 0.12 * q;
    } else if (part === 1) { // out of the stadium, and the ground shrinks away
      const y = h + 470 * u ** 2.3, out = 26 * u; b.p.set(k.x0 + k.ux * out, y, k.z0 + k.uz * out); flat(-0.5 - u * 16); const far = 5 + 7 * ss(0.05, 0.8, u) + size * 1.5;
      C.p.set(b.p.x - k.ux * far * 0.8 - k.uz * far * 0.5, y + lerp(0.6, far * 0.95, ss(0, 0.4, u)), b.p.z - k.uz * far * 0.8 + k.ux * far * 0.5); C.l.copy(b.p); C.fov = tall ? 62 : 52; this.blaze(b.p, V.set(-k.ux * 0.12, -1, -k.uz * 0.12).normalize(), ss(0, 0.1, u), 0.9 * size); this.lines(0.75, 0, 0); this.shake = 0.3 * (1 - u); this.k9 = 6 + y / 60; this.c.veil.set(ss(0.62, 0.97, u), v.w / v.h, ss(0.3, 1, u));
    } else {
      b.p.copy(O); this.mars.visible = part !== 4; this.earth.visible = part !== 3; this.stars.position.copy(O); this.mars.scale.setScalar(RED); this.earth.scale.setScalar(EARTH); this.dent.visible = this.wave.visible = false; for (const q of this.dust) q.visible = false;
      this.sun.value.copy(A).multiplyScalar(-0.55).addScaledVector(S, 0.75).addScaledVector(U, 0.45).normalize(); this.earthSun.value.copy(A).addScaledVector(S, 0.6).normalize(); C.fov = tall ? 58 : 44;
      if (part === 2) { // the Earth gets small behind him; then Mars gets big in front of him
        spin(u * 11); const cut = u >= 0.4, a = u / 0.4, z = (u - 0.4) / 0.6; this.earth.position.copy(O).addScaledVector(A, -(EARTH + lerp(16, 260, a * a))).addScaledVector(U, -6); this.earth.visible = !cut; this.mars.visible = cut;
        if (!cut) { C.p.copy(O).addScaledVector(A, 4.6 + size * 1.4).addScaledVector(S, 1.9 * aside).addScaledVector(U, 1.1); C.l.copy(O).addScaledVector(A, -8).addScaledVector(U, -0.7); this.c.veil.set(1 - ss(0, 0.28, a), v.w / v.h, 0); this.lines(0.35); }
        else { this.mars.position.copy(O).addScaledVector(A, RED + lerp(320, 9, 1 - (1 - z) ** 1.7)); C.p.copy(O).addScaledVector(A, -5 - size * 1.4).addScaledVector(S, -1.7 * aside).addScaledVector(U, 1.7); C.l.copy(O).addScaledVector(A, 14).addScaledVector(U, 0.2); this.lines(0.35 + 0.5 * z * z); this.shake = 0.05 * z; }
      } else if (part === 3) { // into Mars, stuck there for a moment, and off again
        const hit = u - HIT, stuck = hit >= 0 && u < OFF, off = (u - OFF) / (1 - OFF), ground = O; this.mars.position.copy(O).addScaledVector(A, RED); const go = u < HIT ? -52 * (1 - u / HIT) : stuck ? -0.1 * size : -0.1 - 60 * off ** 1.6; b.p.copy(ground).addScaledVector(A, go);
        if (stuck) { b.q.setFromRotationMatrix(M.makeBasis(S, P.copy(A).negate(), V.copy(U).negate())); b.pose = 1.7; } else spin(u < HIT ? u * 40 : 2.6 + off * 9);
        if (hit >= 0) {
          const w = exp(-hit * 9) * cos(hit * 42); this.mars.scale.set(RED, RED, RED); this.mars.quaternion.setFromUnitVectors(V.set(0, 0, 1), P.copy(A).negate()); this.red.rotation.set(0.35, 2.1, 0.2); this.mars.scale.z = RED * (1 - 0.13 * w); this.mars.scale.x = this.mars.scale.y = RED * (1 + 0.07 * w);
          this.dent.visible = true; const s = 0.3 * ss(0, 0.05, hit); this.dent.scale.set(s, s, 1); this.dent.position.set(0, 0, 1.004); const r = clamp(hit * 3.4, 0.02, 0.999), y = Math.sqrt(1 - r * r); this.wave.visible = r < 0.99; this.wave.scale.setScalar(r); this.wave.position.set(0, 0, y); this.wave.material.opacity = 1 - r;
          for (const q of this.dust) { const l = hit * (3 + 4 * q.r), n = 0.8 + l * 2.2 * q.r; q.visible = hit < 0.6; q.position.copy(O).addScaledVector(S, cos(q.a) * n * 1.5).addScaledVector(U, sin(q.a) * n * 1.5).addScaledVector(A, -0.3 - l * 1.6 * q.h); q.scale.setScalar(1.4 + l * 1.1); q.material.opacity = 0.9 * (1 - hit / 0.6); }
          this.pop.visible = hit < 0.16; this.pop.position.copy(O).addScaledVector(A, -1); this.pop.scale.setScalar(8 + hit * 220); this.pop.material.opacity = 1 - hit / 0.16; this.shake = 0.9 * exp(-hit * 11);
        } else this.blaze(b.p, V.copy(A).negate(), 1, 1.1 * size);
        const D = tall ? 38 : 30; C.p.copy(O).addScaledVector(A, -D * 0.55 + (off > 0 ? -off * 6 : 0)).addScaledVector(S, D * 0.62).addScaledVector(U, D * 0.12); C.l.copy(O).addScaledVector(A, tall ? 5.5 : 4.5); const near = ss(0.04, 0.3, hit) * (1 - ss(OFF - 0.06, OFF + 0.1, u)); C.p.lerp(P.copy(O).addScaledVector(A, -7 - size * 3).addScaledVector(S, 4).addScaledVector(U, 1.2), near * 0.92); C.l.lerp(P.copy(O), near * 0.92); this.lines(u < HIT ? 0.5 : off > 0 ? 0.5 * off : 0, hit >= 0 && hit < 0.035 ? 0.85 : 0);
        if (off > 0) this.blaze(b.p, A, 0.7, 0.8 * size);
      } else { // home: the Earth gets big, and he starts to burn
        spin(PI + u * 12); this.earth.position.copy(O).addScaledVector(A, -(EARTH + lerp(420, 5, 1 - (1 - u) ** 1.9))); C.p.copy(O).addScaledVector(A, 5.2 + size * 1.4).addScaledVector(S, 1.7 * aside).addScaledVector(U, 1.7); C.l.copy(O).addScaledVector(A, -14).addScaledVector(U, 0.2); this.blaze(b.p, A, ss(0.4, 0.9, u), 1.2 * size); this.lines(0.4 + 0.45 * u); this.shake = 0.12 * ss(0.5, 1, u); this.c.veil.set(ss(0.72, 0.98, u), v.w / v.h, 1);
      }
    }
    if (part === 5) { // out of the sky like a comet
      this.space.visible = false; const f = 1 - u, y = h + 105 * f, away = 40 * f; b.p.set(k.x - k.ux * away, y, k.z - k.uz * away); flat(u * 14); const e = (tall ? 15 : 12) + size * 2;
      C.p.set(k.x - d * e, 3.4, k.z + 5); C.l.set(lerp(k.x, b.p.x, 0.75), lerp(1.2, y, 0.75 - 0.15 * u), lerp(k.z, b.p.z, 0.75)); C.fov = tall ? 62 : 48; this.blaze(b.p, V.set(-k.ux * 40, 105, -k.uz * 40).normalize(), 1, 1.8 * size); this.lines(0.3 * u); this.shake = 0.25 * u; this.c.veil.set(1 - ss(0, 0.22, u), v.w / v.h, 0);
    }
  }
  // Called after the ordinary camera (and the comet's) has been placed.
  shot(dt) {
    const v = this.v, m = v.m, k = m.mars, C = this.eye, cam = v.cam, air = v.scene.fog; this.age += dt; this.lit = 0; this.above = false;
    if (k) { if (!this.k) this.fresh = true; this.k = k; this.w = 1; this.pose(k, k.t, m.players[k.on].size ?? 1); }
    else { if (this.k) { this.k = null; this.body.on = -1; this.part = -1; this.space.visible = this.c.veil.visible = this.pop.visible = false; this.shake = 0; this.age = 0; this.k9 = 1; } this.w = clamp(this.w - (this.age > 1.1 ? dt / 0.7 : 0), 0, 1); this.lines(0); this.flying(dt); }
    { const g = m.phase === 'goalkick' && m.goalKick?.good && !k; this.nod = clamp((this.nod ?? 0) + (g ? dt / 0.9 : -9), 0, 1); if (this.nod) { const a = this.nod * this.nod * (3 - 2 * this.nod); cam.rotateX(a * (v.w < v.h ? 0.3 : 0.17)); } } // up to the fireworks over the posts
    if (!this.w) return; const e = this.w * this.w * (3 - 2 * this.w), q = Math.max(this.shake, v.shake * 0.4);
    if (k || !this.slam) { cam.position.lerp(C.p, e); if (q > 0.01) { cam.position.x += R(q) * e; cam.position.y += R(q) * e; cam.position.z += R(q) * e; } M.lookAt(cam.position, C.l, UP); cam.quaternion.slerp(Q.setFromRotationMatrix(M), e); } v.lens(lerp(cam.fov, C.fov, e)); v.lensW = 0; this.above = !!k;
    if (k && this.k9 > 1) { air.near = 3000; air.far = 6000; this.c.scale(this.k9); this.high = true; } else if (this.high) { this.high = false; this.c.scale(1); }
    if (this.part >= 2 && this.part <= 4) { v.sun.position.copy(O).addScaledVector(S, 20).addScaledVector(U, 18).addScaledVector(A, this.part === 4 ? 14 : -14); v.sun.target.position.copy(O); }
  }
  // The flying try: seen from low behind the in-goal, then up to the fireworks.
  flying(dt) {
    const v = this.v, m = v.m, p = m.players.find((q) => q.act?.type === 'slam'), C = this.eye, tall = v.w < v.h;
    if (p) { const d = v.dir(p.team), a = p.act; this.slam ??= { team: p.team, i: p.i, x: p.x + p.act.vx * SLAM.air, z: p.z + p.act.vz * SLAM.air, d, t: 0, w: 0 }; const s = this.slam; s.t = a.t; s.size = p.size ?? 1; } const s = this.slam; if (!s) return; const z = Math.max(1, s.size * 0.85);
    if (!p) s.t += dt; const down = SLAM.crouch + SLAM.air, live = s.t < down + 3.4 && (m.phase === 'play' || m.phase === 'score'); s.w = clamp(s.w + (live ? dt / 0.3 : -dt / 0.6), 0, 1); if (!live && !s.w) { this.slam = null; return; }
    const g = v.players[s.i].mesh.group.position, y = this.lift(s.t).y, up = ss(down + 0.35, down + 1.3, s.t); C.p.set(s.x + s.d * (tall ? 5.6 : 5.4) * z ** 0.75, lerp(1 + y * 0.55, 1.5, up), s.z + (s.z > 0 ? -1 : 1) * 3.6 * z); C.l.set(lerp(g.x, s.x - s.d * 6, up), lerp(y + (tall ? 0.5 : 0.95) * z, tall ? 9 : 7, up), lerp(g.z, s.z, up)); C.fov = (tall ? lerp(62, 72, up) : 56) + Math.min(10, (z - 1) * 6); { const P = m.pitch, far = P.length / 2 + P.inGoal + 2.2; C.p.x = clamp(C.p.x, -far, far); } // not off the edge of the ground
    const cam = v.cam, e = s.w * s.w * (3 - 2 * s.w), q = v.shake * 0.5; cam.position.lerp(C.p, e); cam.position.y += R(q) * e; M.lookAt(cam.position, C.l, UP); cam.quaternion.slerp(Q.setFromRotationMatrix(M), e); v.lens(lerp(cam.fov, C.fov, e)); v.lensW = 0; this.above = e > 0.2; if (s.t < down) this.lines(0.5 * ss(0.15, 0.4, s.t) * e);
  }
  // How high he is and how far he has turned over, t seconds after he bent his knees.
  lift(t) { const u = clamp((t - SLAM.crouch) / SLAM.air, 0, 1); return { u, y: u < 1 ? SLAM.high * (1 - abs(2 * u - 1) ** 2.4) + 1.15 * u * u : t < 9 ? 1.15 * clamp(1 - (t - SLAM.crouch - SLAM.air) / 0.1, 0, 1) : 0, turn: ss(0.12, 0.72, u) * PI * 2 }; }
  // Puts his body where it is for a flying act. Returns the act to be drawn instead, or undefined when nothing special is going on.
  carry(i, a, g, x, z, face, size) {
    if (a?.type === 'mars' && this.body.on === i) { const b = this.body; this.v.players[i].mesh.bones.hips.getWorldPosition(V); g.worldToLocal(V); if (!(V.length() < 3 * size)) V.set(0, 0.92 * size, 0); g.quaternion.copy(b.q); g.position.copy(V.negate().applyQuaternion(b.q)).add(b.p); /* his middle is where the trip says */ return (this.limp ??= { type: 'tackled', dur: 9, big: true, fall: true, lock: true }), (this.limp.t = b.pose), this.limp; }
    if (a?.type === 'slam') { const f = this.lift(a.t), c = 0.95 * size; Q.setFromAxisAngle(UP, face); g.quaternion.copy(Q).multiply(Q2.setFromAxisAngle(X, f.turn)); g.position.copy(V.set(0, -c, 0).applyQuaternion(g.quaternion)); g.position.x += x; g.position.y += f.y + c; g.position.z += z; if (f.u > 0) this.blaze(P.copy(g.position).addScaledVector(UP, 0.1), V.set(0, -1, 0), 1 - 0.75 * ss(0.4, 0.9, f.u), 0.62 * size); return null; }
    if (a?.type === 'stomp') { const S = POWERS.stomp, u = clamp((a.t - S.up) / (S.land - S.up), 0, 1); g.position.y = 4 * S.high * u * (1 - u) * (1 + 0.25 * u); return null; }
    if (a?.type === 'ground' && a.slam && a.t < 0.12) g.position.y = 1.15 * clamp(1 - a.t / 0.1, 0, 1);
    return undefined;
  }
  // The stars round the head of a man who has been knocked out.
  stunned(seen) { const v = this.v, t = performance.now() / 1000; let n = 0; v.players.forEach((q, i) => { if (!q.mesh.group.visible || !seen(i) || n + 3 > this.dizzy.length) return; const h = q.mesh.bones.head.getWorldPosition(P), s = q.mesh.scale ?? 1; for (let j = 0; j < 3; j++) { const o = this.dizzy[n++], a = t * 4.2 + (j * PI * 2) / 3; o.visible = true; o.position.set(h.x + cos(a) * 0.42 * s, h.y + 0.42 * s + sin(a * 2) * 0.05, h.z + sin(a) * 0.42 * s); o.scale.setScalar(0.26 * s); o.material.rotation = t * 3; } }); for (; n < this.dizzy.length; n++) this.dizzy[n].visible = false; }

  onEvents(ev) {
    const v = this.v, m = v.m; for (const e of ev) {
      if (e.type === 'marsback') { this.c.hit(e); v.shake = 1.4; }
      else if (e.type === 'slam') { const p = m.players[e.p]; v.shake = 0.5; v.fx.dust(p.x, p.z, 14); }
      else if (e.type === 'try' && this.slam) { const s = this.slam; v.shake = 1.1; v.fx.dust(s.x, s.z, 26); this.ring(s.x, s.z); this.show(s.x, s.z, s.d, e.team, 18, 0.45); }
      else if (e.type === 'try') this.show(m.players[e.p].x, m.players[e.p].z, v.dir(e.team), e.team, 14, 0.3);
      else if (e.type === 'goal' && e.good) { const d = v.dir(e.team), X = d * m.pitch.length / 2; this.show(X, 0, d, e.team, 14, 0, true); }
      else if (e.type === 'kick' && (m.phase === 'goalkick' || m.ball.kick?.kind === 'drop')) { const b = m.ball; v.shake = Math.max(v.shake, 0.45); for (let i = 0; i < 26; i++) { const a = Math.random() * 7, s = 2 + Math.random() * 4; v.fx.emit(b.x, 0.25, b.z, cos(a) * s, 0.4 + Math.random() * 1.5, sin(a) * s, 0.9 + Math.random() * 0.8, 0.5, 2.6, Math.random() < 0.3 ? '#ffb15a' : '#d8d2c8', 0.5, 0, 0.4, 2.2); } }
    }
  }
  // A volley. beyond: seen from the kicker, over and behind the posts; otherwise over the field, seen from behind the in-goal.
  show(x, z, d, team, n, wait, beyond) { const v = this.v, c = [...new Set([this.v.kits[team].shirt, this.v.kits[team].shirt2, ...GOLD])].filter((q) => { const h = new T.Color(q).getHSL({}); return h.s > 0.35 && h.l > 0.1; }); for (let i = 0; i < n; i++) { const f = beyond ? 14 + Math.random() * 16 : -(14 + Math.random() * 26); this.works.shell(x + d * f, beyond ? 15 + Math.random() * 13 : 13 + Math.random() * 13, z * (beyond ? 0 : 0.8) + R(v.w < v.h ? (beyond ? 7 : 9) : 21), wait + i * (beyond ? 0.1 : 0.19) + Math.random() * 0.12, c, 1 + Math.random() * 0.6); } }
  ring(x, z) { const v = this.v; for (let i = 0; i < 26; i++) { const a = (i / 26) * PI * 2; v.fx.emit(x + cos(a), 0.12, z + sin(a), cos(a) * 11, 0.3, sin(a) * 11, 0.55, 0.5, 1.5, '#fff1c8', 0.6, 0.6, 0, 2.5); } this.flashAt = [x, z]; const p = this.pop; p.visible = true; p.position.set(x, 0.8, z); this.popT = 0; }

  update(dt) {
    const v = this.v, m = v.m, b = m.ball, k = this.lit; if (this.popT !== undefined && !m.mars) { this.popT += dt; const u = this.popT / 0.35; this.pop.scale.setScalar(3 + 13 * Math.sqrt(u)); this.pop.material.opacity = Math.max(0, 1 - u); if (u >= 1) { this.pop.visible = false; this.popT = undefined; } }
    // A kick at goal, or a drop goal, goes like a rocket.
    const rocket = !m.mars && b.owner < 0 && b.y > 0.3 && ((m.phase === 'goalkick' && m.goalKick?.stage === 'fly') || (m.phase === 'play' && b.kick?.kind === 'drop' && !b.kick.restart && !b.kick.bounced)); if (rocket) this.blaze(v.ball.position, V.set(-b.vx, -b.vy, -b.vz).normalize(), 1, 0.34 + v.cam.position.distanceTo(v.ball.position) * 0.006);
    this.burn(); this.works.update(dt, (v.h * v.r.getPixelRatio()) / (2 * Math.tan((v.cam.fov * PI) / 360)));
  }
  burn() { const k = this.lit, s = this.big, n = this.fire.length; this.halo.visible = k > 0.02; if (k > 0.02) { this.halo.position.copy(this.at); this.halo.scale.setScalar(s * 3.4 * (0.9 + Math.random() * 0.2)); this.halo.material.opacity = 0.5 * k; } this.fire.forEach((q, i) => { q.visible = k > 0.02; if (!q.visible) return; const f = i / n, r = 0.14 * s * (1 + f * 2); q.position.copy(this.at).addScaledVector(this.back, s * (0.35 + f * 5.2 * k)); q.position.x += R(r); q.position.y += R(r); q.position.z += R(r); q.scale.setScalar(s * lerp(1.9, 0.6, f) * (0.8 + Math.random() * 0.4)); q.material.opacity = k * (1 - f) ** 1.2 * 0.85; }); }
  // In a replay. t: how far the trip was, or undefined.
  again(k) { this.lit = 0; this.pop.visible = false; this.works.mesh.visible = false; if (k) { this.k = k; this.pose(k, k.t, this.v.m.players[k.on].size ?? 1); this.c.scale(this.k9); this.high = true; } else { this.space.visible = this.page.visible = false; this.part = -1; if (this.high) { this.high = false; this.c.scale(1); } } this.burn(); }
  // Draw only what is out there.
  hidden(draw) { const s = this.v.scene, body = this.v.players[this.body.on]?.mesh.group, keep = new Set([body, this.space, this.page, this.halo, this.pop, this.c.veil, ...this.fire]), off = []; for (const o of s.children) if (o.visible && !o.isLight && !keep.has(o)) { o.visible = false; off.push(o); } const bg = s.background, fog = s.fog; s.background = this.black ??= new T.Color('#02030a'); draw(); s.background = bg; for (const o of off) o.visible = true; }
  dispose() { this.gone = true; this.works.dispose(); this.maps.forEach((t) => t.dispose()); this.puff.dispose(); this.star5.dispose(); this.red.geometry.dispose(); this.red.material.dispose(); for (const o of [this.dent, this.wave, this.page]) { o.geometry.dispose(); o.material.dispose(); } for (const q of [...this.fire, ...this.dust, ...this.dizzy, this.halo, this.pop]) q.material.dispose(); }
}

// The Earth from space, for the comet bomb's lap of the world (Ridiculous Mode). A picture of its own that takes the place of the match while the ball is up
// there. Everything is worked out from s, how much of the lap is done (0 to 1), so a replay or a friend's screen shows the same.
// The map and the city lights are NASA's Blue Marble and Black Marble; the clouds are our own.
import * as T from '../../vendor/three.js';
import { makeBall, BALL_LEN } from './ball.js';

const { PI, sin, cos, exp, log, sqrt, asin, tan, atan, max, min } = Math, TWO = PI * 2, clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const place = (lat, lon) => { const a = ((90 - lat) * PI) / 180, b = ((lon + 180) * PI) / 180; return new T.Vector3(-sin(a) * cos(b), cos(a), sin(a) * sin(b)); };
// The lap: a great circle that leaves Sydney a little north of east, over the Pacific, the Americas, the Atlantic, Africa and the Indian Ocean.
export const HOME = place(-33.85, 151.06), HEAD = (() => { const n = new T.Vector3(0, 1, 0).addScaledVector(HOME, -HOME.y).normalize(), e = new T.Vector3().crossVectors(n, HOME).normalize(), a = (74 * PI) / 180; return n.multiplyScalar(cos(a)).addScaledVector(e, sin(a)); })(), SIDE = new T.Vector3().crossVectors(HOME, HEAD).normalize();
const HIGH = 0.3; // how far above the ground it flies, in Earth radii
const round = (a, out, r = 1) => out.copy(HOME).multiplyScalar(cos(a) * r).addScaledVector(HEAD, sin(a) * r);
const height = (a) => 1.012 + HIGH * ss(0, 0.75, a) * ss(0, 0.75, TWO - a);
const turned = (s) => { const t = clamp((s - 0.07) / 0.86, 0, 1), k = 0.22; return TWO * (t < k ? (t * t) / (2 * k * (1 - k)) : t > 1 - k ? 1 - (1 - t) ** 2 / (2 * k * (1 - k)) : (t - k / 2) / (1 - k)); }; // sets off gently, a steady lap, and slows down for the landing

const V = 'varying vec2 vU; varying vec3 vN, vP; void main() { vU = uv; vN = normalize(position); vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }';
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const GROUND = `varying vec2 vU; varying vec3 vN, vP; uniform sampler2D day, sky; uniform vec3 sun; uniform float ready;
  void main() { vec3 n = normalize(vN), eye = normalize(cameraPosition - vP); vec4 s = texture2D(sky, vU), shade = texture2D(sky, vU + vec2(0.0016, 0.0010)); vec3 land = mix(vec3(0.02, 0.09, 0.22), texture2D(day, vU).rgb, ready);
    float l = dot(n, sun), lit = smoothstep(-0.10, 0.32, l), sea = smoothstep(0.0, 0.06, land.b - land.r) * (1.0 - smoothstep(0.10, 0.25, land.r)), cloud = s.r * ready * 0.92;
    vec3 c = land * vec3(1.9, 1.85, 1.75) * (1.0 - 0.45 * shade.r * ready); c += sea * vec3(1.0, 0.9, 0.7) * pow(max(dot(n, normalize(sun + eye)), 0.0), 60.0) * 0.55; c = mix(c, vec3(1.0, 1.01, 1.04), cloud * 0.88);
    vec3 dusk = mix(vec3(1.0), vec3(1.25, 0.72, 0.45), exp(-pow((l - 0.06) / 0.14, 2.0)));
    c = c * lit * dusk * 1.15 + mix(land, vec3(0.6, 0.7, 0.9), cloud * 0.5) * vec3(0.045, 0.065, 0.12) * (1.0 - lit) + vec3(1.0, 0.72, 0.36) * s.g * s.g * 2.6 * (1.0 - lit) * (1.0 - 0.7 * cloud);
    float rim = pow(1.0 - max(dot(n, eye), 0.0), 3.0); c += vec3(0.22, 0.5, 1.0) * rim * (0.12 + 0.95 * smoothstep(-0.25, 0.4, l)); gl_FragColor = vec4(c, 1.0);` + END;
const AIR = 'varying vec2 vU; varying vec3 vN, vP; uniform vec3 sun; void main() { vec3 n = normalize(vN), eye = normalize(cameraPosition - vP); float k = pow(clamp(dot(-n, eye) * 2.1, 0.0, 1.0), 3.0); gl_FragColor = vec4(vec3(0.20, 0.48, 1.0) * k * (0.10 + 0.95 * smoothstep(-0.35, 0.45, dot(n, sun))), 1.0);' + END;
const WAKEV = 'varying vec2 vU; uniform float thin; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position - normal * (1.0 - thin) * 0.0085, 1.0); }'; // thin: a thread when seen from close by
const WAKE = 'varying vec2 vU; uniform float at; void main() { float back = at - vU.x; if (back < 0.0) discard; float hot = exp(-back * 16.0), a = 0.16 + 0.85 * hot; gl_FragColor = vec4(mix(vec3(1.0, 0.33, 0.06), vec3(1.0, 0.86, 0.5), hot * hot) * a * 1.5, 1.0);' + END;
// White cloud over the whole picture: the ball goes up through it, and comes down through it.
const VEIL = `varying vec2 v; uniform float full, wide, slide; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
  void main() { vec2 p = (v - 0.5) * vec2(wide, 1.0) * mix(3.4, 1.6, slide) + 7.0; float q = n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.27 + n(p * 4.3 + 9.0) * 0.15 + n(p * 8.7) * 0.08, a = smoothstep(1.0 - full * 1.12, 1.32 - full * 1.12, q); gl_FragColor = vec4(mix(vec3(0.42, 0.52, 0.70), vec3(0.86, 0.91, 1.0), q), a);` + END;
export function makeVeil() {
  const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: VEIL, uniforms: { full: { value: 0 }, wide: { value: 1 }, slide: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, fog: false });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; q.renderOrder = 999; q.visible = false; q.set = (full, wide, slide) => { q.visible = full > 0.005; m.uniforms.full.value = full; m.uniforms.wide.value = wide; m.uniforms.slide.value = slide; }; return q;
}

export class Globe {
  constructor(glow, low) {
    const s = (this.scene = new T.Scene()); s.background = new T.Color('#01020a'); this.cam = new T.PerspectiveCamera(45, 1, 0.004, 60); this.sun = { value: new T.Vector3(0, 0, 1) }; const ready = { value: 0 }, blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true; const day = { value: blank }, sky = { value: blank };
    const load = (f, srgb) => new Promise((ok, no) => new T.TextureLoader().load(new URL('../../assets/' + f, import.meta.url).href, (t) => { if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; ok(t); }, undefined, no));
    this.maps = [blank]; Promise.all([load('earth.jpg', true), load('earth-sky.jpg')]).then(([a, b]) => { this.maps.push(a, b); if (this.gone) return this.dispose(); day.value = a; sky.value = b; ready.value = 1; }).catch((e) => console.warn('The map of the Earth did not load', e));
    const N = low ? 72 : 128; this.earth = new T.Mesh(new T.SphereGeometry(1, N, N / 2), new T.ShaderMaterial({ vertexShader: V, fragmentShader: GROUND, uniforms: { day, sky, ready, sun: this.sun } }));
    this.air = new T.Mesh(new T.SphereGeometry(1.07, N, N / 2), new T.ShaderMaterial({ vertexShader: V, fragmentShader: AIR, uniforms: { sun: this.sun }, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
    class Way extends T.Curve { getPoint(t, o = new T.Vector3()) { const a = t * TWO; return round(a, o, height(a)); } }
    this.at = { value: 0 }; this.wake = new T.Mesh(new T.TubeGeometry(new Way(), 220, 0.0085, 6), new T.ShaderMaterial({ vertexShader: WAKEV, fragmentShader: WAKE, uniforms: { at: this.at, thin: (this.thin = { value: 1 }) }, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
    const n = low ? 700 : 1500, P = new Float32Array(n * 3), C = new Float32Array(n * 3); let q = 9; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const y = r() * 2 - 1, a = r() * TWO, k = sqrt(1 - y * y) * 40, b = 0.12 + 0.9 * r() ** 5; P.set([k * cos(a), y * 40, k * sin(a)], i * 3); C.set([b, b * (0.9 + 0.1 * r()), b], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); this.stars = new T.Points(g, new T.PointsMaterial({ size: low ? 2.4 : 2, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
    this.ball = makeBall(); this.key = new T.DirectionalLight('#fff2dc', 3.4); s.add(this.stars, this.earth, this.air, this.wake, this.ball, this.key, this.key.target, new T.HemisphereLight('#ffd9a8', '#7a4a2a', 1.5));
    const add = () => { const p = new T.Sprite(new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.add(p); return p; }; this.fire = Array.from({ length: low ? 18 : 30 }, add); this.halo = add();
    this.veil = makeVeil(); s.add(this.veil); this.p = new T.Vector3(); this.e = new T.Vector3(); this.u = new T.Vector3(); this.f = new T.Vector3();
  }
  // s: how much of the time up here has gone. white: how much cloud is over the picture.
  set(s, w, h, white, slide) {
    const a = turned(s), wide = w / h, C = this.cam, fov = wide < 0.8 ? 58 : 44, half = (fov * PI) / 360, least = min(half, atan(tan(half) * wide)), far = (wide < 0.8 ? 1.14 : 1.24) / sin(least), out = ss(0.02, 0.3, s) * (1 - ss(0.74, 0.985, s)), d = 1.13 * exp(log(far / 1.13) * out);
    // The camera goes round with it a little behind and to one side, so the way it has come is seen curving over the world.
    const p = round(a, this.p, height(a)), b = a - 0.55 * out, e = round(b, this.e).addScaledVector(SIDE, 0.42 * out).normalize().multiplyScalar(d); C.position.copy(e); C.up.set(0, 1, 0); C.lookAt(0, 0, 0); C.fov = fov; C.aspect = wide; if (wide < 0.8) C.setViewOffset(w, h, 0, h * 0.07 * out, w, h); else C.clearViewOffset(); C.updateProjectionMatrix(); C.updateMatrixWorld();
    round(b + 0.45 + 1.2 * (1 - cos(a)) * 0.5, this.sun.value).addScaledVector(SIDE, 0.25).normalize(); this.at.value = a / TWO; this.key.position.copy(this.sun.value).multiplyScalar(5).add(e);
    // The ball itself, far too big for the Earth, or nobody would see it. Behind it the fire.
    const see = C.position.distanceTo(p), size = clamp(0.115 * (see / far), 0.004, 0.115), dir = this.f.copy(HEAD).multiplyScalar(cos(a)).addScaledVector(HOME, -sin(a)), up = this.u.copy(p).normalize(); this.thin.value = clamp(see / far, 0.02, 1); this.ball.position.copy(p); this.ball.scale.setScalar(size / BALL_LEN); this.ball.aim(dir.addScaledVector(up, 0.25).normalize(), s * 60, 1);
    this.halo.position.copy(p).addScaledVector(this.e, -0.02); this.halo.position.addScaledVector(dir, -size * 0.7); this.halo.scale.setScalar(size * 4.2 * (1 + 0.06 * sin(s * 400))); this.halo.material.opacity = 0.6;
    this.fire.forEach((q, i) => { const k = i / this.fire.length, t = max(0, a - size * 1.1 - k * 0.6 * min(1, see / 2)); round(t, q.position, height(t)); q.visible = t > 0; q.scale.setScalar(size * lerp(2.3, 0.5, k) * (1 + 0.18 * sin(i * 7 + s * 500))); q.material.opacity = 0.7 * (1 - k) ** 1.4; });
    this.veil.set(white, wide, slide);
  }
  dispose() { this.gone = true; this.maps.forEach((t) => t.dispose()); this.scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; if (m && !o.isSprite) (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose()); else if (m) m.dispose(); }); }
}

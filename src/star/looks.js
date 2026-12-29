// What makes a player look like himself: his face shape, hair and beard, on top of the average body in body.js.
// Shapes come from assets/faces.json and hair.json (tools/art/faces.py and hair.py). Who looks like what is in data/faces.
import { data } from './data.js';
import * as T from '../../vendor/three.js';
import { dull, makeHair } from './hair.js';

const { max, min, abs, hypot, PI } = Math, clamp = (v, a, b) => min(b, max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const asset = (f) => new URL('../../assets/' + f, import.meta.url), TYPES = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array };
async function open(f) {
  const buf = await data(f), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const walk = (o) => { for (const k in o) { const v = o[k]; if (Array.isArray(v) && TYPES[v[0]]) o[k] = new TYPES[v[0]](buf, 4 + n + v[1], v[2]); else if (v && typeof v === 'object') walk(v); } return o; }; return walk(h);
}
const [FACES, HAIR] = await Promise.all([open('faces'), open('hair')]);
export const SLIDERS = FACES.names;

// Moves the points p of head level L by a list of slider values.
export function shapeFace(level, values, p) {
  const L = FACES.levels[level], n = L.ids.length, row = Math.ceil(n / 8); let at = 0;
  for (let k = 0; k < SLIDERS.length; k++) {
    const w = (values[k] ?? 0) / FACES.scale; if (!w) { at += L.count[k] * 3; continue; }
    for (let i = 0; i < n; i++) if (L.has[k * row + (i >> 3)] & (1 << (i & 7))) { const a = L.ids[i] * 3; p[a] += L.move[at] * w; p[a + 1] += L.move[at + 1] * w; p[a + 2] += L.move[at + 2] * w; at += 3; }
  }
}
export function shapeScalp(values, p) {
  const n = p.length; for (let k = 0; k < SLIDERS.length; k++) { const w = (values[k] ?? 0) / FACES.scale; if (w) for (let i = 0, o = k * n; i < n; i++) p[i] += FACES.scalp[o + i] * w; }
}

// Hair on top. shape: which of the modelled hairs, or none. top, side: its thickness there, 1 as modelled. fade: how high the
// sides are clipped, 0 not at all to 1 only the crown keeps its hair. fuzz: length of the clipped hair in mm, at the bottom and at the line.
const FUR = { tufts: 0.7, fine: 2.4, puff: 0, at: [0.42, 0.76] }; // sweep: which way it is combed, for a place on the head: x across, u how near the crown, z forward
export const STYLES = {
  bald: {}, buzz: { fuzz: [2, 4] },
  crop: { curl: { layers: 8, top: 0.01, side: 0.002, taper: 0.55, at: [0.52, 0.72] }, fade: 0.35, fuzz: [0.8, 4] }, fade: { curl: { layers: 9, top: 0.016, side: 0.0025, taper: 0.6, at: [0.56, 0.76], locks: 900, len: [0.022, 0], curl: 0.0036, turns: 1.6, wide: 0.0032, bright: 1.25 }, fade: 0.45, fuzz: [0.6, 5] },
  curls: { curl: { layers: 9, top: 0.022, side: 0.0035, taper: 0.5, at: [0.52, 0.76], locks: 1300, len: [0.034, 0], curl: 0.0048, turns: 1.8, wide: 0.0038, bright: 1.25 }, fade: 0.4, fuzz: [1, 6] }, afro: { curl: { layers: 11, top: 0.036, side: 0.03, locks: 1900, len: [0.05, 0.042], curl: 0.005, turns: 2.4, wide: 0.0042, bright: 1.25 } },
  short: { curl: { ...FUR, layers: 18, top: 0.026, side: 0.006, taper: 0.5, sweep: (x, u, z) => [0.3 + x * 0.5, -1.1 * (1 - u) - 0.1, 1.3 * u - 0.5 * (1 - u)] }, fuzz: [2, 6], fade: 0.2 },
  quiff: { curl: { ...FUR, layers: 26, top: 0.044, side: 0.005, taper: 0.55, sweep: (x, u, z) => [0.6, 0.3 * u - 1.1 * (1 - u), u * (z > 0 ? 0.25 : 0.6) - 0.4 * (1 - u)] }, fuzz: [1, 5], fade: 0.35 },
  spiky: { curl: { ...FUR, layers: 18, top: 0.027, side: 0.006, taper: 0.45, fine: 1.9, sweep: (x, u, z) => [0.35 + x * 0.6, -1.1 * (1 - u), (z > 0 ? 0.75 : 1) * u - 0.5 * (1 - u)] }, fuzz: [1.5, 6], fade: 0.25 },
  wavy: { curl: { ...FUR, layers: 30, top: 0.042, side: 0.018, fine: 1.5, tufts: 0.85, sweep: (x, u, z, h) => [0.7 + x * 0.5 + 0.35 * Math.sin(h * 7 + z * 6), -1.6 * (1 - u) - 1.2 * u * max(0, z), 0.8 * u - 0.7 * (1 - u) + 0.3 * Math.sin(h * 6 + x * 7)] }, fuzz: [2, 7] },
  fringe: { curl: { ...FUR, layers: 28, top: 0.031, side: 0.008, taper: 0.4, fine: 1.8, tufts: 0.8, sweep: (x, u, z) => [0.5 + x * 0.6, -1.2 * (1 - u) - 1.9 * u * max(0, z), 1.25 * u - 0.5 * (1 - u)] }, fuzz: [1.5, 6], fade: 0.2 },
  joey: { own: 1, fuzz: [2, 5], fade: 0.2 }, // his own hair, from the photo: see ownHair
  swept: { curl: { ...FUR, layers: 24, top: 0.03, side: 0.006, taper: 0.5, fine: 2, sweep: (x, u, z) => [x * 0.5, 0.2 * u - 0.8 * (1 - u), -1.5 * u - 0.6 * (1 - u)] }, fuzz: [1.5, 6], fade: 0.35 },
  slick: { shape: 'slick', top: 1, side: 0.9 }, tied: { shape: 'tied', top: 0.7, side: 0.55, locks: { locks: 0.01, len: [0.02, 0.02], comb: 3, wide: 0.01, bun: 1, bright: 1.7 } }, messy: { curl: { ...FUR, layers: 28, top: 0.041, side: 0.007, taper: 0.5, at: [0.52, 0.8], fine: 1.4, tufts: 0.9, sweep: (x, u, z) => [0.5 * Math.sin(z * 7 + 1) + x * 0.6, -1.1 * (1 - u) - 0.9 * u * max(0, z), (0.7 + 0.6 * Math.sin(x * 8)) * u - 0.5 * (1 - u)] }, fuzz: [1.5, 6], fade: 0.25 },
  ringlets: { curl: { layers: 6, top: 0.022, side: 0.004, at: [0.5, 0.75], locks: 1500, len: [0.07, 0.03], curl: 0.0085, turns: 1.9, wide: 0.0055 }, fade: 0.3, fuzz: [1.5, 7] },
  dreads: { curl: { layers: 5, top: 0.009, side: 0.005, ropes: 120, len: [0.13, 0.07], wide: 0.0046 } },
  locs: { curl: { layers: 5, top: 0.009, side: 0.005, ropes: 120, back: 1, len: [0.17, 0.12], wide: 0.0044 } },
  braids: { curl: { layers: 8, top: 0.0085, side: 0.007, rows: 1 } },
  flow: { curl: { ...FUR, layers: 20, top: 0.03, side: 0.014, fine: 1.5, tufts: 0.85, sweep: (x, u, z) => [x * 0.9, -1.6 * (1 - u), -0.9 * u - 0.5 * (1 - u)], locks: 1300, seg: 16, len: [0.15, 0.1], comb: 2, curl: 0.006, turns: 1.3, wide: 0.012, bright: 1.05 }, fuzz: [2, 7] }, // down to the neck
  bigcurls: { curl: { layers: 9, top: 0.045, side: 0.06, locks: 1500, seg: 24, len: [0.13, 0.21], curl: 0.012, turns: 2.6, wide: 0.009, bright: 1.5 } },
};

const PICS = {}, wait = new Map();
function strands(name) { // the picture arrives a moment after the first player who needs it
  if (!PICS[name]) {
    const t = (PICS[name] = Object.assign(new T.Texture(), { flipY: true, anisotropy: 4, colorSpace: T.NoColorSpace })), i = new Image();
    wait.set(name, new Promise((ok) => { i.onload = () => { t.image = i; t.needsUpdate = true; ok(); }; i.onerror = ok; })); i.src = asset(`hair-${name}.webp`).href;
  }
  return PICS[name];
}
export const hairReady = (look) => { const k = look && (look.style === 'bun' ? 'tied' : STYLES[look.style]?.shape); if (k) strands(k); return Promise.all(wait.values()); }; // with a look: fetch the picture it needs

function hairMaterial(name, color, fade) {
  const m = new T.MeshStandardMaterial({ color, map: strands(name), roughness: 0.52, side: T.DoubleSide, envMapIntensity: 0.45, alphaTest: 0.42, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.fade = { value: fade };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 high; varying vec3 vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = high;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHigh; uniform float fade;').replace('#include <map_fragment>', `
      vec2 hs = texture2D(map, vMapUv).rg; float cut = fade <= 0.0 ? 1.0 : smoothstep(fade - 0.14, fade + 0.04, vHigh.x + (hs.r - 0.5) * 0.16);
      cut *= smoothstep(-0.05, 0.16, vHigh.z + (hs.r - 0.5) * 0.3); // the hairline breaks up into single hairs
      diffuseColor.a = hs.g * cut; diffuseColor.rgb = (diffuseColor.rgb * (0.25 + 1.5 * hs.r * hs.r) + vec3(0.03, 0.027, 0.024) * pow(hs.r, 4.0)) * mix(0.5, 1.0, vHigh.y);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.onBeforeCompile = dull(m.onBeforeCompile); m.customProgramCacheKey = () => 'hair-shape'; return m;
}

// Clipped closer at the sides and the back, and never a smooth dome on top.
function tousle(M) {
  const P = Float32Array.from(M.pos); for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2], side = ss(0.052, 0.074, abs(x)) * (1 - ss(0.05, 0.085, z)), back = ss(0.05, 0.08, -z), q = 1 - (0.15 * side + 0.07 * back) * (1 - ss(0.045, 0.115, y)), a = Math.atan2(x, z), up = ss(0.07, 0.15, y);
    const bump = (0.0032 * Math.sin(a * 5 + y * 40 + 1) + 0.0026 * Math.sin(a * 11 - y * 70) + 0.0018 * Math.sin(x * 210 + z * 170)) * (0.35 + 0.65 * up); P[i] = x * q + M.nor[i] * bump; P[i + 1] = y + M.nor[i + 1] * bump; P[i + 2] = z * (1 - (1 - q) * 0.4) + M.nor[i + 2] * bump;
  }
  return { ...M, pos: P };
}

// Loose locks over that shape: about a thousand thin, tapering, overlapping strips that run from the crown down over the fringe, each a little
// different in colour, lift and length, so the hair has depth and a soft, uneven edge.
function locks(M, look) {
  const rows = M.n, cols = M.pos.length / 3 / rows, P = [], N = [], U = [], C = [], I = [], W = []; let s = 77; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, a = [0, 0, 0], b = [0, 0, 0], base = new T.Color(look.hair).multiplyScalar(3.1);
  const pick = (from, u, v, out) => { const x = ((u % 1) + 1) % 1 * (cols - 1), y = Math.min(rows - 1.001, Math.max(0, v * (rows - 1))), i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j; for (let k = 0; k < 3; k++) { const q = (jj, ii) => from[(grid(jj, Math.min(cols - 1, ii))) * 3 + k]; out[k] = (q(j, i) * (1 - f) + q(j, i + 1) * f) * (1 - g) + (q(j + 1, i) * (1 - f) + q(j + 1, i + 1) * f) * g; } return out; };
  const byRow = Math.abs(M.uv[1] - M.uv[3]) < 1e-6, grid = (j, i) => (byRow ? j * cols + i : i * rows + j), SEG = 7;
  const tuft = Array.from({ length: 40 }, () => [r(), r(), 0.5 + 1.0 * r(), 0.0075 * r() * r()]); // where it gathers, how far down it reaches, its colour, how far it stands off
  for (let n = 0; n < 2500; n++) { const wisp = n >= 1150; // wisps: single thin strands along the edge
    const u0 = r(), v0 = wisp ? 0.5 + 0.3 * r() : n < 160 ? 0.002 + 0.02 * r() : 0.03 + 0.67 * r() ** 0.8, long = 0.22 + 0.2 * r(), cl = Math.min(39, Math.floor(u0 * 40)), mid = (cl + 0.2 + 0.6 * tuft[cl][0]) / 40, front = Math.max(0, 1 - abs(u0 - 0.5) * 5), fly = wisp && r() < 0.12, reach = 0.945 + 0.105 * tuft[cl][1] * (tuft[cl][1] > 0.8 ? 1.35 : 1) - (tuft[cl][0] > 0.82 ? 0.05 * front : 0) + 0.05 * front * Math.sin((u0 - 0.5) * 16), off = abs(u0 - mid) * 40, pull = 0.62 + 0.36 * r(), end = wisp ? reach - 0.05 * off + 0.03 * (r() - 0.4) : Math.min(reach - 0.05 * off + 0.01 * r(), v0 + long), drift = 0.02 + (r() - 0.5) * (wisp ? 0.012 : 0.04), sweep = (r() - 0.5) * 0.02, lift = fly ? 0.006 + 0.009 * r() : 0.0015 + 0.0055 * r() * r(), wide = wisp ? 0.0012 + 0.0022 * r() : 0.004 + 0.007 * r(), tone = (0.62 + 0.75 * r() * r()) * tuft[cl][2], warm = r() * 0.12, id = r() * 50, k0 = P.length / 3, spine = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, v = v0 + (end - v0) * t, u = u0 + (mid - u0) * pull * t * t + drift * t * t + sweep * Math.sin(t * 5 + id), out = lift * Math.sin(Math.min(1, t * 1.35) * Math.PI * 0.62) + 0.0008 + tuft[cl][3] * Math.min(1, t * 2); pick(M.pos, u, v, a); pick(M.nor, u, v, b); const l = Math.hypot(...b) || 1; b[0] /= l; b[1] /= l; b[2] /= l;
      const c = pick(M.pos, u + 0.004, v, [0, 0, 0]), dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], m = Math.hypot(dx, dy, dz) || 1, w = (wide * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.6 + 0.12) * Math.PI / 2)) * (1 - 0.82 * t ** 3)) / 2;
      for (const e of [-1, 1]) { P.push(a[0] + b[0] * out + (dx / m) * w * e, a[1] + b[1] * out + (dy / m) * w * e, a[2] + b[2] * out + (dz / m) * w * e); const nx = b[0] + (dx / m) * e * 0.7, ny = b[1] + (dy / m) * e * 0.7, nz = b[2] + (dz / m) * e * 0.7; N.push(nx, ny, nz); U.push(e * 0.5 + 0.5, t + Math.floor(id) * 2); const dark = 0.55 + 0.45 * Math.min(1, t * 2.2); C.push(base.r * tone * dark * (1.0 + warm * 0.6), base.g * tone * dark, base.b * tone * dark * (1 - warm)); }
      spine.push([a[0] + b[0] * out, a[1] + b[1] * out, a[2] + b[2] * out]);
      if (i) { const q = k0 + i * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    }
    for (let i = 0; i <= SEG; i++) { const p = spine[Math.max(0, i - 1)], q = spine[Math.min(SEG, i + 1)], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1; for (let e = 0; e < 2; e++) W.push(d[0] / l, d[1] / l, d[2] / l); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('along', new T.Float32BufferAttribute(W, 3)); g.setIndex(I);
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: T.DoubleSide, envMapIntensity: 0.9, alphaToCoverage: true }); m.defines = { USE_UV: '' };
  m.onBeforeCompile = (q) => {
    // Light on hair runs in two bands across the strands: a narrow bright one, and below it a wide one in the colour of the hair.
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 along; varying vec3 vAlong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = normalMatrix * along;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAlong; float hairs = 0.0;').replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
      { vec3 way = normalize(vAlong), eye = normalize(vViewPosition), out2 = normalize(vNormal); float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb, vec3(1.0)), 0.01), 0.0, 1.0);
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 L = directionalLights[i].direction, H = normalize(L + eye); float face = smoothstep(-0.3, 0.5, dot(out2, L)) * (i == 0 ? lit : 0.7), a = dot(normalize(way + out2 * (-0.12 + 0.22 * (hairs - 0.5))), H), b = dot(normalize(way + out2 * (0.16 + 0.22 * (hairs - 0.5))), H);
          outgoingLight += directionalLights[i].color * face * (vec3(0.036, 0.031, 0.026) * pow(sqrt(max(0.0, 1.0 - a * a)), 90.0) * hairs + diffuseColor.rgb * 0.30 * pow(sqrt(max(0.0, 1.0 - b * b)), 14.0)); } }
      #endif
      #include <opaque_fragment>`).replace('#include <color_fragment>', `#include <color_fragment>
    float id = floor(vUv.y / 2.0), al = vUv.y - id * 2.0, n1 = fract(sin(floor(vUv.x * 9.0) * 12.9898 + id * 78.233) * 43758.5453), n2 = fract(sin(floor(vUv.x * 23.0) * 39.346 + id * 11.135) * 24634.6345);
    hairs = 0.35 * n1 + 0.65 * n2; diffuseColor.rgb *= 0.35 + 0.95 * n1 * n1 + 0.55 * n2; float tip = 0.74 + 0.26 * n1, a = (1.0 - smoothstep(tip - 0.1, tip, al)) * smoothstep(0.0, 0.12, al + 0.05 * n2) * smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x); diffuseColor.a *= a; if (diffuseColor.a < 0.1) discard;`); };
  m.onBeforeCompile = dull(m.onBeforeCompile, 0.35); m.customProgramCacheKey = () => 'own-locks'; const h = new T.Mesh(g, m); h.frustumCulled = false; return h;
}

// The star's own hair (tools/hair.py): a shape over the head with the hair of the family photo on it. A second, thinner coat of single hairs
// over the first softens the outline and the edge.
function ownHair(look) {
  const M = tousle(look.mane), tint = new T.Color(look.hair), base = new T.Color('#30211a'), make = (out, cover) => {
    const n = M.pos.length / 3, P = new Float32Array(M.pos.length); for (let i = 0; i < n * 3; i++) P[i] = M.pos[i] + M.nor[i] * out;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(M.nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.index);
    const m = new T.MeshStandardMaterial({ map: M.map, color: look.hair === '#30211a' ? '#ffffff' : new T.Color(tint.r / base.r, tint.g / base.g, tint.b / base.b), bumpMap: M.map, bumpScale: 2.2, roughness: 0.62, side: T.DoubleSide, envMapIntensity: 0.35, alphaToCoverage: true });
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float hairs = dot(texture2D(map, vMapUv * vec2(3.0, 0.35)).rgb, vec3(3.0)); diffuseColor.rgb *= 1.5; diffuseColor.a = ${cover ? 'diffuseColor.a * smoothstep(CUT, CUT + 0.12, hairs) * smoothstep(5.0, 1.5, fwidth(vMapUv.x) * 2048.0)' : 'smoothstep(0.35, 0.65, diffuseColor.a) * smoothstep(0.0, 0.05, vMapUv.y + 0.04 * hairs - mix(0.07, 0.19, smoothstep(0.24, 0.12, abs(vMapUv.x - 0.5))))'}; if (diffuseColor.a < 0.06) discard;`.replaceAll('CUT', (0.4 + cover).toFixed(2))); };
    m.onBeforeCompile = dull(m.onBeforeCompile, 0.35); m.customProgramCacheKey = () => 'own-hair' + cover; const h = new T.Mesh(g, m); h.frustumCulled = false; return h;
  };
  return [make(0, 0), locks(M, look)];
}

const BROWN = new T.Color('#6a4a38'); // beards are a little lighter than the hair
const shared = new Map();
function shapedHair(S, scalp, color, size) {
  const H = HAIR.hairs[S.shape], n = H.points, P = new Float32Array(n * 3), N = new Float32Array(n * 3), top = S.top ?? 1, side = S.side ?? top;
  if (!shared.has(S.shape)) {
    const uv = new Float32Array(n * 2), hi = new Float32Array(n * 3); let far = 0; const len = Float32Array.from({ length: n }, (_, i) => hypot(H.off[i * 3], H.off[i * 3 + 1], H.off[i * 3 + 2]) / 60000); for (const l of len) far = max(far, l);
    for (let i = 0; i < n; i++) { uv[i * 2] = H.uv[i * 2] / 65535; uv[i * 2 + 1] = H.uv[i * 2 + 1] / 65535; hi[i * 3] = H.high[i] / 255; hi[i * 3 + 1] = ss(0, min(0.02, far), len[i]); let g = 0; for (let j = 0; j < 3; j++) g += scalp.grow[H.on[i * 3 + j]] * (j < 2 ? H.share[i * 2 + j] / 255 : 1 - (H.share[i * 2] + H.share[i * 2 + 1]) / 255); hi[i * 3 + 2] = max(g, ss(0.006, 0.016, len[i]), 1 - ss(0.6, 0.85, H.high[i] / 255)); }
    shared.set(S.shape, { uv: new T.BufferAttribute(uv, 2), high: new T.BufferAttribute(hi, 3), index: new T.BufferAttribute(H.index.slice(), 1) });
  }
  for (let i = 0; i < n; i++) {
    const a = H.on[i * 3] * 3, b = H.on[i * 3 + 1] * 3, c = H.on[i * 3 + 2] * 3, u = H.share[i * 2] / 255, v = H.share[i * 2 + 1] / 255, w = 1 - u - v, k = (side + (top - side) * ss(0.35, 0.95, H.high[i] / 255)) / 60000 * size;
    for (let j = 0; j < 3; j++) { P[i * 3 + j] = scalp.pos[a + j] * u + scalp.pos[b + j] * v + scalp.pos[c + j] * w + H.off[i * 3 + j] * k + H.normal[i * 3 + j] / 127 * 0.001; N[i * 3 + j] = H.normal[i * 3 + j] / 127; }
  }
  const g = new T.BufferGeometry(), s = shared.get(S.shape); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', s.uv); g.setAttribute('high', s.high); g.setIndex(s.index);
  const m = new T.Mesh(g, hairMaterial(S.shape, color, S.fade ?? 0)); m.frustumCulled = false; return m;
}

// Everything that grows on one head. scalp: { pos, nor, grow, index } in the head's own space. face: the head's points at the near level, same space.
export function makeLook(look, scalp, face, { near, seed }) {
  const S = { ...STYLES[look.style], ...look.cut }, out = [];
  if (S.curl && look.cut) S.curl = { ...S.curl, top: S.curl.top * (look.cut.top ?? 1), side: S.curl.side * (look.cut.side ?? 1) }; // cut: his own version of the style
  if (S.own && look.mane) { out.push(...ownHair(look)); return out; }
  if (S.shape) out.push(shapedHair(S, scalp, look.hair, 1));
  if (S.fuzz && !S.curl) out.push(makeHair({ layers: 5, side: S.fuzz[0] / 1000, top: (S.fuzz[1] + (near ? 0 : 4)) / 1000, dense: 1 }, scalp, look.hair, { seed, near }));
  if (S.curl) out.push(makeHair({ dense: 1, puff: 1, ...S.curl }, scalp, look.hair, { seed, near }));
  if (S.locks && (near || S.locks.bun)) out.push(makeHair({ layers: 0, side: 0.004, top: 0.006, dense: 1, ...S.locks }, scalp, look.hair, { seed, near }));
  if (look.band && face) { // a headband, laid round the head just above the forehead
    const n = 40, R = new Float32Array(n), at = (y, z) => y - (0.047 + z * 0.42), P = [], N = [], I = []; for (const p of [face.points, scalp.pos]) for (let i = 0; i < p.length; i += 3) if (abs(at(p[i + 1], p[i + 2])) < 0.012) { const a = Math.round(((Math.atan2(p[i], p[i + 2]) / PI + 1) / 2) * n) % n; R[a] = max(R[a], hypot(p[i], p[i + 2])); }
    for (let i = 0; i <= n; i++) { const q = R.slice(), a = (i / n * 2 - 1) * PI, r = max(q[i % n], (q[(i + 1) % n] + q[(i + n - 1) % n]) / 2) + 0.004, s = Math.sin(a), c = Math.cos(a); for (const [h, o] of [[-0.012, -0.003], [-0.009, 0.001], [0.009, 0.001], [0.012, -0.003]]) { P.push(s * (r + o), 0.047 + c * r * 0.42 + h, c * (r + o)); N.push(s, 0, c); } if (i) for (let j = 0; j < 3; j++) { const v = i * 4 + j; I.push(v - 4, v, v - 3, v, v + 1, v - 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); out.push(new T.Mesh(g, new T.MeshStandardMaterial({ color: look.band, roughness: 0.95, side: T.DoubleSide })));
  }
  const b = look.beard, len = b?.[3] ?? 0;
  if (near && face && len >= 3.5) { // beards long enough to stand off the skin
    const B = HAIR.beard, n = B.points, pos = new Float32Array(n * 3), grow = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = B.share[i * 2] / 255, v = B.share[i * 2 + 1] / 255, w = 1 - u - v, q = [B.on[i * 3] * 3, B.on[i * 3 + 1] * 3, B.on[i * 3 + 2] * 3];
      for (let j = 0; j < 3; j++) pos[i * 3 + j] = B.pos[i * 3 + j] / 18000 + face.moved[q[0] + j] * u + face.moved[q[1] + j] * v + face.moved[q[2] + j] * w - face.at[j];
      grow[i] = min(1, max(B.grow[i * 3] * b[0], B.grow[i * 3 + 1] * b[1], B.grow[i * 3 + 2] * b[2]) / 255 * 1.2);
    }
    out.push(makeHair({ layers: 6, side: len / 1400, top: len / 1400, dense: 1, down: 1, fine: 1.6 }, { pos, nor: face.normals(pos, B.index), grow, index: B.index }, new T.Color(look.beardHair ?? look.hair).lerp(BROWN, 0.22), { seed, near }));
  }
  return out.filter(Boolean);
}

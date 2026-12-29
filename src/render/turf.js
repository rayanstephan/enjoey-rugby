// The turf: real blades in a texture, clumps that grow unevenly, mowing bands and wear, as in ComPete's ground, with the
// rugby league markings painted into a picture the shader reads. Red: lines and numbers. Green: lighter and darker growth.
// Blue: worn earth in the middle third (where the forwards work) and under the posts.
import * as T from '../../vendor/three.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// Grass grows in clumps: lumps from half a metre down to a few centimetres, in a tile that repeats without a seam.
let TUFTS = null;
export function tufts() {
  if (TUFTS) return TUFTS;
  const n = 512, sum = new Float32Array(n * n), px = new Uint8Array(n * n * 4); let seed = 7;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5; };
  for (const [r, k] of [[14, 0.16], [6, 0.3], [3, 0.5], [1.4, 0.8], [0.7, 0.8]]) { // plain noise, smoothed to round lumps r dots wide
    let a = Float32Array.from({ length: n * n }, rnd), b = new Float32Array(n * n); const R = Math.ceil(r * 2.5), w = [...Array(R * 2 + 1)].map((_, i) => Math.exp(-(((i - R) / r) ** 2) / 2)), all = w.reduce((x, y) => x + y), power = (0.2887 * w.reduce((x, y) => x + y * y, 0)) / all / all;
    for (let turn = 0; turn < 2; turn++) { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let i = -R; i <= R; i++) v += w[i + R] * a[y * n + ((x + i) & (n - 1))]; b[x * n + y] = v / all; } [a, b] = [b, a]; }
    for (let i = 0; i < n * n; i++) sum[i] += (a[i] / power) * k * 0.2;
  }
  for (let i = 0; i < n * n; i++) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.max(0, Math.min(255, 127.5 + sum[i] * 150));
  const t = new T.DataTexture(px, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return (TUFTS = t);
}

// No two pitches are the same green or mown the same way. TURF: colour of the light bands and of the dark ones.
const TURF = [[[0.72, 1.22, 0.1], [0.56, 1.02, 0.07]], [[0.66, 1.18, 0.2], [0.53, 1.01, 0.15]], [[0.62, 1.2, 0.13], [0.48, 1.0, 0.1]], [[0.78, 1.2, 0.15], [0.63, 1.04, 0.11]]];
const MOW = [[5.5, 0], [9.5, 0], [5.5, 5.5], [8, 8], [5.5, 0], [12, 0]]; // metres: width of the bands across the pitch, and of those along it (0: none)
const pickBy = (id, k, list) => { let h = 2166136261 ^ k; for (const c of String(id ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return list[((h ^ (h >>> 13)) >>> 0) % list.length]; };

// The painted marks: W x H metres of the ground, touch-in-goal and dead-ball lines included.
export function rugbyMarks(P, W, H, size) {
  const k = size / W, [c, g] = canvas(size, Math.round(H * k));
  const X = (m) => (m + W / 2) * k, Y = (m) => (m + H / 2) * k, L = P.length, B = P.width, D = L / 2 + P.inGoal, ten = P.ten;
  g.fillStyle = 'rgb(0,128,0)'; g.fillRect(0, 0, c.width, c.height);
  const blot = (x, y, r, rgb, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (let i = 0; i < 1500; i++) blot(Math.random() * c.width, Math.random() * c.height, (0.3 + Math.random() ** 2 * 5) * k, `0,${Math.random() < 0.5 ? 60 : 200},0`, 0.05 + Math.random() * 0.09);
  g.globalCompositeOperation = 'lighter';
  for (const e of [-1, 1]) for (let i = 0; i < 60; i++) blot(X(e * (D - 1.5 - Math.random() ** 1.6 * 5)), Y((Math.random() + Math.random() - 1) * B * 0.36), (0.15 + Math.random() * 0.75) * k, '0,0,255', 0.06 + Math.random() * 0.13);
  for (let i = 0; i < 90; i++) blot(X((Math.random() - 0.5) * L), Y((Math.random() - 0.5) * B), (0.05 + Math.random() * 0.16) * k, '0,0,255', 0.12);
  g.globalCompositeOperation = 'source-over';

  g.strokeStyle = g.fillStyle = 'rgb(240,0,0)'; g.lineWidth = Math.max(2, 0.12 * k);
  const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1)); g.stroke(); };
  g.strokeRect(X(-D), Y(-B / 2), 2 * D * k, B * k); // touch, touch in-goal and dead-ball lines
  for (let x = -L / 2; x <= L / 2 + 0.01; x += ten) line(x, -B / 2, x, B / 2);
  g.lineWidth = Math.max(3, 0.2 * k); for (const e of [-1, 1]) line((e * L) / 2, -B / 2, (e * L) / 2, B / 2); // try lines a touch heavier
  // Broken lines "10" and "20" in from touch: a dash across every line, and half way between.
  g.lineWidth = Math.max(2, 0.12 * k);
  const dash = ten * 0.13;
  for (const z of [-1, 1]) for (const t of [1, 2]) for (let x = -L / 2; x <= L / 2 + 0.01; x += ten / 2) line(Math.max(-L / 2, x - dash), z * (B / 2 - t * ten), Math.min(L / 2, x + dash), z * (B / 2 - t * ten));
  line(-dash, 0, dash, 0); g.beginPath(); g.arc(X(0), Y(0), 0.2 * k, 0, 7); g.fill(); // the halfway mark
  // Numbers either side of each line, with an arrow to the nearer try line.
  const tall = ten * 0.36;
  g.font = `900 ${tall * k}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; g.textBaseline = 'middle';
  for (let i = 1; i < Math.round(L / ten); i++) {
    const x = -L / 2 + i * ten, v = Math.min(i, Math.round(L / ten) - i), e = Math.sign(x);
    for (const z of [-1, 1]) {
      const y = z * (B / 2 - 1.5 * ten), gap = ten * 0.045;
      g.save(); g.translate(X(x), Y(y)); g.scale(0.86, 1);
      g.textAlign = 'right'; g.fillText(String(v), -gap * k, 0); g.textAlign = 'left'; g.fillText('0', gap * k, 0); g.restore();
      if (Math.abs(x) > 0.1) { const ax = X(x + e * ten * 0.3), r = ten * 0.062 * k; g.beginPath(); g.moveTo(ax + e * r * 1.5, Y(y)); g.lineTo(ax, Y(y) - r); g.lineTo(ax, Y(y) + r); g.fill(); }
    }
  }
  return Object.assign(new T.CanvasTexture(c), { anisotropy: 8 });
}

// The pitch material. blades: the grass picture (repeats). Returns the material and the marks (dispose them with it).
export function makeTurf(P, W, H, teamId, { blades, size, rough = 1 }) {
  const marks = { value: rugbyMarks(P, W, H, size) }, tuft = tufts();
  const [across, along] = pickBy(teamId, 3, MOW), even = (len, w) => len / (Math.max(1, Math.round(len / w / 2)) * 2), sz = { value: new T.Vector4(W, H, even(P.length, across), P.length / 2) };
  const mow = { value: new T.Vector2(along ? even(P.width, along) : 0, P.width / 2) }, turf = { value: pickBy(teamId, 7, TURF).map((c) => new T.Vector3(...c)) };
  const mat = new T.MeshStandardMaterial({ roughness: rough, envMapIntensity: 0 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.blades = { value: blades }; s.uniforms.marks = marks; s.uniforms.tufts = { value: tuft }; s.uniforms.sz = sz; s.uniforms.mow = mow; s.uniforms.turfs = turf;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform sampler2D blades, marks, tufts; uniform vec4 sz; uniform vec2 mow; uniform vec3 turfs[2];')
      .replace('#include <map_fragment>', `#include <map_fragment>
        const vec3 MEAN = vec3(0.091, 0.148, 0.040);
        vec3 g1 = texture2D(blades, vG / 0.8).rgb, g2 = texture2D(blades, mat2(0.8, 0.6, -0.6, 0.8) * vG / 5.3, 3.2).rgb, g3 = texture2D(blades, mat2(0.28, -0.96, 0.96, 0.28) * vG / 31.0, 4.6).rgb; // the last two blurred: tufts and patches
        vec3 m = texture2D(marks, vec2(vG.x / sz.x + 0.5, 0.5 - vG.y / sz.y)).rgb;
        float fine = dot(g1, vec3(0.3, 0.6, 0.1)) / 0.12, mid = dot(g2, vec3(0.3, 0.6, 0.1)) / 0.12, big = dot(g3, vec3(0.3, 0.6, 0.1)) / 0.12;
        float edge = (mid - 1.0) * 0.12, band = smoothstep(-0.05, 0.05, sin((vG.x + sz.w) / sz.z * 3.14159) + edge) * 2.0 - 1.0; // rolled towards us, then away, with a clean edge
        if (mow.x > 0.0) band = band * 0.5 + (smoothstep(-0.05, 0.05, sin((vG.y + mow.y) / mow.x * 3.14159) + edge) - 0.5);
        if (abs(vG.x) > sz.w) band *= 0.4;
        float t1 = texture2D(tufts, mat2(0.94, 0.34, -0.34, 0.94) * vG / 4.3).r, t2 = texture2D(tufts, mat2(0.5, -0.87, 0.87, 0.5) * vG / 9.7 + 0.3).r, t3 = texture2D(tufts, vG * vec2(0.05, 0.0045) + 0.6, 2.0).r; // clumps, and the mower's tracks
        float clump = 1.0 + (t1 - 0.5) * 0.75 + (t2 - 0.5) * 0.45 + (t3 - 0.5) * 0.22;
        vec3 grain = mix(MEAN, g1, mix(0.3, 0.75, smoothstep(26.0, 7.0, length(vViewPosition)))) / MEAN * mix(1.0, mid, 0.26) * mix(1.0, big, 0.20) * clamp(clump, 0.35, 1.8) * (1.0 + (m.g - 0.5) * 0.34);
        vec3 turf = vec3(0.158, 0.15, 0.142) * mix(vec3(dot(grain, vec3(0.3, 0.6, 0.1))), grain, 0.35) * mix(turfs[1], turfs[0], 0.5 + 0.5 * band);
        turf = mix(turf, vec3(0.17, 0.135, 0.07) * (0.5 + 0.5 * fine), clamp(m.b * (0.75 + 0.6 * (mid - 1.0)), 0.0, 0.65));
        float away = smoothstep(0.03, 0.14, max(fwidth(vG.x), fwidth(vG.y))); // far off a line is thinner than a dot of the picture: it pales instead of breaking up
        float line = mix(smoothstep(0.22, 0.70, m.r + (fine - 1.0) * 0.12 + (clump - 1.0) * 0.35), min(1.0, m.r * 1.15), away); turf = mix(turf, vec3(0.98, 1.0, 0.90) * (0.45 + 0.55 * min(fine, 1.5)) * (0.75 + 0.25 * clump), line * 0.88);
        diffuseColor.rgb = turf * 0.54;`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.15;'); // grass has no shine: it would wash the green out to grey
  };
  return { mat, marks };
}

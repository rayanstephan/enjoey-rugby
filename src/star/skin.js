// How a player catches the light: skin with pores and sweat that lets some light through, wet eyes, and cloth that creases
// as its wearer runs. One material for a whole body; which part a pixel belongs to follows from its place in the texture
// (atlas.js). The two small patterns are made here when the game starts and shared by everybody.
import * as T from '../../vendor/three.js';
import { relief, shade } from './atlas.js';
import { MOOD_HEAD, MOOD_VERTEX } from './moods.js';
import { GRIP_HEAD, GRIP_VERTEX, RELAXED } from './grip.js';

const { floor, hypot, abs, min, max } = Math, N = 256;
const chance = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wrap = (v, n) => ((v % n) + n) % n;
function noise(x, y, nx, ny, s) { // smooth noise that repeats after nx by ny cells
  const ix = floor(x), iy = floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), at = (i, j) => chance(wrap(ix + i, nx), wrap(iy + j, ny), s);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}
// A repeating picture from a height: red and green are its slope, blue the height or, for skin, blotches.
function pattern(height, steep, blue = null) {
  const h = new Float32Array(N * N), d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = height(x / N, y / N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, a = (u, v) => h[wrap(y + v, N) * N + wrap(x + u, N)];
    d[i] = max(0, min(255, 127.5 + (a(-1, 0) - a(1, 0)) * steep)); d[i + 1] = max(0, min(255, 127.5 + (a(0, -1) - a(0, 1)) * steep)); d[i + 2] = 255 * (blue ? blue(x / N, y / N) : h[y * N + x]); d[i + 3] = 255;
  }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// Pores: little pits between fine lines.
const cells = (x, y, n, s) => { let a = 9, b = 9; const px = x * n, py = y * n, ix = floor(px), iy = floor(py); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = wrap(ix + i, n), v = wrap(iy + j, n), q = hypot(ix + i + chance(u, v, s) - px, iy + j + chance(u, v, s + 1) - py); if (q < a) { b = a; a = q; } else if (q < b) b = q; } return [a, b]; };
const SKIN = { value: pattern((x, y) => { const [a, b] = cells(x, y, 34, 3); return min(1, (b - a) * 1.6) * 0.75 - max(0, 1 - a * 3.4) * 0.7 + 0.35 * noise(x * 60, y * 60, 60, 60, 5); }, 150, (x, y) => 0.5 * noise(x * 7, y * 7, 7, 7, 8) + 0.3 * noise(x * 19, y * 19, 19, 19, 9) + 0.2 * noise(x * 64, y * 64, 64, 64, 10)) };
// Creases: long soft ridges, bent and broken up, mostly running down the cloth.
const ridge = (x, y, nx, ny, s) => { const w = noise(x * 3, y * 3, 3, 3, s + 7) * 1.5, v = 1 - abs(2 * noise(x * nx + w, y * ny + w, nx, ny, s) - 1); return v * v * v; };
const FOLDS = { value: pattern((x, y) => 0.62 * ridge(x, y, 5, 2, 21) * (0.25 + 0.95 * noise(x * 4, y * 4, 4, 4, 31)) + 0.38 * ridge(x, y, 9, 5, 22) * noise(x * 6, y * 6, 6, 6, 32), 1500) };

// Light bends round skin, red the furthest, and shines through at the edge of a shadow.
const LIGHTS = T.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color;
	vec3 through = skinPart * vec3(0.27, 0.13, 0.085); vec3 soft = clamp((dot(geometryNormal, directLight.direction) + through) / (1.0 + through), 0.0, 1.0); soft *= mix(vec3(1.0), soft, skinPart * 0.25);`)
  .replace(/reflectedLight\.directDiffuse \+= irradiance \* /, 'reflectedLight.directDiffuse += (skinPart > 0.0 ? soft * directLight.color : irradiance) * ');
if (!LIGHTS.includes('soft * directLight.color')) throw new Error('three.js has changed: see LIGHTS in skin.js');

// The close-up star (FINE): detail goes by the place on the body, from three sides, so it has no seams and is never stretched. Slopes are
// in metres of height per metre, bent into the normal at the end.
const FINE_HEAD = `
  varying vec3 vNo; varying vec4 vDigit; uniform vec3 flesh; uniform sampler2D chest; vec3 slope = vec3(0.0); float dull = 0.0, wet = 0.0;
  vec3 tri(sampler2D t, vec3 p, float f, float amp) { vec3 w = pow(abs(vNo), vec3(4.0)); w /= w.x + w.y + w.z; vec3 a = texture2D(t, p.xy * f).rgb, b = texture2D(t, p.zy * f + 0.31).rgb, c = texture2D(t, p.xz * f + 0.62).rgb; slope -= amp * (w.z * vec3(a.xy - 0.5, 0.0) + w.x * vec3(0.0, b.y - 0.5, b.x - 0.5) + w.y * vec3(c.x - 0.5, 0.0, c.y - 0.5)); return vec3(0.0, 0.0, a.b * w.z + b.b * w.x + c.b * w.y); }
  vec3 bend(vec3 p, vec3 n, float face) { vec2 dh = vec2(dot(slope, dFdx(vRest)), dot(slope, dFdy(vRest))); vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * face; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(max(abs(det), 1e-12) * n - g); }
  float line(float x, float at, float w) { float d = (x - at) / w; return exp(-d * d); }`;
const FINE_SKIN = `
          float mott = tri(pores, vRest + own * 0.013, 3.1, 0.0).b - 0.5, fleck = tri(pores, vRest, 11.0, 0.16).b - 0.5, pore = tri(pores, vRest, 27.0, head ? 0.48 : 0.34).b - 0.5; vec3 bare = flesh; float side = smoothstep(-0.2, 0.7, vNo.z);
          if (limb) diffuseColor.rgb = mix(diffuseColor.rgb, bare, 0.8); else { bare *= mix(vec3(0.92, 0.86, 0.84), vec3(0.62, 0.52, 0.50), smoothstep(1.49, 1.535, vRest.y) * smoothstep(-0.02, 0.05, vRest.z)); diffuseColor.rgb = mix(diffuseColor.rgb, bare, 0.92 * smoothstep(1.545, 1.505, vRest.y)); } // the neck, in the shade of the jaw
          diffuseColor.rgb *= 1.0 + mott * vec3(0.30, 0.52, 0.58) + fleck * vec3(0.20, 0.34, 0.36) + pore * vec3(0.17, 0.22, 0.23);
          if (head) { vec3 q = vec3(abs(vRest.x), vRest.y, vRest.z); float flush = (0.35 + 0.65 * heat) * (0.8 * exp(-(pow((q.x - 0.046) / 0.022, 2.0) + pow((q.y - 1.615) / 0.024, 2.0))) + 0.7 * exp(-(pow(q.x / 0.014, 2.0) + pow((q.y - 1.618) / 0.012, 2.0)))) * smoothstep(0.0, 0.05, q.z) + 0.5 * smoothstep(0.072, 0.082, q.x); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 0.80, 0.75), clamp(flush, 0.0, 1.0) * (0.75 + 0.9 * (fleck + 0.5))); }
          tile = vec3(0.5, 0.5, 0.5 + pore); wet = smoothstep(0.08, 0.26, fleck + 0.5 * mott) * heat;
          float dt = vDigit.x, back = vDigit.y, lat = vDigit.z, big = max(vDigit.w, 0.5); float finger = 1.0 - smoothstep(8.0, 8.8, dt);
          if (limb && finger > 0.0) { // t from the fingertip in cm
            float wob = 0.05 * sin(lat * 9.0 + dt * 3.0), top = smoothstep(0.0, 0.5, back), pad = smoothstep(0.0, 0.5, -back), j1 = 2.5 * big, j2 = 4.9 * big;
            float knuck = 0.0, crease = 0.0; for (int k = -1; k < 2; k++) { knuck += line(dt + wob, j1 + float(k) * 0.17, 0.045) * 0.6 + line(dt - wob, j2 + float(k) * 0.24, 0.06); } crease = line(dt + wob, j1, 0.05) + line(dt - wob, j2, 0.055) + 0.8 * line(dt, j2 + 2.4, 0.07);
            float folds2 = knuck * top + crease * pad; diffuseColor.rgb *= 1.0 - vec3(0.20, 0.27, 0.28) * clamp(folds2, 0.0, 1.0) * finger;
            diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, 0.84, 0.80), finger * (0.75 * top * (line(dt, j1, 0.5) * 0.6 + line(dt, j2, 0.6)) + 0.85 * smoothstep(1.6, 0.2, dt)));
            vec2 nq = vec2(lat / 0.80, (dt - 0.62 * big) / (0.66 * big)); float nr = pow(pow(abs(nq.x), 3.0) + pow(abs(nq.y), 3.0), 0.3333), nail = (1.0 - smoothstep(0.90, 1.0, nr)) * smoothstep(0.1, 0.3, back), rim = line(nr, 1.03, 0.09) * smoothstep(0.1, 0.3, back);
            vec3 plate = mix(flesh * vec3(1.10, 0.94, 0.92), vec3(0.86, 0.78, 0.72), 0.25 + 0.55 * smoothstep(0.16, 0.05, dt / big) + 0.25 * smoothstep(1.02, 1.12, dt / big)); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.38 * rim), plate, nail); slope *= 1.0 - nail; dull = -0.4 * nail;
          }`;
const FINE_CLOTH = `
          vec3 wide = tri(folds, vRest + own * 0.1, 1.55, 0.52), small = tri(folds, vRest * vec3(1.0, 0.8, 1.0) + own.yxz * 0.1, 3.3, 0.25); float bulk = wide.b * 0.65 + small.b * 0.35;
          { float sx = sign(vRest.x), px = abs(vRest.x), low = 1.0 - smoothstep(1.0, 1.14, vRest.y), body = (1.0 - vArm) * step(0.86, vRest.y); vec2 dir = normalize(mix(vec2(0.8, 0.6), vec2(0.25, 1.0), low)); // pulled from the armpits, bunched at the waist
            vec2 fq = vec2(dot(vec2(px, vRest.y), vec2(dir.y, -dir.x)) * 2.4, dot(vec2(px, vRest.y), dir) * 1.0) + own.yx + (vRest.z > 0.0 ? 0.0 : 0.4) + sx * vec2(0.31, 0.17); vec3 pull = texture2D(folds, fq).rgb; float mid = smoothstep(0.0, 0.06, px) * body; slope -= 0.55 * mid * vec3((pull.x - 0.5) * dir.y * sx + (pull.y - 0.5) * dir.x * sx, -(pull.x - 0.5) * dir.x + (pull.y - 0.5) * dir.y, 0.0); bulk = mix(bulk, pull.b, 0.4 * mid); }
          vec2 cq = vec2(vRest.x / 0.36 + 0.5, (vRest.y - 1.04) / 0.36); if (vRest.z > 0.0 && vArm < 0.5 && cq.x > 0.0 && cq.x < 1.0 && cq.y > 0.0 && cq.y < 1.0) { vec4 ink = texture2D(chest, cq + (vec2(bulk) - 0.5) * vec2(0.012, 0.018)); float worn = smoothstep(0.30, 0.62, tri(pores, vRest, 19.0, 0.0).b + 0.35 * bulk); diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb / max(ink.a, 0.01) * 0.93 + 0.02, ink.a * (0.80 + 0.18 * worn)); } // the print moves with the folds and is a little worn
          { float knit = tri(pores, vRest, 46.0, 0.0).b - 0.5, damp = smoothstep(0.02, 0.22, tri(pores, vRest + own.yxz * 0.1, 1.7, 0.0).b - 0.42) * smoothstep(1.20, 1.44, vRest.y) * heat; diffuseColor.rgb *= 1.0 + 0.16 * knit - 0.16 * damp; } // the knit, and sweat round the neck
          diffuseColor.rgb *= 0.84 + 0.46 * bulk; diffuseColor.rgb *= 1.0 - 0.3 * line(vArm, 0.5, 0.03 + fwidth(vArm)); if (!gl_FrontFacing) diffuseColor.rgb *= 0.45;`;

export function playerMaterial(map, { keeper = false, seed = 0, fine = false } = {}) {
  const mat = new T.MeshStandardMaterial({ map, normalMap: relief, aoMap: shade, roughnessMap: shade, roughness: 1, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.9 });
  const mood = new T.Vector4(0.15, 0, 0.05, 0), heat = { value: 0.4 }, own = { value: new T.Vector3(seed * 7.3, seed * 3.1, keeper ? 0 : 1) }, dye = { sleeve: { value: new T.Vector4() }, vee: { value: new T.Vector4() }, fringe: { value: 0 }, trim: { value: new T.Vector3() }, hoop: { value: new T.Vector4() }, gird: { value: new T.Vector4() }, base: { value: new T.Vector3() }, lids: { value: 0 }, young: { value: 0 },  isArm: { value: new Float32Array(40) }, grasp: { value: [new T.Vector4(RELAXED, 0, 0, 0), new T.Vector4(RELAXED, 0, 0, 0)] }, handIn: { value: [new T.Matrix4(), new T.Matrix4()] }, handOut: { value: [new T.Matrix4(), new T.Matrix4()] } };
  if (fine) { mat.defines = { ...mat.defines, FINE: '' }; mat.shadowSide = T.BackSide; }
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { mood: { value: mood }, heat, own, pores: SKIN, folds: FOLDS }, dye);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOOD_HEAD} ${GRIP_HEAD} uniform float lids; attribute float edge; varying float vUp, vArm, vEdge; varying vec3 vRest; uniform float isArm[40];`).replace('#include <begin_vertex>', `vEdge = edge; vUp = normal.y; vRest = position; vArm = 0.0; for (int i = 0; i < 4; i++) vArm += skinWeight[i] * isArm[int(skinIndex[i])];\n${MOOD_VERTEX.replace('mood.y', 'max(mood.y, lids)')}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 transformed = position;\n${GRIP_VERTEX}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D pores, folds; uniform vec3 own; uniform float heat; uniform vec4 mood; varying float vUp, vArm, vEdge; varying vec3 vRest; uniform vec4 sleeve, vee, hoop, gird; uniform vec3 trim, base; uniform float fringe, young; float skinPart = 0.0;')
      .replace('#include <lights_physical_pars_fragment>', LIGHTS)
      .replace('#include <map_fragment>', `#include <map_fragment>
        bool head = vMapUv.x < 0.5 && vMapUv.y > 0.5, limb = vMapUv.x > 0.5 && vMapUv.y < 0.5 && vMapUv.y > 0.28, eye = vMapUv.x > 0.5 && vMapUv.x < 0.64 && vMapUv.y > 0.14 && vMapUv.y < 0.28, boot = vMapUv.x > 0.2 && vMapUv.y < 0.28, sock = vMapUv.x < 0.2 && vMapUv.y < 0.28;
        skinPart = head || (limb && own.z > 0.5) ? 1.0 : 0.0; bool cloth = skinPart < 0.5 && !eye && !boot && !limb && !sock; vec3 tile = vec3(0.5, 0.5, 0.5);
        if (cloth) { // sleeves and chevrons go by the place on the body, so their edges stay clean where the paint is stretched
          float ax = abs(vRest.x), up = vRest.y - ax * 0.62, w = 0.0025 + fwidth(up) * 0.7, on = smoothstep(-w, w, 0.03 - abs(up - 1.165)) + smoothstep(-w, w, 0.0145 - abs(up - 1.088));
          diffuseColor.rgb = mix(diffuseColor.rgb, vee.rgb, clamp(on, 0.0, 1.0) * vee.a * smoothstep(0.0, 0.008, vRest.z) * (1.0 - smoothstep(0.45, 0.55, vArm)));
          if (gird.a > 0.5 && vArm < 0.5 && vRest.z > 0.0) { float gw = fwidth(vRest.y) + 0.0005; diffuseColor.rgb = mix(diffuseColor.rgb, gird.rgb, smoothstep(-gw, gw, 0.043 - abs(vRest.y - 1.165)) * (1.0 - smoothstep(0.04, 0.12, distance(diffuseColor.rgb, base)))); }
          if (hoop.a > 0.5) { float along = mix(vRest.y, 1.42 - (ax - 0.2) * 0.95 + (vRest.y - 1.42) * 0.5, smoothstep(0.35, 0.65, vArm)), f = abs(fract((along - 0.9) / 0.128) - 0.5) * 2.0, fw = fwidth(along) / 0.1 + 0.004; diffuseColor.rgb = mix(diffuseColor.rgb, hoop.rgb, smoothstep(0.5 - fw, 0.5 + fw, f) * (1.0 - smoothstep(0.04, 0.12, distance(diffuseColor.rgb, base))) * step(0.86, vRest.y) * step(-0.5, vEdge)); }
          float aw = fwidth(vArm) + 0.01; diffuseColor.rgb = mix(diffuseColor.rgb, sleeve.rgb, sleeve.a * smoothstep(0.5 - aw, 0.5 + aw, vArm));
          { float ew = fwidth(vEdge) + 0.0008; diffuseColor.rgb = mix(diffuseColor.rgb, trim, (1.0 - smoothstep(0.0165 - ew, 0.0165 + ew, vEdge)) * step(0.0, vEdge)); } // the collar
        }
        if (skinPart > 0.5) {
          // S1
          tile = texture2D(pores, vMapUv * (head ? 9.0 : 7.0)).rgb; float blotch = texture2D(pores, vMapUv * 2.3 + own.xy, 1.0).b - 0.5;
          diffuseColor.rgb *= 1.0 + blotch * vec3(0.22, 0.42, 0.46) + (tile.b - 0.5) * vec3(0.10, 0.16, 0.18); // never one even colour
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.86);
          if (head) { vec3 q = vec3(abs(vRest.x), vRest.y, vRest.z); float flush = heat * (0.75 * exp(-(pow((q.x - 0.046) / 0.022, 2.0) + pow((q.y - 1.615) / 0.024, 2.0))) + 0.6 * exp(-(pow(q.x / 0.014, 2.0) + pow((q.y - 1.618) / 0.012, 2.0)))) * smoothstep(0.0, 0.05, q.z); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.80, 0.76), flush * (0.7 + 0.6 * tile.b)); }
          // S2
          if (head) diffuseColor.rgb *= mix(vec3(1.0), vec3(0.30, 0.25, 0.23), fringe * smoothstep(1.686, 1.699, vRest.y)); // the shadow under his fringe
          if (!gl_FrontFacing) diffuseColor.rgb *= 0.6; // deep in a crease
        } else if (cloth) {
          // C1
          vec2 fu = vMapUv * vec2(3.0, 2.6) + own.xy; float sway = 0.5 + 0.5 * sin(mood.x * 9.0 + own.x); // the creases change as he breathes and runs
          tile = mix(texture2D(folds, fu).rgb, texture2D(folds, fu * vec2(1.27, 0.83) + 0.37).rgb, 0.25 + 0.5 * sway);
          { float sx = sign(vRest.x), px = abs(vRest.x), low = 1.0 - smoothstep(1.0, 1.14, vRest.y); vec2 dir = normalize(mix(vec2(0.8, 0.6), vec2(0.25, 1.0), low)); // pulled from the armpits across the chest, bunched at the waist
            vec2 fq = vec2(dot(vec2(px, vRest.y), vec2(dir.y, -dir.x)) * 2.6, dot(vec2(px, vRest.y), dir) * 1.1) + own.yx + (vRest.z > 0.0 ? 0.0 : 0.4) + sx * vec2(0.31, 0.17); vec3 pull = texture2D(folds, fq).rgb; vec2 sl = (pull.x - 0.5) * vec2(dir.y * sx, -dir.x) + (pull.y - 0.5) * vec2(dir.x * sx, dir.y);
            float mid = smoothstep(0.0, 0.05, px); tile.xy += sl * 0.9 * mid * (1.0 - 0.6 * vArm); tile.b = mix(tile.b, pull.b, 0.45 * mid); } diffuseColor.rgb *= 0.87 + 0.42 * tile.b; if (!gl_FrontFacing) diffuseColor.rgb *= 0.45; // the inside of a collar or a sleeve
          // C2
        } else if (eye) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.6) * (0.74 - 0.5 * smoothstep(-0.1, 0.5, vUp)); // in the shadow of the lid`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (skinPart > 0.5) roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.74, heat) + (tile.b - 0.5) * 0.3 - heat * (head ? 0.3 : 0.12) * smoothstep(0.60, 0.72, texture2D(pores, vMapUv * 5.0 + own.yx).b), 0.26, 1.0); // beads of sweat
        if (head) roughnessFactor = mix(0.95, roughnessFactor, smoothstep(0.03, 0.12, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)))); // clipped hair does not shine`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (skinPart > 0.5 || cloth) normal = normalize(normal + tbn * vec3((tile.xy - 0.5) * (cloth ? 0.95 : 0.5 - 0.22 * young), 0.0));`);
  };
  if (fine) { const plain = mat.onBeforeCompile; dye.flesh = { value: new T.Vector3(0.6, 0.35, 0.25) }; dye.chest = { value: null }; mat.onBeforeCompile = (s) => {
    plain(s); const swap = (a, b) => { if (!s.fragmentShader.includes(a)) throw new Error('skin.js: missing ' + a.slice(0, 60)); s.fragmentShader = s.fragmentShader.replace(a, b); };
    s.vertexShader = s.vertexShader.replace('varying vec3 vRest;', 'varying vec3 vRest; attribute vec4 digit; varying vec3 vNo; varying vec4 vDigit;').replace('vRest = position;', 'vRest = position; vNo = normal; vDigit = digit;');
    swap('float skinPart = 0.0;', 'float skinPart = 0.0;' + FINE_HEAD); const f = s.fragmentShader, a = f.indexOf('// S1'), b = f.indexOf('// S2'), c = f.indexOf('// C1'), d = f.indexOf('// C2'); s.fragmentShader = f.slice(0, a) + FINE_SKIN + f.slice(b, c) + FINE_CLOTH + f.slice(d);
    swap('smoothstep(0.60, 0.72, texture2D(pores, vMapUv * 5.0 + own.yx).b)', '(wet * 1.1 - 0.55 + dull)'); swap('if (skinPart > 0.5 || cloth) normal = normalize(normal + tbn', 'if (skinPart > 0.5 || cloth) { if (cloth || vRest.y < 1.53) normal = normalize(vNormal) * faceDirection; normal = bend(-vViewPosition, normal, faceDirection); } else if (false) normal = normalize(normal + tbn');
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'if (!(cloth || (skinPart > 0.5 && vRest.y < 1.53))) {\n#include <aomap_fragment>\n}');
  }; }
  mat.customProgramCacheKey = () => 'player' + fine; return { mat, mood, heat, dye };
}

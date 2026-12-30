// Puts a player together: a human body (MakeHuman, CC0) with a made-up face, kit, boots and hair.
// The shapes come from assets/players.json, made by the scripts in tools/art.
//
// makePlayerMesh returns { group, root, bones, mesh, mood, heat (see moods.js), scale, dims, setKit(kit), closeUp(on), dispose() }.
// anim.js turns the bones; at zero turn a player stands straight with arms hanging.
import { data } from './data.js';
import * as T from '../../vendor/three.js';
import { loadLogo, logoNow } from './logos.js';
import { paintAtlas, paintChest, loadPaint } from './atlas.js';
import { makeTeeth, moodAttributes, MOODS } from './moods.js';
import { playerMaterial } from './skin.js';
import { makeHair } from './hair.js';
import { digits, finer } from './fine.js';
import { makeLook, shapeFace, shapeScalp, STYLES } from './looks.js';

const asset = (f) => new URL('../../assets/' + f, import.meta.url);
const TYPES = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array };

async function load() {
  const buf = await data('players'), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n;
  const open = (o) => { for (const k in o) if (Array.isArray(o[k]) && TYPES[o[k][0]]) o[k] = new TYPES[o[k][0]](buf, at + o[k][1], o[k][2]); return o; };
  h.levels.forEach(open); open(h.scalp); open(h.own); return h;
}
const [D] = await Promise.all([load(), loadPaint()]);
export const BONES = D.bones;
const HANDS = ['handL', 'handR'].map((n) => D.bones.indexOf(n));
const TURN_IN = 0.35, DOWN = new T.Vector3(0, -1, 0), ONE = new T.Vector3(1, 1, 1);

// MakeHuman starts the upper arm well out in the shoulder muscle. The real joint is further in and up, in line with the arm: 3.5 cm on an adult.
for (const who of ['adult', 'child']) for (const s of ['L', 'R']) {
  const arm = D[who]['arm' + s], fore = D[who]['fore' + s];
  for (const i of [1, 2, 3]) arm[i] -= (fore[i] - arm[i]) * 0.135;
}

// The skeleton at rest, for the adult and for the ten-year-old.
function rig(who) {
  const at = {}, turn = {}, inv = [], off = {};
  for (const n of D.bones) {
    const [par, x, y, z, dir] = D[who][n]; at[n] = new T.Vector3(x, y, z);
    turn[n] = !dir ? new T.Quaternion() : dir[0] === 'yaw' ? new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), dir[1]) : new T.Quaternion().setFromUnitVectors(DOWN, new T.Vector3(...dir));
    if (/^(fore|hand)/.test(n)) turn[n].multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (n.endsWith('L') ? 1 : -1) * TURN_IN)); // palms face the thighs
    off[n] = par ? at[n].clone().sub(at[par]).applyQuaternion(turn[par].clone().invert()) : at[n].clone();
    inv.push(new T.Matrix4().compose(at[n], turn[n], ONE).invert());
  }
  const d = (a, b) => at[a].distanceTo(at[b]);
  return { at, off, inv, dims: { thigh: d('legL', 'shinL'), shin: d('shinL', 'footL'), ankle: at.footL.y + D.lift, drop: at.hips.y - at.legL.y, hips: at.hips.y + D.lift } };
}
const RIGS = { adult: rig('adult'), child: rig('child') };
const HEAD_SIZE = { adult: 1, child: 0.96 };

const hash = (s, k) => { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };

// Arms need more than one bone for each half. The upper arm turns about its own length little by little from the shoulder down, and the
// forearm from the elbow to the hand; with the whole turn in one joint, sleeve and skin are wrung there. And a bent elbow has a point at
// the back and a crease in front, where skin shared by two bones would go round like a hose. So the skin also hangs on helpers, which
// follow the real bones: nobody else needs to know about them.
const HELPERS = ['L', 'R'].flatMap((s) => [
  { at: 'arm' + s, turn: 'arm' + s, k: -1 }, { at: 'arm' + s, turn: 'arm' + s, k: -0.5 }, // the upper arm without its turn, and with half of it
  { at: 'fore' + s, turn: 'hand' + s, k: 1 }, // the forearm, turned as far as the hand
  { at: 'fore' + s, elbow: true }]); // half way through the bend, and pushed out a little
const step01 = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, _t = new T.Matrix4(), _h = new T.Quaternion(), _d = new T.Vector3();
function helpers(bones) {
  const list = HELPERS.map(() => new T.Bone());
  const follow = () => HELPERS.forEach(({ at, turn, k, elbow }, i) => {
    const b = bones[at], to = list[i].matrixWorld;
    if (elbow) {
      _d.set(0, -1, 0).applyQuaternion(b.quaternion); const bend = Math.sqrt(Math.max(0, (1 + _d.y) / 2)); _d.y = 0; _d.normalize().multiplyScalar(-0.016 * step01(0.1, 0.75, bend)); // away from where the forearm goes
      _t.compose(_d.add(b.position), _h.identity().slerp(b.quaternion, 0.5), ONE); to.multiplyMatrices(b.parent.matrixWorld, _t);
    } else {
      const { y, w } = bones[turn].quaternion, sure = step01(0.04, 0.2, y * y + w * w); let a = 2 * Math.atan2(y, w); a -= 2 * Math.PI * Math.round(a / (2 * Math.PI)); // straight overhead there is no telling turn from swing
      to.multiplyMatrices(b.matrixWorld, _t.makeRotationY(a * k * sure));
    }
  });
  return { list, follow };
}
// Shares the weight of the arm bones out over the helpers. pos: the adult at rest, point: which place in it each vertex is.
function shareArms(si, sw, pos, point) {
  const { at } = RIGS.adult, d = new T.Vector3(), id = (n) => D.bones.indexOf(n), line = (a, b) => { const u = at[b].clone().sub(at[a]); return { from: at[a], u: u.divideScalar(u.lengthSq()) }; };
  const arms = ['L', 'R'].map((s, k) => ({ arm: id('arm' + s), fore: id('fore' + s), first: D.bones.length + k * 4, upper: line('arm' + s, 'fore' + s), lower: line('fore' + s, 'hand' + s) }));
  for (let i = 0; i < point.length; i++) {
    const w = new Map(), add = (j, v) => { if (v > 0) w.set(j, (w.get(j) ?? 0) + v); }, along = (l) => d.fromArray(pos, point[i] * 3).divideScalar(18000).sub(l.from).dot(l.u);
    for (let k = 0; k < 4; k++) add(si[i * 4 + k], sw[i * 4 + k]);
    for (const A of arms) {
      const up = w.get(A.arm) ?? 0, low = w.get(A.fore) ?? 0, sum = up + low; if (!sum) continue; w.delete(A.arm); w.delete(A.fore);
      const e = step01(0.12, 0.88, low / sum), mid = 1 - Math.abs(2 * e - 1), a = sum * Math.max(0, 1 - 2 * e), f = sum * Math.max(0, 2 * e - 1), t = 2 * Math.min(1, Math.max(0, (along(A.upper) - 0.05) / 0.8)), h = step01(0.25, 1, along(A.lower));
      add(A.first, a * (1 - t)); add(A.first + 1, a * (1 - Math.abs(1 - t))); add(A.arm, a * (t - 1)); add(A.first + 3, sum * mid); add(A.fore, f * (1 - h)); add(A.first + 2, f * h);
    }
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, [, v]) => a + v, 0) || 1; let left = 255;
    for (let k = 3; k >= 0; k--) { const [j, v] = top[k] ?? [0, 0], q = k ? Math.round((v / sum) * 255) : left; si[i * 4 + k] = j; sw[i * 4 + k] = q; left -= q; }
  }
}

// Fills in what a look leaves out. Players without measurements (see data/faces) get a made-up look that stays the same.
const PLAIN = { long: 'wavy', bun: 'tied', curly: 'curls' }, OWN = [];
function finishLook(look, id) {
  if (look.young) return look;
  const style = PLAIN[look.style] ?? (look.style === 'fade' && !look.arch && lum(look.skin) > 0.5 ? 'quiff' : look.style), S = STYLES[style] ?? {}, b = look.beard ?? 0, v = (k) => hash(id, k), cut = { ...S, ...look.cut };
  const beard = Array.isArray(b) ? b : b > 0.05 ? [b * (0.6 + 0.4 * v(31)), b, b * (0.45 + 0.5 * v(32)), b > 0.6 ? 3 : 0] : [0, 0, 0, 0];
  const scalp = style === 'bald' ? [0.05, 0.5, 0.1] : cut.fuzz ? [Math.min(0.8, 0.14 + 0.2 * cut.fuzz[0]), cut.fade ? cut.fade - 0.05 : 0.4, 0.95] : [0.85, 0.3, 0.92];
  return { ...look, style, beard, scalp };
}

// A made-up face for each player: the same every time.
function faceMix(info) {
  const w = {}, id = info.id ?? info.name, h = (k) => hash(id, k), L = lum(info.look.skin), add = (n, v) => { w[n] = (w[n] ?? 0) + v; };
  if (info.look.young || Array.isArray(info.look.face)) return w;
  const dark = Math.min(1, Math.max(0, (0.55 - L) / 0.25));
  add('african', dark * (0.55 + 0.3 * h(1))); add('caucasian', (1 - dark) * (0.35 + 0.5 * h(2))); if (L > 0.5 && h(3) > 0.75) add('asian', 0.35);
  [['noseWide', 'noseNarrow'], ['noseLong', 'noseSmall'], ['jawWide', 'jawNarrow'], ['round', 'lean'], ['lipsFull', 'lipsThin'], ['eyesBig', 'eyesNarrow']].forEach(([a, b], i) => { const v = h(10 + i) * 2 - 1; add(v > 0 ? a : b, Math.abs(v) * 0.75); });
  for (const [n, k] of [['chinLong', 0.7], ['longFace', 0.7], ['eyesWide', 0.6], ['browLow', 0.8], ['mouthWide', 0.7], ['ears', 0.7], ['older', 0.6]]) add(n, h(n.length * 7 + n.charCodeAt(0)) * k);
  add('lean', 0.3); if (info.look.smile) add('smile', 0.7);
  return w;
}

// The star's own build. wide: how much further out his face goes at each height, [height, metres]. build: how solid his frame is, 0 to 1.
const bell = (v, a, b, s) => step01(a - s, a + s, v) * (1 - step01(b - s, b + s, v));
function fill(look, p, i) {
  const x = p[i], y = p[i + 1], z = p[i + 2], ax = Math.abs(x), W = look.wide, b = look.build ?? 0;
  if (!W) return solid(p, i, b);
  if (y > W[0][0] && y < W[W.length - 1][0] && z > -0.075) {
    let k = 1; while (W[k][0] < y) k++; const t = (y - W[k - 1][0]) / (W[k][0] - W[k - 1][0]), u = t * t * (3 - 2 * t), d = W[k - 1][1] + (W[k][1] - W[k - 1][1]) * u, have = W[k - 1][2] + (W[k][2] - W[k - 1][2]) * u, edge = step01(0.3 * have, have, ax) * step01(-0.075, -0.03, z); // the ears go out with the cheeks
    p[i] += Math.sign(x) * d * edge; p[i + 2] += d * 0.35 * step01(0.015, 0.045, ax) * step01(0.03, 0.09, z);
  }
  if (look.chin) p[i + 1] -= look.chin * (1 - step01(1.566, 1.606, y)) * step01(1.49, 1.55, y) * step01(-0.02, 0.05, z); // a longer, softer chin
  if (!b) return;
  const neck = bell(y, 1.5, 1.575, 0.03) * (ax < 0.12 ? 1 : 0); p[i] += x * 0.1 * b * neck; if (z > 0) p[i + 2] += 0.012 * b * neck; // a fuller neck and under the chin
  const trunk = bell(y, 0.86, 1.36, 0.08) * (1 - step01(0.2, 0.27, ax - Math.max(0, 1.3 - y) * 0.05)); p[i] += x * 0.11 * b * trunk; p[i + 2] += (z > 0 ? z * 0.2 : z * 0.1) * b * trunk; // chest, middle and hips
  const legs = bell(y, 0.2, 0.86, 0.06), c = 0.115 + (0.95 - Math.min(0.95, y)) * 0.1; if (legs > 0 && ax < 0.3) { p[i] += Math.sign(x) * (ax - c) * 0.1 * b * legs; p[i + 2] += (z - 0.01) * 0.1 * b * legs; }
  if (ax > 0.2 && y > 1.05 && y < 1.5) { const w = step01(0.2, 0.25, ax) * (1 - step01(0.42, 0.5, ax)); const t = (ax - 0.21448) / 0.16816, cy = 1.42356 - 0.1944 * t, off = y - cy; p[i + 1] += off * 0.12 * b * w; p[i + 2] += (z - 0.018) * 0.12 * b * w; } // arms
}
// Big Back Mode, b: 0 to 1, on top of the star's own build: wider shoulders and back, thicker arms, thighs and calves. The waist stays, and so does the neck hole.
function brawn(p, i, b) {
  const x = p[i], y = p[i + 1], z = p[i + 2], ax = Math.abs(x), chest = bell(y, 1.16, 1.4, 0.08) * (1 - step01(0.2, 0.27, ax));
  p[i] += x * 0.07 * b * chest; p[i + 2] += z * (z > 0 ? 0.07 : 0.1) * b * chest;
  const c = 0.115 + (0.95 - Math.min(0.95, y)) * 0.1; if (ax < 0.32 && y < 1) { const k = (0.13 * bell(y, 0.52, 0.9, 0.07) + 0.14 * bell(y, 0.2, 0.42, 0.05)) * b; if (k > 0) { const out = ax - c; p[i] += Math.sign(x) * (out > 0 ? out : out * 0.35) * k; p[i + 2] += (z - 0.01) * k; } }
  if (ax > 0.18 && y > 1.0 && y < 1.53) { const t = (ax - 0.21448) / 0.16816, cy = 1.42356 - 0.1944 * t, off = y - cy, w = step01(0.19, 0.25, ax) * (1 - step01(0.5, 0.58, ax)), k = (t < 1.55 ? 0.24 : 0.16) * b * w; p[i + 1] += off * k; p[i + 2] += (z - 0.018) * k; p[i] += Math.sign(x) * 0.014 * b * step01(0.19, 0.23, ax) * (1 - step01(0.27, 0.34, ax)); }
}
// How much further out his body is than the arms were made for, in metres of a 1.8 m man: at the side, in front, behind (arms.js).
export const stout = (b = 0, star = false) => ({ side: (star ? 0.032 : 0) + 0.024 * b, front: (star ? 0.02 : 0) + 0.03 * b, back: (star ? 0.02 : 0) + 0.024 * b });
// A league player's frame. b: 0.3 a lean winger, 1 a big back-rower, 1.4 a front-rower. Thick neck and shoulders, deep chest and back, big arms, thighs and calves.
function solid(p, i, b) {
  if (!b) return; const x = p[i], y = p[i + 1], z = p[i + 2], ax = Math.abs(x), big = Math.max(0, b - 0.8);
  const neck = bell(y, 1.475, 1.57, 0.03) * (ax < 0.12 ? 1 : 0); p[i] += x * 0.2 * b * neck; p[i + 2] += (z > 0 ? 0.008 : -0.012) * b * neck;
  const trunk = bell(y, 0.88, 1.4, 0.07) * (1 - step01(0.2, 0.27, ax - Math.max(0, 1.3 - y) * 0.05)), chest = bell(y, 1.17, 1.4, 0.07), belly = bell(y, 0.96, 1.14, 0.06);
  p[i] += x * (0.07 + 0.08 * chest + 0.16 * big * belly) * b * trunk; p[i + 2] += (z > 0 ? z * (0.08 + 0.16 * chest) + 0.05 * big * belly : z * (0.1 + 0.12 * chest)) * b * trunk;
  const trap = bell(y, 1.4, 1.5, 0.03) * step01(0.04, 0.08, ax) * (1 - step01(0.13, 0.19, ax)); p[i + 1] += 0.016 * b * trap; // the slope from neck to shoulder fills up
  const seat = bell(y, 0.86, 1.0, 0.05) * (ax < 0.24 ? 1 : 0); if (z < 0) p[i + 2] += z * 0.14 * b * seat;
  const c = 0.115 + (0.95 - Math.min(0.95, y)) * 0.1; if (ax < 0.32 && y < 1) { const thigh = bell(y, 0.52, 0.9, 0.07), calf = bell(y, 0.2, 0.42, 0.05), k = (0.19 * thigh + 0.13 * calf) * b; if (k > 0) { const out = ax - c; p[i] += Math.sign(x) * (out > 0 ? out : out * 0.35) * k; p[i + 2] += (z - 0.01) * k; } }
  if (ax > 0.18 && y > 1.0 && y < 1.53) { const t = (ax - 0.21448) / 0.16816, cy = 1.42356 - 0.1944 * t, off = y - cy, w = step01(0.18, 0.24, ax) * (1 - step01(0.5, 0.58, ax)), k = (t < 1.55 ? 0.26 : 0.17) * b * w; p[i + 1] += off * k; p[i + 2] += (z - 0.018) * k; p[i] += Math.sign(x) * 0.012 * b * step01(0.19, 0.23, ax) * (1 - step01(0.27, 0.34, ax)); } // shoulders, arms, forearms
}
function shape(L, look, mix, level) {
  const src = look.young ? L.child : L.pos, p = new Float32Array(src.length), ids = L.faceIds, n = ids ? ids.length : L.points;
  for (let i = 0; i < p.length; i++) p[i] = src[i] / 18000;
  D.faces.forEach((f, k) => { const w = (mix[f] ?? 0) / 6000; if (!w) return; const o = k * n * 3; for (let i = 0; i < n; i++) { const a = (ids ? ids[i] : i) * 3, b = o + i * 3; p[a] += L.face[b] * w; p[a + 1] += L.face[b + 1] * w; p[a + 2] += L.face[b + 2] * w; } });
  if (Array.isArray(look.face)) { if (level < 0) shapeScalp(look.face, p); else shapeFace(level, look.face, p); }
  if (look.wide || look.build) for (let i = 0; i < p.length; i += 3) fill(look, p, i);
  if (look.bulk) for (let i = 0; i < p.length; i += 3) brawn(p, i, look.bulk); // Big Back Mode
  if (level >= 0) { hang(L, p); ease(L, p); }
  return p;
}
function smoothNormals(p, idx, of = null) {
  const n = new Float32Array(p.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = (of ? of[idx[t]] : idx[t]) * 3, b = (of ? of[idx[t + 1]] : idx[t + 1]) * 3, c = (of ? of[idx[t + 2]] : idx[t + 2]) * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

// How far each corner of the shirt is from the edge of its neck hole (m); -1 everywhere else. For the collar.
function collar(L, V) {
  const [from, n] = L.partOf.shirt, seen = new Map(), P = (i, k) => L.pos[i * 3 + k] / 18000, e = new Float32Array(V).fill(-1); for (let t = from * 3; t < (from + n) * 3; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const i = L.point[L.index[t + a]], j = L.point[L.index[t + b]], k = i < j ? i * 65536 + j : j * 65536 + i; seen.set(k, (seen.get(k) ?? 0) + 1); }
  const rim = []; for (const [k, c] of seen) if (c === 1) { const i = Math.floor(k / 65536), j = k % 65536; if (P(i, 1) > 1.4 && Math.abs(P(i, 0)) < 0.13) rim.push([i, j]); }
  const near = new Map(); for (let t = from * 3; t < (from + n) * 3; t++) { const v = L.index[t], p = L.point[v]; if (!near.has(p)) { let d = 1; for (const [i, j] of rim) { let q = 0, w = 0, u = 0; for (let k = 0; k < 3; k++) { const s = P(j, k) - P(i, k), r = P(p, k) - P(i, k); q += s * r; w += s * s; } u = Math.min(1, Math.max(0, q / (w || 1))); let m = 0; for (let k = 0; k < 3; k++) m += (P(p, k) - P(i, k) - u * (P(j, k) - P(i, k))) ** 2; d = Math.min(d, Math.sqrt(m)); } near.set(p, d); } e[v] = near.get(p); }
  return new T.BufferAttribute(e, 1);
}
// Cloth spans small dents: each point of the shirt moves towards the middle of its neighbours, hems and collar excepted, and then back out a little.
function ease(L, p) {
  const [from, n] = L.partOf.shirt; if (!L.weave) { const near = new Map(), sides = new Map(), add = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); }; for (let t = from * 3; t < (from + n) * 3; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const i = L.point[L.index[t + a]], j = L.point[L.index[t + b]], k = Math.min(i, j) * 65536 + Math.max(i, j); add(i, j); add(j, i); sides.set(k, (sides.get(k) ?? 0) + 1); }
    const rim = new Set(); for (const [k, c] of sides) if (c === 1) { rim.add(Math.floor(k / 65536)); rim.add(k % 65536); } L.weave = [...near].filter(([i]) => !rim.has(i)).map(([i, s]) => [i, [...s]]); }
  // Only in and out, never sideways, or the print on the shirt would bend.
  const nor = new Float32Array(p.length); for (let t = from * 3; t < (from + n) * 3; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => L.point[L.index[t + k]] * 3), u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nor[q + k] += m[k]; }
  for (const [i] of L.weave) { const a = i * 3, l = Math.hypot(nor[a], nor[a + 1], nor[a + 2]) || 1, out = 0.013 * step01(1.06, 0.98, p[a + 1]); if (out) for (let k = 0; k < 3; k += 2) p[a + k] += (out * nor[a + k]) / l; } // over the shorts
  for (const w of [0.6, -0.5, 0.6, -0.5, 0.6, -0.42]) { const q = L.weave.map(([i, s]) => { const o = [0, 0, 0]; for (const j of s) for (let k = 0; k < 3; k++) o[k] += p[j * 3 + k] / s.length; return o; }); L.weave.forEach(([i], r) => { const a = i * 3, l = Math.hypot(nor[a], nor[a + 1], nor[a + 2]) || 1; let d = 0; for (let k = 0; k < 3; k++) d += ((q[r][k] - p[a + k]) * nor[a + k]) / l; for (let k = 0; k < 3; k++) p[a + k] += (d * w * nor[a + k]) / l; }); }
}
// Cloth hangs from the chest and the shoulder blades; it does not follow the body back in underneath.
function hang(L, p) {
  const N = 24, W = 0.22, [from, n] = L.partOf.shirt, on = (L.shirtPoints ??= [...new Set(Array.from({ length: n * 3 }, (_, i) => L.point[L.index[from * 3 + i]]))]);
  for (const s of [1, -1]) {
    const top = new Float32Array(N + 1).fill(0.02), at = (x) => ((x + W) / (2 * W)) * N; for (const i of on) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2] * s; if (Math.abs(x) >= W || y < 1.2 || y > 1.4) continue; const k = Math.round(at(x)); top[k] = Math.max(top[k], z); }
    for (let r = 0; r < 3; r++) { const o = top.slice(); for (let k = 0; k <= N; k++) top[k] = (o[Math.max(0, k - 1)] + 2 * o[k] + o[Math.min(N, k + 1)]) / 4; }
    for (const i of on) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2] * s; if (Math.abs(x) >= W || z < 0.02 || y > 1.36 || y < 0.84 || (s < 0 && y < 1.0)) continue; const u = at(x), k = Math.min(N - 1, Math.floor(u)), f = u - k, t = top[k] * (1 - f) + top[k + 1] * f, want = t - (s > 0 ? 0.1 : 0.16) * Math.max(0, 1.28 - y) - 0.004, k2 = step01(1.36, 1.24, y) * (1 - step01(W * 0.7, W, Math.abs(x))) * step01(0.02, 0.07, z);
      p[i * 3 + 2] = s * (z + (want - z) * (z < want ? 0.8 : 0.35) * k2); } // hollows fill, the bulge of the chest softens
  }
}

const FIXED = ['uv', 'edge', 'skinIndex', 'skinWeight', ...MOODS.map((_, i) => 'mood' + i)];
const shared = new Map(); // parts of the geometry that do not change from player to player
function geometry(level, look, mix) {
  const L = D.levels[level], pt = shape(L, look, mix, level), nr = smoothNormals(pt, L.index, L.point), V = L.point.length, P = new Float32Array(V * 3), N = new Float32Array(V * 3);
  for (let i = 0; i < V; i++) { const a = L.point[i] * 3; for (let k = 0; k < 3; k++) { P[i * 3 + k] = pt[a + k]; N[i * 3 + k] = nr[a + k]; } }
  if (!shared.has(level)) {
    const uv = new Float32Array(V * 2), si = new Uint8Array(V * 4), sw = new Uint8Array(V * 4);
    for (let i = 0; i < V; i++) { uv[i * 2] = L.uv[i * 2] / 65535; uv[i * 2 + 1] = 1 - L.uv[i * 2 + 1] / 65535; const a = L.point[i] * 4; for (let k = 0; k < 4; k++) { si[i * 4 + k] = L.joints[a + k]; sw[i * 4 + k] = L.weights[a + k]; } }
    shareArms(si, sw, L.pos, L.point);
    shared.set(level, { uv: new T.BufferAttribute(uv, 2), edge: collar(L, V), skinIndex: new T.BufferAttribute(si, 4), skinWeight: new T.BufferAttribute(sw, 4, true), index: new T.BufferAttribute(L.index.slice(), 1), ...Object.fromEntries(moodAttributes(level, L.point)) });
    const m = shared.get(level).mood0; for (let i = 0; i < V; i++) for (let k = 0; k < 4; k++) HANDS.forEach((h, q) => { if (L.joints[L.point[i] * 4 + k] === h && L.weights[L.point[i] * 4 + k] > 100) m.array[i * 4 + 3] = q ? -1 : 1; }); // see grip.js
  }
  const g = new T.BufferGeometry(), s = shared.get(level); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3));
  for (const k of FIXED) g.setAttribute(k, s[k]); g.setIndex(s.index);
  return look.style === 'bald' ? roundSkull(roundSkull(g, L.point)) : g;
}

// The skull is made of large flat pieces, which hair hides. On a bald head they are split and rounded.
function roundSkull(g, point = g.point) {
  const names = ['position', 'normal', ...FIXED], A = names.map((k) => Array.from(g.attributes[k].array)), size = names.map((k) => g.attributes[k].itemSize), old = g.index.array, idx = [], P = A[0], N = A[1], made = new Map(), pt = Array.from(point), points = new Map();
  let top = -9, next = 0; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]); for (const q of pt) next = Math.max(next, q + 1);
  const middle = (a, b) => { // the point half way along an edge, moved out to where a round surface would be; null for short edges and below the skull
    const key = a < b ? a * 1e6 + b : b * 1e6 + a; if (made.has(key)) return made.get(key);
    const i = a * 3, j = b * 3, d = [0, 1, 2].map((k) => P[j + k] - P[i + k]); let id = null;
    if (Math.min(P[i + 1], P[j + 1]) > top - 0.15 && Math.hypot(...d) > 0.007) {
      const wa = d[0] * N[i] + d[1] * N[i + 1] + d[2] * N[i + 2], wb = -(d[0] * N[j] + d[1] * N[j + 1] + d[2] * N[j + 2]), n = [0, 1, 2].map((k) => N[i + k] + N[j + k]), l = Math.hypot(...n) || 1;
      id = P.length / 3; for (let k = 0; k < 3; k++) { P.push((P[i + k] + P[j + k]) / 2 - (wa * N[i + k] + wb * N[j + k]) / 8); N.push(n[k] / l); }
      for (let k = 0; k < 2; k++) A[2].push((A[2][a * 2 + k] + A[2][b * 2 + k]) / 2); for (let m = 3; m < names.length; m++) for (let k = 0; k < 4; k++) A[m].push(A[m][a * 4 + k]);
      const q = Math.min(pt[a], pt[b]) * 1e6 + Math.max(pt[a], pt[b]); if (!points.has(q)) points.set(q, next++); pt.push(points.get(q));
    }
    made.set(key, id); return id;
  };
  for (let t = 0; t < old.length; t += 3) {
    let v = [old[t], old[t + 1], old[t + 2]], m = [middle(v[0], v[1]), middle(v[1], v[2]), middle(v[2], v[0])]; const cut = m.filter((q) => q !== null).length;
    if (!cut) { idx.push(...v); continue; }
    if (cut === 3) { idx.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]); continue; }
    while (m[0] === null || (cut === 2 && m[2] !== null)) { v = [v[1], v[2], v[0]]; m = [m[1], m[2], m[0]]; }
    if (cut === 1) idx.push(v[0], m[0], v[2], m[0], v[1], v[2]); else idx.push(m[0], v[1], m[1], v[0], m[0], m[1], v[0], m[1], v[2]);
  }
  const r = new T.BufferGeometry(); names.forEach((k, i) => r.setAttribute(k, new T.BufferAttribute(new g.attributes[k].array.constructor(A[i]), size[i], g.attributes[k].normalized))); r.setIndex(idx); r.point = pt; return r;
}

// info: a player from data/teams.js. detail: texture size; 1024 and up also uses the close-up model.
// The head and the neck are two pieces whose edges lie on each other. They get the same direction, bones and expression there, or a line of light shows between them.
function seal(g) {
  const { position: P, normal: N, uv: U, skinIndex: I, skinWeight: W, mood0: M } = g.attributes, head = [], neck = [];
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < 1.52 || y > 1.64) continue; if (U.getX(i) < 0.5 && U.getY(i) > 0.5) head.push(i); else if (U.getX(i) > 0.5 && U.getY(i) > 0.28 && U.getY(i) < 0.5) neck.push(i); }
  for (const j of neck) for (const i of head) if (Math.hypot(P.getX(i) - P.getX(j), P.getY(i) - P.getY(j), P.getZ(i) - P.getZ(j)) < 0.0003) {
    const x = N.getX(i) + N.getX(j), y = N.getY(i) + N.getY(j), z = N.getZ(i) + N.getZ(j), l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); N.setXYZ(j, x / l, y / l, z / l); P.setXYZ(j, P.getX(i), P.getY(i), P.getZ(i));
    for (let k = 0; k < 4; k++) { I.setComponent(j, k, I.getComponent(i, k)); W.setComponent(j, k, W.getComponent(i, k)); if (k < 3) M.setComponent(j, k, M.getComponent(i, k)); } break;
  }
  return g;
}
const smooth = (g, inv) => digits(finer(finer(seal(g), (x, y, z, hand) => (hand ? 0.0045 : 0.013)), (x, y, z, hand) => (hand ? 0.0045 : 0.03)), HANDS.map((h) => inv[h])); // fine: the star in close-up
export function makePlayerMesh(info, kit, { keeper = false, detail = 512, shadow = true, fine = false } = {}) {
  const look = { ...finishLook(info.look, info.id ?? info.name), keeper }, who = look.young ? 'child' : 'adult', R = RIGS[who], mix = faceMix(info), geo = [], hair = [];
  const bones = {}, list = [];
  for (const n of D.bones) { const b = new T.Bone(), par = D[who][n][0]; b.name = n; b.position.copy(R.off[n]); bones[n] = b; list.push(b); if (par) bones[par].add(b); }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = detail;
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const { mat, mood, heat, dye } = playerMaterial(map, { keeper, fine, young: look.young, seed: hash(info.id ?? info.name, 9) });
  if (fine) { const c = (canvas.chest = document.createElement('canvas')); c.width = c.height = 1024; const t = (dye.chest.value = new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true; }
  const mesh = new T.SkinnedMesh(undefined, mat); mesh.add(bones.hips); const group = new T.Group(), root = new T.Group(); root.add(mesh); group.add(root);

  let worn, gone = false;
  const level = (i) => {
    mesh.geometry = geo[i] ??= fine ? smooth(geometry(i, look, mix), R.inv) : geometry(i, look, mix);
    if (hair[i] === undefined) {
      const S = look.young ? D.own : D.scalp, p = shape(S, look, mix, -1), nor = smoothNormals(p, S.index), o = R.at.head; for (let k = 0; k < p.length; k += 3) { p[k] -= o.x; p[k + 1] -= o.y; p[k + 2] -= o.z; }
      const scalp = { pos: p, nor, grow: Array.from(S.grow, (v) => v / 255), index: S.index }, seed = 1 + hash(info.id ?? info.name, 5) * 1e6, near = i === 0; let list;
      if (look.young || OWN.includes(look.style)) list = [makeHair(look.style, scalp, look.hair, { seed, near, scale: HEAD_SIZE[who] })];
      else { const L = D.levels[0], at = look.band || (near && look.beard[3] >= 3.5) ? shape(L, look, mix, 0) : null, points = at && Array.from(at, (v, k) => v - o.getComponent(k % 3)); if (at) for (let k = 0; k < at.length; k++) at[k] -= L.pos[k] / 18000; list = makeLook(look, scalp, at && { moved: at, points, at: o.toArray(), normals: smoothNormals }, { near, seed }); }
      hair[i] = new T.Group(); if (near) hair[i].add(makeTeeth(i, shape(D.levels[i], look, mix, i), o)); for (const h of list) if (h) { h.castShadow = shadow; h.receiveShadow = shadow && near; hair[i].add(h); } bones.head.add(hair[i]);
    }
    hair.forEach((h, k) => { if (h) h.visible = k === i; });
  };
  const home = detail >= 1024 ? 0 : 1; level(home);
  const extra = helpers(bones), skeleton = new T.Skeleton([...list, ...extra.list], [...R.inv, ...HELPERS.map((h) => R.inv[D.bones.indexOf(h.at)])]);
  skeleton.update = function () { extra.follow(); T.Skeleton.prototype.update.call(this); };
  mesh.bind(skeleton, new T.Matrix4());
  mesh.castShadow = shadow; mesh.receiveShadow = shadow; mesh.frustumCulled = false;
  const k = info.height / (look.young ? 160 : 180); root.scale.setScalar(k);
  const setKit = (kk) => {
    worn = kk; { const c = new T.Color(kk.sleeves); dye.sleeve.value.set(c.r, c.g, c.b, kk.pattern === 'hoops' ? 0 : 1); c.set(kk.shirt2 ?? kk.shirt); dye.vee.value.set(c.r, c.g, c.b, kk.pattern === 'vee' ? 1 : 0); dye.hoop.value.set(c.r, c.g, c.b, kk.pattern === 'hoops' ? 1 : 0); dye.gird.value.set(c.r, c.g, c.b, kk.pattern === 'band' ? 1 : 0); c.set(kk.shirt); dye.base.value.set(c.r, c.g, c.b); }
    paintAtlas(canvas, info, kk, look); { const c = new T.Color(canvas.trim); dye.trim.value.set(c.r, c.g, c.b); if (fine) { paintChest(canvas.chest, info, kk); dye.chest.value.needsUpdate = true; c.setRGB(...canvas.flesh.map((v) => v / 255), T.SRGBColorSpace); dye.flesh.value.set(c.r, c.g, c.b); } } map.needsUpdate = true;
    if (kk.club && !logoNow(kk.club)) loadLogo(kk.club).then((l) => { if (l && worn === kk && !gone) { paintAtlas(canvas, info, kk, look); map.needsUpdate = true; } }); // the logo arrived late
  };
  const sharp = (px) => { if (canvas.width === px) return; canvas.width = canvas.height = px; map.dispose(); setKit(worn); }; // a finer picture of the face for close-ups
  skeleton.bones.forEach((b, i) => { let up = b; while (up && up !== bones.armL && up !== bones.armR) up = up.parent?.isBone ? up.parent : null; dye.isArm.value[i] = up ? 1 : 0; });
  [...HELPERS].forEach((h, i) => { if (/^(arm|fore|hand)/.test(h.at)) dye.isArm.value[list.length + i] = 1; });
  dye.fringe.value = look.style === 'joey' ? 1 : 0; dye.lids.value = look.lids ?? 0; dye.young.value = look.smooth ?? 0;
  HANDS.forEach((h, q) => { dye.handIn.value[q].copy(R.inv[h]); dye.handOut.value[q].copy(R.inv[h]).invert(); });
  setKit(kit);
  return { group, stout: stout(look.bulk, !!look.wide), grasp: { L: dye.grasp.value[0], R: dye.grasp.value[1] }, root, mesh, bones, mood, heat, scale: info.height / 180, size: k, dims: R.dims, setKit, closeUp(on, fine = true) { level(on ? 0 : home); if (home && fine) sharp(on ? 1024 : detail); },
    dispose() { gone = true; map.dispose(); dye.chest?.value.dispose(); mat.dispose(); mesh.skeleton.dispose(); geo.forEach((g) => g?.dispose()); hair.forEach((g) => g?.children.forEach((h) => { h.geometry.dispose(); if (!h.userData.keep) h.material.dispose(); })); group.removeFromParent(); } };
}

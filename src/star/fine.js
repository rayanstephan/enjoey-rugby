// The close-up star only: a smoother body and hands with nails, knuckles and creases.
import * as T from '../../vendor/three.js';
import { bent } from './grip.js';

// Every long edge gets a corner in the middle, set where a round surface would pass (curved PN triangles), so arms, neck, hands and cloth
// have no flat pieces. Corners that sit in the same place get the same answer, so nothing tears along the seams of the texture.
export function finer(g, long) {
  const names = Object.keys(g.attributes), A = names.map((k) => Array.from(g.attributes[k].array)), size = names.map((k) => g.attributes[k].itemSize), at = (k) => A[names.indexOf(k)], P = at('position'), N = at('normal'), SI = at('skinIndex'), SW = at('skinWeight'), M = at('mood0'), E = at('edge'), old = g.index.array, idx = [], made = new Map();
  const middle = (a, b) => {
    const key = a < b ? a * 1e6 + b : b * 1e6 + a; if (made.has(key)) return made.get(key);
    const i = a * 3, j = b * 3, d = [0, 1, 2].map((k) => P[j + k] - P[i + k]); let id = null;
    if (Math.hypot(...d) > long(P[i], P[i + 1], P[i + 2], M[a * 4 + 3] || M[b * 4 + 3])) {
      const wa = d[0] * N[i] + d[1] * N[i + 1] + d[2] * N[i + 2], wb = -(d[0] * N[j] + d[1] * N[j + 1] + d[2] * N[j + 2]), n = [0, 1, 2].map((k) => N[i + k] + N[j + k]), l = Math.hypot(...n) || 1, flat = N[i] * N[j] + N[i + 1] * N[j + 1] + N[i + 2] * N[j + 2] < 0.3; id = P.length / 3;
      names.forEach((name, m) => {
        const s = size[m], X = A[m];
        if (name === 'position') for (let k = 0; k < 3; k++) X.push((X[i + k] + X[j + k]) / 2 - (flat ? 0 : (wa * N[i + k] + wb * N[j + k]) / 8));
        else if (name === 'normal') { for (let k = 0; k < 3; k++) X.push(n[k] / l); }
        else if (name === 'skinIndex' || name === 'skinWeight') { if (name === 'skinIndex') { const w = new Map(); for (const q of [a, b]) for (let k = 0; k < 4; k++) if (SW[q * 4 + k]) w.set(SI[q * 4 + k], (w.get(SI[q * 4 + k]) ?? 0) + SW[q * 4 + k]); const top = [...w].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4), sum = top.reduce((x, y) => x + y[1], 0) || 1; while (top.length < 4) top.push([0, 0]); const r = top.map((q) => Math.round((q[1] / sum) * 255)); r[0] += 255 - r.reduce((x, y) => x + y, 0); for (let k = 0; k < 4; k++) { SI.push(top[k][0]); SW.push(r[k]); } } }
        else if (name === 'mood0') { for (let k = 0; k < 3; k++) X.push(Math.round((X[a * 4 + k] + X[b * 4 + k]) / 2)); X.push(X[a * 4 + 3] || X[b * 4 + 3]); }
        else if (name === 'edge') X.push(E[a] < 0 || E[b] < 0 ? -1 : (E[a] + E[b]) / 2);
        else for (let k = 0; k < s; k++) X.push((X[a * s + k] + X[b * s + k]) / 2);
      });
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
  const out = new T.BufferGeometry(); names.forEach((k, m) => { const a = g.attributes[k]; out.setAttribute(k, new T.BufferAttribute(new a.array.constructor(A[m]), size[m], a.normalized)); }); out.setIndex(idx); return out;
}

// The middle line of every finger of the left hand, from the tip back, in mm, in the frame of the hand bone (see grip.js).
export const FINGERS = [
  [[-91, -115, 25], [-79, -116, 33], [-68, -113, 40], [-57, -101, 39], [-47, -85, 34]], // thumb
  [[-90, -156, 2], [-75, -154, -1], [-61, -151, 2], [-48, -139, 10], [-36, -127, 16], [-24, -112, 18]],
  [[-72, -157, -41], [-60, -152, -31], [-47, -152, -22], [-31, -152, -12], [-19, -149, -5], [-8, -138, 2]],
  [[-51, -137, -65], [-43, -135, -51], [-33, -135, -38], [-24, -136, -25], [-13, -132, -13], [-3, -124, -4]],
  [[-24, -109, -70], [-20, -112, -56], [-9, -114, -45], [4, -114, -32], [13, -110, -19], [17, -100, -10]],
];
const THUMB_UP = [0.1, 0.62, 0.78]; // the way a thumbnail looks
// digit: how far from the fingertip a corner is along its finger (cm, 9 where there is no finger), which side it is on (1 the back, -1 the pad;
// 1 and -1 the edges), and 1.3 for thumbs, 1 for fingers, a little less for the smallest.
export function digits(g, handIn) {
  const P = g.attributes.position, M = g.attributes.mood0, out = new Float32Array(P.count * 4), v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), r = new T.Vector3(), up = new T.Vector3(), side = new T.Vector3();
  for (let i = 0; i < P.count; i++) {
    out[i * 4] = 9; const s = M.getW(i); if (!s) continue; v.fromBufferAttribute(P, i).applyMatrix4(handIn[s > 0 ? 0 : 1]).multiplyScalar(1000); if (s < 0) v.x = -v.x; let best = 1e9;
    FINGERS.forEach((line, f) => { let run = 0; for (let k = 0; k + 1 < line.length; k++) {
      a.fromArray(line[k]); b.fromArray(line[k + 1]); d.subVectors(b, a); const l = d.length(); d.divideScalar(l); let t = r.subVectors(v, a).dot(d); if (k) t = Math.max(0, t); if (k + 2 < line.length) t = Math.min(l, t); r.addScaledVector(d, -t); const off = r.length() + Math.max(0, t - l) + Math.max(0, -t) * 0.4;
      if (off < best) { best = off; if (f) up.set(v.x + 128, v.y + 58, 0); else up.fromArray(THUMB_UP); up.addScaledVector(d, -up.dot(d)).normalize(); side.crossVectors(d, up); const q = Math.max(4, r.length()); out[i * 4] = (run + t) / 10; out[i * 4 + 1] = r.dot(up) / q; out[i * 4 + 2] = r.dot(side) / q; out[i * 4 + 3] = f === 0 ? 1.3 : f === 4 ? 0.86 : 1; }
      run += l; } });
    if (best > 17) out[i * 4] = 9;
  }
  g.setAttribute('digit', new T.BufferAttribute(out, 4)); return g;
}

// Where the fingers are now, in the frame of the ball: for the shadow they leave on it.
const _p = new T.Vector3(), _q = new T.Vector3();
export function touches(mesh, ball) {
  let n = 0; ball.updateMatrixWorld(); for (const S of ['L', 'R']) { const bone = mesh.bones['hand' + S], g = mesh.grasp[S], sx = S === 'L' ? 1 : -1; for (const line of FINGERS) for (let k = 0; k < 4; k++) { _q.fromArray(line[k]).multiplyScalar(0.001); _q.x *= sx; bent(_q, sx, g.x, g.y, _p); ball.worldToLocal(bone.localToWorld(_p)); ball.touch[n++].set(_p.x, _p.y, _p.z, 0); } }
}

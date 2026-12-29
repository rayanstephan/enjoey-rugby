import * as T from '../vendor/three.js';
import { makePlayerMesh } from '../src/star/body.js';
import { hairReady } from '../src/star/looks.js';
const Q = new URLSearchParams(location.search), r = new T.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true;
const s = new T.Scene(); s.background = new T.Color('#3a4658'); const k = new T.DirectionalLight('#fff1dd', 3); k.position.set(2.2, 4, 3.6); s.add(k, new T.HemisphereLight('#c8dcff', '#33502a', 1.4)); const rim = new T.DirectionalLight('#e6eeff', 1.5); rim.position.set(-3, 3, -3); s.add(rim);
const { LOOK, faceReady } = await import('../src/star/look.js'); await faceReady;
await hairReady(LOOK).catch((e) => console.error(e));
const kit = { shirt: '#F6F6FA', shirt2: '#2A41A8', pattern: 'vee', sleeves: '#2A41A8', shorts: '#2A41A8', socks: '#2A41A8', number: '#1B2A6E' };
const m = globalThis.m = makePlayerMesh({ id: 'star', name: 'Joey', shirt: 'JOEY', n: 6, height: 172, boots: '#f2c230', look: LOOK }, kit, { detail: 2048 }); s.add(m.group);
if (Q.has('x')) m.mood.x = +Q.get('x'); if (Q.has('w')) m.mood.w = +Q.get('w');
if (Q.has('match')) { // the same framing as the levelled photo: 4 pixels to the millimetre at the eyes, which sit at (600, 560) of 1200 x 1100
  const D = +(Q.get('d') ?? 0.6), k = m.size, ey = +(Q.get('ey') ?? 1.667) + 0.0235 - 0.0235, yaw = +(Q.get('yaw') ?? 0), pitch = +(Q.get('pitch') ?? 0);
  const cam = new T.PerspectiveCamera((2 * Math.atan(1.1 / 4 / 2 / D) * 180) / Math.PI, 1200 / 1100, 0.05, 20); s.background = new T.Color('#c9b08c'); cam.setViewOffset(1200, 1100, 0, -10, 1200, 1100);
  m.root.scale.setScalar(1); const P = new T.Group(); s.add(P); P.add(m.group); m.group.position.set(0, -ey - +(Q.get('lift') ?? 0), -0.135); P.rotation.set(pitch, yaw, 0, 'YXZ'); cam.position.set(0, 0, D); cam.lookAt(0, 0, 0); m.mood.x = -0.05;
  const f = new T.DirectionalLight('#ffe9d2', 1.2); f.position.set(-1, 0.6, 2); s.add(f); r.render(s, cam); r.render(s, cam); globalThis.dump = () => 0; document.title = 'done'; throw new Error('match view only');
}
const head = Q.has('head'), views = head ? [0, 0.6, 1.4, 3.14] : [0, 0.7, 1.57, 3.14], cam = new T.PerspectiveCamera(head ? 14 : 24, innerWidth / views.length / innerHeight, 0.05, 50); r.autoClear = false; r.setScissorTest(true); r.clear();
for (let pass = 0; pass < 2; pass++) views.forEach((a, i) => { m.group.rotation.y = a; const y = head ? 1.62 : 0.88; cam.position.set(0, y, head ? 1.6 : 5.6); cam.lookAt(0, y, 0); const w = innerWidth / views.length; r.setViewport(i * w, 0, w, innerHeight); r.setScissor(i * w, 0, w, innerHeight); r.clear(); r.render(s, cam); });
document.title = 'done';
globalThis.dump = () => { const g = m.mesh.geometry, R = (a, k) => Array.from(a, (v) => +v.toFixed(k)); return { p: R(g.attributes.position.array, 5), n: R(g.attributes.normal.array, 3), uv: R(g.attributes.uv.array, 5), i: Array.from(g.index.array) }; };

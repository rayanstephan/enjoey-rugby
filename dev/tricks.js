// Test page for the menu ball tricks. The query string picks the view:
//   ?trick=0..6&t=1.2          one trick frozen at a time (seconds into it), at the size given by &w= &h= (default 390 x 844)
//   ?strip=0..6&w=300&h=420    one trick at eight moments in one picture (strip canvas)
//   ?check=1                   the numeric check only (printed with console.log)
//   (nothing)                  the menu loop, running
// Every mode also prints the numeric check. The Showroom is the real one from src/render/showroom.js.
import * as T from '../vendor/three.js';
import { Showroom } from '../src/render/showroom.js';

const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const canvas = document.getElementById('view'), strip = document.getElementById('strip'), say = (s) => (document.getElementById('t').textContent = s);
const r = new T.WebGLRenderer({ canvas, antialias: true });
r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.setPixelRatio(1);
const face = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '../img/joey-face.png'; });
const KIT = { shirt: '#ffffff', shirt2: '#0b4ea2', pattern: 'vee', sleeves: '#ffffff', shorts: '#ffffff', socks: '#0b4ea2', number: '#0b4ea2' };
const JOEY = { id: 'star', star: true, n: 6, name: 'Joey', shirt: 'JOEY', pos: 'HF', role: 'FE', height: 172, boots: '#f2c230', faceImg: face, look: { skin: '#c4917b', hair: '#241812', style: 'fringe', beard: 0, eyes: '#3a2415', face: 0.5, photo: true } };

const room = new Showroom(r);
room.show(JOEY, KIT);
window.room = room; // for the shot tool's --eval
const size = (w, h) => { r.setSize(w, h, false); room.resize(w, h); };

// The numeric check, printed once per page.
const rows = room.tr.analyse();
console.log('TRICKS CHECK reach = largest gap (mm) between a hand or foot and where its track puts it, at each touch');
console.log('TRICKS CHECK jump = largest jump (mm) of the ball across a touch; clear = closest the ball centre comes to the body centre line in the air, less the ball radius (mm)');
for (const r0 of rows) console.log(`TRICKS CHECK ${r0.n} ${r0.name}: touches ${r0.touches}, reach ${r0.reachMm} mm, jump ${r0.jumpMm} mm, clear ${r0.clearMm} mm at ${r0.clearAt} s, top ${r0.topM} m`);

const mode = Q.has('strip') ? 'strip' : Q.has('trick') ? 'trick' : Q.has('check') ? 'check' : 'loop';
if (mode === 'trick') {
  size(num('w', 390), num('h', 844));
  const i = num('trick', 0), t = num('t', 0);
  room.tr.set(i, t); room.tw = 1; room.draw(0);
  say(`trick ${i + 1}: ${room.tr.name()} at ${t.toFixed(2)} s`);
} else if (mode === 'strip') {
  const i = num('strip', 0), w = num('w', 300), h = num('h', 420), cols = 4, rows2 = 2;
  size(w, h);
  strip.style.display = 'block'; strip.width = w * cols; strip.height = h * rows2; const g = strip.getContext('2d');
  g.fillStyle = '#0b1326'; g.fillRect(0, 0, strip.width, strip.height);
  const dur = room.tr.defs[i].dur;
  for (let k = 0; k < cols * rows2; k++) {
    const t = dur * (k + 0.5) / (cols * rows2);
    room.tr.set(i, t); room.tw = 1; room.draw(0);
    const x = (k % cols) * w, y = Math.floor(k / cols) * h;
    g.drawImage(canvas, x, y, w, h);
    g.fillStyle = '#fff'; g.font = '14px monospace'; g.fillText(`${t.toFixed(2)} s`, x + 6, y + 18);
  }
  say(`strip: ${room.tr.name()}`);
} else if (mode === 'check') {
  say('numeric check printed to the console');
} else {
  size(innerWidth, innerHeight);
  let last = performance.now();
  const loop = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; room.draw(dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

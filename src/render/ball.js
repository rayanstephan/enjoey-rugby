// A rugby league ball: 29 cm long, 19 cm across, long axis on its own y. Original artwork, no maker's marks.
import * as T from '../../vendor/three.js';

// A giant's ball grows with him, or it would vanish in his hands (Big Back Mode).
export const swell = (scale) => Math.max(1, 1 + (scale - 1.12) * 1.06);
export const BALL_LEN = 0.145, BALL_RAD = 0.095; // half length, radius at the middle

function skin() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#f6f5ef'; g.fillRect(0, 0, 512, 256);
  // Around the ball is x, tip to tip is y. Four panels, coloured tips, a flash on every second panel.
  for (const [y, h, col] of [[0, 40, '#d8232f'], [40, 9, '#15244d'], [216, 40, '#d8232f'], [207, 9, '#15244d']]) { g.fillStyle = col; g.fillRect(0, y, 512, h); }
  for (let i = 0; i < 4; i++) {
    const x = i * 128 + 64;
    if (i & 1) { g.fillStyle = '#15244d'; g.beginPath(); g.moveTo(x - 46, 82); g.lineTo(x + 46, 128); g.lineTo(x - 46, 174); g.lineTo(x - 30, 128); g.fill(); g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(x - 46, 98); g.lineTo(x + 14, 128); g.lineTo(x - 46, 158); g.lineTo(x - 36, 128); g.fill(); }
    else { g.save(); g.translate(x, 128); g.rotate(-Math.PI / 2); g.fillStyle = '#15244d'; g.font = '900 40px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EnJoey', 0, 2, 140); g.restore(); }
    g.strokeStyle = 'rgba(40,40,52,.75)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 256); g.stroke();
  }
  g.strokeStyle = '#30303a'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(249, 100 + i * 7); g.lineTo(263, 100 + i * 7); g.stroke(); } // lacing
  g.fillStyle = 'rgba(0,0,0,.05)'; for (let y = 2; y < 256; y += 5) for (let x = (y % 2) * 3; x < 512; x += 6) g.fillRect(x, y, 2, 2); // grip pimples
  // Used: grass and dirt rubbed into the leather, more along the middle.
  let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 260; i++) { const x = r() * 512, y = 128 + (r() + r() - 1) * 120, l = 4 + 22 * r(); g.strokeStyle = r() < 0.6 ? `rgba(70,84,38,${0.05 + 0.13 * r()})` : `rgba(74,58,40,${0.05 + 0.12 * r()})`; g.lineWidth = 0.6 + 2.6 * r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * (r() - 0.5) * 2, y + l * (r() - 0.5)); g.stroke(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.wrapS = T.RepeatWrapping; return t;
}

const _q = new T.Quaternion(), _r = new T.Quaternion(), _ax = new T.Vector3(), _l = new T.Vector3(), _w = new T.Vector3(), Y = new T.Vector3(0, 1, 0);

// The leather is covered in small raised pimples, with sunk seams between the panels.
function leather() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#d8d8d8'; for (let y = 0; y < 512; y += 6) for (let x = (y / 6) % 2 ? 4 : 0; x < 1024; x += 8) { g.beginPath(); g.arc(x, y, 1.9, 0, 7); g.fill(); }
  for (let i = 0; i < 5; i++) { const q = g.createLinearGradient(i * 256 - 9, 0, i * 256 + 9, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(i * 256 - 9, 0, 18, 512); }
  const t = new T.CanvasTexture(c); t.anisotropy = 4; t.wrapS = T.RepeatWrapping; return t;
}

// fine: the ball in the star's hands, which goes dark where fingers are close to it (m.touch: places in the frame of the ball).
export function makeBall({ fine = false } = {}) {
  const pts = [], RINGS = fine ? 40 : 18; for (let i = 0; i <= RINGS; i++) { const a = (i / RINGS) * Math.PI - Math.PI / 2, y = Math.sin(a); pts.push(new T.Vector2(Math.max(1e-4, BALL_RAD * Math.pow(Math.max(0, 1 - y * y), 0.6)), y * BALL_LEN)); }
  const m = new T.Mesh(new T.LatheGeometry(pts, fine ? 64 : 24), new T.MeshStandardMaterial({ map: skin(), bumpMap: leather(), bumpScale: 1.1, roughness: 0.66, envMapIntensity: 0.6 })); m.castShadow = true;
  if (fine) {
    const near = { value: Array.from({ length: 40 }, () => new T.Vector4(9, 9, 9, 0.02)) }; m.touch = near.value;
    m.material.onBeforeCompile = (s) => { s.uniforms.near = near; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec4 near[40];').replace('#include <aomap_fragment>', `
        float open = 1.0; for (int i = 0; i < 40; i++) { float d = distance(vAt, near[i].xyz); open *= 1.0 - 0.34 * smoothstep(0.034, 0.008, d); } reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open; reflectedLight.directDiffuse *= mix(1.0, open, 0.75);`); };
    m.material.customProgramCacheKey = () => 'ball-fine';
  }
  const axis = () => _l.set(0, 1, 0).applyQuaternion(m.quaternion);
  // Swing the long axis part of the way towards direction w.
  const swing = (w, k) => { axis(); if (_l.dot(w) < 0) w.negate(); _q.setFromUnitVectors(_l, w); _r.identity().slerp(_q, k); m.quaternion.premultiply(_r); };
  m.spin = (sx, sy, sz, dt) => { const w = Math.hypot(sx, sy, sz); if (w > 0.01) { _ax.set(sx / w, sy / w, sz / w); _q.setFromAxisAngle(_ax, Math.min(w * dt, 1.2)); m.quaternion.premultiply(_q); } };
  // How high the centre sits when the ball rests on the grass as it is turned now.
  m.lift = () => { const u = axis().y ** 2; return Math.sqrt(BALL_LEN ** 2 * u + BALL_RAD ** 2 * (1 - u)); };
  // kind: 'spiral' (passes), 'tumble' (end over end, backwards: punts, bombs, goal kicks), 'roll' (grubbers and loose balls)
  m.fly = (kind, vx, vy, vz, dt, rate = 11) => {
    const flat = Math.hypot(vx, vz), v = Math.hypot(flat, vy);
    if (kind === 'spiral') { if (v > 0.5) { swing(_w.set(vx / v, vy / v, vz / v), 1 - Math.exp(-dt * 16)); _q.setFromAxisAngle(axis(), -dt * 26); m.quaternion.premultiply(_q); } return; }
    if (flat < 0.05 && kind === 'roll') { axis(); _l.y = 0; if (_l.lengthSq() > 1e-4) swing(_w.copy(_l).normalize(), 1 - Math.exp(-dt * 6)); return; }
    if (flat > 0.05) _ax.set(vz / flat, 0, -vx / flat); // forward roll
    if (kind === 'roll') {
      if (flat < 1.4) { axis(); _l.y *= 0.2; swing(_w.copy(_l).normalize(), 1 - Math.exp(-dt * 7)); }
      _q.setFromAxisAngle(_ax, Math.min(1, dt * Math.min(15, flat / 0.12))); m.quaternion.premultiply(_q);
    } else { _q.setFromAxisAngle(_ax, -Math.min(1, dt * rate)); m.quaternion.premultiply(_q); }
    // Keep the long axis square to the spin, so it turns end over end.
    axis(); _w.copy(_l).addScaledVector(_ax, -_l.dot(_ax)); if (_w.lengthSq() > 1e-3) swing(_w.normalize(), 1 - Math.exp(-dt * 5));
  };
  // Point the long axis along dir, rolled about itself by `turn`. k: how much of the way to go now.
  m.aim = (dir, turn = 0, k = 1) => { _q.setFromUnitVectors(Y, dir); _r.setFromAxisAngle(Y, turn); _q.multiply(_r); m.quaternion.slerp(_q, k); };
  m.dispose = () => { m.geometry.dispose(); m.material.map.dispose(); m.material.bumpMap.dispose(); m.material.dispose(); };
  return m;
}

// The tee for place kicks: a small cone with a cup, 9 cm high.
export const TEE_H = 0.07;
export function makeTee() {
  const m = new T.Mesh(new T.LatheGeometry([[0.085, 0], [0.08, 0.018], [0.04, 0.045], [0.052, 0.088], [0.034, 0.075], [0.001, 0.06]].map(([x, y]) => new T.Vector2(x, y)), 14), new T.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.6, side: T.DoubleSide }));
  m.castShadow = true; m.visible = false; return m;
}

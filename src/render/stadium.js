// The ground: pitch, posts, boards, stands, crowd and floodlights.
import * as T from '../../vendor/three.js';
import { makeTurf } from './turf.js';
import { makeCrowd, STEWARD } from './crowd.js';
import { canvas as canvas2, makeStand, standArt, tex as tex2 } from './stands.js';

const asset = (f) => new URL('../../assets/' + f, import.meta.url).href;
const blank = (srgb) => { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 4, 4); return Object.assign(new T.CanvasTexture(c), { colorSpace: srgb ? T.SRGBColorSpace : T.NoColorSpace }); }; // a picture that failed to load must not stop the game
export const picture = (f, srgb = true, repeat = false) => new Promise((ok) => new T.TextureLoader().load(asset(f), (t) => { t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; ok(t); }, undefined, () => { console.warn('Missing picture ' + f); ok(blank(srgb)); }));
const [GRASS, CONCRETE, SKY, FANS, DYE] = await Promise.all([picture('grass.jpg', true, true), picture('concrete.jpg', true, true), picture('sky.jpg'), picture('crowd.webp'), picture('crowd-dye.webp', false)]);
const ROWS = 4; // the screens: EnJoey Rugby, the home club, PLAY FAIR, the away club

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, o = {}) => Object.assign(new T.CanvasTexture(c), { colorSpace: T.SRGBColorSpace, anisotropy: 8 }, o);

// The screens round the pitch (as in ComPete): one name at a time fills the whole length, and every few seconds the next one
// takes its place. Four rows: EnJoey Rugby, the home club, PLAY FAIR, the away club.
const ROW = 128, FONT = '900 {}px "Sofia Narrow", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const shade = (hex, k) => `#${new T.Color(hex).multiplyScalar(k).getHexString()}`;
const lum = (hex) => { const c = new T.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11; };
function paintBoards(c, light, home, away) { // light: a small picture of the same rows, for the glow on the grass
  const g = c.getContext('2d'), club = (t) => [t.name.toUpperCase(), shade(t.kits.home.shirt, 0.62), lum(t.kits.home.shirt) > 0.4 ? '#14161c' : '#ffffff', FONT.replace('{}', 80), true];
  const rows = [['EnJoey Rugby', '#0a1226', '#f2c230', FONT.replace('{}', 84), true], club(home), ['PLAY FAIR', '#f2f3ef', '#0d6a43', 'italic 700 80px Georgia, "Times New Roman", serif', true], club(away)];
  g.textAlign = 'left'; g.textBaseline = 'middle';
  rows.forEach(([t, back, ink, font, caps], r) => {
    const y = r * ROW; g.save(); g.beginPath(); g.rect(0, y, 2048, ROW); g.clip(); g.fillStyle = back; g.fillRect(0, y, 2048, ROW); light.fillStyle = back; light.fillRect(0, r * 8, 8, 8);
    const words = caps ? t.toUpperCase() : t; g.font = font; const icon = r % 2 === 0 ? 96 : 0, gap = 76, one = g.measureText(words).width + icon + gap, n = Math.max(2, Math.round(2048 / one)), k = 2048 / n / one;
    for (let i = 0; i < n; i++) { g.save(); g.translate((i * 2048) / n + (gap * k) / 2, y + 66); g.scale(k, Math.min(1.08, k)); if (icon) { g.strokeStyle = ink; g.lineWidth = 11; g.beginPath(); g.arc(40, -4, 27, r, r + 5); g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(40, -4, 10, 0, 7); g.fill(); } g.fillStyle = ink; g.fillText(words, icon, 0); g.restore(); }
    g.restore();
  });
  g.fillStyle = 'rgba(0,0,0,.12)'; for (let x = 0; x < 2048; x += 4) g.fillRect(x, 0, 1, ROW * ROWS); for (let y = 0; y < ROW * ROWS; y += 4) g.fillRect(0, y, 2048, 1); // lamps of the screen
}
// Show row r on every screen. part: 0..1, how far the next one has rolled in.
const showRow = (boards, r, part = 0) => { for (const t of boards) t.offset.y = 1 - (r + 1 + part) / ROWS; };
// Town at night, seen beyond the ground when the camera rises over the roof.
function townPicture() {
  const [c, g] = canvas(1024, 1024), r = Math.random; g.fillStyle = '#07090d'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 520; i++) { const x = r() * 1024, y = r() * 1024, w = 8 + r() * 26, h = 8 + r() * 26; g.fillStyle = `rgba(${30 + r() * 20},${34 + r() * 18},${42 + r() * 18},.8)`; g.fillRect(x, y, w, h); g.fillStyle = r() < 0.6 ? 'rgba(255,214,150,.8)' : 'rgba(200,220,255,.6)'; for (let k = 0; k < 5; k++) if (r() < 0.6) g.fillRect(x + r() * w, y + r() * h, 1.4, 1.4); }
  const lamp = (x, y, s) => { const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,196,120,.85)'); q.addColorStop(0.2, 'rgba(255,160,70,.28)'); q.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); };
  for (let i = 0; i < 9; i++) { const v = i % 2, at = 60 + i * 112 + r() * 20; g.fillStyle = '#14161a'; g.fillRect(v ? 0 : at, v ? at : 0, v ? 1024 : 11, v ? 11 : 1024); for (let k = 0; k < 1024; k += 26) lamp(v ? k : at + 5, v ? at + 5 : k, 10); }
  return tex2(c);
}

export function makeStadium(P, home, away, quality, { rain = false } = {}) {
  const group = new T.Group(), W = P.length + 2 * P.inGoal + 9, H = P.width + 12, u = { time: { value: 0 }, joy: { value: 0 }, wave: { value: new T.Vector4() }, glow: { value: new T.Color(0, 0, 0) } };
  // Pitch: real blades, clumps, mowing bands, wear and the markings (turf.js, from ComPete's ground).
  const { mat, marks } = makeTurf(P, W, H, home.id, { blades: GRASS, size: quality === 'low' ? 2048 : P.length > 70 ? 4096 : 3072, rough: rain ? 0.6 : 1 });
  mat.envMapIntensity = rain ? 0.5 : 0;
  const pitch = new T.Mesh(new T.PlaneGeometry(W, H).rotateX(-Math.PI / 2), mat); pitch.receiveShadow = true; group.add(pitch);
  const paving = CONCRETE.clone(); paving.repeat.set((W + 60) / 4, (H + 60) / 4); const apron = new T.Mesh(new T.PlaneGeometry(W + 60, H + 60).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: paving, color: '#3d4248', roughness: 0.95, envMapIntensity: 0.2 })); apron.position.y = -0.03; group.add(apron);

  // Posts: an H on each try line, padded at the foot in the home colours
  const white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }), pad = new T.MeshStandardMaterial({ color: home.kits.home.shirt, roughness: 0.6 }), trim = new T.MeshStandardMaterial({ color: home.kits.home.shirt2, roughness: 0.6 });
  const tube = (r0, r1, len, x, y, z, lie = false) => { const g = new T.CylinderGeometry(r0, r1, len, 12); if (lie) g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
  const add = (geos, mat, x) => { const m = new T.Mesh(T.mergeGeometries(geos), mat); m.position.x = x; m.castShadow = true; group.add(m); return m; };
  const posts = {}, w2 = P.postW / 2;
  for (const e of [-1, 1]) {
    const x = (e * P.length) / 2, H2 = [-1, 1];
    posts[e] = add([...H2.map((z) => tube(0.045, 0.075, P.postH, 0, P.postH / 2, z * w2)), tube(0.06, 0.06, P.postW, 0, P.barH, 0, true)], white, x);
    add(H2.map((z) => tube(0.27, 0.27, 1.75, 0, 0.9, z * w2)), pad, x);
    add(H2.flatMap((z) => [tube(0.275, 0.275, 0.16, 0, 1.45, z * w2), tube(0.275, 0.275, 0.16, 0, 0.35, z * w2)]), trim, x);
  }
  // Soft corner posts where the touch lines meet the try and dead-ball lines
  const corner = []; for (const x of [-1, 1]) for (const z of [-1, 1]) for (const d of [0, P.inGoal]) corner.push(tube(0.06, 0.06, 1.25, x * (P.length / 2 + d), 0.62, (z * (P.width + 0.2)) / 2));
  add(corner, pad, 0); add(corner.map((g) => g.clone().scale(1.08, 0.18, 1.08).translate(0, 1.02, 0)), trim, 0).castShadow = false;

  // Screens round three sides, with their light on the grass in front of them.
  const bc = canvas2(2048, ROW * ROWS)[0], lc = canvas2(8, ROWS * 8)[0], gt = tex2(lc, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, magFilter: T.NearestFilter, minFilter: T.NearestFilter, generateMipmaps: false });
  paintBoards(bc, lc.getContext('2d'), home, away);
  const bt = tex2(bc, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping }), boards = [], shell = new T.MeshBasicMaterial({ color: '#0c0e12' });
  const board = (len, x, z, ry) => {
    const t = bt.clone(); t.repeat.set(len / 16, 1 / ROWS); const b = new T.Mesh(new T.BoxGeometry(len, 0.95, 0.14), [shell, shell, shell, shell, new T.MeshBasicMaterial({ map: t, color: new T.Color(1.05, 1.05, 1.05) }), shell]); b.position.set(x, 0.5, z); b.rotation.y = ry; group.add(b); boards.push(t);
    // the light the screen throws on the grass in front of it: a strip, brightest at the board
    const g = new T.PlaneGeometry(len, 2.6, 1, 4), p = g.attributes.position, c = [], uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const d = 0.5 - p.getY(i) / 2.6, l = 0.07 * (1 - d) ** 2.4; c.push(l, l, l); uv.setY(i, 0.5); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    const glow = new T.Group(), f = new T.Mesh(g.rotateX(-Math.PI / 2).translate(0, 0, 1.37), new T.MeshBasicMaterial({ map: gt.clone(), vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    f.material.map.repeat.set(1, 1 / ROWS); boards.push(f.material.map); f.position.y = 0.018; glow.add(f); glow.position.set(x, 0, z); glow.rotation.y = ry; group.add(glow);
  };
  board(W - 1, 0, -H / 2 + 0.4, 0); board(H - 6, -W / 2 + 0.4, -1, Math.PI / 2); board(H - 6, W / 2 - 0.4, -1, -Math.PI / 2);
  const town = new T.Mesh(new T.CircleGeometry(230, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: townPicture(), color: '#b0b0b0' })); town.position.y = -0.4; group.add(town);

  // Stands and crowd (stands.js and crowd.js, from ComPete): two tiers with stairs, doorways, boxes, roof and floodlights,
  // their light worked out once. Three sides. The near side is a stand of its own, shown only for a goal kick from
  // behind the kicker: the side-on camera looks past it (view.js sets near.visible).
  const low = quality === 'low', x0 = W / 2 + 3, sideEnd = H / 2 + 6, closeR = 4, art = standArt(home, CONCRETE);
  const clubs = { pictures: FANS, dye: DYE, home: home.kits.home, away: away.kits.home, u };
  const near = new T.Group(); near.visible = false; group.add(near);
  let main; const bowl = (closing, into) => {
    const ribbon = bt.clone(); ribbon.repeat.y = 1 / ROWS; boards.push(ribbon);
    const s = makeStand({ x0, H, closing, sideEnd, closeR, low, art, ribbon, tunnel: false }), { group: g, pt, LEN } = s, crew = [];
    into.add(g); main ??= s;
    for (let c = 4; c < LEN - 3; c += 6 + Math.random() * 9) { const [x, , z] = pt(c, -0.9, 0); if (closing || Math.abs(x) > 13 || z > 0) crew.push([x, 0, z, 0.9, STEWARD, 0, Math.random() < 0.75 ? '#d6d822' : '#e0662a']); } // stewards on the touch line
    g.add(makeCrowd([...s.people, ...crew], clubs));
    return s.people.length + crew.length;
  };
  const n = bowl(false, group) + bowl(true, near);

  return {
    group, near, stats: { crowd: n },
    // Where the stands are, for a camera that must stay out of them: front line, corner sizes, rows and roof.
    shape: { x: x0, far: H / 2 + 3, farR: 9, near: sideEnd + closeR, nearR: closeR, tiers: main.tiers, edge: main.edge, back: main.back, roof: main.roof },
    // hit: { side: -1 | 1, age } after the ball struck the posts at that end; they quiver.
    update(dt, joy, hit) {
      u.time.value += dt; u.joy.value += (joy - u.joy.value) * Math.min(1, dt * 3);
      const show = u.time.value / 11, r = Math.floor(show); showRow(boards, r % ROWS, Math.max(0, (show - r - 0.95) / 0.05));
      for (const e of [-1, 1]) posts[e].rotation.z = hit && hit.side === e ? 0.02 * Math.exp(-hit.age * 3.2) * Math.sin(hit.age * 34) : 0;
    },
    // Some meshes have a list of materials.
    dispose() { group.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material ?? []].flat()) { m.map?.dispose?.(); m.dispose(); } }); marks.value.dispose(); group.removeFromParent(); },
  };
}

// Night sky, and soft reflections for skin, boots and ball.
export function makeSky(renderer) {
  // A photographed dusk sky (qwantani_moonrise_puresky, Poly Haven, CC0), darkened to night above the lamps.
  const g = new T.SphereGeometry(180, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), m = new T.MeshBasicMaterial({ map: SKY, color: '#36435f', side: T.BackSide, depthWrite: false, fog: false });
  const sky = new T.Mesh(g, m); sky.add(new T.Mesh(new T.SphereGeometry(180, 32, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new T.MeshBasicMaterial({ color: '#081430', side: T.BackSide, depthWrite: false, fog: false }))); // below the horizon
  const env = new T.Scene(), room = new T.Mesh(new T.SphereGeometry(10, 16, 8), new T.MeshBasicMaterial({ color: '#26303c', side: T.BackSide })); env.add(room);
  const ground = new T.Mesh(new T.CircleGeometry(9, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#2c4a22' })); ground.position.y = -1; env.add(ground);
  for (const [x, z] of [[-6, -5], [6, -5], [-6, 5], [6, 5]]) { const l = new T.Mesh(new T.SphereGeometry(1.1), new T.MeshBasicMaterial({ color: new T.Color(9, 9.4, 10) })); l.position.set(x, 5, z); env.add(l); }
  const gen = new T.PMREMGenerator(renderer), map = gen.fromScene(env, 0.05).texture; gen.dispose();
  return { sky, map };
}

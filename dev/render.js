// Stand-alone test page for src/render, driven by the query string. It fakes the match state from SPEC.md; no src/sim.
//  ?scene=acts                every act in rows at its middle moment (&q=0..1 to choose another)
//  ?scene=seq&act=ptb         one act at eight moments (&kind= &side= &fall=0 &yaw= &left=1 &big=1 &star=1 &style=slide|dance|flex|spin|plane)
//  ?scene=field&format=13     general play (&rules=arcade &fire=1 &rain=1 &phase=ruck|score|scrum|set &x= &z= &team= &live=1)
//  ?scene=replay              the last seconds of that run in slow motion (&secs= &speed= &at=0..1 moment in the replay)
//  ?scene=goalkick            &stage=aim|run|fly &aim=0.4 &power=0.5 &x= &z= &format= &ends=-1 &good=0
//  ?scene=kits                the seven kit patterns, front and back      ?scene=heads  Joey and the hair styles
//  ?scene=showroom            the menu player (&close=1)
import * as T from '../vendor/three.js';
import { MatchView } from '../src/render/view.js';
import { Showroom } from '../src/render/showroom.js';
import { makePlayerMesh } from '../src/render/body.js';
import { Animator } from '../src/render/anim.js';
import { makeBall } from '../src/render/ball.js';
import { makeSky } from '../src/render/stadium.js';

const Q = new URLSearchParams(location.search), q = (k, d) => (Q.has(k) ? (typeof d === 'number' ? +Q.get(k) : Q.get(k)) : d), DT = 1 / 60;
const r = new T.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true });
r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false);
const say = (t) => { document.getElementById('t').textContent = t; };

const KITS = [
  { shirt: '#ffffff', shirt2: '#0b4ea2', pattern: 'vee', sleeves: '#ffffff', shorts: '#ffffff', socks: '#0b4ea2', number: '#0b4ea2' },
  { shirt: '#f2c200', shirt2: '#0a3a8c', pattern: 'hoops', sleeves: '#0a3a8c', shorts: '#0a3a8c', socks: '#f2c200', number: '#ffffff' },
];
const TEAMS = [{ name: 'Belmore', kits: { home: KITS[0], away: KITS[1] } }, { name: 'Parramatta', kits: { home: KITS[1], away: KITS[0] } }];
const face = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '../img/joey-face.png'; });
const JOEY = { id: 'star', star: true, n: 6, name: 'Joey', shirt: 'JOEY', pos: 'HF', role: 'FE', height: 172, boots: '#f2c230', faceImg: face, look: { skin: '#c4917b', hair: '#241812', style: 'fringe', beard: 0, eyes: '#3a2415', face: 0.5, photo: true } };
const SKIN = ['#e8bf9f', '#a87250', '#6b442e', '#d6a27c'], HAIR = ['#241812', '#5a3a20', '#0d0b0a', '#b08a4a'], STYLE = ['short', 'fade', 'buzz', 'curly', 'fringe', 'bald', 'long', 'bun', 'braids', 'afro', 'curlytop'];
const man = (i, pos = 'BK') => ({ id: 'p' + i, n: i + 1, name: 'Player ' + i, shirt: 'PLAYER' + i, pos, role: 'CE', height: 178 + (i * 7) % 18, look: { skin: SKIN[i % 4], hair: HAIR[(i * 3) % 4], style: STYLE[(i * 5) % 11], beard: (i % 3) * 0.3, eyes: '#4a2b17', face: 0.5 } });

// --- A plain studio for single players
function studio() {
  const s = new T.Scene(), { sky, map } = makeSky(r); s.add(sky); s.environment = map; s.environmentIntensity = 0.8;
  const sun = new T.DirectionalLight('#fff6e6', 3); sun.position.set(4, 9, 7); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 8, bottom: -8 }); sun.shadow.mapSize.setScalar(2048); sun.shadow.normalBias = 0.03;
  s.add(sun, new T.HemisphereLight('#cfe0ff', '#3c5a2c', 1.3)); const f = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#4c8a3a', roughness: 1 })); f.receiveShadow = true; s.add(f); return s;
}
// Plays act up to time t from a standing (or running) start, then leaves the figure there.
function pose(scene, info, kit, x, z, yaw, act, t, { carrying = false, speed = 0, seed = 0.2, left = false, tuck } = {}) {
  const mesh = makePlayerMesh(info, kit, { detail: info.star ? 1024 : 512 }), an = new Animator(mesh, seed); mesh.group.position.set(x, 0, z); mesh.group.rotation.y = yaw; scene.add(mesh.group);
  const base = { speed, forward: speed, side: 0, lean: 0, stamina: 1, left, carrying, tuck, idle: !speed && !act };
  for (let i = 0; i < 70; i++) an.update(DT, base);
  if (act?.type === 'getup') for (let u = 0; u < 0.9; u += DT) an.update(DT, { ...base, act: { type: 'tackled', fall: true, t: u, dur: 1.2 } });
  if (act) for (let u = 0; u <= t; u += DT) an.update(DT, { ...base, act: { ...act, t: u } });
  const gone = act && ((act.type === 'pass' || act.type === 'kick') && t > act.hit); mesh.group.updateMatrixWorld(true);
  if (carrying && !gone) { const b = makeBall(), p = new T.Vector3(), d = new T.Vector3(), turn = an.socket(p, d, b.lift()); b.aim(d, turn); an.socket(p, d, b.lift()); b.position.copy(p); scene.add(b); }
  return an;
}
const ACTS = [
  ['jog + ball', null, { carrying: true, speed: 4 }], ['sprint + ball', null, { carrying: true, speed: 8 }], ['sprint', null, { speed: 8 }],
  ['pass', { type: 'pass', side: 1, hit: 0.18, dur: 0.5 }, { carrying: true, speed: 4 }], ['punt', { type: 'kick', kind: 'punt', hit: 0.32, dur: 0.8, power: 0.8 }, { carrying: true }], ['bomb', { type: 'kick', kind: 'bomb', hit: 0.32, dur: 0.8, power: 0.8 }, { carrying: true }],
  ['grubber', { type: 'kick', kind: 'grubber', hit: 0.25, dur: 0.6, power: 0.5 }, { carrying: true }], ['drop', { type: 'kick', kind: 'drop', hit: 0.42, dur: 0.9, power: 0.8 }, { carrying: true }], ['place', { type: 'place', hit: 0.6, dur: 1.2, power: 0.8 }, { speed: 4 }],
  ['tackle', { type: 'tackle', dur: 1.2, made: true }, { speed: 2 }], ['dive', { type: 'dive', dur: 1.1 }, { speed: 5 }], ['hit', { type: 'hit', dur: 1, made: true }, { speed: 4 }],
  ['tackled', { type: 'tackled', fall: true, dur: 1.2 }, { carrying: true, speed: 0 }], ['tackled up', { type: 'tackled', fall: false, dur: 1.2 }, { carrying: true }], ['getup', { type: 'getup', dur: 0.8 }, { carrying: true }],
  ['ptb', { type: 'ptb', dur: 0.9 }, { carrying: true }], ['pickup', { type: 'pickup', dur: 0.45, hit: 0.14 }, { carrying: true }], ['catch', { type: 'catch', dur: 0.4 }, { carrying: true, speed: 3 }], ['catch high', { type: 'catch', high: true, dur: 0.8 }, { carrying: true }],
  ['sidestep', { type: 'step', kind: 'sidestep', side: 1, dur: 0.36 }, { carrying: true, speed: 6 }], ['fend', { type: 'step', kind: 'fend', side: 1, dur: 0.6 }, { carrying: true, speed: 6 }], ['spin', { type: 'step', kind: 'spin', side: 1, dur: 0.5 }, { carrying: true, speed: 4 }], ['dummy', { type: 'step', kind: 'dummy', side: 1, dur: 0.5 }, { carrying: true, speed: 4 }],
  ['getup ptb', { type: 'getup', dur: 0.38, ptb: true }, { carrying: true }], ['down', { type: 'down', fall: true, dur: 1.2 }, {}], ['ground', { type: 'ground', dur: 1.2 }, { carrying: true }], ['scrum', { type: 'scrum', dur: 3 }, {}], ['celebrate', { type: 'celebrate', dur: 4 }, {}],
];

// --- A fake match
const FORMATS = { 7: { n: 7, length: 60, width: 40, inGoal: 6, postW: 5.5, barH: 3, postH: 13, ten: 6 }, 9: { n: 9, length: 80, width: 54, inGoal: 7, postW: 5.5, barH: 3, postH: 14, ten: 8 }, 13: { n: 13, length: 100, width: 68, inGoal: 8, postW: 5.5, barH: 3, postH: 16, ten: 10 } };
function fakeMatch() {
  const n = q('format', 13), P = FORMATS[n], m = { format: n, rules: q('rules', 'full'), pitch: P, ends: q('ends', 1), weather: Q.has('rain') ? 'rain' : 'fine', cut: 1, tick: 0, phase: q('phase', 'play'), phaseT: q('phaseT', 2.5), scorers: [], events: [], pred: [], fire: Q.has('fire') ? 0 : -1, line: null, restart: null, goalKick: null, controllers: [{ team: 0, player: 5, charge: -1 }] };
  const bx = q('x', 8), bz = q('z', 4), fw = n > 9 ? [7, 8, 9, 10, 11, 12] : n > 7 ? [6, 7, 8] : [5, 6];
  const mk = (i) => ({ i, team: i < n ? 0 : 1, slot: i % n, pos: fw.includes(i % n) ? 'FW' : 'BK', height: 180, x: 0, z: 0, y: 0, vx: 0, vz: 0, face: 0, lean: 0, stamina: 1, turbo: 1, act: null, bin: 0, r: {} });
  m.players = Array.from({ length: n * 2 }, (_, i) => mk(i)); const c = m.players[5];
  for (let s = 0; s < n; s++) {
    const a = m.players[s], d = m.players[n + s], k = (s - (n - 1) / 2) / ((n - 1) / 2);
    Object.assign(a, { x: bx - 3 - Math.abs(k * P.width * 0.42 - bz) * 0.28, z: k * P.width * 0.44, vx: 5.5, vz: 0.4, face: Math.PI / 2 });
    Object.assign(d, s < 1 ? { x: bx + P.length * 0.28, z: bz * 0.5, face: -Math.PI / 2 } : { x: bx + 6 + (s % 3) * 0.4, z: ((s - 1) / (n - 2) - 0.5) * P.width * 0.8, vx: -2, face: -Math.PI / 2 });
  }
  Object.assign(c, { x: bx, z: bz, vx: 7.8, vz: 0 });
  m.ball = { x: bx, y: 1, z: bz, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, owner: 5, held: true, last: 5, lastTeam: 0, target: -1, kick: null, pass: null, freeT: 0 };
  return m;
}
function field() {
  const m = fakeMatch(), n = m.format, c = m.players[5], b = m.ball, at = (i, o) => Object.assign(m.players[i], { vx: 0, vz: 0 }, o);
  if (m.phase === 'ruck') {
    at(5, { act: { type: 'ptb', t: 0.35, dur: 0.9 } }); m.line = { team: 1, x: c.x + m.pitch.ten }; m.ruck = { x: c.x, z: c.z, team: 0 }; at(6, { x: c.x - 1.9, z: c.z, face: Math.PI / 2, act: null });
    at(n + 1, { x: c.x + 1.2, z: c.z, face: -Math.PI / 2 }); at(n + 2, { x: c.x + 2.2, z: c.z + 0.3, face: -Math.PI / 2 });
  } else if (m.phase === 'score') { m.scorers.push({ team: 0, by: 5, kind: 'try', pts: 4, minute: 12 }); at(5, { act: { type: 'celebrate', t: 0.9, dur: 4 }, vx: 5 }); }
  else if (m.phase === 'scrum') {
    const S = n > 9 ? [[0, 0.62], [0, 0], [0, -0.62], [1, 0.34], [1, -0.34], [2, 0]] : n > 7 ? [[0, 0.62], [0, 0], [0, -0.62]] : [[0, 0.31], [0, -0.31]];
    S.forEach(([row, z], j) => { for (const t of [0, 1]) { const d = t ? 1 : -1; at((t ? n : 0) + (n > 9 ? 7 : n > 7 ? 6 : 5) + j, { x: c.x + d * (0.72 + row * 0.95), z: c.z - 1 + z, face: (-d * Math.PI) / 2, act: { type: 'scrum', t: 1, dur: 3 } }); } });
    Object.assign(b, { owner: -1, held: false, x: c.x, z: c.z - 1, y: 0.13 }); at(5, { x: c.x - 5 });
  } else if (m.phase === 'set') { Object.assign(b, { owner: -1, held: false, x: 0, z: 0, y: 0.13 }); m.restart = { type: 'kickoff', team: 0, x: 0, z: 0, taker: 5 }; at(5, { x: -2, z: 0 }); }
  else if (Q.has('tackle')) {
    at(5, { act: { type: 'tackled', fall: Q.get('tackle') !== '0', t: 0, dur: 1.4 }, vx: 1.5 }); at(n + 5, { x: c.x + 0.62, z: c.z + 0.1, face: -Math.PI / 2, act: { type: q('by', 'tackle'), t: 0, dur: 1.2 } }); at(n + 6, { x: c.x + 0.05, z: c.z + 0.6, face: Math.PI, act: { type: 'tackle', t: 0, dur: 1.2 } });
  } else if (Q.has('bomb')) { Object.assign(b, { owner: -1, held: false, x: c.x + 8, y: 9, z: c.z - 3, vx: 8, vy: 1, vz: -2, kick: { by: 5, team: 0, kind: 'bomb', t: 1 } }); m.pred = [{ x: c.x + 18, y: 0.13, z: c.z - 5, t: 1.6 }]; }
  else if (Q.has('pass')) { Object.assign(b, { owner: -1, held: false, x: c.x - 1.5, y: 1.2, z: c.z + 4, vx: -2, vy: 1, vz: 14, pass: { by: 5 } }); at(5, { act: { type: 'pass', side: -1, hit: 0.15, t: 0.1, dur: 0.5 }, vx: 5 }); }
  return m;
}
function kick() {
  const m = fakeMatch(), P = m.pitch, k = { team: 0, taker: 5, kind: 'conversion', x: q('x', (m.ends * P.length) / 2 - m.ends * 24), z: q('z', 11), aim: q('aim', 0), power: q('power', 0), wind: 2, stage: q('stage', 'aim'), good: null, human: true };
  m.phase = 'goalkick'; m.goalKick = k; const gx = (m.ends * P.length) / 2, an = Math.atan2(-k.z, gx - k.x), c = m.players[5], ux = Math.cos(an), uz = Math.sin(an);
  Object.assign(c, { x: k.x - ux * 2.6 + uz * 1.4, z: k.z - uz * 2.6 - ux * 1.4, vx: 0, vz: 0, face: Math.PI / 2 - an }); c.face = Math.atan2(k.x - c.x, k.z - c.z);
  Object.assign(m.ball, { owner: -1, held: false, x: k.x, y: 0.13, z: k.z });
  m.players.forEach((p, i) => { if (i !== 5) Object.assign(p, { vx: 0, vz: 0, x: p.team ? gx + m.ends * 1.2 : k.x - m.ends * (6 + (i % 4)), z: p.team ? ((i % m.format) - m.format / 2) * 1.6 : -12 + i * 2.4, face: p.team ? (-m.ends * Math.PI) / 2 : (m.ends * Math.PI) / 2 }); });
  if (k.stage === 'fly') { const t = q('t', 0.9), d = Math.hypot(gx - k.x, k.z), v = d / 1.7; Object.assign(m.ball, { x: k.x + ux * v * t, z: k.z + uz * v * t, y: 0.3 + 12 * t - 4.9 * t * t, vx: ux * v, vz: uz * v, vy: 12 - 9.8 * t }); Object.assign(c, { x: k.x + ux, z: k.z + uz, act: { type: 'place', hit: 0.2, t: 0.4, dur: 1.2 } }); }
  return m;
}
function play(m) {
  const line = [0, 1].map((t) => Array.from({ length: m.format }, (_, i) => (t === 0 && i === 5 ? JOEY : man(i + t * 5, m.players[i].pos)))); m.players.forEach((p, i) => { p.height = line[p.team][i % m.format].height; });
  const v = new MatchView(r, { match: m, lineups: line, kits: KITS, teams: TEAMS, quality: q('quality', 'high') }); v.resize(innerWidth, innerHeight); globalThis.view = v; globalThis.match = m;
  if (Q.has('event')) v.onEvents([{ type: q('event', 'try'), team: 0, p: 5, on: 5, big: true, power: 1, good: true }]);
  const move = q('move', 1), steps = q('steps', scene === 'replay' ? 240 : 60);
  const tick = (dt) => {
    v.beforeStep(); m.tick++;
    if (m.phase === 'play' && move) for (const p of m.players) { p.x += p.vx * dt; p.z += p.vz * dt; if (m.rules === 'arcade' && p.i === 5) p.turbo -= dt * 0.2; }
    for (const p of m.players) if (p.act) p.act.t += dt * (Q.has('live') ? 1 : 1);
    if (m.ball.owner >= 0) { const c = m.players[m.ball.owner]; m.ball.x = c.x; m.ball.z = c.z; }
  };
  const real = r.render.bind(r); r.render = () => {}; for (let i = 0; i < steps; i++) { if (q('acts', 1) && m.players.some((p) => p.act) && i < steps - q('actsteps', 25)) { const s = m.players.map((p) => p.act); m.players.forEach((p) => { p.act = null; }); v.beforeStep(); v.draw(DT, 1); m.players.forEach((p, j) => { p.act = s[j]; }); } else { tick(DT); v.draw(DT, 1); } } // ?scene=replay: the last &secs= (3.2) of the run, at &speed= (0.45), &at= (0.5) through the replay
  if (scene === 'replay') { v.startReplay(q('secs', 3.2), q('speed', 0.45)); for (let i = 0; i < q('at', 0.5) * q('secs', 3.2) * 60 / q('speed', 0.45); i++) v.draw(DT, 1); }
  r.render = real;
  v.draw(0, 1); if (Q.has('live')) { let t0 = performance.now(), n = 0; const f = () => { v.draw(DT, 1); n++; say((n / ((performance.now() - t0) / 1000)).toFixed(1) + ' fps'); requestAnimationFrame(f); }; f(); }
  const i = r.info.render; say(`calls ${i.calls} tris ${i.triangles} crowd ${v.stadium.stats.crowd} man ${v.players.slice(0, 8).map((p) => p.mesh.mesh.geometry.index.count / 3)}`);
}

const scene = q('scene', Q.has('act') ? 'seq' : 'acts');
if (scene === 'field' || scene === 'replay') play(field());
else if (scene === 'goalkick') play(kick());
else if (scene === 'showroom') { const s = new Showroom(r); s.show(JOEY, KITS[0]); s.resize(innerWidth, innerHeight); s.close = q('close', 0); s.spin = q('spin', 0); const real = r.render; r.render = () => {}; for (let i = 0; i < 90; i++) { if (i === 89) r.render = real; s.draw(DT); } }
else {
  const s = studio(), cam = new T.PerspectiveCamera(q('fov', 26), innerWidth / innerHeight, 0.1, 300); s.add(cam);
  const kit = KITS[0], yaw = q('yaw', scene === 'heads' ? 0 : 0.9); let label = '';
  if (scene === 'acts') {
    const cols = 9; ACTS.forEach(([name, act, o], i) => { const c = i % cols, row = (i / cols) | 0; pose(s, i % 5 === 2 ? JOEY : man(i, i % 2 ? 'FW' : 'BK'), KITS[row & 1], (c - 4) * 1.75, 2 - row * 2.7, yaw, act, act ? (act.dur > 2 ? 1 : act.dur * q('q', 0.5)) : 0, o); label += name + (c === cols - 1 ? '\n' : ' | '); });
    cam.position.set(0, 7.6, 17); cam.lookAt(0, 0.6, -0.6);
  } else if (scene === 'seq') {
    const e = ACTS.find((x) => x[0] === Q.get('act')) ?? ACTS.find((x) => x[1]?.type === Q.get('act')), act = e[1] && { ...e[1] }; if (act) { for (const k of ['side', 'power', 'dur', 'hit']) if (Q.has(k)) act[k] = +Q.get(k); if (Q.has('kind')) act.kind = Q.get('kind'); if (Q.has('style')) act.style = Q.get('style'); }
    const N = q('n', 8); for (let i = 0; i < N; i++) { const t = act ? (act.dur * i) / (N - 1) : i * 0.09, an = pose(s, Q.has('star') ? JOEY : man(1, Q.has('big') ? 'FW' : 'BK'), kit, (i - (N - 1) / 2) * 1.6, 0, yaw, act, t, { ...e[2], seed: q('seed', 0.2) + (act ? 0 : i * 0.12), left: Q.has('left') }); label += (act ? t.toFixed(2) : '-') + ' '; void an; }
    cam.fov = q('fov', 15); cam.updateProjectionMatrix(); cam.position.set(0, 2.6, 15); cam.lookAt(0, 0.85, 0);
  } else if (scene === 'kits') {
    ['plain', 'hoops', 'stripes', 'half', 'sash', 'vee', 'band'].forEach((p, i) => { for (const b of [0, 1]) pose(s, man(i, i % 2 ? 'FW' : 'BK'), { ...KITS[0], pattern: p, ...(i % 2 ? { shirt: '#7a0c2e', shirt2: '#f2c200', sleeves: '#7a0c2e', number: '#ffffff', shorts: '#7a0c2e', socks: '#7a0c2e' } : {}) }, (i - 3) * 1.15, b ? 0 : -2.2, b ? 0.15 : Math.PI + 0.1, null, 0, { seed: i * 0.1 }); });
    cam.position.set(0, 3.2, 9.6); cam.lookAt(0, 0.95, -0.7);
  } else if (scene === 'heads') {
    const turn = [0, 0.7, -0.7, 1.45, 2.5, 3.14]; turn.forEach((t, i) => pose(s, JOEY, kit, (i - 2.5) * 0.42, 0, t, null, 0, {})); STYLE.slice(0, 6).forEach((st, i) => pose(s, { ...man(i), height: 180, look: { ...man(i).look, style: st } }, kit, (i - 2.5) * 0.42, -0.9, 0.4, null, 0, {}));
    cam.position.set(0, 1.95, 3.4); cam.lookAt(0, 1.62, 0);
  }
  if (Q.has('cx')) { cam.position.set(q('cx', 0), q('cy', 1.5), q('cz', 5)); cam.lookAt(q('tx', 0), q('ty', 1), 0); }
  r.render(s, cam); say(label);
}
document.title = 'done';

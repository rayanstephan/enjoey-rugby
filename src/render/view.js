// Draws a match. It only reads the match state; it never changes it.
import * as T from '../../vendor/three.js';
import { makePlayerMesh } from './body.js';
import { Animator } from './anim.js';
import { makeStadium, makeSky } from './stadium.js';
import { makeBall, makeTee, BALL_LEN, TEE_H } from './ball.js';
import { makeFx, makeRain } from './fx.js';
import { LampShadows } from './lamp-shadows.js';
import { Film } from './film.js';
import { CometShow } from './comet.js';
import { MarsShow } from './mars.js';
import { PowerShow } from './powers.js';
import { PAL, SWIM, makeBeach } from './beach.js';

import { BALL } from '../sim/movement.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k, dt) => 1 - Math.exp(-dt * k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const REST = 0.13;            // height of the ball's centre in the match state when it lies on the grass (sim BALL_R)
export const AIM_ANGLE = 0.32; // radians off the middle of the posts at goalKick.aim = 1 (sim GOAL.spread)
const REC = 360, ACT_KEYS = ['type', 't', 'dur', 'kind', 'side', 'hit', 'power', 'fall', 'high', 'big', 'style', 'made', 'ptb', 'lock', 'on', 'back', 'second']; // replay: 6 s at 60 steps a second
const copyAct = (a, d) => { for (const k of ACT_KEYS) d[k] = a[k]; return d; };

// How far his knees give, 0 to 1: braking or planting for a cut, shuffling square to the play, about to hit or be hit.
const low = (p, speed) => (p.plant > 0 || (p.act?.type === 'step' && p.act.kind !== 'fend' && p.act.kind !== 'dummy') || ((p.act?.type === 'tackled' || ((p.act?.type === 'tackle' || p.act?.type === 'hit') && p.act.made)) && p.act.t < 0.5) ? 1 : p.state === 'ShuffleBackpedal' ? 0.5 : p.state === 'TackleShoot' ? 0.75 : p.state === 'RetreatTenMetres' ? 0.25 : p.guard > 0 ? 0.45 : speed < (p.was ?? 0) - 0.12 && speed > 2 ? 0.6 : 0);
const _fly = { type: 'tackled', t: 0, dur: 9, big: true, fall: true, lock: true }; // how a blasted player tumbles
const _c1 = new T.Vector3(), _c2 = new T.Vector3(), _L = { at: new T.Vector3(), n: new T.Vector3() }, _R = { at: new T.Vector3(), n: new T.Vector3() };
export class MatchView {
  constructor(renderer, { match, lineups, kits, teams, quality, real = null }) {
    this.r = renderer; this.m = match; this.quality = quality; this.kits = kits; this.lineups = lineups;
    this.film = quality === 'low' ? null : new Film(renderer); // the television picture (film.js); never on a low-quality device
    if (this.film && match.rules === 'arcade') this.film.mat.uniforms.vivid.value = 1; // arcade colours are brighter, as on television
    const s = (this.scene = new T.Scene()), P = match.pitch, rain = match.weather === 'rain';
    this.cam = new T.PerspectiveCamera(30, 1, 0.5, 400);
    this.beach = match.drill?.kind === 'beach' ? makeBeach(renderer, quality) : null; // the Beach Drill
    const { sky, map } = this.beach ? { sky: this.beach.dome, map: this.beach.map } : makeSky(renderer); s.add(sky); this.sky = sky; s.environment = map; s.environmentIntensity = 0.8; this.env = map;
    s.fog = this.beach ? new T.Fog('#c3e1ec', 130, 900) : new T.Fog('#1c2a44', rain ? 45 : 70, rain ? 180 : 230); if (this.beach) { this.cam.far = 1200; this.cam.near = 0.3; }
    s.add(new T.HemisphereLight('#cfe0ff', '#3c5a2c', rain ? 1.3 : 1.15));
    const sun = (this.sun = new T.DirectionalLight('#fff6e6', rain ? 2.4 : 3.1)); sun.castShadow = true;
    const area = P.n > 9 ? 27 : 24; Object.assign(sun.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 2, far: 100 }); // the line stretches away from the camera, so cover plenty of depth
    sun.shadow.mapSize.setScalar(quality === 'low' ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; s.add(sun, sun.target);
    const rim = new T.DirectionalLight('#bcd4ff', 1.1); rim.position.set(-20, 24, -30); s.add(rim);
    this.stadium = this.beach ?? makeStadium(P, teams[0], teams[1], quality, { rain }); s.add(this.stadium.group);

    this.players = match.players.map((p, i) => {
      const swim = this.beach && (i === match.drill.who ? SWIM : i === match.drill.foe ? PAL : null), info = swim === PAL ? { ...lineups[p.team][i % match.format], name: 'Friend', height: 170 } : lineups[p.team][i % match.format], mesh = (real?.make ?? makePlayerMesh)(info, swim || kits[p.team], { detail: info.star ? 1024 : 512, lite: quality === 'low' && !info.star });
      s.add(mesh.group);
      return { mesh, anim: new (real?.Player ?? Animator)(mesh, (i * 0.37) % 1), prev: { x: p.x, z: p.z, face: p.face }, info, turbo: p.turbo ?? 1, burn: 0, fast: 0 };
    });
    this.lamps = quality === 'low' ? null : new LampShadows(s, this.players.length); // the faint shadows of the other floodlights (not on slow devices)
    this.ball = makeBall(); this.tee = makeTee(); s.add(this.ball, this.tee); this.prevBall = { x: match.ball.x, y: match.ball.y, z: match.ball.z };
    this.carrier = -2; this.slip = new T.Vector3(); this.slipQ = new T.Quaternion(); this.had = 9; this.course = new T.Vector3(1, 0, 0); // slip: from where a man met the ball to where he carries it; course: the way it last rolled
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.6, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); this.under = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: '#000', transparent: true, depthWrite: false })); this.under.renderOrder = 1; s.add(this.under); }
    this.fx = makeFx(quality); s.add(this.fx.mesh); if (rain) { this.rain = makeRain(quality); s.add(this.rain.mesh); }

    // Markers: a ring under the player you are steering with a spinning cone above, where a high ball will land,
    // the line the defence must retire to, and the aim for a kick at goal.
    const flat = (geo, c, o) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false })); m.position.y = 0.025; m.visible = false; m.renderOrder = 1; s.add(m); return m; };
    const ring = (a, b, c) => flat(new T.RingGeometry(a, b, 40).rotateX(-Math.PI / 2), c, 0.9);
    this.rings = match.controllers.map((_, i) => ring(0.46, 0.59, ['#ffd23c', '#4cc9ff', '#ff6bd0', '#7dff6b'][i % 4]));
    this.tri = new T.Mesh(new T.ConeGeometry(0.16, 0.26, 4).rotateX(Math.PI), new T.MeshBasicMaterial({ color: '#ffd23c', toneMapped: false })); s.add(this.tri);
    this.drop = ring(0.55, 0.7, '#ffffff'); this.dot = ring(0.1, 0.2, '#ffffff');
    this.line = flat(new T.PlaneGeometry(0.16, P.width).rotateX(-Math.PI / 2), '#ffe27a', 0.42);
    const arrow = new T.Shape([[-0.09, 0], [0.09, 0], [0.14, 0.8], [0.34, 0.8], [0, 1], [-0.34, 0.8], [-0.14, 0.8]].map(([x, y]) => new T.Vector2(x, y))); // points along +z once laid flat
    this.arrow = flat(new T.ShapeGeometry(arrow).rotateX(Math.PI / 2), '#ffd23c', 0.85); this.arrow.material.side = T.DoubleSide;
    this.mark = new T.Mesh(new T.ConeGeometry(0.42, 0.75, 4).rotateX(Math.PI), new T.MeshBasicMaterial({ color: '#ffd23c', toneMapped: false })); this.mark.visible = false; s.add(this.mark);

    this.focus = new T.Vector3(); this.cut = -1; this.joy = 0.15; this.shake = 0; this.zoom = 1; this.tilt = 0; this.kicking = false; this.near = 1; this.hit = null; this.party = 0;
    this.frustum = new T.Frustum(); this.sphere = new T.Sphere(new T.Vector3(), 2.4);
    // Replay: the last REC simulation steps as drawn, written in place by record(); markers hidden while it runs.
    const NP = match.players.length; this.rc = { i: 0, n: 0 }; this.frames = Array.from({ length: REC }, () => ({ v: new Float64Array(NP * 15), b: new Float64Array(7), ph: '', own: -1, act: new Array(NP).fill(null), buf: Array.from({ length: NP }, () => ({})) }));
    this.comet = match.ridiculous ? new CometShow(this) : null; this.mars = this.comet ? new MarsShow(this, this.comet) : null; // Ridiculous Mode
    this.powers = this.comet ? new PowerShow(this, (info, kit, i) => { const mesh = (real?.make ?? makePlayerMesh)(info, kit, { detail: 512, lite: true }); return { mesh, anim: new (real?.Player ?? Animator)(mesh, (i * 0.37) % 1) }; }) : null;
    this.replaying = false; this.rp = null; this.snap = false; this.marks = [...this.rings, this.tri, this.drop, this.dot, this.line, this.arrow, this.mark];
  }

  dir(team) { return (team === 0 ? 1 : -1) * this.m.ends; }

  // Which way is up on the screen, across the field: [x, z]. The stick is turned to match, so pushing it up always runs up the screen.
  up2() { if (this.beach) return [0, -1]; const m = this.m, d = this.dir(this.mine ?? 0); if (m.phase === 'goalkick' || (this.look ?? 'side') === 'side' || (this.look === 'top' && this.w > this.h)) return [0, -1]; return [d, 0]; }
  steer(i) { const [ux, uz] = this.up2(); if (uz === -1 || (!i.x && !i.z)) return i; const { x, z } = i; return { ...i, x: -uz * x - ux * z, z: ux * x - uz * z }; }
  sideNames() { const [ux] = this.up2(); return ux ? (ux > 0 ? ['To the left', 'To the right'] : ['To the right', 'To the left']) : ['To the top', 'To the bottom']; }

  resize(w, h) {
    this.cam.aspect = w / h; this.w = w; this.h = h;
    // Show a steady width of field. Play is a line across it, which runs away from the camera, so the view is higher
    // than a soccer one. A phone held upright gets a taller lens, not tiny players.
    const n = this.m.pitch.n, want = (n > 9 ? 38 : n > 7 ? 33 : 28) * (Math.min(w, h) < 500 ? 0.84 : 1), // closer on a phone, so players are not tiny
      up = clamp((this.cam.aspect - 0.45) / 0.75, 0, 1);
    // A long lens from high back, as on television (ComPete's side camera): the stands fill the top of the picture.
    this.fov = lerp(24, 30, up); this.up = lerp(0.36, 0.46, up); this.tall = 1 - up;
    this.dist = clamp((want * lerp(0.52, 1, up)) / 2 / (Math.tan((this.fov * Math.PI) / 360) * this.cam.aspect), 17, 70);
    this.lens(this.fov);
  }
  lens(f) { if (Math.abs(this.cam.fov - f) > 0.02 || this.lensW !== this.w) { this.cam.fov = f; this.lensW = this.w; } this.cam.updateProjectionMatrix(); this.fx.scale((this.h * this.r.getPixelRatio()) / (2 * Math.tan((f * Math.PI) / 360))); }

  // Whose hands the ball is in. The man who puts it down for a try has it under his hands until he gets up, though the match has let go of it.
  holder() { const b = this.m.ball; if (b.owner >= 0) return b.owner; const p = b.last >= 0 ? this.m.players[b.last] : null; return p?.act?.type === 'ground' ? b.last : -1; }
  // Remember where everything was before a simulation step, to glide between steps.
  beforeStep() {
    if (!this.replaying) this.record();
    const M = this.m.players; for (let i = 0; i < M.length; i++) { const p = M[i], q = this.players[i].prev; q.x = p.x; q.z = p.z; q.face = p.face; }
    const b = this.m.ball, q = this.prevBall; q.x = b.x; q.y = b.y; q.z = b.z;
  }

  onEvents(ev) {
    this.tape?.note(ev); this.mars?.onEvents(ev); // tape.js, for replays
    const cheer = (j) => { this.joy = Math.max(this.joy, j); }, jolt = (s) => { this.shake = Math.max(this.shake, s); };
    for (const e of ev) {
      const at = this.m.players[e.on ?? e.p];
      if (e.type === 'splash') { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3, s = Math.random() * 1.6; this.fx.emit(e.x + Math.cos(a) * 0.2, -0.1, e.z + Math.sin(a) * 0.2, Math.cos(a) * s, 2.5 + Math.random() * 3, Math.sin(a) * s, 0.6 + Math.random() * 0.3, 0.16, 0.5, '#ffffff', 0.7, 0.2, -9, 0.6); } continue; }
      if (e.type === 'quake') { this.powers?.quake(e, this.comet.hole); cheer(0.8); continue; }
      if (e.type === 'bonk' && at) { this.fx.dust(at.x, at.z, 6); jolt(0.12); continue; }
      if (e.type === 'impact') { this.comet?.hit(e); cheer(1); continue; }
      if (e.type === 'try') { cheer(1); jolt(0.22); this.party = this.m.rules === 'arcade' ? 3 : 0; this.colors = [this.kits[e.team].shirt, this.kits[e.team].shirt2, '#ffd23c', '#ffffff']; }
      else if (e.type === 'goal') { if (e.good) cheer(e.kind === 'field' ? 1 : 0.8); }
      else if (e.type === 'tackle' && e.big) { jolt(0.16); cheer(0.55); if (at) this.fx.dust(at.x, at.z, this.m.rules === 'arcade' ? 16 : 7); }
      else if (e.type === 'post') { jolt(0.1); cheer(0.6); this.hit = { side: Math.sign(this.m.ball.x) || 1, age: 0 }; }
      else if (e.type === 'kick') { if (e.power > 0.7) jolt(0.04); }
      else if (e.type === 'bounce') { if (e.power > 0.35) this.fx.dust(this.m.ball.x, this.m.ball.z, 2); }
      else if (e.type === 'linebreak' || e.type === 'intercept') cheer(0.75);
      else if (e.type === 'break' || e.type === 'knockon' || e.type === 'heldup') cheer(0.5);
      else if (e.type === 'fire') cheer(0.9);
    }
  }

  // a: how far we are between the last two simulation steps, 0..1
  draw(dt, a) {
    if (this.tape?.playing) return this.tape.draw();
    if (this.replaying) return this.drawReplay(dt);
    const m = this.m, b = m.ball, P = m.pitch, jump = m.cut !== this.cut || this.snap; this.cut = m.cut; this.snap = false;
    const pb = this.prevBall, leap = jump || Math.abs(b.x - pb.x) + Math.abs(b.z - pb.z) > 4, bx = leap ? b.x : lerp(pb.x, b.x, a), by = leap ? b.y : lerp(pb.y, b.y, a), bz = leap ? b.z : lerp(pb.z, b.z, a);
    { const o = b.boom && m.players[b.boom.by]; if (o) this.moveCamera(dt, lerp(bx, o.x, 0.7), 1, lerp(bz, o.z, 0.7), jump); else this.moveCamera(dt, bx, by, bz, jump); } this.comet?.shot(dt, bx, by, bz); this.mars?.shot(dt); if (this.free) this.free.place(this); // freecam.js, while paused
    this.turnOf = ((this.turnOf ?? 0) + 1) % 3;
    this.cam.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(_M.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));

    const active = m.phase === 'play' || m.phase === 'ruck', withBall = b.owner >= 0 ? m.players[b.owner].team : -1, arcade = m.rules === 'arcade', flash = dt > 0;
    const own = this.holder();
    for (let i = 0; i < m.players.length; i++) {
      const p = m.players[i], v = this.players[i], q = v.prev, g = v.mesh.group;
      const far = jump || Math.hypot(p.x - q.x, p.z - q.z) > 1.5, x = far ? p.x : lerp(q.x, p.x, a), z = far ? p.z : lerp(q.z, p.z, a), face = far ? p.face : q.face + wrap(p.face - q.face) * a;
      g.position.set(x, 0, z); g.rotation.y = face; if (this.comet) { const o = p.act?.type === 'blasted' ? CometShow.fly(p.act.t) : null; if (!o && v.gone) { this.comet.twinkle(v.gone.x, v.gone.y, v.gone.z); v.gone = null; } if (o) { g.position.y = o.y; v.gone = { x, y: o.y, z }; } g.rotation.x = o?.turn ?? 0; g.rotation.z = 0; }
      if (this.beach && i === m.drill.foe) g.position.y = this.beach.depth(v.mesh.scale ?? 1);
      const stunt = this.mars?.carry(i, p.act, g, x, z, face, p.size ?? 1); // away to Mars, or a flying try: the act to draw instead
      this.sphere.center.set(g.position.x, 1 + g.position.y, g.position.z); g.visible = (!(p.bin > 0) || !!p.ko) && (!m.mars || m.mars.t > 0.6 || i === m.mars.on || i === m.mars.by) /* the hit: only the two of them */ && this.frustum.intersectsSphere(this.sphere);
      // Out of the picture a player moves every third time, so that a replay's camera can turn to him.
      const holds = own === i; let step = dt; if (g.visible || holds) v.owed = 0; else { v.owed = (v.owed ?? 0) + dt; if (!this.tape || !dt || (i + this.turnOf) % 3) continue; step = v.owed; v.owed = 0; }
      const sn = Math.sin(face), cs = Math.cos(face), speed = Math.hypot(p.vx, p.vz);
      _s.speed = speed; _s.forward = p.vx * sn + p.vz * cs; _s.side = p.vx * cs - p.vz * sn; _s.lean = p.lean ?? 0; _s.act = p.act?.type === 'blasted' ? Object.assign(_fly, { t: 0.5 + p.act.t }) : stunt === undefined ? p.act : stunt; if (this.beach && i === m.drill.foe && p.act?.type === 'catch') _s.act = null; if (stunt === null) { _s.speed = _s.forward = p.vx || p.vz ? 6.5 : 0; _s.side = 0; } _s.carrying = holds; _s.stamina = p.stamina; _s.left = p.left;
      _s.guard = active && withBall >= 0 && withBall !== p.team ? 1 : 0; _s.lookAt = wrap(Math.atan2(bx - x, bz - z) - face); _s.top = this.look === 'top'; _s.torso = p.torso ?? 0; _s.look = p.look ?? 0; _s.low = stunt === null && _s.speed === 0 ? 1 : low(p, speed); _s.state = p.state; if (holds) _s.lookAt = 0; _s.idle = !active && !p.act && speed < 0.3;
      if (holds && !p.act && v.anim.tuck < 0.2 && Math.abs(sn) > 0.4) v.anim.arm = sn > 0 ? -1 : 1; // carry it on the camera's side
      v.anim.update(step, _s);
      if (arcade && flash) { // a streak while the turbo meter is draining (the runner and people's players only), flames for a runner whose side is on fire
        if (p.turbo != null) { v.fast = p.turbo < v.turbo - 1e-4 && speed > 4 ? 0.12 : v.fast - dt; v.turbo = p.turbo; }
        if (v.fast > 0 && (holds || m.steered?.[i])) { this.fx.streak(x - sn * 0.3, 0.35, z - cs * 0.3, this.kits[p.team].shirt); this.fx.streak(x - sn * 0.3, 1.05, z - cs * 0.3, '#9fd8ff'); }
        if (holds && m.fire === p.team && active) { this.fx.flame(x - sn * 0.12, 0.35 + Math.random() * 1.1, z - cs * 0.12, 1, p.vx, p.vz); if (this.quality !== 'low') this.fx.flame(x - sn * 0.1, 0.2 + Math.random() * 0.5, z - cs * 0.1, 0.8, p.vx, p.vz); }
      }
    }
    this.contact(dt, (i) => m.players[i].act); this.awaiting(dt, bx, by, bz); this.beach?.wade(this, dt);
    this.lamps?.update(this.players);
    this.placeBall(dt, bx, by, bz, jump);
    if (arcade && flash && m.fire >= 0 && active && (withBall < 0 ? b.lastTeam : withBall) === m.fire) { const q = this.ball.position; this.fx.flame(q.x, q.y, q.z, 0.75, b.owner < 0 ? b.vx : 0, b.owner < 0 ? b.vz : 0); }
    if (this.party > 0 && flash && m.phase === 'score') { this.party -= dt; this.fx.confetti(this.focus.x, this.focus.z, this.colors, this.quality === 'low' ? 1 : 3); }
    this.markers(dt, by); if (this.beach) this.beachMarks(dt); if (this.free || m.mars) for (const q of this.marks) q.visible = false;

    this.joy = lerp(this.joy, m.phase === 'score' ? 1 : m.phase === 'goalkick' ? 0.2 : Math.abs(b.x) > P.length * 0.3 && m.phase === 'play' ? 0.3 : 0.12, Math.min(1, dt * 0.8));
    if (this.hit && (this.hit.age += dt) > 2) this.hit = null;
    this.stadium.near.visible = !!this.free || !!this.comet?.above || !!this.mars?.above || this.kicking || (this.look === 'behind' && this.up2()[0] !== 0); this.stadium.update(dt, this.joy, this.hit);
    this.comet?.update(dt); if (this.mars) { this.powers.update(dt); this.mars.update(dt); this.mars.stunned((i) => m.players[i].ko); } this.fx.update(dt); this.rain?.update(dt, this.kicking ? this.cam.position.x : this.focus.x, this.kicking ? this.cam.position.z : this.focus.z + 8);
    this.show(dt, jump); this.tape?.record(dt, jump);
  }
  // The player next to a free camera gets the detailed model.
  star(i) { if (this.close === i) return; this.players[this.close]?.mesh.closeUp?.(false); this.close = i; this.players[i]?.mesh.closeUp?.(true, this.quality !== 'low'); }

  // The picture goes to the screen through the television picture (film.js) while the frames keep up. As ComPete does, it is
  // switched off for good on a device that cannot hold 40 frames a second over its first 240 (main.js is not ours to change).
  show(dt, cut) {
    const f = this.film;
    if (f?.on && dt > 0) { const s = (this.slow ??= { n: 0, t: 0 }); if (s.n < 240) { s.n++; s.t += dt; if (s.n === 240 && s.t / 240 > 1 / 40) { f.on = false; this.r.film = false; } } }
    if (this.mars?.away) return this.mars.hidden(() => { if (f) f.render(this.scene, this.cam, dt, true); else this.r.render(this.scene, this.cam); }); // on his way to Mars
    const far = this.comet?.away; if (far) { if (f) f.render(far.scene, far.cam, dt, true); else this.r.render(far.scene, far.cam); return; } // the comet bomb is on its way round the Earth
    if (f) f.render(this.scene, this.cam, dt, cut); else this.r.render(this.scene, this.cam);
  }

  // Replay (SPEC 7.3). record() keeps one frame per simulation step in a preallocated slot. startReplay() plays back the
  // last `seconds` of them at `speed`; drawReplay() reads only those frames, not the live match.
  record() {
    const m = this.m, rc = this.rc, F = this.frames[rc.i], M = m.players, b = m.ball, B = this.ball, v = F.v, own = this.holder(), live = m.phase === 'play' || m.phase === 'ruck', wb = b.owner >= 0 ? M[b.owner].team : -1;
    for (let i = 0; i < M.length; i++) {
      const p = M[i], o = i * 15, sn = Math.sin(p.face), cs = Math.cos(p.face);
      v[o] = p.x; v[o + 1] = p.z; v[o + 2] = p.face; v[o + 3] = Math.hypot(p.vx, p.vz); v[o + 4] = p.vx * sn + p.vz * cs; v[o + 5] = p.vx * cs - p.vz * sn;
      v[o + 6] = p.lean ?? 0; v[o + 7] = p.stamina; v[o + 8] = own === i ? 1 : 0; v[o + 9] = p.bin > 0 && !p.ko ? 1 : 0; v[o + 10] = p.left ? 1 : 0; v[o + 12] = p.torso ?? 0; v[o + 13] = p.look ?? 0; v[o + 14] = low(p, v[o + 3]); v[o + 11] = live && wb >= 0 && wb !== p.team ? 1 : 0;
      F.act[i] = p.act ? copyAct(p.act, F.buf[i]) : null;
    }
    const q = F.b; q[0] = B.position.x; q[1] = B.position.y; q[2] = B.position.z; q[3] = B.quaternion.x; q[4] = B.quaternion.y; q[5] = B.quaternion.z; q[6] = B.quaternion.w;
    F.ph = m.phase; F.own = own; rc.i = (rc.i + 1) % REC; rc.n = Math.min(rc.n + 1, REC);
  }
  startReplay(seconds = 3.2, speed = 0.45) {
    const rc = this.rc; if (rc.n < 60 || seconds <= 0) return false; // about a second is the least worth showing
    const n = Math.min(rc.n, Math.round(seconds * 60));
    this.rp = { w: (rc.i - n + REC) % REC, n, t: 0, speed, cut: true }; this.replaying = true; return true;
  }
  stopReplay() { this.replaying = false; this.snap = true; }
  drawReplay(dt) {
    const R = this.rp, FR = this.frames, NP = this.players.length;
    R.t += dt * R.speed;
    if (R.t >= R.n / 60) { this.replaying = false; this.snap = true; return this.draw(dt, 1); } // the cut back to live play
    const pos = clamp(R.t * 60, 0, R.n - 1), i0 = Math.floor(pos), f = pos - i0, A = FR[(R.w + i0) % REC], N = FR[(R.w + Math.min(i0 + 1, R.n - 1)) % REC];
    const va = A.v, vb = N.v, ba = A.b, bb = N.b, bx = lerp(ba[0], bb[0], f), by = lerp(ba[1], bb[1], f), bz = lerp(ba[2], bb[2], f), active = A.ph === 'play' || A.ph === 'ruck';
    // A closer, lower camera on the ball: a cut to it at the start, then it follows.
    const k = R.cut ? 1 : ease(6, dt), d = this.dist * 0.6, up = lerp(this.up, 0.3, 0.6); R.cut = false;
    this.focus.x += (bx - this.focus.x) * k; this.focus.z += (bz - this.focus.z) * k; this.lens(this.fov);
    this.cam.position.set(this.focus.x, d * Math.sin(up) + 0.8, this.focus.z + d * Math.cos(up)); this.cam.lookAt(this.focus.x, 0.9 + by * 0.4, this.focus.z); this.light(this.focus.x, this.focus.z - 6);
    this.cam.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(_M.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
    for (let i = 0; i < NP; i++) {
      const v = this.players[i], g = v.mesh.group, o = i * 15;
      const x = lerp(va[o], vb[o], f), z = lerp(va[o + 1], vb[o + 1], f), face = va[o + 2] + wrap(vb[o + 2] - va[o + 2]) * f, sn = Math.sin(face);
      g.position.set(x, 0, z); g.rotation.set(0, face, 0); const stunt = this.mars?.carry(i, A.act[i], g, x, z, face, this.m.players[i].size ?? 1);
      this.sphere.center.set(x, 1 + g.position.y, z); g.visible = !va[o + 9] && this.frustum.intersectsSphere(this.sphere);
      const holds = va[o + 8] > 0.5; if (!g.visible && !holds) continue;
      let act = A.act[i]; const next = N.act[i];
      if (act && next && next.type === act.type && Math.abs(next.t - act.t) < 0.2) { act = copyAct(act, _ra); act.t = lerp(act.t, next.t, f); }
      const speed = lerp(va[o + 3], vb[o + 3], f);
      if (holds && !act && v.anim.tuck < 0.2 && Math.abs(sn) > 0.4) v.anim.arm = sn > 0 ? -1 : 1;
      _s.speed = speed; _s.forward = lerp(va[o + 4], vb[o + 4], f); _s.side = lerp(va[o + 5], vb[o + 5], f); _s.lean = lerp(va[o + 6], vb[o + 6], f); _s.act = stunt === undefined ? act : stunt; if (stunt === null) _s.speed = _s.forward = 6.5; _s.carrying = holds;
      _s.torso = va[o + 12]; _s.look = va[o + 13]; _s.low = va[o + 14]; _s.stamina = va[o + 7]; _s.left = !!va[o + 10]; _s.guard = va[o + 11]; _s.lookAt = holds ? 0 : wrap(Math.atan2(bx - x, bz - z) - face); _s.idle = !active && !act && speed < 0.3;
      v.anim.update(dt * R.speed, _s); // the poses run at the replay's speed
    }
    this.contact(dt * R.speed, (i) => A.act[i]);
    const own = f < 0.5 ? A.own : N.own, size = this.kicking ? 1 : 1.18, B = this.ball;
    B.scale.setScalar(size);
    if (own >= 0) { const turn = this.players[own].anim.socket(_p, _d, B.lift() * size); B.aim(_d, turn, 1); B.position.copy(_p); } // in the hands, as live
    else { const q = f < 0.5 ? ba : bb; B.position.set(bx, by, bz); B.quaternion.set(q[3], q[4], q[5], q[6]); }
    for (const mk of this.marks) mk.visible = false; this.under.position.set(B.position.x, 0.02, B.position.z); this.under.visible = own < 0; { const S = BALL.shadow, hi = Math.min(Math.max(0, B.position.y - 0.1), S.gone); this.under.scale.setScalar(S.size + S.grow * hi); this.under.material.opacity = S.dark * Math.max(0.12, 1 - hi / S.gone); }
    this.stadium.update(dt, this.joy, this.hit); this.fx.update(dt); this.rain?.update(dt, this.focus.x, this.focus.z + 8);
    this.show(dt, false);
  }

  // The man a pass or a kick is coming to reaches for it.
  awaiting(dt, bx, by, bz) {
    const b = this.m.ball, live = this.m.phase === 'play' || this.m.phase === 'set', who = live && b.owner < 0 ? b.target : -1;
    for (let i = 0; i < this.players.length; i++) {
      const v = this.players[i]; if (!v.anim.await || !v.mesh.group.visible) continue; const on = i === who && !v.anim.busy; if (!on && !(v.anim.out > 0.02)) continue; if (b.owner === i) continue;
      const g = v.mesh.group.position, d = Math.hypot(bx - g.x, by - 1.25, bz - g.z), sp = Math.hypot(b.vx, b.vy, b.vz) || 1, near = on ? clamp(1.25 - d / sp / 0.5, 0, 1) : 0; v.anim.await(dt, near > 0 ? _c1.set(bx, by, bz) : null, near);
    }
  }

  // Hands on people: a tackler's arms round the runner (his legs, for a dive), and a scrum bound together.
  contact(dt, actOf) {
    const PL = this.players; if (!PL[0].anim.clasp) return;
    for (let i = 0; i < PL.length; i++) {
      const v = PL[i], a = actOf(i); if (!v.mesh.group.visible) continue;
      if (a?.made && a.on >= 0 && PL[a.on]) {
        const T_ = PL[a.on].mesh.bones, big = PL[a.on].mesh.scale / v.mesh.scale, low = a.type === 'dive' || big > 1.45, c = (low ? T_.shinL : T_.spine).getWorldPosition(_c1); if (low) c.add(T_.shinR.getWorldPosition(_c2)).multiplyScalar(0.5);
        const me = v.mesh.bones.chest.getWorldPosition(_c2), dx = c.x - me.x, dz = c.z - me.z, D = Math.hypot(dx, dz) || 1, ux = dx / D, uz = dz / D, r = (low ? 0.13 : 0.19) * clamp(big, 0.8, 1.8);
        v.anim.over = clamp(1.25 - D, 0, 1);
        for (const [P, s] of [[_L, 1], [_R, -1]]) { P.at.set(c.x + ux * 0.07 + uz * r * s, c.y + (low ? 0.05 : s * 0.06), c.z + uz * 0.07 - ux * r * s); P.n.set(-uz * s, 0, ux * s); }
        v.anim.clasp(dt, _L, _R, D < 1.15 && a.t < 1.7);
      } else if (a?.type === 'scrum') {
        // Left and right: the nearest man of the pack on that side, else the hips of the man in front.
        const g = v.mesh.group.position, f = v.mesh.group.rotation.y, sn = Math.sin(f), cs = Math.cos(f), team = Math.floor(i / this.m.format); let L = null, R = null, F = null, bl = 1.1, br = 1.1, bf = 1.7;
        for (let j = 0; j < PL.length; j++) if (j !== i && Math.floor(j / this.m.format) === team && actOf(j)?.type === 'scrum') { const q = PL[j].mesh.group.position, x = (q.x - g.x) * cs - (q.z - g.z) * sn, z = (q.x - g.x) * sn + (q.z - g.z) * cs; if (Math.abs(z) < 0.4) { if (x > 0 && x < bl) { bl = x; L = PL[j]; } if (x < 0 && -x < br) { br = -x; R = PL[j]; } } else if (z > 0 && z < bf && Math.abs(x) < 0.8) { bf = z; F = PL[j]; } }
        for (const [P, s, o] of [[_L, 1, L], [_R, -1, R]]) {
          if (o) { o.mesh.bones.chest.getWorldPosition(P.at); P.at.x -= sn * 0.02 + cs * 0.05 * s; P.at.z -= cs * 0.02 - sn * 0.05 * s; P.at.y += 0.17; P.n.set(0, -1, 0); } // over his back
          else if (F) { F.mesh.bones.hips.getWorldPosition(P.at); P.at.x += cs * 0.17 * s; P.at.z -= sn * 0.17 * s; P.n.set(-cs * s, 0, sn * s); }
          else { v.mesh.bones.chest.getWorldPosition(P.at); P.at.x += sn * 0.42 + cs * 0.3 * s; P.at.z += cs * 0.42 - sn * 0.3 * s; P.at.y += 0.02; P.n.set(0, -1, 0); } // the front row's free arm: on the other prop
        }
        v.anim.clasp(dt, _L, _R, true);
      } else { if (v.anim.over) v.anim.over = 0; v.anim.clasp(dt, null, null, false); }
    }
  }

  // The ball: in somebody's hands, on a tee, spiralling from a pass, tumbling from a kick or rolling about.
  placeBall(dt, bx, by, bz, jump) {
    const m = this.m, b = m.ball, B = this.ball, k = m.goalKick, own = this.holder(), speed = Math.hypot(b.vx, b.vy, b.vz), size = this.kicking ? 1 : 1.18 * (this.look === 'top' ? 1.12 + Math.min(by, 14) * 0.035 : 1); // a little large from afar, so the eye can follow it
    B.scale.setScalar(size); const lift = B.lift() * size, tee = own < 0 && ((m.phase === 'goalkick' && k && (k.stage === 'aim' || k.stage === 'run')) || (m.phase === 'set' && m.restart?.type === 'kickoff' && speed < 0.05));
    if (tee) { this.tee.visible = true; this.tee.position.set(bx, 0, bz); } else if (m.phase !== 'goalkick' && !(m.phase === 'play' && this.tee.visible && Math.abs(bx - this.tee.position.x) < 12)) this.tee.visible = false;
    if (own >= 0) {
      _q0.copy(B.quaternion); const v = this.players[own], turn = v.anim.socket(_p, _d, lift); B.aim(_d, turn, 1); // exactly where his hands are, after he has moved
    } else if (tee) {
      const d = this.dir(k && m.phase === 'goalkick' ? k.team : m.restart?.team ?? 0); _p.set(bx, TEE_H + BALL_LEN * size, bz); B.aim(_d.set(-d * 0.16, 1, 0).normalize(), 0.8, jump ? 1 : ease(14, dt)); // leaning back to the kicker
    } else {
      const air = by > REST + 0.12 || b.vy > 0.3, kick = b.kick || m.phase === 'goalkick';
      if (dt > 0 && speed < 0.05 && Math.abs(b.sx) + Math.abs(b.sz) > 1) B.spin(b.sx, 0, b.sz, dt); // heeled back in a ruck or scrum
      else if (dt > 0 && b.boom) { const q = b.boom.t * 24; B.aim(_d.set(Math.cos(q), 0.12, Math.sin(q)), 0, 1); }
      else if (dt > 0 && b.spiral && air) B.fly('spiral', b.vx, b.vy, b.vz, dt);
      else if (dt > 0) { const f = Math.hypot(b.vx, b.vz); if (f > 0.15) this.course.set(b.vx / f, 0, b.vz / f); const ph = b.phi ?? 0; B.aim(_d.copy(this.course).multiplyScalar(Math.cos(ph)).setY(Math.sin(ph)), 0, jump ? 1 : ease(26, dt)); } // end over end, as the match turns it
      if (kick && air && by > 1.5 && dt > 0) this.fx.trail(bx, by, bz);
      _p.set(bx, by + (B.lift() * size - REST) * clamp(1 - (by - REST) / 0.5, 0, 1), bz); // sit on the grass however it is turned
    }
    // Changing hands. Taken: from where he met it to where he carries it, in his own frame, so it moves with him; after that it is locked to his grip.
    // Let go: the last of the way out of his hands on to its flight.
    if (this.carrier !== own) {
      const far = B.position.distanceTo(_p); this.had = 0; if (jump || this.carrier === -2 || far > (this.online ? 14 : 2.2)) this.had = 9; this.long = far > 2.2 ? 0.22 : 0; /* online, the host may say somebody else has it: it goes over to him quickly, but is never gone in one picture */ this.slip.subVectors(B.position, _p); this.slipQ.copy(own >= 0 ? _q0 : B.quaternion); this.carrier = own;
      if (own >= 0) { const g = this.players[own].mesh.group; g.updateWorldMatrix(true, false); this.slip.transformDirection(_M.copy(g.matrixWorld).invert()).multiplyScalar(far); }
    }
    this.had += dt; const T1 = Math.max(own >= 0 ? BALL.catch : 0.1, this.long ?? 0), u = clamp(this.had / T1, 0, 1), e = 1 - u * u * (3 - 2 * u); B.position.copy(_p);
    if (e > 0) { _c2.copy(this.slip).multiplyScalar(e); if (own >= 0) { const l = _c2.length(); if (l > 1e-5) _c2.transformDirection(this.players[own].mesh.group.matrixWorld).multiplyScalar(l); B.quaternion.slerp(this.slipQ, e); } B.position.add(_c2); }
    // The patch right under it: small and dark on the grass, wider and fainter the higher it is. That is how to judge a kick or a bounce, in every view.
    const hi = Math.max(0, B.position.y - lift), S = BALL.shadow; this.under.visible = own < 0 || hi > 1.6; this.under.position.set(B.position.x, 0.02, B.position.z); this.under.scale.setScalar(S.size + S.grow * Math.min(hi, S.gone)); this.under.material.opacity = own >= 0 ? 0.25 : S.dark * Math.max(0.12, 1 - hi / S.gone);
  }

  // Where a high kick will come down, or null.
  landing(by) {
    const m = this.m, b = m.ball; if (b.comet || b.owner >= 0 || by < 1.8 || m.phase !== 'play' || !b.kick || !m.pred?.length) return null;
    for (const q of m.pred) if (q.t > 0.05 && q.y < 0.4) return q;
    return m.pred[m.pred.length - 1];
  }

  markers(dt, by) {
    const m = this.m, now = performance.now(), k = m.phase === 'goalkick' ? m.goalKick : null; let lead = null;
    m.controllers.forEach((c, i) => {
      const r = this.rings[i], p = m.players[c.player], on = p && !(p.bin > 0) && (m.phase === 'play' || m.phase === 'set' || m.phase === 'ruck' || m.phase === 'scrum');
      r.visible = !!on; if (on) { const g = this.players[c.player].mesh.group.position; r.position.x = g.x; r.position.z = g.z; if (i === 0) lead = p; }
    });
    this.tri.visible = !!lead;
    if (lead) { const g = this.players[lead.i].mesh.group.position; this.tri.position.set(g.x, lead.height / 100 + 0.42 + Math.sin(now / 260) * 0.04, g.z); this.tri.rotation.y += dt * 2; }
    // Landing spot of a high ball
    const s = this.landing(by); this.drop.visible = this.dot.visible = !!s;
    if (s) { this.drop.position.set(s.x, 0.03, s.z); this.dot.position.set(s.x, 0.03, s.z); this.drop.scale.setScalar(1 + clamp(by / 14, 0, 1.4)); }
    // Where the defence must get back to
    this.line.visible = m.phase === 'ruck' && !!m.line; if (this.line.visible) this.line.position.x = clamp(m.line.x, -m.pitch.length / 2, m.pitch.length / 2);
    // Kick at goal: an arrow on the grass, longer as the power fills, and a pointer hanging over the bar.
    const aim = k && (k.stage === 'aim' || k.stage === 'run'); this.arrow.visible = this.mark.visible = !!aim;
    if (aim) {
      const at = this.aimAt(k, (k.aim ?? 0) + (k.drift ?? 0)), on = k.left === undefined ? Math.abs(at.z) < m.pitch.postW / 2 - 0.35 : k.aim >= k.left && k.aim <= k.right, L = 3.2 + 4.5 * (k.power ?? 0); this.arrow.position.set(k.x + at.ux * 0.45, 0.03, k.z + at.uz * 0.45); this.arrow.rotation.y = Math.atan2(at.ux, at.uz); this.arrow.scale.set(1, 1, L);
      this.arrow.material.color.set(on ? '#3ee07a' : '#ff6a4a'); this.mark.material.color.set(on ? '#3ee07a' : '#ff6a4a'); k.on = on; // green: between the posts. Seen by the kick panel too.
      const s = clamp(at.d / 34, 0.4, 1.5); this.mark.position.set(at.x, m.pitch.barH + 2.1 * s + Math.sin(now / 240) * 0.12, at.z); this.mark.scale.setScalar(s); this.mark.rotation.y += dt * 2;
    }
  }

  // The Beach Drill: an arrow on the sand that grows with the strength, a cone over the friend, and a ring where the ball will come down.
  beachMarks(dt) {
    const m = this.m, B = m.beach, me = m.players[m.drill.who], f = this.players[m.drill.foe].mesh.group.position, aim = B.stage === 'aim' && !(m.drill.round === 1 && B.hold === 0 && B.t < 1.7), ux = Math.sin(B.yaw), uz = Math.cos(B.yaw); for (const q of this.marks) q.visible = false; if (m.phase === 'full') return;
    this.arrow.visible = aim; this.arrow.position.set(me.x + ux * 1.1, 0.06, me.z + uz * 1.1); this.arrow.rotation.y = B.yaw; this.arrow.scale.set(1.5, 1, 2.8 + 3 * B.power); this.arrow.material.color.set('#ffd23c');
    this.mark.visible = B.stage !== 'got'; this.mark.position.set(f.x, f.y + 2.75 + Math.sin(performance.now() / 240) * 0.1, f.z); this.mark.scale.setScalar(Math.max(0.55, this.cam.position.distanceTo(f) / 34)); this.mark.rotation.y += dt * 2; this.mark.material.color.set('#ffd23c');
    this.drop.visible = B.stage === 'fly' && !!B.land; if (this.drop.visible) { this.drop.position.set(B.land.x, (B.land.x > this.beach.bank ? this.beach.sea : 0) + 0.06, B.land.z); this.drop.scale.setScalar(1.3); }
  }

  // The direction of a goal kick for aim -1..1 (as the kicker sees it, + is to his right), and where that crosses the try line.
  aimAt(k, aim) {
    const X = (this.dir(k.team) * this.m.pitch.length) / 2, an = Math.atan2(-k.z, X - k.x) + aim * AIM_ANGLE, o = _aim; o.ux = Math.cos(an); o.uz = Math.sin(an);
    o.d = Math.min(90, Math.abs((X - k.x) / (o.ux || 1e-3))); o.x = k.x + o.ux * o.d; o.z = k.z + o.uz * o.d; return o;
  }

  moveCamera(dt, bx, by, bz, jump) {
    const m = this.m, P = m.pitch, b = m.ball, k = m.phase === 'goalkick' ? m.goalKick : null, n = performance.now(), sx = Math.sin(n * 0.05), sy = Math.cos(n * 0.061);
    this.shake *= Math.exp(-dt * 7); if (!!k !== this.kicking) { this.kicking = !!k; jump = true; this.fly = 0; }
    if (this.beach) return this.beach.camera(this, dt, bx, by, bz, jump); if (k) return this.kickCamera(k, dt, bx, by, bz, jump, sx, sy);
    this.lens(this.fov);
    // The picture leads the ball a little, and for a high kick leans towards whoever is under it. Both come and go gently: no lurch as it is kicked, bounces or is caught.
    const s = this.landing(by), G = (this.glide ??= { lead: 0, high: 0, x: 0, z: 0 }), g1 = jump ? 1 : ease(3.2, dt); if (jump) G.high = 0;
    if (s) { const q = G.high < 0.02 ? 1 : ease(4, dt); G.x += (s.x - G.x) * q; G.z += (s.z - G.z) * q; } G.high += ((s ? 1 : 0) - G.high) * (jump ? 1 : ease(s ? 2.2 : 2.8, dt)); G.lead += (clamp(b.vx * 0.2, -3, 3) * (1 - G.high) - G.lead) * g1;
    let tx = lerp(bx, G.x, 0.45 * G.high) + G.lead, tz = lerp(bz, G.z, 0.45 * G.high) * lerp(0.7, 0.8, G.high), near = 1, low = 0;
    if (m.phase === 'score') {
      let h = null; for (let i = m.scorers.length - 1; i >= 0 && !h; i--) if (m.scorers[i].kind === 'try') h = m.scorers[i];
      const p = h && m.players[h.by]; if (p && m.phaseT > 0.9) { tx = p.x; tz = p.z; near = m.phaseT < 2.9 ? lerp(0.23, 0.16, this.tall) : lerp(0.36, 0.24, this.tall); low = 1; } // close on the scorer, then wide enough for his team
    } else if (m.phase === 'full' || m.phase === 'half') near = 0.85;
    if (this.look && this.look !== 'side' && near > 0.5) return this.otherCamera(dt, tx, tz, by, near, jump, sx, sy); if (near < 0.5) this.tight = true; if (this.fog0) this.fogOf(0); else if (this.tight) { this.tight = false; jump = true; }
    const half = this.dist * Math.tan((this.cam.fov * Math.PI) / 360) * this.cam.aspect, lim = Math.max(0, P.length / 2 + P.inGoal + 2 - half * 0.95);
    if (near === 1) { tx = clamp(tx, -lim, lim); tz = clamp(tz, -P.width / 2 + 9, P.width / 2 - 6); }
    const f = jump ? 1 : ease(near < 0.6 ? 3 : 4.2, dt), slow = jump ? 1 : ease(2.2, dt);
    this.focus.x += (tx - this.focus.x) * f; this.focus.z += (tz - this.focus.z) * f; this.zoom += (near - this.zoom) * slow; this.tilt += (low - this.tilt) * slow;
    const d = this.dist * this.zoom, up = lerp(this.up, 0.3, this.tilt);
    this.cam.position.set(this.focus.x * 0.95 + sx * this.shake, d * Math.sin(up) + 0.8 + sy * this.shake, this.focus.z + d * Math.cos(up));
    this.cam.lookAt(this.focus.x, 0.7 + this.tilt * 0.35, this.focus.z + this.tall * 4 * (1 - this.tilt)); // held upright, the buttons cover the bottom of the picture: keep the ball above them
    this.light(this.focus.x, this.focus.z - lerp(9, 1, this.tilt));
  }
  // Top down: straight above, play running up a phone held upright and across a wide screen. Behind: high behind your own team, looking up the field.
  otherCamera(dt, tx, tz, by, near, jump, sx, sy) {
    const P = this.m.pitch, [ux, uz] = this.up2(), top = this.look === 'top', wide = this.w > this.h, n = P.n, f = jump || this.tight || this.was !== this.look + ux ? 1 : ease(4.2, dt); this.tight = false; this.was = this.look + ux; this.zoom += (near - this.zoom) * ease(2.2, dt); this.tilt = 0;
    const L = P.length / 2 + P.inGoal, W = P.width / 2; this.fogOf(top ? 400 : 130);
    if (top) {
      const fov = wide ? 40 : 62, dist = wide ? (n > 9 ? 10.6 : 9.8) / Math.tan((fov * Math.PI) / 360) : (n > 9 ? 10.6 : 9.8) / Math.tan((fov * Math.PI) / 360) / this.cam.aspect, hh = dist * Math.tan((fov * Math.PI) / 360), hw = hh * this.cam.aspect, lx = Math.max(0, L + 3 - (ux ? hh : hw)), lz = Math.max(0, W + 3 - (ux ? hw : hh));
      const side = wide && this.h < 480 ? hw * 0.13 : 0, gx = clamp(tx - ux * hh * 0.12 + side, -lx, lx + side * 1.8) /* on a phone on its side the buttons cover the right: the play sits left of them */, gz = clamp(tz / 0.7, -lz, lz); this.lens(fov); this.focus.x += (gx - this.focus.x) * f; this.focus.z += (gz - this.focus.z) * f;
      const D = dist * this.zoom, lean = 0.3; // a breath off straight down, so players are more than heads
      this.cam.up.set(ux, 0, uz); this.cam.position.set(this.focus.x - ux * D * lean + sx * this.shake, D, this.focus.z - uz * D * lean + sy * this.shake); this.cam.lookAt(this.focus.x, 0, this.focus.z); this.cam.up.set(0, 1, 0); return this.light(this.focus.x, this.focus.z);
    }
    // The view of the console games: well back and high, the whole defensive line across the picture, the posts in the middle at the top.
    const fov = wide ? 38 : 60, far = wide ? 32 : 27, high = wide ? 9 : 12, Z = this.zoom; this.lens(fov); this.focus.x += (clamp(tx, -L, L) - this.focus.x) * f; this.focus.z += ((tz / 0.7) * (wide ? 0.82 : 0.9) + (wide ? ux * 4.5 : 0) - this.focus.z) * f;
    const room = L + 5 + this.focus.x * ux, back = Math.max(13, Math.min(far, room)) * Z, short = 1 - back / (far * Z); // near his own line the stand is in the way: closer, and a little higher
    this.cam.position.set(this.focus.x - ux * back + sx * this.shake, (high + short * 4) * Z + sy * this.shake, this.focus.z); this.cam.lookAt(this.focus.x + ux * (wide ? 15 : -2) * (1 - short * 0.7), 0, this.focus.z * 0.95); this.light(this.focus.x + ux * 9, this.focus.z);
  }
  fogOf(k) { const f = this.scene.fog; this.fog0 ??= [f.near, f.far]; f.near = k ? k : this.fog0[0]; f.far = k ? k * 2.2 : this.fog0[1]; }
  light(x, z) { this.sun.position.set(x + 13, 30, z + 16); this.sun.target.position.set(x, 0, z); }

  // Behind the kicker, looking at the posts; as the ball flies the picture tightens on it.
  kickCamera(k, dt, bx, by, bz, jump, sx, sy) {
    const at = this.aimAt(k, 0), ux = at.ux, uz = at.uz, d = at.d, flying = k.stage === 'fly' || k.stage === 'done'; this.fly += ((flying ? 1 : 0) - this.fly) * (jump ? 1 : ease(1.6, dt));
    const off = this.m.players[k.taker]?.left ? -1 : 1, back = lerp(8.2, 9.5, this.tall) - this.fly * 2.5, side = 1.25 * off * (1 - this.tall * 0.95); // over the shoulder away from his run-up
    this.cam.position.set(k.x - ux * back - uz * side + sx * this.shake, 2.55 + this.fly * 0.7 + sy * this.shake, k.z - uz * back + ux * side);
    // Aim between the tee and the bar, then lean towards the ball in flight.
    const D = Math.min(d, 34), aimY = lerp(1.2, this.m.pitch.barH + 0.3, clamp(D / 34, 0.35, 1)) + this.tall * 0.6; _d.set(k.x + ux * D, aimY, k.z + uz * D);
    if (this.fly > 0.01) _d.lerp(_p.set(lerp(bx, at.x, 0.55), Math.max(1.5, lerp(by, 4, 0.5)), lerp(bz, 0, 0.55)), this.fly * 0.7);
    if (jump || !this.eye) this.eye = _d.clone(); else this.eye.lerp(_d, ease(5, dt));
    this.lens(lerp(lerp(38, 62, this.tall), lerp(clamp(700 / (d + 12), 15, 38), 40, this.tall), this.fly)); this.cam.lookAt(this.eye); this.focus.set(k.x, 0, k.z);
    this.light(k.x + ux * 9, k.z + uz * 9);
  }

  dispose() { this.powers?.dispose(); this.mars?.dispose(); this.comet?.dispose(); this.players.forEach((p) => p.mesh.dispose()); this.ball.dispose(); this.fx.dispose(); this.rain?.dispose(); this.lamps?.dispose(); this.film?.dispose(); this.stadium.dispose(); this.env.dispose(); this.sun.shadow.dispose?.(); this.scene.clear(); }
}
const _q0 = new T.Quaternion(), _p = new T.Vector3(), _d = new T.Vector3(), _M = new T.Matrix4(), _s = {}, _aim = { ux: 1, uz: 0, x: 0, z: 0, d: 0 }, _ra = {};

// What the three powers of Ridiculous Mode look like (src/sim/powers.js): the clones, the boomerang's trail, and the cracks under a stomp.
import * as T from '../../vendor/three.js';

const RAINBOW = ['#ff4a3d', '#ffa21f', '#ffe23c', '#4be36a', '#3cc3ff', '#a06bff'];
export class PowerShow {
  // make(info, kit) builds a player: { mesh, anim }.
  constructor(view, make) { this.v = view; this.make = make; this.ready = new Map(); this.t = 0; this.n = 0; this.cracks = []; }
  // One man changes every few pictures, in a puff of smoke, until the match and the picture agree.
  clones(dt) {
    const v = this.v, m = v.m; if ((this.t -= dt) > 0 || !(dt > 0)) return;
    // They are made one at a time while the game waits anyway, so that nothing sticks when the button is pressed.
    if (m.power.clones < 0 && ['set', 'dead', 'goalkick'].includes(m.phase) && m.phaseT > 0.3) { const T = m.controllers[0]?.team, i = m.players.findIndex((p, k) => p.team === T && !p.star && !this.ready.has(k)); if (i >= 0 && this.of(i, T)) this.t = 0.3; }
    for (let i = 0; i < m.players.length; i++) {
      const p = m.players[i], q = v.players[i], want = m.power.clones === p.team && !p.star; if (want === !!q.base) continue; const old = q.mesh.group;
      if (want) { const c = this.of(i, p.team); if (!c) return; q.base = { mesh: q.mesh, anim: q.anim }; q.mesh = c.mesh; q.anim = c.anim; } else { q.mesh = q.base.mesh; q.anim = q.base.anim; q.base = null; }
      q.mesh.group.position.copy(old.position); q.mesh.group.rotation.copy(old.rotation); v.scene.remove(old); v.scene.add(q.mesh.group); this.puff(p.x, p.z, want); this.t = 0.05; return;
    }
  }
  of(i, team) { const info = this.v.lineups[team].find((x) => x.star); if (!info) return null; let c = this.ready.get(i); if (!c) this.ready.set(i, (c = this.make({ ...info }, this.v.kits[team], i))); return c; }
  puff(x, z, gold) { const f = this.v.fx, R = (a) => (Math.random() - 0.5) * 2 * a; for (let i = 0; i < 9; i++) f.emit(x + R(0.4), 0.3 + Math.random() * 1.6, z + R(0.4), R(1.6), 0.6 + Math.random(), R(1.6), 0.45 + Math.random() * 0.3, 0.5, 1.5, i % 3 || !gold ? '#ffffff' : '#ffd23c', 0.55, 0, 0, 2.5); }
  boomerang() { const v = this.v, b = v.m.ball; if (!b.boom) return; const q = v.ball.position; for (let i = 0; i < 2; i++) { const c = RAINBOW[(this.n = (this.n + 1) % RAINBOW.length)]; v.fx.emit(q.x, q.y + (i - 0.5) * 0.12, q.z, 0, 0, 0, 0.75, 0.55, 0.12, c, 0.55, 0.8, 0, 0); } }
  quake(e, hole) {
    const v = this.v, m = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.set(e.x, 0.014, e.z); m.scale.setScalar(3); m.rotation.y = Math.random() * 6; m.renderOrder = 1; v.scene.add(m); this.cracks.push({ m, t: 0 }); v.shake = 1.7; this.rumble = 0.7;
    for (let r = 0; r < 2; r++) for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + r, s = 9 + r * 6; v.fx.emit(e.x + Math.cos(a), 0.2, e.z + Math.sin(a), Math.cos(a) * s, 0.8 + Math.random() * 2, Math.sin(a) * s, 0.7 + Math.random() * 0.4, 0.6, 2.4, i % 2 ? '#b7a988' : '#6b5136', 0.5, 0, -1, 2); }
  }
  update(dt) {
    this.clones(dt); if (dt > 0) this.boomerang(); if (this.rumble > 0) { this.rumble -= dt; this.v.shake = Math.max(this.v.shake, this.rumble); }
    this.cracks = this.cracks.filter((c) => { c.t += dt; c.m.scale.setScalar(3 + 10 * Math.min(1, c.t / 0.18)); c.m.material.opacity = Math.min(1, Math.max(0, (7 - c.t) / 2)); if (c.t < 7) return true; this.drop(c); return false; });
  }
  drop(c) { this.v.scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose(); }
  dispose() { for (const q of this.v.players) if (q.base) { q.mesh = q.base.mesh; q.base = null; } for (const c of this.ready.values()) c.mesh.dispose(); this.cracks.forEach((c) => this.drop(c)); }
}

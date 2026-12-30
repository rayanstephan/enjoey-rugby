// Joey on the menu screens. On the title page he shows his skills with the ball under the stadium lights (src/star/skills.js),
// with the camera moving around him; on My player he stands still. His close-up body is large, so it loads on its own: the
// menu is there at once and he walks in when he is ready. If it cannot load, the match body stands in for him.
import * as T from '../../vendor/three.js';
import { makePlayerMesh as makeSimple } from './body.js';
import { Animator as SimpleAnimator } from './anim.js';
import { makeSky, picture } from './stadium.js';
import { makeBall } from './ball.js';
import { Film } from './film.js';

const { sin, cos, max, min, exp, tan, PI } = Math, CALM = matchMedia('(prefers-reduced-motion: reduce)');
const loadStar = () => Promise.all([import('../star/body.js'), import('../star/anim.js'), import('../star/skills.js'), import('../star/look.js'), import('../star/looks.js'), import('../star/players.js'), import('../star/fine.js')]).then(async ([body, anim, skills, look, looks, players, fine]) => { await look.faceReady; return { make: body.makePlayerMesh, Animator: anim.Animator, Skills: skills.Skills, starLook: players.starLook, bulk: players.bulk, looks, touches: fine.touches }; });

export class Showroom {
  constructor(renderer) {
    this.r = renderer; this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(26, 1, 0.1, 400); this.scene.background = new T.Color('#0a1122');
    const { map } = makeSky(renderer); this.scene.environment = map; this.scene.environmentIntensity = 0.34; this.env = map;
    const key = (this.key = new T.DirectionalLight('#fff0da', 4.6)); key.castShadow = true; key.shadow.mapSize.setScalar(2048); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.9, bottom: -1.5 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.008; key.shadow.radius = 2.5; key.position.set(3.9, 4.1, 1.9);
    const rim = new T.DirectionalLight('#e6eeff', 1.9), rim2 = new T.DirectionalLight('#bcd2ff', 1.1); rim.position.set(-4, 1.9, -1.2); rim2.position.set(-0.3, 1.8, -4); this.scene.add(key, rim, rim2, new T.HemisphereLight('#c8dcff', '#4c5140', 0.38));
    this.path = { value: new T.Vector2() }; this.far = { value: 5 }; this.at0 = new T.Vector3(); this.backdrop = null; this.ground();
    this.ball = makeBall({ fine: true }); this.ball.visible = false; this.scene.add(this.ball);
    this.turn = 0; this.spin = 0; this.close = 0; this.closeNow = 0; this.shift = 0.22; this.play = true; this.slide = 0;
    this.film = new Film(renderer); this.film.mat.uniforms.lens.value = 1; this.pace = { n: 0, t: 0 }; // the same television picture as in a match, while the device keeps up
    this.star = null; loadStar().then((s) => { this.star = s; if (this.want) this.show(...this.want); }).catch((e) => { console.warn('The close-up body did not load', e); this.star = false; if (this.want) this.show(...this.want); });
  }
  // The stadium out of focus behind him, and real grass that runs under his boots.
  async ground() {
    const [back, grass] = await Promise.all([picture('arena.jpg'), picture('grass.jpg', true, true)]); back.wrapS = T.RepeatWrapping; this.backdrop = back;
    // The game's own stadium seen all the way round from the field, out of focus (tools/arena): on the inside of a drum about him, so no part comes twice.
    const R = 70, LOW = -0.2, TOP = 0.56, drum = new T.CylinderGeometry(R, R, (TOP - LOW) * R, 96, 1, true).translate(0, ((TOP + LOW) / 2) * R, 0), P = drum.attributes.position, uv = drum.attributes.uv; for (let i = 0; i < P.count; i++) uv.setX(i, 1 - uv.getX(i));
    const wall = new T.MeshBasicMaterial({ map: back, toneMapped: false, depthWrite: false, side: T.BackSide });
    wall.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float lamp = smoothstep(0.62, 0.95, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))); diffuseColor.rgb *= mix(vec3(0.80, 0.82, 0.88), vec3(3.2), lamp);`); };
    this.back = new T.Mesh(drum, wall); this.back.renderOrder = -1; this.back.frustumCulled = false; this.scene.add(this.back);
    const turf = new T.MeshStandardMaterial({ roughness: 1, transparent: true, envMapIntensity: 0.15 }), { path, far } = this;
    turf.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { blades: { value: grass }, path, far });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG, vP; varying float vFar; uniform vec2 path;').replace('#include <project_vertex>', '#include <project_vertex>\nvP = position.xz; vG = position.xz + path; vFar = -mvPosition.z;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG, vP; varying float vFar; uniform sampler2D blades; uniform float far;').replace('#include <map_fragment>', `
        vec3 g = texture2D(blades, vG / 0.8).rgb; float m = dot(texture2D(blades, mat2(0.8, 0.6, -0.6, 0.8) * vG / 5.3, 3.2).rgb, vec3(2.5, 5.0, 0.83));
        float mow = 0.9 + 0.2 * smoothstep(0.47, 0.53, abs(fract(vG.y / 10.0) - 0.5) * 2.0); // the mower's stripes, five metres each
        float chalk = smoothstep(0.05 + fwidth(vG.y), 0.05 - 0.3 * fwidth(vG.y), abs(mod(vG.y + 5.0, 10.0) - 5.0 + 1.6)) * 0.85 * min(1.0, 0.1 / (fwidth(vG.y) + 0.03)); // a line every ten metres
        g = mix(g * mix(1.0, m, 0.35) * vec3(0.44, 0.68, 0.30) * mow, vec3(0.78, 0.80, 0.76) * (0.55 + 0.6 * m), chalk);
        diffuseColor = vec4(g, smoothstep(max(far, 6.8) + 6.5, max(far, 6.8) + 1.0, vFar));`).replace('#include <opaque_fragment>', `outgoingLight *= 0.52 * smoothstep(9.0, 0.4, length(vP)) + 0.42; // lit all over, a little more around him
        #include <opaque_fragment>`);
    };
    // Where a boot stands no light gets under it: a soft dark patch, fainter as the boot lifts.
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,.72)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const map = new T.CanvasTexture(c);
      this.dark = ['L', 'R'].map(() => { const m = new T.Mesh(new T.PlaneGeometry(0.25, 0.46).rotateX(-PI / 2), new T.MeshBasicMaterial({ map, color: '#000000', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; m.visible = false; this.scene.add(m); return m; }); }
    const floor = new T.Mesh(new T.PlaneGeometry(130, 130).rotateX(-PI / 2), turf); floor.receiveShadow = true; this.scene.add(floor);
  }
  show(info, kit) {
    this.want = [info, kit]; if (this.star === null) return; // still on its way
    const S = this.star, t = this.skills?.t ?? 4.3; this.mesh?.dispose(); this.mesh = null; this.skills = null; this.h = info.height / 180; { const g = Math.max(1, this.h), K = this.key.shadow; Object.assign(K.camera, { left: -1.5 * g, right: 1.5 * g, top: 1.9 * g, bottom: -1.5 * g, far: 500 * g }); K.camera.updateProjectionMatrix(); K.normalBias = 0.008 * g; this.key.position.set(3.9 * g, 4.1 * g, 1.9 * g); } // the shadows reach a giant's head and feet
   
    if (S) {
      const look = { ...S.starLook(info.look), bulk: S.bulk(info.size) };
      const id = (this.job = {}); S.looks.hairReady(look).then(() => { if (this.job !== id) return; this.mesh = S.make({ ...info, look }, kit, { detail: 2048, fine: true }); this.scene.add(this.mesh.group); this.anim = new S.Animator(this.mesh, 0.2); this.skills = new S.Skills(this.mesh, this.anim); this.skills.t = t; }).catch((e) => { console.warn(e); this.star = false; this.show(info, kit); });
    } else { this.mesh = makeSimple(info, kit, { detail: 1024 }); this.scene.add(this.mesh.group); this.anim = new SimpleAnimator(this.mesh, 0.2); this.anim.arm = this.anim.tuck = 1; }
  }
  resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.h2 = h; }
  draw(dt) {
    if (this.film.on && this.mesh && dt > 0) { const p = this.pace; if (++p.n > 20) p.t += min(dt, 0.2); if (p.n === 140 && p.t / 120 > 1 / 35) this.film.on = false; }
    const wide = this.cam.aspect > 1, still = !this.play || CALM.matches, k = this.skills; dt = min(dt, 0.05);
    this.turn += (this.spin - this.turn) * min(1, dt * 7); this.closeNow += ((this.play ? 0 : this.close) - this.closeNow) * min(1, dt * 4);
    if (k) {
      k.face = this.play ? 0 : this.turn + 0.25; k.update(dt, still); this.ball.visible = k.seen; this.ball.position.copy(k.ball); this.ball.quaternion.copy(k.turn); if (k.seen) this.star.touches(this.mesh, this.ball);
      this.path.value.x += k.go.x; this.path.value.y += k.go.z; this.slide += k.go.x;
    } else if (this.mesh) { this.anim.update(dt, { speed: 0, forward: 0, side: 0, lean: 0, idle: true, carrying: true, tuck: 1 }); this.mesh.group.rotation.y = this.turn + 0.25; }
    if (this.mesh) { const z = this.mesh.scale, B = this.mesh.bones; B.hips.updateWorldMatrix(true, true); this.dark.forEach((m, i) => { const f = B[i ? 'footR' : 'footL'], p = f.localToWorld(this.at0.set(0, 0, 0.045)), up = max(0, p.y / z - (this.mesh.dims?.ankle ?? 0.08)); m.visible = true; m.position.set(p.x, 0.006, p.z); m.scale.setScalar(z * (1 + up * 2)); f.getWorldDirection(this.at0); m.rotation.y = Math.atan2(this.at0.x, this.at0.z); m.material.opacity = 0.95 * max(0, 1 - up / 0.16) ** 1.6; }); }
    const h = this.h ?? 1; let a = 0, d, y, rise;
    if (this.play) { const v = still || !k ? { around: 0.3, far: 5, look: 0.95 } : k.view; a = v.around; d = wide ? v.far * max(0.94, h) : max(3.1 * h / 0.5, 5.6) * (v.far / 5); y = wide ? v.look * h : v.look * h; rise = 0.75; }
    else { const c = this.closeNow; y = h * (0.95 + c * 0.7); const g = max(1, h) ** 0.9; d = g * (wide ? 4.9 : 8.8) * (1 - c * 0.72); rise = y + 0.18 * (1 - c); if (!wide) y -= g * (1 - c * 0.76) * 0.98; } // in Big Back Mode the camera stands back
    if (this.play && !wide) d = max(d, (2.35 * h) / 0.52 / 2 / tan((this.cam.fov * PI) / 360));
    this.cam.position.set(sin(a) * d, rise, cos(a) * d); this.cam.lookAt(0, y, 0); this.far.value = d;
    if (this.back) { this.back.position.y = rise; this.back.rotation.y = 2.2 - this.slide / 70; }
    // He stands beside the menu on a wide screen, above it on an upright one.
    if (wide) this.cam.setViewOffset(this.w, this.h2, -this.w * this.shift, 0, this.w, this.h2); else if (this.play) this.cam.setViewOffset(this.w, this.h2, 0, 0.215 * this.h2, this.w, this.h2); else this.cam.clearViewOffset();
    this.film.render(this.scene, this.cam);
  }
  dispose() { this.film.dispose(); this.mesh?.dispose(); this.ball.dispose(); this.env.dispose(); }
}

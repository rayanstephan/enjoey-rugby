// The ground: pitch, posts, boards, stands, crowd and floodlights.
import * as T from '../../vendor/three.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, o = {}) => Object.assign(new T.CanvasTexture(c), { colorSpace: T.SRGBColorSpace, anisotropy: 8 }, o);

function pitchTexture(P, W, H, size) {
  const k = size / W, [c, g] = canvas(size, Math.round(H * k));
  const X = (m) => (m + W / 2) * k, Y = (m) => (m + H / 2) * k, L = P.length, B = P.width, D = L / 2 + P.inGoal, ten = P.ten;
  g.fillStyle = '#3f7a2f'; g.fillRect(0, 0, c.width, c.height);
  // Mown in bands half a "ten" wide, so the stripes help the eye judge distance.
  const n = Math.round(L / ten) * 2, s = L / n;
  for (let i = -6; i < n + 6; i += 2) { g.fillStyle = '#397328'; g.fillRect(X(-L / 2 + i * s), 0, s * k + 1, c.height); }
  // In-goal areas: a cooler, darker green.
  g.fillStyle = 'rgba(8,52,44,.34)'; for (const e of [-1, 1]) g.fillRect(X(e < 0 ? -D : L / 2), Y(-B / 2), P.inGoal * k, B * k);
  const blot = (x, y, r, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  // Uneven growth, then wear: the middle third where the forwards work, and under the posts.
  for (let i = 0; i < 700; i++) blot(Math.random() * c.width, Math.random() * c.height, (0.4 + Math.random() * 2.2) * k, Math.random() < 0.5 ? '20,50,10' : '140,170,70', 0.05 + Math.random() * 0.05);
  const mid = () => (Math.random() + Math.random() - 1);
  for (let i = 0; i < 170; i++) blot(X((Math.random() - 0.5) * L * 0.9), Y(mid() * B * 0.32), (0.4 + Math.random() * 1.1) * k, '120,105,60', 0.1);
  for (const e of [-1, 1]) for (let i = 0; i < 22; i++) blot(X(e * (L / 2 + mid() * 2.5)), Y(mid() * P.postW), (0.4 + Math.random()) * k, '120,105,60', 0.13);

  g.strokeStyle = g.fillStyle = 'rgba(246,250,240,.93)'; g.lineWidth = Math.max(2, 0.12 * k);
  const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1)); g.stroke(); };
  g.strokeRect(X(-D), Y(-B / 2), 2 * D * k, B * k); // touch, touch in-goal and dead-ball lines
  for (let x = -L / 2; x <= L / 2 + 0.01; x += ten) line(x, -B / 2, x, B / 2);
  g.lineWidth = Math.max(3, 0.2 * k); for (const e of [-1, 1]) line((e * L) / 2, -B / 2, (e * L) / 2, B / 2); // try lines a touch heavier
  // Broken lines "10" and "20" in from touch: a dash across every line, and half way between.
  g.lineWidth = Math.max(2, 0.12 * k);
  const dash = ten * 0.13;
  for (const z of [-1, 1]) for (const t of [1, 2]) for (let x = -L / 2; x <= L / 2 + 0.01; x += ten / 2) line(Math.max(-L / 2, x - dash), z * (B / 2 - t * ten), Math.min(L / 2, x + dash), z * (B / 2 - t * ten));
  line(-dash, 0, dash, 0); g.beginPath(); g.arc(X(0), Y(0), 0.2 * k, 0, 7); g.fill(); // the halfway mark
  // Numbers either side of each line, readable from the camera side, with an arrow to the nearer try line.
  const tall = ten * 0.36;
  g.font = `900 ${tall * k}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; g.textBaseline = 'middle';
  for (let i = 1; i < Math.round(L / ten); i++) {
    const x = -L / 2 + i * ten, v = Math.min(i, Math.round(L / ten) - i), e = Math.sign(x);
    for (const z of [-1, 1]) {
      const y = z * (B / 2 - 1.5 * ten), gap = ten * 0.045;
      g.save(); g.translate(X(x), Y(y)); g.scale(0.86, 1);
      g.textAlign = 'right'; g.fillText(String(v), -gap * k, 0); g.textAlign = 'left'; g.fillText('0', gap * k, 0); g.restore();
      if (Math.abs(x) > 0.1) { const ax = X(x + e * ten * 0.3), r = ten * 0.062 * k; g.beginPath(); g.moveTo(ax + e * r * 1.5, Y(y)); g.lineTo(ax, Y(y) - r); g.lineTo(ax, Y(y) + r); g.fill(); }
    }
  }
  return tex(c);
}

function grassDetail() {
  const [c, g] = canvas(256, 256); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { const v = 70 + Math.random() * 120; g.strokeStyle = `rgba(${v},${v},${v * 0.85},.5)`; g.lineWidth = 0.8 + Math.random(); const x = Math.random() * 256, y = Math.random() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 5, y - 3 - Math.random() * 7); g.stroke(); }
  return Object.assign(new T.CanvasTexture(c), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 8 });
}

function boardTexture(home, away) {
  const [c, g] = canvas(2048, 128), items = [['EnJoey Rugby', '#10182c', '#f2c230'], [home.name, home.kits.home.shirt, home.kits.home.number], ['PLAY FAIR', '#0c5b3a', '#ffffff'], [away.name, away.kits.home.shirt, away.kits.home.number]];
  items.forEach(([t, bg, fg], i) => { g.fillStyle = bg; g.fillRect(i * 512, 0, 512, 128); g.fillStyle = fg; g.font = '900 72px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.toUpperCase(), i * 512 + 256, 68, 460); });
  return tex(c, { wrapS: T.RepeatWrapping });
}

export function makeStadium(P, home, away, quality, { rain = false } = {}) {
  const group = new T.Group(), W = P.length + 2 * P.inGoal + 9, H = P.width + 12, u = { time: { value: 0 }, joy: { value: 0 } };
  // Pitch
  const mat = new T.MeshStandardMaterial({ map: pitchTexture(P, W, H, quality === 'low' ? 2048 : P.length > 70 ? 4096 : 3072), roughness: rain ? 0.6 : 0.95, envMapIntensity: rain ? 0.5 : 0.25 });
  const detail = { value: grassDetail() };
  mat.onBeforeCompile = (s) => {
    s.uniforms.grass = detail;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform sampler2D grass;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat gd = texture2D(grass, vG * 0.8).g * 0.65 + texture2D(grass, vG * 0.21 + 0.3).g * 0.35; diffuseColor.rgb *= (0.45 + gd * 0.9) * vec3(0.86, 0.74, 0.78);');
  };
  const pitch = new T.Mesh(new T.PlaneGeometry(W, H).rotateX(-Math.PI / 2), mat); pitch.receiveShadow = true; group.add(pitch);
  const apron = new T.Mesh(new T.PlaneGeometry(W + 80, H + 80).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#23272e', roughness: 1 })); apron.position.y = -0.03; group.add(apron);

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

  // Boards round three sides
  const bt = boardTexture(home, away), boards = [];
  const board = (len, x, z, ry) => { const t = bt.clone(); t.repeat.x = len / 16; const m = new T.Mesh(new T.BoxGeometry(len, 0.95, 0.12), new T.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.42, roughness: 0.5 })); m.position.set(x, 0.47, z); m.rotation.y = ry; group.add(m); boards.push(t); };
  board(W - 1, 0, -H / 2 + 0.4, 0); board(H - 6, -W / 2 + 0.4, -1, Math.PI / 2); board(H - 6, W / 2 - 0.4, -1, -Math.PI / 2);

  // Stands and crowd. The camera sits on the near side, so the stand there (`near`) shows
  // only when the camera goes down on the field for a goal kick.
  const concrete = new T.MeshStandardMaterial({ color: '#4a515c', roughness: 1 }), dark = new T.MeshStandardMaterial({ color: '#1b2029', roughness: 1 }), near = new T.Group(); near.visible = false; group.add(near);
  const rows = quality === 'low' ? 11 : 17, rise = 0.55, tread = 0.85;
  const stand = (into, seats, len, x, z, ry) => {
    const s = new T.Group(); s.position.set(x, 0, z); s.rotation.y = ry;
    const step = new T.InstancedMesh(new T.BoxGeometry(len, rise, tread), concrete, rows), mt = new T.Matrix4();
    for (let r = 0; r < rows; r++) step.setMatrixAt(r, mt.makeTranslation(0, 1.1 + r * rise, -r * tread));
    s.add(step);
    const face = new T.Mesh(new T.BoxGeometry(len, 1.2, 0.2), dark); face.position.set(0, 0.6, 0.45); s.add(face);
    const wall = new T.Mesh(new T.BoxGeometry(len, 5, 0.4), dark); wall.position.set(0, 1.1 + rows * rise + 2, -rows * tread - 0.4); s.add(wall);
    const roof = new T.Mesh(new T.BoxGeometry(len + 2, 0.35, rows * tread * 0.8), dark); roof.position.set(0, rows * rise + 6.2, -rows * tread * 0.66); roof.rotation.x = 0.06; s.add(roof);
    const strip = new T.Mesh(new T.BoxGeometry(len, 0.16, 0.16), new T.MeshBasicMaterial({ color: '#dfeaff' })); strip.position.set(0, rows * rise + 5.7, -rows * tread * 0.28); s.add(strip);
    into.add(s); s.updateMatrixWorld();
    const gap = quality === 'low' ? 0.95 : 0.62;
    for (let r = 0; r < rows; r++) for (let q = -len / 2 + 0.5; q < len / 2 - 0.4; q += gap) {
      if (Math.abs(((q + len / 2) % 13) - 6.5) < 0.5 || Math.random() < 0.07) continue; // aisles and empty seats
      seats.push(new T.Vector3(q + (Math.random() - 0.5) * 0.14, 1.1 + r * rise + 0.27, -r * tread + 0.05).applyMatrix4(s.matrixWorld), ry);
    }
  };
  const seats = [], opposite = [];
  stand(group, seats, W + 4, 0, -H / 2 - 1.6, 0); stand(group, seats, H + 1, -W / 2 - 1.8, -1, Math.PI / 2); stand(group, seats, H + 1, W / 2 + 1.8, -1, -Math.PI / 2);
  stand(near, opposite, W + 4, 0, H / 2 + 1.6, Math.PI);
  // A spectator: body, head and two arms, about 40 triangles, all drawn in one call.
  const body = new T.CapsuleGeometry(0.19, 0.34, 2, 5).translate(0, 0.34, 0), head = new T.IcosahedronGeometry(0.12, 0).translate(0, 0.78, 0);
  const paint = (g, v) => { const n = g.index ? g.toNonIndexed() : g; n.setAttribute('part', new T.BufferAttribute(new Float32Array(n.attributes.position.count).fill(v), 1)); return n; };
  const fan = T.mergeGeometries([paint(body, 0), paint(head, 1)]);
  const fm = new T.MeshLambertMaterial();
  fm.onBeforeCompile = (s) => {
    s.uniforms.uT = u.time; s.uniforms.uJ = u.joy;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; attribute vec3 face; uniform float uT, uJ; varying float vP; varying vec3 vF;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = part; vF = face; float h = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 43758.5); transformed.y += (0.02 + uJ * 0.34 * step(h, 0.35 + uJ * 0.6)) * abs(sin(uT * (2.2 + h * 1.5 + uJ * 3.5) + h * 6.28)); transformed.x += sin(uT * 0.8 + h * 20.0) * 0.03;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vP; varying vec3 vF;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vP > 0.5) diffuseColor.rgb = vF;');
  };
  const mt = new T.Matrix4(), col = new T.Color(), h = home.kits.home, a = away.kits.home;
  const skins = ['#e8bf9f', '#d6a27c', '#a87250', '#6b442e', '#f0cbb2'].map((x) => new T.Color(x)), plain = ['#d8dade', '#2a3142', '#6d7788', '#8a2f2f', '#2f5d8a', '#c9b27a'];
  const fill = (into, seats) => {
    const n = seats.length / 2, geo = into === near ? fan.clone() : fan, crowd = new T.InstancedMesh(geo, fm, n), faces = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = seats[i * 2]; mt.makeRotationY(seats[i * 2 + 1]).setPosition(p); crowd.setMatrixAt(i, mt);
      const awayEnd = p.x > P.length * 0.36 && p.z < 0, r = Math.random();
      col.set(awayEnd ? (r < 0.75 ? a.shirt : plain[i % 6]) : r < 0.42 ? h.shirt : r < 0.55 ? h.shirt2 : plain[i % 6]); col.offsetHSL(0, 0, (Math.random() - 0.5) * 0.1); col.multiplyScalar(0.72);
      crowd.setColorAt(i, col); const f = skins[(Math.random() * 5) | 0]; faces.set([f.r * 0.8, f.g * 0.8, f.b * 0.8], i * 3);
    }
    geo.setAttribute('face', new T.InstancedBufferAttribute(faces, 3)); crowd.frustumCulled = false; into.add(crowd); return n;
  };
  const n = fill(group, seats) + fill(near, opposite);

  // Floodlights
  const [gc, gg] = canvas(128, 128), gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(225,238,255,.55)'); gr.addColorStop(1, 'rgba(180,210,255,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
  const glow = new T.SpriteMaterial({ map: tex(gc), blending: T.AdditiveBlending, depthWrite: false, fog: false });
  for (const x of [-1, 1]) { const px = x * (W / 2 + 12), pz = -H / 2 - 12; const pole = new T.Mesh(new T.CylinderGeometry(0.3, 0.45, 27, 8), dark); pole.position.set(px, 13.5, pz); group.add(pole); const s = new T.Sprite(glow); s.scale.setScalar(17); s.position.set(px, 27, pz); group.add(s); }

  return {
    group, near, stats: { crowd: n },
    // hit: { side: -1 | 1, age } after the ball struck the posts at that end; they quiver.
    update(dt, joy, hit) {
      u.time.value += dt; u.joy.value += (joy - u.joy.value) * Math.min(1, dt * 3);
      boards.forEach((t) => { t.offset.x = (t.offset.x + dt * 0.012) % 1; });
      for (const e of [-1, 1]) posts[e].rotation.z = hit && hit.side === e ? 0.02 * Math.exp(-hit.age * 3.2) * Math.sin(hit.age * 34) : 0;
    },
    dispose() { group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); detail.value.dispose(); group.removeFromParent(); },
  };
}

// Night sky, and soft reflections for skin, boots and ball.
export function makeSky(renderer) {
  const g = new T.SphereGeometry(180, 24, 12), m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 d; void main(){ float h = clamp(d.y, 0.0, 1.0); vec3 c = mix(vec3(0.16, 0.23, 0.38), vec3(0.012, 0.022, 0.06), pow(h, 0.45)); gl_FragColor = vec4(c, 1.0); }' });
  const sky = new T.Mesh(g, m);
  const env = new T.Scene(), room = new T.Mesh(new T.SphereGeometry(10, 16, 8), new T.MeshBasicMaterial({ color: '#26303c', side: T.BackSide })); env.add(room);
  const ground = new T.Mesh(new T.CircleGeometry(9, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#2c4a22' })); ground.position.y = -1; env.add(ground);
  for (const [x, z] of [[-6, -5], [6, -5], [-6, 5], [6, 5]]) { const l = new T.Mesh(new T.SphereGeometry(1.1), new T.MeshBasicMaterial({ color: new T.Color(9, 9.4, 10) })); l.position.set(x, 5, z); env.add(l); }
  const gen = new T.PMREMGenerator(renderer), map = gen.fromScene(env, 0.05).texture; gen.dispose();
  return { sky, map };
}

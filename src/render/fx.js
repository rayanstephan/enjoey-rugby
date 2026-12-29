// Cheap effects: one cloud of points for dust, flames, streaks and confetti (a single draw call), and rain.
import * as T from '../../vendor/three.js';

export function makeFx(quality) {
  const N = quality === 'low' ? 170 : 380, S = new Float32Array(N * 14); // per point: velocity 3, age, life, size from, size to, colour 3, alpha, add, gravity, drag
  const g = new T.BufferGeometry(), at = (name, n) => { const a = new T.BufferAttribute(new Float32Array(N * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const pos = at('position', 3), col = at('tint', 4), size = at('size', 1);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { px: { value: 900 } },
    vertexShader: 'attribute vec4 tint; attribute float size; varying vec4 c; varying float sq; uniform float px; void main(){ c = tint; sq = step(size, 0.0); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = abs(size) * px / max(0.1, -p.z); }',
    // Colour arrives already multiplied by its strength, so one blend mode does both smoke (alpha) and fire (no alpha).
    fragmentShader: 'varying vec4 c; varying float sq; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float k = mix(smoothstep(1.0, 0.15, d), 1.0, sq); gl_FragColor = c * k; }' });
  const mesh = new T.Points(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5;
  let next = 0, live = 0; const c = new T.Color(), r = (a) => (Math.random() - 0.5) * 2 * a;
  // square: flat chips (confetti) rather than soft puffs
  const emit = (x, y, z, vx, vy, vz, life, from, to, color, alpha, add = 0, gravity = 0, drag = 1.5, square = false) => {
    const i = next, o = i * 14; next = (next + 1) % N; c.set(color).convertLinearToSRGB(); pos.setXYZ(i, x, y, z);
    S[o] = vx; S[o + 1] = vy; S[o + 2] = vz; S[o + 3] = 0; S[o + 4] = life; S[o + 5] = square ? -from : from; S[o + 6] = square ? -to : to; S[o + 7] = c.r; S[o + 8] = c.g; S[o + 9] = c.b; S[o + 10] = alpha; S[o + 11] = add; S[o + 12] = gravity; S[o + 13] = drag; live = Math.max(live, life);
  };
  return {
    mesh, emit,
    scale(px) { m.uniforms.px.value = px; },
    dust(x, z, n, color = '#b7a988') { for (let i = 0; i < n; i++) emit(x + r(0.4), 0.15 + Math.random() * 0.5, z + r(0.4), r(2.4), 0.4 + Math.random() * 1.3, r(2.4), 0.5 + Math.random() * 0.4, 0.3, 1.3, color, 0.34, 0, -0.4, 3); },
    flame(x, y, z, s, vx, vz) { emit(x + r(0.09 * s), y + r(0.08 * s), z + r(0.09 * s), vx * 0.35 + r(0.4), 1.3 + Math.random() * 1.2, vz * 0.35 + r(0.4), 0.26 + Math.random() * 0.2, 0.42 * s, 0.06, Math.random() < 0.4 ? '#ffd45a' : '#ff5a10', 0.8, 0.55, 0, 1); },
    streak(x, y, z, color) { emit(x + r(0.12), y, z + r(0.12), 0, 0, 0, 0.32, 0.4, 0.1, color, 0.3, 1, 0, 0); },
    trail(x, y, z) { emit(x, y, z, 0, 0, 0, 0.55, 0.2, 0.05, '#dfe8ff', 0.22, 1, 0, 0); },
    confetti(x, z, colors, n) { for (let i = 0; i < n; i++) emit(x + r(4.5), 4.6 + Math.random() * 2.2, z + r(4), r(1.6), -0.4 - Math.random(), r(1.6), 2.4 + Math.random(), 0.085, 0.085, colors[(Math.random() * colors.length) | 0], 1, 0, -0.9, 0.9, true); },
    update(dt) {
      if ((mesh.visible = live > 0)) {
        live -= dt; const P = pos.array, C = col.array, Z = size.array;
        for (let i = 0; i < N; i++) {
          const o = i * 14, life = S[o + 4]; if (!life) continue;
          const t = (S[o + 3] += dt) / life; if (t >= 1) { S[o + 4] = 0; Z[i] = 0; C[i * 4 + 3] = C[i * 4] = C[i * 4 + 1] = C[i * 4 + 2] = 0; continue; }
          const k = Math.exp(-S[o + 13] * dt); S[o] *= k; S[o + 1] = S[o + 1] * k + S[o + 12] * dt; S[o + 2] *= k;
          P[i * 3] += S[o] * dt; P[i * 3 + 1] = Math.max(0.03, P[i * 3 + 1] + S[o + 1] * dt); P[i * 3 + 2] += S[o + 2] * dt;
          Z[i] = S[o + 5] + (S[o + 6] - S[o + 5]) * t; const a = S[o + 10] * (Z[i] < 0 ? Math.min(1, (1 - t) * 5) : 1 - t);
          C[i * 4] = S[o + 7] * a; C[i * 4 + 1] = S[o + 8] * a; C[i * 4 + 2] = S[o + 9] * a; C[i * 4 + 3] = a * (1 - S[o + 11]);
        }
        pos.needsUpdate = col.needsUpdate = size.needsUpdate = true;
      }
    },
    dispose() { g.dispose(); m.dispose(); },
  };
}

// Rain: short streaks that fall for ever inside a box around the camera's subject. All the movement is in the shader.
export function makeRain(quality) {
  const n = quality === 'low' ? 420 : 1000, p = new Float32Array(n * 6), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('end', new T.BufferAttribute(end, 1));
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, mid: { value: new T.Vector3() } },
    vertexShader: 'attribute float end; uniform float t; uniform vec3 mid; varying float a; void main(){ vec3 b = vec3(46.0, 19.0, 46.0); vec3 q = position * b; q.y -= t * 17.0; q.x -= t * 1.6; q = mod(q - mid * vec3(1.0, 0.0, 1.0), b) - vec3(b.x, 0.0, b.z) * 0.5 + vec3(mid.x, 0.0, mid.z); q += vec3(0.05, 0.5, 0.0) * end; a = 0.34 - 0.24 * end; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }',
    fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(0.78, 0.86, 1.0, a); }' });
  const mesh = new T.LineSegments(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, update(dt, x, z) { m.uniforms.t.value += dt; m.uniforms.mid.value.set(x, 0, z); }, dispose() { g.dispose(); m.dispose(); } };
}

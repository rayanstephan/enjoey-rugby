// Hands that hold. The body's hand is one bone, modelled half closed: its fingers follow a curve of about 11 cm round a point in front of
// the palm. Here that curve opens or tightens (curl: one over its radius) and the thumb swings out of the way of the ball, corner by
// corner in the vertex shader. Places are in the frame of the left hand bone: fingers along -y, palm towards -x, thumb on the +z side.
import * as T from '../../vendor/three.js';
import { BALL_LEN, BALL_RAD } from '../render/ball.js';

const { min, max, sqrt, atan2, sin, cos, abs, exp, PI } = Math, clamp = (v, a, b) => min(b, max(a, v)), V = (x, y, z) => new T.Vector3(x, y, z);
const CX = -0.128, CY = -0.058, MID = 0.115; // the middle of the curve, and the fingers' middle line
const ROOT = V(-0.03, 0.0001, 0.02), OLD = V(-0.055, -0.085, -0.004).normalize(), NEW = V(-0.3523, -0.8213, 0.4487).normalize(), SWING = new T.Quaternion().setFromUnitVectors(OLD, NEW);
export const RELAXED = 1 / 0.085, FIST = 1 / 0.05, FLAT = 1 / 0.5;
export const PALM = 0.056, DEEP = 0.033; // from the wrist: how far along the fingers the middle of the palm is, and how far in front of the bone its skin
const HOLD_ = V(SWING.x, SWING.y, SWING.z);
export const GRIP_HEAD = 'uniform vec4 grasp[2]; uniform mat4 handIn[2], handOut[2];';
// grasp: curl, thumb out (0 to 1). mood0.w says whose hand a corner is on: 1 left, -1 right.
export const GRIP_VERTEX = `
  if (abs(mood0.w) > 0.5) {
    int side = mood0.w > 0.0 ? 0 : 1; float sx = side == 0 ? 1.0 : -1.0; vec3 hp = (handIn[side] * vec4(transformed, 1.0)).xyz, hn = mat3(handIn[side]) * objectNormal; hp.x *= sx; hn.x *= sx;
    float cd = length(hp.xy - vec2(${CX}, ${CY})), th = smoothstep(0.107, 0.080, cd) * smoothstep(-0.004, 0.018, hp.z) * smoothstep(-0.008, -0.05, hp.y), along = smoothstep(0.0, 0.025, dot(hp - vec3(${ROOT.x}, ${ROOT.y}, ${ROOT.z}), vec3(${OLD.x.toFixed(5)}, ${OLD.y.toFixed(5)}, ${OLD.z.toFixed(5)})));
    if (th > 0.0) { vec4 q = normalize(mix(vec4(0.0, 0.0, 0.0, 1.0), vec4(${[SWING.x, SWING.y, SWING.z, SWING.w].map((v) => v.toFixed(6)).join(', ')}), th * along * grasp[side].y)); vec3 o = hp - vec3(${ROOT.x}, ${ROOT.y}, ${ROOT.z}); hp += 2.0 * cross(q.xyz, cross(q.xyz, o) + q.w * o); hn += 2.0 * cross(q.xyz, cross(q.xyz, hn) + q.w * hn); }
    float a0 = atan(${CY} - hp.y, hp.x - (${CX})); if (a0 > 0.0 && th < 1.0) { float R = 1.0 / max(grasp[side].x, 0.5) + ${(MID - 0.095).toFixed(4)}, a1 = a0 * ${MID} / R, r = cd - ${MID} + R; vec2 to = vec2(${CX} + ${MID} - R + r * cos(a1), ${CY} - r * sin(a1)); hp.xy = mix(to, hp.xy, th); float t = (a0 - a1) * (1.0 - th), c = cos(t), s = sin(t); hn.xy = vec2(hn.x * c - hn.y * s, hn.x * s + hn.y * c); }
    hp.x *= sx; hn.x *= sx; transformed = (handOut[side] * vec4(hp, 1.0)).xyz; objectNormal = mat3(handOut[side]) * hn;
  }`;
// The same sums for one corner, for tools that measure how well a hand fits.
export function bent(p, sx, curl, thumb, out = V(0, 0, 0)) {
  const hp = out.copy(p); hp.x *= sx; const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, cd = Math.hypot(hp.x - CX, hp.y - CY), th = ss(0.107, 0.080, cd) * ss(-0.004, 0.018, hp.z) * ss(-0.008, -0.05, hp.y), o = hp.clone().sub(ROOT), along = ss(0, 0.025, o.dot(OLD));
  if (th > 0) { const k = th * along * thumb, q = new T.Quaternion(SWING.x * k, SWING.y * k, SWING.z * k, 1 + (SWING.w - 1) * k).normalize(); hp.copy(o.applyQuaternion(q)).add(ROOT); }
  const a0 = atan2(CY - hp.y, hp.x - CX); if (a0 > 0 && th < 1) { const R = 1 / max(curl, 0.5) + MID - 0.095, a1 = (a0 * MID) / R, r = cd - MID + R, x = CX + MID - R + r * cos(a1), y = CY - r * sin(a1); hp.x = x + (hp.x - x) * th; hp.y = y + (hp.y - y) * th; } hp.x *= sx; return hp;
}

const rel = V(0, 0, 0), out = V(0, 0, 0), up = V(0, 0, 0), N = V(0, 0, 0), F = V(0, 0, 0), round = V(0, 0, 0);
const bulge = (y) => Math.pow(max(0, 1 - y * y), 0.6);
// Seats a hand on a ball. ball: { c, a, k } its middle, long axis and size, in the world. p, f, n: wrist, finger direction and palm direction
// as somebody wants them, in the world; z: the size of the hand. They are moved to the nearest place where the palm lies on the leather.
// Returns the curl the fingers need there.
export function seat(ball, p, f, n, z) {
  const R = BALL_RAD * ball.k, A = BALL_LEN * ball.k; rel.copy(p).addScaledVector(f, PALM * z).addScaledVector(n, DEEP * z).sub(ball.c); if (rel.lengthSq() < 1e-6) rel.copy(n).negate();
  const t0 = rel.dot(ball.a); out.copy(rel).addScaledVector(ball.a, -t0); const r0 = max(1e-5, out.length()); out.divideScalar(r0);
  let lo = 0, hi = 40; for (let i = 0; i < 26; i++) { const l = (lo + hi) / 2, y = (t0 * l) / A; if (abs(y) < 1 && r0 * l < R * bulge(y)) lo = l; else hi = l; }
  const y = clamp((t0 * lo) / A, -0.985, 0.985), r = R * bulge(y), q = max(0.03, 1 - y * y), d1 = (-1.2 * y * R * Math.pow(q, -0.4)) / A, d2 = ((-1.2 * R) / (A * A)) * (Math.pow(q, -0.4) + 0.8 * y * y * Math.pow(q, -1.4));
  N.copy(out).addScaledVector(ball.a, -d1).normalize(); F.copy(f).addScaledVector(N, -f.dot(N)); if (F.lengthSq() < 0.01) F.copy(ball.a); F.normalize();
  // The fingers lie further along than the palm, where the ball may be more pointed: they bend for the place they reach.
  const y2 = clamp(y + (F.dot(ball.a) * 0.085 * z) / A, -0.93, 0.93), q2 = max(0.03, 1 - y2 * y2), e1 = (-1.2 * y2 * R * Math.pow(q2, -0.4)) / A, e2 = ((-1.2 * R) / (A * A)) * (Math.pow(q2, -0.4) + 0.8 * y2 * y2 * Math.pow(q2, -1.4));
  round.crossVectors(ball.a, out).normalize(); const cb = F.dot(round) ** 2, k1 = 1 / (max(0.012, r) * sqrt(1 + d1 * d1)), bow = (g, h) => min(24, -h / Math.pow(1 + g * g, 1.5)), k2 = (bow(d1, d2) + 2 * bow(e1, e2)) / 3;
  p.copy(ball.c).addScaledVector(ball.a, y * A).addScaledVector(out, r).addScaledVector(N, DEEP * z).addScaledVector(F, -PALM * z); f.copy(F); n.copy(N).negate(); return clamp((k1 * cb + k2 * (1 - cb)) * z * 1.14 + 0.4, 3.4, 17);
}
// How far inside the ball (0 to 1) a place is, with a margin round the leather.
export function inside(ball, p, pad) { rel.copy(p).sub(ball.c); const t = rel.dot(ball.a), r2 = max(0, rel.lengthSq() - t * t), R = BALL_RAD * ball.k + pad, A = BALL_LEN * ball.k + pad; return max(0, 1 - sqrt((t * t) / (A * A) + r2 / (R * R))); }

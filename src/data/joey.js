// Joey, the star. His choices and his photo stay on this device.
import { makeRatings } from './teams.js';
const KEY = 'enjoey.star.v1';
export const DEFAULT_STAR = {
  name: 'Joey', number: 6, height: 172, size: 0, foot: 'R', boots: '#f2c230', cele: 'plane',
  look: { skin: '#c4917b', hair: '#241812', style: 'fringe', beard: 0, eyes: '#3a2318', face: 0.5, smile: 1, young: 0, photo: true },
};
// The photo face, loaded once. Without the file (or in a browser that cannot read it) the drawn face is used.
let face = null;
export const faceReady = typeof Image === 'undefined' ? Promise.resolve(null) : new Promise((done) => {
  const i = new Image(); i.onload = () => done((face = i)); i.onerror = () => done(null); i.src = new URL('../../img/joey-face.png', import.meta.url).href;
});
export function loadStar() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.look) return { ...DEFAULT_STAR, ...s, look: { ...DEFAULT_STAR.look, ...s.look } };
  } catch { /* first visit, or storage is off */ }
  return structuredClone(DEFAULT_STAR);
}
export function saveStar(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* fine without */ } }
// Big Back Mode (Rayan's name for it): how big he is. Each step makes him taller and wider, and harder to bring down (sim/constants.js, SIZE).
export const SIZES = ['Off', 'Big', 'Huge', 'Giant'], GROW = [1, 1.15, 1.32, 1.55];
// Joey's overall at a level (1 to 20): 82 rising to 95. His kicking stays high at every level.
export const overallAt = (level) => Math.round(82 + ((Math.min(20, Math.max(1, level)) - 1) * 13) / 19);
// A quick, skilful five-eighth who also takes the kicks at goal. His ratings move with his level (see overallAt).
export const starPlayer = (s, level = 1) => {
  const faceImg = s.look.photo ? face : null, overall = overallAt(level), d = overall - 90, r = (x) => Math.min(97, Math.max(25, Math.round(x)));
  return {
    id: 'star', star: true, n: s.number, name: s.name, shirt: s.name.toUpperCase(), pos: 'HF', role: 'FE',
    height: Math.round(s.height * GROW[s.size ?? 0]), size: s.size ?? 0, foot: s.foot, overall, ratings: { ...makeRatings(overall, 'FE', 'star'), pac: r(92 + d), agi: r(94 + d), pas: r(92 + d), kic: 97, han: r(92 + d) },
    look: s.look.photo ? { ...s.look, skin: DEFAULT_STAR.look.skin } : s.look, // with the photo, neck and arms match its edge
    boots: s.boots, faceImg, cele: s.cele,
  };
};

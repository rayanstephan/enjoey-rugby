// Joey, the star. His choices and his photo stay on this device.
import { makeRatings } from './teams.js';
const KEY = 'enjoey.star.v1';
export const DEFAULT_STAR = {
  name: 'Joey', number: 6, height: 172, size: 100, foot: 'R', boots: '#f2c230', cele: 'plane',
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
    if (s?.look) return { ...DEFAULT_STAR, ...s, height: DEFAULT_STAR.height, size: percent(s.size), look: { ...DEFAULT_STAR.look, ...s.look } };
  } catch { /* first visit, or storage is off */ }
  return structuredClone(DEFAULT_STAR);
}
export function saveStar(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* fine without */ } }
// Big Back Mode (Rayan's name for it): how big he is, in per cent of life size, 60 (Mini) to 310. It makes him taller and wider, and harder to
// bring down (sim/constants.js, sized). The slider runs from -10 to 20 with Normal at 0, a third of the way along.
export const GROW = [60, 310], slideTo = (v) => Math.round(100 + v * (v < 0 ? 4 : 10.5)), slideAt = (g) => Math.round((g - 100) / (g < 100 ? 4 : 10.5));
export const sizeName = (g) => (g === 100 ? 'Normal' : (g <= 75 ? 'Mini' : g < 100 ? 'Small' : g < 125 ? 'Big' : g < 150 ? 'Huge' : g < 190 ? 'Giant' : g < 260 ? 'Monster' : 'Titan') + ', ' + (g / 100).toFixed(1) + '×');
const percent = (z) => (z == null ? 100 : z <= 3 ? [100, 115, 132, 155][z] ?? 100 : Math.min(GROW[1], Math.max(GROW[0], z))); // 0 to 3: how it was kept for its first hour
// Joey's overall at a level (1 to 20): 82 rising to 95. His kicking stays high at every level.
export const overallAt = (level) => Math.round(82 + ((Math.min(20, Math.max(1, level)) - 1) * 13) / 19);
// A quick, skilful five-eighth who also takes the kicks at goal. His ratings move with his level (see overallAt).
export const starPlayer = (s, level = 1) => {
  const faceImg = s.look.photo ? face : null, overall = overallAt(level), d = overall - 90, r = (x) => Math.min(97, Math.max(25, Math.round(x))), size = s.ridiculous ? percent(s.size) / 100 : 1, /* his size is part of Ridiculous Mode */ quick = size < 1 ? 5 : 0; // a small one is nippy
  return {
    id: 'star', star: true, n: s.number, name: s.name, shirt: s.name.toUpperCase(), pos: 'HF', role: 'FE',
    height: Math.round(s.height * size), size, foot: s.foot, overall, ratings: { ...makeRatings(overall, 'FE', 'star'), pac: r(92 + d + quick), agi: r(94 + d + quick), pas: r(92 + d), kic: 97, han: r(92 + d) },
    look: s.look.photo ? { ...s.look, skin: DEFAULT_STAR.look.skin } : s.look, // with the photo, neck and arms match its edge
    boots: s.boots, faceImg, cele: s.cele,
  };
};

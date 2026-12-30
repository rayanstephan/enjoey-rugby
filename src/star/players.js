// Everything a match needs for realistic players. Loaded on its own (it is large); if it cannot load, matches use render/body.js.
import { makePlayerMesh } from './body.js';
import { hairReady } from './looks.js';
import { LOOK, faceReady } from './look.js';
import { Player } from './rugby.js';

const STYLE = { fringe: 'joey', curlytop: 'curls', curly: 'curls', long: 'flow', bun: 'tied' }; // hair on My player -> hair on this body
export const bulk = (g = 1) => Math.min(1.5, Math.max(0, (g - 1) / 0.55) ** 0.6 * 1.2); // Big Back Mode: muscle on top of Joey's own build
const BUILD = { PR: 1.35, SR: 1.05, LK: 1.1, HK: 0.8, CE: 0.85, WG: 0.65, FB: 0.6, HB: 0.5, FE: 0.6 }; // how solid each kind of player is
const own = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 1000) / 1000 - 0.5; }; // no two props are the same
export const starLook = (own) => ({ ...LOOK, hair: own.style === 'fringe' && own.hair === '#241812' ? LOOK.hair : own.hair, style: STYLE[own.style] ?? own.style, photo: own.photo !== false ? LOOK.photo : null, skin: own.photo !== false ? LOOK.skin : own.skin, eyes: own.eyes });
export const ready = () => Promise.all([faceReady, hairReady({ style: 'bun' })]);
export { Player };
export const make = (info, kit, opts) => makePlayerMesh({ ...info, look: info.star ? { ...starLook(info.look), bulk: bulk(info.size) } : { ...info.look, build: (BUILD[info.role] ?? 0.7) * (1 + 0.36 * own(info.name ?? ''))  } }, kit, opts);

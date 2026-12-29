// Everything a match needs for realistic players. Loaded on its own (it is large); if it cannot load, matches use render/body.js.
import { makePlayerMesh } from './body.js';
import { hairReady } from './looks.js';
import { LOOK, faceReady } from './look.js';
import { Player } from './rugby.js';

const STYLE = { fringe: 'joey', curlytop: 'curls', curly: 'curls', long: 'flow', bun: 'tied' }; // hair on My player -> hair on this body
const BUILD = { PR: 1, SR: 0.75, LK: 0.75, HK: 0.6, CE: 0.55, WG: 0.35, FB: 0.35, HB: 0.25, FE: 0.4 }; // how solid each kind of player is
export const starLook = (own) => ({ ...LOOK, hair: own.style === 'fringe' && own.hair === '#241812' ? LOOK.hair : own.hair, style: STYLE[own.style] ?? own.style, photo: own.photo !== false ? LOOK.photo : null, skin: own.photo !== false ? LOOK.skin : own.skin, eyes: own.eyes });
export const ready = () => Promise.all([faceReady, hairReady({ style: 'bun' })]);
export { Player };
export const make = (info, kit, opts) => makePlayerMesh({ ...info, look: info.star ? starLook(info.look) : { ...info.look, build: BUILD[info.role] ?? 0.5 } }, kit, opts);

// The star's hair: its shape and its picture (made by tools/hair.py). null if either is missing; then he gets a plain fringe.
import * as T from '../../vendor/three.js';
const at = (f) => new URL('../../' + f, import.meta.url).href;
export const mane = Promise.all([fetch(at('assets/joey-hair.json')).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), new T.TextureLoader().loadAsync(at('img/joey-hair.webp'))]).then(([m, map]) => { map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.wrapS = T.RepeatWrapping; map.wrapT = T.MirroredRepeatWrapping; return { ...m, map }; }).catch((e) => { console.warn('The star\'s own hair did not load', e); return null; });

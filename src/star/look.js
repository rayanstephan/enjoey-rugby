// Joey's looks on the close-up body. face: how the head differs from the plain one, fitted to the family photo (tools/face_fit.py);
// wide: how much further out his cheeks and jaw go, [height, metres]; build: how solid his frame is.
export const LOOK = {
  skin: '#c4917b', hair: '#30211a', eyes: '#3a2318', style: 'joey', beard: 0, build: 1.2, chin: 0.008, lids: 0.2, smooth: 1,
  face: [0.0191, -0.503, -0.699, -0.0836, 0.535, -4.63e-16, 1.06e-16, -0.000198, 1.95e-16, -6.88e-16, 0.695, -0.00215, -1.3e-16, -0.257, 1.83e-16, -3.02e-17, -0.35, 2.74e-16, 0.219, -0.258, -0.117, 0.0908, -1.71e-16, 0.0718, 0.294, -0.547, -0.266, -6.1e-17, 0.548, 0.0757, -5.1e-17, -0.00186, 0.148, 0.00963, 5.01e-19, -0.00388, 0.0326, 0.0144, -0.0424, 0.61, 0.302, -2.89e-18, 0.857, 0.0469, 0.00301, 0.2, -0.000178, -5.07e-17, 2.85e-17, -1.62e-19, 2.77e-18, 0.00516, 0.0216, 0.0137, -0.0313],
  wide: [[1.535, 0, 0.03], [1.5686, 0.0125, 0.026], [1.5916, 0.0175, 0.043], [1.6335, 0.015, 0.058], [1.6707, 0.007, 0.06], [1.705, 0, 0.06]],
};
// His own face and hair, unwrapped for this head from the family photo.
import { mane } from './mane.js';
const face = new Promise((done) => { const i = new Image(); i.onload = () => { LOOK.photo = i; done(i); }; i.onerror = () => done(null); i.src = new URL('../../img/joey-close.png', import.meta.url).href; });
export const faceReady = Promise.all([face, mane.then((m) => { LOOK.mane = m; })]);

// Original team badges: a shield in the team's colours, a drawing from emblems.js and a ribbon with the team's initials.
// They are not the real logos. To use a different one, see IMAGES.md, or add "badge": "path/or/url.svg" in data/leagues/*.json.
import { hash } from '../data/teams.js';
import { withLogo } from './images.js';
import { emblem } from './emblems.js';
const NS = 'http://www.w3.org/2000/svg';
const SHAPES = ['M50 3L91 14V50C91 75 72 90 50 97C28 90 9 75 9 50V14Z', 'M50 3A47 47 0 1 1 49.9 3Z', 'M9 7H91V54C91 79 67 90 50 97C33 90 9 79 9 54Z', 'M50 3L92 26V72L50 97L8 72V26Z', 'M50 4C64 12 79 12 91 9C96 50 84 81 50 97C16 81 4 50 9 9C21 12 36 12 50 4Z'];
export const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
// The team's main colour, and the first of its others that stands out against it.
export function colours(team) {
  const k = team.kits.home, a = team.kits.away, c1 = k.shirt;
  return [c1, [k.shirt2, k.sleeves, k.shorts, k.number, a.shirt, '#14213d'].find((c) => Math.abs(lum(c) - lum(c1)) > 0.28) ?? '#ffffff'];
}
export const inkOn = (c) => (lum(c) > 0.55 ? '#10182c' : '#ffffff');
let uid = 0;
export const badge = (team, size = 48) => withLogo(team, drawBadge(team, size), size);
export function badgeMarkup(team) { // colours, id and initials come from our own data files
  const [c1, c2] = colours(team), id = 'b' + ++uid, r = hash(team.id), shape = SHAPES[(r * SHAPES.length) | 0], style = ((r * 977) | 0) % 4;
  const back = [`<path fill="${c2}" d="M50 0H100V100H50Z"/>`, `<path fill="${c2}" d="M0 0H22V100H0ZM78 0H100V100H78Z"/>`, `<path fill="${c2}" d="M0 0H100L0 78Z"/>`, `<path fill="${c2}" d="M0 0H100V14H0ZM0 74H100V100H0Z"/>`][style];
  return `<defs><clipPath id="${id}"><path d="${shape}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient></defs>`
    + `<g clip-path="url(#${id})"><rect width="100" height="100" fill="${c1}"/>${back}<circle cx="50" cy="38" r="31" fill="${c1}" stroke="${c2}" stroke-width="2.5"/><rect width="100" height="100" fill="url(#${id}g)"/></g>`
    + `<path d="${shape}" fill="none" stroke="#0b1020" stroke-width="5"/><path d="${shape}" fill="none" stroke="${c2}" stroke-width="2" transform="translate(4 4) scale(.92)"/>`
    + `<g transform="translate(50 37) scale(.98)">${emblem(team.id, c2, c1)}</g>`
    + `<path d="M2 71L12 66V86L2 90L6 80ZM98 71L88 66V86L98 90L94 80Z" fill="${c1}" stroke="#0b1020" stroke-width="2"/><path d="M8 65Q50 73 92 65V84Q50 92 8 84Z" fill="${c2}" stroke="#0b1020" stroke-width="2.5"/>`
    + `<text x="50" y="85" text-anchor="middle" font-size="19" font-weight="900" letter-spacing="1.5" font-family="Arial, sans-serif" fill="${inkOn(c2)}">${team.short}</text>`;
}
function drawBadge(team, size) {
  if (team.badge) { const i = new Image(size, size); i.src = team.badge; i.alt = ''; return i; }
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = badgeMarkup(team); return s;
}

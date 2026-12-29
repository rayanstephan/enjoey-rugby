// The family's own pictures. Put them in logos/<team id>.png and photos/<team id>/<player>.png (.jpg and .webp work too).
// Exact names are in IMAGES.md. Anything missing keeps the drawn badge, or the drawn figure for a player.
const EXT = ['png', 'jpg', 'webp'], found = new Map();
export const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const load = (url) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(url); i.onerror = () => ok(null); i.src = url; });
function find(path) { // the address of the picture, or null; each one is looked for only once
  if (!found.has(path)) found.set(path, (async () => { for (const e of EXT) { const u = await load(new URL(`../../${path}.${e}`, import.meta.url).href); if (u) return u; } return null; })());
  return found.get(path);
}
const pic = (src, cls, size) => { const i = new Image(size, size); i.src = src; i.alt = ''; i.className = cls; return i; };
export function withLogo(team, drawn, size) { find(`logos/${team.id}`).then((u) => { if (u) drawn.replaceWith(pic(u, 'logoimg', size)); }); return drawn; }
// The address of a player's own picture, or null. Joey's is photos/joey.png: the face in img/ is cut to wrap round the 3D head, so it looks wrong flat.
export const photoOf = (p) => (p.star ? find('photos/joey') : p.team ? find(`photos/${p.team}/${slug(p.name)}`) : Promise.resolve(null));

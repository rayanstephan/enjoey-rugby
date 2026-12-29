// The shapes and recordings in assets/ are kept as text (base64 in a .json file), because a shared play link hands out no .bin files.
export async function data(name) {
  const r = await fetch(new URL(`../../assets/${name}.json`, import.meta.url)); if (!r.ok) throw new Error(name + '.json: ' + r.status);
  const s = atob(await r.json()), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer;
}

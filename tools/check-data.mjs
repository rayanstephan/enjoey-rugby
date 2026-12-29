// node check-data.mjs <league.json> : checks a league file against SPEC section 5.
import fs from 'node:fs';
const f = process.argv[2], L = JSON.parse(fs.readFileSync(f, 'utf8')); let bad = 0; const err = (...a) => { bad++; console.log('ERR', ...a); };
const HEX = /^#[0-9a-fA-F]{6}$/, PAT = ['plain', 'hoops', 'stripes', 'half', 'sash', 'vee', 'band'], POS = { FB: 'BK', WG: 'BK', CE: 'BK', FE: 'HF', HB: 'HF', PR: 'FW', HK: 'FW', SR: 'FW', LK: 'FW' };
const NEED = { PR: 2, HK: 1, SR: 2, LK: 1, HB: 1, FE: 1, CE: 2, WG: 2, FB: 1 };
if (!L.id || !L.name || !Array.isArray(L.teams)) err('league needs id, name, teams');
const ids = new Set();
for (const t of L.teams ?? []) {
  const T = t.id ?? '?'; if (ids.has(T)) err(T, 'duplicate team id'); ids.add(T);
  if (!/^[a-z0-9-]+$/.test(T)) err(T, 'id must be lower-case-with-dashes');
  if (!t.name || !t.short || t.short.length < 2 || t.short.length > 4) err(T, 'name/short');
  if (!(t.strength >= 55 && t.strength <= 92)) err(T, 'strength 55..92');
  for (const k of ['home', 'away']) { const kit = t.kits?.[k]; if (!kit) { err(T, 'kit', k); continue; } for (const c of ['shirt', 'shirt2', 'sleeves', 'shorts', 'socks', 'number']) if (!HEX.test(kit[c] ?? '')) err(T, k, c, 'hex colour'); if (!PAT.includes(kit.pattern)) err(T, k, 'pattern', kit.pattern); }
  const sq = t.squad ?? []; if (sq.length < 17 || sq.length > 34) err(T, 'squad size', sq.length);
  const ns = new Set(), names = new Set(), count = {};
  for (const p of sq) {
    if (!Number.isInteger(p.n) || p.n < 1 || p.n > 99 || ns.has(p.n)) err(T, 'number', p.n, p.name); ns.add(p.n);
    if (!p.name || names.has(p.name)) err(T, 'name', p.name); names.add(p.name);
    if (!p.shirt || p.shirt !== p.shirt.toUpperCase()) err(T, 'shirt caps', p.shirt);
    if (!POS[p.role] || POS[p.role] !== p.pos) err(T, 'pos/role', p.name, p.pos, p.role);
    if (p.ovr != null && !(p.ovr >= 50 && p.ovr <= 97)) err(T, 'ovr', p.name); if (p.height != null && !(p.height >= 160 && p.height <= 210)) err(T, 'height', p.name);
    count[p.role] = (count[p.role] ?? 0) + 1;
  }
  for (const r in NEED) if ((count[r] ?? 0) < NEED[r]) err(T, 'needs', NEED[r], r, 'has', count[r] ?? 0);
  for (let n = 1; n <= 13; n++) if (!ns.has(n)) err(T, 'no player wears', n);
}
console.log(bad ? `${bad} problems` : `OK: ${L.teams.length} teams, ${L.teams.reduce((a, t) => a + t.squad.length, 0)} players`); process.exit(bad ? 1 : 0);

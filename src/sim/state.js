// Copying a match to another device, and changing who is playing while it runs.
import { newController } from './control.js';
// Everything that decides what happens next. Left out: what step() works out again by itself.
export function saveMatch(m) { const { pred, events, steered, ...rest } = m; return rest; }
// Turns a saved copy back into a match that step() can carry on with. Pass `into` to reuse an object.
export function loadMatch(saved, into = {}) { for (const k of Object.keys(into)) if (!(k in saved)) delete into[k]; return Object.assign(into, structuredClone(saved), { pred: [], predT: 0, events: [], steered: {} }); }
// people: [{ team, name }]. Anyone already playing carries on, the computer takes over from the rest.
export function setHumans(m, people) {
  m.controllers = people.map((h) => m.controllers.find((c) => c.name === h.name && c.team === h.team) ?? newController(h.team, h.name)); m.human = [0, 1].map((t) => m.controllers.some((c) => c.team === t)); m.steered = {};
  const g = m.goalKick; if (g) { const i = m.controllers.findIndex((c) => c.team === g.team); if (i !== g.ctrl) { g.ctrl = i; g.human = i >= 0; } } // whoever is there now takes the kick
}

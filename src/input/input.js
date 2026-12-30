// Turns keyboard, touch and gamepad into the small input object the match understands.
import { emptyInput } from '../sim/index.js';

export const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyJ: 'pass', KeyZ: 'pass', KeyK: 'kick', KeyX: 'kick', Space: 'kick',
  KeyL: 'bomb', KeyC: 'bomb', KeyI: 'step', KeyV: 'step', KeyF: 'drop', KeyG: 'drop',
};
const PLAY1 = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5 }; // set plays from the digit keys (one player, or player 1)
// Two players share the keyboard: set A for player 1, set B for player 2 (SPEC 7.1). Digits 6-0 are player 2's plays.
const P1 = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', ShiftLeft: 'sprint', KeyF: 'pass', KeyG: 'kick', KeyH: 'bomb', KeyT: 'step', KeyR: 'drop' };
const P2 = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'sprint', KeyJ: 'pass', KeyK: 'kick', KeyL: 'bomb', KeyI: 'step', KeyO: 'drop' };
const PLAY2 = { Digit6: 1, Digit7: 2, Digit8: 3, Digit9: 4, Digit0: 5 };
const ALL = { ...KEYS, ...P1, ...P2, ...PLAY1, ...PLAY2 };
const PADS = [[12, 1], [14, 2], [15, 3], [13, 4], [11, 5]]; // game controller: d-pad up, left, right, down, and right stick press = plays 1 to 5
const ONE = { ...PLAY1, Digit6: 6, Digit7: 7, Digit8: 8, Digit9: 11, Digit0: 12, Minus: 13 }; // on his own at the keyboard, one person has all eight
const CHIPS = { attack: ['Hit-up', 'To the top', 'To the bottom', 'Inside', 'Out back', 'Block', 'Go wide', 'Dart'], defence: ['Slide', 'Rush up', 'Umbrella', 'Drop back'] }, ASK = { attack: 'Your next play', defence: 'How your team defends' };
const blank = () => ({ ...emptyInput(), play: 0 });
const BUTTONS = ['pass', 'bomb', 'kick', 'step', 'drop'], PADDLES = [...BUTTONS, 'sprint'];
const LABELS = { // what the pads say: with the ball, without it, kicking at goal, and when there is nothing to press
  play: { sprint: 'Sprint', pass: 'Pass', bomb: 'Bomb', kick: 'Kick', step: 'Step', drop: '1 pt' },
  defend: { sprint: 'Sprint', pass: 'Switch', bomb: 'Dive', kick: 'Tackle', step: 'Big hit' },
  ingoal: { pass: 'TOUCH DOWN', bomb: 'TOUCH DOWN', kick: 'TOUCH DOWN', step: 'TOUCH DOWN', sprint: 'TOUCH DOWN' }, goalkick: { kick: 'Kick' }, goalpower: { kick: 'KICK!' }, watch: {},
};

export class Input {
  constructor(layer) {
    this.raw = {}; this.rawTap = {}; this.tapped = {}; this.tPlay = 0; this.gp = [{}, {}]; this.stick = { x: 0, z: 0, far: false }; this.touch = {}; this.active = false; this.onPause = () => {}; this.usedTouch = matchMedia('(pointer: coarse)').matches;
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.onPause(); return e.preventDefault(); }
      if (!ALL[e.code] || e.metaKey || e.ctrlKey) return;
      e.preventDefault(); if (!e.repeat) { this.raw[e.code] = true; this.rawTap[e.code] = true; this.setTouch(false); }
    });
    addEventListener('keyup', (e) => { this.raw[e.code] = false; });
    addEventListener('blur', () => this.clear());
    this.layer = layer; this.buildTouch();
  }
  setTouch(on) { if (this.usedTouch !== on) { this.usedTouch = on; this.layer.classList.toggle('show', on && this.active); } }
  setActive(on) { this.active = on; this.clear(); this.layer.classList.toggle('show', on && this.usedTouch); }
  clear() { this.setRun(false); this.raw = {}; this.rawTap = {}; this.tapped = {}; this.tPlay = 0; this.touch = {}; this.stick = { x: 0, z: 0, far: false }; this.stickId = null; this.base?.classList.remove('on'); this.btns && Object.values(this.btns).forEach((b) => b.classList.remove('down')); }
  // The chips above the pads: plays with the ball ('attack'), how to defend without it ('defence'), or none. lit: the one that is on.
  setPlays(kind, lit = 0) {
    if (this.plays !== kind) { this.plays = kind; this.layer.classList.toggle('calls', !!kind); if (kind) { this.bar.firstChild.textContent = ASK[kind]; this.chips.forEach((c, i) => { c.textContent = CHIPS[kind][i] ?? ''; c.hidden = !CHIPS[kind][i]; }); this.sideA = null; } this.lit = -1; }
    if (this.lit !== lit) { this.lit = lit; this.chips.forEach((c, i) => c.classList.toggle('lit', i + 1 === lit)); }
  }

  buildTouch() {
    const L = this.layer;
    L.innerHTML = '<div class="stickzone"><div class="stick"><i></i></div></div><div class="pads"></div><div class="playbar"><small>Your next play</small></div>';
    const zone = L.querySelector('.stickzone'), base = (this.base = L.querySelector('.stick')), nub = base.querySelector('i'), pads = L.querySelector('.pads'), bar = (this.bar = L.querySelector('.playbar')); this.chips = [];
    CHIPS.attack.forEach((t, i) => { const b = document.createElement('div'); b.className = 'playchip'; b.textContent = t; bar.append(b); this.chips.push(b); b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.tPlay = i + 1; b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 160); }); });
    let ox = 0, oy = 0; const R = 52;
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId != null) return; e.preventDefault(); this.stickId = e.pointerId; zone.setPointerCapture(e.pointerId);
      ox = e.clientX; oy = e.clientY; base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('on'); nub.style.transform = '';
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return; e.preventDefault();
      let x = e.clientX - ox, y = e.clientY - oy; const d = Math.hypot(x, y);
      if (d > R * 1.5) { ox += x * (1 - (R * 1.5) / d); oy += y * (1 - (R * 1.5) / d); base.style.left = ox + 'px'; base.style.top = oy + 'px'; x = e.clientX - ox; y = e.clientY - oy; } // the stick follows a wandering thumb
      const n = Math.min(1, d / R), k = d > 7 ? n / Math.max(d, 1) : 0;
      this.stick = { x: x * k, z: y * k, far: d > R * 1.18 }; base.classList.toggle('sprint', this.stick.far);
      nub.style.transform = `translate(${x * 0.8}px,${y * 0.8}px)`;
    });
    const end = (e) => { if (e.pointerId !== this.stickId) return; this.stickId = null; this.stick = { x: 0, z: 0, far: false }; base.classList.remove('on', 'sprint'); if (e.timeStamp - (this.runAt ?? 0) > 350) this.setRun(false); };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    this.btns = {};
    for (const k of PADDLES) {
      const b = document.createElement('div'); b.className = 'pad ' + k; b.innerHTML = '<b></b>'; pads.append(b); this.btns[k] = b;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); if (k === 'sprint' && this.now !== 'ingoal') return this.run(e.timeStamp); if (k === 'sprint') this.tapped.pass = true; this.touch[k] = true; this.tapped[k] = true; b.classList.add('down'); });
      const up = (e) => { e.preventDefault(); if (k === 'sprint') { if (e.timeStamp - this.runAt > 350) this.setRun(false); return; } this.touch[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setTouch(true); }, true);
    this.mode('play');
  }
  mode(name) { // 'play' with the ball, 'defend' without it, 'goalkick', 'watch'
    if (this.now === name) return; this.now = name; const t = LABELS[name];
    for (const k of PADDLES) { this.btns[k].firstChild.textContent = t[k] ?? ''; this.btns[k].classList.toggle('off', !t[k]); if (!t[k]) this.lift(k); }
    for (const n in LABELS) this.layer.classList.toggle(n, n === name);
  }
  // Sprint: a tap switches it on or off; held down, it lasts as long as the thumb is on it. Letting go of the stick ends it.
  run(at) { this.runAt = at; this.setRun(!this.running); }
  setRun(on) { this.running = on; this.btns?.sprint.classList.toggle('lit', on); }
  setEnergy(v) { const q = Math.round(v * 40) / 40; if (this.energy !== q) { this.energy = q; this.btns.sprint.style.setProperty('--e', q); this.btns.sprint.classList.toggle('low', q < 0.25); } }
  setSides([a, b]) { if (this.plays === 'attack' && this.sideA !== a) { this.sideA = a; const c = this.chips; c[1].textContent = a; c[2].textContent = b; } } // which way far and near are on the screen
  setDrop(on) { if (this.dropOn !== on) { this.dropOn = on; this.layer.classList.toggle('drop', on); if (!on) this.lift('drop'); } }
  lift(k) { if (k === 'sprint') this.setRun(false); this.touch[k] = false; this.btns[k].classList.remove('down'); } // a pad that disappears under the thumb is let go

  gamepads() { return [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected && p.mapping === 'standard'); }
  // The keys of one player: `map` gives movement and buttons, `plays` the digit keys. A tap that began and ended between two steps still counts.
  press(map, plays) {
    const o = blank(), h = {}, t = {}, raw = this.raw, tap = this.rawTap;
    for (const c in map) { const k = map[c]; if (raw[c]) h[k] = true; if (tap[c]) { t[k] = true; tap[c] = false; } }
    for (const c in plays) if (tap[c]) { o.play = plays[c]; tap[c] = false; }
    o.x = (h.right ? 1 : 0) - (h.left ? 1 : 0); o.z = (h.down ? 1 : 0) - (h.up ? 1 : 0);
    if (o.x && o.z) { o.x *= Math.SQRT1_2; o.z *= Math.SQRT1_2; }
    o.sprint = !!h.sprint;
    for (const k of BUTTONS) o[k] = !!h[k] || !!t[k];
    return o;
  }
  // Adds the touch pads (player 1 only) and a game controller to a player's keys. `slot` keeps the d-pad's last press apart per controller.
  finish(o, touch, g, slot) {
    if (touch) {
      if (this.stickId != null) { o.x = this.stick.x; o.z = this.stick.z; }
      o.sprint = o.sprint || this.stick.far || !!this.running;
      for (const k of BUTTONS) o[k] = o[k] || !!this.touch[k] || !!this.tapped[k];
      this.tapped = {};
      if (this.tPlay) { o.play = this.tPlay; this.tPlay = 0; }
    }
    let now = 0;
    if (g) {
      if (Math.hypot(g.axes[0], g.axes[1]) > 0.2) { o.x = g.axes[0]; o.z = g.axes[1]; }
      const d = (i) => g.buttons[i]?.pressed; o.pass ||= d(0); o.kick ||= d(1) || d(2); o.bomb ||= d(3); o.step ||= d(4); o.drop ||= d(6); o.sprint ||= d(5) || d(7);
      now = PADS.find(([i]) => d(i))?.[1] ?? 0;
    }
    const st = this.gp[slot]; if (now && now !== st.p) o.play = now; st.p = now;
    return o;
  }
  read() { return this.finish(this.press(KEYS, ONE), true, this.gamepads()[0] ?? null, 0); }
  // One input per local player. One player: the same as read(). Two: a controller each, or the keyboard as set A (player 1)
  // and set B (player 2); touch is player 1's.
  readAll(n = 1) {
    if (n < 2) return [this.read()];
    const pads = this.gamepads(), two = pads.length >= 2, a = this.press(P1, PLAY1), b = this.press(P2, PLAY2);
    const p1 = two ? this.finish(blank(), true, pads[0], 0) : this.finish(a, true, null, 0);
    const p2 = pads.length ? this.finish(blank(), false, two ? pads[1] : pads[0], 1) : b;
    return [p1, p2];
  }
}

// iPhone and iPad zoom on fast double taps and pinches even when told not to. Stop both.
export function stopZoom() {
  const no = (e) => e.preventDefault(), opt = { passive: false };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, no, opt);
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, opt);
  let last = 0, sx = 0, sy = 0;
  document.addEventListener('touchstart', (e) => { sx = e.changedTouches[0].clientX; sy = e.changedTouches[0].clientY; if (e.target.closest?.('#touch, canvas')) e.preventDefault(); }, opt);
  document.addEventListener('touchend', (e) => {
    const now = Date.now(), fast = now - last < 400, t = e.changedTouches[0], moved = Math.hypot(t.clientX - sx, t.clientY - sy) > 10; last = now;
    if (!fast || moved || !e.cancelable) return;
    if (e.target.closest?.('input, select')) return;
    e.preventDefault(); // cancels the zoom, and the click with it, so press the button ourselves
    e.target.closest?.('button, a, [data-tap]')?.click();
  }, opt);
}

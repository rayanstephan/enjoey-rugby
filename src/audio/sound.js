// Match sounds, made on the device: crowd, kicks, tackles, whistle, siren and posts. No recordings to download.
const AC = window.AudioContext || window.webkitAudioContext;
export class Sound {
  constructor() { this.on = true; try { this.on = localStorage.getItem('enjoey.sound') !== 'off'; } catch { /* default on */ } }
  // Browsers only allow sound after a tap or key press.
  unlock() {
    if (!AC) return;
    if (!this.c) this.build();
    if (this.c.state !== 'running') this.c.resume?.().catch(() => {});
  }
  setOn(v) { this.on = v; try { localStorage.setItem('enjoey.sound', v ? 'on' : 'off'); } catch { /* ignore */ } if (this.out) this.out.gain.setTargetAtTime(v ? 0.9 : 0, this.c.currentTime, 0.05); }
  build() {
    const c = (this.c = new AC()); this.out = c.createGain(); this.out.gain.value = this.on ? 0.9 : 0;
    const lim = c.createDynamicsCompressor(); this.out.connect(lim); lim.connect(c.destination);
    const n = c.sampleRate * 4, buf = (this.noise = c.createBuffer(1, n, c.sampleRate)), d = buf.getChannelData(0); let l = 0;
    for (let i = 0; i < n; i++) { l = l * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = l; }
    // Crowd: three bands of noise that swell separately.
    this.crowd = c.createGain(); this.crowd.gain.value = 0; this.crowd.connect(this.out);
    this.bands = [[420, 0.9, 0.5], [900, 1.1, 0.34], [2100, 0.8, 0.1]].map(([f, q, g], i) => {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.8 + i * 0.17; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const v = c.createGain(); v.gain.value = g;
      const o = c.createOscillator(), og = c.createGain(); o.frequency.value = 0.11 + i * 0.07; og.gain.value = g * 0.35; o.connect(og); og.connect(v.gain); o.start();
      s.connect(b); b.connect(v); v.connect(this.crowd); s.start(0, i); return b;
    });
  }
  level(joy) { if (this.c) { const t = this.c.currentTime; this.crowd.gain.setTargetAtTime(0.1 + joy * 0.75, t, joy > 0.6 ? 0.15 : 0.9); this.bands[0].frequency.setTargetAtTime(420 + joy * 260, t, 0.4); } }
  quiet() { if (this.c) this.crowd.gain.setTargetAtTime(0, this.c.currentTime, 0.3); }
  thump(p = 0.5, f = 150, len = 0.12) {
    if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f + p * 60, t); o.frequency.exponentialRampToValueAtTime(48, t + len); g.gain.setValueAtTime(0.22 + p * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + 0.02);
    this.hiss(0.05 + p * 0.14, 1800, 0.05);
  }
  hiss(v, f, len) { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random() * 3, len + 0.05); }
  whistle(times = 1, long = 0.35) {
    if (!this.c) return; const c = this.c; let t = c.currentTime + 0.02;
    for (let i = 0; i < times; i++) { const L = i === times - 1 ? long * 1.6 : long, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + L); g.gain.linearRampToValueAtTime(0, t + L + 0.04); g.connect(this.out);
      for (const f of [2350, 2480]) { const o = c.createOscillator(), w = c.createOscillator(), wg = c.createGain(); o.type = 'triangle'; o.frequency.value = f; w.frequency.value = 38; wg.gain.value = 70; w.connect(wg); wg.connect(o.frequency); o.connect(g); o.start(t); w.start(t); o.stop(t + L + 0.05); w.stop(t + L + 0.05); } t += L + 0.14; }
  }
  ping() { if (!this.c) return; const c = this.c, t = c.currentTime; for (const [f, v] of [[720, 0.25], [1530, 0.12], [2710, 0.06]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.62); } }
  // A crowd voice: noise through a mouth-like filter that slides from one pitch to another.
  voice(v, f0, f1, len, rise = 0.12) {
    if (!this.c) return; const c = this.c, t = c.currentTime;
    for (const [m, g0, q] of [[1, 1, 2.2], [2.3, 0.35, 3]]) {
      const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0 * m, t); b.frequency.exponentialRampToValueAtTime(f1 * m, t + len);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(v * g0, t + rise); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random() * 3); s.stop(t + len + 0.05);
    }
  }
  ooh(v = 0.7) { this.voice(v, 520, 340, 0.75); }
  // A drum roll while the bunker checks: quick low thumps until the verdict (stopRoll) or the end of the roll.
  roll(len = 3.2) { this.stopRoll(); if (!this.c || !this.on) return; const end = performance.now() + len * 1000; this.rollT = setInterval(() => { if (performance.now() > end) this.stopRoll(); else this.thump(0.12, 96, 0.06); }, 75); }
  stopRoll() { clearInterval(this.rollT); this.rollT = 0; }
  cheer(v = 0.9) { this.voice(v, 620, 980, 1.5, 0.2); }
  groan(v = 0.7) { this.voice(v, 460, 230, 1.2, 0.18); }
  roar() { this.voice(1.5, 560, 900, 3.2, 0.25); this.hiss(0.3, 3200, 0.5); }
  siren() { // two tones, low and high, twice
    if (!this.c) return; const c = this.c, t0 = c.currentTime + 0.02, L = 0.42, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; lp.connect(g); g.connect(this.out);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.13, t0 + 0.05); g.gain.setValueAtTime(0.13, t0 + L * 4 - 0.1); g.gain.linearRampToValueAtTime(0, t0 + L * 4);
    for (const d of [0, 4]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = d * 3; for (let i = 0; i < 4; i++) o.frequency.setValueAtTime(i % 2 ? 466 : 370, t0 + i * L); o.connect(lp); o.start(t0); o.stop(t0 + L * 4 + 0.05); }
  }
  onEvents(ev) {
    let blow = 0; // one whistle at a time, the longest that was asked for
    const has = (t) => ev.some((e) => e.type === t);
    for (const e of ev) switch (e.type) {
      case 'pass': this.hiss(e.long ? 0.12 : 0.08, 1100, 0.14); break;
      case 'catch': this.thump(e.high ? 0.22 : 0.08, 180, 0.06); break;
      case 'kick': this.thump(0.4 + Math.min(1, e.power ?? 0.5) * 0.55, 130, 0.16); break;
      case 'bounce': this.thump(Math.min(0.3, e.power / 30), 120, 0.07); break;
      case 'tackle': this.thump(e.big ? 0.95 : 0.42, e.big ? 85 : 105, e.big ? 0.24 : 0.14); this.hiss(e.big ? 0.3 : 0.14, 600, 0.18); if (e.big) this.ooh(); break;
      case 'break': case 'miss': this.thump(0.2, 120, 0.08); break;
      case 'step': this.hiss(0.05, 900, 0.1); break;
      case 'knockon': this.thump(0.28, 200, 0.07); this.groan(0.35); blow = Math.max(blow, 0.16); break;
      case 'loose': this.thump(0.28, 200, 0.07); break;
      case 'linebreak': case 'intercept': this.voice(0.6, 480, 760, 1.1); break;
      case 'post': this.ping(); this.ooh(0.5); break;
      case 'try': this.roar(); blow = 0.8; break;
      case 'goal': if (e.good) this.cheer(e.kind === 'field' ? 1.1 : 0.8); else this.groan(); break;
      case 'heldup': this.ooh(0.6); blow = Math.max(blow, 0.2); break;
      case 'fire': this.cheer(1); break;
      case 'forward': case 'scrum': case 'handover': case 'penalty': case 'sinbin': case 'dead': case 'touch': blow = Math.max(blow, e.type === 'penalty' ? 0.32 : 0.14); break;
      case 'whistle': blow = Math.max(blow, e.long ? 0.6 : 0.14); break;
      case 'bunker': this.stopRoll(); if (e.verdict === 'try') this.cheer(0.95); else if (e.verdict) this.groan(0.9); break;
      case 'siren': this.siren(); this.rang = true; break;
      case 'kickoff': this.rang = false; break;
      case 'half': case 'full': if (!this.rang && !has('siren')) this.siren(); else blow = 0.8; this.rang = false; break;
    }
    if (blow && this.c && this.c.currentTime > (this.blown ?? 0)) { this.blown = this.c.currentTime + blow * 1.6 + 0.25; this.whistle(1, blow); }
  }
}

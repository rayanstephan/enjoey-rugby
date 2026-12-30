// Joins rooms to the game: adds "Play with friends" to the App in main.js. Up to four people, each on their own device, on either side in
// any mix; a side with nobody on it is played by the computer, and so is everybody no person is steering.
import { findTeam } from '../data/teams.js';
import { cleanCode, CODE_LENGTH, GAME, MAX_PEOPLE, NICKS } from './protocol.js';
import { canPlay } from './config.js';
import { Friends, SORRY } from './friends.js';
import { GuestGame, HostGame } from './games.js';
import { buildMatch, cleanSettings, makeGo, packStar } from './setup.js';
import { levelNow } from '../data/progress.js';
const remember = (code) => { try { const u = new URL(location.href); if (code) u.searchParams.set('join', code); else u.searchParams.delete('join'); history.replaceState(null, '', u.href); } catch { /* fine without */ } };
const extra = {
  // A shared link opens the room straight away. Reloading the page comes back to it too.
  followLink() { const q = new URLSearchParams(location.search), c = cleanCode(q.get('join')); if (!canPlay()) return false; if (c.length === CODE_LENGTH) { this.joinRoom(c); return true; } if (q.has('friends')) { this.go('online'); return true; } return false; },
  myStar(ridiculous = !!this.star.ridiculous) { return packStar({ ...this.star, ridiculous }, this.opts.star, levelNow()); },
  line2room() { return (this.friends = new Friends({ room: (r) => this.onRoom(r), frame: (b) => this.onFrame(b), end: (why) => this.roomEnded(why), link: (up) => { if (up && this.game instanceof GuestGame) this.game.newHost(); if (this.screen === 'room' && this.mode === 'menu') this.go('room'); } })); },
  makeRoom() { this.roomNote = ''; this.go('joining'); this.line2room().make(this.myStar(), 0); },
  joinRoom(code) { this.roomNote = ''; this.go('joining'); this.line2room().join(code, this.myStar(), 1 + Math.floor(Math.random() * (NICKS.length - 1))); },
  dropOnline() { this.playing = null; this.early = []; this.game = null; remember(null); if (this.mode !== 'menu') this.leave(); },
  leaveRoom() { this.friends?.leave(); this.friends = null; this.dropOnline(); this.go('online'); },
  roomEnded(why) { this.friends = null; this.dropOnline(); this.go('online', SORRY[why] ?? SORRY.bad); },
  // --- the room
  roomSettings() { const o = this.opts; return cleanSettings(this.friends?.room?.settings ?? { format: o.format, rules: o.rules, half: o.half, difficulty: o.difficulty, weather: o.weather, ridiculous: !!this.star.ridiculous, clubs: [this.teams[0].id, this.teams[1].id] }); },
  setRoom({ club, ...o }) { const s = { ...this.roomSettings(), ...o }; if (club) s.clubs = s.clubs.map((c, i) => (i === club[0] ? club[1] : c)); this.friends.room.settings = s; this.friends.say({ t: 'settings', settings: s }); },
  startRoom() { const f = this.friends, s = this.roomSettings(), me = this.myStar(s.ridiculous); f.say({ t: 'me', me }); f.say({ t: 'start', go: makeGo(s, { ...f.me, me }) }); },
  // --- news from the server
  async onRoom(r) {
    const f = this.friends; if (!f) return; remember(r.code);
    if (r.settings && r.settings.game !== GAME) { f.leave(); return this.roomEnded(r.settings.game ? 'old' : 'none'); }
    if (r.people.findIndex((p) => p.id === f.you) >= MAX_PEOPLE) { f.leave(); return this.roomEnded('full'); }
    if (f.host && !r.settings) this.setRoom({});
    if (r.phase === 'match') { if (this.playing !== r.go.seed) await this.startOnline(r.go); else this.roles(); return; }
    this.playing = null; if (this.mode === 'match' && this.game) this.backToRoom();
    if (this.mode !== 'menu') return;
    this.roomClubs = await Promise.all(this.roomSettings().clubs.map((id) => findTeam(id).catch(() => null)));
    if (this.friends !== f || this.mode !== 'menu' || !['room', 'joining', 'online', 'home'].includes(this.screen)) return;
    const a = document.activeElement; if (this.screen === 'room' && a?.tagName === 'SELECT') a.addEventListener('blur', () => { if (this.screen === 'room' && this.mode === 'menu') this.go('room'); }, { once: true }); else this.go('room'); // do not close a list someone is choosing from
  },
  async startOnline(go) {
    const f = this.friends; this.playing = go.seed; this.early = []; this.building = true; let b;
    try { b = await buildMatch(go); await this.realReady; } catch (e) { console.error(e); this.building = false; f.leave(); return this.roomEnded('net'); }
    this.building = false; if (this.friends !== f || this.playing !== go.seed) return;
    this.game = f.host ? new HostGame(f, b.match) : new GuestGame(f, b.match); this.epoch = f.room.epoch; this.beginOnline(b); for (const x of this.early) this.game.onFrame(x); this.early = [];
  },
  onFrame(b) { if (this.building) { if (this.early.length < 400) this.early.push(b); } else if (this.game) this.game.onFrame(b); },
  // Who runs the match can change while it is on.
  roles() {
    const f = this.friends, g = this.game; if (this.building || !g) return;
    if (g instanceof GuestGame && f.host) this.game = g.toHost(); else if (g instanceof HostGame && !f.host) this.game = g.toGuest(); else if (g instanceof GuestGame && this.epoch !== f.room.epoch) g.newHost();
    this.epoch = f.room.epoch; this.match = this.view.m = this.game.match; this.game.people();
  },
  watchHost() { const g = this.game, f = this.friends, now = performance.now(); if (!(g instanceof GuestGame) || !f?.up) return; if (now - g.heard > (g.synced ? 3000 : 9000) && now - (this.asked ?? 0) > 2000) { this.asked = now; f.say({ t: 'nohost' }); } },
  onlineOver() { const m = this.match, t = this.matchTeams; this.roomNote = `Full time: ${t[0].nick ?? t[0].name} ${m.score[0]}, ${t[1].nick ?? t[1].name} ${m.score[1]}.`; if (this.game instanceof HostGame) this.friends?.say({ t: 'lobby' }); },
  backToRoom() { this.game = null; this.leave(); this.screen = 'room'; },
};
export const withFriends = (proto) => Object.assign(proto, extra);

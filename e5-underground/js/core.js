// Ortak yardımcılar: olaylar, girdi, profil, parça akışı (chunk streaming)
import { CARS, defaultTuning } from './specs.js';
export class Emitter { constructor() { this.m = {}; } on(e, f) { (this.m[e] ||= []).push(f); return () => { this.m[e] = this.m[e].filter(g => g !== f); }; } emit(e, d) { for (const f of this.m[e] || []) { try { f(d); } catch (x) { console.error('event', e, x); } } } }
export class Input {
  constructor() {
    this.k = new Set(); this.pressed = new Set(); this.touch = { steer: 0, throttle: 0, brake: 0, nitro: false, hand: false }; this.steer = 0; this.enabled = true; this.padPrev = {};
    addEventListener('keydown', e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; if (!e.repeat) this.pressed.add(e.code); this.k.add(e.code); if (/^(Arrow|Space|Tab)/.test(e.code) && !document.body.classList.contains('menu-open')) e.preventDefault(); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
  }
  hit(c) { return this.pressed.has(c); } endFrame() { this.pressed.clear(); }
  /** Fizik denetimleri: throttle, brake 0..1, steer -1..1 (+ sağ), hand, nitro, shiftUp, shiftDown */
  read(dt, speed) {
    const k = this.k, h = (...a) => a.some(c => k.has(c)), t = this.touch, o = { throttle: h('ArrowUp', 'KeyW') ? 1 : t.throttle, brake: h('ArrowDown', 'KeyS') ? 1 : t.brake, hand: h('Space') || t.hand, nitro: h('ShiftLeft', 'ShiftRight') || t.nitro, shiftUp: this.hit('KeyE'), shiftDown: this.hit('KeyQ') };
    let tgt = (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0), analog = false; if (t.steer) { tgt = t.steer; analog = true; }
    const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (g) { const b = i => g.buttons[i]?.value || 0, e = (i, c) => { const v = b(i) > .5; if (v && !this.padPrev[i]) this.pressed.add(c); this.padPrev[i] = v; return v; }; o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.hand ||= b(0) > .5; o.nitro ||= b(1) > .5 || b(5) > .5; if (Math.abs(g.axes[0]) > .12) { tgt = Math.sign(g.axes[0]) * ((Math.abs(g.axes[0]) - .12) / .88) ** 1.4; analog = true; } e(3, 'KeyC'); e(9, 'Escape'); e(8, 'KeyR'); if (e(2, 'KeyE')) o.shiftUp = this.hit('KeyE'); if (e(4, 'KeyQ')) o.shiftDown = this.hit('KeyQ'); }
    const rate = analog ? 9 : tgt === 0 || tgt * this.steer < 0 ? 6.5 : 3.4 - Math.min(1.5, speed / 45); this.steer += Math.max(-rate * dt, Math.min(rate * dt, tgt - this.steer)); o.steer = this.steer; return o;
  }
}
const KEY = 'e5-underground-v1';
export function loadProfile() {
  let p = null; try { p = JSON.parse(localStorage.getItem(KEY)); } catch { }
  const d = { money: 15000, rep: 0, car: 'simsek', tuning: Object.fromEntries(CARS.map(c => [c.id, defaultTuning(c.id)])), done: {}, best: {}, stats: { km: 0, races: 0, wins: 0, topSpeed: 0, radar: 0 }, settings: { quality: 'auto', weather: 'islak', music: 0.55, sfx: 0.85, auto: true, camera: 0, traffic: 1, units: 'kmh', shake: true, reflections: true } };
  if (p) { for (const k of ['money', 'rep', 'car', 'done', 'best']) if (p[k] != null) d[k] = p[k]; Object.assign(d.stats, p.stats); Object.assign(d.settings, p.settings); for (const c of CARS) if (p.tuning?.[c.id]) { const t = p.tuning[c.id]; d.tuning[c.id] = { ...d.tuning[c.id], ...t, perf: { ...d.tuning[c.id].perf, ...t.perf } }; } }
  d.save = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { } }; return d;
}
/** s ekseni boyunca parça akışı. build(i, s0, s1) -> THREE.Object3D|null ; nesne scene'e eklenir. Bir karede en çok `budget` parça kurulur. */
export class ChunkStreamer {
  constructor(ctx, { size = 250, ahead = 1800, behind = 500, budget = 1, build, dispose }) { Object.assign(this, { ctx, size, ahead, behind, budget, build, disposeCb: dispose }); this.live = new Map(); ctx.streamers.push(this); }
  update(s, dir = 1, force = false) {
    const scale = this.ctx.viewScale || 1, a = this.ahead * scale, b = this.behind, lo = Math.max(0, Math.floor((s - (dir > 0 ? b : a)) / this.size)), hi = Math.min(Math.floor((this.ctx.track.length - 1) / this.size), Math.floor((s + (dir > 0 ? a : b)) / this.size));
    for (const [i, o] of this.live) if (i < lo - 1 || i > hi + 1) { if (o) { this.ctx.scene.remove(o); if (this.disposeCb) this.disposeCb(i, o); else o.traverse(m => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); } this.live.delete(i); }
    const c = Math.floor(s / this.size), want = []; for (let i = lo; i <= hi; i++) if (!this.live.has(i)) want.push(i); want.sort((p, q) => Math.abs(p - c) - Math.abs(q - c));
    let n = force ? Infinity : this.budget; for (const i of want) { if (n-- <= 0) break; let o = null; try { o = this.build(i, i * this.size, Math.min(this.ctx.track.length, (i + 1) * this.size)); } catch (e) { console.error('chunk', i, e); } this.live.set(i, o); if (o) this.ctx.scene.add(o); }
    return want.length;
  }
}
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(2).padStart(5, '0'); }

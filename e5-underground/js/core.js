// Ortak yardımcılar: olaylar, girdi, profil, parça akışı (chunk streaming)
import { CARS, defaultTuning } from './specs.js';
export class Emitter { constructor() { this.m = {}; } on(e, f) { (this.m[e] ||= []).push(f); return () => { this.m[e] = this.m[e].filter(g => g !== f); }; } emit(e, d) { for (const f of this.m[e] || []) { try { f(d); } catch (x) { console.error('event', e, x); } } } }
/** Atanabilir tuşlar. Her eylemin ilk kodu değiştirilebilir ana tuşudur; `alt` kodları (oklar, Esc, sağ Shift) başka eyleme verilmedikçe hep çalışır. */
export const ACTIONS = [
  { id: 'gas', name: 'Gaz', key: 'KeyW', alt: ['ArrowUp'] }, { id: 'brake', name: 'Fren, geri vites', key: 'KeyS', alt: ['ArrowDown'] }, { id: 'left', name: 'Sola', key: 'KeyA', alt: ['ArrowLeft'] }, { id: 'right', name: 'Sağa', key: 'KeyD', alt: ['ArrowRight'] },
  { id: 'handbrake', name: 'El freni', key: 'Space' }, { id: 'nitro', name: 'Nitro', key: 'ShiftLeft', alt: ['ShiftRight'] }, { id: 'shiftUp', name: 'Vites yükselt', key: 'KeyE' }, { id: 'shiftDown', name: 'Vites düşür', key: 'KeyQ' },
  { id: 'camera', name: 'Kamera değiştir', key: 'KeyC' }, { id: 'lookBack', name: 'Arkaya bak', key: 'KeyB' }, { id: 'reset', name: 'Yola dön', key: 'KeyR' }, { id: 'uturn', name: 'Karşı yöne geç', key: 'KeyT' },
  { id: 'map', name: 'Harita', key: 'KeyM' }, { id: 'horn', name: 'Korna', key: 'KeyH' }, { id: 'flash', name: 'Selektör', key: 'KeyF' }, { id: 'pause', name: 'Duraklat', key: 'KeyP', alt: ['Escape'] }];
const ACT = Object.fromEntries(ACTIONS.map(a => [a.id, a]));
/** Eylemin şu anki ana tuşu (fiziksel kod) */
export const keyOf = (keys, id) => keys?.[id] || ACT[id].key;
/** Eylemin çalışan bütün tuşları, ana tuş önce */
export function keysOf(keys, id) { const main = keyOf(keys, id), o = [main]; if (id === 'nitro' && main !== ACT.nitro.key) return o; for (const c of ACT[id].alt || []) if (!ACTIONS.some(a => keyOf(keys, a.id) === c)) o.push(c); return o; }
const NAMES = { Space: 'Boşluk', ShiftLeft: 'Shift', ShiftRight: 'Sağ Shift', ControlLeft: 'Ctrl', ControlRight: 'Sağ Ctrl', AltLeft: 'Alt', AltRight: 'AltGr', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Num Enter', Backspace: 'Geri sil', Tab: 'Tab', CapsLock: 'Caps', Delete: 'Del', PageUp: 'PgUp', PageDown: 'PgDn', NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num /', NumpadDecimal: 'Num ,' };
let layout = null; try { navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; }, () => { }); } catch { }
/** Tuşun ekranda görünen adı; harfler klavye düzenine göre (Türkçe Q/F) */
export function keyName(c) { if (NAMES[c]) return NAMES[c]; if (/^Numpad\d$/.test(c)) return 'Num ' + c.slice(6); const l = layout?.get(c); return l ? l.toLocaleUpperCase('tr') : c.replace(/^(Key|Digit)/, ''); }

/** Sürüş yardımları. Araç fiziği yalnız oyuncunun denetimleriyle gelen `c.as` nesnesini okur; rakipler, pilot ve ölçümler yardımsızdır.
 *  yd: yalpa hızı geri beslemesi, lane: yola paralel tutma, ctr: şerit ortasına yumuşak çekiş, tc: izin verilen arka/ön kayma, esc: denge kontrolü, abs, cat: kaymada ters direksiyonun aşırısını törpüleme, arc: fiziğin kendi drift desteği, cs: tekerin kayma yönüne kendiliğinden dönmesi */
export const ASSIST = {
  kolay:    { id: 'kolay', yd: .10, lane: 1, damp: 1.5, max: .30, ctr: 1, tc: 1.05, esc: 6, abs: 1, cat: .3, arc: 1.15, cs: .9, pwr: 0 },
  normal:   { id: 'normal', yd: .07, lane: .5, damp: .7, max: .16, ctr: 0, tc: 1.3, esc: 0, abs: 1, cat: .45, arc: 1, cs: .8, pwr: .5 },
  gercekci: { id: 'gercekci', yd: 0, lane: 0, damp: 0, max: 0, ctr: 0, tc: 0, esc: 0, abs: 0, cat: 0, arc: .35, cs: .55, pwr: 1 },
};
// drift yarışında gazla kaydırma ve ters direksiyon serbest
const DRIFT = Object.fromEntries(Object.entries(ASSIST).map(([k, a]) => [k, k === 'gercekci' ? a : { ...a, tc: 0, esc: 0, pwr: 1, cat: .85, arc: 1 }]));
const sm01 = (x, a, b) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
export class Input {
  constructor() {
    this.k = new Set(); this.pressed = new Set(); this.touch = { steer: 0, throttle: 0, brake: 0, nitro: false, hand: false }; this.steer = 0; this.enabled = true; this.padPrev = {}; this.capture = null;
    this.gas = this.brk = this.holdT = this.last = 0; this.o = { throttle: 0, brake: 0, steer: 0, hand: false, nitro: false, shiftUp: false, shiftDown: false, as: null }; this.setKeys({});
    // k ve pressed kanonik kodları tutar: tuş değiştirilse de öteki modüller input.k.has('KeyB'), input.hit('KeyH') ile okumayı sürdürür
    addEventListener('keydown', e => {
      if (this.capture) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.capture(e.code); return; }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; this._mods(e); const c = this.map(e.code); if (!c) return;
      if (!e.repeat) { this.pressed.add(c); this.k.delete(c); } this.k.add(c); // yeniden ekleme: sırada en sona geçer, son basılan yön kazanır
      if ((/^(Arrow|Space|Tab|Alt|Quote|Slash)/.test(e.code) || c !== e.code) && !document.body.classList.contains('menu-open')) e.preventDefault();
    }, true);
    addEventListener('keyup', e => { const c = this.map(e.code); if (c) this.k.delete(c); this._mods(e); }, true);
    const clr = () => this.clear(); addEventListener('blur', clr); addEventListener('focus', clr); addEventListener('pagehide', clr); document.addEventListener('visibilitychange', clr);
  }
  /** Shift/Ctrl/Alt'ın bırakılışı kaçarsa (Windows iki Shift'ten yalnız birini bildirir) takılı kalmasın */
  _mods(e) { for (const [on, n] of [[e.shiftKey, 'Shift'], [e.ctrlKey, 'Control'], [e.altKey, 'Alt']]) if (!on) { for (const s of ['Left', 'Right']) { const c = this.map(n + s); if (c && c !== this.map(e.code)) this.k.delete(c); } } }
  clear() { this.k.clear(); this.pressed.clear(); this.steer = this.gas = this.brk = this.holdT = this.last = 0; const t = this.touch; t.steer = t.throttle = t.brake = 0; t.nitro = t.hand = false; }
  /** {eylem: fiziksel kod} atamalarını uygula */
  setKeys(keys) { const m = this.phys = new Map(); for (const a of ACTIONS) for (const c of [a.key, ...(a.alt || [])]) m.set(c, null); for (const a of ACTIONS) { const l = keysOf(keys, a.id); l.forEach((c, i) => m.set(c, i ? c : a.key)); } this.clear(); }
  /** fiziksel kod → kanonik kod; başka eyleme verilmiş eski varsayılan tuş null */
  map(c) { const m = this.phys.get(c); return m === undefined ? c : m; }
  hit(c) { return this.pressed.has(c); } endFrame() { this.pressed.clear(); }
  /** Fizik denetimleri: throttle, brake 0..1, steer -1..1 (+ sağ), hand, nitro, shiftUp, shiftDown, as (yardım).
   *  p: { v: araç, assist: 'kolay'|'normal'|'gercekci', sens: direksiyon hassasiyeti, raw: yumuşatmasız direksiyon (drag şerit seçimi) } */
  read(dt, speed, p) {
    const k = this.k, t = this.touch, o = this.o, sens = p?.sens || 1; let R = 0, L = 0, i = 0; for (const c of k) { i++; if (c === 'ArrowRight' || c === 'KeyD') R = i; else if (c === 'ArrowLeft' || c === 'KeyA') L = i; }
    // pedallar: dokunuş kısmi, ~0,25 sn'de tam, bırakınca hemen boşalır
    const g1 = k.has('ArrowUp') || k.has('KeyW'), b1 = k.has('ArrowDown') || k.has('KeyS'); this.gas = g1 ? Math.min(1, Math.max(.25, this.gas) + dt * 4) : Math.max(0, this.gas - dt * 9); this.brk = b1 ? Math.min(1, Math.max(.25, this.brk) + dt * 4.2) : Math.max(0, this.brk - dt * 12);
    o.throttle = Math.max(this.gas, t.throttle); o.brake = Math.max(this.brk, t.brake); o.hand = k.has('Space') || t.hand; o.nitro = k.has('ShiftLeft') || k.has('ShiftRight') || t.nitro; o.shiftUp = this.hit('KeyE'); o.shiftDown = this.hit('KeyQ'); { const B = p?.drift ? DRIFT : ASSIST; o.as = p ? B[p.assist] || B.normal : null; }
    let tgt = R > L ? 1 : L > R ? -1 : 0, analog = false; if (t.steer) { tgt = t.steer; analog = true; }
    let g = null; if (navigator.getGamepads) for (const x of navigator.getGamepads()) if (x) { g = x; break; }
    if (g) { const b = i => g.buttons[i]?.value || 0, e = (i, c) => { const v = b(i) > .5; if (v && !this.padPrev[i]) this.pressed.add(c); this.padPrev[i] = v; return v; }; o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.hand ||= b(0) > .5; o.nitro ||= b(1) > .5 || b(5) > .5; if (Math.abs(g.axes[0]) > .12) { tgt = Math.sign(g.axes[0]) * ((Math.abs(g.axes[0]) - .12) / .88) ** 1.25; analog = true; } e(3, 'KeyC'); e(9, 'Escape'); e(8, 'KeyR'); if (e(2, 'KeyE')) o.shiftUp = this.hit('KeyE'); if (e(4, 'KeyQ')) o.shiftDown = this.hit('KeyQ'); }
    if (p?.raw) { o.steer = this.steer = tgt; return o; } // en kısa dokunuş bile şerit değiştirir
    if (analog) { this.holdT = 0; const r = 9 * dt; this.steer += Math.max(-r, Math.min(r, tgt - this.steer)); o.steer = this.steer; return o; }
    // klavye direksiyonu: komut = o hızdaki tutuşun kesri. Kısa dokunuş küçük ve hıza göre ince; basılı tutunca hızlanarak açılır, sonunda tam kırar
    if (tgt !== this.last) { this.holdT = 0; this.last = tgt; } if (tgt) this.holdT += dt; const h = this.holdT, f = sm01(speed, 12, 62), dr = p?.v?.drift || 0, slide = sm01(Math.abs(dr), .08, .2);
    const r0 = 2.8 - .9 * f, r1 = 5.5 - 1 * f, ramp = sm01(h, .05, .34 + .06 * f), top = 1 - (.06 + .08 * f) * (1 - sm01(h, .7, 1.4)); let rate = (r0 + (r1 - r0) * ramp) * sens;
    if (!tgt) rate = 7 - 1 * f; else if (tgt * this.steer < 0) rate = 9; if (slide && tgt * dr > 0) rate += (9 - rate) * slide; // kaymaya karşı kırarken gecikme yok
    const q = tgt * top - this.steer; this.steer += Math.max(-rate * dt, Math.min(rate * dt, q)); o.steer = this.steer; return o;
  }
}
const KEY = 'e5-underground-v1';
export function loadProfile() {
  let p = null; try { p = JSON.parse(localStorage.getItem(KEY)); } catch { }
  const d = { money: 15000, rep: 0, car: 'simsek', tuning: Object.fromEntries(CARS.map(c => [c.id, defaultTuning(c.id)])), done: {}, best: {}, stats: { km: 0, races: 0, wins: 0, topSpeed: 0, radar: 0 }, settings: { quality: 'auto', weather: 'islak', music: 0.55, sfx: 0.85, auto: true, camera: 0, traffic: 1, units: 'kmh', shake: true, reflections: true, time: 'akan', police: true, assist: 'normal', steerSens: 1, keys: {}, videoAds: true } };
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

// Arayüz: menüler, garaj, harita, kariyer, sürüş göstergeleri, dokunmatik denetimler. Tüm DOM bu dosyanındır.
import { CARS, carById, PERF, PERF_COST, tunedSpec, defaultTuning, CATS as CLASSES } from './specs.js';
import { clamp, fmtTime, ACTIONS, keyOf, keysOf, keyName } from './core.js';
import { CAL } from './physics.js';

// ---------------------------------------------------------------- yardımcılar
const TR = s => String(s ?? '').toLocaleUpperCase('tr'), nf = (v, d = 0) => Number(v || 0).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }), money = v => nf(Math.round(v)) + ' ₺', TAU = Math.PI * 2;
const clone = o => JSON.parse(JSON.stringify(o)), km = s => nf(s / 1000, 1);
function h(sel, at, ...kids) {
  const [tag, ...c] = sel.split('.'), e = document.createElement(tag || 'div'); if (c.length) e.className = c.join(' ');
  for (const k in at || {}) { const v = at[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat(3)) if (k != null && k !== false) e.append(k); return e;
}
const setT = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } }, setC = (e, c, on) => { const k = '_c' + c; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } };
const kbd = (...k) => k.map(x => h('kbd', {}, x));
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4l8 8-8 8v-5H3V9h10z" fill="currentColor"/></svg>', ARROW_L = ARROW.replace('<svg', '<svg style="transform:scaleX(-1)"');

/** Araç başarımı: tunedSpec'ten hızlı ileri-geri benzetim */
const refK = {}; // gerçek araçlarda stok sonuç fizik ölçümüne oturtulur, parça farkları oranla yansır
function perfOf(s) {
  const o = perfSim(s); if (!s.ref) return o; const k = refK[s.id] ||= (q => [s.ref[0] / q.t100, s.ref[1] / q.top])(perfSim(tunedSpec(s.id, defaultTuning(s.id)))); o.t100 *= k[0]; o.top *= k[1]; return o;
}
function perfSim(s) {
  const tl = s.ref ? CAL[s.id]?.tall || 0 : 0, gr = s.gears.map((q, i, A) => q * (s.powerMul || 1) ** (-tl * i / (A.length - 1))); // güçlenince üst vitesler uzar (fizikle aynı)
  const tq = r => { const T = s.torque; if (r <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (r <= T[i][0]) return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (r - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return 0; };
  const drv = { AWD: 1, FWD: .56, RWD: .62 }[s.drive] || .6, dt = .02; let v = 0, t = 0, t100 = 0, g = 0, hold = 0;
  while (t < (s.ref ? 130 : 70)) {
    let best = 0, bg = g; for (let i = g; i < s.gears.length; i++) { const r = v / s.wheelR * gr[i] * s.final * 9.549; if (r > s.redline) continue; const f = tq(Math.max(r, 2600)) * gr[i] * s.final * .87 / s.wheelR; if (f > best) { best = f; bg = i; } }
    if (bg !== g) { g = bg; hold = s.shiftTime; } const sh = hold > 0; if (sh) { hold -= dt; best = 0; }
    const F = Math.min(best, s.mu * s.mass * 9.81 * drv), a = (F - .6 * s.cd * s.area * v * v - .013 * s.mass * 9.81) / (s.mass * 1.06); v = Math.max(0, v + a * dt); t += dt; if (!t100 && v >= 27.78) t100 = t; if (t > 3 && !sh && a < .012) break;
  }
  return { top: v * 3.6, t100: t100 || 30, hp: s.power, kg: Math.round(s.mass), nm: Math.round(Math.max(...s.torque.map(x => x[1]))), grip: s.mu, brake: s.brake };
}
// çubuk ölçekleri 115-1500 bg ve 450 km/h aralığına göre: üs < 1 olduğundan küçük motorlar da okunur, süper sporlar uçta yığılmaz
const STATS = [['top', 'Azami hız', v => nf(v), 'km/h', v => (v - 130) / 340], ['t100', '0-100', v => nf(v, 1), 'sn', v => (1.9 / v) ** .8], ['hp', 'Güç', v => nf(v), 'bg', v => (v / 1650) ** .6], ['nm', 'Tork', v => nf(v), 'Nm', v => (v / 1750) ** .6], ['kg', 'Ağırlık', v => nf(v), 'kg', v => (2250 - v) / 1450], ['grip', 'Yol tutuş', v => nf(v, 2), 'g', v => (v - .7) / .75]];
/** Karşılaştırmalı değer çubukları: b verilirse b'ye geçişteki fark gösterilir */
function statBars(a, b) {
  return h('div.stats', {}, STATS.map(([k, n, f, u, w]) => {
    const A = clamp(w(a[k]), .03, 1), B = b ? clamp(w(b[k]), .03, 1) : A, ch = b && f(a[k]) !== f(b[k]), up = B >= A;
    return h('div.stat', {}, h('span.sn', {}, n), h('span.sv', {}, ch ? h('s', {}, f(a[k])) : null, h('b' + (ch ? up ? '.up' : '.dn' : ''), {}, f(b ? b[k] : a[k])), h('i', {}, u)),
      h('span.sb', {}, h('u', { style: `width:${Math.min(A, B) * 100}%` }), ch ? h('em' + (up ? '' : '.dn'), { style: `left:${Math.min(A, B) * 100}%;width:${Math.abs(B - A) * 100}%` }) : null));
  }));
}

// ---------------------------------------------------------------- harita verisi
const LC = { 1: '#0f3346', 2: '#12291d', 3: '#17331f', 4: '#1a2b24', 5: '#1c1f17', 6: '#1d1c22', 7: '#20201a', 8: '#241f1c' }, BLK = 500;
let geo = null;
function mapGeo(track) {
  if (geo) return geo; const { X, Z, n } = track, W = track.world, O = track.off, no = track.no, nb = Math.ceil(n / BLK), blocks = [];
  const nrm = (i, w) => { const a = Math.max(0, i - w), b = Math.min(n - 1, i + w); let tx = X[b] - X[a], tz = Z[b] - Z[a]; const l = Math.hypot(tx, tz) || 1; return [-tz / l, tx / l]; };
  const edge = k => k <= 0 ? O[0] - 300 : k >= no ? O[no - 1] + 300 : (O[k - 1] + O[k]) / 2;
  for (let b = 0; b < nb; b++) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = b * BLK; i <= Math.min(n - 1, (b + 1) * BLK); i += 10) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); } blocks.push({ b, x0: x0 - 2000, x1: x1 + 2000, z0: z0 - 2000, z1: z1 + 2000 }); }
  const land = B => {
    if (B.land) return; B.land = new Path2D(); B.cls = {}; const r0 = B.b * BLK / 5, r1 = Math.min(Math.floor((n - 1) / 5), r0 + BLK / 5), pt = (r, d) => { const i = Math.min(n - 1, r * 5), [nx, nz] = nrm(i, Math.abs(d) > 300 ? 60 : 6); return [X[i] + nx * d, Z[i] + nz * d]; };
    const strip = (P, k0, k1, a, e) => { for (let r = a; r <= e; r++) { const p = pt(r, edge(k0)); r === a ? P.moveTo(p[0], p[1]) : P.lineTo(p[0], p[1]); } for (let r = e; r >= a; r--) { const p = pt(r, edge(k1)); P.lineTo(p[0], p[1]); } P.closePath(); };
    strip(B.land, 0, no, r0, r1);
    for (let k = 0; k < no; k++) { let a = r0, c = track.lc[r0 * no + k]; for (let r = r0 + 1; r <= r1; r++) { const q = track.lc[Math.min(track.lc.length / no - 1, r) * no + k]; if (q !== c || r === r1) { if (LC[c]) strip(B.cls[c] ||= new Path2D(), k, k + 1, a, r); a = r; c = q; } } }
  };
  const line = B => {
    if (B.line) return; B.line = new Path2D(); B.lo = new Path2D(); const e = Math.min(n - 1, (B.b + 1) * BLK), s = B.b * BLK; for (let i = s; i <= e; i++) { const f = i === s ? 'moveTo' : 'lineTo'; B.line[f](X[i], Z[i]); if ((i - s) % 10 === 0 || i === e) B.lo[f](X[i], Z[i]); }
  };
  const lanes = B => {
    if (B.road) return; B.road = new Path2D(); const e = Math.min(n - 1, (B.b + 1) * BLK), s = B.b * BLK;
    for (const dir of [1, -1]) { for (let i = s; i <= e; i++) { const [nx, nz] = nrm(i, 2), d = dir * track.halfGap(i * 10); B.road[i === s ? 'moveTo' : 'lineTo'](X[i] + nx * d, Z[i] + nz * d); } for (let i = e; i >= s; i--) { const [nx, nz] = nrm(i, 2), d = dir * track.outer(i * 10, dir); B.road.lineTo(X[i] + nx * d, Z[i] + nz * d); } B.road.closePath(); }
  };
  const bcache = []; const bld = c => { if (bcache[c]) return bcache[c]; const P = bcache[c] = new Path2D(), ox = X[Math.min(n - 1, c * 25)], oz = Z[Math.min(n - 1, c * 25)]; for (const b of W.bld[c] || []) { const f = b[2]; for (let i = 0; i < f.length; i += 2) P[i ? 'lineTo' : 'moveTo'](ox + f[i] / 10, oz + f[i + 1] / 10); P.closePath(); } return P; };
  // ilçe etiketleri: sınır gidip geldiği için her ilçenin ağırlık merkezi
  const D = {}, Zs = W.zones; Zs.forEach((z, i) => { const il = z[1].split('|')[0]; if (!il) return; const e = Zs[i + 1]?.[0] ?? track.length, o = D[il] ||= { name: il, len: 0, m: 0, from: z[0] }; o.len += e - z[0]; o.m += (e - z[0]) * (e + z[0]) / 2; o.to = e; });
  const ilce = Object.values(D).filter(d => d.len > 500).map(d => ({ ...d, s: d.m / d.len })).sort((a, b) => a.s - b.s);
  const N = W.named, water = [['İSTANBUL BOĞAZI', (N.bosphorus[0] + N.bosphorus[1]) / 2, -1250], ['HALİÇ', 89150, 760], ['BÜYÜKÇEKMECE GÖLÜ', 52900, -1100], ['KÜÇÜKÇEKMECE GÖLÜ', 69300, -1200], ['MARMARA DENİZİ', 38500, 1500], ['MARMARA DENİZİ', 130900, 1500]].map(([t, s, d]) => { const p = track.pos(s, d); return { t, x: p.x, z: p.z }; });
  const bridges = [['15 Temmuz Şehitler Köprüsü', N.bosphorus], ['Haliç Köprüsü', N.halic], ['Mecidiyeköy Viyadüğü', N.mecidiyekoyViaduct]].map(([t, r]) => ({ t, s: (r[0] + r[1]) / 2, r }));
  const seen = new Set(), cross = W.cross.filter(c => c[6] && c[6] !== 'Metrobüs' && c[6] !== 'Yaya Üst Geçidi' && !seen.has(c[6]) && seen.add(c[6])).map(c => ({ t: c[6], s: c[0] }));
  return geo = { blocks, land, line, lanes, bld, ilce, water, bridges, cross };
}
const SAN = "Saira,system-ui,sans-serif", CON = "'Saira Condensed',Impact,sans-serif";
class MapView {
  constructor(ctx, cv, o = {}) { this.ctx = ctx; this.cv = cv; this.g = cv.getContext('2d'); this.o = o; this.geo = mapGeo(ctx.track); this.cx = 0; this.cz = 0; this.k = .009; this.sel = null; this.hits = []; this.dirty = true; }
  size() { const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(10, r.width), hh = Math.max(10, r.height); if (this.w !== w || this.h !== hh || this.d !== d) { this.w = w; this.h = hh; this.d = d; this.cv.width = w * d; this.cv.height = hh * d; this.dirty = true; } }
  fit(s0, s1, pad = 40) { this.size(); const { X, Z } = this.ctx.track, a = Math.max(0, Math.round(s0 / 10)), b = Math.min(X.length - 1, Math.round(s1 / 10)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = a; i <= b; i += 5) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); } this.cx = (x0 + x1) / 2; this.cz = (z0 + z1) / 2; this.k = clamp(Math.min((this.w - pad * 2) / Math.max(300, x1 - x0), (this.h - pad * 2) / Math.max(300, z1 - z0)), .004, 1.6); this.dirty = true; }
  zoom(f, px = this.w / 2, py = this.h / 2) { const wx = this.cx + (px - this.w / 2) / this.k, wz = this.cz + (py - this.h / 2) / this.k; this.k = clamp(this.k * f, .006, 1.6); this.cx = wx - (px - this.w / 2) / this.k; this.cz = wz - (py - this.h / 2) / this.k; this.dirty = true; }
  nearS(px, py) { const wx = this.cx + (px - this.w / 2) / this.k, wz = this.cz + (py - this.h / 2) / this.k, { X, Z } = this.ctx.track; let b = 0, bd = 1e18; for (let i = 0; i < X.length; i++) { const D = (X[i] - wx) ** 2 + (Z[i] - wz) ** 2; if (D < bd) { bd = D; b = i; } } return b * 10; }
  center(s) { const i = clamp(Math.round(s / 10), 0, this.ctx.track.n - 1); this.cx = this.ctx.track.X[i]; this.cz = this.ctx.track.Z[i]; this.dirty = true; }
  at(s, d = 0) { const p = this.ctx.track.pos(clamp(s, 0, this.ctx.track.length), d); return [(p.x - this.cx) * this.k + this.w / 2, (p.z - this.cz) * this.k + this.h / 2, p.nx, p.nz]; }
  draw() {
    this.size(); if (!this.dirty) return; this.dirty = false; const { g, k, w, h: H, d, geo: G, o } = this, T = this.ctx.track;
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#090b0f'; g.fillRect(0, 0, w, H);
    const X0 = this.cx - w / 2 / k, X1 = this.cx + w / 2 / k, Z0 = this.cz - H / 2 / k, Z1 = this.cz + H / 2 / k, vis = G.blocks.filter(b => b.x1 > X0 && b.x0 < X1 && b.z1 > Z0 && b.z0 < Z1);
    g.setTransform(d * k, 0, 0, d * k, d * (w / 2 - this.cx * k), d * (H / 2 - this.cz * k)); g.lineJoin = g.lineCap = 'round';
    for (const b of vis) { G.land(b); g.fillStyle = '#161a20'; g.fill(b.land); } for (const b of vis) for (const c in b.cls) { g.fillStyle = g.strokeStyle = LC[c]; g.fill(b.cls[c]); g.lineWidth = .7 / k; g.stroke(b.cls[c]); }
    if (k > .11) { g.fillStyle = '#343a45'; for (const b of vis) for (let c = b.b * BLK / 25; c < (b.b + 1) * BLK / 25 && c < T.world.bld.length; c++) { const i = c * 25 + 12, x = T.X[Math.min(T.n - 1, i)], z = T.Z[Math.min(T.n - 1, i)]; if (x > X0 - 1200 && x < X1 + 1200 && z > Z0 - 1200 && z < Z1 + 1200) g.fill(G.bld(c)); } }
    const hi = o.hi; if (k > .16) { for (const b of vis) { G.lanes(b); g.fillStyle = '#5a4630'; g.fill(b.road); g.strokeStyle = '#ff9a2e'; g.lineWidth = 1.2 / k; g.stroke(b.road); } }
    else for (const pass of [0, 1]) for (const b of vis) { G.line(b); g.strokeStyle = pass ? hi ? '#6d5638' : '#ff9a2e' : '#05060a'; g.lineWidth = (pass ? hi ? 2.5 : 3.6 : 8) / k; g.stroke(k > .03 ? b.line : b.lo); }
    if (hi) { g.beginPath(); for (let s = hi[0]; s <= hi[1]; s += Math.max(10, (hi[1] - hi[0]) / 600)) { const i = Math.min(T.n - 1, Math.round(s / 10)); s === hi[0] ? g.moveTo(T.X[i], T.Z[i]) : g.lineTo(T.X[i], T.Z[i]); } g.strokeStyle = '#05060a'; g.lineWidth = 11 / k; g.stroke(); g.strokeStyle = '#ff9a2e'; g.lineWidth = 5.5 / k; g.stroke(); }
    g.setTransform(d, 0, 0, d, 0, 0); this.hits.length = 0; const box = [...(o.avoid || [])], free = (x, y, bw, bh) => { if (x < 2 || y < 2 || x + bw > w - 2 || y + bh > H - 2) return false; for (const b of box) if (x < b[0] + b[2] && x + bw > b[0] && y < b[1] + b[3] && y + bh > b[1]) return false; box.push([x, y, bw, bh]); return true; }, on = (x, y) => x > -40 && y > -40 && x < w + 40 && y < H + 40;
    g.textBaseline = 'middle'; g.textAlign = 'left'; const u = clamp(innerHeight / 760, w < 700 ? .85 : 1, 1.5), px = n => Math.round(n * u);
    // etkinlikler
    const mk = []; if (o.events) { let last = -99; for (const e of o.events) { let [x, y] = this.at(e.s0); if (!on(x, y)) continue; y -= 24; for (const m of mk) if (Math.abs(m.x - x) < 21 && Math.abs(m.y - y) < 21) y = m.y - 22; mk.push({ x, y, e }); box.push([x - 13, y - 12, 26, 24]); } }
    // seçili nokta çevresi
    if (this.sel != null) { const [x, y] = this.at(this.sel); box.push([x - 12, y - 12, 24, 24]); }
    // köprüler ve ilçeler: tabela
    const label = (t, x, y, nx, nz, st) => { g.font = st.font; const tw = g.measureText(t).width + st.px * 2, th = st.h; for (const q of st.ds) for (const sd of [-1, 1]) { const ax = x + nx * q * sd, ay = y + nz * q * sd, bx = ax + (nx * sd > .5 ? 0 : nx * sd < -.5 ? -tw : -tw / 2), by = ay - th / 2; if (!free(bx, by, tw, th)) continue; g.strokeStyle = st.lead; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(ax, ay); g.stroke(); st.bg(bx, by, tw, th); g.fillStyle = st.fg; g.fillText(t, bx + st.px, ay + .5); return true; } return false; };
    const green = { font: `800 ${px(14)}px ${CON}`, px: px(8), h: px(21), ds: [26, 48, 70, 92, 116].map(px), lead: 'rgba(255,255,255,.4)', fg: '#fff', bg: (x, y, a, b) => { g.fillStyle = '#00703c'; g.beginPath(); g.roundRect(x, y, a, b, 4); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.roundRect(x + 1.5, y + 1.5, a - 3, b - 3, 3); g.stroke(); } };
    const plain = { font: `600 ${px(12)}px ${SAN}`, px: 5, h: px(17), ds: [15, 32, 50].map(px), lead: 'rgba(255,255,255,.25)', fg: '#dfe3e8', bg: (x, y, a, b) => { g.fillStyle = 'rgba(9,11,15,.82)'; g.fillRect(x, y, a, b); } };
    if (!o.mini) for (const i of [...G.ilce].sort((a, b) => b.len - a.len)) { let s = i.s; if (k > .035) { s = clamp(this.midS(vis, X0, X1, Z0, Z1, i) ?? s, i.from, i.to); } const [x, y, nx, nz] = this.at(s); if (on(x, y)) label(TR(i.name), x, y, nx, nz, green); }
    for (const b of G.bridges) { const [x, y, nx, nz] = this.at(b.s); if (on(x, y) && (k > .02 || !o.mini && b === G.bridges[0])) label(b.t, x, y, nx, nz, { ...plain, fg: '#27e0ff' }); }
    g.font = `italic 500 ${px(13)}px ${SAN}`; for (const t of G.water) { const x = (t.x - this.cx) * k + w / 2, y = (t.z - this.cz) * k + H / 2, tw = g.measureText(t.t).width; if (k > .012 && free(x - tw / 2, y - 8, tw, 16)) { g.fillStyle = '#6fa6bf'; g.fillText(t.t, x - tw / 2, y); } }
    // metrobüs durakları
    if (k > .022) for (const s of T.world.stations) { const [x, y, nx, nz] = this.at(s[0]); if (!on(x, y)) continue; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, k > .06 ? 5 : 3.2, 0, TAU); g.fill(); g.fillStyle = '#b3121d'; g.beginPath(); g.arc(x, y, k > .06 ? 3.2 : 1.8, 0, TAU); g.fill(); if (k > .05) label(s[1], x, y, nx, nz, plain); }
    if (k > .05) { for (const l of this.ctx.mods.landmarks?.list || []) { const x = (l.x - this.cx) * k + w / 2, y = (l.z - this.cz) * k + H / 2; if (!on(x, y)) continue; g.fillStyle = '#ffd23f'; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-4, -4, 8, 8); g.restore(); label(l.name, x, y, 1, 0, { ...plain, fg: '#ffd23f' }); } }
    if (k > .07) { for (const c of G.cross) { const [x, y, nx, nz] = this.at(c.s); if (on(x, y)) label(c.t, x, y, nx, nz, { ...plain, fg: '#a9b0ba' }); } if (!o.mini) for (const c of T.world.cams) { const [x, y] = this.at(c[0], c[1] * (k > .16 ? T.outer(c[0], c[1]) : 7 / k)); if (on(x, y)) { g.fillStyle = '#e0262b'; g.fillRect(x - 3, y - 3, 6, 6); } } }
    for (const m of mk) { const st = m.e.done ? '#00703c' : m.e.locked ? '#3a3f49' : '#ff7a18'; g.fillStyle = st; g.strokeStyle = m.e === o.selEvent ? '#fff' : '#05060a'; g.lineWidth = 2; g.beginPath(); g.moveTo(m.x, m.y + 15); g.lineTo(m.x - 6, m.y + 8); g.lineTo(m.x - 11, m.y + 8); g.lineTo(m.x - 11, m.y - 10); g.lineTo(m.x + 11, m.y - 10); g.lineTo(m.x + 11, m.y + 8); g.lineTo(m.x + 6, m.y + 8); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#fff'; g.font = `800 14px ${CON}`; g.textAlign = 'center'; g.fillText(m.e.no, m.x, m.y); g.textAlign = 'left'; this.hits.push(m); }
    if (hi) for (const [s, c, t] of [[o.dir < 0 ? hi[1] : hi[0], '#fff', 'BAŞLA'], [o.dir < 0 ? hi[0] : hi[1], '#27e0ff', 'BİTİŞ']]) { const [x, y, nx, nz] = this.at(s); g.fillStyle = c; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); label(t, x, y, nx, nz, { ...plain, font: `800 ${px(13)}px ${CON}`, fg: c }); }
    const v = this.ctx.player; if (v && o.player !== false && (o.player || this.ctx.mode === 'pause')) { const x = (v.x - this.cx) * k + w / 2, y = (v.z - this.cz) * k + H / 2; g.save(); g.translate(x, y); g.rotate(Math.atan2(Math.sin(v.yaw), -Math.cos(v.yaw))); g.fillStyle = '#27e0ff'; g.strokeStyle = '#05060a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore(); }
    if (this.sel != null) { const [x, y] = this.at(this.sel); g.strokeStyle = '#05060a'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 10, 0, TAU); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#ff7a18'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
    // ölçek
    if (!o.mini) { const st = [50, 100, 250, 500, 1000, 2000, 5000, 10000, 20000].find(m => m * k > 60) || 20000, L = st * k, y = H - 16; g.strokeStyle = '#e9edf5'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, y - 5); g.lineTo(16, y); g.lineTo(16 + L, y); g.lineTo(16 + L, y - 5); g.stroke(); g.fillStyle = '#e9edf5'; g.font = `600 12px ${SAN}`; g.fillText(st >= 1000 ? st / 1000 + ' km' : st + ' m', 22 + L, y - 3); }
  }
  /** İlçenin görünür alandaki orta noktası */
  midS(vis, X0, X1, Z0, Z1, i) { const { X, Z, n } = this.ctx.track; let a = -1, b = -1; for (let q = Math.round(i.from / 10); q < i.to / 10 && q < n; q += 8) if (X[q] > X0 && X[q] < X1 && Z[q] > Z0 && Z[q] < Z1) { if (a < 0) a = q; b = q; } return a < 0 ? null : (a + b) * 5; }
}

// ---------------------------------------------------------------- devir saati + hız + nitro + turbo
class Tach {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.face = document.createElement('canvas'); this.rpm = 0; this.key = ''; this.blink = 0; }
  resize() { const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), S = Math.round((r.width || 200) * d); if (S === this.S || S < 20) return; this.S = this.cv.width = this.cv.height = S; this.key = ''; }
  dial(spec) {
    const S = this.S, f = this.face, g = f.getContext('2d'); f.width = f.height = S; const cx = this.x = S * .47, cy = this.y = S * .5, R = this.R = S * .385; this.max = Math.ceil((spec.redline + 400) / 1000) * 1000; this.red = spec.redline; this.turbo = spec.turbo > 0; this.a0 = 2.36; this.a1 = 5.95; const A = v => this.a0 + (this.a1 - this.a0) * v / this.max;
    this.fGear = `italic 800 ${Math.round(S * .2)}px ${CON}`; this.fSpd = `italic 800 ${Math.round(S * .3)}px ${CON}`; this.fSm = `600 ${Math.round(S * .042)}px ${SAN}`; this.fMid = `800 ${Math.round(S * .055)}px ${CON}`;
    // koyu asfalt disk
    const gr = g.createRadialGradient(cx, cy, R * .2, cx, cy, R * 1.12); gr.addColorStop(0, 'rgba(10,12,16,.9)'); gr.addColorStop(.86, 'rgba(8,10,13,.8)'); gr.addColorStop(1, 'rgba(8,10,13,0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * 1.12, 0, TAU); g.fill();
    g.lineCap = 'butt'; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = S * .008; g.beginPath(); g.arc(cx, cy, R, this.a0, A(this.red)); g.stroke(); g.strokeStyle = '#e0262b'; g.lineWidth = S * .032; g.beginPath(); g.arc(cx, cy, R - S * .012, A(this.red), this.a1); g.stroke();
    for (let v = 0; v <= this.max; v += 250) { const M = v % 1000 === 0, H = v % 500 === 0, a = A(v), c = Math.cos(a), s = Math.sin(a), l = M ? .062 : H ? .038 : .022; g.strokeStyle = v >= this.red ? '#ff6a5e' : M ? '#fff' : 'rgba(255,255,255,.55)'; g.lineWidth = S * (M ? .012 : .005); g.beginPath(); g.moveTo(cx + c * R, cy + s * R); g.lineTo(cx + c * (R - S * l), cy + s * (R - S * l)); g.stroke(); if (M) { g.fillStyle = v >= this.red ? '#ff6a5e' : '#fff'; g.font = `italic 800 ${Math.round(S * .07)}px ${CON}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(v / 1000, cx + c * (R - S * .108), cy + s * (R - S * .108)); } }
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = this.fSm; g.fillText('x1000', cx + R * .02, cy - R * .5);
    // nitro yayı yuvası
    g.lineCap = 'butt'; g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = S * .026; g.beginPath(); g.arc(cx, cy, R * 1.13, 2.36, 4.3); g.stroke(); g.fillStyle = '#27e0ff'; g.font = this.fMid; g.textAlign = 'left'; g.fillText('NOS', cx - R * .82, cy + R * 1.05);
    if (this.turbo) { g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = S * .016; g.beginPath(); g.arc(cx, cy, R * .5, 2.36, 4.1); g.stroke(); g.fillStyle = 'rgba(255,255,255,.6)'; g.font = this.fSm; g.textAlign = 'center'; g.fillText('TURBO', cx - R * .16, cy + R * .52); }
  }
  draw(v, dt, auto) {
    if (!this.S) this.resize(); if (!this.S) return; const k = v.id + v.spec.redline + v.spec.turbo; if (k !== this.key) { this.key = k; this.dial(v.spec); }
    const { g, S, x: cx, y: cy, R, a0, a1 } = this, r = clamp((v.rpm || 0) / this.max, 0, 1); this.rpm += (r - this.rpm) * Math.min(1, dt * 22); this.blink += dt;
    g.clearRect(0, 0, S, S); g.drawImage(this.face, 0, 0); const hot = (v.rpm || 0) / this.red, cut = hot > .965 && this.blink % .12 < .06;
    // vites ışıkları
    for (let i = 0; i < 6; i++) { const a = 4.5 + i * .235, on = hot > .7 + i * .048; g.fillStyle = !on ? 'rgba(255,255,255,.16)' : cut ? '#fff' : i < 3 ? '#2fd06f' : i < 5 ? '#ffb020' : '#ff3528'; g.beginPath(); g.arc(cx + Math.cos(a) * R * 1.13, cy + Math.sin(a) * R * 1.13, S * (on ? .019 : .015), 0, TAU); g.fill(); }
    // nitro
    const n = clamp(v.nitro || 0, 0, 1); if (n > .003) { g.strokeStyle = v.nitroOn ? '#c8f8ff' : '#27e0ff'; g.lineWidth = S * (v.nitroOn ? .032 : .026); g.beginPath(); g.arc(cx, cy, R * 1.13, 2.36, 2.36 + 1.94 * n); g.stroke(); }
    if (this.turbo) { const b = clamp(v.boost || 0, 0, 1); if (b > .01) { g.strokeStyle = '#ff9a2e'; g.lineWidth = S * .016; g.beginPath(); g.arc(cx, cy, R * .5, 2.36, 2.36 + 1.74 * b); g.stroke(); } }
    // ibre
    const a = a0 + (a1 - a0) * this.rpm, c = Math.cos(a), s = Math.sin(a); g.fillStyle = '#ff7a18'; g.beginPath(); g.moveTo(cx + c * R * .97, cy + s * R * .97); g.lineTo(cx + c * R * .36 - s * S * .013, cy + s * R * .36 + c * S * .013); g.lineTo(cx + c * R * .36 + s * S * .013, cy + s * R * .36 - c * S * .013); g.fill();
    // vites
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = this.fGear; g.fillStyle = cut ? '#ff3528' : '#fff'; g.fillText(v.gear < 0 ? 'R' : v.gear === 0 ? 'N' : v.gear, cx - S * .012, cy + S * .012);
    g.font = this.fSm; g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText(auto ? 'OTO' : 'MAN', cx, cy + S * .125);
    // hız
    g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.font = this.fSpd; const kmh = Math.round((v.speed || 0) * 3.6), tx = S * .955, ty = S * .9; g.lineJoin = 'round'; g.lineWidth = S * .03; g.strokeStyle = 'rgba(6,8,11,.85)'; g.strokeText(kmh, tx, ty); g.fillStyle = '#fff'; g.fillText(kmh, tx, ty); g.font = this.fMid; g.lineWidth = S * .018; g.strokeText('km/h', tx - S * .006, ty + S * .065); g.fillStyle = '#ff9a2e'; g.fillText('km/h', tx - S * .006, ty + S * .065);
  }
}
// ---------------------------------------------------------------- mini harita (yön yukarı)
class Mini {
  constructor(ctx, cv) { this.ctx = ctx; this.cv = cv; this.g = cv.getContext('2d'); this.t = 0; this.ex = ctx.world.exits; this.st = ctx.world.stations; }
  resize() { const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (r.width < 10) return; const w = Math.round(r.width * d), H = Math.round(r.height * d); if (w !== this.w || H !== this.h) { this.w = this.cv.width = w; this.h = this.cv.height = H; this.d = d; } }
  /** Yol kenarı çizgisi: dünya koordinatından ekrana (tahsis yok) */
  px(x, z) { const dx = x - this.X, dz = z - this.Z; return this.ox + (dx * this.c + dz * this.s) * this.k; } py(x, z) { const dx = x - this.X, dz = z - this.Z; return this.oy + (-dx * this.fx - dz * this.fz) * this.k; }
  draw(v, dt, targets) {
    this.t -= dt; if (this.t > 0) return; this.t = 1 / 40; if (!this.w) this.resize(); if (!this.w) return;
    const { g, w, h: H, d } = this, T = this.ctx.track, TX = T.X, TZ = T.Z; const kmh = v.speed * 3.6; this.k = d * (.8 - clamp(kmh / 260, 0, 1) * .38); this.X = v.x; this.Z = v.z; let y = v.yaw; if (this.yaw == null) this.yaw = y; let q = y - this.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); this.yaw += q * .35; y = this.yaw; this.fx = Math.sin(y); this.fz = Math.cos(y); this.c = -this.fz; this.s = this.fx; this.ox = w / 2; this.oy = H * .74;
    g.clearRect(0, 0, w, H); const span = H / this.k / 10 + 6, i0 = Math.max(1, Math.floor(v.s / 10 - span)), i1 = Math.min(T.n - 2, Math.ceil(v.s / 10 + span)), st = 2;
    for (let dir = -1; dir <= 1; dir += 2) {
      g.beginPath(); for (let i = i0; i <= i1; i += st) { let tx = TX[i + 1] - TX[i - 1], tz = TZ[i + 1] - TZ[i - 1]; const l = Math.hypot(tx, tz) || 1, D = dir * T.gap[i] / l, x = TX[i] - tz * D, z = TZ[i] + tx * D; i === i0 ? g.moveTo(this.px(x, z), this.py(x, z)) : g.lineTo(this.px(x, z), this.py(x, z)); }
      const L = dir > 0 ? T.LE : T.LW; for (let i = i1 - (i1 - i0) % st; i >= i0; i -= st) { let tx = TX[i + 1] - TX[i - 1], tz = TZ[i + 1] - TZ[i - 1]; const l = Math.hypot(tx, tz) || 1, D = dir * (T.gap[i] + .6 + L[i] * 3.5 + 2.4) / l, x = TX[i] - tz * D, z = TZ[i] + tx * D; g.lineTo(this.px(x, z), this.py(x, z)); } g.closePath();
      g.fillStyle = (v.d >= 0) === (dir > 0) ? '#6b7280' : '#3c424d'; g.fill(); g.strokeStyle = (v.d >= 0) === (dir > 0) ? '#ff9a2e' : 'rgba(255,154,46,.4)'; g.lineWidth = d * 1.2; g.stroke();
    }
    const nrm = i => { const tx = TX[i + 1] - TX[i - 1], tz = TZ[i + 1] - TZ[i - 1], l = Math.hypot(tx, tz) || 1; this.nx = -tz / l; this.nz = tx / l; };
    for (const s of this.st) if (Math.abs(s[0] - v.s) < span * 10) { const i = clamp(Math.round(s[0] / 10), 1, T.n - 2), x = this.px(TX[i], TZ[i]), z = this.py(TX[i], TZ[i]); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, z, 4.2 * d, 0, TAU); g.fill(); g.fillStyle = '#b3121d'; g.beginPath(); g.arc(x, z, 2.7 * d, 0, TAU); g.fill(); }
    for (const c of this.ctx.world.cams) if (Math.abs(c[0] - v.s) < span * 10) { const i = clamp(Math.round(c[0] / 10), 1, T.n - 2), D = c[1] * (T.outer(c[0], c[1]) + 5); nrm(i); const x = TX[i] + this.nx * D, z = TZ[i] + this.nz * D; g.fillStyle = '#ff3528'; g.fillRect(this.px(x, z) - 2.5 * d, this.py(x, z) - 2.5 * d, 5 * d, 5 * d); }
    for (const b of this.ctx.bodies) { if (Math.abs(b.x - v.x) > 900 || Math.abs(b.z - v.z) > 900 || b === v) continue; const R = b.rival || b.isRival || b.kind === 'rival'; if (R) continue; g.fillStyle = '#e9edf5'; g.fillRect(this.px(b.x, b.z) - 1.3 * d, this.py(b.x, b.z) - 1.8 * d, 2.6 * d, 3.6 * d); }
    for (const b of targets || []) { let x = this.px(b.x, b.z), z = this.py(b.x, b.z); const o = x < 0 || z < 0 || x > w || z > H; x = clamp(x, 6 * d, w - 6 * d); z = clamp(z, 6 * d, H - 6 * d); g.fillStyle = '#ff3528'; g.strokeStyle = '#fff'; g.lineWidth = 1.2 * d; g.beginPath(); g.arc(x, z, (o ? 3 : 4.5) * d, 0, TAU); g.fill(); g.stroke(); }
    g.save(); g.translate(this.ox, this.oy); let a = v.yaw - y; g.rotate(-a); g.fillStyle = '#27e0ff'; g.strokeStyle = '#05060a'; g.lineWidth = 2 * d; g.beginPath(); g.moveTo(0, -9 * d); g.lineTo(6.5 * d, 7 * d); g.lineTo(0, 3.5 * d); g.lineTo(-6.5 * d, 7 * d); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
}

// ================================================================ MODÜL
export async function create(ctx) {
  const { track, world, profile: P, events: Ev } = ctx, M = ctx.mods, S = P.settings, root = document.getElementById('ui') || document.body.appendChild(h('div', { id: 'ui' })), Q = new URLSearchParams(location.search);
  document.body.classList.add('menu-open'); root.textContent = '';
  let OPT = {}; if (M.cars) try { OPT = M.cars.OPTIONS || (await import('./cars.js')).OPTIONS || {}; } catch { }
  const touchDev = Q.has('touch') || matchMedia('(pointer:coarse)').matches, snd = k => { try { M.audio?.ui?.(k); } catch { } };
  const coarse = { on: touchDev };
  const $scr = h('div', { id: 'screen' }), $hud = h('div', { id: 'hud', 'aria-hidden': 'true' }), $touch = h('div', { id: 'touch' }), $cur = h('div', { id: 'curtain' }), $rot = h('div', { id: 'rotate' }, h('div.sign', {}, h('b', {}, 'Telefonu yan çevir'), h('span', {}, 'E-5 yatay ekranda akar')));
  root.append($hud, $touch, $scr, $cur, $rot);

  const maps = new Set(); let tachRef = null; try { const G = 'ABCŞşİıĞğÇçÖöÜü₺0'; Promise.all(['800 20px "Saira Condensed"', '700 20px "Saira Condensed"', 'italic 800 20px "Saira Condensed"', '600 14px Saira', '500 14px Saira'].map(x => document.fonts.load(x, G))).then(() => { for (const m of maps) m.dirty = true; if (tachRef) tachRef.key = ''; }).catch(() => { }); } catch { }

  // ---------------------------------------------------------------- kariyer verisi
  const raw = () => M.race?.EVENTS || [];
  const TYPE = { sprint: 'Sprint', circuit: 'Tur yarışı', tur: 'Tur yarışı', lap: 'Tur yarışı', time: 'Zamana karşı', timetrial: 'Zamana karşı', zaman: 'Zamana karşı', drag: 'Drag', drift: 'Drift', knockout: 'Eleme', eleme: 'Eleme', duel: 'Düello', duello: 'Düello', radar: 'Radar avı', boss: 'Patron', outrun: 'Kaçış', kacis: 'Kaçış', makas: 'Makas', traffic: 'Makas', nearmiss: 'Makas', checkpoint: 'Kontrol noktası' };
  function evs() {
    const D = P.done || {}; return raw().map((e, i) => {
      const a = e.s0 ?? e.start ?? e.s ?? 0, len = e.length ?? e.len ?? e.dist ?? (e.s1 != null ? Math.abs(e.s1 - a) : e.end != null ? Math.abs(e.end - a) : 3000), dir = e.dir ?? (e.s1 != null ? Math.sign(e.s1 - a) : 1) ?? 1, b = e.s1 ?? e.end ?? a + dir * len, ty = e.type ?? e.kind ?? e.mode ?? 'sprint', d = D[e.id];
      const locked = 'unlocked' in e ? !e.unlocked : !!e.locked, rec = e.records;
      return { raw: e, id: e.id, no: e.no ?? i + 1, name: e.name ?? e.title ?? 'Yarış ' + (i + 1), stage: e.stage ?? e.chapter ?? 1, stageName: e.stageName, kind: ty, type: e.typeName || TYPE[String(ty).toLowerCase()] || String(ty), a, dir, b, s0: Math.min(a, b), s1: Math.max(a, b), len, laps: e.laps, from: e.from, to: e.to, rounds: e.rounds?.length, boss: !!e.boss || !!e.final, goal: e.goal, rivals: e.rivalCount ?? (Array.isArray(e.rivals) ? e.rivals.length : e.rivals), names: Array.isArray(e.rivals) ? e.rivals.map(q => q.name).filter(Boolean) : [], reward: e.reward ?? e.money ?? 0, rep: e.rep ?? 0, unlock: e.unlockText ?? e.unlock, desc: e.desc ?? e.text ?? '', target: e.target ?? e.goal, done: !!d, place: rec?.place || (typeof d === 'number' ? d : null), best: rec, locked };
    });
  }
  const best = b => !b ? null : typeof b === 'number' ? fmtTime(b) : b.time ? fmtTime(b.time) : b.score ? nf(b.score) + ' puan' : null, UNIT = p => p && p + '.';

  // ---------------------------------------------------------------- garaj sahnesi
  let gModel = null, gId = null, stageOn = false;
  function stage(on) { if (on === stageOn) return; stageOn = on; document.body.classList.toggle('stage', on && !!M.fx?.garage); try { M.fx?.garage?.(on); } catch (e) { console.error(e); } if (on) showCar(P.car, true); }
  function showCar(id, force) { if (!M.cars?.buildCar || !M.fx?.garageModel) return; if (gId === id && gModel) { if (force) M.fx.garageModel(gModel); return; } const old = gModel; try { gModel = M.cars.buildCar(id, clone(P.tuning[id]), { player: true }); gId = id; M.fx.garageModel(gModel); old?.dispose?.(); } catch (e) { console.error(e); } }
  const applyT = t => { try { gModel?.applyTuning?.(clone(t)); } catch (e) { console.error(e); } };

  // ---------------------------------------------------------------- ekran yöneticisi
  // Kadraj kaydırma: setViewOffset tam boyutu pencere oranına çevirir ki araç yatayda gerilmesin
  function fixCam() { const c = M.fx?.garageCam?.(); if (!c || c._ui) return; c._ui = true; const f = c.setViewOffset; c.setViewOffset = function (fw, fh, x, y, w, hh) { const W = innerWidth, H = innerHeight; f.call(this, W, H, x / fw * W, y / fh * H, w / fw * W, hh / fh * H); }; }
  const SC = {}, mem = {}; let cur = null, stack = [], busy = false, lastDrive = null, lastEvent = null;
  function render(id, arg, focusKey) {
    cur?.leave?.(); $scr.textContent = ''; const v = SC[id](arg) || {}; cur = { id, arg, ...v }; stage(v.stage !== undefined ? v.stage : ctx.mode === 'menu' || ctx.mode === 'garage'); $scr.append(v.el); $scr.dataset.id = id; if (stageOn) { fixCam(); M.fx?.garageFrame?.(...(v.frame || [0, 0])); } document.body.classList.toggle('scrim', !!v.scrim);
    v.after?.(); const f = (focusKey && v.el.querySelector(`[data-k="${focusKey}"]`)) || (v.focus && v.el.querySelector(v.focus)) || v.el.querySelector('[data-f]:not([disabled])'); f?.focus({ preventScroll: true }); f?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  const keep = () => { if (cur) mem[cur.id] = document.activeElement?.dataset?.k; };
  function go(id, arg) { keep(); if (cur) stack.push([cur.id, cur.arg]); snd('select'); render(id, arg); }
  function replace(id, arg) { keep(); render(id, arg); }
  function base(id, arg) { stack = []; render(id, arg, mem[id]); }
  function back() { if (busy) return; if (cur?.onBack && cur.onBack() === true) return; const p = stack.pop(); if (p) { snd('back'); keep(); if ((cur.id === 'garage' || cur.id === 'car') && !['garage', 'car'].includes(p[0])) ctx.setMode(stack[0]?.[0] === 'pause' || p[0] === 'pause' ? 'pause' : 'menu'); render(p[0], p[1], mem[p[0]]); } else if (cur?.id === 'pause') resume(); }
  function closeAll() { cur?.leave?.(); cur = null; stack = []; $scr.textContent = ''; delete $scr.dataset.id; document.body.classList.remove('scrim'); stage(false); document.activeElement?.blur?.(); }
  function resume() { snd('back'); closeAll(); ctx.input.clear(); ctx.setMode('drive'); }
  function pause() { if (ctx.mode !== 'drive') return; ctx.setMode('pause'); }
  const F = (at = {}) => ({ type: 'button', 'data-f': true, ...at });
  const head = (t, sub, ...x) => h('header.head', {}, h('button.back', F({ 'data-k': 'back', 'aria-label': 'Geri', onclick: back, html: ARROW_L })), h('div', {}, h('h2', {}, t), sub ? h('p', {}, sub) : null), h('div.wallet', {}, ...x, h('b', {}, money(P.money)), h('span', {}, nf(P.rep) + ' itibar')));
  const hint = (...k) => h('footer.keys', {}, k.map(([a, b]) => h('span', {}, kbd(...[].concat(a)), b)));

  /** Ağır yükleme sırasında levha perdesi */
  function curtain(t, sub, fn) {
    if (busy) return; busy = true; $cur.textContent = ''; $cur.append(h('div.sign.big', {}, h('span', {}, sub), h('b', {}, t)), h('i.lane', {})); $cur.classList.add('on');
    setTimeout(async () => { try { await fn(); } catch (e) { console.error('ui curtain', e); ctx.setMode('menu'); base('main'); } setTimeout(() => { $cur.classList.remove('on'); busy = false; }, 260); }, 120);
  }
  const zoneT = s => { const z = track.zone(s); return [z.ilce || z.mahalle, z.mahalle]; }, dirT = d => d > 0 ? 'Ankara yönü' : 'Edirne yönü';
  function driveFrom(s, dir) { P.save(); const z = zoneT(s); curtain(z[0], z[1] + ', ' + dirT(dir), () => { closeAll(); ctx.startFree(clamp(s, 60, track.length - 60), dir); lastDrive = { s, dir }; }); }
  function startRace(e) { if (!e || e.locked) return snd('error'); P.save(); lastEvent = e.id; curtain(e.name, zoneT(e.a)[0] + ', ' + dirT(e.dir), async () => { closeAll(); await M.race.start(e.id); if (ctx.mode !== 'drive') ctx.setMode('drive'); }); }
  function toMain() { try { M.race?.stop?.(); } catch { } P.save(); ctx.setMode('menu'); base('main'); }

  // ---- ana menü
  const fsBtn = () => h('button.ghost', F({ 'data-k': 'fs', onclick: () => { try { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen?.())?.catch?.(() => { }); } catch { } } }), 'Tam ekran');
  SC.main = () => {
    const E = evs(), dn = E.filter(e => e.done).length, c = carById(P.car), nx = E.find(e => !e.done && !e.locked), info = h('p.minfo', {}, '');
    const it = [['kariyer', 'Kariyer', E.length ? `${dn} / ${E.length} yarış tamamlandı${nx ? '. Sıradaki: ' + nx.name : ''}` : 'Semt semt E-5 yarışları', () => go('career')], ['serbest', 'Serbest Sürüş', lastDrive ? 'Kaldığın yerden: ' + zoneT(lastDrive.s)[1] + ', ' + dirT(lastDrive.dir) : '139 kilometrenin istediğin noktasından gir', () => lastDrive ? driveFrom(lastDrive.s, lastDrive.dir) : go('map')], ['garaj', 'Garaj', c.name + ', ' + tunedSpec(P.car, P.tuning[P.car]).power + ' bg', () => { ctx.setMode('garage'); go('car'); }], ['harita', 'Harita', 'Silivri’den Çayırova’ya gerçek güzergâh', () => go('map')], ['ayar', 'Ayarlar', 'Görüntü, hava, ses, vites', () => go('settings')], ['kontrol', 'Kontroller', 'Klavye, gamepad, dokunmatik', () => go('controls')]];
    const el = h('section.main', {}, h('i.lane', {}),
      h('div.brand', {}, h('span.shield', {}, 'E-5'), h('h1', {}, 'Underground'), h('p', {}, 'İstanbul, gece, 139 km gerçek yol')),
      h('nav.menu.hov', { 'aria-label': 'Ana menü' }, it.map(([k, n, d, f]) => h('button', F({ 'data-k': k, onclick: f, onfocus: () => setT(info, d) }), h('span', {}, n), h('i', { html: ARROW })))), info,
      h('div.wallet', {}, h('b', {}, money(P.money)), h('span', {}, nf(P.rep) + ' itibar')),
      h('div.mfoot', {}, h('span', {}, 'Harita verisi © OpenStreetMap katkıcıları'), h('span.np', {}), fsBtn()));
    return { el, stage: true, focus: '.menu button', orbit: true, frame: [.3, 0], tick: () => setT(el.querySelector('.np'), M.audio?.track?.title ? 'Çalan: ' + M.audio.track.title : '') };
  };

  // ---- araç seçimi
  SC.car = () => {
    let i = Math.max(0, CARS.findIndex(c => c.id === P.car)); const last = {}, nm = h('div.cname', {}), st = h('div.cstat', {}), dots = h('div.cdots', {});
    const upd = d => { i = (i + d + CARS.length) % CARS.length; const c = CARS[i]; P.car = c.id; showCar(c.id); const sp = tunedSpec(c.id, P.tuning[c.id]); nm.replaceChildren(h('p', {}, `${c.cls}, ${c.year}`), h('h3' + (c.name.length > 16 ? '.long' : ''), {}, c.name), h('p.d', {}, c.desc), h('div.tags', {}, h('span', {}, { RWD: 'Arkadan itiş', FWD: 'Önden çekiş', AWD: 'Dört çeker' }[c.drive]), h('span', {}, c.cyl + ' silindir'), h('span', {}, c.turbo ? 'Turbo' : 'Atmosferik'), h('span', {}, c.box || c.gears.length + ' ileri'))); st.replaceChildren(statBars(perfOf(sp))); last[c.cat] = i;
      dots.replaceChildren(h('div.ccat', { role: 'tablist' }, CLASSES.map(k => h('button' + (k.id === c.cat ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': k.id === c.cat ? 'true' : 'false', onclick: () => { snd('move'); upd((last[k.id] ?? CARS.findIndex(q => q.cat === k.id)) - i); } }, k.name))),
        h('div.crow', {}, CARS.map((q, j) => q.cat !== c.cat ? null : h('button' + (j === i ? '.on' : ''), { type: 'button', 'aria-label': q.name, onclick: () => { snd('move'); upd(j - i); } }, q.short || q.name)))); dots.querySelector('.crow .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    upd(0); const el = h('section.car', {}, head('Araç seç', null), nm, st, h('button.arr.l', { type: 'button', 'aria-label': 'Önceki araç', html: ARROW_L, onclick: () => { snd('move'); upd(-1); } }), h('button.arr.r', { type: 'button', 'aria-label': 'Sonraki araç', html: ARROW, onclick: () => { snd('move'); upd(1); } }),
      h('div.deckc', {}, dots, h('div.acts', {}, h('button.btn.go', F({ 'data-k': 'mod', onclick: () => { P.save(); go('garage'); } }), 'Modifiye et'), h('button.btn', F({ 'data-k': 'yol', onclick: () => { P.save(); lastDrive ? driveFrom(lastDrive.s, lastDrive.dir) : go('map'); } }), 'Yola çık'))));
    return { el, stage: true, orbit: true, frame: [0, 0], focus: '[data-k=mod]', leave: () => P.save(), onKey: c => { if (c === 'ArrowLeft' || c === 'ArrowRight') { snd('move'); upd(c === 'ArrowLeft' ? -1 : 1); return true; } }, shoulder: d => upd(d) };
  };

  // ---- garaj / modifiye
  const nam = (a, fb) => (a?.length ? a : fb).map((o, i) => typeof o === 'string' ? { name: o, v: i } : { v: i, ...o }), col = (a, fb) => (a?.length ? a : fb).map(o => typeof o === 'string' ? { name: o, hex: o, v: o } : Array.isArray(o) ? { name: o[0], hex: o[1], v: o[1] } : { ...o, v: o.hex ?? o.v });
  const COLS = col(null, [['Kar beyazı', '#f2f4f5'], ['Gümüş', '#b9bfc6'], ['Füme', '#4a4f57'], ['Gece siyahı', '#0b0c0f'], ['Taksi sarısı', '#f7b500'], ['Sodyum turuncu', '#ff7a18'], ['Kırmızı', '#c4161c'], ['Bordo', '#5c0f1c'], ['Boğaz mavisi', '#0b5bd3'], ['Turkuaz', '#0fb5ba'], ['Levha yeşili', '#00703c'], ['Mor', '#7d1fd1']]);
  const FIN = { metallic: 'Metalik', gloss: 'Parlak', matte: 'Mat', mat: 'Mat', pearl: 'Sedef', chrome: 'Krom', candy: 'Candy', satin: 'Saten', carbon: 'Karbon' };
  const finishes = (OPT.finishes?.length ? OPT.finishes : ['gloss', 'metallic', 'matte', 'pearl']).map(o => typeof o === 'string' ? { v: o, name: FIN[o] || o } : { ...o, v: o.v ?? o.id ?? o.value, name: o.name || FIN[o.id] });
  const paints = col(OPT.paints, COLS), neons = [{ name: 'Yok', v: null, hex: 'transparent' }, ...col(OPT.neons, [['Turuncu', '#ff7a18'], ['Camgöbeği', '#19e3ff'], ['Mor', '#b43cff'], ['Kırmızı', '#ff2b2b'], ['Yeşil', '#2bff6a'], ['Beyaz', '#ffffff'], ['Pembe', '#ff3ca8']]).filter(n => n.v)];
  const CATS = [
    { id: 'perf', name: 'Performans' },
    { id: 'boya', name: 'Boya', g: [{ f: 'paint', name: 'Gövde rengi', o: paints, p: 600, c: 1 }, { f: 'finish', name: 'Yüzey', o: finishes, p: 900 }, { f: 'paint2', name: 'İkinci renk', o: paints, p: 400, c: 1 }] },
    { id: 'vinil', name: 'Kaplama', g: [{ f: 'vinyl', name: 'Desen', o: nam(OPT.vinyls, ['Yok', 'Şerit', 'Alev', 'Tribal']), p: 1200 }, { f: 'vinylColor', name: 'Desen rengi', o: paints, p: 300, c: 1 }] },
    { id: 'jant', name: 'Jant', g: [{ f: 'rims', name: 'Model', o: nam(OPT.rims, ['Stok', '5 kollu', 'Çok kollu', 'Derin']), p: 2200 }, { f: 'rimColor', name: 'Jant rengi', o: paints, p: 400, c: 1 }] },
    { id: 'neon', name: 'Neon', g: [{ f: 'neon', name: 'Alt neon', o: neons, p: 1500, c: 1 }, { f: 'neonPulse', name: 'Efekt', o: [{ name: 'Sabit', v: false }, { name: 'Nabız', v: true }], p: 700 }] },
    { id: 'spoiler', name: 'Spoiler', g: [{ f: 'spoiler', name: 'Spoiler', o: nam(OPT.spoilers, ['Yok', 'Bagaj dudağı', 'Yarış']), p: 1800 }] },
    { id: 'kit', name: 'Gövde kiti', g: [{ f: 'kit', name: 'Gövde kiti', o: nam(OPT.kits, ['Stok', 'Sokak', 'Geniş']), p: 4500 }] },
    { id: 'kaput', name: 'Kaput', g: [{ f: 'hood', name: 'Kaput', o: nam(OPT.hoods, ['Stok', 'Havalı', 'Karbon']), p: 1600 }] },
    { id: 'cam', name: 'Cam filmi', g: [{ f: 'tint', name: 'Koyuluk', o: [['Filmsiz', .1], ['Açık', .3], ['Orta', .55], ['Koyu', .75], ['Limuzin', .92]].map(([name, v]) => ({ name, v })), p: 500 }] },
    { id: 'far', name: 'Far', g: [{ f: 'headlight', name: 'Far rengi', o: col(null, [['Halojen', '#ffd9a0'], ['Xenon', '#eaf2ff'], ['Buz mavisi', '#a9ccff'], ['Sarı sis', '#ffc93c'], ['Mor ötesi', '#c9a8ff']]), p: 800 }] },
    { id: 'plaka', name: 'Plaka' }];
  const same = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < .011 : String(a ?? null).toLowerCase() === String(b ?? null).toLowerCase();
  let gcat = 'boya', ggrp = 0;
  SC.garage = () => {
    const id = P.car, T = P.tuning[id], own = T.owned ||= {}, base0 = defaultTuning(id); let sel = null;
    const tabs = h('div.gtabs', { role: 'tablist' }), subs = h('div.gsubs', {}), strip = h('div.gstrip', {}), info = h('div.ginfo', {}), side = h('div.cstat', {}), hd = head(carById(id).name, 'Modifiye garajı');
    const has = (g, o) => same(T[g.f], o.v) || same(base0[g.f], o.v) || o.v === null || o.v === 0 || o.v === false || (own[g.f] || []).some(v => same(v, o.v));
    const pay = n => { P.money -= n; P.save(); setT(hd.querySelector('.wallet b'), money(P.money)); snd('buy'); };
    const spec = t => perfOf(tunedSpec(id, t)); const showStats = b => side.replaceChildren(statBars(spec(T), b));
    function buyBtn(o) { const { t, p, on, fit, need } = o, short = p > P.money; info.replaceChildren(h('div', {}, h('b', {}, t), h('span', {}, o.d || '')), fit ? h('span.fit', {}, need || 'Takılı') : h('button.btn.go', F({ 'data-k': 'buy', disabled: short, onclick: on }), p ? h('span', {}, short ? 'Para yetmiyor' : 'Satın al') : 'Tak', p ? h('em', {}, money(p)) : null)); }
    const toBuy = () => { const y = info.querySelector('[data-k=buy]'); if (y) y.disabled ? snd('error') : y.focus(); };
    function pick(g, o, el) {
      const prev = sel; sel = o; for (const b of strip.children) b.classList.toggle('sel', b === el); if (prev !== o) { applyT({ ...T, [g.f]: o.v }); }
      const ok = has(g, o), p = ok ? 0 : g.p + (typeof o.v === 'number' && g.f !== 'tint' ? (o.v - 1) * Math.round(g.p * .25 / 50) * 50 : 0);
      buyBtn({ t: o.name || String(o.v), d: g.name, p, fit: same(T[g.f], o.v), on: () => { if (p > P.money) return snd('error'); T[g.f] = o.v; if (!ok) (own[g.f] ||= []).push(o.v); pay(p); applyT(T); draw(o.v); } });
    }
    function drawPerf(keyF) {
      const cards = Object.entries(PERF).map(([k, n]) => { const L = T.perf[k], mx = L >= 3, c = mx ? 0 : PERF_COST[L + 1]; return h('button.opt.part' + (mx ? '.max' : ''), F({ 'data-k': 'p-' + k, onfocus: e => pickP(k, e.currentTarget), onclick: e => { if (e.detail === 0) toBuy(); } }), h('b', {}, n), h('span.lv', {}, [1, 2, 3].map(q => h('i' + (q <= L ? '.on' : '')))), h('em', {}, mx ? 'Tam' : money(c))); });
      strip.replaceChildren(...cards); (cards.find(c => c.dataset.k === keyF) || cards[0]).focus();
    }
    const LV = ['Stok', 'Sokak', 'Spor', 'Yarış'], PD = { engine: 'Daha fazla beygir ve tork', turbo: 'Aşırı besleme basıncı', gearbox: 'Kısa vites geçişi', tires: 'Tutunma', brakes: 'Durma mesafesi', weight: 'Hafif gövde', nitro: 'Kapasite ve itiş', susp: 'Viraj dengesi' };
    function pickP(k, el) { for (const b of strip.children) { b.classList.toggle('sel', b === el); } const L = T.perf[k], mx = L >= 3, t = clone(T); if (!mx) t.perf[k]++; showStats(mx ? null : spec(t)); const c = mx ? 0 : PERF_COST[L + 1]; buyBtn({ t: `${PERF[k]}: ${LV[mx ? 3 : L + 1]}`, d: PD[k], p: c, fit: mx, need: 'En üst seviye', on: () => { if (c > P.money) return snd('error'); T.perf[k]++; pay(c); snd('wrench'); drawPerf('p-' + k); } }); }
    function draw(keyV) {
      const c = CATS.find(x => x.id === gcat); sel = null; for (const b of tabs.children) b.classList.toggle('on', b.dataset.k === 't-' + gcat); subs.replaceChildren(); strip.className = 'gstrip'; side.style.display = gcat === 'perf' ? '' : 'none'; el.dataset.cat = gcat;
      if (gcat === 'perf') { showStats(); return drawPerf(); }
      if (gcat === 'plaka') {
        const inp = h('input', { type: 'text', maxlength: 10, 'data-f': true, 'data-k': 'plate', value: T.plate || '', 'aria-label': 'Plaka', spellcheck: 'false', autocomplete: 'off' }), norm = v => v.toLocaleUpperCase('en').replace(/[İI]/g, 'I').normalize('NFD').replace(/[^A-Z0-9 ]/g, '').replace(/ +/g, ' ').slice(0, 10), set = () => { const v = norm(inp.value).trim(); buyBtn({ t: v || 'Boş plaka', d: 'Plaka', p: 0, fit: !v || v === T.plate, need: v ? 'Takılı' : 'En az bir karakter', on: () => { T.plate = v; P.save(); snd('buy'); applyT(T); set(); } }); };
        inp.addEventListener('input', () => { const v = norm(inp.value); if (v !== inp.value) inp.value = v; applyT({ ...T, plate: v.trim() || T.plate }); set(); }); strip.replaceChildren(h('label.plate', {}, h('i', {}, 'TR'), inp), h('p.pnote', {}, 'Yaz, Enter ile tak. Harf ve rakam, en çok 10 karakter.')); set(); inp.focus(); inp._enter = () => (info.querySelector('[data-k=buy]') || tabs.querySelector('.on')).click?.(); return;
      }
      ggrp = Math.min(ggrp, c.g.length - 1); if (c.g.length > 1) subs.replaceChildren(...c.g.map((g, i) => h('button' + (i === ggrp ? '.on' : ''), F({ 'data-k': 's-' + i, onclick: () => { applyT(T); ggrp = i; snd('move'); draw(); } }), g.name)));
      const g = c.g[ggrp]; let cl = null; strip.classList.toggle('cols', !!g.c);
      const os = [...g.o]; if (g.c && T[g.f] && !os.some(o => same(o.v, T[g.f]))) os.push({ name: 'Özel renk', hex: T[g.f], v: T[g.f] });
      const bs = os.map((o, i) => { const on = same(T[g.f], o.v), b = h('button.opt' + (on ? '.on' : '') + (has(g, o) ? '.own' : ''), F({ 'data-k': 'o-' + i, 'aria-label': o.name, title: o.name, onfocus: () => pick(g, o, b), onclick: e => { pick(g, o, b); if (e.detail === 0) toBuy(); } }), o.hex ? h('i.sw' + (o.v === null ? '.no' : ''), { style: o.v === null ? '' : `background:${o.hex}` }) : h('b', {}, o.name), o.hex ? null : h('em', {}, on ? 'Takılı' : has(g, o) ? 'Senin' : money(g.p + (typeof o.v === 'number' && g.f !== 'tint' ? (o.v - 1) * Math.round(g.p * .25 / 50) * 50 : 0)))); if (same(keyV !== undefined ? keyV : T[g.f], o.v)) cl = b; return b; });
      strip.replaceChildren(...bs);
      if (g.c) { const ci = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(T[g.f]) ? T[g.f] : '#ff7a18', 'aria-label': 'Özel renk' }), w = h('label.opt.cust', {}, ci, h('span', {}, 'Özel')); ci.addEventListener('input', () => pick(g, { name: 'Özel renk ' + ci.value, v: ci.value, hex: ci.value }, w)); strip.append(w); }
      (cl || bs[0]).focus({ preventScroll: true }); (cl || bs[0]).scrollIntoView({ inline: 'center', block: 'nearest' });
    }
    const cat = c => { applyT(T); gcat = c; ggrp = 0; snd('move'); draw(); };
    tabs.append(...CATS.map(c => h('button', { type: 'button', role: 'tab', 'data-k': 't-' + c.id, onclick: () => cat(c.id) }, c.name))); strip.addEventListener('wheel', e => { strip.scrollLeft += e.deltaY + e.deltaX; }, { passive: true });
    const el = h('section.garage', {}, hd, side, h('div.gdeck', {}, tabs, h('div.gmid', {}, subs, strip), info), hint([['Q', 'E'], 'kategori'], [['←', '→'], 'seçenek'], ['Enter', 'tak / satın al'], ['Esc', 'geri']));
    const sh = d => { const i = CATS.findIndex(c => c.id === gcat); cat(CATS[(i + d + CATS.length) % CATS.length].id); tabs.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); };
    return { el, stage: true, orbit: true, frame: [0, .3], after: () => { draw(); tabs.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, focus: '.gstrip .sel, .gstrip input', leave: () => { applyT(T); P.save(); }, shoulder: sh, onKey: c => c === 'KeyQ' ? (sh(-1), true) : c === 'KeyE' ? (sh(1), true) : c === 'Tab' ? (sh(1), true) : false, onBack: () => { if (document.activeElement?.dataset.k === 'buy') { strip.querySelector('.sel')?.focus(); return true; } } };
  };

  // ---- kariyer
  let selEv = null;
  SC.career = () => {
    const E = evs(), stages = [...new Set(E.map(e => e.stage))], cv = h('canvas', {}), det = h('div.edet', {}), list = h('div.elist', {}); let mv = null, pre = null;
    const pickE = (e, b) => { selEv = e.id; for (const x of list.querySelectorAll('.erow')) x.classList.toggle('sel', x === b); const z0 = zoneT(e.a), z1 = zoneT(e.b), bt = best(e.best);
      det.replaceChildren(h('p.ety', {}, e.type + ', ' + dirT(e.dir)), h('h3', {}, e.name), h('p.eroute', {}, e.from || z0[1], h('i', { html: ARROW }), e.to || z1[1]), e.desc ? h('p.edesc', {}, e.desc, e.goal ? h('b', {}, ' ' + e.goal.replace(/(\d)\.(\d)/g, '$1,$2')) : null) : null, h('dl', {}, [['Mesafe', km(e.len) + ' km'], e.laps > 1 && ['Tur', e.laps], e.rounds > 1 && ['Ayak', e.rounds], e.rivals && ['Rakip', e.rivals < 3 && e.names.length ? e.names.join(', ') : e.rivals], ['Ödül', money(e.reward)], e.rep && ['İtibar', '+' + nf(e.rep)], bt && ['En iyi', bt], e.done && ['Sonuç', e.place ? e.place + '. sıra' : 'Tamam']].filter(Boolean).map(([a, c]) => h('div', {}, h('dt', {}, a), h('dd', {}, c)))),
        e.locked ? h('p.elock', {}, h('b', {}, 'Kilitli. '), e.unlock || 'Önce açık yarışları bitir.') : h('button.btn.go', F({ 'data-k': 'start', onclick: () => startRace(e) }), e.done ? 'Tekrar yarış' : 'Yarışa gir')); if (mv) { mv.o.hi = [e.s0, e.s1]; mv.o.dir = e.dir; const pd = Math.max(700, (e.s1 - e.s0) * .06); mv.fit(e.s0 - pd, e.s1 + pd, 46); mv.draw(); } };
    for (const s of stages) { const es = E.filter(e => e.stage === s), dn = es.filter(e => e.done).length; list.append(h('div.stage-h', {}, h('b', {}, typeof s === 'number' ? s + '. bölüm' : s), h('span', {}, es[0].stageName || ''), h('em', {}, dn + ' / ' + es.length))); for (const e of es) { const b = h('button.erow' + (e.done ? '.done' : '') + (e.locked ? '.lock' : ''), F({ 'data-k': 'e-' + e.id, onpointerdown: () => { pre = selEv; }, onfocus: () => pickE(e, b), onclick: c => { if (c.detail === 0 || pre === e.id && !coarse.on) startRace(e); pre = e.id; } }), h('i', {}, e.no), h('span', {}, h('b', {}, e.name), h('small', {}, `${e.type}, ${km(e.len)} km${e.laps > 1 ? ' x ' + e.laps + ' tur' : ''}`)), h('em', {}, e.locked ? 'Kilitli' : e.done ? (e.place ? e.place + '.' : 'Tamam') : money(e.reward))); list.append(b); } }
    if (!E.length) list.append(h('p.empty', {}, 'Yarış listesi yüklenemedi. Serbest sürüş açık.'));
    const dn = E.filter(e => e.done).length, el = h('section.career', {}, head('Kariyer', E.length ? `${dn} / ${E.length} yarış tamamlandı` : ''), list, h('div.epane', {}, h('div.emap', {}, cv), det)), first = E.find(e => e.id === selEv) || E.find(e => !e.done && !e.locked) || E[0];
    return { el, scrim: true, after: () => { maps.clear(); maps.add(mv = new MapView(ctx, cv, { mini: true, player: false })); }, focus: first ? `[data-k="e-${first.id}"]` : null, tick: () => mv?.draw() };
  };

  // ---- harita
  SC.map = arg => {
    const inRace = !!M.race?.active, E = evs(), cv = h('canvas.mapc', { tabindex: -1 }), rl = h('canvas.ruler', {}), side = h('div.mside', {}), mv = new MapView(ctx, cv, { events: E }); maps.clear(); maps.add(mv); let anim = null, ev = null;
    const v0 = ctx.player && (ctx.mode === 'pause' || lastDrive) ? ctx.player.s : 98600, near = (A, s, f) => A.reduce((b, a) => Math.abs(f(a) - s) < Math.abs(f(b) - s) ? a : b);
    function choose(s, e) {
      ev = e || null; mv.o.selEvent = ev; s = clamp(s, 100, track.length - 100); mv.sel = s; mv.dirty = true; ruler(); const z = zoneT(s), st = near(world.stations, s, a => a[0]), ds = Math.abs(st[0] - s), ex = [...world.exits].filter(x => Math.abs(x[0] - s) < 1500).sort((a, b) => Math.abs(a[0] - s) - Math.abs(b[0] - s)).flatMap(x => x[2].split(';')).filter((x, i, A) => x && A.indexOf(x) === i).slice(0, 3);
      const kf = document.activeElement?.dataset?.k; side.replaceChildren(...(ev ? [h('div.sign', {}, h('span', {}, ev.type), h('b', {}, ev.name)), h('dl', {}, h('div', {}, h('dt', {}, 'Mesafe'), h('dd', {}, km(ev.len) + ' km')), h('div', {}, h('dt', {}, 'Ödül'), h('dd', {}, money(ev.reward)))), h('button.btn.go', F({ 'data-k': 'race', disabled: ev.locked || inRace, onclick: () => startRace(ev) }), ev.locked ? 'Kilitli' : 'Yarışa gir')] :
        [h('div.sign', {}, h('b', {}, z[0]), h('span', {}, z[1])), h('dl', {}, h('div', {}, h('dt', {}, 'Kilometre'), h('dd', {}, km(s))), h('div', {}, h('dt', {}, 'Hız sınırı'), h('dd', {}, track.limit(s) + ' km/h')), h('div', {}, h('dt', {}, 'Şerit'), h('dd', {}, track.laneCount(s, 1) + ' + ' + track.laneCount(s, -1))), ds < 2500 ? h('div', {}, h('dt', {}, 'Metrobüs'), h('dd', {}, st[1])) : null, ex.length ? h('div', {}, h('dt', {}, 'Levhalar'), h('dd', {}, ex.join(', '))) : null)]),
        inRace ? h('p.elock', {}, 'Yarış sırasında ışınlanma kapalı.') : !ev ? h('div.dirs', {}, h('button.btn.go', F({ 'data-k': 'w', onclick: () => driveFrom(s, -1) }), h('i', { html: ARROW_L }), 'Edirne yönü'), h('button.btn.go', F({ 'data-k': 'e', onclick: () => driveFrom(s, 1) }), 'Ankara yönü', h('i', { html: ARROW }))) : null); if (kf && ['w', 'e', 'race'].includes(kf)) (side.querySelector(`[data-k=${kf}]`) || side.querySelector('.btn'))?.focus({ preventScroll: true }); if (el?.isConnected) avoid();
    }
    const avoid = () => { const c = cv.getBoundingClientRect(); mv.o.avoid = [side, el.querySelector('.head'), el.querySelector('.mtools')].map(e => { const q = e.getBoundingClientRect(); return [q.left - c.left - 4, q.top - c.top - 4, q.width + 8, q.height + 8]; }); mv.dirty = true; };
    function fly(fit) { const a = [mv.cx, mv.cz, mv.k]; fit(); const b = [mv.cx, mv.cz, mv.k]; if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; [mv.cx, mv.cz, mv.k] = a; anim = { a, b, t: 0 }; }
    const at = (s, w) => fly(() => mv.fit(s - w, s + w, 60));
    const elev = track.Y; let emax = 1; for (let i = 0; i < track.n; i += 20) emax = Math.max(emax, elev[i]);
    function ruler() { const r = rl.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = r.width, H = r.height, g = rl.getContext('2d'); if (w < 10) return; rl.width = w * d; rl.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); const X = s => 12 + s / track.length * (w - 24), y0 = H - 17; g.beginPath(); g.moveTo(X(0), y0); for (let x = 0; x <= w - 24; x += 2) g.lineTo(12 + x, y0 - 3 - elev[Math.min(track.n - 1, Math.round(x / (w - 24) * track.n))] / emax * (y0 - 22)); g.lineTo(X(track.length), y0); g.fillStyle = '#2a303a'; g.fill(); g.fillStyle = '#ff9a2e'; g.fillRect(12, y0, w - 24, 3); g.font = `600 11px ${SAN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let q = 0; q <= 130; q += w > 700 ? 10 : 20) { g.fillStyle = '#9aa1ab'; g.fillRect(X(q * 1000), y0 + 3, 1, 4); g.fillText(q, X(q * 1000), H - 5); } g.font = `800 12px ${CON}`; let lx = -99; for (const i of mv.geo.ilce) { const t = TR(i.name), tw = g.measureText(t).width, x = clamp(X(i.s), 12 + tw / 2, w - 12 - tw / 2); if (x - tw / 2 < lx + 6) continue; lx = x + tw / 2; g.fillStyle = '#cfd4da'; g.fillText(t, x, 9); } g.fillStyle = '#27e0ff'; for (const b of [world.named.bosphorus, world.named.halic]) g.fillRect(X(b[0]), y0, Math.max(3, X(b[1]) - X(b[0])), 3); if (mv.sel != null) { const x = X(mv.sel); g.fillStyle = '#fff'; g.fillRect(x - 1, 16, 2, y0 - 12); g.fillStyle = '#ff7a18'; g.beginPath(); g.arc(x, y0 + 1, 5, 0, TAU); g.fill(); } }
    const ptr = new Map(); let moved = 0, pinch = 0; const loc = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture?.(e.pointerId); ptr.set(e.pointerId, loc(e)); moved = 0; anim = null; }); cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const q = loc(e), A = [...ptr.values()]; if (A.length > 1) { const o = A.find(x => x !== p), d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(q[0] - o[0], q[1] - o[1]); if (d0 > 4) mv.zoom(d1 / d0, (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); moved = 99; } else { mv.cx -= (q[0] - p[0]) / mv.k; mv.cz -= (q[1] - p[1]) / mv.k; moved += Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]); mv.dirty = true; } p[0] = q[0]; p[1] = q[1]; });
    const up = e => { const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (moved < 7 && e.type === 'pointerup') { const m = mv.hits.find(m => Math.abs(m.x - p[0]) < 15 && Math.abs(m.y - p[1]) < 15); snd('move'); m ? choose(m.e.a, m.e) : choose(mv.nearS(p[0], p[1])); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', e => { e.preventDefault(); anim = null; const p = loc(e); mv.zoom(Math.exp(-e.deltaY * .0016), p[0], p[1]); }, { passive: false });
    const rs = e => { const r = rl.getBoundingClientRect(), s = clamp((e.clientX - r.left - 12) / (r.width - 24), 0, 1) * track.length; choose(s); if (mv.k < .02) at(s, 5000); else { anim = null; mv.center(s); } }; rl.addEventListener('pointerdown', e => { rl.setPointerCapture?.(e.pointerId); rs(e); }); rl.addEventListener('pointermove', e => { if (e.buttons) rs(e); });
    const N = world.named, pre = [['Tüm rota', () => fly(() => mv.fit(0, track.length, 60))], ['Avrupa', () => fly(() => mv.fit(57000, 98500, 60))], ['Boğaz', () => at((N.bosphorus[0] + N.bosphorus[1]) / 2, 1700)], ['Anadolu', () => fly(() => mv.fit(100000, track.length, 60))]];
    const el = h('section.map', {}, cv, head('Harita', 'Bir noktaya dokun, yönü seç, oradan gir'), side, h('div.mtools', {}, pre.map(([n, f], i) => h('button', F({ 'data-k': 'z' + i, onclick: f }), n)), h('button', { type: 'button', 'aria-label': 'Yakınlaştır', onclick: () => mv.zoom(1.6) }, '+'), h('button', { type: 'button', 'aria-label': 'Uzaklaştır', onclick: () => mv.zoom(1 / 1.6) }, '−')), rl, h('span.osm', {}, '© OpenStreetMap katkıcıları'));
    const step = d => { const st = 40 / mv.k; choose(clamp(mv.sel + d * Math.max(20, st), 0, track.length)); const [x, y] = mv.at(mv.sel); if (x < 80 || x > mv.w - 260 || y < 90 || y > mv.h - 60) mv.center(mv.sel); };
    return { el, stage: false, scrim: true, player: true, focus: '[data-k=e]', after: () => { mv.fit(Math.max(0, v0 - 21000), Math.min(track.length, v0 + 21000), 60); choose(v0); avoid(); },
      tick: dt => { if (anim) { anim.t = Math.min(1, anim.t + dt / .55); const q = 1 - (1 - anim.t) ** 3, { a, b } = anim, k = Math.exp(Math.log(a[2]) + (Math.log(b[2]) - Math.log(a[2])) * q), f = Math.abs(b[2] - a[2]) < 1e-9 ? q : (1 / k - 1 / a[2]) / (1 / b[2] - 1 / a[2]); mv.k = k; mv.cx = a[0] + (b[0] - a[0]) * f; mv.cz = a[1] + (b[1] - a[1]) * f; mv.dirty = true; if (anim.t >= 1) anim = null; } const w = mv.w; mv.draw(); if (w !== mv.w) { ruler(); avoid(); } },
      onKey: (c, rep) => { const f = document.activeElement?.dataset?.k; if ((c === 'ArrowLeft' || c === 'ArrowRight') && (rep || !/^z|back/.test(f || ''))) { if (!rep && (f === 'e' && c === 'ArrowLeft' || f === 'w' && c === 'ArrowRight')) return false; step(c === 'ArrowLeft' ? -1 : 1); return true; } if (c === 'Equal' || c === 'NumpadAdd') { mv.zoom(1.4); return true; } if (c === 'Minus' || c === 'NumpadSubtract') { mv.zoom(1 / 1.4); return true; } }, shoulder: d => mv.zoom(d > 0 ? 1.5 : 1 / 1.5) };
  };

  // ---- ayarlar
  const applyS = k => { try { if (k === 'quality') ctx.setQuality({ auto: 2, dusuk: 0, orta: 1, yuksek: 2, ultra: 3 }[S.quality] ?? 2); if (k === 'weather') M.fx?.setWeather?.(S.weather); if (k === 'music' || k === 'sfx') M.audio?.setVolumes?.(S.music, S.sfx); if (k === 'traffic') M.traffic?.setDensity?.(S.traffic); if (k === 'camera') ctx.camMode = S.camera; if (k === 'auto' && ctx.player) ctx.player.auto = S.auto; } catch (e) { console.error(e); } Ev.emit('settings', { key: k, value: S[k] }); };
  SC.settings = () => {
    const OO = [['Açık', true], ['Kapalı', false]], G = [['Görüntü', [['quality', 'Kalite', [['Otomatik', 'auto'], ['Düşük', 'dusuk'], ['Orta', 'orta'], ['Yüksek', 'yuksek'], ['Ultra', 'ultra']]], ['reflections', 'Islak zemin yansıması', OO], ['shake', 'Kamera sarsıntısı', OO], ['camera', 'Kamera', [['Yakın takip', 0], ['Uzak takip', 1], ['Tampon', 2], ['Kaput', 3]]]]],
      ['Sürüş', [['assist', 'Sürüş yardımı', [['Kolay', 'kolay', 'ABS, çekiş ve denge kontrolü açık. Tuşu bırakınca araç şeride paralel kalır.'], ['Normal', 'normal', 'ABS ve hafif çekiş kontrolü. Kaymayı toplamana yardım eder, el freniyle drift serbest.'], ['Gerçekçi', 'gercekci', 'Yalnız aracın kendi donanımı. Kaymayı sen toplarsın.']]], ['steerSens', 'Direksiyon hassasiyeti', { min: .5, max: 1.5 }], ['auto', 'Vites', [['Otomatik', true], ['Manuel', false]]], ['', 'Tuşlar', () => go('keys')]]],
      ['Yol', [['time', 'Zaman', [['Gündüz', 'gunduz'], ['Gün batımı', 'gunbatimi'], ['Gece', 'gece'], ['Akan saat', 'akan']]], ['weather', 'Hava', [['Kuru', 'kuru'], ['Islak', 'islak'], ['Yağmur', 'yagmur'], ['Rastgele', 'rastgele']]], ['traffic', 'Trafik', [['Yok', 0], ['Seyrek', .5], ['Normal', 1], ['Yoğun', 1.6]]], ['police', 'Polis (serbest sürüş)', OO], ['videoAds', 'Video reklamlar', OO]]], ['Ses', [['music', 'Müzik', { min: 0, max: 1 }], ['sfx', 'Efektler', { min: 0, max: 1 }]]]];
    const row = ([k, n, q]) => { if (typeof q === 'function') return h('button.srow.sgo', F({ 'data-k': 'r-keys', onclick: q }), h('b', {}, n), h('span.val', {}, 'Değiştir'), h('i', { html: ARROW })); const o = Array.isArray(q) ? q : null, mn = q.min, sp = q.max - q.min, note = o?.[0][2] ? h('p.snote', {}) : null; const val = h('span.val', {}), r = h('div.srow', { role: o ? 'group' : 'slider', tabindex: 0, 'data-f': true, 'data-k': 'r-' + k, 'aria-label': n }, h('b', {}, n), h('button', { type: 'button', tabindex: -1, 'aria-label': 'Önceki', html: ARROW_L, onclick: e => { e.stopPropagation(); r._lr(-1); } }), val, h('button', { type: 'button', tabindex: -1, 'aria-label': 'Sonraki', html: ARROW, onclick: e => { e.stopPropagation(); r._lr(1); } }));
      const sh = () => { if (o) { const x = o.find(x => same(x[1], S[k])) || o[0]; setT(val, x[0]); if (note) setT(note, x[2]); } else { r.setAttribute('aria-valuenow', Math.round(S[k] * 100)); val.replaceChildren(h('span.vol', {}, [...Array(10)].map((_, i) => h('i' + ((S[k] - mn) / sp * 10 > i + .4 ? '.on' : ''), { onclick: () => set(Math.round((mn + (i + 1) / 10 * sp) * 10) / 10) }))), h('em', {}, '%' + Math.round(S[k] * 100))); } }, set = v => { S[k] = v; snd('move'); applyS(k); P.save(); sh(); };
      r._lr = d => { if (o) { const i = Math.max(0, o.findIndex(x => same(x[1], S[k]))); set(o[(i + d + o.length) % o.length][1]); } else set(clamp(Math.round(S[k] * 10 + d) / 10, mn, mn + sp)); }; r._go = () => o && r._lr(1); sh(); return note ? [r, note] : r; };
    return { el: h('section.settings', {}, head('Ayarlar', null), h('div.scols', {}, [[0, 2], [1, 3]].map(c => h('div', {}, c.map(i => [h('h3', {}, G[i][0]), ...G[i][1].flatMap(row)])))), hint([['↑', '↓'], 'seç'], [['←', '→'], 'değiştir'], ['Esc', 'geri'])), scrim: true, focus: '.srow', onKey: c => { const a = document.activeElement; if (a?._lr && (c === 'ArrowLeft' || c === 'ArrowRight')) { a._lr(c === 'ArrowLeft' ? -1 : 1); return true; } if (a?._go && (c === 'Enter' || c === 'Space')) { a._go(); return true; } } };
  };

  // ---- kontroller
  const kn = id => keyName(keyOf(S.keys, id)), kns = id => keysOf(S.keys, id).map(keyName), KEYS = () => [[kns('gas'), 'Gaz'], [kns('brake'), 'Fren, geri vites'], [[kn('left'), kn('right'), ...kns('left').slice(1), ...kns('right').slice(1)], 'Direksiyon'], [kn('handbrake'), 'El freni'], [kn('nitro'), 'Nitro'], [[kn('shiftDown'), kn('shiftUp')], 'Vites düşür, yükselt (manuel)'], [kn('camera'), 'Kamera değiştir'], [kn('lookBack'), 'Arkaya bak'], [kn('reset'), 'Yola dön'], [kn('uturn'), 'Karşı yöne geç (serbest)'], [kn('map'), 'Harita'], [[kn('horn'), kn('flash')], 'Korna, selektör'], ['N', 'Sonraki parça'], [['Esc', kn('pause')], 'Duraklat']], PADK = [['RT', 'Gaz'], ['LT', 'Fren, geri vites'], ['Sol çubuk', 'Direksiyon'], ['A', 'El freni'], ['B / RB', 'Nitro'], ['LB / X', 'Vites düşür, yükselt'], ['Y', 'Kamera'], ['Back', 'Yola dön'], ['Start', 'Duraklat']], TOU = [['Sol alt', 'Direksiyon alanı, parmağı sağa sola kaydır'], ['Sağ alt', 'Gaz ve fren pedalı'], ['NOS', 'Nitro'], ['EL', 'El freni'], ['II', 'Duraklat']];
  const table = (t, a) => h('div', {}, h('h3', {}, t), a.map(([k, n]) => h('div.krow', {}, h('span', {}, kbd(...[].concat(k))), h('b', {}, n))));
  SC.controls = () => ({ el: h('section.controls', {}, head('Kontroller', null), h('div.scols', {}, h('div.ktab', {}, table('Klavye', KEYS()), h('button.btn', F({ 'data-k': 'keys', onclick: () => go('keys') }), 'Tuşları değiştir')), h('div', {}, table('Gamepad', PADK), table('Dokunmatik', TOU)))), scrim: true, focus: '.back' });
  SC.onboard = () => {
    const T0 = coarse.on ? TOU : KEYS().slice(0, 5).concat(KEYS().slice(6, 9)), g = h('div.seg', {}, [['Otomatik vites', true], ['Manuel vites', false]].map(([n, v]) => h('button' + (S.auto === v ? '.on' : ''), F({ onclick: e => { S.auto = v; applyS('auto'); for (const b of g.children) b.classList.toggle('on', b === e.currentTarget); snd('move'); } }), n)));
    return { el: h('section.onboard', {}, h('div.sign.big', {}, h('span', {}, 'E-5’e hoş geldin'), h('b', {}, 'Direksiyona geçmeden')), h('div.obody', {}, table(coarse.on ? 'Dokunmatik' : 'Klavye', T0), h('div', {}, h('h3', {}, 'Yolun kuralları'), h('p', {}, 'Yarışta trafiği sıyırarak geçmek nitro doldurur.'), h('p', {}, 'Kaybolursan ' + (coarse.on ? 'duraklatıp haritadan' : kn('reset') + ' tuşuyla') + ' yola dön.'), h('p', {}, 'Radarlar gerçek yerlerinde. Sınırı ne kadar aşarsan o kadar itibar.'), g, h('button.btn.go', F({ 'data-k': 'ok', onclick: () => { S.onboarded = true; P.save(); snd('select'); base('main'); } }), 'Anladım, başla')))), scrim: true, stage: true, focus: '[data-k=ok]', onBack: () => { S.onboarded = true; P.save(); base('main'); return true; } };
  };

  // ---- tuş atama: Enter ya da tıkla, sonra yeni tuşa bas. Dolu tuş seçilirse iki eylem tuşlarını değiştirir, hiçbir eylem tuşsuz kalmaz
  SC.keys = () => {
    const I = ctx.input, msg = h('p.kmsg', { role: 'status' }), rows = new Map(); let act = null; const FIX = { KeyN: 'Sonraki parça' }, BAN = /^(Escape|F\d+|Meta|OS|ContextMenu|PrintScreen|ScrollLock|Pause|NumLock|Fn|Audio|Media|Volume|Browser|Launch|$)/;
    const show = () => { for (const [id, b] of rows) { b._k.replaceChildren(...(act === id ? [h('em', {}, 'Bir tuşa bas')] : kbd(...kns(id)))); b.classList.toggle('wait', act === id); } }, say = (t, bad) => { setT(msg, t); setC(msg, 'bad', !!bad); };
    const stop = () => { act = null; I.capture = null; show(); }, name = id => ACTIONS.find(a => a.id === id).name, put = (K, id, c) => { if (ACTIONS.find(a => a.id === id).key === c) delete K[id]; else K[id] = c; };
    const save = () => { applyS('keys'); P.save(); };
    const begin = id => { if (act) return stop(); act = id; say(name(id) + ' için yeni tuşa bas. Esc vazgeçer.'); snd('select'); I.capture = c => {
      if (c === 'Escape') { say('Değişmedi.'); snd('back'); return stop(); } if (FIX[c]) { snd('error'); return say(keyName(c) + ' tuşu ayrılmış: ' + FIX[c] + '. Başka tuş seç.', true); } if (BAN.test(c)) { snd('error'); return say('Bu tuş kullanılamaz. Başka tuş seç.', true); }
      const K = { ...S.keys }, old = keyOf(K, id), o = ACTIONS.find(a => a.id !== id && keyOf(K, a.id) === c), alt = !o && ACTIONS.find(a => a.id !== id && keysOf(K, a.id).includes(c)); put(K, id, c); if (o) put(K, o.id, old); S.keys = K; save(); snd('move');
      say(name(id) + ': ' + keyName(c) + '.' + (o ? ` ${keyName(c)} tuşu ${o.name} içindi; ${o.name} artık ${keyName(old)}.` : alt ? ` ${alt.name} için yalnız ${kn(alt.id)} kaldı.` : '')); stop(); }; show(); };
    const cell = a => { const k = h('span', {}), b = h('button.kset', F({ 'data-k': 'k-' + a.id, onclick: () => begin(a.id) }), h('b', {}, a.name), k); b._k = k; rows.set(a.id, b); return b; };
    const el = h('section.keyset', {}, head('Tuşlar', null), h('div.kgrid', {}, ACTIONS.map(cell)), h('div.kfoot', {}, h('button.btn', F({ 'data-k': 'def', onclick: () => { stop(); S.keys = {}; save(); show(); snd('select'); say('Bütün tuşlar varsayılana döndü.'); } }), 'Varsayılana dön'), msg), hint(['Enter', 'değiştir'], ['Esc', 'geri'])); show(); say('Oklar ve Esc, başka bir eyleme verilmedikçe hep çalışır.');
    return { el, scrim: true, focus: '.kset', leave: () => { I.capture = null; } };
  };

  // ---- duraklat
  SC.pause = () => {
    const v = ctx.player, R = !!M.race?.active, s = v?.s || 0, z = zoneT(s), L = [['devam', 'Devam et', resume], R && lastEvent && ['bastan', 'Baştan başla', () => startRace({ ...evs().find(e => e.id === lastEvent), locked: false })], ['harita', 'Harita', () => go('map')], !R && ['garaj', 'Garaj', () => { lastDrive = { s, dir: ctx.dir }; ctx.setMode('garage'); go('car'); }], !R && raw().length && ['kariyer', 'Kariyer', () => go('career')], ['ayar', 'Ayarlar', () => go('settings')], ['kontrol', 'Kontroller', () => go('controls')], R && ['birak', 'Yarışı bırak', () => { try { M.race.stop(); } catch { } resume(); }], ['cik', 'Ana menü', () => { lastDrive = { s, dir: ctx.dir }; toMain(); }]].filter(Boolean);
    return { el: h('section.pause', {}, h('i.lane', {}), h('h2', {}, 'Mola'), h('nav.menu.hov.sm', {}, L.map(([k, n, f]) => h('button', F({ 'data-k': k, onclick: f }), h('span', {}, n), h('i', { html: ARROW })))), h('div.where', {}, h('div.sign', {}, h('b', {}, z[0]), h('span', {}, z[1])), h('p', {}, `km ${km(s)}, ${dirT(ctx.dir)}`), h('p', {}, `Toplam ${nf(P.stats.km, 1)} km, en yüksek ${nf(P.stats.topSpeed)} km/h`)), h('div.mfoot', {}, h('span', {}), fsBtn())), stage: false, scrim: true, focus: '[data-k=devam]' };
  };

  // ---- sonuç
  SC.results = d => {
    const p = d.failed ? 0 : d.place, ok = d.won ?? (p === 1), rw = d.reward || 0, rp = d.rep || 0, W = ['', 'Birinci', 'İkinci', 'Üçüncü'], e = evs().find(x => x.id === (d.id ?? lastEvent)), n1 = h('dd.cash', {}, money(0)), n2 = h('dd', {}, '+0'), nxt = evs().find(x => !x.done && !x.locked); let t = -.35, tk = 0;
    const rows = [d.time != null && ['Süre', fmtTime(d.time)], d.score > 0 && ['Puan', nf(d.score)], d.maxSpeed && ['En yüksek hız', nf(d.maxSpeed) + ' km/h'], ...(d.targets || []).slice(0, 5).map(q => [q.label, (q.got ? nf(q.got) + ' / ' : '') + nf(q.value)])].filter(Boolean), tab = d.table, pts = tab?.some?.(r => r.points != null);
    const T = Array.isArray(tab) && tab.length > 1 ? h('ol.stand', {}, tab.slice(0, 8).map((r, i) => h('li' + (r.you ? '.me' : ''), {}, h('i', {}, i + 1), h('b', {}, r.name), h('small', {}, r.car || ''), h('span', {}, pts ? r.points + ' puan' : r.time ? i ? '+' + nf(r.gap, 2) : fmtTime(r.time) : '')))) : null;
    return { el: h('section.results' + (ok ? '.win' : ''), {}, h('div.rtop', {}, p ? h('b.rp', {}, p + '.') : null, h('div', {}, h('h2', {}, e?.type === 'kacis' ? (ok ? 'Kurtuldun' : 'Kaçamadın') : p ? W[p] || p + '. sıra' : 'Yarış bitti'), h('p', {}, (e?.name || d.name || '') + (d.reason ? ': ' + d.reason : '')), d.record ? h('span.rec', {}, 'Yeni rekor') : null, d.unlocked?.length ? h('p.unl', {}, 'Açılan: ' + d.unlocked.map(u => u.name).join(', ')) : null)), h('div.rbody', {}, h('dl', {}, rows.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b))), h('div', {}, h('dt', {}, 'Ödül'), n1), h('div', {}, h('dt', {}, 'İtibar'), n2)), T), h('div.acts', {}, h('button.btn.go', F({ 'data-k': 'next', onclick: () => { try { M.race?.stop?.(); } catch { } ctx.setMode('menu'); stack = [['main']]; selEv = nxt?.id ?? selEv; replace('career'); } }), nxt ? 'Sıradaki yarış' : 'Kariyere dön'), e ? h('button.btn', F({ 'data-k': 'again', onclick: () => startRace({ ...e, locked: false }) }), 'Tekrar') : null, h('button.btn', F({ 'data-k': 'free', onclick: () => { try { M.race?.stop?.(); } catch { } resume(); } }), 'Buradan sürmeye devam'), h('button.btn', F({ 'data-k': 'menu', onclick: toMain }), 'Ana menü'))), stage: false, scrim: true, focus: '[data-k=next]',
      tick: dt => { if (t >= 1) return; t += dt / 1.4; const q = 1 - (1 - clamp(t, 0, 1)) ** 3; setT(n1, money(rw * q)); setT(n2, '+' + nf(rp * q)); if ((tk += dt) > .07 && t > 0 && rw) { tk = 0; snd('tick'); } }, onBack: () => { toMain(); return true; } };
  };

  // ================================================================ SÜRÜŞ GÖSTERGELERİ
  const cT = h('canvas.tach', {}), cM = h('canvas', {}), tach = tachRef = new Tach(cT), mini = new Mini(ctx, cM);
  const H = { race: h('div.h-race', {}), pos: h('b.pos', {}), tot: h('span.tot', {}), title: h('p.rt', {}), r1: h('div.rl', {}), r2: h('div.rl', {}), r3: h('div.rl', {}), bar: h('i', {}), st: h('ol.st', {}), next: h('div.h-next', {}), ndist: h('span.nd', {}), loc: h('b', {}), sub: h('span', {}), lim: h('div.lim', {}), toast: h('div.h-toast.sign', {}), tA: h('b', {}), tB: h('span', {}), pops: h('div.h-pops', {}), msg: h('div.h-msg', {}), mA: h('b', {}), mB: h('span', {}), cd: h('div.h-cd', {}), cN: h('b', {}), wrong: h('div.h-wrong', {}, h('i', {}), h('b', {}, 'Ters yön')), hint: h('div.h-hint', {}), flash: h('div.h-flash', {}), score: h('div.h-score', {}), sA: h('b', {}), sB: h('span', {}), sC: h('i', {}), prompt: h('div.h-prompt', {}, kbd(kn('flash')), h('span', {}, 'Selektör yap')), clk: h('time', {}), song: h('div.h-song', {}), shift: h('div.h-shift', {}), sLo: h('i', {}), sN: h('u', {}), sT: h('b', {}) };
  const mk = c => { const a = h('span', {}), b = h('b', {}); c.append(a, b); c._a = a; c._b = b; return c; }; mk(H.r1); mk(H.r2); mk(H.r3);
  const stRows = [...Array(6)].map(() => { const e = h('li', {}), i = h('i', {}), b = h('b', {}), s = h('span', {}); e.append(i, b, s); e._i = i; e._b = b; e._s = s; H.st.append(e); return e; });
  H.race.append(H.title, h('div.pr', {}, H.pos, H.tot), H.r1, H.r2, H.r3, h('div.pbar', {}, H.bar), H.st); H.toast.append(H.tA, H.tB); H.msg.append(H.mA, H.mB); H.cd.append(h('div.lamps', {}, h('i', {}), h('i', {}), h('i', {})), H.cN); H.score.append(H.sA, H.sB, h('div', {}, H.sC)); H.shift.append(h('div', {}, H.sLo, H.sN), H.sT);
  const boards = [0, 1].map(() => { const e = h('div.sign', {}), l = [h('b', {}), h('b', {})]; e.append(...l); e._l = l; H.next.append(e); return e; }); H.next.append(H.ndist);
  const pops = [0, 1, 2].map(() => { const e = h('div', {}), a = h('b', {}), b = h('span', {}); e.append(a, b); e._a = a; e._b = b; H.pops.append(e); return e; });
  $hud.append(H.flash, H.race, H.next, h('div.h-map', {}, cM, h('div.where2', {}, H.loc, h('p', {}, H.clk, H.sub)), H.lim), h('div.h-tach', {}, cT), H.toast, H.pops, H.msg, H.cd, H.wrong, H.score, H.shift, H.prompt, H.hint, H.song);
  const rest = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
  let popI = 0, msgT = 0, toastT = 0, cdT = 0, hintT = 0, songT = 0, flashT = 0, slow = 0, wrongT = 0, finT = 0, finD = null, song = '', lastIl = '', ilT = 0, saveT = 0, exIdx = null; const shown = new Map(), q = {};
  function pop(a, b, c = '') { const e = pops[popI = (popI + 1) % 3]; e._a.textContent = a; e._b.textContent = b; e.className = c; H.pops.append(e); rest(e, 'on'); }
  function message(a, b, tone = 'info', t = 2.6) { setT(H.mA, a); setT(H.mB, b || ''); H.msg.className = 'h-msg ' + tone; rest(H.msg, 'on'); msgT = t; }
  function toast(s) { const z = track.zone(s), il = z.ilce || z.mahalle; shown.set(il, s); lastIl = il; setT(H.tA, il); setT(H.tB, il === z.mahalle ? '' : z.mahalle); rest(H.toast, 'on'); toastT = 4.2; }
  function hints(t = 11) { if (coarse.on) return; const L = { reset: 'yola dön', camera: 'kamera', nitro: 'nitro', uturn: 'karşı yön', map: 'harita' }; H.hint.replaceChildren(...[...(M.race?.active ? ['reset', 'camera', 'nitro'] : ['camera', 'reset', 'uturn', 'map', 'nitro']).map(k => [kn(k), L[k]]), ['Esc', 'duraklat']].map(([a, b]) => h('span', {}, kbd(a), b))); H.hint.classList.add('on'); hintT = t; }
  Ev.on('settings', e => { if (e.key === 'keys') H.prompt.firstChild.replaceWith(...kbd(kn('flash'))); });
  Ev.on('score', d => { if (d) pop(d.label || TR(d.kind), (d.kind === 'radar' ? nf(d.points) + ' km/h' : '+' + nf(d.points)) + (d.mult > 1 ? ' x' + nf(d.mult, d.mult % 1 ? 1 : 0) : ''), d.kind || ''); });
  Ev.on('nearmiss', d => { if (!M.race?.active || !['makas', 'drift'].includes(M.race.active.type)) pop(d.dist < .5 ? 'Kıl payı' : 'Makas', d.count > 1 ? 'x' + d.count : nf(d.dist * 100) + ' cm', 'makas'); });
  Ev.on('radar', d => { flashT = .5; rest(H.flash, 'on'); if (d.target == null) message(`Radar: ${nf(d.speed)} km/h`, `Sınır ${d.limit}${d.name ? ', ' + d.name : ''}${d.rep ? ', +' + d.rep + ' itibar' : ''}${d.record ? ', yeni rekor' : ''}`, 'bad', 3); });
  Ev.on('race:msg', d => message(d.text, d.sub, d.tone, d.time || 2.6));
  Ev.on('race:countdown', d => { const n = d?.n ?? d; H.cN.textContent = n > 0 ? n : 'Bas!'; H.cd.dataset.n = n > 0 ? n : 0; rest(H.cd, 'on'); cdT = 1.05; });
  Ev.on('race:start', d => { if (d?.id === '_kapisma') return; if (H.cd.dataset.n !== '0' || cdT <= 0) { H.cN.textContent = 'Bas!'; H.cd.dataset.n = 0; rest(H.cd, 'on'); } cdT = .9; });
  Ev.on('race:finish', d => { finD = d; finT = 2.8; });
  Ev.on('race:prompt', p => setC(H.prompt, 'on', !!p));
  Ev.on('freeroam', () => { shown.clear(); lastIl = ''; ilT = 0; hints(); });
  Ev.on('teleport', () => { exIdx = null; mini.yaw = null; });
  Ev.on('uturn', () => { exIdx = null; });
  Ev.on('mode', ({ to }) => {
    document.body.dataset.mode = to; if (to !== 'drive') P.save();
    if (to === 'drive') { if (cur) closeAll(); stage(false); resizeAll(); if (M.race?.active) hints(6); if (ctx.player) ctx.player.auto = ctx.player.auto ?? S.auto; }
    else if (to === 'pause') { if (!cur) base('pause'); } else if (to === 'results') { if (cur?.id !== 'results') base('results', finD || {}); }
  });
  const resizeAll = () => { tach.resize(); mini.resize(); mini.t = 0; }; addEventListener('resize', () => { resizeAll(); });
  /** Sıradaki gerçek yön levhası */
  function nextExit(v) {
    const E = world.exits, side = v.d >= 0 ? 1 : -1; let i = exIdx; if (i == null || !E[i] || E[i][1] !== side || (E[i][0] - v.s) * side < 8) { i = -1; if (side > 0) { for (let k = 0; k < E.length; k++) if (E[k][1] === 1 && E[k][0] > v.s + 8) { i = k; break; } } else for (let k = E.length - 1; k >= 0; k--) if (E[k][1] === -1 && E[k][0] < v.s - 8) { i = k; break; } exIdx = i < 0 ? null : i;
      const e = E[i], L = e ? [e] : []; if (e) for (const j of [i - 1, i + 1]) if (E[j] && E[j][1] === side && Math.abs(E[j][0] - e[0]) < 6 && L.length < 2) L.push(E[j]); boards.forEach((b, k) => { const t = L[k] ? L[k][2].split(';').filter(x => x && x.length < 34).sort((a, b) => (a.length > 22) - (b.length > 22)).slice(0, 2) : []; b.hidden = !t.length; setT(b._l[0], t[0] || ''); setT(b._l[1], t[1] || ''); }); }
    if (i < 0 || exIdx == null) { setC(H.next, 'off', true); return; } const D = Math.abs(E[i][0] - v.s); setC(H.next, 'off', D > 2500); setT(H.ndist, D > 950 ? nf(D / 1000, 1) + ' km' : Math.max(10, Math.round(D / 10) * 10) + ' m');
  }
  const line = (e, a, b, on = true) => { setC(e, 'off', !on); if (on) { setT(e._a, a); setT(e._b, b); } };
  const PTS = { drift: 1, makas: 1 };
  function raceHud(d) {
    setC(H.race, 'on', !!d); if (!d) { setC(H.score, 'on', false); setC($hud, 'scored', false); setC(H.shift, 'on', false); return; } const multi = d.total > 1 && !PTS[d.type];
    setT(H.title, d.title + (d.rounds > 1 ? ', ' + d.round + '. ayak' : '')); setC(H.race, 'multi', multi); if (multi) { setT(H.pos, d.pos); setT(H.tot, '/' + d.total); }
    const tl = d.timeLeft != null; setC(H.r1, 'warn', tl && d.timeLeft < 8); line(H.r1, tl ? 'Kalan süre' : 'Süre', tl ? nf(Math.max(0, d.timeLeft), 1) : fmtTime(d.time || 0));
    const outrun = d.leadGoal > 0; if (outrun) line(H.r2, 'Fark', (d.lead > 0 ? '+' : '') + Math.round(d.lead) + ' / ' + d.leadGoal + ' m'); else line(H.r2, 'Bitişe', d.dist > 950 ? nf(d.dist / 1000, 1) + ' km' : Math.max(0, Math.round((d.dist || 0) / 10) * 10) + ' m');
    let T = null; for (const t of d.targets || []) if (!t.hit && t.hit !== false || t.hit === false && !t.got) { T = t; break; } line(H.r3, T?.label, T ? nf(T.value) + (d.type === 'radar' ? ' km/h' : '') : '', !!T);
    const p = Math.round(clamp(outrun ? .5 + d.lead / d.leadGoal / 2 : d.progress || 0, 0, 1) * 400) / 400; if (H.bar._p !== p) { H.bar._p = p; H.bar.style.transform = `scaleX(${p})`; }
    const R = d.rivals || [], n = multi ? Math.min(6, R.length + 1) : 0; let ri = 0; for (let k = 0; k < 6; k++) { const e = stRows[k]; setC(e, 'off', k >= n); if (k >= n) continue; const me = k + 1 === d.pos; let r = null; if (!me) { for (const x of R) if (x.pos === k + 1) { r = x; break; } r ||= R[ri]; ri++; } setC(e, 'me', me); setT(e._i, k + 1); setT(e._b, me ? 'Sen' : r?.name || ''); setT(e._s, me || !r ? '' : (r.gap > 0 ? '+' : '') + Math.round(r.gap) + ' m'); }
    const sc = !!PTS[d.type]; setC(H.score, 'on', sc); setC($hud, 'scored', sc); if (sc) { setT(H.sA, nf(d.score + 0)); setT(H.sB, d.pending > 0 ? '+' + nf(d.pending) + (d.mult > 1 ? ' x' + nf(d.mult, d.mult % 1 ? 1 : 0) : '') : d.mult > 1 ? 'x' + nf(d.mult, d.mult % 1 ? 1 : 0) : 'puan'); const c = Math.round(clamp(d.combo || 0, 0, 1) * 100) / 100; if (H.sC._p !== c) { H.sC._p = c; H.sC.style.transform = `scaleX(${c})`; } }
    const sh = d.shift; setC(H.shift, 'on', !!sh); if (sh) { const a = Math.round(clamp(sh.rpm01, 0, 1) * 300) / 3; if (H.sN._p !== a) { H.sN._p = a; H.sN.style.left = a + '%'; } const z = Math.round(sh.lo * 100) + '-' + Math.round(sh.hi * 100); if (H.sLo._p !== z) { H.sLo._p = z; H.sLo.style.left = sh.lo * 100 + '%'; H.sLo.style.width = (sh.hi - sh.lo) * 100 + '%'; } setC(H.shift, 'now', sh.rpm01 >= sh.lo && sh.rpm01 <= sh.hi); setT(H.sT, sh.last || 'Yeşilde vites at'); }
  }
  const targets = []; let hud = null;
  ctx.events.on('teleport', () => { if (M.race?.active?.phase !== 'done') finT = 0; toastT = 0; H.toast.classList.remove('on'); lastIl = ''; ilT = 1.2; shown.clear(); });
  let lmAt = -99; ctx.events.on('landmark', l => { if (M.race?.active || ctx.time - lmAt < 7) return; lmAt = ctx.time; pop(l.name, '', 'lm'); });
  function drive(dt) {
    const v = ctx.player; if (!v) return; const I = ctx.input; hud = M.race?.active ? M.race.hud?.() || null : null;
    targets.length = 0; for (const b of ctx.bodies) if (b.kind === 'rival' || b.rival) targets.push(b);
    tach.draw(v, dt, v.auto !== false); setC($touch, 'auto', v.auto !== false); mini.draw(v, dt, targets);
    if ((slow -= dt) <= 0) {
      slow = .1; raceHud(hud); const z = track.zone(v.s), il = z.ilce || z.mahalle; setT(H.loc, z.mahalle); setT(H.clk, ctx.clock?.text || ''); setC($hud, 'day', (ctx.clock?.day || 0) + (ctx.clock?.dusk || 0) > .25); setT(H.sub, `${il === z.mahalle ? '' : il + ', '}km ${km(v.s)}`); const L = track.limit(v.s); setT(H.lim, L); setC(H.next, 'dy', v.s < 82400 || v.s > 105600); setC(H.lim, 'over', v.speed * 3.6 > L * 1.1); nextExit(v);
      if (il !== lastIl) { ilT += .1; const w = shown.get(il); if (ilT > 1.2 && toastT <= 0) { if (w == null || Math.abs(w - v.s) > 4000) toast(v.s); else lastIl = il; ilT = 0; } } else ilT = 0;
      const side = v.d >= 0 ? 1 : -1, w = hud ? !!hud.wrongWay : v.speed > 9 && ctx.dir !== side && (v.fwdSpeed ?? 1) > 0; wrongT = w ? wrongT + .1 : 0; setC(H.wrong, 'on', hud ? w : wrongT > .9);
      const ti = M.audio?.track?.title || ''; if (ti && ti !== song) { song = ti; H.song.replaceChildren(h('span', {}, 'Çalan'), h('b', {}, ti)); H.song.classList.add('on'); songT = 5; }
    }
    if (toastT > 0 && (toastT -= dt) <= 0) H.toast.classList.remove('on'); if (msgT > 0 && (msgT -= dt) <= 0) H.msg.classList.remove('on'); if (cdT > 0 && (cdT -= dt) <= 0) H.cd.classList.remove('on'); if (hintT > 0 && (hintT -= dt) <= 0) H.hint.classList.remove('on'); if (songT > 0 && (songT -= dt) <= 0) H.song.classList.remove('on'); if (flashT > 0 && (flashT -= dt) <= 0) H.flash.classList.remove('on');
    setC(H.toast, 'low', msgT > 0 || cdT > 0); if ((saveT += dt) > 20) { saveT = 0; P.save(); }
    if (finT > 0 && (finT -= dt) <= 0) { ctx.setMode('results'); return; }
    if (I.hit('Escape') || I.hit('KeyP')) { if (finT > 0) { finT = 0; ctx.setMode('results'); } else pause(); } else if (I.hit('KeyM')) { pause(); go('map'); }
  }

  // ================================================================ DOKUNMATİK
  const TI = ctx.input.touch; const hold = (el, on, off) => { const u = e => { el.classList.remove('on'); off(e); }; el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { } el.classList.add('on'); on(e); }); el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('contextmenu', e => e.preventDefault()); return el; };
  const steer = h('div.t-steer', {}, h('i.l', { html: ARROW_L }), h('u', {}), h('i.r', { html: ARROW })), sMove = e => { const r = steer.getBoundingClientRect(), x = clamp((e.clientX - r.left - r.width / 2) / (r.width * .4), -1, 1); TI.steer = Math.abs(x) < .08 ? 0 : x; steer.style.setProperty('--x', x); steer.dataset.d = TI.steer < 0 ? 'l' : TI.steer > 0 ? 'r' : ''; };
  hold(steer, sMove, () => { TI.steer = 0; steer.style.setProperty('--x', 0); steer.dataset.d = ''; }); steer.addEventListener('pointermove', e => { if (steer.classList.contains('on')) sMove(e); });
  const tb = (c, t, on, off = () => { }) => hold(h('div.tb.' + c, {}, h('b', {}, t)), on, off), press = k => () => ctx.input.pressed.add(k);
  const tPed = h('div.t-ped', {}, tb('brk', 'Fren', () => TI.brake = 1, () => TI.brake = 0), tb('gas', 'Gaz', () => TI.throttle = 1, () => TI.throttle = 0)), tAct = h('div.t-act', {}, tb('nos', 'NOS', () => TI.nitro = true, () => TI.nitro = false), tb('hb', 'EL', () => TI.hand = true, () => TI.hand = false)), tSh = h('div.t-sh', {}, tb('dn', '−', press('KeyQ')), tb('up', '+', press('KeyE'))), tTop = h('div.t-top', {}, tb('cam', 'KAM', press('KeyC')), tb('rst', 'YOL', press('KeyR')), tb('ps', 'II', () => pause()));
  $touch.append(steer, tPed, tAct, tSh, tTop); const clearTouch = () => { TI.steer = TI.throttle = TI.brake = 0; TI.nitro = TI.hand = false; for (const e of $touch.querySelectorAll('.on')) e.classList.remove('on'); }; Ev.on('mode', clearTouch);
  const setCoarse = on => { coarse.on = on; document.body.classList.toggle('coarse', on); resizeAll(); }; setCoarse(coarse.on); addEventListener('touchstart', () => { if (!coarse.on) setCoarse(true); }, { passive: true });
  matchMedia('(orientation:portrait) and (max-width:700px)').addEventListener?.('change', e => { if (e.matches) pause(); });
  H.prompt.addEventListener('pointerdown', () => M.race?.challenge?.());

  // ================================================================ MENÜ GEZİNTİSİ
  const list = () => [...$scr.querySelectorAll('[data-f]:not([disabled])')].filter(e => e.offsetParent);
  function move(dir) {
    const L = list(), a = document.activeElement; if (!L.includes(a)) { L[0]?.focus(); return; } const r = a.getBoundingClientRect(), hz = dir === 'l' || dir === 'r', sg = dir === 'r' || dir === 'd' ? 1 : -1, cx = r.left + r.width / 2, cy = r.top + r.height / 2; let b = null, bs = 1e9;
    for (const e of L) { if (e === a) continue; const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, m = hz ? (x - cx) * sg : (y - cy) * sg; if (m < 4) continue; const ov = hz ? Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) : Math.min(r.right, q.right) - Math.max(r.left, q.left); if (hz && ov <= 0) continue; const edge = hz ? sg > 0 ? q.left - r.right : r.left - q.right : sg > 0 ? q.top - r.bottom : r.top - q.bottom, sc = Math.max(0, edge) + m * .2 + (ov > 0 ? 0 : 200 + Math.abs(hz ? y - cy : x - cx)); if (sc < bs) { bs = sc; b = e; } }
    if (!b && !hz && (cur.id === 'main' || cur.id === 'pause')) { const it = L.filter(e => e.closest('.menu')); b = sg > 0 ? it[0] : it[it.length - 1]; } if (b) { b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); snd('move'); }
  }
  const DIRK = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' }, AL = { KeyA: 'ArrowLeft', KeyD: 'ArrowRight' };
  function key(c, rep) { if (busy || !cur) return false; if (cur.onKey?.(AL[c] || c, rep)) return true; if (DIRK[c]) { move(DIRK[c]); return true; } if (c === 'Enter' || c === 'Space' || c === 'NumpadEnter') { if (!rep) { const a = document.activeElement; if (a?._enter) a._enter(); else if (a && $scr.contains(a)) a.click(); else move('d'); } return true; } if (c === 'Escape' || c === 'Backspace') { if (!rep) back(); return true; } return false; }
  addEventListener('keydown', e => {
    if (!cur) return; const t = e.target, txt = t.tagName === 'INPUT' && t.type === 'text'; if (txt) { if (e.code === 'Enter') { t._enter?.(); e.preventDefault(); } else if (e.code === 'Escape') { t.blur(); $scr.querySelector('.gtabs .on')?.focus(); back(); } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Tab') { t.blur(); cur.shoulder?.(e.shiftKey ? -1 : 1); e.preventDefault(); } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Tab' && !cur.onKey) return; if (key(e.code, e.repeat)) { e.preventDefault(); ctx.input.pressed.clear(); }
  });
  $scr.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest?.('.hov [data-f]'); if (b && b !== document.activeElement) { b.focus({ preventScroll: true }); snd('move'); } });
  addEventListener('pointerdown', () => { try { M.audio?.unlock?.(); } catch { } }, { passive: true }); addEventListener('keydown', () => { try { M.audio?.unlock?.(); } catch { } });
  // sahne: sürükleyerek döndür
  let od = null; $scr.addEventListener('pointerdown', e => { if (cur?.orbit && e.target.tagName === 'SECTION') { od = [e.clientX, e.clientY]; try { $scr.setPointerCapture(e.pointerId); } catch { } } }); $scr.addEventListener('pointermove', e => { if (od) { M.fx?.orbit?.(e.clientX - od[0], e.clientY - od[1], 0); od[0] = e.clientX; od[1] = e.clientY; } }); const oe = () => { od = null; }; $scr.addEventListener('pointerup', oe); $scr.addEventListener('pointercancel', oe); $scr.addEventListener('wheel', e => { if (cur?.orbit && e.target.tagName === 'SECTION') M.fx?.orbit?.(0, 0, clamp(e.deltaY, -160, 160)); }, { passive: true });
  // gamepad
  const PB = { 0: 'Enter', 1: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' }, pp = {}; let pr = 0;
  function pad(dt) {
    let g = null; for (const x of navigator.getGamepads?.() || []) if (x) { g = x; break; } if (!g) return; const ax = g.axes[0] || 0, ay = g.axes[1] || 0; let any = false;
    for (const i of [0, 1, 4, 5, 9, 12, 13, 14, 15]) { const s = i >= 12 ? { 12: ay < -.55, 13: ay > .55, 14: ax < -.55, 15: ax > .55 }[i] : false, v = g.buttons[i]?.pressed || s, dirB = i >= 12; if (v && (!pp[i] || dirB && pr <= 0)) { const first = !pp[i]; if (dirB) pr = first ? .38 : .11; if (i === 9) { if (cur?.id === 'pause') resume(); } else if (i === 4 || i === 5) cur?.shoulder?.(i === 4 ? -1 : 1); else key(PB[i], !first); } pp[i] = v; if (dirB && v) any = true; } if (any) pr -= dt;
    const rx = g.axes[2] || 0, ry = g.axes[3] || 0; if (cur?.orbit && (Math.abs(rx) > .15 || Math.abs(ry) > .15)) M.fx?.orbit?.(rx * 420 * dt, ry * 260 * dt, 0);
  }
  // Basılı tutulan tuş, mod değişince yeni basış sayılmasın (Start: duraklat <-> devam)
  Ev.on('mode', ({ to }) => { for (let i = 0; i < 16; i++) if (to === 'drive') ctx.input.padPrev[i] = true; else pp[i] = true; });
  addEventListener('beforeunload', () => P.save()); addEventListener('blur', () => { if (ctx.mode === 'drive' && !Q.has('auto') && !Q.has('nopause')) pause(); });

  for (const k of ['weather', 'music', 'traffic']) applyS(k);
  Ev.on('ready', () => { base(S.onboarded ? 'main' : 'onboard'); });
  return { go, back, base, pause, resume, get screen() { return cur?.id || null; }, toast, message, pop, update(dt) { if (ctx.mode === 'drive') drive(dt); else { if (cur) { cur.tick?.(dt); } pad(dt); } } };
}

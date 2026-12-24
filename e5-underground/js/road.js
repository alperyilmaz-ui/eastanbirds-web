// E-5 yol gövdesi: asfalt (özel gölgelendirici), çizgiler, bariyerler, lambalar, tabelalar, üst geçitler, tüneller, viyadükler, metrobüs yolu.
// Durağan ışık gölgelendiricide / köşe verisinde hesaplanır; bu modül sahneye ışık eklemez.
import { IMAGE_ADS, pickAd, drawImageAds } from './ads.js';
import * as THREE from 'three';
import { ChunkStreamer, rng, clamp, lerp } from './core.js';

const CH = 250, LAMP_H = 10.6, WARM = [1.0, 0.78, 0.50], LG = 2.1; // LG: lamba altı ışınım kazancı
const PI = Math.PI, abs = Math.abs, max = Math.max, min = Math.min, hyp = Math.hypot;
// KGM kuralı: otoyol (O-1) levhaları yeşil, devlet yolu (D-100) levhaları mavi
const FONT = '"Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif';

/* ───────────────────────── dokular ───────────────────────── */
function dataTex(data, w, h, aniso) { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }
function tileNoise(w, h, px, py, seed) { // döşenebilir değer gürültüsü
  const r = rng(seed), g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = r(); const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const v = y / h * py, j = v | 0, a = v - j, ay = a * a * (3 - 2 * a), j1 = (j + 1) % py; for (let x = 0; x < w; x++) { const u = x / w * px, i = u | 0, b = u - i, ax = b * b * (3 - 2 * b), i1 = (i + 1) % px; o[y * w + x] = (g[j * px + i] * (1 - ax) + g[j * px + i1] * ax) * (1 - ay) + (g[j1 * px + i] * (1 - ax) + g[j1 * px + i1] * ax) * ay; } } return o;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })]; };
function roadTextures(aniso) {
  // A: ince agrega — R ton, G/B normal, A pürüz (3 m)
  const N = 512, h = new Float32Array(N * N), n1 = tileNoise(N, N, 170, 170, 11), n2 = tileNoise(N, N, 96, 96, 12), n3 = tileNoise(N, N, 24, 24, 13), r = rng(14);
  for (let i = 0; i < N * N; i++) h[i] = n1[i] * .6 + n2[i] * .3 + n3[i] * .12 + r() * .16;
  const A = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x], s = r(); A[i * 4] = clamp((h[i] * .75 + (s > .985 ? .45 : 0) + n3[i] * .15) * 235, 0, 255); A[i * 4 + 1] = clamp(128 + dx * 150, 0, 255); A[i * 4 + 2] = clamp(128 + dy * 150, 0, 255); A[i * 4 + 3] = clamp(h[i] * 230, 0, 255); }
  // B: büyük ölçek (72 x 24 m) — R yama, G çatlak/bitüm dolgu, B su birikintisi, A leke
  const W = 1536, H = 512, [c, g] = canvas(W, H), q = rng(77), wrap = f => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 15; i++) { const x = q() * W, y = q() * H, w = 40 + q() * 260, hh = 26 + q() * 60, k = 90 + q() * 165 | 0; wrap(() => { g.fillStyle = `rgb(${k},0,0)`; g.fillRect(x, y, w, hh); g.strokeStyle = 'rgb(0,150,0)'; g.lineWidth = 1.6; g.strokeRect(x, y, w, hh); }); }
  for (let i = 0; i < 22; i++) { let x = q() * W, y = q() * H, a = q() < .55 ? q() * .16 - .08 : PI / 2 + q() * .24 - .12; const P = [[x, y]]; for (let k = 0, n = 8 + q() * 26; k < n; k++) { const j = a + (q() - .5) * 1.5; x += Math.cos(j) * 9; y += Math.sin(j) * 8; P.push([x, y]); } const seal = q() < .45; wrap(() => { g.strokeStyle = seal ? 'rgb(0,170,0)' : 'rgb(0,95,0)'; g.lineWidth = seal ? 1.5 : .8; g.beginPath(); P.forEach((p, j) => j ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); }); }
  for (const y of [H * .146, H * .583]) wrap(() => { g.strokeStyle = 'rgb(0,70,0)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); });
  const im = g.getImageData(0, 0, W, H).data, B = new Uint8Array(W * H * 4), p1 = tileNoise(W, H, 9, 7, 21), p2 = tileNoise(W, H, 30, 19, 22), p3 = tileNoise(W, H, 110, 60, 23), s1 = tileNoise(W, H, 14, 10, 24), s2 = tileNoise(W, H, 60, 40, 25);
  for (let i = 0; i < W * H; i++) { B[i * 4] = im[i * 4]; B[i * 4 + 1] = im[i * 4 + 1]; B[i * 4 + 2] = clamp((p1[i] * .56 + p2[i] * .3 + p3[i] * .14) * 255, 0, 255); B[i * 4 + 3] = clamp((s1[i] * .55 + s2[i] * .45) * 255, 0, 255); }
  return [dataTex(A, N, N, aniso), dataTex(B, W, H, aniso)];
}
function fit(g, t, x, y, wMax, px, weight = 700, align = 'left') { g.font = `${weight} ${px}px ${FONT}`; let w = g.measureText(t).width; g.textAlign = align; g.textBaseline = 'middle'; const k = Math.min(1, wMax / w); g.save(); g.translate(x, y); g.scale(max(k, .62), 1); if (k < .62) g.scale(k / .62, k / .62); g.fillText(t, 0, 0); g.restore(); return w * k; }
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function arrow(g, x, y, s, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .62, -s * .25); g.lineTo(s * .22, -s * .25); g.lineTo(s * .22, s); g.lineTo(-s * .22, s); g.lineTo(-s * .22, -s * .25); g.lineTo(-s * .62, -s * .25); g.closePath(); g.fill(); g.restore(); }
function tex(c, aniso, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
const VMS = ['HIZ LİMİTİ 90 KM/S', 'YOL ISLAK - YAVAŞLA', 'TAKİP MESAFENİZİ KORUYUN', 'KÖPRÜ TRAFİĞİ AKICI', 'RADAR İLE HIZ KONTROLÜ', 'EMNİYET ŞERİDİNİ İHLAL ETMEYİN', 'UYKUSUZ YOLA ÇIKMA', 'E-5 TRAFİĞİ GECE AÇIK'];
const LIMITS = [30, 50, 70, 80, 90, 110];
/** Tek 2048² atlas: km levhaları, durak adları, hız levhaları, VMS, uyarılar. dönen: {tex, cell(name)->[u0,v0,u1,v1]} */
function miscAtlas(stations, aniso) {
  const S = 2048, [c, g] = canvas(S, S), R = {}, reg = (n, x, y, w, h) => { R[n] = [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S]; }; 
  for (let i = 0; i < 140; i++) { const x = i % 16 * 128, y = (i / 16 | 0) * 72; g.fillStyle = '#0a5a34'; g.fillRect(x, y, 128, 72); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(x + 5, y + 5, 118, 62); g.fillStyle = '#fff'; fit(g, 'KM', x + 64, y + 19, 90, 19, 700, 'center'); fit(g, String(i), x + 64, y + 46, 100, 38, 700, 'center'); reg('km' + i, x, y, 128, 72); }
  let Y = 9 * 72;
  stations.forEach((s, i) => { const x = i % 4 * 512, y = Y + (i / 4 | 0) * 64; g.fillStyle = '#f4f6f8'; g.fillRect(x, y, 512, 64); g.fillStyle = '#c8102e'; g.fillRect(x, y, 66, 64); g.fillStyle = '#fff'; g.font = `900 46px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M', x + 33, y + 34); g.fillStyle = '#12233d'; fit(g, s[1].toLocaleUpperCase('tr'), x + 80, y + 34, 418, 36); reg('st' + i, x, y, 512, 64); });
  Y += 10 * 64;
  VMS.forEach((t, i) => { const x = i % 2 * 768, y = Y + (i / 2 | 0) * 96; g.fillStyle = '#050505'; g.fillRect(x, y, 768, 96); g.fillStyle = '#ffa51e'; fit(g, t, x + 384, y + 50, 720, 60, 700, 'center'); g.fillStyle = 'rgba(0,0,0,.55)'; for (let k = 0; k < 768; k += 6) g.fillRect(x + k, y, 2, 96); for (let k = 0; k < 96; k += 6) g.fillRect(x, y + k, 768, 2); reg('vms' + i, x, y, 768, 96); });
  const cx = 1536; // sağ sütun
  LIMITS.forEach((v, i) => { const x = cx + i % 3 * 168, y = Y + (i / 3 | 0) * 168; g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 84, y + 84, 82, 0, 7); g.fill(); g.lineWidth = 19; g.strokeStyle = '#d0121b'; g.beginPath(); g.arc(x + 84, y + 84, 71, 0, 7); g.stroke(); g.fillStyle = '#111'; fit(g, String(v), x + 84, y + 90, 104, 84, 700, 'center'); reg('lim' + v, x, y, 168, 168); });
  Y += 4 * 96;
  const sq = (n, x, w, h, f) => { g.save(); g.beginPath(); g.rect(x, Y, w, h); g.clip(); g.translate(x, Y); f(w, h); g.restore(); reg(n, x, Y, w, h); };
  sq('radar', 0, 300, 190, (w, h) => { g.fillStyle = '#0b4aa2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = '#fff'; g.fillRect(34, 40, 74, 50); g.beginPath(); g.moveTo(108, 58); g.lineTo(142, 40); g.lineTo(142, 90); g.lineTo(108, 72); g.fill(); fit(g, 'EDS', 212, 66, 110, 60, 800, 'center'); fit(g, 'HIZ KONTROLÜ', 150, 142, 260, 42, 700, 'center'); });
  sq('exit', 310, 260, 190, (w, h) => { g.fillStyle = '#0a5a34'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = '#fff'; fit(g, 'ÇIKIŞ', 92, 98, 140, 60, 700, 'center'); arrow(g, 204, 98, 44, .78); });
  sq('chev', 580, 190, 190, (w, h) => { g.fillStyle = '#f2c200'; g.fillRect(0, 0, w, h); g.fillStyle = '#101010'; for (const o of [0, 90]) { g.beginPath(); g.moveTo(20 + o, 15); g.lineTo(62 + o, 15); g.lineTo(102 + o, 95); g.lineTo(62 + o, 175); g.lineTo(20 + o, 175); g.lineTo(60 + o, 95); g.fill(); } });
  sq('hazard', 780, 256, 96, (w, h) => { g.fillStyle = '#f2c200'; g.fillRect(0, 0, w, h); g.fillStyle = '#101010'; for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(i * 64, h); g.lineTo(i * 64 + 32, h); g.lineTo(i * 64 + 80, 0); g.lineTo(i * 64 + 48, 0); g.fill(); } });
  sq('clear', 1046, 170, 170, (w, h) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(85, 85, 84, 0, 7); g.fill(); g.lineWidth = 17; g.strokeStyle = '#d0121b'; g.beginPath(); g.arc(85, 85, 73, 0, 7); g.stroke(); g.fillStyle = '#111'; fit(g, '5,50 m', 85, 88, 116, 44, 700, 'center'); });
  sq('d100', 1226, 150, 110, (w, h) => { g.fillStyle = '#0c4aa6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#fff'; fit(g, 'D-100', 75, 58, 120, 50, 700, 'center'); });
  sq('o1', 1386, 150, 110, (w, h) => { g.fillStyle = '#0a5f37'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#fff'; fit(g, 'O-1', 75, 58, 110, 58, 700, 'center'); });
  sq('mb', 1546, 190, 190, (w, h) => { g.fillStyle = '#c8102e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; fit(g, 'M', 95, 78, 150, 130, 900, 'center'); fit(g, 'METROBÜS', 95, 160, 160, 34, 800, 'center'); });
  return { tex: tex(c, aniso), R };
}
const ADS = [
  ['#7a1020', '#ffd36b', 'ÇAYCI HÜSNÜ', '3. bardak bizden, trafik sizden', 'cay'], ['#081a3a', '#5cf0ff', 'KORNA FM 103,4', 'Trafikte yalnız değilsin', 'wave'],
  ['#2a0d02', '#ff8a2a', 'DÖNERCİ BARAN USTA', '24 saat açık · 7 gün tok', 'doner'], ['#101214', '#ffe14a', 'LASTİKÇİ NURİ', 'Patlamadan gel!', 'tyre'],
  ['#12002e', '#d44bff', 'BOĞAZ NİTRO', 'Köprüyü geç, nefesini tut', 'bolt'], ['#f2e4c4', '#a8321a', 'SİMİT KULESİ', 'Halkanın gücü adına', 'ring'],
  ['#052e2a', '#3dffb0', 'TURBO TEYZE GARAJ', 'Modifiye işi ciddi iştir evladım', 'bolt'], ['#e9eef4', '#0d3f86', 'EMLAK SULTANI', "E-5'e sıfır · krediye sonsuz", 'city'],
  ['#1b0f05', '#ffb03a', 'KAPLUMBAĞA SİGORTA', 'Yavaş git, çok kazan', 'wave'], ['#7de0ff', '#08355c', 'KUMRU HAVAYOLLARI', 'Bu trafiği bir de üstten görün', 'bird'],
  ['#240a2c', '#ff5fa8', 'HALI YIKAMA UÇAN HALI', 'Alır, yıkar, uçururuz', 'wave'], ['#061406', '#a4ff3a', 'GECE BAYKUŞU ENERJİ', 'Uyku yarın da var', 'moon'],
];
function adsAtlas(aniso) {
  const S = 2048, SH = 2400, [c, g] = canvas(S, SH), R = [];
  ADS.forEach(([bg, fg, a, b, k], i) => {
    const w = 1024, h = 341, x = i % 2 * w, y = (i / 2 | 0) * h; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.fillStyle = bg; g.fillRect(0, 0, w, h); const gr = g.createRadialGradient(850, 170, 10, 850, 170, 520); gr.addColorStop(0, fg + '66'); gr.addColorStop(1, fg + '00'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.translate(868, 165); g.fillStyle = g.strokeStyle = fg; g.lineWidth = 12; g.lineCap = 'round';
    if (k === 'cay') { g.beginPath(); g.moveTo(-50, -90); g.bezierCurveTo(-20, -20, -60, 10, -45, 80); g.lineTo(45, 80); g.bezierCurveTo(60, 10, 20, -20, 50, -90); g.closePath(); g.stroke(); g.fillStyle = '#c8321a'; g.fill(); g.fillStyle = fg; g.fillRect(-80, 92, 160, 12); }
    else if (k === 'wave') for (let r = 0; r < 4; r++) { g.beginPath(); g.arc(-40, 40, 34 + r * 34, -1.4, .2); g.stroke(); }
    else if (k === 'doner') { for (let r = 0; r < 8; r++) { g.fillStyle = r % 2 ? '#8a3d12' : '#c76424'; g.beginPath(); g.ellipse(0, -90 + r * 24, 78 - r * 6, 17, 0, 0, 7); g.fill(); } g.fillStyle = '#ddd'; g.fillRect(-4, -130, 8, 40); }
    else if (k === 'tyre' || k === 'ring') { g.lineWidth = 44; g.beginPath(); g.arc(0, 0, 84, 0, 7); g.stroke(); g.strokeStyle = bg; g.lineWidth = 5; for (let r = 0; r < 24; r++) { const t = r / 24 * 2 * PI; g.beginPath(); g.moveTo(Math.cos(t) * 90, Math.sin(t) * 90); g.lineTo(Math.cos(t + .1) * 106, Math.sin(t + .1) * 106); g.stroke(); } }
    else if (k === 'bolt') { g.beginPath(); g.moveTo(30, -125); g.lineTo(-62, 20); g.lineTo(-6, 20); g.lineTo(-34, 125); g.lineTo(66, -28); g.lineTo(8, -28); g.closePath(); g.fill(); }
    else if (k === 'city') { for (let r = 0; r < 6; r++) { const hh = 70 + (r * 53 % 130); g.fillRect(-120 + r * 42, 110 - hh, 34, hh); } }
    else if (k === 'bird') { g.lineWidth = 20; g.beginPath(); g.moveTo(-110, -30); g.quadraticCurveTo(-50, -80, 0, 0); g.quadraticCurveTo(50, -80, 110, -30); g.stroke(); }
    else { g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(42, -24, 88, 0, 7); g.fill(); }
    g.restore(); g.fillStyle = fg; fit(g, a, 44, 132, 680, 100, 900); g.fillStyle = /^#([ef]|7d)/.test(bg) ? '#222' : '#fff'; fit(g, b, 46, 226, 660, 50, 400); g.fillStyle = fg; g.fillRect(46, 278, 150, 8); g.restore();
    R.push([(x + 2) / S, 1 - (y + h - 2) / SH, (x + w - 2) / S, 1 - (y + 2) / SH]);
  });
  const cell = i => { const k = ADS.length + i; return { x: k % 2 * 1024, y: (k / 2 | 0) * 341, w: 1024, h: 341 }; }, tx = tex(c, aniso); IMAGE_ADS.forEach((_, i) => { const q = cell(i); R.push([(q.x + 2) / S, 1 - (q.y + q.h - 2) / SH, (q.x + q.w - 2) / S, 1 - (q.y + 2) / SH]); }); drawImageAds(g, tx, cell); return { tex: tx, R };
}
/** Köprü levhası (iki pano): sol = düz devam, sağ = çıkış. site: {thru:[[ad,km]], exit:[..]|null, blue, ref, no} */
function gantryTexture(site, aniso) {
  const [c, g] = canvas(1024, 256), bg = site.blue ? '#0c4aa6' : '#0a5f37'; g.fillStyle = '#222'; g.fillRect(0, 0, 1024, 256);
  const pane = (x, w, f) => { g.fillStyle = bg; g.fillRect(x, 0, w, 256); g.strokeStyle = '#fff'; g.lineWidth = 5; rr(g, x + 8, 8, w - 16, 240, 14); g.stroke(); g.fillStyle = '#fff'; f(x, w); };
  pane(0, 512, (x, w) => { // düz devam
    const T = site.thru, L = T.length, y0 = L > 2 ? 48 : 64, dy = L > 2 ? 48 : 58; T.forEach(([n, km], i) => { g.fillStyle = '#fff'; fit(g, n, x + 32, y0 + i * dy, km ? 330 : 420, 43); if (km) fit(g, String(km), x + w - 32, y0 + i * dy, 90, 43, 700, 'right'); });
    g.fillStyle = site.blue ? '#0a5f37' : '#0c4aa6'; rr(g, x + 32, 194, 104, 42, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#fff'; fit(g, site.road, x + 84, 216, 90, 32, 700, 'center'); for (const k of [0, 1]) arrow(g, x + 300 + k * 110, 214, 24, PI);
  });
  if (site.exit) pane(512, 512, (x, w) => { const E = site.exit, L = E.length, dy = [0, 0, 70, 58, 48][L], y0 = (L > 3 ? 40 : 128 - (L - 1) * dy / 2 - (site.ref ? 14 : 0)); E.forEach((n, i) => { fit(g, n, x + 30, y0 + i * dy, 350, L === 1 ? 58 : 44); }); arrow(g, x + w - 66, 122, 52, .78); if (site.ref) { const t = site.ref; let xx = x + 30; for (const q of t) { g.fillStyle = '#0a5f37'; if (!site.blue) g.fillStyle = '#0c4aa6'; rr(g, xx, 202, 84, 36, 6); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#fff'; fit(g, q, xx + 42, 221, 74, 28, 700, 'center'); xx += 94; } } });
  return tex(c, aniso);
}
function glowTexture() { const [c, g] = canvas(64, 64), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 16; i++) { const t = i / 16; r.addColorStop(t, `rgba(255,255,255,${(Math.exp(-t * t * 60) * .8 + .2 * Math.exp(-t * 5.5) * (1 - t) ** 1.5).toFixed(4)})`); } g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

/* ───────────────────────── gölgelendiriciler ───────────────────────── */
const VREL = `vRel=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;`;
function roadMaterial(ctx, TA, TB) {
  const U = ctx.uniforms, v4 = new THREE.Vector4(), cam = { get value() { const p = ctx.camera.position; return v4.set(p.x, p.y, p.z, 1).applyMatrix4(U.uReflMat.value); } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTA: { value: TA }, uTB: { value: TB }, uWet: U.uWet, uRain: U.uRain, uTime: U.uTime, uReflTex: U.uReflTex, uReflMat: U.uReflMat, uReflOn: U.uReflOn, uReflCam: cam });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aRd,aRx;attribute vec4 aRk;varying vec4 vRd,vRx;varying vec4 vRk;varying vec3 vRel;`).replace('#include <project_vertex>', `#include <project_vertex>\nvRd=aRd;vRx=aRx;vRk=aRk;${VREL}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vRd,vRx,vRk;varying vec3 vRel;uniform sampler2D uTA,uTB,uReflTex;uniform float uWet,uRain,uTime,uReflOn;uniform mat4 uReflMat;uniform vec4 uReflCam;
float gPud,gRough,gWet,gNdV;vec3 gN,gPool,gGlint;
float ln(float x,float w,float f){return clamp((w*.5-abs(x))/f+.5,0.,1.)*min(1.,w/f);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 ripple(vec2 p){vec2 r=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(3.1+float(k)*1.7),c=floor(q),f=fract(q)-.5;float h=h21(c+float(k)*17.),t=fract(uTime*(1.1+h*.5)+h*7.);vec2 o=(vec2(h21(c+3.),h21(c+9.))-.5)*.4;f-=o;float l=length(f),w=sin((l-t*.45)*55.)*smoothstep(.09,.0,abs(l-t*.45))*(1.-t);r+=f/max(l,.02)*w;}return r;}
void lamp(float ds,float dd,vec3 V,float ro){float fade=1.-smoothstep(28.,40.,abs(ds));vec3 L=vec3(dd,${LAMP_H.toFixed(1)},ds);float r2=dot(L,L),r=sqrt(r2),c=L.y/r;gPool+=fade*pow(c,2.2)*${(LAMP_H * LAMP_H).toFixed(2)}/r2;vec3 H=normalize(L/r+V);float a=max(ro*ro,.012),n=max(dot(gN,H),0.),q=n*n*(a*a-1.)+1.;gGlint+=fade*min(a*a/(3.1416*q*q),40.)*.02*c/(r2/112.);}`)
      .replace('#include <color_fragment>', `
float S=vRd.x,D=vRd.y,LU=vRd.z,RV=vRd.w,kind=floor(vRk.x+.5),dist=length(vRel);bool road=kind<2.5;gNdV=clamp(-vRel.y/max(dist,.01),0.,1.);
vec4 ta=texture2D(uTA,vec2(S,D)/3.),ta2=texture2D(uTA,vec2(S,D)*(487./3600.)+.37),tb=texture2D(uTB,vec2(S/72.,D/24.)),tc=texture2D(uTB,vec2(S/180.+.31,D/61.+.17));
float nearK=1.-smoothstep(25.,90.,dist),fx=fwidth(D)+1e-4,fs=fwidth(S)+1e-4,fu=fwidth(LU*3.5)+1e-4,fv=fwidth(RV)+1e-4;
float g=mix(.5,ta.r*.65+ta2.r*.35,.35+.65*nearK);vec3 col=vec3(.105,.105,.110)*(.55+.95*g);gWet=uWet;gRough=.93-.12*ta2.a;float mark=0.,yel=0.;gN=vec3(0.);float nS=.55;
float rut=0.;
if(kind<1.5){
 col*=.82+.42*tc.a;float lx=fract(LU);if(LU>0.&&RV>.1){rut=exp(-pow((lx-.26)/.085,2.))+exp(-pow((lx-.74)/.085,2.));col*=1.-.27*rut;col*=1.-.16*exp(-pow((lx-.5)/.11,2.));gRough-=.10*rut;}
 col=mix(col,col*.55,tb.r*.85);col=mix(col,vec3(.018),clamp(tb.g*.9,0.,1.)*(.3+.6*nearK));gRough=mix(gRough,.5,smoothstep(.7,.95,tb.g));
 if(kind>.5){col=mix(col,vec3(.10,.098,.092)*(.7+.6*g),.45);float j=mod(S,30.)-15.;float jl=ln(j,.34,fs);col=mix(col,vec3(.03),jl);}
 if(RV<0.)col*=1.12+.25*tc.b;
 float wear=smoothstep(.12,.42,ta.r+tc.a*.5-.18*tb.g);wear=mix(.8,wear,nearK)*(.72+.28*tc.a);
 float e1=ln(LU*3.5+.02,.17,fu);yel=e1;float right=ln(RV,.18,fv);
 if(vRx.w>.02){float p=mod(S,3.);float da=mix(clamp((.75-abs(p-1.5))/fs+.5,0.,1.),.5,smoothstep(1.,3.,fs));right=mix(right,ln(RV,.34,fv)*da,step(.5,vRx.w));}
 float n=floor(LU+.5);float q=mod(S,18.);float da=mix(clamp((3.-abs(q-9.))/fs+.5,0.,1.),.333,smoothstep(5.,16.,fs));float dash=n>.5&&RV>1.3?ln((LU-n)*3.5,.15,fu)*da:0.;
 mark=max(e1,max(right,dash))*wear;
 if(vRx.x>.01&&RV<-.22&&RV>-2.25){float p=mod(S+RV*vRk.y/abs(vRk.y)*1.15,2.6)-1.3;mark=max(mark,ln(p,.62,fs+fv)*step(.35,vRx.x)*wear);}
 float cat=0.;if(n>-.5){float q2=mod(S+4.5,18.)-9.;cat=step(abs(q2),.06)*step(abs((LU-n)*3.5),.06)*step(1.3,RV+2.*step(n,.5))*nearK;}
 col=mix(col,vec3(.62,.60,.55),mark*(1.-yel*.0));col=mix(col,vec3(.66,.42,.05),mark*yel);col=mix(col,vec3(.55,.5,.4),cat);gRough=mix(gRough,.62,mark);nS*=1.-.5*mark;
 float ru=RV+.42;if(abs(ru)<.2){float w=sin(S*20.9);gN.z+=w*.22*(1.-smoothstep(10.,28.,dist));col*=1.-.25*(1.-smoothstep(10.,40.,dist))*step(.2,w);}
}else if(kind<2.5){ // metrobüs yolu
 col*=.92+.35*tc.a;float a=abs(D);float r0=exp(-pow((mod(a,4.2)-1.55)/.3,2.))+exp(-pow((mod(a,4.2)-3.45)/.3,2.));rut=min(r0,1.);col*=1.-.3*rut;col=mix(col,col*.55,tb.r*.8);col=mix(col,vec3(.02),tb.g*.8*nearK);
 mark=ln(a-.13,.12,fx)*(.6+.4*tc.a)*step(vRx.w,.5);col=mix(col,vec3(.62,.42,.06),mark);
}else if(kind<3.5){col=vec3(.115,.112,.105)*(.6+.8*g)*(.75+.5*tc.a);vec2 q=vec2(mod(S,.4),mod(D+step(.4,mod(S,.8))*.1,.2));float j=min(min(q.x,.4-q.x),min(q.y,.2-q.y));col*=mix(1.,smoothstep(.0,.018,j)*.45+.55,1.-smoothstep(6.,26.,dist));}
else{float w=smoothstep(.35,.65,tb.b*.6+tc.b*.5+ta2.r*.12);vec3 so=vec3(.085,.066,.046)*(.5+g),gr=vec3(.027,.038,.016)*(.3+2.*ta.r*ta2.r);col=mix(so,gr,w);gRough=.97;gWet*=.35;nS=1.1;}
if(e5LampT<1.){float dk=1.-e5LampT;if(kind<2.5){col=mix(col,col*vec3(1.72,1.66,1.56)+vec3(.004,.003,.0)*mark,dk*(1.-mark*.75));}else if(kind<3.5)col*=1.+1.1*dk;else{float w=smoothstep(.35,.65,tb.b*.6+tc.b*.5+ta2.r*.12);col=mix(col,mix(vec3(.21,.165,.11)*(.6+.7*g),mix(vec3(.085,.12,.032),vec3(.16,.155,.06),tc.a)*(.45+1.1*ta.r),w),dk);}}
float low=tb.b*.62+tc.b*.46+rut*.07-(road?0.:.12);gPud=road||kind<3.5?smoothstep(1.02-.62*gWet,1.13-.60*gWet,low+.28)*smoothstep(.12,.5,gWet):0.;gPud*=1.-.55*mark;
float occ=vRx.z;gWet*=mix(.25,1.,smoothstep(.0,.5,occ));gPud*=smoothstep(.2,.7,occ);
col*=mix(1.,.52,gWet*(1.-.4*mark));col*=mix(1.,.72,gPud);gRough=mix(gRough,mix(.44,.30,ta2.a),smoothstep(.0,.8,gWet));gRough=mix(gRough,.045,gPud);
vec2 nn=(ta.gb-.5)*2.*nearK+(ta2.gb-.5)*1.2*(1.-smoothstep(40.,160.,dist));gN.zx+=nn*nS*mix(1.,.45,gWet);gN.xz*=1.-.94*gPud;gN.xz+=(tc.ba-.5)*.012;
if(uRain>.02&&dist<45.&&occ>.5)gN.zx+=ripple(vec2(S,D))*uRain*(uReflOn>.5?mix(.22,.75,gPud):mix(.06,.14,gPud))*(1.-dist/45.);
gN=normalize(vec3(gN.x*.6,1.,gN.z*.6));
diffuseColor.rgb=col;
gPool=vec3(0.);gGlint=vec3(0.);{vec3 Vw=normalize(vec3(-vRel.x,-vRel.y,-vRel.z));float k=fract((S-20.)/40.)*40.,hd=vRk.y;vec3 V=Vw;
 V=vec3(dot(Vw.xz,vec2(-vRk.w,vRk.z)),Vw.y,dot(Vw.xz,vRk.zw)); // yol çerçevesi: x=d, z=s
 float gr=max(gRough,.09);lamp(-k,hd-D,V,gr);lamp(40.-k,hd-D,V,gr);lamp(-k,-hd-D,V,gr);lamp(40.-k,-hd-D,V,gr);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(gRough,.05);')
      .replace('#include <normal_fragment_maps>', `vec3 gW=vec3(-vRk.w,0.,vRk.z)*gN.x+vec3(vRk.z,0.,vRk.w)*gN.z;normal=normalize(normal+(viewMatrix*vec4(gW,0.)).xyz);`)
      .replace('#include <opaque_fragment>', `
{float occ2=vRx.z;vec3 E=gPool*vec3(${WARM.join(',')})*${(LG * 3.7).toFixed(2)}*occ2*e5LampT+vec3(1.,.93,.80)*vRx.y;outgoingLight+=diffuseColor.rgb*E;
float F=.03+.97*pow(1.-gNdV,5.);outgoingLight+=gGlint*e5LampT*vec3(${WARM.join(',')})*occ2*(.35+1.6*F)*mix(1.,.25,uReflOn*gWet);
float wk=smoothstep(.04,.7,gWet)*(road?1.:.55);
if(uReflOn>.5&&wk>.01){vec4 rc=uReflMat*vec4(vRel,0.)+uReflCam;if(rc.w>0.){vec2 uv=rc.xy/rc.w*.5+.5;vec2 px=(viewMatrix*vec4(gW,0.)).xy;uv+=px*vec2(.05,.09)*(1.-.4*gPud);
 float sp=mix(.004,.17,smoothstep(.03,.42,gRough))*(.45+.55*smoothstep(4.,50.,dist)),jt=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.1;vec3 rs=vec3(0.);float ws=0.;
 for(int i=0;i<10;i++){float t=(float(i)+.5)*.1+jt-.44;float w=exp(-t*t*5.5);vec2 q=uv+vec2(t*.012*sp*8.*sin(float(i)*2.4),t*sp*1.5);rs+=min(texture2D(uReflTex,clamp(q,vec2(.002),vec2(.998))).rgb,vec3(9.))*w;ws+=w;}
 rs/=ws;float Fr=mix(.045,1.,pow(1.-gNdV,3.6));float k=wk*mix(1.,mix(.52,.85,gPud),1.-e5LampT)*mix(.42*Fr+.012,Fr*.95+.05,gPud)*(1.-.35*rut*(1.-gPud));outgoingLight=outgoingLight*(1.-.55*k)+rs*k;}}
}
#include <opaque_fragment>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=mix(1.,.2,uReflOn*gWet);{float dk=1.-e5Lamp,ao=mix(1.,mix(.30,1.,vRx.z)*(vRx.y>.01?.12:1.),dk);reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*mix(1.,.55+.45*gWet,dk);if(vRx.y>.01)reflectedLight.directDiffuse*=mix(1.,.15,dk);}`);
  }; return m;
}
/** Yapı malzemesi: köşe rengi + pişmiş ışık (aBake) + aMat(pürüz, metal, ışıma>0 / geri yansıma<0) */
function structMaterial(ctx, TB, { map = null, alpha = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, metalness: 1, map, alphaTest: map ? .5 : 0, transparent: alpha, depthWrite: !alpha, side: alpha ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTB: { value: TB }, uWet: ctx.uniforms.uWet });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aBake,aMat;varying vec3 vBake,vMat,vRel,vWn;varying vec2 vGu;`).replace('#include <project_vertex>', `#include <project_vertex>\nvBake=aBake;vMat=aMat;vGu=uv;vWn=(vec4(transformedNormal,0.)*viewMatrix).xyz;${VREL}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBake,vMat,vRel,vWn;varying vec2 vGu;uniform sampler2D uTB;uniform float uWet;`).replace('#include <color_fragment>', `#include <color_fragment>
${map || alpha ? '' : `if(vMat.x>.6){vec4 q=texture2D(uTB,vGu*vec2(.045,.11)),w=texture2D(uTB,vec2(vGu.x*.21,vGu.y*.012+.3));diffuseColor.rgb*=(.55+.8*q.b)*(.68+.6*w.a);}`}
${alpha ? `if(vMat.x>.5){vec2 p=vec2(vGu.x+vGu.y,vGu.x-vGu.y)*9.,f=fwidth(p)+1e-4,d=abs(fract(p)-.5);vec2 l=clamp((d-.43)/f+.5,0.,1.);float a=max(l.x,l.y);a=mix(a,.24,smoothstep(.3,1.,max(f.x,f.y)));diffuseColor.a=a;}else diffuseColor.a=.20;` : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(vMat.x-.3*uWet*smoothstep(.3,.9,vWn.y),.05,1.);`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;')
      .replace('#include <opaque_fragment>', `outgoingLight+=(diffuseColor.rgb*(1.-.6*vMat.y)*vBake+(vMat.y*.25*vBake)*diffuseColor.rgb)*e5LampT;
if(vMat.z>0.)outgoingLight+=diffuseColor.rgb*vMat.z*(e5LampT+(1.-e5LampT)*(vMat.z<2.?.10:.03));else if(vMat.z<0.){float d=length(vRel),c=max(dot(normalize(vWn),-vRel/max(d,.1)),0.);outgoingLight+=e5LampT*diffuseColor.rgb*(-vMat.z)*smoothstep(0.,.5,c)*(28./(28.+d))*(1.-smoothstep(120.,420.,d));}
#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'e5s' + (map ? 1 : 0) + (alpha ? 1 : 0); return m;
}

/* ───────────────────────── geometri biriktirici ───────────────────────── */
class Builder { // köşe + dizin; parça sonunda tek geometriye dökülür
  constructor(nv, L) { this.P = new Float32Array(nv * 3); this.N = new Float32Array(nv * 3); this.C = new Float32Array(nv * 3); this.B = new Float32Array(nv * 3); this.M = new Float32Array(nv * 3); this.T = new Float32Array(nv * 2); this.I = new Uint32Array(nv * 3); this.cap = nv; this.L = L; this.reset(); }
  reset() { this.n = this.k = 0; this.r = this.g = this.b = .5; this.ro = .9; this.me = 0; this.em = 0; this.xr = this.xg = this.xb = 0; this.dim = 1; }
  col(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } mat(ro, me = 0, em = 0) { this.ro = ro; this.me = me; this.em = em; return this; } extra(r = 0, g = 0, b = 0, dim = 1) { this.xr = r; this.xg = g; this.xb = b; this.dim = dim; return this; }
  /** ham köşe: yerel konum, normal; s,d,y ışık için */
  v(x, y, z, nx, ny, nz, u, v, e) { const i = this.n++, a = i * 3; if (i >= this.cap) throw new Error('road builder overflow'); const P = this.P, N = this.N, C = this.C, B = this.B, M = this.M; P[a] = x; P[a + 1] = y; P[a + 2] = z; N[a] = nx; N[a + 1] = ny; N[a + 2] = nz; C[a] = this.r; C[a + 1] = this.g; C[a + 2] = this.b; e *= this.dim * LG; B[a] = e * WARM[0] + this.xr; B[a + 1] = e * WARM[1] + this.xg; B[a + 2] = e * WARM[2] + this.xb; M[a] = this.ro; M[a + 1] = this.me; M[a + 2] = this.em; this.T[i * 2] = u; this.T[i * 2 + 1] = v; return i; }
  /** dörtgen; sarım, verilen normale göre düzeltilir */
  q(a, b, c, d) { const P = this.P, N = this.N, A = a * 3, B = b * 3, C = c * 3, D = d * 3, ux = P[C] - P[A], uy = P[C + 1] - P[A + 1], uz = P[C + 2] - P[A + 2], vx = P[D] - P[B], vy = P[D + 1] - P[B + 1], vz = P[D + 2] - P[B + 2], s = (uy * vz - uz * vy) * N[A] + (uz * vx - ux * vz) * N[A + 1] + (ux * vy - uy * vx) * N[A + 2], I = this.I; let k = this.k; if (s >= 0) { I[k++] = a; I[k++] = b; I[k++] = c; I[k++] = a; I[k++] = c; I[k++] = d; } else { I[k++] = a; I[k++] = c; I[k++] = b; I[k++] = a; I[k++] = d; I[k++] = c; } this.k = k; }
  /** taban b içinde köşe */
  f(b, x, y, z, nx, ny, nz, u, v) { const d = b.d + x * b.dx + z * b.dz, s = b.s + x * b.sx + z * b.sz; return this.v(b.x + b.ax * x + b.cx * z, b.y + y + (b.sl ? z * b.sl : 0), b.z + b.az * x + b.cz * z, b.ax * nx + b.cx * nz, ny, b.az * nx + b.cz * nz, u, v, this.L(s, d, y + b.h, nx * b.sx + nz * b.sz, nx * b.dx + nz * b.dz, ny)); }
  /** eksenlere paralel kutu (merkez x,z; taban y0..y1). faces bit: 1±x 2+y 4-y 8±z */
  box(b, x, y0, y1, z, wx, wz, faces = 15) {
    const X = wx / 2, Z = wz / 2, h = y1 - y0, V = (px, py, pz, nx, ny, nz, u, v) => this.f(b, x + px, py, z + pz, nx, ny, nz, u, v);
    if (faces & 1) for (const s of [-1, 1]) this.q(V(s * X, y0, -Z, s, 0, 0, 0, 0), V(s * X, y0, Z, s, 0, 0, wz, 0), V(s * X, y1, Z, s, 0, 0, wz, h), V(s * X, y1, -Z, s, 0, 0, 0, h));
    if (faces & 8) for (const s of [-1, 1]) this.q(V(-X, y0, s * Z, 0, 0, s, 0, 0), V(X, y0, s * Z, 0, 0, s, wx, 0), V(X, y1, s * Z, 0, 0, s, wx, h), V(-X, y1, s * Z, 0, 0, s, 0, h));
    if (faces & 2) this.q(V(-X, y1, -Z, 0, 1, 0, 0, 0), V(X, y1, -Z, 0, 1, 0, wx, 0), V(X, y1, Z, 0, 1, 0, wx, wz), V(-X, y1, Z, 0, 1, 0, 0, wz));
    if (faces & 4) this.q(V(-X, y0, -Z, 0, -1, 0, 0, 0), V(X, y0, -Z, 0, -1, 0, wx, 0), V(X, y0, Z, 0, -1, 0, wx, wz), V(-X, y0, Z, 0, -1, 0, 0, wz));
  }
  /** iki nokta arasında kare kesitli çubuk */
  beam(b, x0, y0, z0, x1, y1, z1, t) {
    let ax = x1 - x0, ay = y1 - y0, az = z1 - z0; const l = hyp(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; let px, py, pz; if (abs(ay) > .9) { px = 1; py = 0; pz = 0; } else { const q = hyp(ax, az); px = -az / q; py = 0; pz = ax / q; } const qx = ay * pz - az * py, qy = az * px - ax * pz, qz = ax * py - ay * px, h = t / 2;
    for (const [nx, ny, nz, mx, my, mz] of [[px, py, pz, qx, qy, qz], [-px, -py, -pz, qx, qy, qz], [qx, qy, qz, px, py, pz], [-qx, -qy, -qz, px, py, pz]]) { const o = (k, X, Y, Z, u, v) => this.f(b, X + (nx + mx * k) * h, Y + (ny + my * k) * h, Z + (nz + mz * k) * h, nx, ny, nz, u, v); this.q(o(-1, x0, y0, z0, 0, 0), o(1, x0, y0, z0, 0, t), o(1, x1, y1, z1, l, t), o(-1, x1, y1, z1, l, 0)); }
  }
  /** dikey silindir / koni */
  cyl(b, x, z, y0, y1, r0, r1, n = 8) { let p = -1, q = -1; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, c = Math.cos(a), s = Math.sin(a), A = this.f(b, x + c * r0, y0, z + s * r0, c, 0, s, a * r0, 0), B = this.f(b, x + c * r1, y1, z + s * r1, c, 0, s, a * r0, y1 - y0); if (p >= 0) this.q(p, A, B, q); p = A; q = B; } }
  /** trafiğe bakan levha: merkez x, y, z ; dir trafiğin gidiş yönü ; uv dikdörtgeni */
  face(b, x, y, z, w, h, dir, R) { const X = w / 2 * dir, Y = h / 2, n = -dir; this.q(this.f(b, x - X, y - Y, z, 0, 0, n, R[0], R[1]), this.f(b, x + X, y - Y, z, 0, 0, n, R[2], R[1]), this.f(b, x + X, y + Y, z, 0, 0, n, R[2], R[3]), this.f(b, x - X, y + Y, z, 0, 0, n, R[0], R[3])); }
  /** x yönüne bakan levha (yan yüz). side=+1 +x'ten okunur */
  sideFace(b, x, y, z, w, h, side, R) { const Z = w / 2 * -side, Y = h / 2; const m = -1; this.q(this.f(b, x, y - Y, z + m * -Z, side, 0, 0, R[0], R[1]), this.f(b, x, y - Y, z + m * Z, side, 0, 0, R[2], R[1]), this.f(b, x, y + Y, z + m * Z, side, 0, 0, R[2], R[3]), this.f(b, x, y + Y, z + m * -Z, side, 0, 0, R[0], R[3])); }
  geom() { if (!this.k) return null; const g = new THREE.BufferGeometry(), n = this.n, A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a.slice(0, n * s), s)); A('position', this.P, 3); A('normal', this.N, 3); A('color', this.C, 3); A('aBake', this.B, 3); A('aMat', this.M, 3); A('uv', this.T, 2); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.I.subarray(0, this.k)) : this.I.slice(0, this.k), 1)); return g; }
}

/* ───────────────────────── planlama ───────────────────────── */
const EAST = [['Silivri', 23400], ['Büyükçekmece', 54000], ['Beylikdüzü', 60300], ['Avcılar', 67000], ['Küçükçekmece', 71200], ['Bakırköy', 78000], ['Topkapı', 86000], ['Mecidiyeköy', 94500], ['15 Temmuz Şehitler Köprüsü', 98500], ['Kadıköy', 105500], ['Kozyatağı', 110300], ['Maltepe', 115800], ['Kartal', 121500], ['Pendik', 126000], ['Tuzla', 134500], ['Gebze', 146000]];
const WEST = [['Pendik', 126000], ['Kartal', 121500], ['Maltepe', 115800], ['Kozyatağı', 110300], ['Kadıköy', 105500], ['15 Temmuz Şehitler Köprüsü', 100000], ['Mecidiyeköy', 94500], ['Topkapı', 86000], ['Bakırköy', 78000], ['Küçükçekmece', 71200], ['Avcılar', 67000], ['Beylikdüzü', 60300], ['Büyükçekmece', 54000], ['Silivri', 23400], ['Çanta', 10000]];
class Plan {
  constructor(ctx) {
    const T = this.T = ctx.track, W = this.W = ctx.world, N = W.named; this.N = N;
    // hız sınırı dizisi "11" = 110 olarak iki karakter yazılmışsa hizayı düzelt
    let lim = null; if (typeof W.spd === 'string' && W.spd.length !== W.n) { const m = W.spd.match(/11|10|12|./g); if (m.length === W.n) lim = Uint8Array.from(m, v => v * 10); }
    this.limit = s => lim ? lim[clamp(Math.round(s / T.step), 0, W.n - 1)] : T.limit(s);
    // üst geçitler: aynı yerdeki yaya+yol çiftlerini birleştir
    const C = W.cross.map(([s, kind, a, w, d0, d1, name]) => { if (a > PI / 2) a -= PI; if (a < -PI / 2) a += PI; return { s, kind, a: clamp(a, -1.12, 1.12), w, d0: min(d0, d1), d1: max(d0, d1), name }; }).filter(c => c.d1 - c.d0 > 8), out = [];
    C.sort((p, q) => (q.kind > 0) - (p.kind > 0) || q.w - p.w);
    for (const c of C) { const o = out.find(o => abs(o.s - c.s) < (o.w + c.w) / 2 + (o.kind || c.kind ? 9 : 7)); if (o) { o.d0 = min(o.d0, c.d0); o.d1 = max(o.d1, c.d1); if (c.kind === 0 && o.kind) o.walk = true; continue; } if (T.isTunnel(c.s)) continue; out.push(c); }
    this.decks = out.sort((p, q) => p.s - q.s); for (const c of this.decks) { c.id = Math.round(c.s); c.hs = c.w / 2 / Math.cos(c.a) + .5; c.tan = Math.tan(c.a); }
    // çıkış noktaları
    const clean = t => t.split(';').map(x => x.trim()).filter(x => x && !/_/.test(x) && !/^[a-z]/.test(x)); this.exits = { 1: [], '-1': [] };
    for (const [s, side, t, ref] of [...W.exits].sort((a, b) => a[0] - b[0])) { const L = clean(t); let S = L.filter(x => x.length <= 27).slice(0, 4); if (!S.length) S = L.slice(0, 1); if (!S.length) continue; this.exits[side].push({ s, L: S, ref: ref ? ref.split(';').map(x => x.replace(' ', '-')).slice(0, 3) : null }); }
    this.gores = { 1: [], '-1': [] }; for (const k of [1, -1]) { let last = -1e9; for (const e of this.exits[k]) if (e.s - last > 260 && !T.isBridge(e.s) && !T.isTunnel(e.s)) { this.gores[k].push(e.s); last = e.s; } }
    // köprü levhaları
    this.sites = new Map(); const add = (m, s, o) => { const c = Math.floor(s / CH); (m.get(c) || m.set(c, []).get(c)).push(o); }, okS = s => { if (s < 200 || s > T.length - 200 || T.isTunnel(s) || T.isTunnel(s - 60) || T.isTunnel(s + 60) || (s > N.bosphorus[0] - 250 && s < N.bosphorus[1] + 60) || (s > N.halic[0] && s < N.halic[1])) return false; for (const c of this.decks) if (abs(c.s - s) < 32 + c.hs + abs(c.tan) * 16) return false; for (const st of W.stations) if (abs(st[0] - s) < 12) return false; return abs(((s - 20) % 40 + 40) % 40) > 4; };
    this.okS = okS; const seat = s => { for (const o of [0, -15, 15, -35, 35, -60, 60, -85, 85]) if (okS(s + o)) return s + o; return -1; };
    let gid = 0; this.gantryS = { 1: [], '-1': [] };
    for (const k of [1, -1]) {
      const used = [], recent = []; const E = k > 0 ? this.exits[1] : [...this.exits[-1]].reverse(); let last = -1e9; const put = (s, ex) => { const blue = s > 82400 && s < 105600, road = blue ? 'O-1' : 'D-100'; used.push(s); add(this.sites, s, { id: gid++, s, dir: k, exit: ex?.L || null, ref: ex?.ref || null, blue: !blue, road, thru: this.thru(s, k) }); };
      for (const e of E) { const s = seat(e.s - k * 30); if (s < 0) continue; if (used.some(u => abs(u - s) < 250)) continue; const key = e.L.join(); const r = recent.find(q => q[0] === key && abs(q[1] - s) < 2600); if (r && abs((last ?? 0) - s) < 1200) continue; put(s, r ? null : e); recent.push([key, s]); last = s; }
      for (let s = 1500; s < T.length - 500; s += 700) if (!used.some(u => abs(u - s) < 1300)) { const q = seat(s); if (q > 0) put(q, null); }
      this.gantryS[k] = used.sort((a, b) => a - b);
    }
    // küçük levhalar: [s, dir, tür, ad]
    this.small = new Map(); for (const k of [1, -1]) {
      for (let km = 1; km < T.length / 1000; km++) add(this.small, km * 1000 + k * 3, { s: km * 1000 + k * 3, dir: k, t: 'km' + km }); let pl = 0; const step = 50; for (let i = 1; i < T.length / step - 1; i++) { const s = k > 0 ? i * step : T.length - i * step, L = this.limit(s); if (L !== pl || i % 60 === 0) { if (LIMITS.includes(L) && !T.isTunnel(s)) add(this.small, s + 9, { s: s + 9, dir: k, t: 'lim' + L }); pl = L; } }
      for (const s of this.gores[k]) add(this.small, s, { s, dir: k, t: 'exit' });
      let v = 0; for (let s = 3200; s < T.length - 1000; s += 5300) { let q = -1; for (let o = 0; o < 1200; o += 60) if (okS(s + o) && !this.gantryS[k].some(u => abs(u - s - o) < 180)) { q = s + o; break; } if (q > 0) add(this.small, q, { s: q, dir: k, t: 'vms', n: (v++ * 3 + (k > 0 ? 0 : 1)) % VMS.length }); }
    }
    let pc = -1e9; for (const [s, side] of W.cams) { if (s === pc) continue; pc = s; add(this.small, s, { s, dir: side, t: 'cam' }); const w = s - side * 320; if (w > 100 && w < T.length - 100) add(this.small, w, { s: w, dir: side, t: 'radar' }); }
  }
  thru(s, k) { const A = (k > 0 ? EAST : WEST).filter(c => (c[1] - s) * k > 900), km = c => max(1, Math.round(abs(c[1] - s) / 1000)); if (k > 0) { const a = A[0] || EAST[15], b = A[min(3, A.length - 1)]; return [[a[0], km(a)], ...(b && b !== a ? [[b[0], km(b)]] : []), ['Ankara', '']]; } const a = A[0], b = A[min(3, A.length - 1)]; return a ? [[a[0], km(a)], ...(b !== a ? [[b[0], km(b)]] : []), [s > 30000 ? 'Edirne' : 'Tekirdağ', '']] : [['Tekirdağ', ''], ['Edirne', '']]; }
}

/* ───────────────────────── modül ───────────────────────── */
export async function create(ctx) {
  const T = ctx.track, W = ctx.world, N = W.named, aniso = min(16, ctx.renderer.capabilities.getMaxAnisotropy()), plan = new Plan(ctx);
  const [TA, TB] = roadTextures(aniso), misc = miscAtlas(W.stations, aniso), ads = adsAtlas(aniso);
  const matRoad = roadMaterial(ctx, TA, TB), matS = structMaterial(ctx, TB), matMisc = structMaterial(ctx, TB, { map: misc.tex }), matAds = structMaterial(ctx, TB, { map: ads.tex }), matAl = structMaterial(ctx, TB, { alpha: true });
  const inB = (s, r) => s > r[0] && s < r[1];
  const hasBus = s => s >= 57450 && s <= 105800 && !(s > 97640 && s < 101040) && T.halfGap(s) >= 4.6;
  const outerLamps = s => hasBus(s) || T.halfGap(s) > 5;
  /** lamba başının |d|'si */
  const lampHead = (s, dir) => { const q = Math.round((s - 20) / 40) * 40 + 20; return outerLamps(q) ? T.outer(q, dir) - 1.8 : 2.6; };
  const lampOn = s => !T.isTunnel(s) && !plan.decks.some(c => abs(c.s - s) < c.hs + abs(c.tan) * 14 + .6);
  function lampLight(s, d, y = 0) { const k = Math.floor((s - 20) / 40); let e = 0; for (let i = k; i <= k + 1; i++) { const q = i * 40 + 20; if (T.isTunnel(q)) continue; const ds = q - s, f = 1 - THREE.MathUtils.smoothstep(abs(ds), 28, 40); if (f <= 0) continue; for (const h of [lampHead(q, 1), -lampHead(q, -1)]) { const L = LAMP_H - y, r2 = ds * ds + (h - d) ** 2 + L * L; if (L > 0) e += f * (L / Math.sqrt(r2)) ** 1.6 * LAMP_H * LAMP_H / r2; } } return e * LG; }
  // ---- parça boyunca ışık önbelleği
  const lk = { k0: 0, on: [], e: [], w: [] }; let inTun = false;
  const setLamps = (s0, s1) => { lk.k0 = Math.floor((s0 - 20) / 40) - 6; const n = Math.ceil((s1 - s0) / 40) + 13; for (let i = 0; i < n; i++) { const q = clamp((lk.k0 + i) * 40 + 20, 0, T.length); lk.on[i] = T.isTunnel(q) ? 0 : 1; lk.e[i] = lampHead(q, 1); lk.w[i] = -lampHead(q, -1); } lk.n = n; };
  const Lf = (s, d, y, ns, nd, ny) => { let k = Math.floor((s - 20) / 40), e = 0; const a = (s - 20) / 40 - k, h = LAMP_H - y; if (h < -1) return 0; for (let j = 0; j < 2; j++) { const i = clamp(k + j - lk.k0, 0, lk.n - 1); if (!lk.on[i]) continue; const ds = (j - a) * 40, t = clamp((40 - abs(ds)) / 12, 0, 1); if (t <= 0) continue; for (let m = 0; m < 2; m++) { const dd = (m ? lk.w[i] : lk.e[i]) - d, r2 = ds * ds + dd * dd + h * h + .5, r = Math.sqrt(r2), c = max(.12, h / r), n = (ns * ds + nd * dd + ny * h) / r; e += t * t * (3 - 2 * t) * c * (.10 + .9 * max(0, n)) * 112 / max(r2, 30); } } return e; };
  const S = new Builder(60000, Lf), M = new Builder(6000, Lf), D = new Builder(1200, Lf), Al = new Builder(8000, Lf), Gn = new Builder(400, Lf);
  let O = { x: 0, y: 0, z: 0 }; const fr = {};
  /** yol üstü taban: x=d ekseni, z=s ekseni; yaw kadar döndürülmüş */
  const at = (s, d = 0, yaw = 0) => { T.frame(s, fr); const c = Math.cos(yaw), q = Math.sin(yaw); return { x: fr.x + fr.nx * d - O.x, y: fr.y - O.y, z: fr.z + fr.nz * d - O.z, ax: fr.nx * c + fr.tx * q, az: fr.nz * c + fr.tz * q, cx: -fr.nx * q + fr.tx * c, cz: -fr.nz * q + fr.tz * c, s, d, h: 0, dx: c, sx: q, dz: -q, sz: c, sl: yaw ? 0 : fr.slope }; };
  const gY = (s, d) => T.ground(clamp(s, 0, T.length), d) - O.y;
  // ---- satırlar
  const R = [];
  function rows(s0, s1) {
    const v = []; for (let s = s0; s < s1 - .01; s += 5) v.push(s); v.push(s1); for (const c of plan.decks) if (c.w > 5 && c.s > s0 - 80 && c.s < s1 + 80) for (const sg of [-1, 1]) for (const o of [-1, 1]) { const q = c.s + sg * c.hs + o; if (q > s0 + .5 && q < s1 - .5) v.push(q); } v.sort((a, b) => a - b);
    let n = 0; for (let i = 0; i < v.length; i++) { const s = v[i]; if (i && s - v[i - 1] < .3) continue; const r = R[n] || (R[n] = {}); T.frame(s, fr); r.s = s; r.x = fr.x - O.x; r.y = fr.y - O.y; r.z = fr.z - O.z; r.nx = fr.nx; r.nz = fr.nz; r.tx = fr.tx; r.tz = fr.tz; r.hg = T.halfGap(s); r.oE = T.outer(s, 1); r.oW = T.outer(s, -1); r.br = T.isBridge(s); r.tu = T.isTunnel(s); r.bus = hasBus(s); r.hE = lampHead(s, 1); r.hW = lampHead(s, -1); n++; }
    for (let j = 0; j < n - 1; j++) { const m = (R[j].s + R[j + 1].s) / 2, r = R[j]; r.mBr = T.isBridge(m); r.mTu = T.isTunnel(m); r.mBus = hasBus(m); r.mHg = T.halfGap(m); } return n;
  }
  const near = (s0, s1, pad = 60) => plan.decks.filter(c => c.s > s0 - pad && c.s < s1 + pad);
  // ---- süpürme: prof = [x0,y0,x1,y1,nx,ny,(renk),(mat)]
  function sweep(B, n, pred, dOf, sg, prof, vs = 1) {
    for (const p of prof) { if (p[6]) B.col(...p[6]); if (p[7]) B.mat(...p[7]); const len = hyp(p[2] - p[0], p[3] - p[1]) * vs; let a = -1, b = -1, al = false; for (let j = 0; j < n; j++) { const on = j < n - 1 && pred(R[j], j); if (!on && !al) continue; const r = R[j], d = dOf(r), X = d + sg * p[0], Y = d + sg * p[2], nd = sg * p[4], u = r.s % 720; const A = B.v(r.x + r.nx * X, r.y + p[1], r.z + r.nz * X, r.nx * nd, p[5], r.nz * nd, u, p[1], Lf(r.s, X, p[1], 0, nd, p[5])), C = B.v(r.x + r.nx * Y, r.y + p[3], r.z + r.nz * Y, r.nx * nd, p[5], r.nz * nd, u, p[1] + len, Lf(r.s, Y, p[3], 0, nd, p[5])); if (al) B.q(a, A, C, b); a = A; b = C; al = on; } }
  }
  const CON = [.36, .35, .33], CON2 = [.27, .265, .25], STEEL = [.46, .48, .50], DARK = [.035, .037, .042];
  const NJ = (() => { const h = [[.3, 0, .3, .08, 1, 0], [.3, .08, .17, .34, .89, .45], [.17, .34, .1, .9, .99, .12]]; return [...h.map(p => [...p, CON, [.88, 0, 0]]), ...h.map(p => [-p[0], p[1], -p[2], p[3], -p[4], p[5]]), [-.1, .9, .1, .9, 0, 1]]; })();
  const WB = [[0, .46, -.085, .52, -.55, -.83, STEEL, [.38, .85, 0]], [-.085, .52, -.085, .58, -1, 0], [-.085, .58, 0, .62, -.5, .86], [0, .62, -.085, .66, -.5, -.86], [-.085, .66, -.085, .72, -1, 0], [-.085, .72, 0, .78, -.55, .83], [.01, .46, .01, .78, 1, 0]];
  const PAR = [[-.05, 0, .02, .85, -.99, .08, CON, [.88, 0, 0]], [.02, .85, .36, .85, 0, 1], [.36, 0, .36, .85, 1, 0], [.12, 1.08, .12, 1.18, -1, 0, STEEL, [.35, .8, 0]], [.12, 1.18, .24, 1.18, 0, 1], [.24, 1.08, .24, 1.18, 1, 0]];
  const wallProf = v => { const c = [[.10, .19, .14], [.30, .29, .26], [.12, .17, .24], [.25, .13, .09]][v]; return [[-.08, 0, -.08, 1, -1, 0, CON2, [.9, 0, 0]], [-.05, 1, -.05, 3.5, -1, 0, c, [.75, 0, 0]], [-.09, 3.5, .09, 3.5, 0, 1, STEEL, [.5, .6, 0]], [-.09, 3.36, -.09, 3.5, -1, 0], [.09, 3.36, .09, 3.5, 1, 0], [.05, 0, .05, 3.5, 1, 0, CON2, [.9, 0, 0]]]; };
  const wallP = [0, 1, 2, 3].map(wallProf);
  const edgeType = (s, dir) => { const b = Math.floor(s / 300), r = rng(b * 7 + (dir > 0 ? 3 : 9001))(), urban = s > 50000; return r < (urban ? .36 : .72) ? 0 : r < .60 ? 1 : r < (urban ? .84 : .6) ? 2 : 3; }; // 0 oto korkuluk 1 NJ 2 gürültü duvarı 3 korkuluk+tel çit
  const lampGeoD = lampGeo(2), lampGeoS = lampGeo(1), mtx = new THREE.Matrix4(); lampGeoD.userData.shared = lampGeoS.userData.shared = true;
  function lampGeo(arms) {
    const B = new Builder(1500, () => 0), b = { x: 0, y: 0, z: 0, ax: 1, az: 0, cx: 0, cz: 1, s: 0, d: 0, h: 0, dx: 1, sx: 0, dz: 0, sz: 1 }, a = arms === 2 ? 2.6 : 2.5; B.col(.30, .31, .32).mat(.45, .7, 0).extra(.05, .04, .026); B.box(b, 0, 0, .5, 0, .42, .42, 11); B.extra(.10, .08, .05); B.cyl(b, 0, 0, .5, 9.6, .105, .065, 8);
    for (const s of arms === 2 ? [-1, 1] : [1]) { let px = 0, py = 9.5; for (let i = 1; i <= 5; i++) { const t = i / 5, x = s * a * t * .9, y = 9.5 + 1.15 * Math.sin(t * PI / 2); B.beam(b, px, py, 0, x, y, 0, .09 - t * .02); px = x; py = y; } B.col(.12, .125, .13).extra(.05, .04, .03); B.box(b, s * a, 10.62, 10.76, 0, .78, .30, 11); B.col(...WARM).mat(.5, 0, 9).box(b, s * a, 10.56, 10.62, 0, .62, .22, 13); B.col(.30, .31, .32).mat(.45, .7, 0).extra(.1, .08, .05); } return B.geom();
  }

  // ───── asfalt örgüsü (tek malzeme, tür köşe verisinde)
  const RC = 9000, rP = new Float32Array(RC * 3), rD = new Float32Array(RC * 4), rX = new Float32Array(RC * 4), rK = new Float32Array(RC * 4), rI = new Uint16Array(RC * 3);
  function roadGeom(n, s0, decks, gE, gW) {
    let v = 0, k = 0; const sb = s0 % 3600;
    const occ = (r, d) => { if (r.tu) return 0; let o = 1; for (const c of decks) { if (c.w < 5) continue; if (d < c.d0 - 3 || d > c.d1 + 3) continue; const q = abs(r.s - (c.s + clamp(d, -40, 40) * c.tan)) - c.hs; if (q < 1.2) o = min(o, clamp(.16 + (q + 1.2) / 2.4 * .84, .16, 1)); } return o; };
    const pt = (r, d, y, kind, side, U, V, x, w) => { const a = v * 3, b = v * 4; rP[a] = r.x + r.nx * d; rP[a + 1] = r.y + y; rP[a + 2] = r.z + r.nz * d; rD[b] = sb + r.s - s0; rD[b + 1] = d; rD[b + 2] = U; rD[b + 3] = V; rX[b] = x; rX[b + 1] = r.tu ? .55 + .16 * Math.cos(r.s * PI / 5) : 0; rX[b + 2] = occ(r, d); rX[b + 3] = w; rK[b] = kind; rK[b + 1] = side > 0 ? r.hE : -r.hW; rK[b + 2] = r.tx; rK[b + 3] = r.tz; return v++; };
    const quad = (a, b, c, d) => { rI[k++] = a; rI[k++] = b; rI[k++] = c; rI[k++] = a; rI[k++] = c; rI[k++] = d; };
    const gore = (G, s, dir) => { let x = 0, w = 0; for (const g of G) { const q = (g - s) * dir; if (q > -6 && q < 62) x = max(x, min(1, (62 - q) / 12, (q + 6) / 6)); if (q > -6 && q < 190) w = 1; } return [x, w]; };
    const st = W.stations;
    for (const side of [1, -1]) { // taşıt yolu: d artan sırada
      const G = side > 0 ? gE : gW; let pa = -1, pb = -1, k0 = -1; for (let j = 0; j < n; j++) { const r = R[j], o = side > 0 ? r.oE : r.oW, inn = r.hg + .6, [x, w] = gore(G, r.s, side); const mk = kind => { const e = o + (r.br ? .3 : .02), A = pt(r, side * (r.hg - .05), 0, kind, side, (r.hg - .05 - inn) / 3.5, o - r.hg + .05 - 2.4, x, w), B = pt(r, side * e, 0, kind, side, (e - inn) / 3.5, o - e - 2.4, x, w); return [A, B]; }; const kd = r.mBr ? 1 : 0, kp = j ? (R[j - 1].mBr ? 1 : 0) : kd; let [A, B] = mk(kp); if (j) side > 0 ? quad(pa, pb, B, A) : quad(pb, pa, A, B); if (kd !== kp && j < n - 1) [A, B] = mk(kd); pa = A; pb = B; }
    }
    for (let j = 0; j < n - 1; j++) { const p = R[j], r = R[j + 1]; // refüj / metrobüs
      const kind = p.mTu || p.mBus ? 2 : p.mHg > 2.05 && !p.mBr ? 4 : 3, y = kind === 2 ? 0 : p.mHg > 2.05 ? .12 : .82; const near = st.some(q => abs(q[0] - p.s) < q[2] / 2 + 14) ? 1 : 0; if (kind === 3 && p.mHg <= 2.05) continue;
      quad(pt(p, -p.hg, y, kind, -1, 0, 9, 0, near), pt(p, p.hg, y, kind, 1, 0, 9, 0, near), pt(r, r.hg, y, kind, 1, 0, 9, 0, near), pt(r, -r.hg, y, kind, -1, 0, 9, 0, near));
      if (p.mBr || p.mTu) continue; for (const side of [1, -1]) { const G = side > 0 ? gE : gW, g = gore(G, p.s, side)[0] > .4, vk = g || p.ek[side > 0 ? 0 : 1] === 1 && p.s > 45000 ? 3 : p.s > 56000 && ((p.s / 300 | 0) * 7 % 5) < 3 ? 3 : 4; const o = [0, 2.6, 6.3], ys = (q, x) => { const d = side * ((side > 0 ? q.oE : q.oW) + x); return max(gY(q.s, d) + .05, -200); };
        for (let i = 0; i < 2; i++) { const da = side * ((side > 0 ? p.oE : p.oW) + o[i]), db = side * ((side > 0 ? p.oE : p.oW) + o[i + 1]), ea = side * ((side > 0 ? r.oE : r.oW) + o[i]), eb = side * ((side > 0 ? r.oE : r.oW) + o[i + 1]); const A = pt(p, da, ys(p, o[i]) - p.y, vk, side, 0, 9, 0, 0), B = pt(p, db, ys(p, o[i + 1]) - p.y, vk, side, 0, 9, 0, 0), C = pt(r, eb, ys(r, o[i + 1]) - r.y, vk, side, 0, 9, 0, 0), E = pt(r, ea, ys(r, o[i]) - r.y, vk, side, 0, 9, 0, 0); side > 0 ? quad(A, B, C, E) : quad(B, A, E, C); } }
    }
    const g = new THREE.BufferGeometry(), A = (q, a, s) => g.setAttribute(q, new THREE.BufferAttribute(a.slice(0, v * s), s)); A('position', rP, 3); A('aRd', rD, 4); A('aRx', rX, 4); A('aRk', rK, 4); const nn = new Float32Array(v * 3); for (let i = 0; i < v; i++) nn[i * 3 + 1] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setIndex(new THREE.BufferAttribute(rI.slice(0, k), 1)); return g;
  }

  // ───── ortak küçük parçalar
  function post(b, x, z, h, w = .09) { S.col(...STEEL).mat(.4, .8, 0).box(b, x, -.2, h, z, w, w, 9); }
  /** basamaklı merdiven: (x) merkezli, y0 altta z0'dan başlar, dz yönünde yükselir */
  function stairs(b, x, y0, y1, z0, dz, w) { const n = max(2, Math.ceil((y1 - y0) / .34)), h = (y1 - y0) / n, t = .52; S.col(...CON2).mat(.9); for (let i = 0; i < n; i++) { const z = z0 + dz * t * i, y = y0 + h * i; S.q(S.f(b, x - w / 2, y, z, 0, 0, -dz, 0, 0), S.f(b, x + w / 2, y, z, 0, 0, -dz, w, 0), S.f(b, x + w / 2, y + h, z, 0, 0, -dz, w, h), S.f(b, x - w / 2, y + h, z, 0, 0, -dz, 0, h)); S.q(S.f(b, x - w / 2, y + h, z, 0, 1, 0, 0, 0), S.f(b, x + w / 2, y + h, z, 0, 1, 0, w, 0), S.f(b, x + w / 2, y + h, z + dz * t, 0, 1, 0, w, t), S.f(b, x - w / 2, y + h, z + dz * t, 0, 1, 0, 0, t)); }
    const L = n * t * dz; for (const s of [-1, 1]) { const X = x + s * w / 2; S.q(S.f(b, X, y0 - .3, z0, s, 0, 0, 0, 0), S.f(b, X, y1 - .3, z0 + L, s, 0, 0, abs(L), 0), S.f(b, X, y1 + .05, z0 + L, s, 0, 0, abs(L), .4), S.f(b, X, y0 + .05, z0, s, 0, 0, 0, .4)); S.col(...STEEL).mat(.35, .8, 0).beam(b, X, y0 + 1.05, z0, X, y1 + 1.05, z0 + L, .06); Al.col(.5, .52, .54).mat(1, .3, 0); Al.q(Al.f(b, X, y0, z0, s, 0, 0, 0, 0), Al.f(b, X, y1, z0 + L, s, 0, 0, abs(L), y1 - y0), Al.f(b, X, y1 + 1.05, z0 + L, s, 0, 0, abs(L), y1 - y0 + 1.05), Al.f(b, X, y0 + 1.05, z0, s, 0, 0, 0, 1.05)); S.col(...CON2).mat(.9); }
    S.q(S.f(b, x - w / 2, y0 - .3, z0, 0, -1, 0, 0, 0), S.f(b, x + w / 2, y0 - .3, z0, 0, -1, 0, w, 0), S.f(b, x + w / 2, y1 - .3, z0 + L, 0, -1, 0, w, 8), S.f(b, x - w / 2, y1 - .3, z0 + L, 0, -1, 0, 0, 8)); return L; }
  /** açıklık boyunca yol üstü en yüksek kot (tabana göre) */
  function clearY(c, b) { let m = -1e9; const oE = T.outer(c.s, 1), oW = T.outer(c.s, -1); for (let d = -oW; d <= oE; d += 3) for (const e of [-c.hs, c.hs]) m = max(m, T.frame(clamp(c.s + d * c.tan + e, 0, T.length), fr).y - O.y - b.y); return m; }
  const LED = [[1, .12, .1], [.1, .5, 1], [.1, 1, .8], [.7, .15, 1], [1, .6, .2], [.9, .95, 1]];
  // ───── yaya üst geçidi
  function footbridge(c) {
    const b = at(c.s, 0, c.a), cs = Math.cos(c.a), oE = T.outer(c.s, 1), oW = T.outer(c.s, -1), xa = min(max(c.d0, -48), -(oW + 2.6)) / cs, xb = max(min(c.d1, 48), oE + 2.6) / cs, r = rng(c.id), y = clearY(c, b) + 6.0, w = clamp(c.w, 2.8, 4), Z = w / 2, v = r() * 3 | 0, led = LED[r() * 6 | 0], top = y + .5, L = xb - xa, cx = (xa + xb) / 2, tc = [[.10, .16, .24], [.42, .43, .44], [.26, .07, .05]][r() * 3 | 0];
    b.h = 0; S.extra(.10, .10, .09); S.col(...CON2).mat(.9).box(b, cx, y, top, 0, L, w); S.extra();
    // aydınlatma: döşeme altı ışık bandı ve korkuluk LED'i
    for (const s of [-1, 1]) { S.col(...led).mat(.5, 0, 3.2).box(b, cx, y + .12, y + .22, s * (Z + .03), L, .06, 14); S.extra(led[0] * .12, led[1] * .12, led[2] * .12); S.col(...tc).mat(.5, .4, 0); S.beam(b, xa, top + .02, s * Z, xb, top + .02, s * Z, .22); const H = v === 1 ? 2.6 : 1.25; S.beam(b, xa, top + H, s * Z, xb, top + H, s * Z, v === 1 ? .2 : .1); const m = max(2, Math.round(L / 3)); for (let i = 0; i <= m; i++) { const x = xa + L * i / m; S.beam(b, x, top, s * Z, x, top + H, s * Z, .1); if (v === 1 && i < m) S.beam(b, x, i % 2 ? top : top + H, s * Z, x + L / m, i % 2 ? top + H : top, s * Z, .11); if (v === 2 && s > 0) { S.beam(b, x, top + 1.25, -Z, x, top + 2.7, -Z, .1); S.beam(b, x, top + 1.25, Z, x, top + 2.7, Z, .1); } } Al.extra(.12, .12, .12).col(.5, .53, .56).mat(1, .3, 0); Al.q(Al.f(b, xa, top, s * Z, 0, 0, s, xa, 0), Al.f(b, xb, top, s * Z, 0, 0, s, xb, 0), Al.f(b, xb, top + H, s * Z, 0, 0, s, xb, H), Al.f(b, xa, top + H, s * Z, 0, 0, s, xa, H)); S.extra(); }
    if (v === 2) { S.extra(.18, .18, .17).col(.16, .2, .24).mat(.5, .3, 0).box(b, cx, top + 2.7, top + 2.8, 0, L, w + .5); S.col(1, .96, .86).mat(.5, 0, 3.5).box(b, cx, top + 2.62, top + 2.7, 0, L, .12, 12); S.extra(); }
    // ayaklar
    const P = []; const hg = T.halfGap(c.s); if (hasBus(c.s) || hg > .9) P.push([0, hasBus(c.s) ? .55 : .7]); P.push([(oE + 1.6) / cs, .8], [-(oW + 1.6) / cs, .8]); for (const [x, t] of P) { const g = min(0, gY(c.s, x * cs) - b.y); S.col(...CON).mat(.9).box(b, x, g - .4, y, 0, t, min(w - .4, 1.8), 9); S.box(b, x, y - .5, y, 0, t + .7, w, 15); }
    for (const [x, sg] of [[xa, -1], [xb, 1]]) { const d = x * cs, g = gY(c.s + x * Math.sin(c.a), d) - b.y; S.col(...CON).mat(.9).box(b, x + sg * 1.2, g - .5, y, 0, 1, 1.2, 9); S.box(b, x + sg * 1.3, y, top, 0, 2.7, w, 15); const dz = r() < .5 ? 1 : -1, H = top - g, mid = g + H / 2, n = Math.ceil(H / 2 / .34) * .52; stairs(b, x + sg * 1.5, mid, top, dz * (Z + n), -dz, 2); S.col(...CON2).mat(.9).box(b, x + sg * 1.5, mid - .25, mid, dz * (Z + n + 1), 2.1, 2, 15); S.box(b, x + sg * 1.5, g - .3, mid - .25, dz * (Z + n + 1), .5, .5, 9); stairs(b, x + sg * 1.5, g, mid, dz * (Z + 2 * n + 2), -dz, 2);
      const ez = -dz * (Z + 1.4), ex = x + sg * 1.5; S.extra(.22, .24, .26).col(.10, .14, .17).mat(.15, .2, 0).box(b, ex, g - .3, top + 3.2, ez, 2, 2.1); S.extra(); for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.col(.4, .42, .44).mat(.4, .7, 0).beam(b, ex + i * 1.02, g, ez + k * 1.07, ex + i * 1.02, top + 3.3, ez + k * 1.07, .16); S.col(.9, .96, 1).mat(.5, 0, 1.6).box(b, ex, top + 2.5, top + 2.75, ez, 2.05, 2.15, 9); }
    clearSign(c, b, y, Z + .05);
  }
  function clearSign(c, b, y, Z) { for (const dir of [1, -1]) { const d = dir * T.laneD(c.s, 1, 1); M.extra(.12, .12, .12).col(1, 1, 1).mat(.6, 0, -1.2).face(b, d / Math.cos(c.a), y + .75, -dir * (Z + .2), 1, 1, dir, misc.R.clear); } }
  // ───── karayolu / raylı üst geçit
  function overpass(c) {
    const b = at(c.s, 0, c.a), cs = Math.cos(c.a), sn = Math.sin(c.a), oE = T.outer(c.s, 1), oW = T.outer(c.s, -1), r = rng(c.id), rail = c.kind === 2, bus = hasBus(c.s), y0 = clearY(c, b) + 5.8, dep = 1.35, w = c.w, Z = w / 2, top = y0 + dep, r2 = -(oW + 4) / cs, r1 = (oE + 4) / cs, lim = 105; const xa = max(min(c.d0 / cs, r2), -lim), xb = min(max(c.d1 / cs, r1), lim), pts = [], gl = x => gY(c.s + x * sn, x * cs) - b.y;
    const xs = []; for (let x = r2; x > xa + 2; x -= 6) xs.unshift(x); if (xa < r2 - .1) xs.unshift(xa); for (let i = 1; i <= 6; i++) xs.push(r2 + (r1 - r2) * i / 6); for (let x = r1 + 6; x < xb - 2; x += 6) xs.push(x); if (xb > r1 + .1) xs.push(xb);
    const yT = x => top - (rail ? 0 : max(0, (x > r1 ? x - r1 : x < r2 ? r2 - x : 0) - 6) * .055); let P = xs.map(x => [x, yT(x)]); const cut = P.findIndex(p => p[0] >= 0 && p[1] < gl(p[0]) + .1); if (cut > 0) P = P.slice(0, cut + 1); let q = -1; P.forEach((p, i) => { if (p[0] < 0 && p[1] < gl(p[0]) + .1) q = i; }); if (q > 0) P = P.slice(q);
    const face = (B, za, ya, zb, yb, ny, nz) => { for (let i = 0; i < P.length - 1; i++) { const [x0, h0] = P[i], [x1, h1] = P[i + 1], l = hyp(zb - za, yb - ya); B.q(B.f(b, x0, h0 + ya, za, 0, ny, nz, x0, 0), B.f(b, x1, h1 + ya, za, 0, ny, nz, x1, 0), B.f(b, x1, h1 + yb, zb, 0, ny, nz, x1, l), B.f(b, x0, h0 + yb, zb, 0, ny, nz, x0, l)); } };
    S.extra(.03, .025, .018); S.col(.10, .10, .104).mat(.9); face(S, -Z, 0, Z, 0, 1, 0); S.col(...CON).mat(.86);
    for (const s of [-1, 1]) { face(S, s * (Z + .28), -.55, s * (Z + .28), .95, 0, s); face(S, s * Z, 0, s * Z, .95, 0, -s); face(S, s * Z, .95, s * (Z + .28), .95, 1, 0); face(S, s * Z, -.55, s * (Z + .28), -.55, -1, 0); S.col(...STEEL).mat(.4, .8, 0); face(S, s * (Z + .1), 1.25, s * (Z + .1), 1.35, 0, s); face(S, s * (Z + .1), 1.25, s * (Z + .1), 1.35, 0, -s); S.col(...CON).mat(.86); }
    // kirişler
    S.col(.30, .295, .28).mat(.9); face(S, -Z, -.4, Z, -.4, -1, 0); const nb = max(2, Math.round(w / 2.3)); for (let i = 0; i < nb; i++) { const z = -Z + .45 + (w - .9) * i / (nb - 1); face(S, z - .3, -.4, z - .3, -dep, 0, -1); face(S, z + .3, -.4, z + .3, -dep, 0, 1); face(S, z - .3, -dep, z + .3, -dep, -1, 0); }
    // döşeme altı armatürler
    if (w > 6) { S.extra(); for (const x of [T.laneD(c.s, 1, 1), T.laneD(c.s, -1, 1)]) S.col(1, .95, .84).mat(.5, 0, 6).box(b, x / cs, y0 - .12, y0 - .02, 0, .3, 1.5, 13); }
    // ayaklar
    const piers = [[0, bus ? .75 : min(1, T.halfGap(c.s) * .6)], [(oE + 2) / cs, 1], [-(oW + 2) / cs, 1]]; for (const s of [-1, 1]) for (let x = (s > 0 ? r1 : -r2) + 20; x < (s > 0 ? P[P.length - 1][0] : -P[0][0]) - 6; x += 22) piers.push([s * x, 1]);
    for (const [x, t] of piers) { if (x === 0 && T.halfGap(c.s) < 1) continue; const h = yT(x) - dep, g = min(abs(x) < r1 + 1 ? 0 : 99, gl(x)); if (h - g < .8) continue; S.extra(.02, .018, .012).col(...CON).mat(.88); const k = w > 9 ? 3 : 2, sp = (w - 2) / k; for (let i = 0; i < k; i++) S.cyl(b, x, (i - (k - 1) / 2) * sp * 1.15, g - .5, h - .7, t * .5, t * .5, 10); S.box(b, x, h - .75, h, 0, t + .3, w - .3, 15); }
    for (const [e, s] of [[P[0], -1], [P[P.length - 1], 1]]) { const g = gl(e[0]); if (e[1] - g > .4) S.col(...CON2).mat(.92).box(b, e[0] + s * .5, g - 1, e[1] + .95, 0, 1, w + .56, 15); }
    if (rail) for (let x = r2; x < r1; x += (r1 - r2) / 3) { S.col(.2, .22, .22).mat(.5, .6, 0).beam(b, x, top, Z - .4, x, top + 5.5, Z - .4, .16); S.beam(b, x, top + 5.2, Z - .4, x, top + 5.2, -Z + 1, .1); }
    else for (const s of [-1, 1]) for (let x = s * 12; abs(x) < (s > 0 ? P[P.length - 1][0] : -P[0][0]); x += s * 28) { S.col(.3, .31, .32).mat(.45, .7, 0).extra(.05, .04, .03).beam(b, x, yT(x), Z + .1, x, yT(x) + 7.5, Z + .1, .13); S.beam(b, x, yT(x) + 7.5, Z + .1, x, yT(x) + 7.9, Z - 1.6, .09); S.col(...WARM).mat(.5, 0, 7).box(b, x, yT(x) + 7.76, yT(x) + 7.84, Z - 1.7, .22, .6, 13); }
    // tehlike şeritleri
    for (const dir of [1, -1]) { const x0 = dir * (T.halfGap(c.s) + 1) / cs, x1 = dir * ((dir > 0 ? oE : oW) - .4) / cs, m = 6; for (let i = 0; i < m; i++) M.extra(.1, .1, .08).col(.9, .9, .9).mat(.7, 0, -.5).face(b, x0 + (x1 - x0) * (i + .5) / m, top - .28 - .2, -dir * (Z + .30), abs(x1 - x0) / m, .42, dir, misc.R.hazard); }
    S.extra(); clearSign(c, b, top - .55, Z + .32);
  }
  // ───── köprü levhası portalı
  function gantry(g) {
    const b = at(g.s, 0), dir = g.dir, o = T.outer(g.s, dir), hg = T.halfGap(g.s), xi = dir * (hg - .38), xo = dir * (o + 1.25), full = !!g.exit, avail = o - hg - .6, W0 = full ? min(12.4, avail) : min(6.4, avail * .62), H = full ? W0 / 4 : W0 / 2, y0 = 5.75, bk = T.isBridge(g.s) ? -.1 : min(0, gY(g.s, xo) - b.y); const ty = y0 + H * .5 + .35, z = dir * .55;
    S.extra(.03, .025, .018).col(.42, .44, .46).mat(.42, .75, 0); S.box(b, xo, bk - .3, ty + .75, z, .34, .34, 11); if (full) S.box(b, xi, 0, ty + .75, z, .30, .30, 11);
    const xs = full ? xi : dir * (o - W0 - 1.2), L = xo - xs; for (const yy of [ty - .55, ty + .6]) for (const zz of [-.28, .28]) S.beam(b, xs, yy, z + zz, xo, yy, z + zz, .11); const m = max(3, Math.round(abs(L) / 1.5)); for (let i = 0; i < m; i++) { const x0 = xs + L * i / m, x1 = xs + L * (i + 1) / m; for (const zz of [-.28, .28]) S.beam(b, x0, i % 2 ? ty - .55 : ty + .6, z + zz, x1, i % 2 ? ty + .6 : ty - .55, z + zz, .06); S.beam(b, x0, ty - .55, z - .28, x0, ty + .6, z + .28, .05); }
    const cx = dir * (full ? hg + .3 + (o - hg) / 2 : o - W0 / 2 - 1), zf = z - dir * .42; S.col(.2, .21, .22).mat(.5, .6, 0).box(b, cx, y0, y0 + H, zf + dir * .05, W0, .06, 15); S.extra();
    let t = null; Gn.reset(); Gn.extra(.10, .11, .12).col(1, 1, 1).mat(.55, 0, .62).face(b, cx, y0 + H / 2, zf - dir * .02, W0, H, dir, full ? [0, 0, 1, 1] : [0, 0, .5, 1]);
    for (let i = 0; i < (full ? 4 : 2); i++) { const x = cx + (i - (full ? 1.5 : .5)) * W0 / (full ? 4 : 2); S.col(.15, .15, .16).mat(.5, .5, 0).beam(b, x, y0 - .05, zf, x, y0 - .12, zf - dir * 1, .05); S.col(.95, .97, 1).mat(.5, 0, 3).box(b, x, y0 - .12, y0 - .07, zf - dir * 1.02, .7, .12, 15); }
    t = gantryTexture(g, aniso); const mt = structMaterial(ctx, TB, { map: t }), me = new THREE.Mesh(Gn.geom(), mt); me.userData.own = () => { t.dispose(); mt.dispose(); }; return me;
  }
  // ───── küçük levhalar, kameralar, VMS
  function small(o) {
    const dir = o.dir, ot = T.outer(o.s, dir), b = at(o.s, 0), x = dir * (ot + .75), z = -dir * .06; const br = T.isBridge(o.s); if (T.isTunnel(o.s) || (br && o.t !== 'km' && o.t.slice(0, 3) !== 'lim')) return; M.extra(.04, .04, .04).col(1, 1, 1);
    if (o.t.startsWith('km')) { post(b, x, 0, 2.5); S.col(.3, .3, .3).mat(.5, .6).box(b, x, 1.95, 2.52, z * .4, 1, .03, 15); M.mat(.6, 0, -1.6).face(b, x, 2.23, z, 1, .56, dir, misc.R[o.t]); }
    else if (o.t.startsWith('lim')) { post(b, x, 0, 3.6); M.mat(.6, 0, -1.6).face(b, x, 3.1, z, 1.15, 1.15, dir, misc.R[o.t]); S.col(.3, .3, .3).mat(.5, .6).box(b, x, 2.72, 3.48, -z * .3, .76, .03, 15); }
    else if (o.t === 'exit') { post(b, x - .7, 0, 3.8, .12); post(b, x + .7, 0, 3.8, .12); M.mat(.6, 0, .35).face(b, x, 3.05, z * 2, 2.5, 1.8, dir, misc.R.exit); S.col(.3, .3, .3).mat(.5, .6).box(b, x, 2.12, 3.98, 0, 2.54, .05, 15); for (let i = 1; i < 7; i++) { const q = at(o.s - dir * i * 9, 0), xx = dir * (ot + .45); if (i > 2) continue; post(q, xx, 0, 2.05); M.mat(.6, 0, -1.8).face(q, xx, 1.45, z, 1, 1, dir, misc.R.chev); }
      for (let i = 0; i < 7; i++) { const s = o.s - dir * (4 + i * 6), q = at(s, 0), xx = dir * (T.outer(s, dir) - .55); S.col(.75, .16, .02).mat(.7, 0, -.5).cyl(q, xx, 0, 0, .8, .055, .045, 6); S.col(1, 1, 1).mat(.5, 0, -2).cyl(q, xx, 0, .5, .66, .058, .056, 6); } }
    else if (o.t === 'radar') { post(b, x, 0, 3.5, .1); M.mat(.6, 0, -1.6).face(b, x, 2.75, z, 1.9, 1.2, dir, misc.R.radar); S.col(.3, .3, .3).mat(.5, .6).box(b, x, 2.12, 3.38, 0, 1.94, .04, 15); }
    else if (o.t === 'cam') { S.extra(.03, .025, .02).col(.42, .43, .45).mat(.5, .6).cyl(b, x, 0, -.2, 6.4, .11, .08, 8); S.beam(b, x, 6.3, 0, x - dir * 4.2, 6.5, 0, .1); for (const k of [1.2, 3.9]) { S.col(.8, .8, .78).mat(.5).box(b, x - dir * k, 5.95, 6.32, -dir * .1, .3, .62, 15); S.col(.01, .01, .012).mat(.1).box(b, x - dir * k, 6.02, 6.25, -dir * .42, .2, .03, 15); S.col(1, .06, .04).mat(.5, 0, 7).box(b, x - dir * k - .2, 6.08, 6.14, -dir * .42, .07, .05, 15); } S.col(.55, .56, .5).mat(.6).box(b, x, 0, 1.3, dir * .5, .7, .5, 15); S.extra(); }
    else if (o.t === 'vms') { const y = 6.1, w = min(7.4, (ot - T.halfGap(o.s)) * .62), h = w / 8 * 1.12, cx = dir * (ot - w / 2 - .8), xo = dir * (ot + 1.2); S.extra(.03, .025, .02).col(.42, .44, .46).mat(.42, .75).box(b, xo, -.2, y + h + .5, dir * .6, .42, .42, 11); for (const yy of [y + .15, y + h * .85]) S.beam(b, xo, yy, dir * .6, cx - dir * w * .4, yy, dir * .6, .2); S.col(.02, .02, .022).mat(.6).box(b, cx, y - .15, y + h + .15, 0, w + .4, .5, 15); M.extra().col(1, 1, 1).mat(.7, 0, 3.4).face(b, cx, y + h / 2, -dir * .27, w, h, dir, misc.R['vms' + o.n]); for (const k of [-1, 1]) S.col(1, .55, .05).mat(.5, 0, 5).box(b, cx + k * (w / 2 + .02), y + h - .05, y + h + .1, -dir * .27, .16, .06, 15); S.extra(); }
  }
  // ───── metrobüs durağı (orta peron), 5 m'lik modüller yolu izler
  function station(st, idx) {
    let [s0, name, len] = st; if (s0 > 97640 && s0 < 101100) s0 = 101105 + len / 2; const n = Math.round(len / 5), a = s0 - n * 2.5, r = rng(idx * 31 + 5), hw = min(1.95, T.halfGap(s0) - 3.55), R0 = misc.R['st' + idx], glow = [.55, .60, .64];
    let link = null; for (const c of plan.decks) if (abs(c.s - s0) < len / 2 + 75 && c.kind < 2 && (!link || abs(c.s - s0) < abs(link.s - s0))) link = c;
    for (let i = 0; i < n; i++) {
      const s = a + i * 5 + 2.5, b = at(s, 0), end = i === 0 || i === n - 1; if (T.isTunnel(s)) continue; S.extra(...glow.map(v => v * .75), .6); S.col(.30, .30, .31).mat(.55).box(b, 0, .3, .34, 0, hw * 2, 5.02, 2); S.col(...CON).mat(.85).box(b, 0, 0, .34, 0, hw * 2, 5.02, end ? 9 : 1); S.col(.85, .62, .06).mat(.7); for (const k of [-1, 1]) S.box(b, k * (hw - .22), .34, .35, 0, .3, 5.02, 2);
      if (link && abs(s - link.s) < link.w / 2 + 3) continue;
      // saçak: kelebek kesit
      S.col(.55, .57, .60).mat(.35, .5); const w2 = hw + .75; for (const k of [-1, 1]) { const ny = .985, nx = -k * .17; S.q(S.f(b, 0, 3.55, -2.51, nx, ny, 0, 0, 0), S.f(b, 0, 3.55, 2.51, nx, ny, 0, 5, 0), S.f(b, k * w2, 4.0, 2.51, nx, ny, 0, 5, 2), S.f(b, k * w2, 4.0, -2.51, nx, ny, 0, 0, 2)); S.q(S.f(b, 0, 3.42, -2.51, -nx, -ny, 0, 0, 0), S.f(b, 0, 3.42, 2.51, -nx, -ny, 0, 5, 0), S.f(b, k * w2, 3.87, 2.51, -nx, -ny, 0, 5, 2), S.f(b, k * w2, 3.87, -2.51, -nx, -ny, 0, 0, 2)); S.col(.75, .04, .08).mat(.4, 0, .35).box(b, k * w2, 3.80, 4.06, 0, .06, 5.02, 1); S.col(.55, .57, .60).mat(.35, .5); S.col(.92, .97, 1).mat(.5, 0, 4.2).box(b, k * .8, 3.44, 3.50, 0, .16, 4.2, 13); S.col(.55, .57, .60).mat(.35, .5); }
      if (i % 2 === 0) { S.col(.5, .52, .54).mat(.35, .7).cyl(b, 0, -2.3, .34, 3.5, .13, .13, 8); }
      if (i % 4 === 1) { for (const k of [-1, 1]) M.extra().col(1, 1, 1).mat(.5, 0, .95).sideFace(b, k * (hw * .55 + .03), 2.86, 0, 3.6, .45, k, R0); S.col(.1, .1, .11).mat(.5).box(b, 0, 2.62, 3.1, 0, hw * 1.1, 3.64, 14); }
      const m = i % 5; if (m === 0 || m === 3) for (const k of [-1, 1]) { Al.extra(.10, .11, .12).col(.5, .62, .66).mat(.08, 0, 0); Al.q(Al.f(b, k * (hw - .5), .4, -2.4, k, 0, 0, 0, 0), Al.f(b, k * (hw - .5), .4, 2.4, k, 0, 0, 5, 0), Al.f(b, k * (hw - .5), 2.2, 2.4, k, 0, 0, 5, 2), Al.f(b, k * (hw - .5), 2.2, -2.4, k, 0, 0, 0, 2)); S.col(.5, .52, .54).mat(.35, .7); S.beam(b, k * (hw - .5), 2.22, -2.4, k * (hw - .5), 2.22, 2.4, .06); for (const z of [-2.4, 2.4]) S.beam(b, k * (hw - .5), .34, z, k * (hw - .5), 2.22, z, .06); }
      if (m === 2) { const q = ads.R[(idx * 5 + i) % ADS.length], q2 = [q[0], q[1], q[0] + (q[2] - q[0]) * .62, q[3]]; S.col(.08, .08, .09).mat(.4).box(b, 0, .34, 2.35, 0, .22, 2.7, 15); for (const k of [-1, 1]) D.extra().col(1, 1, 1).mat(.4, 0, 1.0).sideFace(b, k * .125, 1.45, 0, 2.5, 1.5, k, q2); }
      if (m === 4) { S.col(.35, .22, .12).mat(.6).box(b, 0, .78, .84, 0, .5, 2.6, 15); S.col(.3, .3, .3).mat(.5, .6).box(b, 0, .34, .78, -.9, .4, .08, 9); S.box(b, 0, .34, .78, .9, .4, .08, 9); }
      for (let k = 0, q = r() * 3.4 | 0; k < q; k++) person(b, (r() < .5 ? -1 : 1) * (hw - .75 + r() * .2), .34, (r() - .5) * 4.4, r);
    }
    // turnike kulübesi, totem, rampalar
    for (const e of [-1, 1]) { const b = at(s0 + e * (n * 2.5 + 2), 0); S.extra(...glow.map(v => v * .5), .8); const h = .34; S.col(...CON).mat(.85).box(b, 0, 0, h, 0, hw * 2, 4, 15); for (let k = -1; k <= 1; k++) { S.col(.6, .62, .64).mat(.3, .8).box(b, k * hw * .55, h, h + 1.05, 0, .22, 1.3, 15); S.col(.1, 1, .3).mat(.5, 0, 2.4).box(b, k * hw * .55, h + 1.05, h + 1.08, .3 * e, .14, .2, 15); } S.col(.12, .13, .15).mat(.5).box(b, 0, 2.7, 3.0, 0, hw * 2, 4, 15); for (const k of [-1, 1]) S.col(.4, .42, .44).mat(.4, .7).beam(b, k * (hw - .1), h, e * 1.8, k * (hw - .1), 2.7, e * 1.8, .1); const t = at(s0 + e * (n * 2.5 + 6.5), 0); S.col(.1, .1, .11).mat(.4).box(t, 0, 0, 5.4, 0, 1.15, .28, 11); M.extra().col(1, 1, 1).mat(.4, 0, 1.0); for (const k of [-1, 1]) { M.face(t, 0, 4.75, k * .15, 1.05, 1.05, -k, misc.R.mb); } S.extra(); S.col(...CON).mat(.85); S.extra(); }
    if (link) { const b = at(link.s, 0, 0), y = clearY(link, at(link.s, 0, link.a)) + (link.kind ? 7.15 : 6.5), dz = s0 > link.s ? 1 : -1; const nst = Math.ceil((y - .34) / .34) * .52; S.extra(.16, .17, .18); stairs(b, 0, .34, y, dz * (link.w / 2 + nst + .2), -dz, min(2.4, hw * 1.5)); S.extra(); }
  }
  function person(b, x, y, z, r) {
    const c = [[.05, .06, .1], [.12, .03, .03], [.03, .03, .035], [.16, .14, .1], [.05, .09, .06], [.2, .2, .22]][r() * 6 | 0], h = .93 + r() * .14, a = r() * 6.3, X = Math.cos(a), Z = Math.sin(a), H = v => y + v * h; S.col(.02, .024, .036).mat(.95);
    for (const k of [-1, 1]) { S.cyl(b, x + X * k * .085, z + Z * k * .085, H(.04), H(.84), .055, .085, 5); S.beam(b, x + X * k * .085 + Z * .06, H(.04), z + Z * k * .085 - X * .06, x + X * k * .085 - Z * .14, H(.04), z + Z * k * .085 + X * .14, .08); }
    S.col(...c); for (const k of [-.075, .075]) { S.cyl(b, x + X * k, z + Z * k, H(.78), H(1.36), .125, .135, 6); S.cyl(b, x + X * k, z + Z * k, H(1.36), H(1.47), .135, .045, 6); } for (const k of [-1, 1]) S.beam(b, x + X * k * .235, H(1.40), z + Z * k * .235, x + X * k * .25 - Z * .05, H(.82), z + Z * k * .25 + X * .05, .085);
    S.col(.30, .19, .13).mat(.7).cyl(b, x, z, H(1.44), H(1.58), .05, .085, 6); S.cyl(b, x, z, H(1.58), H(1.66), .085, .092, 6); S.col(.025, .018, .014); S.cyl(b, x, z, H(1.65), H(1.72), .098, .085, 6); S.cyl(b, x, z, H(1.72), H(1.77), .085, .02, 6);
  }
  // ───── reklam panosu: gerçek binalarla çakışmayan yerlerde
  const bw = {}; function clearOf(s, d, rad) { T.pos(s, d, bw); const px = bw.x, pz = bw.z, c0 = Math.floor(s / CH); for (let c = c0 - 1; c <= c0 + 1; c++) { const L = W.bld[c]; if (!L) continue; const ox = T.X[min(T.n - 1, c * 25)], oz = T.Z[min(T.n - 1, c * 25)]; for (const e of L) { const f = e[2]; if (abs(f[0] / 10 + ox - px) > 90 || abs(f[1] / 10 + oz - pz) > 90) continue; let ins = false; for (let i = 0, m = f.length, j = m - 2; i < m; j = i, i += 2) { const ax = f[j] / 10 + ox - px, az = f[j + 1] / 10 + oz - pz, qx = f[i] / 10 + ox - px, qz = f[i + 1] / 10 + oz - pz, ux = qx - ax, uz = qz - az, t = clamp(-(ax * ux + az * uz) / (ux * ux + uz * uz + 1e-6), 0, 1); if (hyp(ax + ux * t, az + uz * t) < rad) return false; if ((az > 0) !== (qz > 0) && 0 < ax + (qx - ax) * (-az) / (qz - az)) ins = !ins; } if (ins) return false; } } return true; }
  function billboard(s, dir, id) { // id: [ön, arka]
    const o = T.outer(s, dir), d = dir * (o + 7.6), b = at(s, d, -.2), g = gY(s, d) - b.y, y = 8.2, w = 11.4, h = 3.8, z = 0, q = ads.R[id[0]], q2 = ads.R[id[1]]; S.extra(.03, .025, .02).col(.25, .26, .28).mat(.5, .6).cyl(b, 0, z + dir * .5, g - .5, y + h * .5, .42, .36, 10); S.box(b, 0, g - .5, g + .4, z + dir * .5, 1.6, 1.6, 11); S.col(.08, .085, .09).mat(.6).box(b, 0, y - .1, y + h + .1, z + dir * .3, w + .3, .5, 15); S.box(b, 0, y - .5, y - .42, z - dir * .8, w, .9, 15);
    D.extra(.1, .1, .1).col(1, 1, 1).mat(.6, 0, 1.0).face(b, 0, y + h / 2, z + dir * .03, w, h, dir, q); D.face(b, 0, y + h / 2, z + dir * .57, w, h, -dir, q2); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * w / 4; S.col(.2, .2, .2).mat(.5, .5).beam(b, x, y - .2, z, x, y - .3, z - dir * 1.3, .06); S.col(1, .97, .9).mat(.5, 0, 5).box(b, x, y - .32, y - .22, z - dir * 1.35, .5, .16, 15); } S.extra();
  }
  // ───── viyadük / köprü gövdesi
  function bridgeParts(n, s0, s1) {
    const isB = r => r.mBr, named = s => inB(s, N.bosphorus) || inB(s, N.halic), dep = 1.7; S.extra(); let any = false; for (let j = 0; j < n - 1; j++) if (R[j].mBr) any = true; if (!any) return;
    for (const [dO, sg] of [[r => r.oE, 1], [r => -r.oW, -1]]) sweep(S, n, isB, dO, sg, [...PAR, [1.15, 0, 1.15, -.5, 1, 0, CON, [.86, 0, 0]], [.3, .02, 1.15, .02, 0, 1], [1.15, -.5, .1, -.9, .35, -.93, CON2, [.9, 0, 0]], [.1, -.9, -1.1, -dep, .55, -.83]]);
    S.col(.2, .195, .185).mat(.92); let a = -1, b = -1, al = false; for (let j = 0; j < n; j++) { const on = j < n - 1 && isB(R[j]); if (!on && !al) continue; const r = R[j], X = -r.oW + 1.1, Y = r.oE - 1.1, A = S.v(r.x + r.nx * X, r.y - dep, r.z + r.nz * X, 0, -1, 0, 0, r.s % 720, .02), B = S.v(r.x + r.nx * Y, r.y - dep, r.z + r.nz * Y, 0, -1, 0, (Y - X), r.s % 720, .02); if (al) S.q(a, A, B, b); a = A; b = B; al = on; }
    for (let j = 0; j < n - 1; j++) if (isB(R[j])) { const s = R[j].s; for (const [d, sg] of [[R[j].oE, 1], [-R[j].oW, -1]]) { const q = at(s, d + sg * .18); S.col(...STEEL).mat(.4, .8).box(q, 0, .84, 1.1, 0, .06, .06, 9); } }
    for (let s = Math.ceil(s0 / 32) * 32; s < s1; s += 32) if (T.isBridge(s) && T.isBridge(s - 8) && T.isBridge(s + 8) && !named(s)) { const q = at(s, 0); for (const sd of [1, -1]) { const oo = T.outer(s, sd), c = sd * (T.halfGap(s) + oo) / 2, g = gY(s, c) - q.y; if (g > -dep - 1) continue; S.col(...CON).mat(.9); S.box(q, c, -dep - 1.3, -dep, 0, (oo - T.halfGap(s)) * .82, 1.7, 13); for (const k of [-1, 1]) S.cyl(q, c + k * 3, 0, g - 1, -dep - 1.2, .75, .7, 12); } }
    for (let j = 1; j < n; j++) { const p = R[j - 1], r = R[j]; if (j === n - 1 && !r.br && !p.mBr) continue; const start = j < n - 1 && !p.mBr && R[j].mBr, end = j < n - 1 && p.mBr && !R[j].mBr; if (!start && !end) continue; const q = at(r.s, 0), e = start ? 1 : -1; for (const sd of [1, -1]) { const w = (sd > 0 ? r.oE : r.oW) + 6, g = min(gY(r.s + e * 6, sd * w * .5), gY(r.s + e * 6, sd * w)) - q.y; if (g > -1) continue; S.col(...CON2).mat(.93).box(q, sd * w / 2, g - 1, -.12, -e * .4, w, .8, 15); } }
  }
  // ───── tünel / alt geçit kutusu
  function tunnelParts(n) {
    const isT = r => r.mTu; if (!R.slice(0, n - 1).some(isT)) return;
    const H = 6.2, wl = [.55, .54, .50], wp = [[0, 0, 0, 1.1, -1, 0, [.16, .16, .165], [.8, 0, 0]], [-.01, 1.1, -.01, 1.3, -1, 0, [.8, .5, .05], [.6, 0, .3]], [0, 1.3, 0, 4.2, -1, 0, wl, [.4, 0, 0]], [0, 4.2, 0, H, -1, 0, [.18, .18, .18], [.9, 0, 0]], [.5, -.3, .5, H + 1.2, 1, 0, CON2, [.92, 0, 0]], [-.0, H + 1.2, .5, H + 1.2, 0, 1]];
    S.extra(.62, .57, .48, 0); const cut = wp.slice(0, 4); sweep(S, n, isT, r => r.oE + .05, 1, cut); sweep(S, n, isT, r => -r.oW - .05, -1, cut); S.extra(.40, .37, .31, 0); sweep(S, n, isT, r => r.hg, 1, NJ); sweep(S, n, isT, r => -r.hg, -1, NJ); for (let j = 0; j < n - 1; j++) if (isT(R[j])) { const q = at(R[j].s + 2.5, 0); S.col(.42, .41, .38).mat(.8); for (const d of R[j].hg > 2 ? [R[j].hg - .1, -R[j].hg + .1] : [0]) { S.box(q, d, 0, H, 0, .5, .8, 9); S.box(q, d, H - .5, H, 0, .7, 5.02, 15); } }
    S.extra(.12, .11, .09, 0); S.col(.13, .13, .13).mat(.95); const slab = (y, ny, ew) => { let a = -1, b = -1, al = false; for (let j = 0; j < n; j++) { const on = j < n - 1 && R[j].mTu; if (!on && !al) continue; const r = R[j], X = -r.oW - ew, Y = r.oE + ew, A = S.v(r.x + r.nx * X, r.y + y, r.z + r.nz * X, 0, ny, 0, 0, r.s, 0), B = S.v(r.x + r.nx * Y, r.y + y, r.z + r.nz * Y, 0, ny, 0, Y - X, r.s, 0); if (al) S.q(a, A, B, b); a = A; b = B; al = on; } }; slab(H, -1, .1); S.extra(); S.col(.05, .06, .035); slab(H + 1.0, 1, .5); sweep(S, n, isT, r => r.oE + .05, 1, wp.slice(4)); sweep(S, n, isT, r => -r.oW - .05, -1, wp.slice(4));
    for (let j = 0; j < n - 1; j++) if (R[j].mTu) { const r = R[j], q = at(r.s + 2.5, 0); for (const sd of [1, -1]) { const o = sd > 0 ? r.oE : r.oW; for (const f of [.28, .72]) { S.col(1, .90, .72).mat(.5, 0, 6.5).box(q, sd * (r.hg + (o - r.hg) * f), H - .22, H - .1, 0, .35, 2.4, 13); } if (j % 4 === 0) { S.col(.1, .9, .3).mat(.5, 0, 1.6).box(q, sd * (o - .02), 2.5, 2.85, 0, .06, .7, 1); } } if (r.mBus) S.col(1, .9, .72).mat(.5, 0, 5).box(q, 0, H - .2, H - .1, 0, .3, 2, 13);
      const st = !(j ? R[j - 1].mTu : T.isTunnel(r.s - 6)), en = !(j < n - 2 ? R[j + 1].mTu : T.isTunnel(R[j + 1].s + 6)); if (st || en) for (const [f, s] of [[st, r.s], [en, R[j + 1].s]]) if (f) { const b = at(s, 0), k = f === st && s === r.s ? 1 : -1, w = r.oE + r.oW + 3, cx = (r.oE - r.oW) / 2; S.extra(.05, .045, .03).col(...CON).mat(.86).box(b, cx, H - .3, H + 1.9, -k * .3, w, .7, 15); for (const x of [r.oE + .75, -r.oW - .75]) S.box(b, x, -.5, H + 1.9, -k * .3, 1.4, .7, 15); for (const dir of [1, -1]) { const o = dir > 0 ? r.oE : r.oW; if (dir === k) { for (let i = 0; i < 5; i++) M.extra(.1, .1, .08).col(.9, .9, .9).mat(.7, 0, -.5).face(b, dir * (r.hg + .4 + (o - r.hg - .8) * (i + .5) / 5), H - .05, -k * .68, (o - r.hg - .8) / 5, .46, dir, misc.R.hazard); M.mat(.6, 0, .4).face(b, dir * (r.hg + o) / 2, H + 1, -k * .68, 1.2, 1.2, dir, misc.R.clear); } } S.extra(); } }
  }
  // ───── orta refüj bitkileri
  const bushG = [0, 1].map(v => { // örneklenen çalı: küçük yaprak dörtgenleri + koyu çekirdek
    const B = new Builder(2600, () => 0), r = rng(501 + v), b = { x: 0, y: 0, z: 0, ax: 1, az: 0, cx: 0, cz: 1, s: 0, d: 0, h: 0, dx: 1, sx: 0, dz: 0, sz: 1 }; B.mat(.97); for (let i = 0; i < 420; i++) { const a = r() * 6.283, e = r() ** 1.1, cr = Math.sqrt(1 - e * e * .92), k = .82 + .22 * Math.sin(a * 3 + v) * cr + r() * .14, px = Math.cos(a) * cr * k, pz = Math.sin(a) * cr * k, sh = (.3 + .8 * e) * (.45 + r() * .9), t = .055 + r() * .06, c = r() * 6.283, ux = Math.cos(c), uz = Math.sin(c), uy = r() - .5, vx = -uz * .7, vz = ux * .7; B.col(.060 * sh, .082 * sh, .030 * sh).extra(.7 * e + .3, .55 * e + .23, .35 * e + .15); const nx = Math.cos(a) * cr, nz = Math.sin(a) * cr, V = (p, q) => B.f(b, px + (ux * p + vx * q) * t, e * k + (uy * p + .7 * q) * t, pz + (uz * p + vz * q) * t, nx, e + .35, nz, p, q); B.q(V(-1, -.5), V(1, -.6), V(.7, .9), V(-.6, 1)); }
    B.extra(.3, .24, .15).col(.016, .023, .009); B.cyl(b, 0, 0, -.1, .4, .74, .68, 9); B.extra(.4, .32, .2).cyl(b, 0, 0, .4, .78, .68, .15, 9); const g = B.geom(); g.userData.shared = true; return g; });

  // ───── parça kurulumu
  const bySt = new Map(); W.stations.forEach((s, i) => { const c = Math.floor((s[0] > 97640 && s[0] < 101100 ? 101105 + s[2] / 2 : s[0]) / CH); (bySt.get(c) || bySt.set(c, []).get(c)).push([s, i]); });
  const nearSt = (s, p) => W.stations.some(q => abs(q[0] - s) < q[2] / 2 + p);
  function build(ci, s0, s1) {
    T.frame(s0, fr); O = { x: fr.x, y: fr.y, z: fr.z }; const G = new THREE.Group(); G.position.set(O.x, O.y, O.z); setLamps(s0, s1); for (const B of [S, M, D, Al]) B.reset();
    const n = rows(s0, s1), decks = near(s0, s1, 90), r = rng(ci * 97 + 13); for (let j = 0; j < n; j++) { const s = min(R[j].s + 1, s1 - .5); R[j].ek = [edgeType(s, 1), edgeType(s, -1)]; }
    // refüj bariyerleri
    const open = q => !q.mTu; sweep(S, n, open, q => q.hg, 1, NJ, 1); sweep(S, n, open, q => -q.hg, -1, NJ, 1);
    for (let j = 0; j < n - 1; j++) if (R[j].mHg <= 2.05 && !R[j].mTu && !R[j].mBus) { const p = R[j], q = R[j + 1]; if (p.mHg < .35) continue; S.col(.15, .145, .13).mat(.92); const V = (e, d) => S.v(e.x + e.nx * d, e.y + .8, e.z + e.nz * d, 0, 1, 0, e.s % 720, d, Lf(e.s, d, .8, 0, 0, 1)); S.q(V(p, -p.hg), V(p, p.hg), V(q, q.hg), V(q, -q.hg)); }
    // dış bariyerler
    for (const side of [1, -1]) { const k = side > 0 ? 0 : 1, dO = side > 0 ? q => q.oE : q => -q.oW, gr = q => !q.mTu && !q.mBr, isG = q => gr(q) && (q.ek[k] === 0 || q.ek[k] === 3); sweep(S, n, isG, dO, side, WB); sweep(S, n, q => gr(q) && q.ek[k] === 1, dO, side, NJ); for (let v = 0; v < 4; v++) sweep(S, n, q => gr(q) && q.ek[k] === 2 && (Math.floor(q.s / 300 + .001) * 5 + side + 8) % 4 === v, dO, side, wallP[v]);
      Al.extra(.03, .025, .015).col(.42, .45, .47).mat(1, .3, 0); sweep(Al, n, q => gr(q) && q.ek[k] === 3, dO, side, [[.55, 0, .55, 2.3, -1, 0]]); Al.extra();
      for (let s = Math.ceil(s0 / 4) * 4; s < s1; s += 4) { if (T.isTunnel(s) || T.isBridge(s)) continue; const t = edgeType(s, side), b = (t === 1) ? null : at(s, side * T.outer(s, side)); if (!b) continue; if (t !== 2) { S.col(...STEEL).mat(.45, .8, 0).box(b, side * .07, -.3, .76, 0, .1, .12, 11); if (s % 12 === 0) { S.col(...(1 ? [1, 1, 1] : [1, .7, .1])).mat(.4, 0, -4).box(b, -side * .07, .80, .88, 0, .06, .02, 8); } if (t === 3) S.col(...STEEL).mat(.45, .7, 0).box(b, side * .56, -.3, 2.36, 0, .06, .06, 9); } else S.col(.20, .205, .21).mat(.5, .6, 0).box(b, 0, -.4, 3.62, 0, .24, .20, 11); }
    }
    // refüj üstü reflektörler, metrobüs çiti
    for (let s = Math.ceil(s0 / 12) * 12; s < s1; s += 12) if (!T.isTunnel(s)) { const h = T.halfGap(s), b = at(s, 0); for (const d of [h, -h]) S.col(1, .62, .08).mat(.4, 0, -4).box(b, d, .92, 1.02, 0, .10, .03, 9); }
    if (hasBus((s0 + s1) / 2)) { const fz = q => q.mBus && !q.mTu && nearSt(q.s, 90); Al.extra(.04, .04, .035).col(.40, .42, .44).mat(1, .3, 0); for (const sg of [1, -1]) sweep(Al, n, fz, q => sg * q.hg, sg, [[0, .9, 0, 2.2, 1, 0]]); for (let s = Math.ceil(s0 / 4) * 4; s < s1; s += 4) if (nearSt(s, 90) && hasBus(s) && !T.isTunnel(s)) { const h = T.halfGap(s), b = at(s, 0); S.col(...STEEL).mat(.45, .7, 0); for (const d of [h, -h]) S.box(b, d, .88, 2.24, 0, .06, .06, 9); } Al.extra(); }
    // bitki
    const bu = [[], []]; for (let s = Math.ceil(s0 / 2.2) * 2.2; s < s1; s += 2.2) { const h = T.halfGap(s); if (h < 2.05 || hasBus(s) || T.isBridge(s) || T.isTunnel(s) || r() < .18) continue; const w = h - 1.15, b = at(s, (r() - .5) * 2 * max(0, w - .5)), q = .6 + r() * .55, y = q * (.8 + r() * .6), a = r() * 6.283, c = Math.cos(a) * q, d = Math.sin(a) * q; bu[r() * 2 | 0].push(new THREE.Matrix4().set(c, 0, d, b.x, 0, y, 0, b.y + .08, -d, 0, c, b.z, 0, 0, 0, 1)); }
    bu.forEach((L, v) => { if (!L.length) return; const im = new THREE.InstancedMesh(bushG[v], matS, L.length); L.forEach((q, i) => im.setMatrixAt(i, q)); im.computeBoundingSphere(); im.userData.noSh = true; G.add(im); });
    bridgeParts(n, s0, s1); tunnelParts(n);
    for (const c of decks) if (c.s >= s0 && c.s < s1) c.kind ? overpass(c) : footbridge(c);
    for (const [s, i] of bySt.get(ci) || []) station(s, i);
    for (const g of plan.sites.get(ci) || []) { const m = gantry(g); m.matrixAutoUpdate = false; G.add(m); }
    for (const o of plan.small.get(ci) || []) small(o);
    // reklam panoları
    if (s0 > 12000) for (const dir of [1, -1]) { if (r() > (s0 > 50000 ? .62 : .25)) continue; for (let k = 0; k < 4; k++) { const s = s0 + 20 + r() * (s1 - s0 - 40); if (T.isBridge(s) || T.isTunnel(s) || decks.some(c => abs(c.s - s) < 45 + c.hs) || plan.gantryS[dir].some(u => abs(u - s) < 60) || !clearOf(s, dir * (T.outer(s, dir) + 7.6), 6.6)) continue; billboard(s, dir, pickAd(ci, dir, s, ADS.length)); break; } }
    // lambalar
    const mD = [], mS = []; for (let k = Math.ceil((s0 - 20) / 40); k * 40 + 20 < s1; k++) { const s = k * 40 + 20; if (!lampOn(s)) continue; const I = (d, flip) => { const b = at(s, d); mtx.set(b.ax * flip, 0, b.cx * flip, b.x, 0, 1, 0, b.y, b.az * flip, 0, b.cz * flip, b.z, 0, 0, 0, 1); return mtx.clone(); }; if (outerLamps(s)) { mS.push(I(T.outer(s, 1) + .7, -1), I(-T.outer(s, -1) - .7, 1)); } else mD.push(I(0, 1)); }
    const rg = new THREE.Mesh(roadGeom(n, s0, decks, plan.gores[1], plan.gores[-1]), matRoad); rg.layers.set(1); G.add(rg);
    for (const [B, m] of [[S, matS], [M, matMisc], [D, matAds], [Al, matAl]]) { const g = B.geom(); if (g) { const me = new THREE.Mesh(g, m); if (B === Al) me.renderOrder = 2; G.add(me); } }
    for (const [L, g] of [[mD, lampGeoD], [mS, lampGeoS]]) if (L.length) { const im = new THREE.InstancedMesh(g, matS, L.length); L.forEach((q, i) => im.setMatrixAt(i, q)); im.computeBoundingSphere(); G.add(im); }
    G.traverse(o => { if (o !== G) { o.matrixAutoUpdate = false; } }); return G;
  }
  const dispose = (i, o) => o.traverse(m => { m.userData.own?.(); if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); });
  const chunks = new ChunkStreamer(ctx, { size: CH, ahead: 1700, behind: 400, budget: 1, build, dispose });

  // ───── lamba ışıltıları: ufka kadar inci dizisi (sis içinde seçilir)
  const glowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: glowTexture() }, uH: { value: 720 }, uFogDensity: ctx.uniforms.uFogDensity, uRain: ctx.uniforms.uRain, uLamps: ctx.uniforms.uLamps },
    vertexShader: `attribute vec4 aC;varying vec3 vC;uniform float uH,uFogDensity,uRain,uLamps;void main(){vec4 m=modelViewMatrix*vec4(position,1.);float d=length(m.xyz);gl_Position=projectionMatrix*m;float px=aC.w*uH*projectionMatrix[1][1]*.5/max(d,1.);gl_PointSize=clamp(px,2.2,uH*.16);float f=exp(-pow(d*uFogDensity*.55,2.));vC=aC.rgb*f*(1.+uRain*.5)*min(1.,.35+px/6.)*smoothstep(4.,16.,d)*uLamps;if(uLamps<.01)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `uniform sampler2D uT;varying vec3 vC;void main(){float a=texture2D(uT,gl_PointCoord).a;gl_FragColor=vec4(vC*a,1.);}` });
  const glow = new ChunkStreamer(ctx, { size: 1000, ahead: 5200, behind: 1000, budget: 1, build(i, s0, s1) {
    T.frame(s0, fr); const o = { x: fr.x, y: fr.y, z: fr.z }, p = [], c = [], q = {}, put = (s, d, y, R, G, B, w) => { T.pos(s, d, q); p.push(q.x - o.x, q.y - o.y + y, q.z - o.z); c.push(R, G, B, w); };
    for (let k = Math.ceil((s0 - 20) / 40); k * 40 + 20 < s1; k++) { const s = k * 40 + 20; if (!lampOn(s)) continue; put(s, lampHead(s, 1), 10.5, 1.5, 1.12, .66, 3.2); put(s, -lampHead(s, -1), 10.5, 1.5, 1.12, .66, 3.2); }
    for (const [s, sd] of W.cams) if (s >= s0 && s < s1) put(s, sd * (T.outer(s, sd) - 1.5), 6.1, 1.6, .06, .04, 1.1);
    if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4)); const m = new THREE.Points(g, glowMat); m.position.set(o.x, o.y, o.z); m.renderOrder = 5; return m;
  } });
  const size = new THREE.Vector2();
  return {
    lampLight, lampHead, lampOn, hasBus, plan, limit: plan.limit, streamers: [chunks, glow], materials: { road: matRoad, struct: matS, misc: matMisc, ads: matAds },
    /** metrobüs şerit merkezi |d| (duraklarda perona yanaşır) */
    busLane: s => min(T.halfGap(s) - 2, 3.56),
    update() { ctx.renderer.getDrawingBufferSize(size); glowMat.uniforms.uH.value = size.y; },
  };
}

// fleet-trucks.js — ağır vasıtalar: 'kamyon' (2 dingil, kapalı kasa) ve 'tir' (4x2 çekici + 3 dingil tenteli dorse).
// Kabin = cars.js Shell yüzeyi (cam/ızgara/çamurluk oyulur); gövde, şasi ve tekerler basit katılar. Ayrıntılar tek 2048 atlasta.
export async function build(kit) {
  const { THREE, K, FleetBag, solidMaterial, glassMaterial, Shell, Bag, G, M4, revolve, extrudeX, sweep, box, blob, flipG, rpoly, curve, tex, cv, lerp } = kit, PI = Math.PI;
  const S = 2048, uvR = (r, a, b) => [(r[0] + r[2] * a) / S, 1 - (r[1] + r[3] * (1 - b)) / S]; // a: sola→sağa, b: aşağı→yukarı
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /* ------------------------------------------------------------ atlas */
  const ROW = 128, ROWS = 8, PL = [0, 0, 512, 113], PL2 = [512, 0, 512, 113], LOGO = [1024, 0, 944, 118], CUR = [0, 1040, 1968, 400], BOX = [0, 1456, 1000, 420], DOOR = [1008, 1456, 440, 440], GR = [1456, 1456, 128, 128], HL = [1456, 1600, 384, 176], TL = [1456, 1800, 96, 96], D80 = [1600, 1456, 128, 128], D90 = [1736, 1456, 128, 128], RIM = [1568, 1792, 256, 256], TRW = [1984, 0, 32], TYW = [2016, 0, 32];
  function atlas() {
    const [c, g] = cv(S, S), R = (f, x, y, w, h) => { g.fillStyle = f; g.fillRect(x, y, w, h); }, circ = (f, x, y, r) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    R('#fff', 0, 0, S, S);
    const plate = (x, y, s) => { R('#e4e6e4', x, y, 512, 113); R('#0a3aa8', x, y, 48, 113); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 27px Arial'; g.fillText('TR', x + 25, y + 92); g.fillStyle = '#0b0b0b'; g.font = '700 92px "Arial Narrow",Arial,sans-serif'; const w = g.measureText(s).width; g.save(); g.translate(x + 280, y + 61); g.scale(Math.min(1, 432 / w), 1); g.fillText(s, 0, 0); g.restore(); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(x + 3, y + 3, 506, 107); };
    ['34 TRK 582', '34 BZT 417', '41 LC 903', '16 AHY 268', '34 FKN 071', '59 DR 446', '06 EVT 839', '34 GPU 125'].forEach((s, i) => plate(0, i * ROW, s));
    ['34 DRS 319', '34 HYL 760', '41 TT 258', '16 KNR 94', '34 CVE 633', '59 AB 172', '33 NLK 507', '34 MJD 288'].forEach((s, i) => plate(512, i * ROW, s));
    // Filo yazıları: plaka satır kaydırması bunları da seçer (K.PLATE)
    [['ANADOLU LOJİSTİK', '#0c2350', '#b9c0c8', '#c0392b'], ['MARMARA NAKLİYAT', '#5c0d10', '#c4c0b8', '#c98a1c'], ['TRAKYA KARGO', '#a9adb0', '#0d2c5e', '#a01418'], ['EGE TRANS', '#0b3a34', '#b8c4bc', '#7fae3a'], ['BOĞAZİÇİ LOJİSTİK', '#16181c', '#b8bcc2', '#2f6fc0'], ['KUZEY YILDIZI NAKLİYAT', '#a9adb0', '#7a1013', '#23262b'], ['TOROS AMBAR', '#7a3a06', '#cbc4b6', '#1a1a1a'], ['HİSAR ULUSLARARASI TAŞIMACILIK', '#10284a', '#b9c0c8', '#c9a227']].forEach(([s, bg, fg, ac], i) => {
      const y = i * ROW; R(bg, 1024, y, 960, ROW); R(ac, 1024, y, 960, 7); R(ac, 1024, y + 111, 960, 9); g.save(); g.beginPath(); g.rect(1024, y, 960, ROW); g.clip();
      g.strokeStyle = ac; g.lineWidth = 13; for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(1048 + k * 30, y + 92); g.lineTo(1080 + k * 30, y + 30); g.lineTo(1112 + k * 30, y + 92); g.stroke(); }
      g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '800 82px "Arial Black",Arial,sans-serif'; const w = g.measureText(s).width; g.translate(1180, y + 63); g.scale(Math.min(1, 770 / w), 1); g.fillText(s, 0, 0); g.restore(); });
    // reflektif şeritler: tam boy sütun, 128 piksel periyot (satır kaydırmasından etkilenmez)
    for (let y = 0; y < S; y += 64) { const a = (y / 64) & 1; R(a ? '#b80a10' : '#d5d5d2', 1984, y, 32, 64); R(a ? '#d8a008' : '#d5d5d2', 2016, y, 32, 64); g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 1; for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(1984, y + k * 8); g.lineTo(2048, y + k * 8 + 6); g.stroke(); } R('rgba(20,20,20,.55)', 1984, y, 64, 1.5); }
    const grime = (r, h, a) => { const [x, y, w, H] = r, q = g.createLinearGradient(0, y + H, 0, y + H - h); q.addColorStop(0, `rgba(52,44,34,${a})`); q.addColorStop(.35, `rgba(62,54,44,${a * .5})`); q.addColorStop(1, 'rgba(70,62,52,0)'); g.fillStyle = q; g.fillRect(x, y + H - h, w, h); };
    const streaks = (r, n, a, len) => { for (let i = 0; i < n; i++) { const x = r[0] + rnd() * r[2], l = (.3 + rnd() * .7) * len * r[3], y = r[1] + rnd() * (r[3] - l) * .6, q = g.createLinearGradient(0, y, 0, y + l), A = a * (.4 + rnd() * .6); q.addColorStop(0, `rgba(60,55,48,${A})`); q.addColorStop(1, 'rgba(60,55,48,0)'); g.fillStyle = q; g.fillRect(x, y, 1.5 + rnd() * 4, l); } };
    { // tente: kumaş kırışıkları, dikey kayışlar, tokalar, çamur
      const [x, y, w, h] = CUR; for (let i = 0; i < w; i += 2) { const v = 238 + 8 * Math.sin(i * .069) + 6 * Math.sin(i * .031 + 1) + 2 * Math.sin(i * .173 + 2); R(`rgb(${v},${v},${v + 1})`, x + i, y, 2, h); }
      g.lineWidth = 1.5; for (let i = 0; i < 90; i++) { const a = x + rnd() * w, l = 20 + rnd() * 70, b = y + h - 20 - rnd() * 110; g.strokeStyle = `rgba(${i & 1 ? '255,255,255' : '40,42,48'},.13)`; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + l * .4, b + 6, a + l, b - 8 + rnd() * 16); g.stroke(); }
      grime(CUR, 170, .45); streaks(CUR, 70, .10, .8); R('rgba(30,30,34,.30)', x, y + h - 26, w, 3); R('rgba(255,255,255,.4)', x, y + h - 23, w, 1.5); R('rgba(20,20,24,.35)', x, y, w, 7);
      for (let i = 0; i < 24; i++) { const a = x + (i + .5) * w / 24; R('rgba(34,35,40,.62)', a - 3.5, y + h - 118, 7, 118); R('rgba(255,255,255,.18)', a - 3.5, y + h - 118, 1.5, 118); R('rgba(40,42,48,.22)', a - 1.5, y, 3, h - 118); R('#1c1d20', a - 7, y + h - 44, 14, 25); R('#a8abb0', a - 5, y + h - 40, 10, 5); R('#8b8e94', a - 5, y + h - 28, 10, 4); }
    }
    { const [x, y, w, h] = BOX; for (let i = 0; i < 5; i++) { const a = x + i * w / 5; R(i & 1 ? '#f0f1f2' : '#f5f5f4', a, y, w / 5, h); R('rgba(30,32,36,.5)', a - 1.5, y, 3, h); for (let k = 0; k < 17; k++) for (const o of [-9, 9]) { circ('rgba(50,52,58,.5)', a + o, y + 12 + k * 24.6, 2.3); circ('rgba(255,255,255,.8)', a + o - .7, y + 11.3 + k * 24.6, 1.1); } }
      grime(BOX, 230, .6); streaks(BOX, 55, .14, .9); }
    { const [x, y, w, h] = DOOR; R('#eceded', x, y, w, h); const q = g.createRadialGradient(x + w / 2, y + h, 40, x + w / 2, y + h, 420); q.addColorStop(0, 'rgba(58,50,40,.5)'); q.addColorStop(1, 'rgba(58,50,40,.05)'); g.fillStyle = q; g.fillRect(x, y, w, h); streaks(DOOR, 34, .16, .9); R('#141518', x + w / 2 - 3, y, 6, h); g.strokeStyle = '#17181b'; g.lineWidth = 7; g.strokeRect(x + 3, y + 3, w - 6, h - 6); for (const a of [.25, .75]) R('rgba(20,20,24,.18)', x + w * a - 1, y, 2, h); }
    { const [x, y, w, h] = GR; R('#060607', x, y, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) { g.strokeStyle = '#55585c'; g.lineWidth = 2; g.beginPath(); const a = x + i * 16 + (j & 1) * 8, b = y + j * 16; if (a < x || a + 16 > x + w) continue; g.moveTo(a, b + 8); g.lineTo(a + 8, b + 1); g.lineTo(a + 16, b + 8); g.lineTo(a + 8, b + 15); g.closePath(); g.stroke(); } }
    { // far: siyah yuva, iki mercek
      const [x, y, w, h] = HL; R('#050506', x, y, w, h); for (let i = 0; i < 12; i++) R(`rgba(150,155,165,${i & 1 ? .10 : .03})`, x + i * w / 12, y + 8, w / 12, h - 16);
      for (const [a, r] of [[.27, 66], [.70, 58]]) { const X = x + w * a, Y = y + h * .5; circ('#3c3f44', X, Y, r + 7); circ('#0c0d0f', X, Y, r + 2); const q = g.createRadialGradient(X, Y, 2, X, Y, r); q.addColorStop(0, '#fff'); q.addColorStop(.42, '#eef2f8'); q.addColorStop(.62, '#6a7078'); q.addColorStop(.86, '#22252a'); q.addColorStop(1, '#5a5e66'); circ(q, X, Y, r); } }
    { const [x, y, w, h] = TL; R('#2a2a2a', x, y, w, h); for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const X = x + 13 + i * 14, Y = y + 13 + j * 14, q = g.createRadialGradient(X, Y, 0, X, Y, 8); q.addColorStop(0, '#fff'); q.addColorStop(1, '#5a5a5a'); circ(q, X, Y, 6.6); } }
    for (const [r, s] of [[D80, '80'], [D90, '90']]) { const X = r[0] + 64, Y = r[1] + 64; R('#c3090f', ...r); circ('#e8e8e4', X, Y, 52); g.fillStyle = '#0c0c0c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 66px "Arial Narrow",Arial'; g.fillText(s, X, Y + 4); }
    { const [x, y, w] = RIM, X = x + w / 2, Y = y + w / 2, m = w / 2 / .29; R('#8e9196', x, y, w, w); circ('#5d6066', X, Y, .272 * m); circ('#a2a5aa', X, Y, .25 * m); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI, b = a + PI / 10; circ('#0a0a0b', X + Math.cos(a) * .214 * m, Y + Math.sin(a) * .214 * m, .028 * m); circ('#d2d4d8', X + Math.cos(b) * .15 * m, Y + Math.sin(b) * .15 * m, .012 * m); } circ('#44474c', X, Y, .115 * m); circ('#9a9da2', X, Y, .09 * m); circ('#5a5d62', X, Y, .06 * m); }
    R('#fff', 0, 1984, 64, 64); return tex(c);
  }
  /* ------------------------------------------------------------ malzemeler (doğrusal renk) */
  const P = {
    arch: { c: [.007, .007, .008], rough: .95 }, paint: { c: [.5, .5, .5], paint: 1, rough: .33, metal: .05 }, paintD: { c: [.26, .26, .26], paint: 1, rough: .5 }, curt: { c: [.5, .5, .5], paint: 1, rough: .62, uv: 1 },
    black: { c: [.017, .017, .019], rough: .55 }, plast: { c: [.034, .035, .038], rough: .7 }, under: { c: [.007, .007, .008], rough: .95 }, steel: { c: [.032, .033, .036], rough: .6, metal: .3 }, tyre: { c: [.014, .014, .015], rough: .9 },
    alu: { c: [.30, .31, .32], rough: .42, metal: .55 }, aluD: { c: [.15, .155, .165], rough: .5, metal: .5 }, rim: { c: [.30, .31, .325], rough: .40, metal: .5 }, bump: { c: [.085, .088, .092], rough: .6 }, barrel: { c: [.10, .105, .11], rough: .5, metal: .4 }, chrome: { c: [.52, .53, .55], rough: .16, metal: .95 },
    white: { c: [.36, .365, .37], rough: .5 }, box: { c: [.38, .385, .39], rough: .45, uv: 1 }, door: { c: [.17, .173, .178], rough: .62, uv: 1 }, gm: { c: [.012, .015, .02], rough: .07, metal: .35 },
    grille: { c: [.5, .5, .5], rough: .5, metal: .3, uv: 1 }, head: { c: [.6, .62, .65], rough: .12, uv: 1, kind: K.HEAD }, drl: { c: [.6, .6, .6], rough: .2, kind: K.DRL }, tail: { c: [.42, .012, .012], rough: .2, uv: 1, kind: K.TAIL }, sigL: { c: [.5, .16, .01], rough: .2, uv: 1, kind: K.SIGL }, sigR: { c: [.5, .16, .01], rough: .2, uv: 1, kind: K.SIGR }, rev: { c: [.4, .4, .4], rough: .2, uv: 1 },
    mark: { c: [.5, .2, .02], rough: .3, kind: K.MARKER }, tailS: { c: [.4, .01, .01], rough: .3, kind: K.TAIL }, plate: { c: [.62, .62, .62], rough: .5, uv: 1, kind: K.PLATE }, logo: { c: [.75, .75, .75], rough: .55, uv: 1, kind: K.PLATE }, tape: { c: [.6, .6, .6], rough: .4, uv: 1, kind: K.PLATE }, disc: { c: [.26, .26, .26], rough: .5, uv: 1 }, rimT: { c: [.36, .37, .385], rough: .45, metal: .35, uv: 1 },
    lin: { c: [.05, .048, .045], rough: .9 }, seat: { c: [.022, .024, .03], rough: .9 }, skin: { c: [.24, .13, .08], rough: .7 }, shirt: { c: [.05, .08, .14], rough: .9 }, red: { c: [.28, .02, .015], rough: .5 }, yel: { c: [.40, .24, .015], rough: .5 }, mir: { c: [.28, .30, .33], rough: .06, metal: 1 }, glass: { c: [.012, .016, .02], paint: .40, rough: .05 },
  };
  const ID = new THREE.Matrix4(); // kit: M=null verilince sarım ters dönüyor, hep birim matris geçir
  const MX = new THREE.Matrix4().makeScale(-1, 1, 1);
  /** Bir araç seviyesi kurucusu */
  function maker(hero) {
    const b = new FleetBag(), g = new FleetBag(), T = { b, g, hero };
    const A = T.A = (m, q, M, both) => (m === 'glass' ? g : b).add(typeof m === 'string' ? P[m] : m, q, M || ID, !!both);
    T.B = (m, w, h, d, x, y, z, both, rx = 0, ry = 0, rz = 0) => A(m, box(w, h, d), M4(x, y, z, rx, ry, rz), both);
    /** x-y kesiti z boyunca uzat */
    T.Z = (m, p, z0, z1, both, crease) => A(m, extrudeX(p.map(q => [-q[0], q[1]]), [{ x: z0 }, { x: z1 }], { crease }), M4(0, 0, 0, 0, -PI / 2), both);
    /** eksene dik dörtgen; r: atlas bölgesi */
    T.Q = (m, x, y, z, w, h, f, r, both) => { const q = G(), a = w / 2, k = h / 2, D = { z: [[1, 0, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 0, -1]], x: [[0, 0, -1], [1, 0, 0]], '-x': [[0, 0, 1], [-1, 0, 0]], y: [[1, 0, 0], [0, 1, 0]] }[f]; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.p.push(x + D[0][0] * s * a, y + (f === 'y' ? 0 : t * k), z + D[0][2] * s * a - (f === 'y' ? t * k : 0)); q.n.push(...D[1]); q.uv.push(...(r ? uvR(r, (s + 1) / 2, (t + 1) / 2) : [0, 0])); } q.i.push(0, 1, 2, 0, 2, 3); A(m, q, null, both); };
    T.LR = (q, M) => { A('sigL', q, M); A('sigR', q, M ? MX.clone().multiply(M) : MX); };
    /** reflektif şerit: a→b, genişlik w, normal n */
    T.tape = (col, a, c, w, n) => { const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), L = d.length(), N = new THREE.Vector3(...n), s = N.clone().cross(d).normalize().multiplyScalar(w / 2), q = G(), v1 = Math.min(1100, L / .25 * 64); [[a, -1, 0], [c, -1, 1], [c, 1, 1], [a, 1, 0]].forEach(([p, k, t]) => { q.p.push(p[0] + s.x * k, p[1] + s.y * k, p[2] + s.z * k); q.n.push(...n); q.uv.push((col[0] + 16 + k * 12) / S, 1 - (t * v1) / S); }); q.i.push(0, 1, 2, 0, 2, 3); A('tape', flipG(q)); };
    /** silindir (eksen x|y|z) */
    T.C = (m, r, L, x, y, z, ax = 'x', seg = 12, both, cap = true) => A(m, flipG(revolve(cap ? [[-L / 2, .001], [-L / 2, r], [L / 2, r], [L / 2, .001]] : [[-L / 2, r], [L / 2, r]], seg, { crease: .5 })), M4(x, y, z, 0, ax === 'z' ? PI / 2 : 0, ax === 'y' ? PI / 2 : 0), both);
    return T;
  }
  /* ------------------------------------------------------------ teker */
  const rr = .284, wc = new Map();
  /** o.w lastik eni, dish: jant göbeğinin içeri kaçıklığı, bulge: göbek çıkıntısı */
  function wheel(T, x, z, R, o) {
    const { w, dish = .1, bulge = .03, twin } = o, X = w / 2, both = true, M = M4(x - X, R, z);
    T.b.spin(R, z, () => {
      if (!T.hero) { T.A('tyre', flipG(revolve([[twin ? -X - .3 : -X, R - .03], [X - .03, R], [X, R - .04], [X - .012, rr]], 12, { crease: .5 })), M, both); const q = G(), X2 = X - .03 - dish * .5; for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; q.p.push(X2, Math.cos(a) * rr, Math.sin(a) * rr); q.n.push(1, 0, 0); q.uv.push(...uvR(RIM, .5 + Math.cos(a) * .49, .5 + Math.sin(a) * .49)); } for (let i = 1; i < 11; i++) q.i.push(0, i, i + 1); T.A('rimT', flipG(q), M, both); return; }
      const key = [w, dish, bulge].join(), n = o.n || (T.fine ? 26 : 21); let e = wc.get(key);
      if (!e) {
        const xd = X - .03 - dish, D = G(), HR = [.252, .178], xr = r => xd + bulge * Math.min(1, Math.max(0, (HR[0] - r) / (HR[0] - HR[1]))), nn = Math.hypot(1, bulge / .074), N = 10;
        for (let k = 0; k < N; k++) { // el delikli disk dilimleri
          const a0 = (k - .5) / N * 2 * PI, a1 = (k + .5) / N * 2 * PI, am = k / N * 2 * PI, ct = [], ho = [], V = (a, r) => new THREE.Vector2(a * .214, r); for (const a of [a0, (a0 + am) / 2, am, (am + a1) / 2, a1]) ct.push(V(a, HR[0])); for (const a of [a1, am, a0]) ct.push(V(a, HR[1])); for (let i = 0; i < 6; i++) { const t = i / 6 * 2 * PI; ho.push(new THREE.Vector2(am * .214 + Math.cos(t) * .030, .216 - Math.sin(t) * .024)); }
          const B = D.p.length / 3; for (const v of [...ct, ...ho]) { const a = v.x / .214, r = v.y; D.p.push(xr(r), Math.cos(a) * r, Math.sin(a) * r); D.n.push(1 / nn, Math.cos(a) * .3, Math.sin(a) * .3); D.uv.push(0, 0); } for (const t of THREE.ShapeUtils.triangulateShape(ct, [ho])) D.i.push(B + t[0], B + t[1], B + t[2]);
        }
        flipG(D); const xf = xd + bulge, nuts = G(); for (let k = 0; k < N; k++) { const a = (k + .5) / N * 2 * PI, c = Math.cos(a), s = Math.sin(a), q = box(.03, .024, .024), B = nuts.p.length / 3; for (let i = 0; i < q.p.length; i += 3) { const y = q.p[i + 1] + .147, zz = q.p[i + 2]; nuts.p.push(xf + .012 + q.p[i], y * c - zz * s, y * s + zz * c); nuts.n.push(q.n[i], q.n[i + 1] * c - q.n[i + 2] * s, q.n[i + 1] * s + q.n[i + 2] * c); nuts.uv.push(0, 0); } for (let i = 0; i < q.i.length; i += 3) if (q.n[q.i[i] * 3] > -.5 && Math.abs(q.n[q.i[i] * 3 + 2]) < .5) nuts.i.push(q.i[i] + B, q.i[i + 1] + B, q.i[i + 2] + B); }
        e = { tyre: flipG(revolve([[-X, .26], [-X, R - .05], [-X + .04, R], [X - .045, R], [X, R - .042], [X + .002, (R + rr) / 2 + .02], [X - .014, rr]], n + 3, { crease: .8 })),
          lip: flipG(revolve([[X - .016, rr + .008], [X - .008, rr - .004], [X - .022, rr - .014]], n, { crease: .8 })), bar: flipG(revolve([[X - .022, rr - .014], [xd, HR[0]]], n)), disc: D, nuts, back: flipG(revolve([[xd - .02, HR[0]], [xd - .02, HR[1] - .01]], 10)),
          hub: flipG(revolve([[xf, HR[1]], [xf, .112], [xf + .052, .098], [xf + .062, .001]], 10, { crease: .6 })) }; wc.set(key, e);
      }
      T.A('tyre', e.tyre, M, both); T.A('rim', e.lip, M, both); T.A('barrel', e.bar, M, both); T.A('rim', e.disc, M, both); T.A('under', e.back, M, both); T.A('chrome', e.nuts, M, both); T.A(o.hub || 'aluD', e.hub, M, both);
      if (twin) T.A('tyre', flipG(revolve([[-X, .3], [-X, R - .04], [-X + .04, R], [X - .04, R], [X, R - .04], [X, .3]], 18, { crease: .5 })), M4(x - X - w - .035, R, z), both);
    });
  }
  /** çamurluk yayı */
  const guard = (T, x0, x1, z, y, r, a0, a1, m = 'plast', n = 10, t = .014) => T.A(m, flipG(revolve(T.hero ? (n < 8 || n > 12 ? [[x0, r + t], [x1, r + t], [x1 + .004, r - .03], [x1 - .012, r - .03]] : [[x0, r], [x0, r + t], [x1, r + t], [x1 + .004, r - .03], [x1 - .01, r - .03], [x1 - .012, r], [x0, r]]) : [[x0, r + t], [x1, r + t], [x1, r - .03]], T.hero ? n : 5, { a0, a1, crease: .5 })), M4(0, y, z), true);
  const flap = (T, x, w, y0, y1, z) => { T.B('black', w, y1 - y0, .012, x, (y0 + y1) / 2, z, true); };
  /* ------------------------------------------------------------ kabin */
  function cabin(T, o) {
    const { hero, A, B } = T, { z1, d, hw, top, ax, R, wsy: [w0, w1], gy: [g0, g1], door: [d0, d1], ar = .60, yb = .36 } = o, zb = z1 - d, bag = new Bag();
    const sh = new Shell({ yref: 1, zF: o.zf.map(q => [q[0], z1 + q[1]]), zR: () => zb, sF: o.zf.map(q => [q[0], z1 + q[1] - (o.cr || .40)]), sR: () => zb + .10, hw: (z, y) => hw - Math.max(0, y - w0) * .035 - (y < .9 ? (.9 - y) * .03 : 0), yb: () => yb, yt: o.yt || (() => top), r: .15, crown: .05, nF: [4.2, 2.3], nR: [10, 5] });
    sh.grid(hero ? { dF: o.fine ? .11 : .13, dS: .34, dR: .6, rows: 11, nr: 4, cap: 2 } : { dF: .34, dS: .9, dR: 1.3, rows: 5, nr: 1, cap: 1 });
    const zu = (z, y) => sh.uz(z, y), uC = sh.uF, side = p => p.map(q => [zu(q[0], q[1]), q[1]]), rp = (p, r) => hero ? rpoly(p, r, 3) : p;
    // ön cam + yan cam
    const cut = (p, m, min) => { if (hero && min) for (let i = 0; i < (o.fine ? 2 : 1); i++) sh.refine(p, { min }); return sh.carve(p, m); };
    const wi = cut(rp([[-.3, w0], [uC - .20, w0, .09], [uC - .27, w1, .12], [-.3, w1]], 0), 'gm', o.fine ? .05 : 0), dw = [[d0 - .10, w0 - .14, .05], [d0 - .52, w0 - .05, .2], [d1 + .10, w0 - .03, .06], [d1 + .10, w1 - .10, .07], [d0 - .24, w1 - .10, .10]], si = cut(rp(side(dw).map((q, i) => [...q, dw[i][2]]), .05), 'gm', .05);
    // çamurluk boşluğu, basamak yuvası, ızgara
    const P1 = []; for (let i = 0, n = hero ? 14 : 6; i <= n; i++) { const a = i / n * PI; P1.push([zu(ax + Math.cos(a) * ar, .6), R + Math.sin(a) * ar]); } P1.push([zu(ax - ar, .6), 0], [zu(ax + ar, .6), 0]); const wa = sh.carve(P1, 'under');
    const gr = sh.carve(rp([[-.3, g0], [o.gw * .93, g0, .05], [o.gw, g1, .07], [-.3, g1]], 0), 'black');
    sh.carve(rp([[-.3, g1 + .05], [uC - .26, g1 + .05, .03], [uC - .22, w0 - .012, .02], [-.3, w0 - .012]], 0), 'black'); // silecek paneli
    sh.carve([[-.3, 0], [sh.U + .1, 0], [sh.U + .1, .62], [-.3, .62]], 'plast');
    sh.carve([[sh.uR - .02, 0], [sh.U + .1, 0], [sh.U + .1, top + 1], [sh.uR - .02, top + 1]], 'plast'); // arka duvar
    if (hero) {
      sh.recess(wi, .018, null, bag, 'black', 'glass'); sh.recess(si, .016, null, bag, 'black', 'glass'); sh.recess(gr, .05, [0, 0, -1], bag, 'black', 'under');
      const st = sh.carve(rp(side([[ax + ar + .36, .46], [ax + ar + .045, .46], [ax + ar + .045, .93], [ax + ar + .36, .93]]), .03), 'stp', { from: '*' }); sh.recess(st, .20, [-1, 0, 0], bag, 'black', 'under');
      for (const y of [.475, .70]) B('alu', .19, .025, .30, hw - .125, y, ax + ar + .20, true);
    }
    sh.recess(wa, .46, [-1, 0, 0], bag, 'arch', 'under'); { const g = bag.m.arch, k = []; for (let i = 0; i < g.i.length; i += 3) if (Math.max(g.p[g.i[i] * 3 + 1], g.p[g.i[i + 1] * 3 + 1], g.p[g.i[i + 2] * 3 + 1]) > yb + .02) k.push(g.i[i], g.i[i + 1], g.i[i + 2]); g.i = k; } /* alt kenarda taban plakası kalmasın */ sh.emit(bag, () => [0, 0]); for (const k in bag.m) A(k, bag.m[k]);
    B('under', 1.4, .22, d - .1, 0, .5, zb + d / 2 - .02);
    const strip = (m, pts, w, off, step = .4, both = true, uv) => { const q = G(), Q = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], c = pts[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.ceil(L / step)), tx = -(c[1] - a[1]) / L, ty = (c[0] - a[0]) / L, B0 = q.p.length / 3; for (let k = 0; k <= n; k++) for (const s of [-1, 1]) { const e = sh.at(Math.max(0, Math.min(sh.U, lerp(a[0], c[0], k / n) + tx * s * w / 2)), lerp(a[1], c[1], k / n) + ty * s * w / 2); q.p.push(e.p.x + e.n.x * off, e.p.y + e.n.y * off, e.p.z + e.n.z * off); q.n.push(e.n.x, e.n.y, e.n.z); q.uv.push(0, 0); } for (let k = 0; k < n; k++) { const j = B0 + k * 2; q.i.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } } A(m, flipG(q), null, both); };
    /** yüzeye oturan, dokulu yama */
    const skin = (u0, u1, y0, y1, nu, nv, off, r, sl = 0) => { const q = G(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, t = j / nv, e = sh.at(lerp(u0, u1, s), lerp(y0 + sl * s, y1 + sl * .4 * s, t)); q.p.push(e.p.x + e.n.x * off, e.p.y + e.n.y * off, e.p.z + e.n.z * off); q.n.push(e.n.x, e.n.y, e.n.z); q.uv.push(...(r ? uvR(r, s, t) : [0, 0])); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; q.i.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); } return flipG(q); };
    // tampon: boyalı üst dudak, koyu alt; farlar tamponda
    const uE = zu(ax + ar + .40, .6), nS = hero ? 14 : 5, bo = .055;
    A(o.bm || 'paint', sweep(sh, 0, uE, 0, [[.52, 0], [.53, bo], [o.bt - .02, bo], [o.bt, bo - .02], [o.bt, 0]], { n: nS }), null, true);
    A('plast', sweep(sh, 0, uE, 0, [[.29, -.05], [.30, bo - .015], [.36, bo + .008], [.50, bo + .008], [.525, bo - .02], [.525, 0]], { n: nS }), null, true);
    const h0 = o.hu, h1 = h0 + .43, hy = .60, hY = o.bt - .03; // far
    A('head', skin(h0, h1, hy, hY, hero ? 5 : 2, 1, bo + .008, HL, .012), null, true); T.LR(skin(h1 + .012, h1 + .10, hy + .018, hY - .01, 1, 1, bo + .008, TL));
    if (hero) { strip('black', [[h0 - .012, hy - .012], [h1 + .11, hy + .008]], .022, bo + .011, .12); strip('black', [[h0 - .012, hY + .004], [h1 + .11, hY + .006]], .018, bo + .011, .12); strip('black', [[h0 - .008, hy - .01], [h0 - .008, hY + .01]], .02, bo + .011);
      strip('drl', [[h0 + .02, hy + .012], [h1 - .02, hy + .022]], .011, bo + .013, .14);
      A('grille', skin(0, h0 - .10, .40, .50, 2, 1, bo + .013, [GR[0], GR[1] + 8, 128, 32]), null, true); A('head', skin(h0 + .06, h0 + .20, .38, .47, 1, 1, bo + .013, [HL[0] + 34, HL[1] + 20, 140, 136]), null, true);
      B('steel', .10, .07, .03, .30, .565, z1 + bo + .002, true); }
    T.Q('plate', 0, .60, z1 + bo + .012, .52, .115, 'z', PL);
    // ızgara lamelleri
    const nl = hero ? o.sl : 0; for (let i = 0; i < nl; i++) { const y = lerp(g0 + .055, g1 - .05, i / (nl - 1)), u = lerp(o.gw * .93, o.gw, i / (nl - 1)) - .035; A(o.slm || 'plast', sweep(sh, 0, u, 0, [[y - .028, -.035], [y - .020, -.004], [y + .012, .004], [y + .024, -.03]], { n: 4, caps: false }), null, true); }
    if (hero) { strip('chrome', [[0, g1 + .012], [o.gw, g1 + .012]], .016, .006, .2); B('chrome', .17, .085, .02, 0, g1 - .085, z1 + .005); B('black', .13, .05, .02, 0, g1 - .085, z1 + .009); }
    else for (let i = 0; i < 3; i++) { const y = lerp(g0 + .12, g1 - .10, i / 2); strip('aluD', [[0, y], [o.gw - .06, y]], .035, .012, 1); }
    // güneşlik + tepe lambaları
    A(hero ? 'glass' : 'gm', sweep(sh, 0, uC - .22, 0, [[w1 - .10, .165], [w1 + .05, .10], [w1 + .10, .015]], { n: hero ? 7 : 3 }), null, true); if (hero) { A('black', sweep(sh, 0, uC - .22, 0, [[w1 + .095, .015], [w1 + .045, .092], [w1 - .105, .157], [w1 - .11, .169], [w1 - .096, .169]].reverse().map(q => [q[0], q[1]]), { n: 7, caps: false }), null, true); }
    for (const x of o.tl) { const y = o.ty, e = sh.at(x, y); B('mark', .11, .035, .02, e.p.x, y, e.p.z + .012, true); if (hero) B('black', .14, .055, .02, e.p.x, y, e.p.z + .004, true); }
    // aynalar
    const mz = d0 - .02, my = w1 - .42, mx = hw + .175; if (hero) { A('black', blob(.17, .52, .13, .3, 8), M4(mx, my, mz), true); A('black', blob(.17, .22, .13, .3, 6), M4(mx, my - .38, mz), true); T.Q('mir', mx, my, mz - .068, .125, .42, '-z', null, true); T.Q('mir', mx, my - .38, mz - .068, .125, .15, '-z', null, true); for (const y of [.20, -.42]) B('black', .15, .035, .05, mx - .13, my + y, mz + .02, true);
      A('black', blob(.24, .10, .17, .35, 8), M4(-hw - .06, w1 + .02, d0 - .45)); A('black', blob(.22, .12, .10, .35, 8), M4(-hw + .28, w1 + .03, z1 + o.zf.at(-2)[1] + .33)); B('black', .025, .03, .22, -hw + .28, w1 + .09, z1 + o.zf.at(-2)[1] + .24); } else { B('black', .15, .80, .12, mx, my - .12, mz, true); }
    if (hero) {
      // kapı derzleri, kol, tutamak, çizgiler
      const dy0 = Math.max(R + ar + .03, .99), L = (...p) => strip('black', side(p), .011, .004, .5); L([d0, .97], [d0, w1 + .02]); strip('black', side([[d0, w1 + .02], [d0 - .4, w1 + .02]]), .011, .004, .1); L([d0 - .4, w1 + .02], [d1, w1 + .02]); L([d1, w1 + .02], [d1, dy0 + .03]); L([d0, .97], [ax + ar * .62, .97]); L([d1, dy0 + .03], [ax + .2, dy0 + .03]);
      strip('black', [[.0, g0 - .035], [zu(d0 + .02, g0), g0 - .035]], .012, .007, .08); strip('black', [[uC - .16, g0 - .03], [uC - .10, w0 + .02]], .010, .004, .2);
      strip('plast', side([[d1 + .28, w0 - .30], [d1 + .08, w0 - .30]]), .055, .012); B('black', .035, .035, .22, hw + .012, w0 - .30, d1 + .18, true); T.C('black', .014, 1.05, hw + .045, w0 + .10, d1 - .07, 'y', 6, true, false); for (const y of [-.40, .60]) B('black', .05, .025, .03, hw + .022, w0 + y, d1 - .07, true);
      B('mark', .012, .04, .10, hw + .006, 1.12, ax + ar + .14, true);
      strip('black', [[.42, w0 - .03], [.16, w0 + .05]], .016, .02, .3); strip('black', [[.02, w0 + .035], [.62, w0 + .065]], .024, .014, .2);
      guard(T, hw - .10, hw + .022, ax, R, ar - .005, -PI * .47, PI * .47, 'plast', 14, .035);
      // iç mekân
      const y0 = w0 - .55, y1 = w1 + .04, zi0 = zb + .06, zi1 = z1 - .34, lin = box(2 * hw - .20, y1 - y0, zi1 - zi0); for (let i = 0; i < lin.i.length; i += 3) { const t = lin.i[i]; lin.i[i] = lin.i[i + 1]; lin.i[i + 1] = t; } lin.n = lin.n.map(v => -v); for (let i = 0; i < lin.p.length; i += 3) if (lin.p[i + 2] > 0) lin.p[i] *= .74; const L2 = G(); L2.p = lin.p; L2.n = lin.n; L2.uv = lin.uv; for (let i = 0; i < lin.i.length; i += 3) if (lin.n[lin.i[i] * 3 + 2] > -.5) L2.i.push(lin.i[i], lin.i[i + 1], lin.i[i + 2]); A('lin', L2, M4(0, (y0 + y1) / 2, (zi0 + zi1) / 2));
      B('seat', 2 * hw - .24, .36, .42, 0, w0 - .20, z1 - .52); for (const x of [.62, -.62]) { B('seat', .52, .16, .5, x, w0 - .42, d1 + .40); B('seat', .5, .78, .16, x, w0 + .02, d1 + .16, false, -.14); B('seat', .28, .20, .10, x, w0 + .52, d1 + .08); }
      A('skin', blob(.19, .25, .21, .9, 8), M4(.62, w0 + .50, d1 + .34)); A('shirt', blob(.48, .62, .30, .7, 8), M4(.62, w0 + .06, d1 + .34)); B('shirt', .10, .10, .46, .42, w0 + .02, d1 + .60, false, .1); B('shirt', .10, .10, .46, .82, w0 + .02, d1 + .60, false, .1);
      { const q = []; for (let i = 0; i <= 5; i++) { const a = i / 5 * 2 * PI; q.push([Math.cos(a) * .014, .22 - Math.sin(a) * .014]); } A('black', flipG(revolve(q, 14, { crease: .1 })), M4(.62, w0 + .02, d1 + .86, 0, PI / 2 - .0, .9)); }
    }
    return { sh, strip, side, zu };
  }
  /* ------------------------------------------------------------ arka kapılar + kuşak + lambalar (kasa/dorse ortak) */
  function rear(T, { hw, y0, y1, z, by, tape }) {
    const { B, Q, C, hero } = T, W = hw - .085, H = y1 - y0, ym = (y0 + y1) / 2, zf = z - .012;
    Q('door', 0, ym, zf, W * 2, H - .16, '-z', DOOR); for (const y of [y0 + .04, y1 - .04]) B('alu', hw * 2, .085, .06, 0, y, z + .012, false); B('alu', .085, H, .06, hw - .0425, ym, z + .012, true);
    for (const x of [.36, .80]) { // kilit milleri
      if (!hero) { Q('alu', x, ym, zf - .012, .035, H - .1, '-z', null, true); continue; }
      C('chrome', .0165, H - .06, x, ym, z - .040, 'y', 6, true, false); for (const y of [y0 + .05, y1 - .05]) B('aluD', .075, .06, .045, x, y, z - .030, true); for (const y of [.30, .72]) B('aluD', .085, .035, .035, x, y0 + H * y, z - .028, true);
      B('steel', .30, .030, .018, x + (x < .5 ? .11 : -.11), y0 + .52 + (x < .5 ? 0 : .10), z - .052, true); B('aluD', .05, .07, .04, x + (x < .5 ? .22 : -.22), y0 + .52 + (x < .5 ? 0 : .10), z - .03, true);
    }
    if (hero) { for (let i = 0; i < 4; i++) { const y = y0 + H * (.10 + i * .265); B('steel', .13, .06, .022, hw - .10, y, z - .022, true); C('steel', .018, .10, hw - .025, y, z - .022, 'y', 5, true, false); } B('black', .022, H - .18, .012, 0, ym, z - .016); }
    // reflektif kontur
    const n = [0, 0, -1], zt = zf - .005, xt = W - .045; T.tape(tape, [-xt, y0 + .125, zt], [xt, y0 + .125, zt], .05, n); T.tape(tape, [-xt, y1 - .125, zt], [xt, y1 - .125, zt], .05, n); for (const s of [1, -1]) T.tape(tape, [s * xt, y0 + .15, zt], [s * xt, y1 - .15, zt], .05, n);
    const disc = (x, r) => { const q = G(), k = 16; for (let i = 0; i < k; i++) { const a = i / k * 2 * PI; q.p.push(x - Math.cos(a) * .125, y0 + .42 + Math.sin(a) * .125, zt - .002); q.n.push(0, 0, -1); q.uv.push(...uvR(r, .5 + Math.cos(a) * .48, .5 + Math.sin(a) * .48)); } for (let i = 1; i < k - 1; i++) q.i.push(0, i, i + 1); T.A('disc', flipG(q)); }; disc(.58, D80); disc(-.58, D90); // hız sınırı diskleri: soldan 80 / 90
    Q('logo', 0, y1 - .42, zf - .006, 1.7, .2125, '-z', LOGO);
    // lamba kuşağı
    const zl = z + .02; B('steel', hw * 2 - .06, .17, .07, 0, by, zl); const lz = zl - .042; for (const s of [1, -1]) { B('black', .62, .145, .03, s * (hw - .36), by, lz + .008); const L = (m, x, w, h = .112) => Q(m, s * x, by, lz - .012, w, h, '-z', TL); L('tail', hw - .13, .125); L('tail', hw - .27, .125); L(s > 0 ? 'sigL' : 'sigR', hw - .41, .125); L('rev', hw - .55, .11); }
    if (hero) for (const s of [1, -1]) { B('black', .13, .05, .05, s * (hw + .0), by - .115, zl); B('tailS', .035, .04, .054, s * (hw + .055), by - .115, zl); }
    for (const x of [hw - .16]) B('tailS', .09, .028, .014, x, y1 - .035, z - .024, true);
    Q('plate', 0, by, lz - .006, .52, .115, '-z', PL2); if (hero) { B('black', .56, .155, .02, 0, by, lz + .008); B('black', .10, .02, .035, .16, by + .082, lz - .012, true); }
    // alttan girme koruması + lastik takoz
    const yu = by - .34; B('alu', hw * 2 - .16, .115, .07, 0, yu, z + .06); T.tape(tape, [-hw + .2, yu, z + .021], [hw - .2, yu, z + .021], .045, n); B('steel', .07, .30, .08, .52, yu + .19, z + .12, true); if (hero) for (const x of [hw - .11]) B('black', .16, .10, .05, x, y0 - .07, z - .012, true);
  }
  /* ------------------------------------------------------------ yan yüzey ızgarası: s=±1, dalga fonksiyonu f(z,y) */
  function sideGrid(T, m, s, x, z0, z1, y0, y1, nz, ny, r, f = () => 0, skew = 0) { // z0 ön, z1 arka
    const q = G(), e = .02; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) { const t = i / nz, v = j / ny, y = lerp(y0, y1, v), z = lerp(z0, z1, t) + skew * (v - .5) * -s, dz = (f(z + e, y) - f(z - e, y)) / (2 * e), dy = (f(z, y + e) - f(z, y - e)) / (2 * e), l = Math.hypot(1, dz, dy); q.p.push(s * (x + f(z, y)), y, z); q.n.push(s / l, -dy / l, -dz / l); q.uv.push(...uvR(r, s > 0 ? t : 1 - t, v)); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) { const k = j * (nz + 1) + i; q.i.push(k, k + 1, k + nz + 1, k + 1, k + nz + 2, k + nz + 1); } T.A(m, flipG(q));
  }
  const rail = (T, m, x0, x1, y0, y1, z0, z1) => T.B(m, x1 - x0, y1 - y0, z0 - z1, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, true);
  /** yan koruma: iki alüminyum profil + dikmeler */
  const under = (T, x, z0, z1, ys, s = 0) => { const put = (m, w, h, d, X, y, z) => s ? T.B(m, w, h, d, s * X, y, z) : T.B(m, w, h, d, X, y, z, true); for (const y of ys) put('alu', .03, .10, z0 - z1, x, y, (z0 + z1) / 2); if (T.hero) for (const z of [z0 - .22, z1 + .22]) put('steel', .04, ys[ys.length - 1] - ys[0] + .42, .06, x - .035, (ys[0] + ys[ys.length - 1]) / 2 + .13, z); };
  const rrect = (x, y, w, h, r, n = 3) => rpoly([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r, n);
  const tank = (T, s, x, y, z0, z1, w, h, m = 'alu') => { const p = rrect(s * x, y, w, h, .11, T.hero ? 3 : 1); T.Z(m, p, z1, z0, false, .6); if (T.hero) { for (const t of [.2, .8]) T.Z('steel', rrect(s * x, y, w + .014, h + .014, .115, 3), lerp(z1, z0, t) - .025, lerp(z1, z0, t) + .025, false, .6); T.C('black', .05, .05, s * (x + w / 2 - .12), y + h / 2 + .01, z0 - .28, 'y', 8); } };
  /* ------------------------------------------------------------ KAMYON */
  function kamyon(hero) {
    const T = maker(hero), { A, B, C, Z } = T, R = .5, hw = 1.255, z0 = 1.80, zr = -4.03, y0 = 1.06, y1 = 3.50, ra = -1.85, fa = 2.74; T.fine = 1;
    const cab = cabin(T, { z1: 4.0, d: 1.94, hw: 1.19, top: 2.72, ax: fa, R, wsy: [1.60, 2.40], gy: [.93, 1.37], gw: .80, bt: .84, hu: .66, sl: 4, fine: 1, bm: 'bump', slm: 'aluD', door: [3.60, 2.40], tl: [.30, .72], ty: 2.60, zf: [[.3, -.05], [.55, 0], [1.3, 0], [1.6, -.035], [2.40, -.24], [2.72, -.42]] });
    // rüzgârlık
    { const w = new Shell({ yref: 2.8, zF: [[2.6, 3.36], [3.0, 3.10], [3.4, 2.62]], zR: () => 2.20, sF: [[2.6, 3.0], [3.4, 2.36]], sR: () => 2.26, hw: () => 1.02, yb: () => 2.66, yt: () => 3.30, r: .10, crown: .03, nF: [3.4, 2.2], nR: [10, 5] }); w.grid(hero ? { dF: .16, dS: .4, dR: .6, rows: 4, nr: 2, cap: 2 } : { dF: .5, dS: .9, dR: 1.2, rows: 2, nr: 1, cap: 1 }); const g = new Bag(); w.emit(g, () => [0, 0]); A('paint', g.m.paint); }
    // kasa: yan paneller, ön duvar, tavan, taban, alüminyum köşe profilleri
    for (const s of [1, -1]) { sideGrid(T, 'box', s, hw - .02, z0, zr, y0, y1, hero ? 5 : 1, 1, BOX); sideGrid(T, 'logo', s, hw - .013, .95, -3.10, 2.12, 2.63, hero ? 4 : 1, 1, LOGO); }
    T.Q('white', 0, (y0 + y1) / 2, z0, hw * 2 - .04, y1 - y0, 'z'); T.Q('white', 0, y1 - .012, (z0 + zr) / 2, hw * 2 - .04, z0 - zr, 'y'); B('under', hw * 2 - .06, .14, z0 - zr - .06, 0, y0 + .02, (z0 + zr) / 2);
    const cr = p => Z('alu', p, zr + .01, z0 + .005, true); if (hero) { cr([[hw - .09, y1 + .012], [hw - .03, y1 + .012], [hw + .006, y1 - .024], [hw + .006, y1 - .10], [hw - .022, y1 - .10], [hw - .09, y1 - .02]]); cr([[hw - .03, y0 - .06], [hw + .006, y0 - .06], [hw + .006, y0 + .12], [hw - .03, y0 + .12]]); for (const z of [z0 - .03, zr + .03]) A('alu', extrudeX(rrect(0, 0, .075, .075, .03, 2), [{ x: y0 }, { x: y1 }]), M4(hw - .032, 0, z, 0, 0, PI / 2), true); Z('alu', rrect(0, y1 - .02, hw * 2 - .1, .07, .02, 1), z0 - .04, z0 + .012); for (const x of [-.6, 0, .6]) B('alu', .05, y1 - y0 - .1, .02, x, (y0 + y1) / 2, z0 + .008); }
    else { rail(T, 'alu', hw - .04, hw + .006, y1 - .10, y1 + .012, z0 + .005, zr); rail(T, 'alu', hw - .03, hw + .006, y0 - .06, y0 + .12, z0 + .005, zr); rail(T, 'alu', hw - .06, hw + .005, y0, y1, z0 + .005, z0 - .06); }
    for (const s of [1, -1]) { T.tape(TYW, [s * (hw + .011), y0 + .03, z0 - .1], [s * (hw + .011), y0 + .03, -.9], .05, [s, 0, 0]); T.tape(TYW, [s * (hw + .011), y0 + .03, -1.0], [s * (hw + .011), y0 + .03, zr + .12], .05, [s, 0, 0]); } for (const z of [1.45, -.75, -3.4]) B('mark', .014, .035, .11, hw + .010, y0 - .032, z, true);
    rear(T, { hw, y0: y0 - .03, y1: y1 + .005, z: zr + .02, by: .86, tape: TRW });
    // şasi, depo, hava tüpleri, akü, stepne
    rail(T, 'steel', .37, .45, .68, .98, 2.3, -3.95); if (hero) for (const z of [1.2, -.3, -3.0]) B('steel', .8, .16, .08, 0, .84, z);
    tank(T, 1, .90, .70, 1.72, .52, .60, .56); if (hero) { for (const y of [.80, .56]) C('steel', .115, .95, -1.0, y, .55, 'z', 12); B('plast', .52, .46, .55, -.92, .68, 1.42); B('black', .54, .05, .57, -.92, .90, 1.42); C('aluD', .15, .7, .62, .60, -.35, 'z', 10); } else { B('steel', .3, .48, 1.4, -1.0, .68, 1.0); }
    under(T, 1.20, .42, ra + .66, [.52, .78], 1); under(T, 1.20, 0, ra + .66, [.52, .78], -1); under(T, 1.20, ra - .66, zr + .25, [.52, .78]);
    C('tyre', .47, .24, 0, .60, -3.12, 'y', hero ? 18 : 8); C('steel', .28, .25, 0, .60, -3.12, 'y', hero ? 12 : 6); B('under', 1.7, .12, .16, 0, R, ra); if (hero) A('steel', blob(.42, .40, .42, .8, 8), M4(0, R, ra)); B('under', 1.7, .12, .14, 0, R - .06, fa);
    guard(T, .62, 1.235, ra, R, .56, -PI * .42, PI * .40); flap(T, .93, .58, .26, .80, ra - .60);
    wheel(T, 1.16, fa, R, { w: .29, dish: .01, bulge: .045 }); wheel(T, 1.225, ra, R, { w: .27, dish: .15, bulge: .02, twin: 1 });
    return T;
  }
  /* ------------------------------------------------------------ TIR */
  function tir(hero) {
    const T = maker(hero), { A, B, C, Z } = T, R = .5, hw = 1.262, z0 = 5.18, zr = -8.04, y0 = 1.10, y1 = 3.97, fa = 6.68, da = 3.12, tr = [-3.0, -4.32, -5.64];
    const cab = cabin(T, { z1: 8.0, d: 2.26, hw: 1.235, top: 3.52, ax: fa, R, wsy: [1.90, 2.84], gy: [.95, 1.66], gw: .86, bt: .86, hu: .72, sl: 7, slm: 'aluD', door: [7.58, 6.42], tl: [.34, .84], ty: 3.24, zf: [[.3, -.05], [.55, 0], [1.6, 0], [1.9, -.03], [2.84, -.22], [3.2, -.36], [3.52, -.66]] });
    { // tavan rüzgârlığı + yan kanatlar
      const w = new Shell({ yref: 3.5, zF: [[3.4, 7.30], [3.7, 6.98], [4.0, 6.35]], zR: () => 5.68, sF: [[3.4, 6.75], [4.0, 5.95]], sR: () => 5.76, hw: () => 1.13, yb: () => 3.44, yt: [[5.6, 3.95], [6.4, 3.88], [7.3, 3.66]], r: .10, crown: .03, nF: [3.2, 2.1], nR: [10, 5] }); w.grid(hero ? { dF: .16, dS: .4, dR: .6, rows: 4, nr: 2, cap: 3 } : { dF: .5, dS: .9, dR: 1.2, rows: 2, nr: 1, cap: 1 }); const g = new Bag(); w.emit(g, () => [0, 0]); A('paint', g.m.paint);
      const p = [[5.80, 1.02], [5.80, 3.86], [5.52, 3.86], [5.40, 3.70], [5.40, 1.12], [5.46, 1.02]]; A('paint', extrudeX(p, [{ x: 1.165 }, { x: 1.215 }]), null, true); if (hero) B('black', .03, 2.70, .04, 1.19, 2.42, 5.385, true);
      B('plast', .05, .62, .42, 1.19, .69, 5.60, true); }
    // tente: çok hafif dalga, kayışlar, logo
    const L = z0 - .10 - (zr + .10), f = (z, y) => { const t = Math.min(1, Math.max(0, (y - 1.22) / 2.6)), k = Math.sin(t * PI); return k * (.010 * Math.sin(z * 2.35) + .006 * Math.sin(z * 5.9 + y) + .004 * Math.sin(z * 9.7 - y * 2)) + .008 * k; };
    for (const s of [1, -1]) { sideGrid(T, 'curt', s, hw - .030, z0 - .10, zr + .10, y0 + .10, y1 - .10, hero ? 44 : 1, hero ? 3 : 1, CUR, hero ? f : undefined); sideGrid(T, 'logo', s, hw - .021, 2.35, -4.35, 2.30, 3.14, hero ? 21 : 1, hero ? 2 : 1, LOGO, hero ? f : undefined, .34); }
    if (hero) { Z('alu', [[hw - .10, y1 + .012], [hw - .03, y1 + .012], [hw + .004, y1 - .02], [hw + .004, y1 - .13], [hw - .02, y1 - .14], [hw - .10, y1 - .03]], zr, z0, true); Z('alu', [[hw - .06, y0 - .09], [hw + .004, y0 - .09], [hw + .010, y0 - .06], [hw + .010, y0 + .07], [hw - .004, y0 + .12], [hw - .06, y0 + .12]], zr, z0, true); for (const z of [z0 - .05, zr + .06]) A('alu', extrudeX(rrect(0, 0, .09, .11, .025, 2), [{ x: y0 }, { x: y1 }]), M4(hw - .042, 0, z, 0, 0, PI / 2), true); }
    else { rail(T, 'alu', hw - .05, hw + .004, y1 - .13, y1 + .012, z0, zr); rail(T, 'alu', hw - .05, hw + .008, y0 - .09, y0 + .12, z0, zr); rail(T, 'alu', hw - .05, hw + .003, y0, y1, z0, z0 - .10); }
    T.Q('white', 0, (y0 + y1) / 2, z0 - .01, hw * 2 - .06, y1 - y0, 'z'); T.Q('white', 0, y1 - .008, (z0 + zr) / 2, hw * 2 - .06, z0 - zr, 'y'); B('under', hw * 2 - .10, .14, z0 - zr - .08, 0, y0 + .0, (z0 + zr) / 2); if (hero) { for (const x of [-.75, -.25, .25, .75]) B('alu', .05, y1 - y0 - .1, .025, x, (y0 + y1) / 2, z0); Z('alu', rrect(0, y1 - .04, hw * 2 - .12, .12, .02, 1), z0 - .05, z0 + .02); }
    // yan kontur + işaret lambaları
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const a = z0 - .12 - i * 3.27; T.tape(TYW, [s * (hw + .015), y0 + .02, a], [s * (hw + .015), y0 + .02, Math.max(zr + .1, a - 3.17)], .05, [s, 0, 0]); }
    for (const s of [1, -1]) for (const z of [z0 - .06, zr + .30]) { const q = z > 0 ? z - .5 : z + .24; T.tape(TYW, [s * (hw + .009), y1 - .07, z], [s * (hw + .009), y1 - .07, q], .05, [s, 0, 0]); }
    for (let i = 0; i < 6; i++) { const z = 4.7 - i * 2.42; B('mark', .016, .036, .12, hw + .013, y0 - .055, z, true); }
    rear(T, { hw, y0: y0 - .06, y1: y1 + .005, z: zr + .02, by: .88, tape: TRW });
    // dorse şasisi
    rail(T, 'steel', .44, .58, .70, 1.05, 2.35, -7.9); rail(T, 'steel', .44, .58, .94, 1.05, 4.9, 2.35); B('under', 1.7, .05, 1.8, 0, 1.0, 4.0);
    // destek ayakları, palet dolabı, yan koruma, stepne
    B('steel', .15, .62, .15, .93, .76, 2.05, true); B('aluD', .11, .34, .11, .93, .40, 2.05, true); B('steel', .30, .035, .26, .93, .215, 2.05, true); if (hero) { B('steel', 1.8, .08, .08, 0, .72, 2.05); B('steel', .04, .55, .04, .75, .80, 1.80, true, .75); C('steel', .02, .22, 1.10, .86, 2.05, 'x', 6, false); }
    B('plast', .74, .58, 1.55, .85, .70, .10, true); if (hero) { B('black', .02, .52, .012, 1.222, .70, .10, true); for (const y of [.46, .94]) B('steel', .012, .03, 1.5, 1.224, y, .10, true); for (const z of [.45, -.25]) B('aluD', .02, .09, .06, 1.228, .74, z, true); }
    under(T, 1.21, 1.70, .98, [.50, .80]); under(T, 1.21, -.78, tr[0] + .66, [.50, .80]); under(T, 1.21, tr[2] - .66, zr + .30, [.50, .80]);
    for (const z of tr) { B('under', 1.7, .13, .13, 0, R, z); guard(T, .82, 1.24, z, R, .545, -PI * .40, PI * .40, 'plast', 7); wheel(T, 1.235, z, R, { w: .37, dish: .13, bulge: .02, hub: 'steel', n: 20 }); } flap(T, 1.03, .40, .22, .78, tr[2] - .62);
    // çekici şasisi: depolar, susturucu, 5. teker, hava hortumları
    rail(T, 'steel', .36, .44, .64, .90, 7.2, 2.36); B('steel', .9, .05, .95, 0, .955, da + .02); if (hero) { C('steel', .48, .05, 0, .985, da + .08, 'y', 16); B('aluD', 1.7, .03, .75, 0, .97, 4.75); }
    tank(T, 1, .91, .66, 5.42, 3.92, .62, .60); tank(T, -1, .91, .66, 5.42, 4.62, .62, .60); if (hero) { B('plast', .56, .54, .62, -.92, .66, 4.24); for (const x of [-.78, -1.06]) C('steel', .10, .6, x, .99, 4.24, 'z', 8); B('aluD', .30, .025, .5, 1.05, .985, 4.6); } else B('plast', .56, .54, .62, -.92, .66, 4.24);
    guard(T, .62, 1.235, da, R, .55, -PI * .46, PI * .44, 'plast', 13); flap(T, .93, .58, .26, .74, da - .60);
    if (hero) { const hose = (m, x, y) => { const p = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * 4 * 2 * PI, k = Math.sin(t * PI), r = .055 * Math.min(1, k * 3); p.push(new THREE.Vector3(x + Math.cos(a) * r, y - k * .34 + Math.sin(a) * r, lerp(5.72, z0 + .02, t))); } const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 26, .012, 3); A(m, kit.fromGeo(t)); }; hose('red', -.18, 1.95); hose('yel', .06, 1.95); B('steel', .75, .10, .06, .06, 1.95, 5.72); C('aluD', .085, 1.7, -.98, 1.85, 5.62, 'y', 10); }
    B('under', 1.7, .13, .13, 0, R, da); if (hero) A('steel', blob(.42, .40, .42, .8, 8), M4(0, R, da)); B('under', 1.7, .12, .14, 0, R - .06, fa); B('steel', 1.7, .14, .05, 0, .62, 2.34); for (const s of [1, -1]) T.Q('tail', s * .72, .62, 2.31, .24, .10, '-z', TL);
    wheel(T, 1.20, fa, R, { w: .32, dish: .01, bulge: .05 }); wheel(T, 1.225, da, R, { w: .28, dish: .16, bulge: .02, twin: 1 });
    return T;
  }
  const map = atlas(), material = solidMaterial({ map, ledRows: 1, ledH: 0, plateRows: ROWS, plateH: ROW / S }), gl = glassMaterial(), out = [];
  for (const [fn, d] of [[kamyon, { type: 'kamyon', name: 'Kamyon', hl: 4.1, hw: 1.27, h: 3.56, mass: 11000, weight: 5, lampsLocal: { head: [[.93, .71, 4.05], [-.93, .71, 4.05]], tail: [[1.055, .86, -4.07], [-1.055, .86, -4.07]] }, colors: ['#e6e8ea', '#e6e8ea', '#e6e8ea', '#e6e8ea', '#c9ccd0', '#d0201c', '#1f5fc4', '#f07a12', '#2f7d43', '#23406e'] }],
    [tir, { type: 'tir', name: 'Tır', hl: 8.12, hw: 1.28, h: 4.0, mass: 24000, weight: 5, lampsLocal: { head: [[.98, .72, 8.05], [-.98, .72, 8.05]], tail: [[1.06, .88, -8.08], [-1.06, .88, -8.08]] }, colors: ['#e6e8ea', '#e6e8ea', '#e6e8ea', '#e6e8ea', '#d5d8db', '#2458b0', '#1c3f86', '#c81f1c', '#9aa1a8', '#33383f', '#2a6b46', '#d8a21a'] }]]) {
    const h = fn(true), m = fn(false); out.push({ ...d, R: .5, hero: { solid: h.b.geometry(), glass: h.g.geometry() }, mid: m.b.geometry(), material, glassMaterial: gl });
  }
  return out;
}

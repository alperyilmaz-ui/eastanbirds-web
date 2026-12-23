// Koenigsegg Jesko (Attack): miğfer camlı kabin, karbon ön kanat, kapı arkası hava girişi, tavandan inen bumerang kanat. Ölçüler metre, z ileri.
/** Yüzey/şerit/levha yardımcıları (hero-chiron.js de kullanır) */
export const H3 = T => {
  const { THREE, G, fromGeo, toGeo, flipG } = T, V = (...a) => new THREE.Vector3(...a);
  /** satır×sütun nokta ızgarası → düzgün normalli yüzey; out: dış yön (vektör ya da merkezden dışa fonksiyon) */
  const surf = (R, out, { close = false } = {}) => { const g = G(), n = R[0].length; for (const r of R) r.forEach(q => { g.p.push(q[0], q[1], q[2]); g.uv.push(q[2], q[0] + q[1]); g.n.push(0, 1, 0); }); for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; g.i.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const b = toGeo(g); b.computeVertexNormals(); g.n = [...b.attributes.normal.array]; b.dispose(); if (close) for (let i = 0; i < R.length; i++) { const a = i * n * 3, c = a + (n - 1) * 3, s = [0, 1, 2].map(k => g.n[a + k] + g.n[c + k]), l = Math.hypot(...s) || 1; for (let k = 0; k < 3; k++) g.n[a + k] = g.n[c + k] = s[k] / l; }
    let s = 0; for (let i = 0; i < g.p.length; i += 3) { const o = typeof out === 'function' ? out(g.p[i], g.p[i + 1], g.p[i + 2]) : out; s += g.n[i] * o[0] + g.n[i + 1] * o[1] + g.n[i + 2] * o[2]; } if (s < 0) { g.n = g.n.map(v => -v); for (let i = 0; i < g.i.length; i += 3) [g.i[i], g.i[i + 1]] = [g.i[i + 1], g.i[i]]; } return g; };
  /** 3B yol boyunca profil: P noktalar, N dış normaller, prof [(yana, dışa)] */
  const ribbon = (P, N, prof) => { const R = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], t = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), n = V(...(Array.isArray(N[0]) ? N[i] : N)), s = V().crossVectors(t, n).normalize(); n.crossVectors(s, t).normalize(); return prof.map(q => [p[0] + s.x * q[0] + n.x * q[1], p[1] + s.y * q[0] + n.y * q[1], p[2] + s.z * q[0] + n.z * q[1]]); }); const m = N => Array.isArray(N[0]) ? N[N.length >> 1] : N; return surf(R, m(N)); };
  const half = (w, h, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * i / n; return [-Math.cos(a) * w / 2, Math.sin(a) * h]; });
  const tube = (P, r, n = 8) => { const R = []; let u = V(0, 1, .01).normalize(); P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], t = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = V().crossVectors(t, u).normalize(); u = V().crossVectors(s, t); const rr = typeof r === 'function' ? r(i / (P.length - 1)) : r; R.push(Array.from({ length: n + 1 }, (_, k) => { const c = Math.cos(k / n * 2 * Math.PI) * rr, q = Math.sin(k / n * 2 * Math.PI) * rr; return [p[0] + s.x * c + u.x * q, p[1] + s.y * c + u.y * q, p[2] + s.z * c + u.z * q]; })); }); const g = surf(R, [0, 0, 0], { close: true }); let s = 0; const c = P[0]; for (let k = 0; k <= n; k++) s += g.n[k * 3] * (g.p[k * 3] - c[0]) + g.n[k * 3 + 1] * (g.p[k * 3 + 1] - c[1]) + g.n[k * 3 + 2] * (g.p[k * 3 + 2] - c[2]); if (s < 0) { g.n = g.n.map(v => -v); for (let i = 0; i < g.i.length; i += 3) [g.i[i], g.i[i + 1]] = [g.i[i + 1], g.i[i]]; } return g; };
  const shp = P => { const S = new THREE.Shape(); P.forEach((q, i) => i ? S.lineTo(q[0], q[1]) : S.moveTo(q[0], q[1])); return S; };
  /** (x,y) çokgenini z boyunca levha yap */
  const slab = (P, z0, d, holes = [], bev = 0) => { const S = shp(P); for (const h of holes) { const q = new THREE.Path(); h.forEach((w, i) => i ? q.lineTo(w[0], w[1]) : q.moveTo(w[0], w[1])); S.holes.push(q); } const b = new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 4 }); b.translate(0, 0, z0); return fromGeo(b); };
  const thick = (P, t) => { const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l * t, dx / l * t]; }); return [...P.map((p, i) => [p[0] + N[i][0] / 2, p[1] + N[i][1] / 2]), ...P.map((p, i) => [p[0] - N[i][0] / 2, p[1] - N[i][1] / 2]).reverse()]; };
  /** Catmull-Rom sıklaştırma */
  const smooth = (P, n = 8) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } o.push([...P[P.length - 1]]); return o; };
  const FONT = { J: [[[.3, 1], [.7, 1], [.7, .2], [.5, 0], [.15, 0], [0, .2]]], E: [[[.7, 1], [0, 1], [0, 0], [.7, 0]], [[0, .52], [.55, .52]]], S: [[[.7, 1], [.1, 1], [0, .85], [0, .6], [.1, .5], [.6, .5], [.7, .4], [.7, .12], [.6, 0], [0, 0]]], K: [[[0, 1], [0, 0]], [[.7, 1], [0, .45]], [[.22, .6], [.7, 0]]], O: [[[.1, 0], [0, .12], [0, .88], [.1, 1], [.6, 1], [.7, .88], [.7, .12], [.6, 0], [.1, 0]]], B: [[[0, 0], [0, 1], [.55, 1], [.68, .88], [.68, .62], [.55, .52], [0, .52]], [[.55, .52], [.7, .4], [.7, .12], [.55, 0], [0, 0]]], U: [[[0, 1], [0, .12], [.1, 0], [.6, 0], [.7, .12], [.7, 1]]], G: [[[.7, 1], [.1, 1], [0, .88], [0, .12], [.1, 0], [.7, 0], [.7, .48], [.4, .48]]], A: [[[0, 0], [.35, 1], [.7, 0]], [[.14, .36], [.56, .36]]], T: [[[0, 1], [.7, 1]], [[.35, 1], [.35, 0]]], I: [[[.1, 0], [.1, 1]]], C: [[[.7, 1], [.1, 1], [0, .88], [0, .12], [.1, 0], [.7, 0]]], H: [[[0, 0], [0, 1]], [[.7, 0], [.7, 1]], [[0, .5], [.7, .5]]], R: [[[0, 0], [0, 1], [.6, 1], [.7, .88], [.7, .6], [.6, .5], [0, .5]], [[.35, .5], [.7, 0]]], N: [[[0, 0], [0, 1], [.7, 0], [.7, 1]]] };
  /** çizgisel harfler, +z'ye bakar, sol alt köşe orijin */
  const word = (s, h, { w = .13, sl = .25, gap = .28, d = .003 } = {}) => { const B = new T.Bag(); let x = 0; for (const ch of s) { for (const st of FONT[ch] || []) B.add('a', slab(thick(st.map(q => [(x + q[0] * 1.15 + q[1] * sl) * h, q[1] * h]), w * h), 0, d)); x += (ch === 'I' ? .2 : .8) + gap; } const g = B.m.a; g.w = x * h; return g; };
  const noW = g => { g.uv = g.uv.map(() => 0); return g; };
  /** plaka dokusunun beyaz noktasına bağla: açık renk harf */
  const litW = g => { g.uv = g.uv.map((_, i) => i & 1 ? .915 : .13); return g; };
  return { litW, V, surf, ribbon, half, tube, slab, thick, smooth, word, noW };
};
/** kabuk tepe yüzeyine (z,x) oyuk: çerçeve + gövde */
export const topCut = (T, sh, bag, P, depth, floor, { rim = 0, rimMat = 'trim', wall = 'trim', dir = [0, -1, 0], keep = false, min = .021, from = 'paint' } = {}) => { for (const f of from === '*' ? ['paint', 'hood'] : [from]) sh.refine(P, { sheet: 1, min, from: f }); if (rim) { sh.carve(P, rimMat, { sheet: 1, grow: rim, from }); from = rimMat; } const ins = sh.carve(P, keep || 'x', { sheet: 1, from }); if (depth) sh.recess(ins, depth, dir, bag, wall, floor, { keep: !!keep }); return ins; };
/** omuz üçgenlerini tepe yüzeyine kat (z,x ile oyulabilsin); dönen fn(x,z) = kesilmeden önceki yüzey yüksekliği */
export const topSkin = (sh, z0, z1, ny = .33) => { const v = sh.v, K = []; for (const q of sh.t) { const [a, b, c] = q.v.map(i => v[i]), z = (a.z + b.z + c.z) / 3; if (z < z0 || z > z1) continue; if (!q.s && (a.ny + b.ny + c.ny) / 3 > ny && (q.m === 'paint' || q.m === 'carbon')) q.s = 1; if (q.s) K.push([a, b, c].map(w => [w.x, w.y, w.z])); }
  return (x, z) => { x = Math.abs(x); for (const [a, b, c] of K) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-12) continue; const p = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, q = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, r = 1 - p - q; if (p > -.001 && q > -.001 && r > -.001) return p * a[1] + q * b[1] + r * c[1]; } return sh.H(x, z); }; };
const HL = [[2.05, .50, .03], [2.03, .60, .04], [1.80, .775, .10], [1.50, .880, .02], [1.48, .845, .02], [1.72, .63, .12]];
const WING = x => { const e = Math.abs(x) / .97; return { z: -2.10 + .40 * Math.pow(e, 1.7), y: 1.150 + .035 * e * e }; };
export default {
  tw: .265, rr: .262, ra: .024, rear: { w: 1.226, r: 1.05 }, skip: ['rearWindow', 'pillar', 'sills', 'handles', 'exhaust', 'plateF', 'mirrors'],
  def(T, D, kit) {
    const { ss, gau, add } = T, wb = D.wb;
    D.body = { yref: .5, zF: add([[.12, 2.13], [.20, 2.19], [.30, 2.225], [.40, 2.235], [.50, 2.205], [.62, 2.10], [.78, 1.9]], [0, [[.14, .02], [.3, 0]], [[.14, .03], [.3, 0]], [[.14, .05], [.3, .01], [.4, 0]]][kit]), zR: [[.12, -2.06], [.25, -2.14], [.42, -2.185], [.60, -2.205], [.70, -2.225], [.76, -2.23], [.86, -2.16], [.95, -2.05]], sF: 1.42, sR: -1.62, nF: [2.7, 2.1], nR: [3.0, 2.2],
      hw: D.mkhw([[-2.25, .945], [-1.4, .985], [-.95, .975], [-.45, .925], [.1, .905], [.65, .905], [1.35, .945], [2.2, .88]], [[.12, -.055], [.22, -.02], [.4, 0], [.58, .004], [.74, -.018], [.9, -.075]], (z, y) => {
        const door = ss(.98, .55, z) * ss(-1.02, -.52, z), dip = ss(.66, .50, y + .06 * ss(.6, -.5, z)) * ss(.16, .34, y); // kapı altı içbükey oyuk, arkaya doğru derinleşir
        return -door * dip * (.045 + .055 * ss(.5, -.5, z)) - .010 * gau(y - .70, .03) * door; }, .024, .11),
      yb: () => .125, yt: [[-2.2, .80], [-1.9, .865], [-1.45, .895], [-1.0, .885], [-.5, .845], [.1, .81], [.7, .81], [1.1, .832], [1.4, .815], [1.7, .735], [1.95, .625], [2.12, .525], [2.2, .47]], r: z => .085 + .05 * ss(1.6, 2.1, z),
      crown: [[-2.1, .0], [-1.5, .005], [-.5, .02], [.5, .03], [1.2, .012], [1.8, .035], [2.05, .03], [2.2, 0]], ce: 2, bump: (x, z) => -.042 * gau(x - .56, .13) * ss(.55, .95, z) * ss(1.95, 1.5, z) - .055 * gau(x - .42, .2) * ss(-1.15, -1.5, z) * ss(-2.2, -1.9, z) + .02 * gau(x, .14) * ss(1.3, 1.8, z) * ss(2.04, 1.8, z) };
    D.cab = { yref: 1.0, zF: [[.72, 1.26], [.85, 1.05], [1.0, .74], [1.1, .47], [1.17, .22]], zR: [[.7, -2.0], [1.3, -1.97]], sF: y => D.cab.zF_(y) - .36, sR: -1.72, nF: [2.9, 2.15], nR: [2.4, 2.2],
      hw: (() => { const f = T.curve([[.80, .795], [.90, .775], [1.02, .705], [1.12, .615], [1.2, .52]]); return (z, y) => f(y) * (1 - .52 * ss(-.15, -1.95, z)) - .10 * Math.max(0, z) ** 2; })(),
      yt: [[-2.0, .835], [-1.7, .895], [-1.3, .985], [-.9, 1.07], [-.5, 1.13], [-.1, 1.155], [.3, 1.145]], r: .07, crown: .052, ce: 2.1 };
    D.win = [[[.66, .868, .03], [-.10, .872, .05], [-.33, 1.065, .05], [.30, 1.105, .05]]]; D.wsM = .02; D.rwM = .1; D.roofM = .03;
    D.lines = { side: [[[.60, .84], [.78, .74], [.86, .60], [.84, .42], [.70, .235], [-.30, .19], [-.42, .32], [-.36, .52], [-.28, .72], [-.20, .84]], [[-.28, .72], [-.9, .76], [-1.0, .74]], [[-1.76, .56], [-1.98, .62]]],
      top: [[[2.19, .0], [2.0, .0]], [[2.02, .30], [1.75, .43], [1.35, .60], [1.02, .69]], [[2.02, .30], [2.10, .12], [2.12, 0]], [[-.62, .86], [-.62, .4]]], front: [], rear: [[[0, .745], [.6, .745], [.95, .70]]], cap: [] };
    D.hz = [1.10, 1.98, .46]; D.dash = [.86, .80]; D.mir = [.62, .92, .83]; D.wing = { z: -1.98, w: .72, roof: 0 }; D.plateR = [.445, -2.2]; D.exh = [[-.055, .60, .04, -2.23], [.055, .60, .04, -2.23]];
  },
  faces(T, a) {
    const { rpoly, ss } = T, { D, bag, body, B, open, lamp, front, rear, zr, kit } = a;
    // ön ağız
    open(body, rpoly([[-.1, .10], [.88, .10], [.93, .20], [.86, .335], [.64, .385], [.30, .370], [-.1, .335]], .05), .20, front, 'under', { rim: .008 });
    // arka: siyah dev açıklık
    open(body, B(rpoly([[-.1, .10], [.70, .10], [.68, .28], [.85, .40], [.90, .52], [.78, .635], [.50, .685], [-.1, .685]], .06)), .10, rear, 'grille', { rim: .010 });
    // stop: ince, yukarı kıvrık damla
    const L = rpoly([[.52, .722, .02], [.60, .705, .02], [.86, .735, .05], [1.02, .800, .03], [.98, .826, .04], [.76, .790, .06]], .02); lamp(B(L), .03, rear, 'tailLens', 'under', { grow: .009 });
    D.headP = [[.70, .60, 1.86]]; D.tailP = [[.70, .765, zr(.70, .765)]]; a.A.tailL = L;
  },
  cut(T, a) {
    const { rpoly } = T, { bag, body, cab, D, open } = a, S = P => P.map(q => [body.uz(q[0], q[1]), q[1], q[2]]);
    // kapı arkası hava girişi
    { const P = rpoly([[-.385, .535], [-.62, .600], [-.90, .675], [-.90, .60], [-.80, .42], [-.66, .285], [-.52, .235], [-.44, .30]], .03).map(q => [body.uz(q[0], q[1]), q[1]]); open(body, P, .10, [-1, 0, -.15], 'grille', { rim: .010 }); }
    // ön çamurluk arkasındaki kıvrık yarık
    { const C = [[.66, .795], [.80, .72], [.875, .60], [.865, .46], [.80, .34]], o = []; const w = [.004, .010, .016, .014, .004]; C.forEach((q, i) => o.push([q[0] + w[i], q[1] + w[i] * .5])); for (let i = 4; i >= 0; i--) o.push([C[i][0] - w[i], C[i][1] - w[i] * .5]); { const Q = rpoly(o, .02).map(q => [body.uz(q[0], q[1]), q[1]]); body.refine(Q); body.refine(Q, { min: .008 }); } open(body, rpoly(o, .02).map(q => [body.uz(q[0], q[1]), q[1]]), .05, null, 'under', {}); }
    // farlar
    const Y = a.A.Y = topSkin(body, 1.05, 2.2);
    topCut(T, body, bag, rpoly(HL, .02), .055, 'under', { rim: .006, keep: 'lens', dir: [0, -.8, -.6] });
    // kaput orta hava çıkışı (V dudak) ve çamurluk panjurları
    if (!bag.m.hood && !bag.m.carbon) topCut(T, body, bag, rpoly([[1.56, -.2], [1.56, 0], [1.44, .20], [1.24, .30], [1.21, .28], [1.33, .16], [1.38, 0], [1.38, -.2]], .02), .05, 'under', { rim: .006, dir: [0, -.8, -.6], from: '*' });
    { const P = rpoly([[1.52, .66], [1.50, .74], [1.13, .81], [1.11, .69]], .03); const i = topCut(T, body, bag, P, .03, 'under', { rim: .006, rimMat: 'carbon' }); }
    // kabin dibi: arka yarıda fitil yok
    for (const q of cab.t) if (q.j < 2 && q.m === 'trim' && !q.s && cab.v[q.v[0]].z < -.36) q.m = 'paint';
    // A direği siyah: camlar tek bant
    { const u0 = cab.uF - D.wsM - .01, u1 = cab.uz(.52, .95), y = .86; { const L = [[.665, .84], [.245, 1.125]].map(q => [cab.uz(q[0], q[1]), q[1]]), w = .017, P = [[L[0][0] - w, L[0][1]], [L[0][0] + w, L[0][1]], [L[1][0] + w, L[1][1]], [L[1][0] - w, L[1][1]]]; cab.refine(P, { from: 'glass', min: .03 }); cab.carve(P, 'trim', { from: 'glass' }); }
      for (const q of cab.t) if (q.m === 'paint' && !q.s) { const w = cab.v[q.v[0]]; if (w.z > .42 && w.y < .95) q.m = 'trim'; } cab.carve([[u0, .80], [cab.uz(.60, .87), .80], [cab.uz(.27, 1.10), 1.112], [u0, 1.125]], 'trim'); }
    // tavan: siyah karbon panel + motor camına inen omurga
    const roof = rpoly([[.42, -.2], [.42, .60], [-.02, .60], [-.38, .50], [-.42, -.2]], .05); cab.refine(roof, { sheet: 1, min: .05 }); cab.carve(roof, 'carbon', { sheet: 1 });
    const sp = rpoly([[-.40, -.2], [-.40, .235], [-1.05, .215], [-1.93, .15], [-1.96, -.2]], .03); cab.refine(sp, { sheet: 1, min: .04 }); cab.carve(sp, 'carbon', { sheet: 1 });
    for (const P of [[[-.50, -.2], [-.50, .185], [-1.02, .175], [-1.02, -.2]], [[-1.22, -.2], [-1.22, .165], [-1.72, .125], [-1.72, -.2]]]) { const i = cab.carve(rpoly(P, .04), 'glass', { sheet: 1, from: 'carbon' }); cab.recess(i, .02, [0, -1, 0], bag, 'trim', null, { keep: true }); }
    // çeyrek panel üstü küçük kanal
    { const P = rpoly([[-.62, .875], [-1.10, .885], [-.98, .925], [-.66, .955]], .02).map(q => [cab.uz(q[0], q[1]), q[1]]); }
  },
  post(T, a) {
    const { rpoly, blank, extrudeX, blob, box, M4, revolve, FOIL, lerp, ss, gau, lampCup, PI, sweep } = T, { D, kit, bag, body, cab, at, zf, zr, spoiler } = a, h = H3(T), up = [0, 1, 0];
    // --- far içi
    for (const [z, x, r] of [[1.945, .612, .026], [1.865, .672, .027], [1.775, .728, .025]]) { const y = a.A.Y(x, z) - .030; bag.add('chrome', blob(r * 2.3, r * 1.5, r * 2.6, .7, 10), M4(x, y - .012, z), true); bag.add('head', blob(r * 1.35, r * 1.2, r * 1.35, .9, 10), M4(x, y + .004, z + .008), true); }
    { const P = h.smooth([[2.005, .567], [1.90, .612], [1.75, .682], [1.60, .782], [1.51, .850]], 5).map(q => [q[1], a.A.Y(q[1], q[0]) - .010, q[0]]); bag.add('head', h.ribbon(P, up, h.half(.007, .006, 4)), null, true); }
    // --- ön splitter: gövdeyi aşan karbon tepsi, uçları yukarı kıvrık
    { const n = 36, top = [], bot = [], edge = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, x = t * .985, e = Math.abs(t), z1 = 2.365 - .50 * Math.pow(e, 2.6) - .02 * T.gau(t, .12), up1 = .055 * ss(.80, 1, e), z0 = 1.62, y0 = .098; const T1 = [], B1 = []; for (let k = 0; k <= 6; k++) { const f = k / 6, z = lerp(z0, z1, f); T1.push([x, y0 + .016 + .072 * Math.max(0, 1 - f * 1.6) * ss(1, .7, e) + up1 * f * .8 + .010 * f * f, z]); B1.push([x, y0 + up1 * f * .8 + .010 * f * f, z]); } top.push(T1); bot.push(B1); edge.push([T1[6], B1[6]]); }
      bag.add('carbon', h.surf(top, up)); bag.add('carbon', h.surf(bot, [0, -1, 0])); bag.add('carbon', h.surf(edge, [0, 0, 1])); for (const s of [0, n]) bag.add('carbon', h.surf([top[s], bot[s]], [s ? 1 : -1, 0, 0]));
      bag.add('carbon', h.slab(rpoly([[1.86, .10], [2.02, .115], [1.99, .205], [1.80, .235], [1.76, .11]], .03), 0, .010), new T.THREE.Matrix4().makeBasis(h.V(0, 0, 1), up_(T), h.V(1, 0, 0)).setPosition(.965, 0, 0), true); // yan levha
      for (const x of [.27, .60]) bag.add('carbon', box(.010, .20, .24), M4(x, .20, 2.0 - x * .15), true); }
    // ağız kenarı üstünde kanatçık (canard)
    for (const [y, l] of [[.335, .30]]) { const P = []; for (let i = 0; i <= 14; i++) { const u = lerp(body.uz(1.98, y), body.uz(1.76, y), i / 14), q = at(u, y - .02 + .075 * (i / 14) ** 1.6, 0), n = body.at(u, y).n, w = .055 * Math.sin(Math.min(1, i / 14 * 1.5 + .1) * PI / 2); P.push([[q.x - n.x * .01, q.y, q.z - n.z * .01], [q.x + n.x * w, q.y + .006, q.z + n.z * w]]); } bag.add('carbon', h.surf(P, up), null, true); bag.add('carbon', h.surf(P.map(r => r.map(q => [q[0], q[1] - .005, q[2]])), [0, -1, 0]), null, true); }
    // burun: orta dikiş + arma
    { const y = .555, z = zf(0, y); const q = body.at(0, .5); bag.add('chrome', h.slab([[-.016, .02], [.016, .02], [.018, .0], [0, -.026], [-.018, 0]], 0, .004), M4(0, body.H(0, 2.02) + .001, 2.02, -PI / 2 + .55)); }
    // --- marşpiyel: dışa açılan karbon bıçak
    if (!kit) { const R = [], R2 = [], z0 = D.wb - D.Ra - .03, z1 = -D.wb + D.Rar + .03; for (let i = 0; i <= 26; i++) { const t = i / 26, z = lerp(z0, z1, t), x = body.hw(z, .20), w = (.055 + .06 * t) * (.25 + .75 * ss(0, .12, t)) * (1 - .7 * ss(.88, 1, t)), y = .105 + .045 * ss(.7, 1, t); R.push([[x - .05, .235 - .02 * t, z], [x + .006, .20 - .02 * t, z], [x + w * .6, y + .022, z], [x + w, y + .012, z]]); R2.push([[x + w, y + .012, z], [x + w, y, z], [x - .1, y - .004, z]]); } bag.add('carbon', h.surf(R, [.6, .8, 0]), null, true); bag.add('carbon', h.surf(R2, [.5, -.8, 0]), null, true); }
    // hava girişini bölen gövde rengi bıçak
    { const R = []; for (let i = 0; i <= 12; i++) { const t = i / 12, z = lerp(-.34, -.86, t), y = lerp(.475, .575, t), x = lerp(body.hw(-.36, .5), body.hw(-.9, .56), t) - .012; R.push([[x - .02, y + .016, z], [x + .014, y + .010, z], [x + .018, y, z], [x + .012, y - .008, z], [x - .03, y - .010, z]]); } bag.add('carbon', h.surf(R, [1, .3, 0]), null, true); }
    // --- aynalar: ince sap üstünde damla
    { const x = .905, y = .985, z = .60; bag.add('paint', blank(blob(.215, .115, .135, .8, 16)), M4(x, y, z, 0, .15, .10), true); bag.add('chrome', blob(.175, .085, .012, .8, 12), M4(x - .004, y, z - .066, 0, .15, .10), true); bag.add('trim', h.tube([[.735, .845, .69], [.80, .87, .665], [.86, .925, .625]], .013), null, true); }
    // --- arka: difüzör, çıtalar, egzoz
    const zb = zr(0, .5);
    for (const [y, l] of [[.545, .84], [.405, .76]]) bag.add('carbon', sweep(body, body.U - l, body.U, y, [[y - .008, -.09], [y - .010, -.012], [y, -.004], [y + .008, -.014], [y + .008, -.09]], { n: 22, lift: u => .03 * ss(.2, .8, (body.U - u) / l) }), null, true);
    { const O = rpoly([[-.185, .635], [.185, .635], [.205, .60], [.145, .545], [-.145, .545], [-.205, .60]], .03), I = rpoly([[-.155, .620], [.155, .620], [.168, .598], [.125, .562], [-.125, .562], [-.168, .598]], .024); bag.add('chrome', h.slab(O, zr(0, .6) + .022, .12, [I], .004)); bag.add('under', h.slab(I, zr(0, .6) + .10, .01)); bag.add('carbon', box(.014, .06, .14), M4(0, .59, zr(0, .6) + .075)); }
    { const F = h.thick(h.smooth([[0, .315], [.30, .315], [.52, .305], [.60, .255], [.665, .10]], 5), .018); bag.add('carbon', h.slab(F, zr(0, .3) - .02, .30), null, true); bag.add('under', h.surf([[[0, .31, -2.16], [.60, .29, -2.13]], [[0, .11, -1.55], [.60, .11, -1.55]]], [0, -1, 0]), null, true); for (const x of [.17, .40]) bag.add('carbon', h.slab([[-.004, .09], [.004, .09], [.004, .31], [-.004, .31]], -2.19, .42), M4(x, 0, 0), true); }
    bag.add('tail', sweep(body, body.U - .47, body.U - .33, .475, [[.466, -.05], [.466, -.03], [.480, -.03], [.480, -.05]], { n: 6 }), null, true); // arka sis
    { const g = h.word('JESKO', .034, { sl: .35 }); bag.add('plate', h.litW(g), M4(-.30, .612, zr(.36, .63) + .012, 0, PI + .16)); }
    bag.add('rev', box(.10, .018, .01), M4(0, .345, zr(0, .35) + .02));
    // stop: ışık çerçevesi (kontur) + iç şerit
    { const P = a.A.tailL, c = P.reduce((s, q) => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0]), Q = P.map(q => { const d = Math.hypot(q[0] - c[0], (q[1] - c[1]) * 3) || 1; return [q[0] + (c[0] - q[0]) * .06, q[1] + (c[1] - q[1]) * .22]; }); Q.push(Q[0]); const X = Q.map(q => body.at(body.U - q[0], q[1])), pt = X.map(q => [q.p.x - q.n.x * .008, q.p.y - q.n.y * .008, q.p.z - q.n.z * .008]), nn = X.map(q => [q.n.x, q.n.y, q.n.z]); bag.add('tail', h.ribbon(pt, nn, h.half(.0085, .006, 4)), null, true); const R = []; for (let i = 0; i <= 8; i++) { const q = body.at(body.U - lerp(.66, .92, i / 8), .748 + .037 * i / 8); R.push([q.p.x - q.n.x * .022, q.p.y, q.p.z - q.n.z * .022]); } bag.add('tail', h.ribbon(R, [.4, .1, -1], h.half(.012, .005, 4)), null, true); }
    // --- motor (cam altında)
    { bag.add('under', box(.42, .02, 1.45), M4(0, .80, -1.15, -.13)); for (const s of [-1, 1]) { bag.add('chrome', h.tube([[s * .11, .93, -.55], [s * .12, .92, -.8], [s * .10, .90, -1.02]], .035)); for (let i = 0; i < 4; i++) bag.add('chrome', h.tube([[s * .11, .92, -.58 - i * .12], [s * .05, .955, -.58 - i * .12], [0, .945, -.58 - i * .12]], .014, 6)); bag.add('carbon', box(.09, .05, .42), M4(s * .07, .85, -1.45, -.16)); } }
    // --- sabit bumerang kanat (tavandan gelen kollar)
    if (!spoiler) {
      const st = [], n = 32, W = .97, F = FOIL(.27, .10, -.10); for (let i = 0; i <= n; i++) { const x = lerp(-W, W, i / n), w = WING(x); st.push({ x, dz: w.z, dy: w.y, s: 1 - .22 * Math.pow(Math.abs(x) / W, 2), tw: -.06 }); } bag.add('carbon', extrudeX(F, st)); const F2 = FOIL(.085, .11, -.16); bag.add('paint', blank(extrudeX(F2, st.map(s => ({ ...s, dz: s.dz - .165 * s.s, dy: s.dy + .034, tw: -.35 }))))); // ana + flap
      { const w = WING(W), P = rpoly([[w.z + .30, w.y + .055, .01], [w.z + .02, w.y + .035, .05], [w.z - .30, w.y + .045, .02], [w.z - .33, w.y + .01, .02], [w.z - .22, w.y - .095, .02], [w.z + .06, w.y - .095, .03], [w.z + .13, w.y - .01, .04]], .02); bag.add('carbon', extrudeX(P, [{ x: -.006 }, { x: .006 }]), M4(W, 0, 0), true); bag.add('paint', blank(extrudeX(rpoly([[w.z + .30, w.y + .058, .01], [w.z + .02, w.y + .032, .05], [w.z - .30, w.y + .045, .02], [w.z - .33, w.y + .005, .02], [w.z + .06, w.y - .005, .04]], .02), [{ x: -.008 }, { x: .008 }])), M4(W, 0, 0), true); }
      for (const s of [-1, 1]) { const x = s * .30, R = [], t = .009, y0 = cab.H(.30, -.62); const P = rpoly([[-.60, cab.H(.3, -.60) + .004, .01], [-1.75, 1.165, .10], [-2.08, 1.160, .02], [-2.10, 1.135, .02], [-1.80, 1.085, .06], [-1.62, cab.H(.28, -1.50) - .03, .03], [-1.05, cab.H(.3, -1.05) - .03]], .03); bag.add('carbon', extrudeX(P, [{ x: x - t }, { x: x + t }])); }
    }
  },
  rimGeo(T, D, wAdd) {
    const { G, Bag, flipG, revolve, spokesRaw, toGeo, M4, PI } = T, w = D.tw + wAdd, rr = D.rr, X = w / 2, g = G(); g.c = []; const B = new Bag(); B.m.r = g; const K = [.075, .078, .085], cc = (q, j) => q[0] > X - .004 ? [.5, .5, .52] : K;
    B.add('r', flipG(revolve([[X - .012, rr + .006], [X, rr + .004], [X + .001, rr - .004], [X - .010, rr - .010], [X - .022, rr - .016], [X - .07, rr - .022], [-X * .7, rr - .034], [-X, rr - .01]], 48, { col: cc, crease: .8 })));
    const xl = X - .022, r1 = rr - .012, S = o => { const c0 = g.c.length; spokesRaw(g, 5, { rr: r1, xh: xl - .035, xl, ...o }); for (let i = c0; i < g.c.length; i++) g.c[i] *= o.k; };
    S({ w0: .056, wm: .040, w1: .074, th: .05, bev: .34, st: 9, r0: .05, k: .20 }); S({ w0: .020, wm: .013, w1: .026, th: .006, bev: .3, st: 9, r0: .06, xh: xl - .0325, xl: xl + .0025, k: .85 });
    const xh = xl - .030; B.add('r', flipG(revolve([[xh + .030, 0], [xh + .030, .018], [xh + .024, .021], [xh + .024, .030], [xh + .012, .034], [xh + .008, .052], [xh - .03, .068]], 24, { col: q => q[1] < .035 ? [.8, .8, .84] : [.2, .2, .22] }), 1)); for (let i = 0; i < 6; i++) { const A = i / 6 * 2 * PI; B.add('r', Object.assign(T.box(.012, .012, .012), { c: Array(72).fill(.9) }), M4(xh + .018, Math.cos(A) * .031, Math.sin(A) * .031, A)); }
    return toGeo(g);
  },
};
const up_ = T => new T.THREE.Vector3(0, 1, 0);

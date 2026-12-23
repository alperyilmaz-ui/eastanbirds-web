// Lamborghini Aventador SVJ — sert kırıklı kontrol ağı (Net) + izdüşümle oyma
/** Ağ: C[i][j] = [x,y,z]; i ön orta → yan → arka orta, j eşik → omuz → orta çizgi. Sert kırıkların iki yanına destek çizgisi konur. */
export function makeNet(T, C, { hc = [], hr = [], corner, dMax = .075, sup = .007, side = 4, yref = .5, blur, smooth }) {
  const { lerp } = T, nI = C.length, nJ = C[0].length, HC = new Set([0, nI - 1, ...hc]), HR = new Set([0, nJ - 1, ...hr]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]);
  // boyuna teğetler
  const tan = C.map((c, i) => c.map((p, j) => { const f = (a, b) => { const d = sub(C[b][j], C[a][j]), l = len(d) || 1e-6; return d.map(q => q / l); }; return f; }));
  const seg = (i, j, t) => { const a = C[i][j], b = C[i + 1][j], L = len(sub(b, a)); if (L < 1e-5) return a; const u = tan[i][j](i, i + 1), T0 = HC.has(i) ? [...u] : (() => { const q = tan[i][j](i - 1, i); return q.map((v, k) => (v + u[k]) / 2); })(), T1 = HC.has(i + 1) ? [...u] : (() => { const q = tan[i][j](i + 1, i + 2); return q.map((v, k) => (v + u[k]) / 2); })(); if (smooth) { if (!i && b[0] > .05) { T0[0] = 1; T0[1] = T0[2] = 0; } if (i === nI - 2 && a[0] > .05) { T1[0] = -1; T1[1] = T1[2] = 0; } } const t2 = t * t, t3 = t2 * t; return a.map((v, k) => v * (2 * t3 - 3 * t2 + 1) + T0[k] * L * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + T1[k] * L * (t3 - t2)); };
  const col = c => { const i = Math.min(nI - 2, Math.max(0, Math.floor(c))), t = c - i; return C[0].map((_, j) => seg(i, j, t)); };
  // satır boyunca: doğrusal ya da kübik
  const rowAt = (q, r) => { const j = Math.min(nJ - 2, Math.floor(r)), t = r - j, a = q[j], b = q[j + 1]; if (!smooth || t < 1e-6) return t < 1e-6 ? a : a.map((v, k) => lerp(v, b[k], t)); const L = len(sub(b, a)) || 1e-6, dir = (m, n) => { const d = sub(q[n], q[m]), l = len(d) || 1e-6; return d.map(v => v / l); }, u = dir(j, j + 1), av = (P, lp, Q, lq) => P.map((v, k) => (v * lq + Q[k] * lp) / (lp + lq)), T0 = HR.has(j) ? u : av(dir(j - 1, j), len(sub(a, q[j - 1])) || 1e-6, u, L), T1 = HR.has(j + 1) ? u : av(u, L, dir(j + 1, j + 2), len(sub(q[j + 2], b)) || 1e-6), t2 = t * t, t3 = t2 * t; return a.map((v, k) => v * (2 * t3 - 3 * t2 + 1) + T0[k] * L * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + T1[k] * L * (t3 - t2)); };
  const kS = smooth ? 5 : 1, dense = q => { if (!smooth) return q; const o = []; for (let i = 0; i <= (nJ - 1) * kS; i++) o.push(rowAt(q, i / kS)); return o; }, sideK = side * kS, nK = (nJ - 1) * kS + 1;
  const params = (n, H, L) => { const o = []; for (let i = 0; i < n - 1; i++) { const l = L(i), a = H.has(i) && i ? Math.min(.3, sup / l) : 0, b = H.has(i + 1) && i + 1 < n - 1 ? 1 - Math.min(.3, sup / l) : 1; o.push(i); if (a) o.push(i + a); const m = Math.max(1, Math.round((b - a) * l / dMax)); for (let k = 1; k < m; k++) o.push(i + lerp(a, b, k / m)); if (b < 1) o.push(i + b); } o.push(n - 1); return o; };
  const ci = params(nI, HC, i => Math.max(...C[i].map((p, j) => len(sub(C[i + 1][j], p))), .02)), rj = params(nJ, HR, j => Math.max(...C.map(c => len(sub(c[j + 1], c[j]))), .02));
  // sütun → p
  const [f, r] = corner, pc = c => c <= f ? c / f : c <= r ? 1 + (c - f) / (r - f) : 2 + (c - r) / (nI - 1 - r), cp = p => p <= 1 ? p * f : p <= 2 ? f + (p - 1) * (r - f) : r + (p - 2) * (nI - 1 - r);
  const memo = new Map(), colP = p => { const k = Math.round(p * 2e4); let q = memo.get(k); if (!q) memo.set(k, q = dense(col(cp(k / 2e4)))); return q; };
  const sideAt = (q, y, o) => { let j = 0; if (y <= q[0][1]) { o[0] = q[0][0]; o[2] = q[0][2]; } else { while (j < sideK - 1 && y > q[j + 1][1]) j++; const a = q[j], b = q[j + 1], t = Math.min(1, (y - a[1]) / (b[1] - a[1] || 1)); o[0] = lerp(a[0], b[0], t); o[2] = lerp(a[2], b[2], t); } o[1] = y; return o; };
  const topAt = (q, x) => { let j = sideK; while (j < nK - 2 && x < q[j + 1][0]) j++; const a = q[j], b = q[j + 1], t = Math.min(1, Math.max(0, (a[0] - x) / (a[0] - b[0] || 1))); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
  return { install(sh, matOf) {
    const v = [], t = [], uOf = [];
    sh.raw = (p, y, ins, o) => { sideAt(colP(Math.min(3, Math.max(0, p))), y, o); if (ins) { o[0] = Math.max(0, o[0] - ins); if (p < 1) o[2] -= ins * (1 - p); if (p > 2) o[2] += ins * (p - 2); } return o; }; sh.S = (p, y, o = [0, 0, 0]) => sh.raw(p, y, 0, o);
    { let px = 0, pz = 0; const o = [0, 0, 0]; for (let i = 0; i <= sh.M; i++) { sh.raw(i / sh.M * 3, yref, 0, o); if (i) sh.tab[i] = sh.tab[i - 1] + Math.hypot(o[0] - px, o[2] - pz); px = o[0]; pz = o[2]; } sh.U = sh.tab[sh.M]; sh.uF = sh.uOf(1); sh.uR = sh.uOf(2); }
    const pz = (z, y) => { let a = 0, b = 3; const o = [0, 0, 0]; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; sh.raw(m, y, 0, o); if (o[2] > z) a = m; else b = m; } return (a + b) / 2; };
    sh.hw = (z, y) => { const o = [0, 0, 0]; sh.raw(pz(z, y), y, 0, o); return o[0]; };
    sh.H = (x, z) => { x = Math.abs(x); let a = 0, b = 3, h = [0, 0]; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; h = topAt(colP(m), x); if (h[1] > z) a = m; else b = m; } return h[0]; }; sh.yt = z => { const q = colP(pz(z, .8)); return q[sideK][1]; }; sh.ring = z => colP(pz(z, .8))[sideK][0];
    const N = rj.length; ci.forEach((c, a) => { const q = col(c), u = sh.uOf(pc(c)); rj.forEach(r => { const o = rowAt(q, r); v.push({ x: Math.max(0, o[0]), y: o[1], z: o[2], u, nx: 0, ny: 0, nz: 0 }); }); });
    for (let a = 0; a < ci.length - 1; a++) for (let b = 0; b < N - 1; b++) { const j = Math.floor(rj[b] + 1e-6), i = Math.floor(ci[a] + 1e-6), s = j >= side ? 1 : 0, m = matOf(i, j), k = a * N + b, d = (x, y) => Math.hypot(v[x].x - v[y].x, v[x].y - v[y].y, v[x].z - v[y].z); if (d(k, k + N) + d(k + 1, k + N + 1) < 1e-4) continue; if (d(k + 1, k + N + 1) > 1e-5) t.push({ v: [k, k + N + 1, k + 1], s, m, j: 5 }); if (d(k, k + N) > 1e-5) t.push({ v: [k, k + N, k + N + 1], s, m, j: 5 }); }
    sh.v = v; sh.t = t; normals(sh);
    if (blur) { const A = ci.length, out = new Float64Array(A * 3); for (let b = 0; b < N; b++) { let any = 0; for (let a = 0; a < A; a++) { const w = v[a * N + b], sg = blur(ci[a], rj[b]); let x = w.nx, y = w.ny, z = w.nz; if (sg) { any = 1; x = y = z = 0; for (const d of [-1, 1]) { let L = 0, k = a; if (d > 0) k = a + 1; for (let pr = v[a * N + b]; k >= 0 && k < A && blur(ci[k], rj[b]); k += d) { const q = v[k * N + b]; L += Math.hypot(q.x - pr.x, q.y - pr.y, q.z - pr.z); pr = q; if (L > sg * 2.5) break; const k0 = v[Math.max(0, k - 1) * N + b], k1 = v[Math.min(A - 1, k + 1) * N + b], g = Math.exp(-L * L / (sg * sg)) * (Math.hypot(k1.x - k0.x, k1.y - k0.y, k1.z - k0.z) + 1e-5); x += q.nx * g; y += q.ny * g; z += q.nz * g; } } } const l = Math.hypot(x, y, z) || 1; out[a * 3] = x / l; out[a * 3 + 1] = y / l; out[a * 3 + 2] = z / l; } if (any) for (let a = 0; a < A; a++) { const w = v[a * N + b]; w.nx = out[a * 3]; w.ny = out[a * 3 + 1]; w.nz = out[a * 3 + 2]; } } }
    return sh; } };
}
/** alan ağırlıklı normaller (konuma göre kaynaklı) */
export function normals(sh, tris = sh.t) {
  const v = sh.v, K = new Map(), id = v.map(w => { const k = Math.round(w.x * 5e4) + '_' + Math.round(w.y * 5e4) + '_' + Math.round(w.z * 5e4); let n = K.get(k); if (!n) K.set(k, n = [0, 0, 0]); return n; });
  for (const q of tris) { const [A, B, D] = q.v.map(i => v[i]), ax = B.x - A.x, ay = B.y - A.y, az = B.z - A.z, bx = D.x - A.x, by = D.y - A.y, bz = D.z - A.z, nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; for (const i of q.v) { const n = id[i]; n[0] += nx; n[1] += ny; n[2] += nz; } }
  v.forEach((w, i) => { const n = id[i]; let x = w.x < 1e-4 ? 0 : n[0], l = Math.hypot(x, n[1], n[2]); if (l < 1e-13) return; w.nx = x / l; w.ny = n[1] / l; w.nz = n[2] / l; });
}
/** İzdüşüm düzleminde refine + carve. ax: v → [a,b]; sel(üçgen merkezi+normali) */
export function projCarve(sh, P, ax, mat, { from = 'paint', grow = 0, sel, passes = 3, min = .032 } = {}) {
  const V = sh.v, W = V.map(ax); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [a, b] of P) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); } x0 -= grow + .03; x1 += grow + .03; y0 -= grow + .03; y1 += grow + .03; for (const w of V) { w.U = w.u; w.Y = w.y; }
  for (const q of sh.t) { q.j = (q.j % 100) + 100 * q.s; const [a, b, c] = q.v.map(i => W[i]); if (q.m !== from || Math.max(a[0], b[0], c[0]) < x0 || Math.min(a[0], b[0], c[0]) > x1 || Math.max(a[1], b[1], c[1]) < y0 || Math.min(a[1], b[1], c[1]) > y1) { q.s = 7; continue; } const [A, B, D] = q.v.map(i => V[i]); const n = [(B.y - A.y) * (D.z - A.z) - (B.z - A.z) * (D.y - A.y), (B.z - A.z) * (D.x - A.x) - (B.x - A.x) * (D.z - A.z), (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x)], l = Math.hypot(...n) || 1; q.s = !sel || sel({ x: (A.x + B.x + D.x) / 3, y: (A.y + B.y + D.y) / 3, z: (A.z + B.z + D.z) / 3, nx: n[0] / l, ny: n[1] / l, nz: n[2] / l }) ? 0 : 7; }
  V.forEach((w, i) => { w.u = W[i][0]; w.y = W[i][1]; });
  let ins = []; try { for (let i = 0; i < passes; i++) sh.refine(P, { from, grow, min }); if (mat) ins = sh.carve(P, mat, { from, grow }); } finally { for (const w of sh.v) { w.u = w.U; w.y = w.Y; } for (const q of sh.t) q.s = Math.floor(q.j / 100); }
  return ins;
}
/** a→b çubuk */
export function bar(T, bag, mat, a, b, w, h, up = [0, 1, 0], mir = true) { const V = T.THREE.Vector3, A = new V(...a), B = new V(...b), z = B.clone().sub(A), L = z.length(); z.normalize(); const x = new V(...up).cross(z).normalize(), y = z.clone().cross(x), M = new T.THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(.5)); const g = T.box(w, h, L); bag.add(mat, mat === 'paint' ? T.blank(g) : g, M, mir); }
/** düzlemsel çokgen levha: P 3B noktalar, d: kalınlık vektörü */
export function slab(T, bag, mat, P, d, mir = true) {
  const g = T.G(), V = T.THREE.Vector3, n = P.length, nn = new V(); for (let i = 0; i < n; i++) nn.add(new V(...P[i]).cross(new V(...P[(i + 1) % n]))); nn.normalize(); const ax = Math.abs(nn.x) > .7 ? [1, 2] : Math.abs(nn.y) > .7 ? [0, 2] : [0, 1], tr = T.THREE.ShapeUtils.triangulateShape(P.map(q => new T.THREE.Vector2(q[ax[0]], q[ax[1]])), []); const D = new V(...d), sg = nn.dot(D) > 0 ? -1 : 1, c = P.reduce((s, q) => s.add(new V(...q)), new V()).multiplyScalar(1 / n);
  for (const s of [0, 1]) { const b = g.p.length / 3, k = s ? -sg : sg; for (const q of P) { g.p.push(q[0] + d[0] * s, q[1] + d[1] * s, q[2] + d[2] * s); g.n.push(nn.x * k, nn.y * k, nn.z * k); g.uv.push(q[2], q[0] + q[1]); } for (const t of tr) g.i.push(b + t[0], b + t[1], b + t[2]); }
  for (let i = 0; i < n; i++) { const a = new V(...P[i]), e = new V(...P[(i + 1) % n]), m = e.clone().sub(a).cross(D).normalize(); const mid = a.clone().add(e).multiplyScalar(.5).sub(c); if (n < 5 ? m.dot(mid) < 0 : false) m.negate(); else if (n >= 5) { const t = e.clone().sub(a).cross(nn).normalize(); if (m.dot(t) < 0) m.negate(); } const b = g.p.length / 3; for (const q of [a, e, e.clone().add(D), a.clone().add(D)]) { g.p.push(q.x, q.y, q.z); g.n.push(m.x, m.y, m.z); g.uv.push(q.z, q.y); } g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  T.flipG(g); bag.add(mat, mat === 'paint' ? T.blank(g) : g, null, mir);
}
/** jant gövdesi: çember + göbek; fn(S, xl, r1) kolları ekler */
export function rimBase(T, D, wAdd, { dish = .012, hub = .05, fn, col = [1, 1, 1], nut = [.12, .12, .13] }) {
  const w = D.tw + wAdd, rr = D.rr, X = w / 2, g = T.G(); g.c = []; const B = new T.Bag(); B.m.r = g; const cc = q => q[0] < X - .03 - dish ? [.16, .16, .17] : [1, 1, 1];
  B.add('r', T.flipG(T.revolve([[X - .012, rr + .006], [X, rr + .004], [X + .001, rr - .005], [X - .006, rr - .011], [X - .012 - dish, rr - .017], [X - .05 - dish, rr - .022], [-X * .7, rr - .03], [-X, rr - .01]], 48, { col: cc, crease: .8 }), 0));
  const xl = X - .014 - dish, r1 = rr - .014; const S = (o, c) => { const k = g.c.length; T.spokes(g, o.n, { rr: r1, xh: xl - .012, xl, w0: .05, w1: .05, ...o }); if (c) for (let i = k; i < g.c.length; i += 3) { g.c[i] *= c[0]; g.c[i + 1] *= c[1]; g.c[i + 2] *= c[2]; } }; fn(S, xl, r1, B);
  const xh = xl - .02; B.add('r', T.flipG(T.revolve([[xh + .03, 0], [xh + .03, hub * .30], [xh + .024, hub * .34], [xh + .024, hub * .60], [xh + .012, hub * .66]], 6, { col: () => nut }), 1)); B.add('r', T.flipG(T.revolve([[xh + .012, hub * .6], [xh + .012, hub * .95], [xh + .004, hub * 1.1], [xh - .03, hub * 1.2]], 28, { col: () => col }), 1));
  return T.toGeo(g);
}
/** kit 2 çamurluk eklerini eski kabuktan yeni ağ yüzeyine kaydır */
export const fit = (gs, hw0, sh) => { for (const g of gs) for (let i = 0; i < g.p.length; i += 3) { const x = g.p[i], y = Math.max(.2, g.p[i + 1]), z = g.p[i + 2]; g.p[i] += Math.sign(x) * (sh.hw(z, y) - hw0(z, y)); } };
/** oyuk açıcı üreteci */
export const holer = (T, body, bag) => (P, ax, sel, depth, dir, floor, { rim = 0, r = .008, wall = 'trim', from = 'paint', keep } = {}) => { P = T.rpoly(P, r); if (rim) projCarve(body, P, ax, 'trim', { grow: rim, sel, from }); const ins = projCarve(body, P, ax, keep || 'x', { from: rim ? 'trim' : from, sel, passes: rim ? 1 : 3 }); body.recess(ins, depth, dir, bag, wall, floor, { keep: !!keep }); if (!keep) body.drop('x'); return ins; };
const GL = { P: [[0, 0, 0, 1], [0, 1, .8, 1], [.8, 1, 1, .85], [1, .85, 1, .6], [1, .6, .8, .45], [.8, .45, 0, .45]], O: [[.15, 0, .85, 0], [.85, 0, 1, .15], [1, .15, 1, .85], [1, .85, .85, 1], [.85, 1, .15, 1], [.15, 1, 0, .85], [0, .85, 0, .15], [0, .15, .15, 0]], R: [[0, 0, 0, 1], [0, 1, .8, 1], [.8, 1, 1, .85], [1, .85, 1, .6], [1, .6, .8, .45], [.8, .45, 0, .45], [.55, .45, 1, 0]], S: [[0, 0, .85, 0], [.85, 0, 1, .15], [1, .15, 1, .4], [1, .4, .85, .52], [.85, .52, .15, .52], [.15, .52, 0, .65], [0, .65, 0, .85], [0, .85, .15, 1], [.15, 1, 1, 1]], C: [[1, 0, .15, 0], [.15, 0, 0, .15], [0, .15, 0, .85], [0, .85, .15, 1], [.15, 1, 1, 1]], H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, .5, 1, .5]], E: [[1, 0, 0, 0], [0, 0, 0, 1], [0, 1, 1, 1], [0, .5, .9, .5]], V: [[0, 1, .5, 0], [.5, 0, 1, 1]], J: [[.4, 1, 1, 1], [1, 1, 1, .15], [1, .15, .85, 0], [.85, 0, .15, 0], [.15, 0, 0, .2]] };
/** çizgi harflerle yazı: at(a,b) → 3B nokta (a sağa, b yukarı) */
export function letters(T, bag, mat, s, at, h, w, gap, th, dep, up) { const W = s.length * w + (s.length - 1) * gap; [...s].forEach((c, i) => { const x0 = -W / 2 + i * (w + gap); for (const [a, b, e, f] of GL[c]) { const p = [x0 + a * w, b * h], q = [x0 + e * w, f * h], L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = th * .45 / L, dx = (q[0] - p[0]) * k, dy = (q[1] - p[1]) * k; bar(T, bag, mat, at(p[0] - dx, p[1] - dy), at(q[0] + dx, q[1] + dy), th, dep, up, false); } }); }
export const SIDE = w => [-w.z, w.y], TOP = w => [w.z, w.x], FRONT = w => [w.x, w.y], Sm = P => P.map(q => [-q[0], q[1], q[2]]);
/* ------------------------------------------------------------------ SVJ */
const F3 = (z, ...P) => P.map(q => [q[0], q[1], z + (q[2] || 0)]);
const COLS = kit => [
  [[0, .12, 2.36], [0, .20, 2.43], [0, .34, 2.455], [0, .455, 2.43], [0, .470, 2.41], [0, .471, 2.409], [0, .472, 2.408], [0, .473, 2.407]],
  [[.30, .12, 2.34], [.32, .20, 2.41], [.32, .345, 2.43], [.31, .462, 2.395], [.30, .478, 2.375], [.21, .483, 2.372], [.10, .483, 2.376], [0, .488, 2.376]],
  [[.60, .12, 2.24], [.63, .20, 2.32], [.63, .355, 2.33], [.60, .478, 2.27], [.575, .505, 2.23], [.40, .528, 2.23], [.18, .522, 2.24], [0, .535, 2.24]],
  [[.81, .12, 2.08], [.85, .20, 2.16], [.86, .37, 2.15], [.83, .520, 2.06], [.79, .566, 2.02], [.52, .590, 2.02], [.22, .580, 2.02], [0, .595, 2.02]],
  [[.90, .12, 1.86], [.96, .20, 1.93], [.972, .38, 1.93], [.955, .60, 1.82], [.895, .655, 1.78], [.59, .632, 1.78], [.26, .625, 1.78], [0, .642, 1.78]],
  F3(1.66, [.93, .12], [.985, .21], [1.0, .42], [.990, .672], [.895, .725], [.61, .678], [.28, .664], [0, .682]),
  F3(1.50, [.94, .12], [.995, .22], [1.008, .45], [1.0, .725], [.89, .775], [.64, .722], [.29, .704], [0, .722]),
  F3(1.30, [.94, .12], [.995, .23], [1.010, .47], [1.002, .765], [.89, .813], [.66, .764], [.30, .748], [0, .767]),
  F3(1.08, [.93, .12], [.985, .23], [1.005, .49], [.995, .778], [.89, .838], [.68, .797], [.31, .792], [0, .812]),
  F3(.86, [.92, .12], [.975, .22], [.965, .50], [.978, .765], [.895, .835], [.695, .842], [.33, .868], [0, .884]),
  F3(.62, [.92, .12], [.985, .22], [.930, .50], [.965, .755], [.885, .838], [.665, .932], [.34, .957], [0, .970]),
  F3(.30, [.92, .12], [.995, .22], [.905, .51], [.955, .755], [.875, .848], [.612, 1.034], [.35, 1.060], [0, 1.070]),
  F3(.02, [.93, .12], [1.0, .22], [.905, .52], [.955, .765], [.870, .862], [.570, 1.092], [.35, 1.118], [0, 1.124]),
  F3(-.25, [.94, .12], [1.01, .23], [.930, .54], [.965, .778], [.875, .882], [.545, 1.102], [.35, 1.126], [0, 1.128]),
  F3(-.50, [.95, .12], [1.02, .24], [.985, .56], [.995, .795], [.895, .906], [.540, 1.092], [.355, 1.112], [0, 1.108]),
  F3(-.75, [.955, .12], [1.03, .25], [1.030, .58], [1.025, .812], [.930, .928], [.560, 1.068], [.36, 1.080], [0, 1.070]),
  F3(-.96, [.96, .13], [1.035, .26], [1.046, .59], [1.040, .826], [.950, .940], [.590, 1.042], [.365, 1.044], [0, 1.030]),
  F3(-1.15, [.96, .13], [1.035, .26], [1.049, .60], [1.045, .836], [.958, .948], [.615, 1.018], [.37, 1.012], [0, .996]),
  F3(-1.35, [.96, .14], [1.035, .27], [1.049, .60], [1.045, .845], [.958, .952], [.640, .994], [.38, .982], [0, .964]),
  F3(-1.60, [.96, .16], [1.03, .28], [1.044, .60], [1.040, .850], [.952, .952], [.668, .972], [.39, .952], [0, .934]),
  F3(-1.85, [.95, .19], [1.02, .30], [1.032, .58], [1.026, .852], [.940, .948], [.695, .956], [.40, .930], [0, .912]),
  F3(-2.08, [.93, .21], [1.0, .32], [1.012, .57], [1.005, .856], [.925, .942], [.720, .945], [.41, .916], [0, .900]),
  [[.90, .22, -2.18], [.965, .34, -2.24], [.975, .56, -2.29], [.965, .862, -2.31], [.905, .932, -2.29], [.735, .936, -2.29], [.42, .908, -2.29], [0, .894, -2.28]],
  [[.68, .22, -2.22], [.73, .34, -2.29], [.735, .56, -2.35], [.735, .872, -2.38], [.72, .925, -2.365], [.60, .926, -2.36], [.35, .906, -2.36], [0, .894, -2.35]],
  [[.38, .22, -2.24], [.40, .34, -2.31], [.40, .56, -2.37], [.40, .872, -2.405], [.40, .912, -2.395], [.33, .910, -2.394], [.18, .902, -2.393], [0, .896, -2.39]],
  [[0, .22, -2.25], [0, .34, -2.32], [0, .56, -2.38], [0, .872, -2.41], [0, .900, -2.402], [0, .8995, -2.401], [0, .899, -2.4005], [0, .8985, -2.40]],
];
const sideN = q => q.nx > .25, topN = q => q.ny > .3, frontN = q => q.nz > .2, rearN = q => q.nz < -.2;
export default {
  tw: .262, rr: .266, ra: .040, rear: { w: 1.36, r: 1.03 },
  skip: ['rearWindow', 'pillar', 'sills', 'mirrors', 'handles', 'wipers', 'exhaust', 'interior', 'plateF'],
  rimGeo(T, D, wAdd) { const { PI } = Math; return rimBase(T, D, wAdd, { dish: .014, hub: .05, nut: [.5, .06, .06], fn: (S, xl, r1) => { S({ n: 5, w0: .062, w1: .044, xh: xl - .034, xl: xl - .010, r0: .04, r1: r1 * .56, th: .04, bev: .34, cv: 1.1 }); for (const s of [-1, 1]) { S({ n: 5, w0: .034, w1: .040, off: s * .05, slant: s * .33, xh: xl - .012, xl, r0: r1 * .50, th: .036, bev: .34, cv: 1 }); S({ n: 5, w0: .020, w1: .024, off: PI / 5 + s * .53, slant: -s * .36, xh: xl - .026, xl: xl - .004, r0: .05, th: .028, bev: .3, cv: 1 }); } } }); },
  def(T, D, kit) {
    const { add } = T, C = COLS(kit); D.net = C;
    D.body = { yref: .5, zF: [[.12, 2.36], [.37, 2.45], [.5, 2.42], [.8, 2.0]], zR: [[.2, -2.25], [.5, -2.38], [.9, -2.40]], sF: 1.95, sR: -2.2, nF: [2.6, 2.4], nR: [6, 2.6], hw: (z, y) => 1.0 + .047 * T.ss(0, -.9, z), yb: z => .125, yt: [[-2.3, .92], [-1.3, .95], [0, .86], [.9, .82], [1.4, .78], [2.0, .6], [2.4, .5]], r: .02, crown: .01, ce: 2 };
    D.cab = { yref: .95, zF: [[.8, .92], [.95, .58], [1.1, .02], [1.13, -.1]], zR: [[.8, -.95], [1.0, -.8], [1.1, -.62], [1.13, -.5]], sF: y => D.cab.zF_(y) - .2, sR: y => D.cab.zR_(y) + .1, nF: [5, 2.5], nR: [5, 2.5], hw: T.cabHW([[.85, .84], [1.0, .68], [1.12, .55]], .1), yt: 1.11, r: .03, crown: .02, ce: 2 };
    D.win = [[[.66, .86], [-.50, .92], [-.45, 1.05], [.10, 1.06]]]; D.wsM = .05; D.rwM = .1; D.roofM = .04;
    D.lines = { side: [[[.80, .835], [.845, .60], [.72, .235], [-.33, .245], [-.43, .48], [-.49, .93]]], top: [[[2.14, 0], [2.10, .40], [1.72, .60], [1.12, .675]]], rear: [], front: [] };
    D.hz = [1.12, 2.16, .56]; D.dash = [.62, .78]; D.mir = [.5, .9, .8]; D.handle = []; D.wing = { z: -2.20, w: .80, roof: 0 }; D.plateF = [.30, 2.44]; D.plateR = [.505, -2.46]; D.exh = [[.085, .655, .058, -2.50], [-.085, .655, .058, -2.50]];
  },
  faces(T, a) {
    const { D, body, bag, cab, kit } = a, { M4, PI, rpoly } = T, wb = D.wb;
    const old = [], hw0 = body.hw; for (const k in bag.m) { if (D.kit === 2 && (k === 'paint' || k === 'chrome')) old.push(bag.m[k]); else delete bag.m[k]; } cab.t = [];
    const net = makeNet(T, D.net, { hc: [2, 3, 4, 22, 23], hr: [1, 2, 3, 4, 5, 6], corner: [4, 22], side: 4, dMax: .085, blur: (c, r) => r >= 5 ? .10 : r > 3 && c >= 4 ? .08 : 0 });
    net.install(body, (i, j) => j === 0 ? 'carbon' : j >= 4 && i >= 8 ? 'keep' : 'paint');
    fit(old, hw0, body);
    // çamurluklar
    for (const zc of [wb, -wb]) { const R = zc > 0 ? D.R : D.Rr, Ra = zc > 0 ? D.Ra : D.Rar, P = []; for (let i = 0; i <= 44; i++) { const q = -.02 + i / 44 * (PI + .04); P.push([-(zc + Math.cos(q) * Ra), R + Math.sin(q) * Ra]); } P.push([-(zc - Ra), .02], [-(zc + Ra), .02]);
      const sel = q => q.nx > .1 && q.x > .6, ins = [...projCarve(body, P, SIDE, 'x', { sel }), ...projCarve(body, P, SIDE, 'x', { sel, from: 'carbon' })]; body.recess(ins, .13, [-1, 0, 0], bag, 'under', null); body.drop('x');
      const xo = body.hw(zc, .25) - .05, a0 = -Math.asin(Math.min(.9, (R - .155) / Ra)), LM = new T.THREE.Matrix4().multiplyMatrices(M4(0, R, zc), new T.THREE.Matrix4().makeBasis(new T.THREE.Vector3(1, 0, 0), new T.THREE.Vector3(0, 0, 1), new T.THREE.Vector3(0, 1, 0)));
      bag.add('under', T.revolve([[xo - .28, .001], [xo - .28, Ra + .004], [xo, Ra + .012]].reverse(), 26, { a0, a1: PI - a0 }), LM, true); }
    D.headP = [[.76, .56, 2.12]]; D.tailP = [[.70, .80, -2.40]];
  },
  cut(T, a) {
    const { body, bag, D, kit } = a, { rpoly } = T; for (const q of body.t) if (q.m === 'keep') q.m = 'paint';
    const S = P => P.map(q => [-q[0], q[1], q[2]]);
    const glass = (P, ax, sel, r = .012) => { P = rpoly(P, r); projCarve(body, P, ax, 'trim', { grow: .016, sel }); projCarve(body, P, ax, 'glass', { from: 'trim', sel, passes: 1 }); };
    glass([[1.06, -.3], [1.045, .25], [.80, .655], [.10, .535], [.13, .3], [.14, -.3]], TOP, topN);
    glass(S([[.70, .862], [-.42, .930], [-.50, 1.02], [-.16, 1.068], [.10, 1.052]]), SIDE, q => q.nx > .25 && q.y > .8);
    // oyuk: kenar çıtası + duvar + taban
    const hole = holer(T, body, bag);
    // --- yan
    hole(S([[-.44, .46], [-.55, .735], [-.91, .752], [-.965, .62], [-.905, .47], [-.875, .30], [-.60, .285]]), SIDE, sideN, .17, [-1, 0, .25], 'under');
    hole(S([[-.555, .955], [-.555, 1.025], [-.66, 1.052], [-.92, 1.022], [-1.06, .966]]), SIDE, q => q.nx > .1 && q.y > .8, .10, [-.8, -.5, .1], 'grille', { rim: .006 });
    hole(S([[.905, .50], [.925, .62], [.80, .56], [.74, .33], [.86, .30]]), SIDE, sideN, .05, [-1, 0, 0], 'under');
    hole(S([[-1.93, .355], [-2.22, .37], [-2.275, .60], [-2.255, .74], [-2.16, .60], [-1.98, .50]]), SIDE, q => q.nx > .3, .06, [-1, 0, .2], 'grille', { rim: .005 });
    // --- motor kapağı, kaput delikleri
    hole([[-.60, -.3], [-.60, .24], [-.82, .335], [-1.88, .375], [-2.08, .25], [-2.08, -.3]], TOP, topN, .13, [0, -1, 0], 'under', { rim: .010 });
    hole([[2.05, .13], [2.03, .40], [1.80, .50], [1.86, .30], [1.92, .13]], TOP, topN, .05, [0, -1, -.3], 'under', { from: 'hood' });
    // --- ön
    hole([[-.1, .20], [.27, .20], [.36, .345], [.30, .372], [-.1, .372]], FRONT, frontN, .12, [0, 0, -1], 'grille', { rim: .006 });
    hole([[.36, .20], [.952, .20], [.962, .36], [.90, .415], [.60, .405], [.46, .355]], FRONT, frontN, .13, [0, 0, -1], 'under', { rim: .006 });
    hole([[.545, .497], [.80, .468], [.945, .535], [.955, .625], [.90, .655], [.735, .560]], FRONT, q => q.nz > .1 && q.z > 1.7, .055, [-.2, -.25, -1], 'under', { rim: .007, keep: 'lens', r: .006 });
    // --- arka
    hole([[-.1, .43], [.83, .43], [.925, .56], [.915, .85], [-.1, .857]], REAR, rearN, .07, [0, 0, 1], 'grille', { rim: .010 });
    for (const q of body.t) if (q.m === 'paint') { const [A, B, C] = q.v.map(i => body.v[i]); if ((A.z + B.z + C.z) / 3 < -2.17 && Math.max(A.y, B.y, C.y) < .345) q.m = 'carbon'; }
  },
  post(T, a) {
    a.cab.raw = (p, y, i, o) => { o[0] = 0; o[1] = y; o[2] = .6; return o; };
    { const v = a.body.v, g = T.G(); for (const q of a.body.t) if (q.m === 'paint' || q.m === 'trim') { const Q = q.v.map(i => v[i]); if (!Q.every(w => w.y > .80 && w.z < .95 && w.z > -.62)) continue; const b = g.p.length / 3; for (const w of Q) { g.p.push(Math.max(0, w.x - w.nx * .012), w.y - w.ny * .012, w.z - w.nz * .012); g.n.push(-w.nx, -w.ny, -w.nz); g.uv.push(0, 0); } g.i.push(b, b + 2, b + 1); } a.bag.add('interior', g, null, true); }
    const { body, bag, D, kit, spoiler } = a, { M4, PI, lerp, box, blank } = T, V3 = T.THREE.Vector3;
    const B = (m, p, q, w, h, up, mir) => bar(T, bag, m, p, q, w, h, up, mir), P = (m, pts, d, mir) => slab(T, bag, m, pts, d, mir);
    const fp = (x, y, d = 0) => { const q = body.at(T.uOfX(body, x, y, 0), y).p; return [x, y, q.z + d]; }, rp = (x, y, d = 0) => { const q = body.at(T.uOfX(body, x, y, 1), y).p; return [x, y, q.z + d]; };
    const Y = (m, n, s, f1, f2, w, h, up) => { B(m, n, s, w, h, up); B(m, n, f1, w, h, up); B(m, n, f2, w, h, up); };
    // --- far: Y gündüz ışığı + iki projektör
    { const d = -.022, n = fp(.795, .550, d); Y('head', n, fp(.925, .625, d), fp(.605, .507, d), fp(.745, .495, d), .018, .013, [0, 0, 1]); T.lampCup(bag, .855, .545, fp(.855, .545)[2] - .034, .026, 0, 'head', { d: .03, ring: false }); T.lampCup(bag, .685, .5135, fp(.685, .5135)[2] - .018, .013, 0, 'head', { d: .02, ring: false }); }
    // --- ön tampon: kanatlar, Y dikme, splitter
    { const blade = (m, X, y0, y1, o, d, th) => { const f = X.map((x, i) => fp(x, lerp(y0, y1, i / (X.length - 1)), o)); P(m, [...f, ...[...f].reverse().map(q => [q[0] * .97, q[1] + .006, q[2] - d])], [0, th, 0]); }, X = [.42, .52, .63, .74, .85, .90, .945]; blade('paint', X, .262, .286, .004, .10, .020); blade('carbon', X.slice(1), .335, .345, -.02, .09, .012);
      P('paint', [fp(.60, .20, -.004), fp(.635, .20, -.004), fp(.735, .405, -.006), fp(.69, .405, -.006)], [0, 0, -.08]);
      const e = [[0, 2.50], [.20, 2.50], [.34, 2.525], [.66, 2.40], [.90, 2.15], [.985, 1.93]], yy = [.128, .128, .105, .098, .098, .105]; for (let i = 0; i < e.length - 1; i++) { const [x0, z0] = e[i], [x1, z1] = e[i + 1]; P('carbon', [[x0, yy[i], z0], [x1, yy[i + 1], z1], [x1 * .86, yy[i + 1], z1 - .24], [x0 * .86, yy[i], z0 - .24]], [0, .016, 0]); }
      P('carbon', [[.988, .105, 1.93], [.985, .105, 1.74], [.985, .24, 1.74], [.985, .20, 1.90]], [.010, 0, 0]); P('carbon', [[.35, .115, 2.50], [.35, .115, 2.34], [.35, .20, 2.36], [.35, .20, 2.44]], [.010, 0, 0]); }
    { const g = T.G(), z = 2.33, y = body.H(0, z) + .004, sl = -.27, M = M4(0, y, z, -PI / 2 + .27); const sh = k => { const s = new T.THREE.Shape(); [[-.036, .042], [.036, .042], [.034, -.01], [0, -.05], [-.034, -.01]].forEach((q, i) => i ? s.lineTo(q[0] * k, q[1] * k) : s.moveTo(q[0] * k, q[1] * k)); return s; }; bag.add('chrome', T.fromGeo(new T.THREE.ExtrudeGeometry(sh(1), { depth: .004, bevelEnabled: false })), M); bag.add('trim', T.fromGeo(new T.THREE.ExtrudeGeometry(sh(.84), { depth: .006, bevelEnabled: false })), M); }
    // --- yan: hava girişi içindeki kanat, marşpiyel kanadı
    { P('paint', [[.965, .640, -.45], [1.030, .575, -.655], [1.048, .690, -.985], [1.048, .645, -.975], [1.034, .525, -.690], [.955, .575, -.43]], [-.05, 0, 0]); P('paint', [[1.030, .560, -.640], [1.034, .540, -.715], [1.030, .285, -.800], [1.026, .285, -.725]], [-.06, 0, 0]);
      P('carbon', [[.95, .115, .88], [1.045, .115, .62], [1.075, .115, -.60], [1.05, .115, -.93], [.93, .115, -.93], [.90, .115, .88]], [0, .014, 0]); P('carbon', [[1.055, .12, -.44], [1.055, .12, -.92], [1.045, .30, -.90], [1.045, .24, -.62]], [.010, 0, 0]); }
    for (const s of [1, -1]) letters(T, bag, 'trim', 'SVJ', (p, b) => [s * (body.hw(-1.955 - s * p, .775 + b) + .005), .775 + b, -1.955 - s * p - b * s * .25], .055, .052, .018, .010, .006, [1, 0, 0]);
    // --- motor kapağı lamelleri
    { const N = 5; for (let i = 0; i < N; i++) { const z0 = lerp(-.66, -1.82, i / (N - 1)) , z1 = z0 - .215, w0 = i === 0 ? .22 : .30, w1 = i === N - 1 ? .24 : .345, y0 = body.H(0, z0) + .014, y1 = body.H(0, z1 + .04) - .052; P('interior', [[0, y0, z0], [w0, y0 - .004, z0 - (i ? .03 : 0)], [w1, y1 - .004, z1 + .07], [0, y1, z1 + .04]], [0, -.014, 0]); B('trim', [0, y0 + .001, z0 - .005], [w0, y0 - .003, z0 - (i ? .035 : .005)], .02, .012); } for (const x of [.19]) B('paint', [.10, body.H(.1, -.64) + .012, -.62], [.30, body.H(.3, -1.98) + .004, -2.0], .022, .02); }
    // --- arka: stoplar (üçlü Y), egzoz, difüzör
    { const h = .058, d = .030; for (let i = 0; i < 3; i++) { const x = .50 + i * .148, y = .775 + i * .004, n = rp(x, y, d), w = .098; Y('tail', n, rp(Math.min(.905, x + .075), y, d), rp(x - .050, y + .052, d), rp(x - .050, y - .052, d), .018, .02, [0, 0, 1]); }
      P('trim', [rp(.40, .835, .045), rp(.905, .835, .045), rp(.912, .72, .045), rp(.41, .715, .045)], [0, 0, .01]);
      B('trim', rp(.40, .705, .01), rp(.915, .708, .01), .05, .016); B('paint', rp(.40, .69, .02), rp(.93, .60, .0), .05, .03);
      for (const x of [.17]) bag.add('rev', box(.09, .012, .01), M4(x + .34, .665, rp(.5, .66)[2] + .02), true); bag.add('tail', box(.22, .010, .012), M4(0, .872, rp(0, .872)[2] - .003));
      // egzoz gövdesi (sekizgen) + iki boru
      const z = -2.40, O = [[-.205, .60], [-.17, .565], [.17, .565], [.205, .60], [.205, .705], [.17, .74], [-.17, .74], [-.205, .705]]; P('trim', O.map(q => [q[0], q[1], z]), [0, 0, .10], false);
      for (const s of [-1, 1]) { const M = M4(s * .098, .652, -2.420, 0, PI / 2, 0); bag.add('chrome', T.revolve([[-.03, .082], [.070, .082], [.076, .078], [.074, .072], [-.03, .066]], 32), M); bag.add('under', T.revolve([[-.02, .072], [-.02, 0]], 24), M); bag.add('chrome', T.revolve([[.05, .034], [.05, .029], [-.02, .029]], 20), M); bag.add('trim', T.revolve([[-.02, .034], [.05, .034]], 20), M); }
      // difüzör
      P('carbon', [[0, .13, -1.80], [.70, .13, -1.80], [.86, .335, -2.36], [0, .335, -2.47]], [0, -.012, 0]); for (const x of [.13, .30, .47, .64, .81]) { const k = 1 - x * .12; P('carbon', [[x, .115, -1.84], [x, .10, -2.30 * k - .06], [x, .15, -2.52 * k], [x, .36, -2.50 * k], [x, .335, -2.38 * k]], [.010, 0, 0]); } B('carbon', [0, .372, -2.475], [.55, .372, -2.43], .06, .022); B('carbon', [.55, .372, -2.43], [.88, .38, -2.29], .06, .022);
      P('trim', [[.88, .16, -1.80], [.95, .20, -2.20], [.93, .34, -2.27], [.93, .34, -1.80]], [.010, 0, 0]); }
    // --- kanat (ALA): orta direk, iki yan destek, omega
    if (!spoiler) { const z = -2.33, st = [], y0 = 1.165, n = 24, W = .83; for (let i = 0; i <= n; i++) { const x = lerp(-W, W, i / n), e = Math.max(0, (Math.abs(x) - .60) / (W - .60)); st.push({ x, dy: y0 - .085 * e, dz: .05 * e, s: 1 - .1 * e }); } bag.add('carbon', T.extrudeX(T.FOIL(.33, .09, .10).map(q => [q[0] + z, q[1]]), st));
      P('carbon', [[W, 1.12, z + .22], [W + .012, 1.10, z - .15], [W + .03, .97, z - .13], [W + .02, .94, z + .02], [W, 1.05, z + .22]], [.012, 0, 0]);
      P('carbon', [[-.02, .885, -1.90], [-.02, .885, -2.28], [-.02, y0 - .012, -2.42], [-.02, y0 - .01, -2.22]], [.04, 0, 0], false);
      for (const zz of [0]) P('carbon', [[.70, .925, -2.02], [.70, .925, -2.26], [.565, y0 - .016, -2.40], [.565, y0 - .012, -2.25]], [.016, 0, 0]); P('trim', [[-.05, .90, -1.86], [.05, .90, -1.86], [.05, .895, -2.32], [-.05, .895, -2.32]], [0, .016, 0], false); }
    // --- ayna
    { B('trim', [.875, .835, .70], [1.0, .925, .63], .07, .018); P('paint', [[.955, .945, .575], [.985, .895, .575], [1.12, .905, .57], [1.165, .945, .565], [1.14, .985, .565], [.985, .985, .575]], [.0, .0, .07]); P('paint', [[.985, .960, .645], [1.0, .905, .645], [1.10, .915, .64], [1.13, .945, .635], [1.11, .970, .635]], [-.005, -.005, .04]); P('chrome', [[.972, .945, .572], [.995, .905, .572], [1.11, .913, .567], [1.148, .945, .562], [1.128, .975, .562], [.995, .975, .572]], [0, 0, .003]); }
    // --- silecek, iç mekân
    { const h = (x, z) => body.H(x, z) + .014; B('trim', [.02, h(.02, 1.02), 1.02], [.50, h(.5, .80), .80], .014, .012, [0, 1, 0], false); }
    { const m = 'interior', b = (w, h, d, x, y, z, mir) => bag.add(m, box(w, h, d), M4(x, y, z), mir); b(1.7, .02, 1.7, 0, .20, .1); b(1.62, .50, .02, 0, .50, .78); b(.02, .62, 1.4, .84, .5, .12, true); b(1.5, .82, .02, 0, .60, -.55); b(.22, .30, 1.2, 0, .35, .1);
      bag.add(m, T.extrudeX([[.80, .80], [.52, .80], [.42, .74], [.44, .55], [.80, .5]], [{ x: -.80 }, { x: .80 }])); bag.add('fog', box(.22, .05, .004), M4(.36, .755, .425, -.1)); const t = T.fromGeo(new T.THREE.TorusGeometry(.17, .014, 8, 28)), W = M4(.36, .74, .28, .35); bag.add(m, t, W); bag.add(m, box(.32, .03, .015), W);
      for (const x of [.37, -.37]) { bag.add(m, T.blob(.48, .14, .5, .5, 12), M4(x, .34, .02)); bag.add(m, T.blob(.48, .66, .13, .5, 12), M4(x, .62, -.30, -.42)); bag.add(m, T.blob(.26, .16, .08, .6, 10), M4(x, .93, -.43, -.35)); } }
  },
};
const REAR = FRONT;

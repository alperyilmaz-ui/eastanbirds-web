// Skoda Kamiq 1.0 TSI (2020, makyaj öncesi). Ölçüler: 4241 × 1793 × 1553 (raylı) mm, dingil 2651, ön çıkıntı 837, yerden 188 mm. z ileri, dingil ortası 0.
/** Yüzeye oturan bant: path [(a,b)…] düzlemde, map(a,b) → {p,n}; w genişlik, h kabarıklık, h0 taban */
function band(T, a, mat, map, path, w, h, { closed = false, mirror = false, col = null, ch = .28, h0 = -.004, blank = false } = {}) {
  const P = path.filter((q, i) => !i || Math.hypot(q[0] - path[i - 1][0], q[1] - path[i - 1][1]) > 1e-5), n = P.length, g = T.G(), W = typeof w === 'function' ? w : () => w; if (col) g.c = [];
  const st = P.map((q, i) => { const A = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)], B = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; let ax = q[0] - A[0], ay = q[1] - A[1], bx = B[0] - q[0], by = B[1] - q[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la < 1e-9) { ax = bx / lb; ay = by / lb; } else { ax /= la; ay /= la; } if (lb < 1e-9) { bx = ax; by = ay; } else { bx /= lb; by /= lb; } let mx = -(ay + by), my = ax + bx; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const k = Math.min(1.8, 1 / Math.max(.3, mx * -ay + my * ax)), ww = W(i / (n - 1 || 1)) / 2, s = map(q[0], q[1]);
    return [[-1, h0], [-1, h * (1 - ch * 1.2)], [-1 + ch, h], [1 - ch, h], [1, h * (1 - ch * 1.2)], [1, h0]].map(([f, e]) => { const m = map(q[0] + mx * k * ww * f, q[1] + my * k * ww * f); return [m.p.x + s.n.x * e, m.p.y + s.n.y * e, m.p.z + s.n.z * e]; }).concat([[s.n.x, s.n.y, s.n.z]]); });
  const N = closed ? n : n - 1, V = new a.V3(), U = new a.V3(), R = new a.V3();
  const tri = (A, B, C, D, up) => { V.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); U.set(D[0] - A[0], D[1] - A[1], D[2] - A[2]); if (V.lengthSq() < 1e-12) V.set(C[0] - D[0], C[1] - D[1], C[2] - D[2]); R.crossVectors(V, U).normalize(); if (R.dot(up) < 0) R.negate(); const b = g.p.length / 3; g.p.push(...A, ...B, ...C, ...D); for (let i = 0; i < 4; i++) { g.n.push(R.x, R.y, R.z); g.uv.push(0, 0); if (col) g.c.push(...col); } g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const up = new a.V3(), c0 = new a.V3(); for (let i = 0; i < N; i++) { const A = st[i], B = st[(i + 1) % n]; for (let j = 0; j < 5; j++) { up.set(...A[6]); c0.set(A[5][0] - A[0][0], A[5][1] - A[0][1], A[5][2] - A[0][2]).normalize(); if (j < 2) up.multiplyScalar(j ? 1 : .02).addScaledVector(c0, -1 * (j ? .4 : 1)); if (j > 2) up.multiplyScalar(j < 4 ? 1 : .02).addScaledVector(c0, j < 4 ? .4 : 1); tri(A[j], B[j], B[j + 1], A[j + 1], up); } }
  if (!closed) for (const e of [0, n - 1]) { const A = st[e], B = st[e ? e - 1 : 1]; up.set(A[2][0] - B[2][0], A[2][1] - B[2][1], A[2][2] - B[2][2]); tri(A[0], A[1], A[4], A[5], up); tri(A[1], A[2], A[3], A[4], up); }
  T.flipG(g); a.bag.add(mat, blank ? T.blank(g) : g, null, mirror);
}
/** f(s,t) → [x,y,z] ızgara yüzeyi; up: normalin bakması gereken yön */
function sheet(T, a, mat, f, nu, nv, up, { mirror = false, col = null } = {}) {
  const g = T.G(); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { g.p.push(...f(i / nu, j / nv)); g.n.push(...up); g.uv.push(0, 0); } if (col) g.c = Array.from({ length: g.p.length }, (_, i) => col[i % 3]);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = i * (nv + 1) + j; g.i.push(k, k + nv + 1, k + nv + 2, k, k + nv + 2, k + 1); } T.flipG(g); const b = T.toGeo(g); b.computeVertexNormals(); g.n = [...b.attributes.normal.array]; b.dispose(); a.bag.add(mat, mat === 'paint' ? T.blank(g) : g, null, mirror);
}
const dens = (P, k = 6, closed = false) => { const o = []; for (let i = 0; i < P.length - (closed ? 0 : 1); i++) { const A = P[i], B = P[(i + 1) % P.length]; for (let s = 0; s < k; s++) o.push([A[0] + (B[0] - A[0]) * s / k, A[1] + (B[1] - A[1]) * s / k]); } if (!closed) o.push(P[P.length - 1]); return o; };
const SAT = [3.3, 3.3, 3.36], RAIL = [1.05, 1.06, 1.08], GRA = [.11, .11, .12], SLAT = [.30, .30, .32];
const LET = { // 1 birim yüksek harfler, [genişlik, çizgiler]
  S: [.72, [[[.70, .86], [.60, 1], [.12, 1], [0, .88], [0, .64], [.12, .53], [.60, .49], [.72, .37], [.72, .12], [.60, 0], [.12, 0], [.02, .14]], [[.18, 1.36], [.36, 1.20], [.54, 1.36]]]],
  K: [.72, [[[0, 0], [0, 1]], [[.68, 1], [.06, .5], [.72, 0]]]], O: [.74, [[[.14, 0], [.60, 0], [.74, .14], [.74, .86], [.60, 1], [.14, 1], [0, .86], [0, .14], 0]]],
  D: [.72, [[[0, 0], [.54, 0], [.72, .20], [.72, .80], [.54, 1], [0, 1], 0]]], A: [.80, [[[0, 0], [.40, 1], [.80, 0]], [[.16, .30], [.64, .30]]]],
  M: [.86, [[[0, 0], [0, 1], [.43, .30], [.86, 1], [.86, 0]]]], I: [.04, [[[.02, 0], [.02, 1]]]], Q: [.76, [[[.14, 0], [.62, 0], [.76, .14], [.76, .86], [.62, 1], [.14, 1], [0, .86], [0, .14], 0], [[.46, .28], [.80, -.10]]]],
};
function text(T, a, mat, s, map, x0, y0, h, pitch, w, dep, opt) { let x = x0; for (const c of s) { const [cw, L] = LET[c]; const o = pitch ? x + (0 - cw * h) / 2 : x; for (const P of L) { const cl = P[P.length - 1] === 0; band(T, a, mat, map, (cl ? P.slice(0, -1) : P).map(q => [o + q[0] * h, y0 + q[1] * h]), w, dep, { closed: cl, ch: .18, h0: -.002, ...opt }); } x += pitch || (cw + .30) * h; } }

/** Yan kıvrım çizgilerinde sık satırlı ağ + çözümlemeli normaller; çamurluk boşlukları yeniden açılır */
const FL = .325, FS = .862; // alt kapı kıvrımı ve omuz çizgisinin kabuk yüksekliğine oranı
function regrid(T, a) {
  const { body, bag, D } = a, { PI, gau, clamp, revolve, M4 } = T, M = 400, cum = [0]; for (let i = 1; i <= M; i++) { const f = i / M; cum.push(cum[i - 1] + 1 + 2.6 * gau(f - FL, .055) + 2.8 * gau(f - FS, .045)); }
  const map = t => { const c = t * cum[M]; let k = 0; while (k < M - 1 && cum[k + 1] < c) k++; return (k + (c - cum[k]) / (cum[k + 1] - cum[k])) / M; };
  body.grid({ rows: 27, rowMap: map, dF: .036, dS: .047, dR: .038, nr: 4, cap: 15 }); const v = body.v, N = body.N;
  for (let i = 0; i < v.length; i++) { const j = i % N; if (j >= 27) continue; const w = v[i], q = body.at(w.u, w.y); w.nx = w.x < 1e-4 ? 0 : q.n.x; w.ny = q.n.y; w.nz = q.n.z; }
  delete bag.m.under; for (const zc of [D.wb, -D.wb]) { const R = zc > 0 ? D.R : D.Rr, Ra = zc > 0 ? D.Ra : D.Rar, P = []; for (let i = 0; i <= 40; i++) { const t = -.02 + i / 40 * (PI + .04); P.push([body.uz(zc + Math.cos(t) * Ra, .4), R + Math.sin(t) * Ra]); } P.push([body.uz(zc - Ra, .4), .05], [body.uz(zc + Ra, .4), .05]); body.refine(P, { min: .03 });
    const ins = body.carve(P, 'x'); body.recess(ins, .13, [-1, 0, 0], bag, 'under', null); body.drop('x'); const xo = body.hw(zc, body.yb(0) + .02) - .04, a0 = -Math.asin(clamp((R - body.yb(0) - .03) / Ra, 0, .9)), LM = new T.THREE.Matrix4().multiplyMatrices(M4(0, R, zc), new T.THREE.Matrix4().makeBasis(new T.THREE.Vector3(1, 0, 0), new T.THREE.Vector3(0, 0, 1), new T.THREE.Vector3(0, 1, 0))); bag.add('under', revolve([[xo, Ra + .012], [xo - .42, Ra + .004], [xo - .42, .001]], 26, { a0, a1: PI - a0 }), LM, true); }
}
export default {
  tw: .205, rr: .226, ra: .057, skip: ['mirrors', 'wipers', 'exhaust', 'sills', 'handles', 'pillar'],
  /** 17" Braga benzeri: beş çift V kol, dışa doğru genişleyen kesimler */
  rimGeo(T, D, wAdd) {
    const w = D.tw + wAdd, X = w / 2, rr = D.rr, g = T.G(); g.c = []; const B = new T.Bag(); B.m.r = g; const c1 = () => [1, 1, 1], xl = X - .022, r1 = rr - .014;
    B.add('r', T.flipG(T.revolve([[X - .012, rr + .006], [X - .001, rr + .005], [X + .001, rr - .003], [X - .005, rr - .010], [X - .024, rr - .016], [X - .055, rr - .024], [-X * .7, rr - .034], [-X, rr - .01]], 48, { col: q => q[0] < X - .04 ? [.26, .26, .28] : [1, 1, 1], crease: .75 }), 0));
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) T.spokes(g, 1, { rr: r1, r0: .038, r1, hub: .038, xh: xl - .020, xl: xl + .002, w0: .034, wm: .030, w1: .052, off: k / 5 * 2 * T.PI + s * .235, slant: s * .085, th: .034, bev: .26, st: 7, cv: 1.5 });
    const xh = xl - .017, hr = .058; B.add('r', T.flipG(T.revolve([[xh + .017, 0], [xh + .015, .024], [xh + .009, .029], [xh + .008, hr * .95], [xh + .002, hr * 1.12], [xh - .03, hr * 1.2]], 30, { col: c1 }), 1));
    B.add('r', T.flipG(T.revolve([[xh + .0185, 0], [xh + .0175, .021]], 20, { col: () => [.10, .10, .11] }), 1));
    for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * 2 * T.PI; B.add('r', T.flipG(T.revolve([[xh + .012, 0], [xh + .0118, .0062], [xh + .002, .0072]], 8, { col: () => [.25, .25, .28] }), 1), T.M4(0, Math.cos(a) * .044, Math.sin(a) * .044)); }
    return T.toGeo(g);
  },
  def(T, D, kit) {
    const { add, ss, gau, cabHW, lerp } = T, wb = D.wb;
    const belt = z => lerp(1.045, 1.105, ss(.7, -1.3, z));
    const YT_ = [[-2.02, 1.088], [-1.8, 1.098], [-1.3, 1.104], [-.6, 1.093], [.2, 1.066], [.8, 1.044], [1.25, 1.012], [1.65, .965], [1.9, .925], [2.02, .895], [2.08, .872]], ytC = T.curve(YT_);
    D.body = { yref: .62, zF: add([[.19, 2.075], [.235, 2.135], [.30, 2.156], [.42, 2.1625], [.54, 2.160], [.60, 2.150], [.74, 2.138], [.86, 2.108], [.90, 2.075], [.95, 1.99]], [0, [[.19, .04], [.3, .015], [.5, 0]], [[.19, .05], [.3, .03], [.5, 0]], [[.19, .08], [.27, .06], [.42, .02], [.5, 0]]][kit]),
      zR: [[.22, -1.965], [.29, -2.025], [.36, -2.066], [.50, -2.0785], [.60, -2.072], [.645, -2.046], [.80, -2.030], [.922, -2.034], [.958, -2.048], [1.03, -2.036], [1.10, -2.012]], sF: 1.50, sR: -1.52, nF: [5.0, 2.75], nR: [5.2, 2.5],
      hw: D.mkhw([[-2.08, .812], [-1.7, .858], [-1.25, .878], [-.4, .874], [.4, .872], [1.25, .876], [1.7, .858], [2.16, .800]], [[.19, -.075], [.27, -.036], [.36, -.018], [.46, -.004], [.60, -.004], [.78, .001], [.90, .004], [.95, -.001], [1.02, -.016], [1.10, -.040]],
        (z, y) => { const yT = ytC(z) - .012, yl = .195 + FL * (yT - .195), yo = .195 + FS * (yT - .195), q = ss(1.0, .55, z) * ss(-1.0, -.55, z); return q * (.012 * gau(y - yl, .024) - .015 * gau(y - yl + .075, .048) - .006 * gau(y - yl - .13, .09)) + .0050 * gau(y - yo, .022) * ss(-1.75, -1.5, z) * ss(1.75, 1.2, z); }, .015, .14),
      yb: z => .195, yt: YT_, r: z => .022,
      crown: [[-1.95, 0], [-1.6, .004], [-1.0, .012], [.5, .05], [.95, .062], [1.4, .070], [1.75, .064], [1.95, .040], [2.08, .012]], ce: 2.1,
      bump: (x, z) => { const k = ss(.75, 1.05, z) * ss(2.06, 1.80, z), e = lerp(.44, .20, ss(.9, 2.0, z)), v = lerp(.26, .05, ss(.85, 1.75, z)); return k * (.017 * ss(e + .055, e - .02, x) - .004 * gau(x - v, .06) * ss(1.85, 1.4, z) * ss(1.0, 1.15, z)); } };
    const c = D.cab = { yref: 1.15, zF: [[.95, 1.19], [1.06, 1.03], [1.20, .79], [1.34, .525], [1.45, .285], [1.52, .08], [1.535, .0]], zR: [[.95, -1.985], [1.08, -1.968], [1.20, -1.925], [1.34, -1.858], [1.45, -1.785], [1.53, -1.71]], sF: y => c.zF_(y) - .235, sR: y => c.zR_(y) + .20, nF: [4.2, 2.4], nR: [5, 2.6],
      hw: (f => (z, y) => f(z, y) - .042 * ss(-1.15, -2.0, z))(cabHW([[.95, .850], [1.08, .824], [1.20, .782], [1.34, .718], [1.45, .660], [1.53, .608]], .22)), yt: [[-1.8, 1.438], [-1.5, 1.468], [-1.0, 1.491], [-.45, 1.500], [-.1, 1.496], [.15, 1.474], [.3, 1.452]], r: .055, crown: .034, ce: 2.1 };
    const dn = P => [P[0], ...P.slice(1).flatMap((q, i) => { const n = P[(i + 2) % P.length], h = Math.abs(q[1] - n[1]); return h > .15 ? [q, ...[1, 2, 3].map(k => [lerp(q[0], n[0], k / 4), lerp(q[1], n[1], k / 4)])] : [q]; })];
    D.win = [[[.60, belt(.6) + .032, .012], [-.285, belt(-.2) + .030], [-.375, 1.436], [-.03, 1.428, .06], [.12, 1.402, .09], [.475, 1.200, .05]], [[-.415, belt(-.4) + .030], [-1.235, belt(-1.25) + .030], [-1.165, 1.424, .02], [-.505, 1.436]], [[-1.268, belt(-1.3) + .030], [-1.500, 1.152, .05], [-1.565, 1.215, .035], [-1.375, 1.408, .05], [-1.198, 1.422, .02]]]; D.win = D.win.map(dn); D.beltF = belt; D.wsM = .085; D.rwM = .085; D.roofM = .064;
    D.lines = { side: [[[.845, 1.045], [.885, .86], [.862, .335], [-.205, .335], [-.235, .70], [-.262, 1.09]], [[-.262, 1.09], [-.235, .70], [-.205, .335], [-.86, .335], [-1.02, .62], [-1.19, .86], [-1.262, 1.10]], [[.85, 1.022], [1.30, .985], [1.60, .940], [1.675, .918]], [[-1.535, .655], [-1.63, .815], [-1.76, .862]], [[1.525, .655], [1.60, .80], [1.665, .845]]],
      top: [[[.98, 0], [.98, .80]]], front: [], rear: [[[.615, 1.10], [.612, .82], [.565, .665], [.48, .648], [0, .642]]] };
    D.hz = [1.0, 2.02, .80]; D.dash = [.90, 1.02]; D.mir = [.60, 1.13, .90]; D.handle = [[-.065, .882], [-.955, .908]]; D.wing = { z: -1.66, w: .60, roof: 1 }; D.plateF = [.545, 2.178]; D.plateR = [.872, -2.045]; D.exh = [[.42, .235, .022, -2.0]];
  },
  faces(T, a) {
    const { D, kit, bag, body, F, B, open, lamp, front, rear, at, zf, zr, uB, cup } = a, { rpoly, rect, M4, revolve, box, lampCup } = T; a.V3 = T.THREE.Vector3;
    const fm = (u, y) => { const q = body.at(Math.abs(u), y); if (u < 0) { q.p.x *= -1; q.n.x *= -1; } return q; }, rm = (u, y) => { const q = body.at(body.U - Math.abs(u), y); if (u < 0) { q.p.x *= -1; q.n.x *= -1; } return q; }, inn = (m, d) => (u, y) => { const q = m(u, y); q.p.z += d; return q; };
    D.fm = fm; D.rm = rm;
    regrid(T, a);
    // --- ızgara: kelebek biçimi, krom çerçeve, 13 çift dikey lamel
    const GP = [[0, .806, 1e-7], [.066, .811, .03], [.140, .846, .04], [.470, .846, .014], [.486, .815, .018], [.392, .652, .045], [0, .645, 1e-7]], gp = rpoly([[-.1, .806], ...GP.slice(1, -1), [-.1, .645]], .02);
    open(body, gp, .070, front, 'under', { rim: .032 });
    const half = rpoly([GP[0], ...GP.slice(1)], .02, 5), ring = half.filter(q => q[0] > .004), full = [...ring, ...ring.map(q => [-q[0], q[1]]).reverse()], off = (P, d) => { const n = P.length; return P.map((q, i) => { const A = P[(i + n - 1) % n], C = P[(i + 1) % n], x = C[0] - A[0], y = C[1] - A[1], l = Math.hypot(x, y) || 1; return [q[0] - y / l * d, q[1] + x / l * d]; }); };
    const O = off(full, 1e-3), out = Math.max(...O.map(q => q[0])) > Math.max(...full.map(q => q[0])) ? 1 : -1; band(T, a, 'chrome', fm, off(full, out * .0135), .026, .013, { closed: true, ch: .34, h0: -.02 }); band(T, a, 'trim', fm, off(full, -out * .005), .012, .004, { closed: true, h0: -.05 });
    const yTop = x => { x = Math.abs(x); return x < .06 ? .806 : x < .14 ? .806 + (x - .06) / .08 * .040 : .846; }, yBot = x => { x = Math.abs(x); return x < .37 ? .647 : .647 + (x - .37) / .116 * .168; };
    for (let i = -6; i <= 6; i++) { const x = i * .0705; for (const s of [-1, 1]) { const X = x + s * .0125, y1 = yTop(X) - .006, y0 = yBot(X) + .012; if (y1 - y0 < .03) continue; band(T, a, 'disc', inn(fm, -.012), dens([[X, y0], [X * .995, y1]], 3), .0175, .010, { ch: .34, h0: -.05, col: SLAT }); } band(T, a, 'under', inn(fm, -.03), [[x, yBot(x) + .012], [x, yTop(x) - .006]], .02, .004, { h0: -.03 }); }
    band(T, a, 'trim', inn(fm, -.03), dens([[-.385, .660], [.385, .660]], 16), .022, .006, { h0: -.03 });
    // --- amblem
    { const z = body.zF(.905), y = .905, M = M4(0, y, zf(0, .87) - .036, -.62), N = (m) => new T.THREE.Matrix4().multiplyMatrices(M, m); a.logo = M; bag.add('chrome', revolve([[-.03, .046], [.002, .046], [.008, .043], [.009, .039], [.003, .036]], 36), N(M4(0, 0, 0, 0, -T.PI / 2))); bag.add('trim', T.flipG(revolve([[.003, .037], [.0035, 0]], 30)), N(M4(0, 0, 0, 0, -T.PI / 2)));
      const flat = (P, h) => { const Sh = new T.THREE.Shape(); P.forEach((q, i) => i ? Sh.lineTo(...q) : Sh.moveTo(...q)); return T.fromGeo(new T.THREE.ExtrudeGeometry(Sh, { depth: h, bevelEnabled: false })); }; a.flat = flat; a.wingP = [[[-.026, .010], [-.004, .030], [.010, .029], [-.010, .012]], [[-.029, .000], [-.004, .018], [.014, .022], [.017, .014], [-.006, .003]], [[-.030, -.011], [-.006, .000], [.014, .008], [.021, -.002], [.012, -.010]], [[-.024, -.021], [-.016, -.015], [.026, -.014], [.026, -.020]]];
      for (const P of a.wingP) { const f = flat(P, .003); f.c = Array.from({ length: f.p.length }, (_, i) => SAT[i % 3]); bag.add('disc', f, N(M4(0, 0, .003))); } }
    // --- üst ince gündüz farı: dört kristal parça
    const DR = [[.513, .808, .006], [.520, .860, .006], [.79, .884, .05], [1.105, .912, .012], [1.115, .864, .012], [.79, .832, .05]]; lamp(rpoly(DR, .01), .030, front, 'lens', 'under', { grow: .005 });
    for (let i = 0; i < 4; i++) { const u = .548 + i * .134, y = .8135 + i * .0138, k = .116, q = (f, g) => [u + k * f, y + g * .036 + f * .0135], m = inn(fm, -.012); band(T, a, 'head', m, [q(.10, .92), q(.0, .52), q(.20, .02), q(.76, .02), q(.98, .48), q(.90, .92)], .0062, .004, { mirror: true, h0: -.003 }); band(T, a, 'chrome', inn(fm, -.020), [q(.16, .46), q(.82, .46)], .024, .008, { mirror: true, ch: .45 }); }
    // --- ana far (altta, ayrı ünite)
    const HL = [[.705, .675, .012], [.635, .766, .012], [1.055, .815, .016], [1.075, .775, .02], [1.015, .694, .02]]; lamp(rpoly(HL, .015), .060, front, 'lens', 'under', { grow: .006 });
    cup(.750, .728, -.034, .033, 'head', { d: .035, core: .55, ring: false }); cup(.868, .744, -.032, .035, 'head', { d: .035, core: .55, ring: false });
    band(T, a, 'head', inn(fm, -.012), [[.850, .784], [1.015, .801], [1.033, .782], [.995, .709]], .008, .004, { mirror: true });
    for (let i = 0; i < 3; i++) band(T, a, 'chrome', inn(fm, -.020), [[.720 + i * .012, .690 + i * .006 - .004], [.980, .702 + i * .006 - .006]], .003, .003, { mirror: true });
    D.headP = [[.76, .73, zf(.76, .73)]];
    // --- alt hava girişi (petek), üst kanat çıtası, gümüş koruma
    if (kit === 3) { open(body, rpoly([[-.1, .250], [.62, .250], [.93, .330], [.86, .545], [.50, .490], [-.1, .480]], .02), .09, front, 'grille', { rim: .010 }); }
    else { open(body, rpoly([[-.1, .335], [.42, .339], [.965, .400, .008], [.900, .540, .012], [.80, .540], [.52, .492, .05], [-.1, .486]], .012), .045, front, 'grille', { rim: .004 });
      { const P = dens([[.898, .521], [.78, .521], [.66, .502], [.53, .480]], 4), n = P.length; band(T, a, 'disc', inn(fm, 0), P, t => .034 * Math.min(1, 1.15 - t), .003, { mirror: true, col: GRA, h0: -.03 }); }
      for (const x of [.32, .37]) band(T, a, 'trim', inn(fm, -.03), [[x, .348], [x, .477]], .012, .008, { mirror: true });
      for (const x of [.26, .79]) { const q = fm(x, .418); bag.add('trim', revolve([[-.03, .013], [.004, .012], [.006, .008], [.004, .0]], 14), M4(q.p.x, .418, q.p.z - .026, 0, -T.PI / 2 + (x > .5 ? .5 : 0), 0), true); } }
    if (kit === 0) { body.carve(rpoly([[-.1, .312], [.30, .314], [.875, .338], [.925, .10], [-.1, .10]], .008), 'trim');
      const y = u => .272 + .020 * T.ss(.2, .85, Math.abs(u)); band(T, a, 'disc', fm, Array.from({ length: 49 }, (_, i) => { const u = -.855 + i / 48 * 1.71; return [u, y(u)]; }), t => .060 + .012 * T.ss(.62, .9, Math.abs(t * 2 - 1)), .012, { col: SAT, ch: .22, h0: -.01 });
      band(T, a, 'under', fm, Array.from({ length: 13 }, (_, i) => { const u = .15 + i / 12 * .33; return [u, y(u) + .012]; }), .024, .0128, { mirror: true, ch: .1 }); }
    // --- çeki kancası kapağı
    band(T, a, 'under', fm, T.circ(.525, .565, .026, 20).map(q => q), .0026, .0024, { closed: true, ch: .1, h0: -.004 });

    // ======== ARKA
    const us = (z, y) => body.U - body.uz(z, y); // yan noktayı arka orta uzaklığına çevir
    const oT = us(-1.665, 1.03), oB = us(-1.745, .89);
    const TL = [[.625, .958], [.625, 1.030, .006], [.80, 1.046, .05], [oT, 1.024, .014], [oB, .872, .016], [oB - .175, .868, .03], [.770, .945, .04]]; a.TL = TL; lamp(B(rpoly(TL, .01)), .028, rear, 'tailLens', 'trim', { grow: .005, wall: 'trim' });
    const TW = [[.335, .972, .004], [.603, 1.028, .006], [.603, .958, .006], [.40, .958, .01]]; lamp(B(rpoly(TW, .006)), .022, rear, 'tailLens', 'trim', { grow: .005 });
    { const r = inn(rm, .012), p = (k, y) => [T.lerp(oB, oT, k), y];
      // C imzası: üst kol + dış inen kol, iç kristal şeritler
      const cx = oT - .055; band(T, a, 'tail', r, dens([[.640, 1.010], [.80, 1.022], [cx - .10, 1.012], [cx - .02, .985], [oB - .045, .892]], 5), .015, .006, { mirror: true });
      band(T, a, 'tail', r, dens([[.640, .985], [.77, .990], [.86, .972], [oB - .135, .890]], 5), .010, .005, { mirror: true });
      for (let i = 0; i < 4; i++) { const k = i / 4; band(T, a, 'red', inn(rm, .018), dens([[.80 + k * .16, 1.000 - k * .012], [oB - .12 + k * .085, .895]], 4), .007, .006, { mirror: true, ch: .45 }); }
      band(T, a, 'tail', r, dens([[.375, .985], [.590, 1.016]], 6), t => .006 + .010 * t, .005, { mirror: true });
      band(T, a, 'rev', inn(rm, .014), dens([[.425, .971], [.590, .976]], 4), t => .008 + .016 * t, .004, { mirror: true }); band(T, a, 'rev', inn(rm, .016), dens([[.640, .967], [.745, .963]], 3), t => .016 - .008 * t, .004, { mirror: true }); }
    D.tailP = [[.74, .96, zr(.74, .96)]];
    // reflektörler
    lamp(B(rpoly([[.612, .762], [.612, .794], [.90, .794], [.875, .762]], .005)), .008, rear, 'tailLens', 'red', { grow: .003 });
    // Š K O D A  /  KAMIQ  (arkadan bakınca sol = +x)
    const tm = (s, y) => rm(-s, y); text(T, a, 'disc', 'SKODA', tm, -.262, 1.000, .034, .131, .0078, .0035, { col: SAT }); text(T, a, 'disc', 'KAMIQ', tm, -.560, .872, .029, 0, .0062, .003, { col: SAT });
    // plaka üstü kamera/kol çıkıntısı
    { const q = rm(0, .945); bag.add('trim', box(.12, .012, .016), M4(0, .946, q.p.z + .002)); }
    // tampon altı: siyah koruma + gümüş trapez
    const uS = us(-1.80, .45); if (kit < 3) { const BP = [[-.1, .548], [.74, .552], [uS - .13, .556, .02], [uS + .01, .10], [-.1, .10]]; body.refine(B(rpoly(BP, .01))); body.carve(B(rpoly(BP, .01)), 'trim');
      open(body, B(rpoly([[-.1, .420], [.52, .420], [.64, .345], [.76, .345], [.775, .500], [-.1, .500]], .01)), .016, rear, 'under', { rim: .001 });
      if (kit === 0) { const H = [[.0, .388], [.44, .388], [.535, .312], [.80, .312]], P = dens(H, 6); band(T, a, 'disc', rm, [...P.slice(1).map(q => [-q[0], q[1]]).reverse(), ...P], .050, .018, { col: SAT, ch: .22, h0: -.03 }); band(T, a, 'under', rm, dens([[-.42, .325], [.42, .325]], 8), .075, .001, { ch: .02 }); }
      for (const x of [.30, .72]) { const u = x, q = [T.circ(u, .600, .010, 12)][0]; band(T, a, 'under', rm, q, .0024, .002, { closed: true, mirror: true, ch: .1, h0: -.004 }); } }
  },
  cut(T, a) {
    { const c = a.bag.m.carbon, B = a.body; if (c) for (let i = 0; i < c.p.length; i += 3) c.p[i + 1] = Math.min(c.p[i + 1], B.H(c.p[i], c.p[i + 2]) - .007); } // havalandırmalı kaput: panjurlar kıvrımlı kaputu delmesin
    { const { cab, D } = a, lo = [], hi = []; for (let k = 0; k <= 8; k++) { const z = T.lerp(-.95, -1.285, k / 8), y = D.beltF(z); lo.push([cab.uz(z, y - .04), y - .04]); hi.unshift([cab.uz(z, y + .034), y + .034]); } cab.carve([...lo, ...hi], 'trim'); } // kapı camı ile kelebek cam arasında kesintisiz bel çıtası
    const { cab, D } = a, yb = 1.10; // arka camın iki yanındaki siyah kanatçıklar
    const rb = cab.uR + D.rwM; { const q = (z, y) => [cab.uz(z, y), y], P = []; for (let k = 0; k <= 4; k++) P.push(q(T.lerp(-.265, -.355, k / 4), T.lerp(1.095, 1.455, k / 4))); for (let k = 4; k >= 0; k--) P.push(q(T.lerp(-.435, -.525, k / 4), T.lerp(1.095, 1.455, k / 4))); cab.carve(P, 'trim'); }
    const rl = a.body.H(0, cab.zR(1.0)) + .075; for (const q of cab.t) if (q.j < 2 && q.m === 'trim' && !q.s) { const w = cab.v[q.v[0]]; if (w.z < -1.30 && w.u < rb - .03) q.m = 'paint'; } cab.carve([[rb - .055, 1.0], [cab.U + .2, 1.0], [cab.U + .2, rl], [rb - .055, rl + .01]], 'trim'); cab.carve([[rb - .032, 1.36], [cab.U + .2, 1.36], [cab.U + .2, 1.440], [rb - .010, 1.440], [rb - .030, 1.425]], 'trim'); cab.carve([[rb + .02, 1.10], [rb - .055, 1.115], [rb - .03, 1.425], [rb + .03, 1.425]], 'trim');
  },
  post(T, a) {
    const { D, kit, spoiler, bag, body, cab, zf, zr } = a, { M4, box, blob, blank, revolve, lerp, ss } = T; a.V3 = T.THREE.Vector3; const { fm, rm } = D, sm = (z, y) => body.at(body.uz(z, y), y), rs = (z, y) => { const q = sm(z, y); q.p.x *= -1; q.n.x *= -1; return q; };
    // --- tavan spoyleri (arka camın üstünü örter), yüksek fren lambası
    const cutS = spoiler ? .075 : 0, zs = -1.60, hwS = .592, yE = x => 1.450 - .020 * Math.pow(Math.abs(x) / hwS, 2.4), zE = x => -1.895 + cutS + .055 * Math.pow(Math.abs(x) / hwS, 2.4) + (spoiler ? .012 : .05) * Math.pow(Math.abs(x) / hwS, 14);
    const xw = (s, t) => (s * 2 - 1) * lerp(.575, hwS, t); const top = (s, t) => { const x = xw(s, t), z0 = zs, z = lerp(z0, zE(x), t), y0 = cab.H(x, z0) + .003, sl = (cab.H(x, z0) - cab.H(x, z0 + .1)) / .1, L = z0 - zE(x), y1 = yE(x) + .010, h = -t * t * t * .010; return [x, y0 + sl * L * t * (1 - t) + (y1 - y0) * t + h, z]; };
    sheet(T, a, 'paint', top, spoiler ? 16 : 24, spoiler ? 3 : 8, [0, 1, 0]);
    sheet(T, a, 'paint', (s, t) => { const p = top(s, 1); return [p[0] * lerp(1, .995, t), p[1] - t * .020, p[2] + t * .006]; }, spoiler ? 16 : 24, 1, [0, 0, -1]);
    sheet(T, a, 'trim', (s, t) => { const p = top(s, 1), x = p[0] * .995; return [x * lerp(1, .97, t), lerp(p[1] - .020, 1.396, t), lerp(p[2] + .006, zR_(cab, x, 1.396) - .002, t)]; }, 24, 2, [0, -1, -.2]);
    for (const e of [0, 1]) { const o = [e ? 1 : -1, 0, 0]; sheet(T, a, 'paint', (s, t) => { const p = top(e, s); return [p[0], p[1] - t * .020 * s, p[2]]; }, 8, 1, o); if (!spoiler) sheet(T, a, 'trim', (s, t) => { const p = top(e, s), y = p[1] - .020 * s; return [p[0] * lerp(1, .985, t), lerp(y, Math.min(y, 1.398), t * s), lerp(p[2], Math.min(p[2] + .05, -1.79), t * s)]; }, 8, 2, o); }
    bag.add('tail', box(.27, .011, .010), M4(0, 1.413, -1.850 + cutS * .45, .1)); bag.add('tailLens', box(.29, .017, .008), M4(0, 1.413, -1.857 + cutS * .45, .1));
    // tavan/ön cam birleşimindeki sıfır genişlikli üçgenlerin normalleri (koyu piksel yapıyordu)
    for (const m of ['paint', 'hood']) { const g = bag.m[m]; if (g) for (let i = 0; i < g.p.length; i += 3) if (g.p[i + 1] > 1.44 && g.p[i + 2] > .1 && g.p[i + 2] < .25 && Math.abs(g.p[i]) < .45 && g.n[i + 1] < .97) { g.n[i] = 0; g.n[i + 1] = .983; g.n[i + 2] = .186; } }
    // --- yüzgeç anten
    { const g = T.G(), y0 = cab.H(0, -1.43) - .004, n = 8, P = [[.075, 0], [.03, .022], [-.02, .055], [-.052, .070], [-.066, .066], [-.070, .02], [-.074, 0]]; bag.add('trim', T.extrudeX(P.map(q => [q[0] - 1.43, q[1] + y0]), [{ x: -.012 }, { x: -.004 }, { x: .004 }, { x: .012 }].map((s, i) => ({ ...s, s: 1, dy: i === 0 || i === 3 ? -.006 : 0 })))); bag.add('trim', blob(.055, .022, .16, .8, 12), M4(0, y0 + .004, -1.432)); }
    // --- tavan rayları (saten gümüş)
    { const g0 = .16, g1 = -1.47, n = kit === 2 ? 24 : 34, X = z => cab.hw(z, 1.47) * 0 + lerp(.548, .560, ss(.2, -.8, z)) - .030 * ss(-1.0, -1.5, z), H = z => cab.H(X(z), z), st = []; const g = T.G(); g.c = []; const pr = [[-.012, -.010], [-.014, .006], [-.007, .013], [.007, .013], [.014, .006], [.012, -.010]];
      for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(g0, g1, t), e = Math.min(t, 1 - t), lf = .031 * ss(-.02, .17, e) - .001, x = X(z); st.push([x, H(z) + lf, z]); }
      for (let j = 0; j < pr.length; j++) { const A = pr[j], B = pr[(j + 1) % pr.length], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy), b = g.p.length / 3; for (const s of st) for (const q of [A, B]) { g.p.push(s[0] + q[0], s[1] + q[1], s[2]); g.n.push(-dy / l, dx / l, 0); g.uv.push(0, 0); g.c.push(...RAIL); } for (let i = 0; i < n; i++) { const k = b + i * 2; g.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } T.flipG(g); bag.add('disc', g, null, true);
      for (const [z0, z1] of [[g0 + .005, g0 - .20], [g1 - .005, g1 + .22]]) for (const s of [-1, 1]) sheet(T, a, 'disc', (u, v) => { const z = lerp(z0, z1, u), t = Math.abs(z - z0) / Math.abs(g0 - g1), y = H(Math.min(g0, Math.max(g1, z))) + .031 * ss(-.02, .17, t); return [X(z) + s * .012, lerp(y, H(z) - .012, v * (u < .75 ? 1 : 1 - (u - .75) * 4)), z]; }, 8, 1, [s, 0, 0], { mirror: true, col: RAIL }); }
    // --- aynalar: boyalı üst kabuk, siyah alt, kehribar sinyal, kapı ayağı
    { const [z, y, x] = D.mir; bag.add('paint', blank(blob(.205, .125, .135, .66, 20)), M4(x, y + .030, z, 0, .16, .05), true); bag.add('trim', blob(.198, .050, .138, .7, 14), M4(x - .004, y - .024, z - .002, 0, .16, .05), true); bag.add('chrome', blob(.165, .098, .012, .7, 12), M4(x - .002, y + .026, z - .066, 0, .16, .05), true); bag.add('trim', blob(.18, .118, .02, .7, 12), M4(x - .001, y + .024, z - .060, 0, .16, .05), true); bag.add('amber', blob(.12, .007, .012, .8, 8), M4(x + .03, y - .003, z + .064, 0, .30, .05), true); bag.add('trim', blob(.13, .034, .075, .7, 10), M4(x - .105, y - .030, z - .005, 0, 0, .14), true); }
    for (const [z, y] of D.handle) { const q = body.at(body.uz(z, y), y).p; bag.add('trim', blob(.010, .050, .150, .75, 12), M4(q.x - .0005, y - .006, z + .004, 0, 0, .05), true); bag.add('paint', blank(blob(.030, .027, .195, .62, 16)), M4(q.x + .013, y + .006, z), true); }
    // --- silecekler
    { const wl = body.H(0, cab.zF(.93)) + .03; for (const [x0, L, w] of [[.10, .60, .06], [-.50, .48, .05]]) for (let k = 0; k < 1; k++) { const P = []; for (let i = 0; i <= 8; i++) { const x = x0 + L * (i / 8 - .12), y = wl - .002 + .022 * i / 8; P.push([x, y]); } band(T, a, 'trim', (x, y) => { const u = Math.min(cab.uF * 1.2, Math.abs(x)); const o = cab.at(Math.max(.001, T.uOfX(cab, Math.abs(x), y, 0)), y); if (x < 0) { o.p.x *= -1; o.n.x *= -1; } return o; }, P, .011, .011); } }
    { const yb = body.H(0, cab.zR(1.0)) + .062, cm = (x, y) => { const o = cab.at(T.uOfX(cab, Math.abs(x), y, 1), y); if (x < 0) { o.p.x *= -1; o.n.x *= -1; } return o; }; const q = cm(.10, yb + .012); bag.add('trim', blob(.085, .034, .040, .7, 10), M4(.10, yb + .012, q.p.z - .012, -.3)); band(T, a, 'trim', cm, dens([[.10, yb + .014], [-.24, yb + .010]], 6), t => .024 - .012 * t, .020, { h0: .002 }); }
    // --- yakıt kapağı (sağ taraf), marşpiyel
    band(T, a, 'under', rs, T.rpoly([[-1.40, .905], [-1.57, .905], [-1.57, 1.050], [-1.40, 1.050]], .035, 5).flatMap((q, i, A) => { const n = A[(i + 1) % A.length]; return Math.hypot(q[0] - n[0], q[1] - n[1]) > .04 ? [q, ...[1, 2, 3, 4].map(k => [lerp(q[0], n[0], k / 5), lerp(q[1], n[1], k / 5)])] : [q]; }), .0042, .0032, { closed: true, ch: .05, h0: -.004 });
    if (kit === 0) { const yb = D.body.yb(0), uA = body.uz(D.wb - D.Ra - .010, .3), uC = body.uz(-D.wb + D.Rar + .010, .3); bag.add('trim', T.sweep(body, uA, uC, .26, [[yb - .006, -.05], [yb - .006, .000], [yb + .020, .012], [yb + .066, .012], [yb + .080, -.004]], { n: 26 }), null, true); }
    // --- koltuk başlıkları/sırtları (yüksek oturma), direksiyon üstü, dikiz aynası
    const iq = kit === 2 ? 6 : 10; // geniş gövde kiti: üçgen bütçesi
    for (const x of [-.37, .37]) { bag.add('interior', blob(.46, .42, .14, .5, iq), M4(x, .98, -.40, -.22)); bag.add('interior', blob(.26, .17, .10, .6, iq), M4(x, 1.27, -.46, -.15)); bag.add('interior', blob(.24, .15, .09, .6, iq), M4(x, 1.21, -1.20, -.1)); } bag.add('interior', blob(1.24, .34, .14, .4, iq), M4(0, 1.0, -1.16, -.25)); bag.add('interior', blob(.24, .065, .03, .6, iq), M4(0, 1.36, .36, .1));
    // --- gizli egzoz susturucusu
    bag.add('under', revolve([[-.22, 0], [-.22, .075], [.22, .075], [.22, 0]], 14), M4(.30, .285, -1.80));
  },
};
function zR_(cab, x, y) { const o = [0, 0, 0]; let A = 2, B = 3; for (let i = 0; i < 22; i++) { const m = (A + B) / 2; cab.S(m, y, o); if (o[0] > x * Math.sign(x || 1)) A = m; else B = m; } return o[2]; }

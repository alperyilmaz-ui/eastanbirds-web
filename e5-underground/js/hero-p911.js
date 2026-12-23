// Porsche 911 Turbo S (992) — yumuşak kontrol ağı; Net ve oyma araçları hero-svj.js'ten
import { makeNet, projCarve, holer, bar, slab, letters, fit, rimBase, SIDE, TOP, FRONT, Sm } from './hero-svj.js';
const Z = (z, ...P) => P.map(q => [q[0], q[1], z + (q[2] || 0)]);
const COLS = [
  [[0, .13, 2.12], [0, .25, 2.19], [0, .42, 2.205], [0, .54, 2.165], [0, .597, 2.10], [0, .599, 2.099], [0, .600, 2.098], [0, .601, 2.097], [0, .602, 2.096]],
  [[.32, .13, 2.095], [.335, .25, 2.165], [.34, .42, 2.178], [.335, .54, 2.132], [.33, .607, 2.06], [.25, .616, 2.055], [.17, .618, 2.055], [.08, .620, 2.06], [0, .621, 2.06]],
  [[.58, .13, 1.99], [.615, .25, 2.06], [.625, .42, 2.065], [.62, .55, 1.995], [.60, .675, 1.905], [.50, .708, 1.88], [.40, .664, 1.88], [.20, .668, 1.90], [0, .673, 1.905]],
  [[.75, .13, 1.83], [.79, .25, 1.89], [.805, .42, 1.895], [.80, .57, 1.82], [.765, .715, 1.73], [.66, .775, 1.675], [.46, .705, 1.67], [.24, .708, 1.69], [0, .714, 1.70]],
  [[.83, .13, 1.62], [.875, .25, 1.67], [.892, .42, 1.67], [.89, .59, 1.60], [.855, .740, 1.52], [.735, .808, 1.48], [.50, .740, 1.49], [.25, .745, 1.50], [0, .752, 1.51]],
  Z(1.34, [.85, .13], [.90, .200], [.917, .42], [.917, .60], [.882, .752], [.755, .818], [.525, .770], [.26, .777], [0, .785]),
  Z(1.16, [.85, .13], [.90, .200], [.918, .42], [.920, .60], [.886, .757], [.762, .824], [.55, .796], [.27, .806], [0, .814]),
  Z(.94, [.84, .13], [.89, .200], [.902, .42], [.908, .61], [.877, .762], [.765, .828], [.585, .826], [.29, .846], [0, .855]),
  Z(.74, [.83, .13], [.885, .200], [.882, .42], [.892, .61], [.866, .768], [.768, .834], [.632, .862], [.31, .890], [0, .900]),
  Z(.50, [.83, .13], [.882, .200], [.866, .42], [.880, .61], [.858, .776], [.768, .845], [.640, .985], [.33, 1.032], [0, 1.043]),
  Z(.24, [.83, .13], [.882, .200], [.858, .42], [.874, .61], [.853, .782], [.768, .855], [.615, 1.130], [.34, 1.178], [0, 1.190]),
  Z(.02, [.83, .13], [.882, .200], [.856, .42], [.872, .615], [.852, .788], [.768, .864], [.590, 1.210], [.335, 1.262], [0, 1.275]),
  Z(-.22, [.83, .13], [.884, .200], [.860, .42], [.874, .62], [.853, .794], [.768, .873], [.568, 1.240], [.325, 1.292], [0, 1.303]),
  Z(-.50, [.835, .13], [.892, .200], [.875, .42], [.888, .63], [.863, .803], [.772, .882], [.548, 1.222], [.315, 1.276], [0, 1.289]),
  Z(-.80, [.85, .13], [.912, .200], [.912, .42], [.922, .64], [.890, .816], [.785, .893], [.530, 1.150], [.305, 1.215], [0, 1.232]),
  Z(-1.05, [.86, .13], [.922, .200], [.938, .42], [.944, .65], [.910, .828], [.800, .902], [.520, 1.078], [.30, 1.146], [0, 1.166]),
  Z(-1.30, [.86, .14], [.922, .215], [.944, .42], [.950, .655], [.916, .834], [.808, .905], [.525, 1.014], [.30, 1.068], [0, 1.086]),
  Z(-1.55, [.86, .15], [.918, .235], [.940, .43], [.947, .66], [.910, .830], [.800, .899], [.550, .956], [.31, .991], [0, 1.004]),
  Z(-1.80, [.855, .16], [.910, .260], [.930, .45], [.934, .66], [.895, .818], [.78, .880], [.575, .903], [.32, .919], [0, .926]),
  [[.83, .17, -1.99], [.885, .29, -2.03], [.90, .46, -2.045], [.898, .66, -2.04], [.858, .800, -2.01], [.755, .850, -2.0], [.56, .861, -2.0], [.32, .867, -2.0], [0, .871, -2.0]],
  [[.74, .18, -2.12], [.795, .30, -2.18], [.805, .47, -2.20], [.80, .66, -2.195], [.765, .782, -2.15], [.68, .822, -2.13], [.50, .828, -2.13], [.30, .830, -2.13], [0, .832, -2.13]],
  [[.50, .18, -2.205], [.545, .30, -2.272], [.55, .47, -2.295], [.547, .66, -2.288], [.525, .772, -2.24], [.47, .803, -2.22], [.35, .808, -2.22], [.2, .810, -2.22], [0, .812, -2.22]],
  [[.26, .18, -2.235], [.28, .30, -2.305], [.28, .47, -2.328], [.28, .66, -2.32], [.27, .768, -2.27], [.24, .796, -2.25], [.18, .800, -2.25], [.10, .802, -2.25], [0, .803, -2.25]],
  [[0, .18, -2.242], [0, .30, -2.312], [0, .47, -2.335], [0, .66, -2.328], [0, .766, -2.277], [0, .794, -2.257], [0, .796, -2.256], [0, .797, -2.255], [0, .798, -2.254]],
];
const sideN = q => q.nx > .25, topN = q => q.ny > .3, frontN = q => q.nz > .2, rearN = q => q.nz < -.2;
export default {
  tw: .255, rr: .267, ra: .036, rear: { w: 1.235, r: 1.05 },
  skip: ['rearWindow', 'pillar', 'sills', 'mirrors', 'handles', 'wipers', 'exhaust', 'interior', 'plateF'],
  rimGeo(T, D, wAdd) { const { PI } = Math; return rimBase(T, D, wAdd, { dish: .010, hub: .046, nut: [.35, .36, .38], fn: (S, xl, r1) => { for (const s of [-1, 1]) { S({ n: 10, w0: .024, w1: .021, off: s * .105, slant: s * .085, xh: xl - .040, xl: xl - .003, r0: .044, th: .034, bev: .32, cv: 1.5, st: 6 }); } S({ n: 10, w0: .030, w1: .020, xh: xl - .040, xl: xl - .030, r0: .04, r1: r1 * .45, th: .025, st: 3 }, [.35, .35, .36]); } }); },
  def(T, D, kit) {
    D.net = COLS;
    D.body = { yref: .5, zF: [[.13, 2.12], [.42, 2.2], [.6, 2.1], [.8, 1.6]], zR: [[.2, -2.24], [.5, -2.33], [.9, -2.2]], sF: 1.9, sR: -2.1, nF: [2.6, 2.4], nR: [4, 2.6], hw: (z, y) => .905 + .03 * T.ss(0, -.9, z), yb: z => .135, yt: [[-2.3, .80], [-1.3, .9], [0, .86], [.9, .82], [1.4, .80], [2.0, .62]], r: .02, crown: .01, ce: 2 };
    D.cab = { yref: .95, zF: [[.85, .82], [1.0, .54], [1.2, .15], [1.29, -.08]], zR: [[.88, -1.7], [1.05, -1.3], [1.2, -.85], [1.29, -.5]], sF: y => D.cab.zF_(y) - .2, sR: y => D.cab.zR_(y) + .3, nF: [4, 2.5], nR: [3, 2.5], hw: T.cabHW([[.85, .74], [1.0, .68], [1.29, .52]], .2), yt: 1.27, r: .03, crown: .02, ce: 2 };
    D.win = [[[.58, .88], [-.40, .89], [-.40, 1.2], [.05, 1.2]], [[-.44, .89], [-.98, .92], [-.8, 1.1], [-.44, 1.2]]]; D.wsM = .05; D.rwM = .1; D.roofM = .04;
    D.lines = { side: [[[.60, .845], [.655, .62], [.60, .225], [-.40, .225], [-.545, .42], [-.565, .87]], [[1.62, .50], [1.90, .52]], [[-1.63, .52], [-1.98, .60], [-2.10, .70]]], top: [[[2.03, 0], [2.00, .30], [1.86, .455], [1.5, .545], [.84, .665]], [[-1.33, 0], [-1.33, .50], [-1.80, .56], [-2.12, .57]]], rear: [], front: [] };
    D.hz = [.98, 1.96, .50]; D.dash = [.60, .86]; D.mir = [.5, .9, .8]; D.handle = []; D.wing = { z: -2.06, w: .66, roof: 0 }; D.plateF = [.30, 2.2]; D.plateR = [.475, -2.345]; D.exh = [[.43, .245, .04, -2.36], [-.43, .245, .04, -2.36], [.545, .245, .04, -2.34], [-.545, .245, .04, -2.34]];
  },
  faces(T, a) {
    const { D, body, bag, cab } = a, { M4, PI } = T, wb = D.wb; const old = [], hw0 = body.hw; for (const k in bag.m) { if (D.kit === 2 && (k === 'paint' || k === 'chrome')) old.push(bag.m[k]); else delete bag.m[k]; } cab.t = [];
    makeNet(T, D.net, { hr: [1], corner: [4, 19], side: 5, smooth: true, dMax: .055, blur: (c, r) => r >= 2.4 && c < 4 ? .11 : 0 }).install(body, (i, j) => j === 0 ? 'trim' : j >= 5 && i >= 7 ? 'keep' : 'paint'); fit(old, hw0, body);
    for (const zc of [wb, -wb]) { const R = zc > 0 ? D.R : D.Rr, Ra = zc > 0 ? D.Ra : D.Rar, P = []; for (let i = 0; i <= 44; i++) { const q = -.02 + i / 44 * (PI + .04); P.push([-(zc + Math.cos(q) * Ra), R + Math.sin(q) * Ra]); } P.push([-(zc - Ra), .02], [-(zc + Ra), .02]);
      const sel = q => q.nx > .1 && q.x > .6, ins = [...projCarve(body, P, SIDE, 'x', { sel }), ...projCarve(body, P, SIDE, 'x', { sel, from: 'trim' })]; body.recess(ins, .10, [-1, 0, 0], bag, 'under', null); body.drop('x');
      const xo = body.hw(zc, .3) - .05, a0 = -Math.asin(Math.min(.9, (R - .165) / Ra)), LM = new T.THREE.Matrix4().multiplyMatrices(M4(0, R, zc), new T.THREE.Matrix4().makeBasis(new T.THREE.Vector3(1, 0, 0), new T.THREE.Vector3(0, 0, 1), new T.THREE.Vector3(0, 1, 0)));
      bag.add('under', T.revolve([[xo - .30, .001], [xo - .30, Ra + .004], [xo, Ra + .010]].reverse(), 26, { a0, a1: PI - a0 }), LM, true); }
    D.headP = [[.67, .67, 1.88]]; D.tailP = [[.6, .77, -2.26]];
  },
  cut(T, a) {
    const { body, bag, D, kit } = a, { rpoly } = T, S = Sm, hole = holer(T, body, bag); for (const q of body.t) if (q.m === 'keep') q.m = 'paint';
    const glass = (P, ax, sel, r = .012, g = .014) => { P = rpoly(P, r); projCarve(body, P, ax, 'trim', { grow: g, sel }); projCarve(body, P, ax, 'glass', { from: 'trim', sel, passes: 1 }); };
    glass([[.815, -.3], [.80, .25], [.74, .50], [.67, .612, .03], [.10, .520, .04], [.075, .3], [.07, -.3]], TOP, topN);
    const up = q => q.nx > .3 && q.y > .82;
    projCarve(body, rpoly(S([[.615, .872], [-1.03, .922, .02], [-.86, 1.060, .10], [-.52, 1.178, .1], [-.15, 1.205, .1], [.10, 1.158, .1]]), .02), SIDE, 'trim', { grow: .012, sel: up });
    for (const P of [[[.60, .876], [-.385, .890], [-.385, 1.190, .01], [-.15, 1.203, .1], [.10, 1.155, .1]], [[-.425, .892], [-1.008, .926, .02], [-.85, 1.056, .10], [-.53, 1.173, .1], [-.425, 1.188, .01]]]) projCarve(body, rpoly(S(P), .012), SIDE, 'glass', { from: 'trim', sel: up });
    glass([[-.60, -.3], [-.605, .30], [-.66, .435, .05], [-1.27, .395, .05], [-1.285, -.3]], TOP, topN);
    hole([[-1.36, -.3], [-1.36, .36], [-1.40, .40], [-1.70, .43], [-1.735, .40], [-1.735, -.3]], TOP, topN, .05, [0, -1, 0], 'under', { rim: .006, r: .015 });
    // ön girişler
    hole([[-.1, .155], [.385, .155], [.415, .335], [-.1, .345]], FRONT, frontN, .09, [0, 0, -1], 'grille', { rim: .006, r: .02 });
    hole([[.455, .185], [.775, .185], [.822, .36], [.80, .475], [.60, .468], [.470, .405]], FRONT, frontN, .10, [0, 0, -1], 'under', { rim: .006, r: .025 });
    // farlar: eğik eksende oval
    { const V = T.THREE.Vector3, n = new V(.24, .46, .86).normalize(), r = new V(0, 1, 0).cross(n).normalize(), u = n.clone().cross(r), q = body.at(T.uOfX(body, .672, .655, 0), .655).p, ax = w => { const x = w.x - q.x, y = w.y - q.y, z = w.z - q.z; return [x * r.x + y * r.y + z * r.z, x * u.x + y * u.y + z * u.z]; }; D.lampF = { q, n, r, u }; const P = []; for (let i = 0; i < 40; i++) { const t = i / 40 * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); P.push([.098 * Math.sign(c) * Math.pow(Math.abs(c), .92), .132 * Math.sign(s) * Math.pow(Math.abs(s), .95)]); } const sel = w => w.nx * n.x + w.ny * n.y + w.nz * n.z > .3 && w.z > 1.5; projCarve(body, P, ax, 'trim', { grow: .005, sel }); const ins = projCarve(body, P, ax, 'lens', { from: 'trim', sel, passes: 1 }); body.recess(ins, .075, [-n.x, -n.y, -n.z], bag, 'trim', 'under', { keep: true }); }
    // arka çamurluk girişi
    hole(S([[-.635, .45], [-.70, .735], [-.785, .765], [-.765, .60], [-.735, .43]]), SIDE, sideN, .07, [-1, 0, .3], 'under', { r: .02 });
    // --- arka
    hole([[-.1, .752], [.62, .760], [.855, .738], [.85, .716], [.60, .728], [-.1, .722]], FRONT, rearN, .014, [0, 0, 1], 'trim', { r: .006, keep: 'tailLens' });
    projCarve(body, rpoly([[-.1, .24], [.80, .24], [.80, .345], [.68, .385], [.30, .39], [.26, .37], [-.1, .37]], .02), FRONT, 'trim', { sel: rearN });
    hole([[.735, .43], [.79, .43], [.80, .61], [.765, .61]], FRONT, rearN, .04, [.3, 0, 1], 'under', { rim: .005, r: .01 });
  },
  post(T, a) {
    a.cab.raw = (p, y, i, o) => { o[0] = 0; o[1] = y; o[2] = .45; return o; }; // cam dibi gölgesi ağda gerekmez
    const { body, bag, D, kit, spoiler } = a, { M4, PI, lerp, box } = T, V3 = T.THREE.Vector3, B = (m, p, q, w, h, up, mir) => bar(T, bag, m, p, q, w, h, up, mir), P = (m, pts, d, mir) => slab(T, bag, m, pts, d, mir);
    const fp = (x, y, d = 0) => { const q = body.at(T.uOfX(body, x, y, 0), y).p; return [x, y, q.z + d]; }, rp = (x, y, d = 0) => { const q = body.at(T.uOfX(body, x, y, 1), y).p; return [x, y, q.z + d]; }, line = (m, pts, w, h, up) => { for (let i = 0; i < pts.length - 1; i++) B(m, pts[i], pts[i + 1], w, h, up); };
    { const v = body.v, g = T.G(); for (const q of body.t) if (q.m === 'paint' || q.m === 'trim') { const Q = q.v.map(i => v[i]); if (!Q.every(w => w.y > .84 && w.z < .9 && w.z > -1.3)) continue; const b = g.p.length / 3; for (const w of Q) { g.p.push(Math.max(0, w.x - w.nx * .012), w.y - w.ny * .012, w.z - w.nz * .012); g.n.push(-w.nx, -w.ny, -w.nz); g.uv.push(0, 0); } g.i.push(b, b + 2, b + 1); } bag.add('interior', g, null, true); }
    // --- far içi
    { const { q, n, r, u } = D.lampF, M = (a, b, d) => { const m = new T.THREE.Matrix4().makeBasis(n, u, r.clone().negate()); const p = q.clone().addScaledVector(r, a).addScaledVector(u, b).addScaledVector(n, d); return m.setPosition(p); };
      const bowl = T.revolve([[-.012, .092], [-.045, .080], [-.062, .05]], 32), S = new T.THREE.Matrix4().makeScale(1, 1.34, 1); bag.add('trim', bowl, M(0, 0, -.01).multiply(S), true);
      bag.add('chrome', T.revolve([[-.03, .040], [-.045, .034], [-.052, .02]], 26), M(0, .0, .008), true); bag.add('head', T.revolve([[-.050, .026], [-.036, .018], [-.032, 0]], 22), M(0, 0, .008), true);
      for (const [x, y] of [[-.047, .058], [.047, .058], [-.047, -.058], [.047, -.058]]) { bag.add('head', T.blob(.012, .034, .034, .5, 10), M(x, y, -.030), true); bag.add('chrome', T.blob(.012, .046, .046, .5, 10), M(x, y, -.037), true); } }
    // --- ön: çift LED şerit, kanatlar
    { const st = (m, x0, x1, y0, h, o, d = .03, lift) => bag.add(m, T.sweep(body, x0 ? T.uOfX(body, x0, y0, 0) : 0, T.uOfX(body, x1, y0, 0), y0, [[y0 - h / 2, o - d], [y0 - h / 2, o], [y0 + h / 2, o], [y0 + h / 2, o - d]], { n: 18, lift }), null, true);
      for (const y of [.418, .372]) st('head', .478, .79, y, .011, -.014); st('trim', .475, .792, .395, .034, -.024); for (const y of [.305, .240]) st('trim', .47, .80, y, .012, -.03); for (const y of [.205, .255, .305]) st('trim', 0, .385, y, .010, -.03, .04); st('trim', 0, .845, .137, .014, .03, .06); }
    { const z = 1.99, y = body.H(0, z) + .002, M = M4(0, y, z, -PI / 2 + .36), sh = k => { const s = new T.THREE.Shape(); s.moveTo(-.024 * k, .030 * k); s.lineTo(.024 * k, .030 * k); s.quadraticCurveTo(.028 * k, -.012 * k, 0, -.034 * k); s.quadraticCurveTo(-.028 * k, -.012 * k, -.024 * k, .030 * k); return s; }; for (const [k, d, m] of [[1, .003, 'chrome'], [.86, .004, 'amber'], [.4, .005, 'trim']]) bag.add(m, T.fromGeo(new T.THREE.ExtrudeGeometry(sh(k), { depth: d, bevelEnabled: false })), M); }
    // --- kapı kolu, marşpiyel, ayna
    { const p = (z, y) => { const q = body.at(body.uz(z, y), y).p; return [q.x + .001, y, z]; }; B('trim', p(-.33, .742), p(-.50, .748), .006, .030); B('paint', p(-.335, .743), p(-.495, .748), .012, .024); const Q = [[.80, .13], [.4, .13], [0, .13], [-.4, .13], [-.78, .13]].map(([z, y]) => [body.hw(z, .16) - .01, y + .012, z]); for (let i = 0; i < 4; i++) B('trim', Q[i], Q[i + 1], .06, .03); }
    { B('trim', [.80, .845, .46], [.905, .900, .43], .07, .022); bag.add('paint', T.blank(T.blob(.205, .125, .12, .72, 18)), M4(.965, .945, .425, 0, .16, .05), true); bag.add('trim', T.blob(.19, .03, .10, .7, 10), M4(.955, .890, .43, 0, .16, .05), true); bag.add('chrome', T.blob(.170, .095, .012, .7, 14), M4(.960, .947, .366, 0, .12, .05), true); }
    // --- arka: ızgara dilimleri, kanat, yazı
    for (let i = 0; i < 9; i++) { const x = .022 + i * .044; B(i === 0 ? 'trim' : 'trim', [x, body.H(x, -1.37) - .002, -1.37], [x * 1.05, body.H(x, -1.725) - .002, -1.725], .016, .02); }
    { const u0 = T.uOfX(body, .845, .735, 1); bag.add('tail', T.sweep(body, u0, body.U, .740, [[.739, .0], [.739, .012], [.751, .012], [.751, .0]], { n: 34, lift: u => -.018 * T.ss(.30, 0, u - u0) }), null, true); }
    letters(T, bag, 'trim', 'PORSCHE', (p, b) => rp(-p < 0 ? Math.abs(p) : Math.abs(p), .655 + b, -.004).map((v, i) => i ? v : -p), .034, .052, .026, .0075, .010, [0, 0, 1]);
    if (!spoiler) { const n = 26, W = .74, st = (y0, dz, w) => Array.from({ length: n + 1 }, (_, i) => { const x = lerp(-w, w, i / n), e = Math.abs(x / w); return { x, dy: y0 - .030 * Math.pow(e, 3), dz: dz + .13 * Math.pow(e, 2.4), s: 1 - .35 * Math.pow(e, 6) }; }); bag.add('paint', T.blank(T.extrudeX(T.FOIL(.26, .075, .08), st(.918, -2.115, W)))); bag.add('trim', T.extrudeX([[.10, -.012], [-.10, -.012], [-.10, .0], [.10, .004]], st(.862, -2.06, W * .86))); for (const x of [.30]) P('trim', [[x, .84, -1.98], [x, .84, -2.10], [x, .915, -2.13], [x, .915, -2.04]], [.02, 0, 0]); }
    // --- egzoz + difüzör
    { for (const x of [.425, .550]) { const z = rp(x, .26)[2] - .012, ring = (w, h, r) => T.rpoly([[-w, -h], [w, -h], [w, h], [-w, h]], r, 5), O = ring(.056, .042, .020), I = ring(.049, .035, .016), g = T.G(), add = (A, za, B2, zb, inv) => { const b = g.p.length / 3; A.forEach((p, i) => { const q = B2[i], l = Math.hypot(p[0], p[1]) || 1, k = inv ? -1 : 1; for (const [w, zz] of [[p, za], [q, zb]]) { g.p.push(w[0], w[1], zz); if (za === zb) g.n.push(0, 0, -1); else g.n.push(k * p[0] / l, k * p[1] / l, 0); g.uv.push(0, 0); } const j = (i + 1) % A.length, a0 = b + i * 2, a1 = b + j * 2; g.i.push(a0, a0 + 1, a1, a1, a0 + 1, a1 + 1); }); }; add(O, -.02, O, .12, 0); add(O, -.02, I, -.02, 0); add(I, -.02, I, .06, 1); T.flipG(g); bag.add('chrome', g, M4(x, .270, z), true); bag.add('under', box(.092, .06, .004), M4(x, .270, z + .05), true); }
      for (const x of [.08, .20]) P('trim', [[x, .20, -2.10], [x, .185, -2.30], [x, .30, -2.325], [x, .32, -2.25]], [.012, 0, 0]); P('trim', [[0, .15, -1.95], [.62, .15, -1.95], [.66, .205, -2.20], [0, .205, -2.27]], [0, -.012, 0]); }
    bag.add('rev', box(.10, .012, .006), M4(.60, .70, rp(.6, .7)[2] - .001), true); bag.add('tail', box(.30, .008, .01), M4(0, 1.262, -.585));
    // --- silecek, iç mekân
    { const h = (x, z) => body.H(x, z) + .012; B('trim', [.05, h(.05, .77), .77], [.52, h(.52, .66), .66], .014, .012, [0, 1, 0], false); B('trim', [-.50, h(.5, .70), .70], [-.04, h(.04, .78), .78], .014, .012, [0, 1, 0], false); }
    { const m = 'interior', b = (w, h, d, x, y, z, mir) => bag.add(m, box(w, h, d), M4(x, y, z), mir); b(1.6, .02, 2.0, 0, .20, -.2); b(1.5, .60, .02, 0, .54, .68); b(.02, .62, 1.7, .76, .53, -.2, true); b(1.4, .02, .8, 0, .84, -.95); b(.20, .30, 1.2, 0, .38, 0);
      bag.add(m, T.extrudeX([[.70, .87], [.44, .875], [.34, .83], [.38, .62], [.70, .6]], [{ x: -.75 }, { x: .75 }])); bag.add('fog', box(.22, .05, .004), M4(.36, .835, .345, -.1)); const t = T.fromGeo(new T.THREE.TorusGeometry(.175, .014, 8, 28)), W = M4(.36, .81, .20, .35); bag.add(m, t, W); bag.add(m, box(.33, .03, .015), W);
      for (const x of [.36, -.36]) { bag.add(m, T.blob(.48, .14, .5, .5, 12), M4(x, .42, -.05)); bag.add(m, T.blob(.48, .66, .13, .5, 12), M4(x, .72, -.33, -.3)); bag.add(m, T.blob(.26, .18, .08, .6, 10), M4(x, 1.06, -.44, -.25)); bag.add(m, T.blob(.42, .40, .12, .5, 12), M4(x, .78, -.86, -.35)); } }
  },
};

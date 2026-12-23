// Bugatti Chiron (2020): at nalı ızgara, 4+4 kare LED, kapıyı saran C çizgisi, iki ton (ön boya / arka karbon), sırt omurgası, boydan boya ışık çubuğu. Ölçüler metre, z ileri.
import { H3, topCut, topSkin } from './hero-jesko.js';
/** C çizgisi: gövde yanında (z,y), A direği dibinden kapı arkasını dolanıp eşiğe */
const CB = [[-.742, .90], [-.768, .80], [-.775, .70], [-.752, .58], [-.690, .46], [-.585, .355], [-.44, .275], [-.25, .222], [.0, .196], [.45, .186], [.90, .186]];
const CT = [[.80, .872], [.62, .962], [.40, 1.050], [.18, 1.103], [-.06, 1.122], [-.28, 1.108], [-.48, 1.062], [-.63, .990]];
const RP = [[-.1, .315], [.62, .315], [.88, .345, .10], [1.03, .47, .14], [1.03, .68, .10], [.95, .775, .10], [.62, .790, .2], [-.1, .775]], BAR = .668, lift = a => .018 * Math.min(1, Math.max(0, a / 1.0)) ** 2;
export default {
  tw: .285, rr: .262, ra: .022, rear: { w: 1.245, r: 1 }, skip: ['rearWindow', 'pillar', 'sills', 'handles', 'exhaust', 'plateF', 'mirrors'],
  def(T, D, kit) {
    const { ss, gau, add } = T, zC = T.curve([[.18, -.10], [.24, -.32], [.30, -.50], [.355, -.585], [.46, -.690], [.58, -.752], [.70, -.775], [.80, -.768], [.95, -.72]]);
    { const ra = D.Ra - D.R; D.R = .340; D.Ra = D.R + ra; D.Rr = .355; D.Rar = D.Rr + ra; D.kr = D.Rr / D.R; } // 285/30 R20 – 355/25 R21
    const wb = D.wb, plan = T.curve([[-2.2, .945], [-1.4, .982], [-1.0, .972], [-.6, .925], [0, .905], [.6, .915], [1.35, .972], [1.9, .955], [2.3, .92]]), sec = T.curve([[.12, -.05], [.22, -.016], [.4, 0], [.62, .003], [.76, -.014], [.92, -.07]]);
    D.body = { yref: .5, zF: add([[.12, 2.17], [.20, 2.255], [.32, 2.295], [.48, 2.305], [.60, 2.275], [.70, 2.20], [.80, 2.05]], [0, [[.14, .02], [.3, 0]], [[.14, .03], [.3, 0]], [[.14, .05], [.3, .01], [.4, 0]]][kit]), zR: [[.12, -1.98], [.25, -2.06], [.38, -2.125], [.60, -2.17], [.78, -2.205], [.83, -2.215], [.92, -2.12]], sF: 1.46, sR: -1.70, nF: [2.9, 2.15], nR: [3.7, 2.3],
      hw: (z, y) => { const f = z > 0, d = Math.hypot(z - (f ? wb : -wb), (y - (f ? D.R : D.Rr)) * (y < .35 ? .35 : 1)) - (f ? D.Ra : D.Rar), door = ss(.98, .5, z) * ss(-.95, -.5, z);
        return plan(z) + sec(y) + .022 * (d < 0 ? 1 : gau(d, .11)) + .040 * ss(.05, -.11, z - zC(y)) * ss(-1.5, -.9, z) * ss(.16, .30, y) - door * .030 * gau(y - .40, .13); },
      yb: () => .125, yt: [[-2.2, .825], [-1.9, .872], [-1.45, .915], [-1.0, .915], [-.6, .885], [-.1, .848], [.5, .838], [1.0, .858], [1.4, .862], [1.7, .828], [1.95, .770], [2.12, .705], [2.25, .640]], r: z => .075 + .03 * ss(1.6, 2.1, z),
      crown: [[-2.1, 0], [-1.5, .004], [-.5, .02], [.5, .035], [1.2, .035], [1.8, .03], [2.1, .012], [2.2, 0]], ce: 2, bump: (x, z) => -.030 * gau(x - .57, .12) * ss(.6, 1.0, z) * ss(2.0, 1.6, z) };
    D.cab = { yref: 1.0, zF: [[.75, 1.24], [.85, 1.09], [1.0, .78], [1.1, .50], [1.18, .22]], zR: [[.7, -2.03], [1.3, -2.0]], sF: y => D.cab.zF_(y) - .24, sR: -1.76, nF: [3.6, 2.3], nR: [2.7, 2.2],
      hw: (() => { const f = T.curve([[.82, .815], [.92, .790], [1.03, .735], [1.12, .650], [1.2, .55]]); return (z, y) => f(y) * (1 - .36 * ss(-.35, -2.0, z)) - .08 * Math.max(0, z) ** 2; })(),
      yt: [[-2.03, .832], [-1.75, .898], [-1.35, .985], [-.9, 1.070], [-.5, 1.125], [-.05, 1.158], [.25, 1.150]], r: .075, crown: .046, ce: 2.1 };
    D.win = [[[.70, .884, .03], [-.27, .888], [-.27, 1.080, .02], [-.02, 1.090, .1], [.26, 1.052, .1]], [[-.31, .888], [-.60, .892, .05], [-.50, 1.015, .08], [-.31, 1.072, .02]]]; D.wsM = .05; D.rwM = .1; D.roofM = .035;
    // son 5 çizgi: eşik altında, ikinci tonun koyuluğunu veren gölge lekesi (post → tone2)
    D.lines = { side: [[[.74, .86], [.80, .62], [.74, .40], [.56, .215], [-.20, .235]], [[1.70, .245], [2.0, .255]], ...Array(5).fill([[.1, .131], [-.3, .131]])], top: [[[2.23, .155], [1.9, .32], [1.5, .52], [1.12, .73], [.98, .80]], [[-1.42, 0], [-1.42, .80]]], front: [], rear: [], cap: [] };
    D.hz = [1.15, 2.06, .40]; D.dash = [.88, .815]; D.mir = [.62, .92, .83]; D.wing = { z: -1.98, w: .76, roof: 0 }; D.plateR = [.545, -2.13]; D.exh = [[-.12, .225, .045, -2.12], [.12, .225, .045, -2.12]];
  },
  faces(T, a) {
    const { rpoly } = T, { D, body, B, open, lamp, front, rear, zf, zr } = a;
    // at nalı
    a.A.shoe = rpoly([[-.1, .165], [.135, .165, .03], [.178, .23, .05], [.200, .38, .1], [.192, .51, .1], [.152, .595, .08], [.082, .645, .08], [0, .660, .06], [-.1, .655]], .03, 6); open(body, a.A.shoe, .07, front, 'grille', { rim: .016 });
    // yan alt girişler
    open(body, rpoly([[.32, .285, .02], [.62, .292], [.93, .335, .03], [.97, .405, .04], [.90, .425, .03], [.60, .388], [.34, .372, .03]], .03), .07, front, 'grille', { rim: .006 });
    // farlar
    lamp(rpoly([[.395, .640, .006], [.565, .597, .03], [.96, .634, .05], [1.075, .686, .03], [1.055, .722, .03], [.60, .674, .05]], .02), .065, front, 'lens', 'under', { grow: .006 });
    D.headP = [[.68, .65, zf(.68, .65)]]; D.tailP = [[.72, .69, zr(.72, .69)]];
    // arka: tüm genişlikte siyah petek çukur + alt difüzör boşluğu
    open(body, B(rpoly(RP, .05)), .055, rear, 'grille', { rim: .008 }); open(body, B(rpoly([[-.1, .09], [.86, .09], [.90, .22], [.80, .262], [-.1, .272]], .03)), .10, rear, 'under', { rim: .006 });
  },
  cut(T, a) {
    const { rpoly } = T, { bag, body, cab, D, open } = a, u = q => [body.uz(q[0], q[1]), q[1]], h = H3(T), S = h.smooth(CB, 6);
    a.A.Y = topSkin(body, 1.0, 2.1);
    // kapı arkası hilal hava girişi (C çizgisinin içinde)
    { const o = S.filter(q => q[1] < .835 && q[1] > .315), out = o.map(q => [q[0] + .014, q[1] + .004]), inn = o.map(q => { const t = (q[1] - .315) / .52; return [q[0] + .014 + .115 * Math.sin(Math.min(1, Math.max(0, t * .9 + .1)) * Math.PI) ** .7 + .012, q[1] + .01 * (1 - t)]; }).reverse(), P = [...out, ...inn].map(u); body.refine(P); open(body, P, .10, [-1, 0, 0], 'grille', { rim: .004 }); }
    // iki ton: C'nin arkası, eşik altı ve ön dudak karbon
    { const P = [[body.uz(-.72, .97), 1.4], [body.uz(-.72, .97), .97], ...S.map(u), [body.uz(.96, .186), -.2], [body.U + 1, -.2], [body.U + 1, 1.4]]; body.refine(P); body.carve(P, 'tone2'); const F = [[-.1, -.1], [-.1, .205], [body.uz(1.45, .21), .235], [body.uz(.9, .2), .186], [body.uz(.9, .2), -.1]]; body.refine(F); body.carve(F, 'carbon'); }
    body.carve([[-.675, -.2], [-.675, 1.3], [-2.6, 1.3], [-2.6, -.2]], 'tone2', { sheet: 1 });
    for (const q of cab.t) { if (q.m === 'paint') q.m = 'tone2'; else if (q.j < 2 && q.m === 'trim' && !q.s && cab.v[q.v[0]].z < -.75) q.m = 'tone2'; }
    { const P = [[cab.uz(.66, .9), .84], [cab.uz(-.62, .9), .84], [cab.uz(-.62, .9), .90], [cab.uz(.66, .9), .90]]; cab.carve(P, 'trim', { from: 'tone2' }); }
    // omurganın iki yanında motor camları
    const E = rpoly([[-.60, .055], [-.60, .30], [-.98, .285], [-1.36, .16], [-1.40, .055]], .035, 5); cab.refine(E, { sheet: 1, from: 'tone2', min: .035 }); cab.carve(E, 'trim', { sheet: 1, from: 'tone2', grow: .010 }); { const i = cab.carve(E, 'glass', { sheet: 1, from: 'trim' }); cab.recess(i, .03, [0, -1, 0], bag, 'trim', null, { keep: true }); }
    // farların üstündeki çamurluk panjuru yok; kaput temiz
  },
  post(T, a) {
    const { rpoly, blank, extrudeX, blob, box, M4, FOIL, lerp, ss, gau, PI, sweep, revolve, THREE } = T, { D, kit, bag, body, cab, at, zf, zr, spoiler } = a, h = H3(T), up = [0, 1, 0];
    const fr = (u, y, d = 0) => { const q = body.at(u, y), n = new THREE.Vector3(q.n.x, 0, q.n.z).normalize(), y1 = new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(y1, n); return new THREE.Matrix4().makeBasis(x, y1, n).setPosition(q.p.x + n.x * d, y, q.p.z + n.z * d); };
    const onB = (P, d) => { const X = P.map(q => body.at(Math.max(0, q[0]), q[1])); return [X.map((q, i) => [P[i][0] <= 0 ? 0 : q.p.x + q.n.x * d, q.p.y + q.n.y * d, q.p.z + q.n.z * d]), X.map(q => [q.n.x, q.n.y, q.n.z])]; };
    // ikinci ton: aynı boyanın koyusu (derz haritasının gölgeli sabit noktasına bağlanır)
    { const g = bag.m.tone2, uv = T.atlasUV(0, body.uz(-.1, .5), .120, 0, 0, 0); delete bag.m.tone2; g.uv = g.uv.map((_, i) => uv[i & 1]); bag.add('paint', g); }
    // --- at nalı çerçevesi, ızgara, arma
    { const P = a.A.shoe.filter(q => q[0] >= -.02), Q = [[0, .165], ...P.filter(q => q[0] > .004), [0, .655]]; const [p, n] = onB(Q, -.002); bag.add('chrome', h.ribbon(p, n, h.half(.032, .022, 6)), null, true); bag.add('chrome', h.slab([[-.05, .165], [.05, .165], [.012, .215], [-.012, .215]], zf(0, .19) - .012, .012));
      const z = zf(0, .56) - .012; bag.add('chrome', revolve([[0, .052], [.008, .050], [.010, 0]], 28), new THREE.Matrix4().multiplyMatrices(M4(0, .565, z, 0, 0, 0, 1.0, .50, 1), M4(0, 0, 0, 0, -PI / 2, 0))); bag.add('red', revolve([[.009, .046], [.0125, .044], [.0135, 0]], 28), new THREE.Matrix4().multiplyMatrices(M4(0, .565, z, 0, 0, 0, 1.0, .47, 1), M4(0, 0, 0, 0, -PI / 2, 0))); const g = h.word('BUGATTI', .0125, { sl: 0, gap: .25, w: .18, d: .002 }); bag.add('plate', h.litW(g), M4(-g.w / 2 + .001, .559, z + .0135)); }
    // --- far içi: 4 kare LED + alt ışık çizgisi
    for (let i = 0; i < 4; i++) { const u0 = .606 + i * .1065, y = .637 + i * .0135 + (i === 3 ? .003 : 0), M = fr(u0, y, -.034), s = 1 - (i === 0 ? .12 : 0); const f = rpoly([[-.048, -.026], [.044, -.022], [.050, .026], [-.042, .022]].map(q => [q[0] * s, q[1] * s]), .008), q = rpoly([[-.034, -.016], [.030, -.014], [.036, .016], [-.028, .014]].map(q => [q[0] * s, q[1] * s]), .005); bag.add('chrome', h.slab(f, -.02, .022, [q]), M, true); bag.add('head', h.slab(q, -.016, .010), M, true); }
    { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14; P.push([lerp(.50, 1.05, t), .620 - .012 * Math.sin(Math.min(1, t * 2.2) * PI / 2) + .028 * t + .050 * t * t]); } const [p, n] = onB(P, -.012); bag.add('head', h.ribbon(p, n, h.half(.005, .004, 3)), null, true); }
    // --- ön: gümüş şerit + karbon dudak
    { const P = [[.22, .238], [.45, .252], [.70, .268], [.95, .305], [1.10, .352]], [p, n] = onB(h.smooth(P, 6), 0); bag.add('chrome', h.ribbon(p, n, [[-.011, -.004], [-.010, .010], [.010, .010], [.011, -.004]]), null, true); }
    { const uE = body.uz(D.wb + D.Ra + .02, .2); bag.add('carbon', sweep(body, 0, uE, .20, [[.095, -.12], [.095, .055], [.108, .066], [.122, .058], [.15, .012], [.19, .004], [.2, -.02]], { n: 40, fade: .30, lift: u => .012 * ss(.55, .85, u) }), null, true); for (const u of [.40, .80]) bag.add('carbon', box(.010, .05, .09), new THREE.Matrix4().multiplyMatrices(fr(u, .13, .015), M4(0, 0, 0)), true); }
    // --- C çizgisi: eloksallı şerit, gövdeden kabine kesintisiz
    { const pB = h.smooth(CB, 4).map(q => { const s = body.at(body.uz(q[0], q[1]), q[1]); return [s.p.x + s.n.x * .004, s.p.y, s.p.z, s.n.x, s.n.y, s.n.z]; }).filter(q => q[1] < .855), pT = h.smooth(CT, 4).map(q => { const s = cab.at(cab.uz(q[0], q[1]), q[1]); return [s.p.x + s.n.x * .004, s.p.y + s.n.y * .004, s.p.z + s.n.z * .004, s.n.x, s.n.y, s.n.z]; }); let P = [...pT, ...pB];
      const j = pT.length; P = [...pT.slice(0, j - 1), ...h.smooth([pT[j - 2], pT[j - 1], pB[1], pB[2]], 5).slice(5, 11), ...pB.slice(2)]; for (let k = 0; k < 9; k++) P = P.map((q, i) => i && i < P.length - 1 ? q.map((v, c) => (P[i - 1][c] + 2 * v + P[i + 1][c]) / 4) : q);
      bag.add('chrome', h.ribbon(P.map(q => q.slice(0, 3)), P.map(q => q.slice(3)), [[-.022, -.014], [-.021, .007], [-.014, .012], [.014, .012], [.021, .007], [.022, -.014]]), null, true); }
    // --- marşpiyel bıçağı
    if (!kit) { const R = [], R2 = [], z0 = D.wb - D.Ra - .02, z1 = -D.wb + D.Rar + .02; for (let i = 0; i <= 26; i++) { const t = i / 26, z = lerp(z0, z1, t), x = body.hw(z, .19), w = (.030 + .045 * t) * (.3 + .7 * ss(0, .12, t)) * (1 - .75 * ss(.86, 1, t)); R.push([[x - .03, .185, z], [x + .004, .165, z], [x + w * .7, .125, z], [x + w, .115, z]]); R2.push([[x + w, .115, z], [x + w, .100, z], [x - .1, .098, z]]); } bag.add('carbon', h.surf(R, [.6, .8, 0]), null, true); bag.add('carbon', h.surf(R2, [.5, -.8, 0]), null, true); }
    // kapı kolu: gövdeye gömük oval
    { const q = body.at(body.uz(-.36, .70), .70); bag.add('trim', blob(.012, .050, .115, .8, 12), M4(q.p.x - .001, .70, -.36), true); bag.add('paint', blank(blob(.014, .020, .10, .7, 10)), M4(q.p.x + .004, .708, -.36), true); }
    // --- aynalar
    { const x = .945, y = .985, z = .60; bag.add('carbon', blob(.225, .125, .14, .8, 16), M4(x, y, z, 0, .18, .10), true); bag.add('chrome', blob(.185, .092, .012, .8, 12), M4(x - .006, y, z - .068, 0, .18, .10), true); bag.add('paint', blank(h.tube(h.smooth([[.775, .862, .70], [.85, .868, .675], [.905, .905, .64], [.93, .945, .61]], 3), .016)), null, true); }
    // --- omurga: tavandan kuyruğa
    { const P = []; for (let i = 0; i <= 40; i++) { const z = lerp(.24, -2.12, i / 40), k = (.25 + .75 * ss(.1, .5, i / 40)) * ss(0, .22, i / 40) * ss(1, .93, i / 40); P.push([z, k]); } const R = P.map(([z, k]) => { const y = Math.max(z > -2.0 ? cab.H(0, z) : 0, body.H(0, z)); return [[-.055, y - .006, z], [-.022, y + .008 * k, z], [-.006, y + .028 * k, z], [.006, y + .028 * k, z], [.022, y + .008 * k, z], [.055, y - .006, z]]; }); bag.add('carbon', h.surf(R, up)); }
    // --- W16: camların altında emme boruları
    { bag.add('under', box(.80, .02, 1.05), M4(0, .80, -1.02, -.14)); for (const s of [-1, 1]) { bag.add('chrome', h.tube([[s * .17, .945, -.62], [s * .175, .935, -.90], [s * .14, .895, -1.30]], .040, 10), null); for (let i = 0; i < 8; i++) bag.add('chrome', h.tube([[s * .17, .925, -.64 - i * .078], [s * .10, .955 - i * .004, -.65 - i * .078], [s * .045, .92 - i * .004, -.65 - i * .078]], .013, 6)); bag.add('carbon', box(.09, .03, .60), M4(s * .27, .90, -.88, -.12)); } }
    // --- arka: ışık çubuğu
    { const U = body.U; const sw = (l0, l1, y0, y1, d0, d1, n = 30) => sweep(body, U - l1, U - l0, BAR, [[y0, d0 - .05], [y0, d1 - .004], [y0 + .003, d1], [y1 - .003, d1], [y1, d1 - .004], [y1, d0 - .05]], { n, lift: u => lift(U - u) });
      bag.add('trim', sw(0, .60, BAR - .20, BAR + .10, -.02, -.030), null, true); // orta siyah panel
      bag.add('plate', h.litW(sw(0, 1.02, BAR - .019, BAR + .019, 0, -.012)), null, true); bag.add('tail', sw(0, 1.005, BAR - .0075, BAR + .0075, 0, -.0075), null, true);
      bag.add('tailLens', sw(.52, 1.00, BAR + .023, BAR + .062, 0, -.014, 16), null, true); for (const y of [.032, .048]) bag.add('tail', sw(.54, .98, BAR + y, BAR + y + .005, -.01, -.022, 16), null, true); bag.add('chrome', sw(.52, 1.0, BAR + .063, BAR + .067, 0, -.014, 16), null, true);
      { const g = h.word('EB', .045, { sl: 0, gap: -.08, w: .17, d: .006 }); bag.add('plate', h.litW(g), M4(.036, .715, zr(0, .735) + .012, 0, PI)); }
      bag.add('rev', sw(.60, .74, BAR - .19, BAR - .175, -.02, -.035, 6), null, true); }
    // --- egzoz: krom çerçevede iki yamuk ağız; difüzör
    { const O = rpoly([[-.29, .283], [.29, .283], [.31, .262], [.20, .155], [.17, .148], [-.17, .148], [-.20, .155], [-.31, .262]], .02), I = rpoly([[.018, .262], [.255, .262], [.272, .248], [.182, .168], [.055, .168], [.018, .185]], .014), I2 = I.map(q => [-q[0], q[1]]).reverse(), z = zr(0, .24) - .035; bag.add('chrome', h.slab(O, z + .012, .15, [I, I2], .003)); bag.add('plate', h.litW(h.slab(O, z - .002, .012, [I, I2], .003))); bag.add('under', h.slab(O, z + .12, .01)); for (const s of [-1, 1]) for (const x of [.10, .17]) bag.add('trim', box(.006, .09, .10), M4(s * x, .215, z + .07)); bag.add('chrome', h.slab(h.thick([[.015, .20], [0, .235], [-.015, .20]], .006), z - .004, .01)); }
    { const F = h.thick(h.smooth([[.29, .265], [.45, .262], [.66, .255], [.76, .22], [.83, .105]], 5), .014); bag.add('carbon', h.slab(F, zr(.5, .25) - .015, .30), null, true); bag.add('plate', h.litW(h.slab(h.thick(h.smooth([[.29, .272], [.45, .269], [.66, .262], [.767, .225], [.838, .105]], 5), .007), zr(.5, .25) - .018, .02)), null, true); for (const x of [.42, .58, .71]) bag.add('carbon', h.slab([[-.003, .10], [.003, .10], [.003, .26], [-.003, .26]], zr(.5, .25) - .01, .34), M4(x, 0, 0, 0, 0, 0), true); }
    // --- açılır kanat: kapalı, güverteye oturmuş
    if (!spoiler) { const st = [], yW = Math.max(...[0, .3, .5, .7].map(x => body.H(x, -1.97))) + .012; for (let i = 0; i <= 24; i++) { const x = lerp(-.76, .76, i / 24), e = Math.abs(x) / .76; st.push({ x, dy: yW, dz: -2.035 + .075 * e ** 2.4, s: 1 - .10 * e ** 6, tw: .10 }); } bag.add('carbon', extrudeX(FOIL(.24, .10, -.05), st)); }
  },
  rimGeo(T, D, wAdd) {
    const { G, Bag, flipG, revolve, spokesRaw, toGeo, M4, PI } = T, w = D.tw + wAdd, rr = D.rr, X = w / 2, g = G(); g.c = []; const B = new Bag(); B.m.r = g; const cc = q => q[0] > X - .030 ? [.95, .95, .97] : [.16, .165, .18];
    B.add('r', flipG(revolve([[X - .012, rr + .006], [X, rr + .004], [X + .001, rr - .006], [X - .010, rr - .012], [X - .020, rr - .017], [X - .07, rr - .023], [-X * .7, rr - .034], [-X, rr - .01]], 48, { col: cc, crease: .8 })));
    const xl = X - .018, r1 = rr - .013, rm = r1 * .60, S = o => { const c0 = g.c.length; spokesRaw(g, 5, { rr: r1, xl, xh: xl - .03, ...o }); for (let i = c0; i < g.c.length; i++) g.c[i] *= o.k ?? .9; };
    for (const s of [-1, 1]) { S({ w0: .030, w1: .025, r0: .04, r1: rm, off: s * .30, slant: s * -.02, th: .034, st: 5, xh: xl - .034, xl: xl - .010 }); for (const k of [-1, 1]) S({ w0: .021, w1: .018, r0: rm - .008, r1, off: s * .28, slant: k * .20 + (k === s ? s * .03 : 0), th: .028, st: 4, xh: xl - .012, xl: xl + .001 }); }
    const xh = xl - .034; B.add('r', flipG(revolve([[xh + .020, 0], [xh + .020, .026], [xh + .015, .031], [xh + .012, .056], [xh + .004, .066], [xh - .03, .072]], 28, { col: q => q[1] < .028 ? [.25, .25, .27] : [.9, .9, .92] }), 1)); for (let i = 0; i < 5; i++) { const A = i / 5 * 2 * PI; B.add('r', flipG(revolve([[.004, 0], [.004, .007], [0, .008]], 8, { col: () => [.3, .3, .32] }), 1), M4(xh + .013, Math.cos(A) * .045, Math.sin(A) * .045)); }
    return toGeo(g);
  },
};

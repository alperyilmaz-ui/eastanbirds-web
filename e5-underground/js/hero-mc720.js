// McLaren 720S — damla cam kabin, "göz çukuru" farlar, çift cidarlı kapı kanalı, tam genişlikte arka kanat
import { hx } from './hero-f8.js';
const LK = [[-1.0, .46], [-.6, .385], [-.2, .315], [.2, .285], [.45, .305], [.66, .385], [.80, .49], [.89, .60], [.97, .73]];
export default {
  tw: .245, rr: .262, ra: .030, rear: { w: 1.245, r: 1.02 }, skip: ['rearWindow', 'pillar', 'mirrors', 'interior', 'exhaust', 'sills', 'handles'],
  def(T, D, kit) {
    const { ss, gau, curve, add } = T, H = hx(T);
    // kapı kanalının alt kenarı: ön çamurluktan aşağı süzülüp arkaya akar
    const L = curve(LK);
    D.body = { yref: .5,
      zF: add([[.11, 2.30], [.145, 2.385], [.20, 2.375], [.30, 2.375], [.38, 2.40], [.44, 2.405], [.49, 2.375], [.55, 2.28], [.61, 2.15], [.69, 1.95], [.78, 1.66]], [0, [[.11, .03], [.3, .01], [.5, 0]], [[.11, .045], [.3, .015], [.5, 0]], [[.11, .07], [.25, .04], [.42, .01], [.5, 0]]][kit]),
      zR: [[.11, -1.96], [.2, -2.04], [.35, -2.10], [.52, -2.125], [.61, -2.11], [.66, -2.075], [.79, -2.05], [.84, -2.09], [.92, -2.09]], sF: 1.62, sR: -1.68, nF: [2.35, 2.1], nR: [2.8, 2.25],
      hw: D.mkhw([[-2.2, .87], [-1.75, .925], [-1.33, .948], [-.85, .935], [-.3, .895], [.2, .872], [.7, .885], [1.05, .912], [1.335, .925], [1.75, .905], [2.4, .85]], [[.10, -.07], [.18, -.028], [.36, -.006], [.56, 0], [.72, -.012], [.84, -.042], [.94, -.09]],
        (z, y) => { const sl = (L(z + .02) - L(z - .02)) / .04, d = (y - L(z)) / Math.hypot(1, sl), k = ss(-.026, .070, d) * ss(.80, .42, y); return -.088 * k * ss(-.75, .55, z) * ss(1.03, .84, z) + .012 * gau(d + .02, .03) * ss(-.9, -.3, z) * ss(.95, .8, z) - .020 * ss(.40, .30, y) * ss(-.3, -.7, z) * ss(-1.0, -.8, z); }, .022, .10),
      yb: () => .11, yt: [[-2.15, .835], [-1.9, .868], [-1.55, .902], [-1.2, .905], [-.8, .882], [-.4, .85], [0, .82], [.5, .788], [.9, .782], [1.25, .785], [1.5, .748], [1.8, .660], [2.05, .562], [2.25, .482], [2.4, .43]], r: () => .062, crown: [[-2.15, .008], [-1.5, .018], [0, .03], [1.0, .035], [1.6, .04], [2.4, .025]], ce: 2.0,
      bump: (x, z) => -.042 * ss(.74, .48, x) * ss(.95, 1.35, z) * ss(2.33, 1.95, z) - .055 * ss(.66, .25, x) * ss(-1.25, -1.65, z) * ss(-2.13, -1.95, z) };
    D.body.yt_ = curve(D.body.yt);
    D.cab = { yref: .97, zF: [[.72, 1.44], [.78, 1.32], [.90, 1.04], [1.03, .70], [1.12, .42], [1.18, .22]], zR: [[.80, -1.66], [.86, -1.52], [.93, -1.28], [1.04, -.90], [1.12, -.58], [1.18, -.32]], sF: y => { const f = D.cab.zF_(y); return f - Math.min(.54, (f - D.cab.zR_(y)) * .43); }, sR: y => { const q = D.cab.zR_(y); return q + Math.min(.58, (D.cab.zF_(y) - q) * .43); }, nF: [2.4, 2.1], nR: [2.4, 2.2],
      hw: (() => { const b = curve([[.76, .835], [.86, .785], [.95, .730], [1.05, .655], [1.13, .575], [1.18, .50]]); return (z, y) => b(y) - .06 * ss(.1, 1.0, z) - .09 * ss(-.3, -1.4, z); })(),
      yt: [[-1.4, 1.01], [-.95, 1.055], [-.5, 1.112], [-.1, 1.152], [.15, 1.150], [.35, 1.131], [.55, 1.108], [.9, 1.09]], r: .045, crown: .042, ce: 2.0 };
    D.win = [H.dens([[.82, .822, .02], [-.35, .884], [-.90, .955, .01], [-.42, 1.085, .12], [.02, 1.128, .14], [.46, 1.045, .12]])]; D.wsM = .030; D.rwM = .12; D.roofM = .035;
    D.lines = { side: [[[.84, .79], [.875, .66], [.80, .43], [.62, .27], [.30, .215], [-.10, .225], [-.22, .40], [-.33, .62], [-.45, .86]], [[-1.62, .92], [-1.72, .74], [-1.735, .55]], [[-.14, .30], [-.60, .355], [-1.0, .43]]], top: [[[2.13, 0], [2.11, .16], [2.0, .33], [1.75, .47], [1.3, .60], [1.0, .67]], [[.84, .99], [.835, .84], [.78, .76]], [[-.45, .99], [-.45, .70]], [[-1.62, .99], [-1.62, .60], [-1.78, .42]]], rear: [], cap: [[-1.03, .775, .068]] };
    D.hz = [1.32, 2.12, .60]; D.dash = [.92, .78]; D.handle = []; D.wing = { z: -1.98, w: .74, roof: 0 }; D.plateF = [.36, 2.4]; D.plateR = [.465, -2.13]; D.exh = [[.27, .695, .055, -2.17], [-.27, .695, .055, -2.17]];
  },
  faces(T, a) {
    const { rpoly } = T, H = hx(T), { D, kit, bag, body, cab, front, rear } = a;
    H.regrid(a, { dS: .044, rows: 22, cap: 12, dF: .031, dR: .031 }); { const L = T.curve(LK); H.tess(body, (z, y) => { if (z < -.45 || z > 1.03 || y > .76) return false; const sl = (L(z + .02) - L(z - .02)) / .04, d = (y - L(z)) / Math.hypot(1, sl); return d > -.065 && d < .105; }); H.tess(body, (z, y) => { if (z < .35 || z > 1.0 || y > .72) return false; const sl = (L(z + .02) - L(z - .02)) / .04, d = (y - L(z)) / Math.hypot(1, sl); return d > -.035 && d < .075; }); } H.fitCab(a); cab.grid({ rows: 15, dF: .05, dS: .055, dR: .045, nr: 4, cap: 12 });
    D.headP = [[.70, .58, 2.1]]; D.tailP = [[.68, .76, -2.05]];
    // göz çukuru farlar
    H.lamp(body, rpoly([[.375, .452, .01], [.60, .408, .08], [.765, .432, .08], [.842, .535, .06], [.852, .655, .03], [.80, .692, .03], [.62, .585, .12]], .02), 'front', .10, [-.10, -.10, -.98], bag, 'under', { rim: .006 });
    // geniş alt ağız
    H.open(body, rpoly([[-.1, .165], [.52, .158], [.735, .205, .04], [.745, .285, .05], [.60, .358, .06], [.42, .338, .06], [.27, .300, .05], [-.1, .293]], .02), 'front', .11, front, bag, 'under', { rim: .007 });
    // tekerlek önündeki dikey siyah kanal + işaret lambası
    H.open(body, rpoly([[1.722, .585], [1.80, .572], [1.915, .375, .03], [1.86, .325, .03], [1.775, .355, .03], [1.735, .47, .04]], .012), 'side', .03, [-1, 0, 0], bag, 'under', { rim: .004 });
    H.carve(body, rpoly([[1.712, .625], [1.795, .612], [1.805, .582], [1.72, .596]], .008), 'amber', 'side');
    // arka üst siyah bölge ve alt difüzör paneli
    H.open(body, rpoly([[-.1, .628], [.17, .620], [.27, .602, .05], [.37, .620], [.62, .612, .06], [.80, .672, .06], [.90, .785, .02], [.905, .812, .01], [.60, .800, .05], [-.1, .800]], .015), 'rear', .08, rear, bag, 'under', { rim: .006 });
    H.carve(body, rpoly([[-.1, .530], [.40, .530], [.60, .490, .06], [.76, .37, .06], [.875, .175, .03], [1.2, .15], [1.2, .0], [-.1, .0]], .02), 'carbon', 'rear');
    if (kit === 0) H.open(body, rpoly([[-.1, .375], [.56, .375, .02], [.70, .235, .02], [.70, -.02], [-.1, -.02]], .02), 'rear', .22, [0, .05, 1], bag, 'under', { from: 'carbon', wall: 'trim' });
  },
  cut(T, a) {
    const { rpoly } = T, H = hx(T), { D, bag, body, cab } = a;
    // kabinin tamamı koyu karbon; camlar siyah çerçeveli
    H.carve(cab, [[-.335, .80], [-.375, .80], [-.375, 1.2], [-.335, 1.2]], 'trim', 'side', { from: 'glass' });
    for (const q of cab.t) if (q.m === 'paint') q.m = q.s ? 'carbon' : 'trim';
    const top = [w => w.Z, w => w.X, w => w.ny > .2 && w.Z < -.25];
    H.carve(cab, rpoly([[-.46, -.2], [-.46, .33], [-1.16, .295, .06], [-1.19, -.2]], .04), 'glass', top, { from: '*' }); H.carve(cab, rpoly([[-.50, .37], [-.50, .455, .03], [-1.16, .405, .02], [-1.13, .335, .02]], .02), 'glass', top, { from: '*' });
    H.carve(body, [[1.12, -.2], [1.12, .656], [1.42, .640], [1.42, -.2]], 'hood', 'top', { from: 'paint' });
    // kaput yarıkları
    H.open(body, rpoly([[1.02, .600], [1.06, .560], [1.56, .465, .01], [1.60, .478, .01], [1.42, .535, .06]], .015), 'top', .05, [0, -1, -.2], bag, 'under', { from: 'hood', rim: .004 });
    // omuz kanalı (gizli yan hava girişi)
    H.open(body, rpoly([[-.55, .735], [-.60, .775, .02], [-1.05, .735, .03], [-1.06, .665, .02], [-.80, .690, .05]], .015), 'top', .07, [0, -1, 0], bag, 'under', { rim: .004 });
    // motor kapağı + yan güverte panjurları
    H.carve(body, rpoly([[-1.0, -.2], [-1.0, .34], [-1.55, .285, .05], [-1.98, .215, .02], [-1.99, -.2]], .03), 'trim', 'top');
    H.open(body, rpoly([[-1.42, -.2], [-1.42, .20], [-1.56, .19], [-1.56, -.2]], .02), 'top', .03, [0, -1, 0], bag, 'grille', { from: 'trim' });
    // kapı cebindeki koyu kanal
    H.open(body, rpoly([[.875, .575, .01], [.79, .49, .03], [.70, .425, .01], [.74, .52, .03], [.80, .59, .02]], .012), 'side', .05, [-.8, 0, .6], bag, 'under', { rim: .003 });
    H.open(body, rpoly([[-.20, .245, .01], [-.27, .285, .02], [-.55, .31, .02], [-.44, .262, .03]], .01), 'side', .04, [-1, 0, -.5], bag, 'under', { rim: .003 });
  },
  post(T, a) {
    const { M4, box, blob, lampCup, extrudeX, sweep, ss, lerp, blank, THREE } = T, H = hx(T), { D, kit, spoiler, bag, body, cab, at, zf, zr } = a;
    H.cockpit(bag, D, { zd: 1.0, yd: .775, zb: -.62, w: .74, seat: .02, yw: .90 });
    H.mirror(bag, [.80, .80, .74], [.935, .925, .64], { w: .19, h: .105 });
    // far içi: yüzen gündüz LED kanadı + mercekler
    { const P = [], Q = []; for (const [x, y] of [[.47, .462], [.58, .478], [.68, .498], [.75, .516], [.800, .532]]) { const z = H.zOn(body, x, y); P.push([x, y, z - .030]); Q.push([x, y - .013, z - .040]); } bag.add('trim', H.tube(Q, t => [.030, .011], 10), null, true); bag.add('head', H.tube(P, .0062, 6), null, true);
      for (const [x, y, r] of [[.700, .560, .022], [.780, .600, .027]]) lampCup(bag, x, y, H.zOn(body, x, y) - .078, r, 0, 'head', { d: .03, ring: false }); }
    // ağız içi: orta kanat ve kıvrık dikmeler, alt dudak
    { const st = [[.285, .305], [.33, .275], [.40, .215], [.47, .165]]; bag.add('trim', H.loft(st.map(([x, y]) => { const z = zf(x, y); return [[x - .035, y - .01, z - .09], [x - .012, y, z - .004], [x + .022, y + .008, z - .002], [x + .035, y + .01, z - .09]]; })), null, true); H.panel(bag, 'grille', [[-.40, .16, 2.27], [.40, .16, 2.27], [.33, .31, 2.27], [-.33, .31, 2.27]]); }
    if (kit === 0) { const u0 = body.uz(D.wb - D.Ra - .015, .2), u1 = body.uz(-D.wb + D.Rar + .015, .2); bag.add('trim', sweep(body, 0, body.uz(D.wb + D.Ra + .02, .2), .16, [[.100, -.10], [.100, .018], [.110, .024], [.135, .010], [.150, -.02]], { n: 36 }), null, true); bag.add('trim', sweep(body, u0, u1, .2, [[.098, -.06], [.098, .004], [.108, .010], [.132, -.012]], { n: 26 }), null, true); }
    // arka: ızgaralar, egzozlar, LED şeritler
    const R = (x, y) => zr(x, y); { const G1 = []; for (let i = 0; i <= 14; i++) { const x = lerp(.36, .875, i / 14), t = (x - .36) / .515, y0 = lerp(.628, .765, Math.pow(t, 2.6)), y1 = .765, z = T.lerp(-2.015, R(x, .74) + .07, ss(.4, 1, t)); G1.push([[x, y0, z], [x, (y0 + y1) / 2, z + .01], [x, y1, z + .02]]); } const g = H.surf(G1, { up: [0, 0, -1] }); g.uv = g.uv.map((_, i) => g.p[(i >> 1) * 3 + (i & 1)]); bag.add('grille', g, null, true);
      const g2 = T.G(); g2.p.push(.19, .652, -2.075, -.19, .652, -2.075, -.19, .735, -2.065, .19, .735, -2.065); for (let i = 0; i < 4; i++) { g2.n.push(0, 0, -1); g2.uv.push(g2.p[i * 3], g2.p[i * 3 + 1]); } g2.i.push(0, 1, 2, 0, 2, 3); bag.add('grille', g2); H.text(bag, 'chrome', 'MCLAREN', .034, M4(0, .694, -2.082, 0, Math.PI, 0), { w: .85, t: .15 }); }
    for (const s of [-1, 1]) { H.pipe(bag, s * .27, .695, -2.048, .060, .10); bag.add('trim', H.loft([-2.030, -1.97].map(z => Array.from({ length: 24 }, (_, i) => { const q = i / 24 * 2 * Math.PI; return [s * .27 + Math.cos(q) * .071, .695 + Math.sin(q) * .071, z]; })), { caps: false })); }
    { const E = (dy, dz, r, m, x0 = .34, x1 = .895) => { const P = []; for (let i = 0; i <= 16; i++) { const t = i / 16, x = lerp(x0, x1, t), y = lerp(.752, .792, Math.pow(t, 1.8)) + dy; P.push([x, y, R(x, .78) - .004 + dz]); } bag.add(m, H.tube(P, r, 8), null, true); }; E(.014, .006, () => [.020, .007], 'trim'); E(-.014, .006, t => [.020, .007], 'trim'); E(0, -.007, () => [.006, .0045], 'tail', .36, .89); }
    // arka alt: reflektör, difüzör dudağı ve kanatlar
    bag.add('tailLens', extrudeX([[0, -.013], [0, .013], [.01, .013], [.01, -.013]], [{ x: -.10 }, { x: .10 }]), M4(.45, .462, R(.45, .462) - .002, 0, -.10), true); bag.add('tail', box(.18, .010, .004), M4(.45, .462, R(.45, .462) + .004, 0, -.10), true);
    if (kit === 0) { const st = []; for (let i = 0; i <= 28; i++) { const x = (i / 14 - 1) * .86, e = Math.abs(x) / .86, y = .200 + .050 * ss(.15, .55, e) - .085 * ss(.6, 1, e), z = R(Math.abs(x), Math.max(.13, y)) - .012; st.push([[x, y - .012, z + .10], [x, y - .010, z - .006], [x, y + .006, z - .006], [x, y + .010, z + .10]]); } bag.add('trim', H.loft(st)); for (const x of [.13, .36, .58]) bag.add('trim', extrudeX([[-1.70, .10], [-1.92, .085], [-2.03, .19], [-1.80, .22]], [{ x: -.006 }, { x: .006 }]), M4(x, 0, 0), true); for (const y of [.30, .335]) bag.add('trim', box(1.0, .010, .03), M4(0, y, -1.98)); bag.add('under', box(1.3, .30, .02), M4(0, .26, -1.86)); for (const x of [.33]) bag.add('trim', box(.02, .16, .04), M4(x, .31, -2.04, 0, 0, .35), true); }
    // tam genişlikte aktif kanat (kapalı konum)
    if (!spoiler) { const st = []; for (let i = 0; i <= 36; i++) { const x = (i / 18 - 1) * .865, e = Math.abs(x) / .865, y = .838 + .034 * ss(.12, .62, e) - .010 * ss(.8, 1, e), z = R(Math.abs(x), .81) - lerp(.075, .012, Math.pow(e, 3)), c = lerp(.20, .13, Math.pow(e, 3)), t = lerp(1, .5, Math.pow(e, 6)); st.push([[x, y - .010 * t, z + c], [x, y + .007 * t, z + c], [x, y + .016 * t, z + c * .55], [x, y + .020 * t, z + .012], [x, y + .013 * t, z], [x, y - .006 * t, z + .03]]); } bag.add('paint', blank(H.loft(st))); }
    // motor kapağı kaburgaları + yan işaret + amblem
    for (let i = 0; i < 4; i++) { const z = -1.63 - i * .085, w = .245 - i * .014, S = []; for (let k = 0; k <= 20; k++) { const x = (k / 10 - 1) * w, y = H.yOn(body, x, z); S.push([[x, y - .012, z + .030], [x, y + .012, z + .006], [x, y + .010, z - .014], [x, y - .012, z - .020]]); } bag.add('trim', H.loft(S)); }
    bag.add('tailLens', H.strip((z, y) => body.at(body.uz(z, y), y), [[-1.745, .668], [-1.80, .672], [-1.87, .682]], .012, .004), null, true);
    { const z = 2.215, y = H.yOn(body, 0, z), y2 = H.yOn(body, 0, z - .05); bag.add('trim', box(.105, .004, .020), M4(0, y + .001, z, Math.atan2(y2 - y, .05))); bag.add('chrome', box(.080, .003, .008), M4(0, y + .003, z, Math.atan2(y2 - y, .05))); }
  },
  rimGeo(T, D, wAdd) {
    const H = hx(T), { PI } = T, P = (r, q) => [Math.cos(q) * r, Math.sin(q) * r]; return H.rim(D, wAdd, (S, xl, r1, B, g) => { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const q = i / 5 * 2 * PI; H.bar(g, P(.040, q + s * .42), P(r1 + .004, q + s * .30), .030, .018, xl - .024, xl, .034, .30); } }, { hr: .052, cap: [.12, .12, .13] });
  },
};

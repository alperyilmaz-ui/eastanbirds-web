// Türk polis araçları: ekip sedanı, ekip SUV'u, Transit sınıfı minibüs, hızlı takip aracı.
// Gövdeler trafik filosundan (fleet-cars / fleet-vans) alınır ve orana göre bükülür; beyaz-mavi giydirme gövdeye gölgelendiricide yan/üst/arka izdüşümle basılır.
// Giydirme düzeni gerçek araçların fotoğraflarından: kapı altında mavi bant + beyaz POLİS, arka kapıda ok deseni, arka çamurluktan stopa yükselen bant,
// ön çamurlukta eğik çizgiler, kaputta mavi yazı, C direğinde 112, mavi zeminli "34 A" plaka. Amblem resmi arma değil, sade kalkan.
import { FleetBag, K, buildFleet, glassMaterial } from './fleet.js';
import { tools } from './cars.js';
const { THREE, M4, box, cv, tex, clamp } = tools, TW = 2048, TH = 1024, SW = 1140, BLUE = '#1b46c2', NAVY = '#12308f', RED = '#d3202a';
/** parçalı doğrusal eşleme + türev */
const pw = P => (x, d) => { let i = 0; while (i < P.length - 2 && x > P[i + 1][0]) i++; const [a, p] = P[i], [b, q] = P[i + 1], k = (q - p) / (b - a); return d ? k : p + (x - a) * k; };
const ID = pw([[0, 0], [1, 1]]);
/* tür tanımları. za/zb teker eksenleri, Ra çamurluk, y0..y1 bant, yU..yL arka yükselen bant, hood kaput yazısı z, bar tepe lambası [z, en] */
const DEF = {
  sedan: { base: 'sedan', name: 'Ekip Otosu', hl: 2.29, hw: .89, h: 1.58, mass: 1390, za: 1.37, zb: -1.31, R: .32, Ra: .372, y0: .40, y1: .76, yF: .80, yU: .96, yL: .72, hood: 1.55, hoodW: .92, bar: [-.12, 1.12], c112: [-1.98, .545, .105], shield: [.62, .885, .20], rearT: [.895, .70, .125], deck: -1.86, strobe: .60 },
  suv: { base: 'suv', name: 'Ekip SUV', hl: 2.30, hw: .925, h: 1.84, mass: 1760, za: 1.35, zb: -1.32, R: .36, Ra: .43, y0: .52, y1: .90, yF: .93, yU: 1.10, yL: .84, hood: 1.52, hoodW: 1.0, bar: [-.10, 1.18], c112: [-2.02, .68, .11], shield: [.62, 1.03, .20], rearT: [1.075, .82, .15], strobe: .80, bull: 1 },
  van: { base: 'panelvan', name: 'Ekip Minibüsü', hl: 2.78, hw: 1.0, h: 2.60, mass: 2650, fz: pw([[-2.2, -2.76], [-.85, -1.41], [.12, .68], [2.2, 2.76]]), fy: pw([[0, 0], [.9, .97], [1.35, 1.62], [1.88, 2.44]]), fx: 1.085, wk: 1.12, tint: .9, y0: .76, y1: 1.145, yF: 1.08, yU: 1.24, yL: .95, hood: 2.28, hoodW: 1.0, bar: [.45, 1.36], za: 1.92, zb: -1.92, R: .36, Ra: .43, c112: [-2.12, 2.22, .13], shield: [1.05, 1.27, .19], rearT: [1.03, .80, .15], win: [[.40, -.62], [-.74, -1.72]], winY: [1.42, 2.08], strobe: .74 },
  hizli: { base: 'sedan', name: 'Hızlı Takip Aracı', hl: 2.36, hw: .935, h: 1.46, mass: 1620, fz: pw([[-2.3, -2.34], [2.3, 2.34]]), fy: pw([[0, -.03], [.19, .145], [.32, .345], [.69, .728], [.9, .90], [1.03, .985], [1.46, 1.335]]), fx: 1.05, wk: 1.085, tint: .72, za: 1.39, zb: -1.33, R: .35, Ra: .405, y0: .36, y1: .72, yF: .82, yU: .945, yL: .73, hood: 1.60, hoodW: .96, bar: [-.14, 1.08], c112: [-2.03, .52, .10], shield: [.62, .84, .19], rearT: [.90, .66, .095], strobe: .58, sport: 1 }
};
/* ------------------------------------------------------------------ giydirme dokusu: solda iki yan (üst: sol yüz, alt: sağ yüz), ortada üst görünüş, sağda arka yüz + plakalar */
const layout = o => { const S = SW / (2 * o.hl), Hm = Math.min(500 / S, 2.6), tw = 372, tS = 1024 / (2 * o.hl), rS = 470 / (2 * o.hw); return { S, Hm, tS, tw, rS, tx: 1144, rx: 1544, ry: 620 }; };
const PL = { x: 1552, y: 660, w: 236, h: 52, n: 6 };
function livery(o, idx) {
  const [can, g] = cv(TW, TH), L = layout(o), F = (px, it) => `${it ? 'italic ' : ''}800 ${px}px "Saira Condensed","Arial Narrow",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const text = (t, x, y, h, w, col, rot = 0) => { g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.font = F(h * 1.36); const m = g.measureText(t).width; g.scale(w ? w / m : 1, 1); g.fillStyle = col; g.fillText(t, 0, h * .05); g.restore(); };
  /** sade kalkan amblemi */
  const shield = (x, y, s, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); const P = k => { g.beginPath(); g.moveTo(0, -.62 * k); g.quadraticCurveTo(.28 * k, -.46 * k, .52 * k, -.46 * k); g.quadraticCurveTo(.56 * k, .20 * k, 0, .64 * k); g.quadraticCurveTo(-.56 * k, .20 * k, -.52 * k, -.46 * k); g.quadraticCurveTo(-.28 * k, -.46 * k, 0, -.62 * k); g.closePath(); }; P(s); g.fillStyle = NAVY; g.fill(); P(s * .86); g.fillStyle = '#fff'; g.fill(); P(s * .76); g.fillStyle = BLUE; g.fill(); g.fillStyle = '#fff'; g.fillRect(-.36 * s, -.10 * s, .72 * s, .10 * s); g.beginPath(); g.arc(0, -.05 * s, .20 * s, 0, 7); g.fillStyle = RED; g.fill(); g.lineWidth = .035 * s; g.strokeStyle = '#fff'; g.stroke(); g.restore(); };
  for (const left of [1, 0]) { // --- yan yüzler
    const oy = left ? 4 : 516, X = z => (left ? o.hl - z : z + o.hl) * L.S, Y = y => oy + (L.Hm - y) * L.S, poly = (P, c) => { g.beginPath(); P.forEach((p, i) => p.length > 2 ? g.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3])) : i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); g.fillStyle = c; g.fill(); };
    g.save(); g.beginPath(); g.rect(0, oy - 4, SW, 508); g.clip(); const { za, zb, Ra, R, y0, y1, yF, yU, yL } = o, zA = za - Ra - .03, zE = -o.hl + .12, at = R + Ra;
    if (o.win) for (const [a, b] of o.win) { poly([[a, o.winY[0]], [a, o.winY[1]], [b, o.winY[1]], [b, o.winY[0]]], '#020304'); }
    poly([[zA, y0], [zA, y1], [zb + Ra + .42, y1], [zb + Ra + .14, y1, zb + Ra - .02, (y1 + yU) / 2 + .03], [zb + .22, yU, zb - .05, yU], [zE, yU - .015], [zE, yL], [zb - Ra * .9, yL], [zb, at + .11, zb + Ra * .75, at - .02], [zb + Ra + .02, R + .22, zb + Ra + .10, y0]], BLUE);
    poly([[zA, y1 - .17], [zA, y1], [zA + .015, yF + .055], [zA + .16, yF + .085], [zA + .235, yF - .015], [zA + .10, y1 - .05]], BLUE);
    for (let i = 0; i < 5; i++) { const z = zA + .27 + i * .125, w = .062, a = yF - .005 - i * .006, b = yF + .098 - i * .012; poly([[z, a], [z + w, a], [z + w - .05, b], [z - .05, b]], BLUE); }
    const yc = (y0 + y1) / 2, hb = y1 - y0, m = left ? 1 : -1; const zt = zA - .06, tl = Math.min(o.win ? 1.45 : 1.02, zt - (zb + Ra + .95)); text('POLİS', X(zt - tl / 2), Y(yc), hb * .74 * L.S, tl * L.S, '#fff');
    g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const z = zt - tl - .16 - i * .105, d = .085, w = .055; poly([[z, yc], [z - d, y1 - .035], [z - d - w, y1 - .035], [z - w, yc], [z - d - w, y0 + .035], [z - d, y0 + .035]], '#fff'); }
    { const [z, y, s] = o.shield; shield(X(z), Y(y), s * L.S); } { const [z, y, s] = o.c112; text('112', X(z), Y(y), s * L.S, 0, RED); g.fillStyle = NAVY; g.fillRect(X(z) - s * .8 * L.S, Y(y - s * .66), s * 1.6 * L.S, s * .13 * L.S); }
    if (o.win) { text('112', X(-.62), Y(1.28), .15 * L.S, 0, RED); text('ACİL ÇAĞRI', X(-1.14), Y(1.28), .09 * L.S, 0, NAVY); g.strokeStyle = 'rgba(28,30,34,.85)'; g.lineWidth = 2.2; for (const [z, a, b] of [[1.36, .5, 2.1], [.44, .5, 2.2], [-.68, .5, 1.36], [-1.76, .8, 2.2]]) { g.beginPath(); g.moveTo(X(z), Y(a)); g.lineTo(X(z), Y(b)); g.stroke(); } }
    g.restore();
  }
  { // --- üst: x sağa +x, z aşağı +
    const X = x => L.tx + (x + o.hw) / (2 * o.hw) * L.tw, Y = z => (z + o.hl) * L.tS, kx = L.tw / (2 * o.hw); g.save(); g.beginPath(); g.rect(L.tx, 0, L.tw, TH); g.clip();
    text('POLİS', X(0), Y(o.hood + .13), .215 * L.tS, o.hoodW * kx, BLUE); shield(X(0), Y(o.hood - .17), .22 * L.tS);
    if (o.deck) text('POLİS', X(0), Y(o.deck), .17 * L.tS, .84 * kx, BLUE, Math.PI); else text('POLİS', X(0), Y(o.bar[0] - 1.05), .30 * L.tS, .98 * kx, BLUE, Math.PI);
    text('34 112', X(0), Y(o.bar[0] - .52), .20 * L.tS, .72 * kx, NAVY, Math.PI); g.restore();
  }
  { // --- arka yüz: soldan sağa = arkadan bakışta sol→sağ
    const X = x => L.rx + (o.hw - x) * L.rS, Y = y => L.ry - y * L.rS; g.save(); g.beginPath(); g.rect(L.rx, 0, 480, L.ry); g.clip(); const [y, w, h] = o.rearT; text('POLİS', X(0), Y(y), h * L.rS, w * L.rS, BLUE);
    const a = o.base === 'sedan' ? .40 : o.win ? .62 : .56, b = a + (o.base === 'sedan' ? .20 : .16); for (const e of [-1, 1]) for (let i = 0; i < 5; i++) { const x = e * (.40 + i * .105); g.beginPath(); g.moveTo(X(x), Y(a)); g.lineTo(X(x + e * .058), Y(a)); g.lineTo(X(x + e * .138), Y(b)); g.lineTo(X(x + e * .08), Y(b)); g.closePath(); g.fillStyle = i & 1 ? RED : BLUE; g.fill(); }
    text('112', X(o.win ? -.60 : -.58), Y(o.win ? 1.32 : y + .13), .085 * L.rS, 0, RED); g.restore();
  }
  for (let i = 0; i < PL.n; i++) { const x = PL.x, y = PL.y + i * (PL.h + 4), n = 1307 + (i * 1873 + idx * 2411) % 8600; g.fillStyle = '#e8ebf2'; g.fillRect(x, y, PL.w, PL.h); g.fillStyle = '#1540a8'; g.fillRect(x + 3, y + 3, PL.w - 6, PL.h - 6); g.fillStyle = '#fff'; g.font = '700 42px "Arial Narrow",Arial,sans-serif'; const s = `34 A ${n}`; g.save(); g.translate(x + PL.w / 2, y + PL.h / 2 + 3); g.scale(Math.min(1.1, 200 / g.measureText(s).width), 1); g.fillText(s, 0, 0); g.restore(); }
  g.fillStyle = '#fff'; g.fillRect(TW - 8, TH - 8, 8, 8); const t = tex(can); t.anisotropy = 8; return t;
}
/* ------------------------------------------------------------------ flaş deseni (JS ve GLSL aynı): 1,45 Hz iki yarım; her yarıda üç kısa çakım */
export const flash = (t, ph, red, seg = 0) => { const q = (t * 1.45 + ph + (red ? .5 : 0) + seg * .035) % 1; if (q > .46) return 0; const u = q / .46 * 3 % 1; return u < .62 ? 1 : 0; };
function policeMaterial(src, o, map, U) {
  const L = layout(o), m = new THREE.MeshStandardMaterial({ vertexColors: true, map: src.map, envMapIntensity: src.envMapIntensity }); m.userData.shared = true; const f = v => (+v).toFixed(5);
  m.onBeforeCompile = (s, r) => {
    src.onBeforeCompile.call(src, s, r); s.uniforms.uLiv = { value: map }; s.uniforms.uPT = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aL; uniform float uPT; varying vec3 vLp, vLn; varying vec3 vLd;
float pFl(float ph,float sg){ float q=fract(uPT*1.45+ph+sg*.035); return q<.46 ? step(fract(q/.46*3.),.62) : 0.; }`).replace('#include <project_vertex>', `vLp=position; vLn=normal; vLd=aL.xyz;
 if(aL.x>1.5&&aL.x<2.5){ vLd.z-=floor(fract(aFx.z*7.31)*${PL.n}.)*${f((PL.h + 4) / TH)}; vEm=vec3(.16); }
 if(aL.x>2.5){ float on=aFx.w; if(aL.x<3.5) vEm=vec3(.10,.85,9.5)*pFl(aFx.z,aL.y)*on+vec3(.0,.012,.10); else if(aL.x<4.5) vEm=vec3(9.5,.16,.08)*pFl(aFx.z+.5,aL.y)*on+vec3(.10,.002,.002); else vEm=vec3(6.,6.4,7.)*pFl(aFx.z+aL.y*.5,.0)*on; }
#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLiv; varying vec3 vLp, vLn, vLd; float gLv=0.; vec3 gLc=vec3(0.);').replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 dx=dFdx(vLp), dy=dFdy(vLp), n=vLn; vec4 lv=vec4(0.);
 if(vLd.x>.5&&vLd.x<1.5){ vec2 q,a,b; float ok=1.; vec3 an=abs(n);
  if(n.y>.62){ q=vec2(${f(L.tx)}+(vLp.x+${f(o.hw)})*${f(L.tw / (2 * o.hw))},(vLp.z+${f(o.hl)})*${f(L.tS)}); a=vec2(dx.x*${f(L.tw / (2 * o.hw))},dx.z*${f(L.tS)}); b=vec2(dy.x*${f(L.tw / (2 * o.hw))},dy.z*${f(L.tS)}); }
  else if(an.x>=an.z*.8){ float g=n.x>0.?-1.:1.; q=vec2((${f(o.hl)}+g*vLp.z)*${f(L.S)},(n.x>0.?4.:516.)+(${f(L.Hm)}-vLp.y)*${f(L.S)}); a=vec2(g*dx.z,-dx.y)*${f(L.S)}; b=vec2(g*dy.z,-dy.y)*${f(L.S)}; }
  else if(n.z<0.){ q=vec2(${f(L.rx)}+(${f(o.hw)}-vLp.x)*${f(L.rS)},${f(L.ry)}-vLp.y*${f(L.rS)}); a=vec2(-dx.x,-dx.y)*${f(L.rS)}; b=vec2(-dy.x,-dy.y)*${f(L.rS)}; } else ok=0.;
  if(ok>.5){ vec2 k=vec2(1./${TW}.,-1./${TH}.); lv=textureGrad(uLiv,vec2(q.x,${TH}.-q.y)/vec2(${TW}.,${TH}.),a*k,b*k); } }
 else if(vLd.x>1.5&&vLd.x<2.5) { lv=texture2D(uLiv,vLd.yz); lv.a=1.; }
 vec3 seam=vec3(1.);
#ifdef USE_MAP
 seam=sampledDiffuseColor.rgb;
#endif
${o.win ? ' if(vLd.x>.5&&vLd.x<1.5&&abs(vLn.x)>.7) diffuseColor.rgb/=max(seam,vec3(.08));' : ''}
 gLv=lv.a; gLc=lv.rgb; diffuseColor.rgb=mix(diffuseColor.rgb,lv.rgb/max(lv.a,.02)*(vLd.x<1.5?seam:vec3(1.)),lv.a); }`)
      .replace('float roughnessFactor = vRM.x;', 'float roughnessFactor = mix(vRM.x, dot(gLc,vec3(1.))<.03?.16:.38, step(.5,gLv));')
      .replace('totalEmissiveRadiance += e; }', 'if(vLd.x>1.5&&vLd.x<2.5) e=vEm*gLc*1.6; totalEmissiveRadiance += e; }');
  };
  const key = src.customProgramCacheKey; m.customProgramCacheKey = () => key.call(src) + 'police' + o.base + o.hl; return m;
}
/** Kaynak geometriyi bük, plaka/yazı üçgenlerini ayıkla, giydirme niteliğini ekle; extra: eklenecek parçalar */
function derive(geo, o, hero, isGlass) {
  const A = geo.attributes, n = A.position.count, fx = o.fx || 1, fy = o.fy || ID, fz = o.fz || ID, wk = o.wk || 1, P = [], N = [], Uv = [], C = [], Mm = [], W = [], Lv = [], I = [], map = new Int32Array(n).fill(-1), src = geo.index.array, pl = [new THREE.Box3(), new THREE.Box3()], v = new THREE.Vector3(); let top = 0, front = 0, back = 0; const zb0 = o.bar[0];
  for (let t = 0; t < src.length; t += 3) {
    const k = A.aM.getW(src[t]); if (k === K.PLATE || k === 11) { if (k === K.PLATE) for (let q = 0; q < 3; q++) { const j = src[t + q]; v.fromBufferAttribute(A.position, j); pl[v.z > 0 ? 0 : 1].expandByPoint(v.set(v.x * fx, fy(v.y), fz(v.z))); } continue; }
    for (let q = 0; q < 3; q++) {
      const j = src[t + q]; if (map[j] < 0) {
        map[j] = P.length / 3; const x = A.position.getX(j), y = A.position.getY(j), z = A.position.getZ(j), wh = A.aW.getZ(j) > .5; let X = x * fx, Y, Z, a = 1 / fx, b, c;
        if (wh) { const cy = A.aW.getX(j), cz = A.aW.getY(j), ny = cy * wk, nz = fz(cz); Y = ny + (y - cy) * wk; Z = nz + (z - cz) * wk; b = c = 1 / wk; W.push(ny, nz, 1); } else { Y = fy(y); Z = fz(z); b = 1 / fy(y, 1); c = 1 / fz(z, 1); W.push(0, 0, 0); }
        v.set(A.normal.getX(j) * a, A.normal.getY(j) * b, A.normal.getZ(j) * c).normalize(); P.push(X, Y, Z); N.push(v.x, v.y, v.z); Uv.push(A.uv.getX(j), A.uv.getY(j)); C.push(A.color.getX(j), A.color.getY(j), A.color.getZ(j)); let pn = A.aM.getX(j); if (isGlass && o.tint) pn = Math.max(pn, o.tint); Mm.push(pn, A.aM.getY(j), A.aM.getZ(j), k); Lv.push(!isGlass && pn > .5 && k === 0 ? 1 : 0, 0, 0, 0);
        if (!isGlass && pn > .5) { if (Math.abs(X) < .5 && Math.abs(Z - zb0) < .28) top = Math.max(top, Y); } if (!wh && Math.abs(X) < .45) { if (Math.abs(Y - o.strobe) < .10) front = Math.max(front, Z); if (Math.abs(Y - o.y0) < .1) back = Math.min(back, Z); }
      } I.push(map[j]);
    }
  }
  if (!isGlass) { // --- ek parçalar
    const B = new FleetBag(), ID4 = new THREE.Matrix4(), add = (mat, g, M, lv = [0, 0, 0]) => { const c = B.p.length / 3; B.add(mat, g, M || ID4); for (let i = c; i < B.p.length / 3; i++) Lv.push(...(typeof lv === 'function' ? lv(g, i - c) : lv), 0); }, blk = { c: [.014, .014, .016], rough: .45 }, [bz, bw] = o.bar, y = top - .012;
    // tepe lambası: taban, orta kutu, dörder mercek
    add(blk, box(bw, .030, .27), M4(0, y + .052, bz)); for (const e of [-1, 1]) add(blk, box(.07, .06, .20), M4(e * bw * .40, y + .012, bz)); add({ c: [.02, .02, .023], rough: .25 }, box(.16, .072, .235), M4(0, y + .100, bz));
    const sw = (bw - .18) / 8; for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const red = e > 0; add({ c: red ? [.42, .008, .008] : [.008, .035, .46], rough: .12 }, box(sw - .008, .078, i === 3 ? .19 : .25), M4(e * (.09 + sw * (i + .5)), y + .104, bz - (i === 3 ? .0 : 0)), [red ? 4 : 3, i, 0]); }
    // plakalar
    pl.forEach((b, i) => { if (b.isEmpty()) return; const c = b.getCenter(new THREE.Vector3()), e = i ? -1 : 1, w = .26, h = .057, z = i ? b.min.z - .004 : b.max.z + .004, tl = (b.max.z - b.min.z) / Math.max(.05, b.max.y - b.min.y) * (i ? 0 : 0), x0 = PL.x / TW, x1 = (PL.x + PL.w) / TW, v1 = 1 - PL.y / TH, v0 = 1 - (PL.y + PL.h) / TH, q = { p: [-w * e, -h, 0, w * e, -h, 0, w * e, h, 0, -w * e, h, 0], n: [0, 0, e, 0, 0, e, 0, 0, e, 0, 0, e], uv: Array(8).fill(0), i: [0, 1, 2, 0, 2, 3] }, uv = [[x0, v0], [x1, v0], [x1, v1], [x0, v1]]; add({ c: [.6, .6, .6], rough: .4 }, q, M4(0, c.y, z, tl), (g, k) => [2, ...uv[k]]); });
    // ızgara çakarları
    for (const e of [-1, 1]) add({ c: [.02, .02, .03], rough: .2 }, box(.12, .032, .03), M4(e * .26, o.strobe, front + .012), [e > 0 ? 4 : 3, 5, 0]);
    if (o.bull) { const z = front + .10; for (const e of [-1, 1]) { add(blk, box(.05, .42, .06), M4(e * .36, o.strobe - .13, z)); add(blk, box(.05, .05, .16), M4(e * .36, o.strobe - .30, z - .07)); } for (const [yy, w] of [[o.strobe + .07, .70], [o.strobe - .31, .92]]) add(blk, box(w, .05, .05), M4(0, yy, z)); }
    if (o.sport) { const z = -o.hl + .20, yy = o.yU + .115; add(blk, box(1.24, .016, .15), M4(0, yy, z, .10)); for (const e of [-1, 1]) add(blk, box(.03, .10, .12), M4(e * .48, yy - .05, z + .02)); add(blk, box(1.10, .06, .10), M4(0, .19, -o.hl + .11)); }
    if (hero) { add(blk, box(.008, .52, .008), M4(.22, top + .24, bz - .62, -.28)); if (o.win) add(blk, box(1.5, .05, .10), M4(0, .40, -o.hl + .02)); }
    const base = P.length / 3; for (const [a, b] of [[P, B.p], [N, B.n], [Uv, B.u], [C, B.c], [Mm, B.m], [W, B.w]]) for (let i = 0; i < b.length; i++) a.push(b[i]); for (const i of B.i) I.push(i + base);
  }
  const g = new THREE.BufferGeometry(), F = (nm, a, k) => g.setAttribute(nm, new THREE.Float32BufferAttribute(a, k)); F('position', P, 3); F('normal', N, 3); F('uv', Uv, 2); F('color', C, 3); F('aM', Mm, 4); F('aB', new Float32Array(P.length / 3), 1); F('aW', W, 3); if (!isGlass) F('aL', Lv, 4); g.setIndex(I); g.computeBoundingSphere(); g.userData.shared = true; g.userData.top = top; return g;
}
let OUT = null;
/** {sedan,suv,van,hizli}: {type,name,hl,hw,h,mass,R,hero:{solid,glass},mid,material,glassMaterial,bar:[y,z,en],lamps:{hx,hy,hz,tx,ty,tz}} */
export async function buildPolice(uniforms) {
  if (OUT) return OUT; const fleet = await buildFleet(), out = {}; let i = 0;
  for (const k in DEF) {
    const o = DEF[k], b = fleet.find(f => f.type === o.base) || fleet.find(f => f.type === 'sedan'); if (!b) continue; const fy = o.fy || ID, fz = o.fz || ID, fx = o.fx || 1, q = p => [Math.abs(p[0]) * fx, fy(p[1]), fz(p[2])], h = q(b.lampsLocal.head[0]), t = q(b.lampsLocal.tail[0]), map = livery(o, i++), solid = derive(b.hero.solid, o, 1, 0);
    out[k] = { type: k, name: o.name, hl: o.hl, hw: o.hw, h: o.h, mass: o.mass, R: b.R * (o.wk || 1), hero: { solid, glass: b.hero.glass ? derive(b.hero.glass, o, 1, 1) : null }, mid: derive(b.mid, o, 0, 0), material: policeMaterial(b.material, o, map, uniforms), glassMaterial: b.glassMaterial || glassMaterial(), bar: [solid.userData.top + .10, o.bar[0], o.bar[1]], lamps: { hx: h[0], hy: h[1], hz: h[2], tx: t[0], ty: t[1], tz: t[2] } };
  }
  return OUT = out;
}
/** Trafik kiti biçiminde liste (dev-fleet benzeri araçlar için) */
export async function build(kit, uniforms = { uTime: { value: 0 } }) { return Object.values(await buildPolice(uniforms)).map(t => ({ ...t, weight: 0, colors: ['#eceef0'], lampsLocal: { head: [[t.lamps.hx, t.lamps.hy, t.lamps.hz]], tail: [[t.lamps.tx, t.lamps.ty, t.lamps.tz]] } })); }

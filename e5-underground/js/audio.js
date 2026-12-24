// Ses: tamamı yordamsal WebAudio. Üç DSP çekirdeği (motor, örnek üretici, müzik) kendi kendine yeten saf fonksiyonlardır;
// kaynak metinleri Blob ile AudioWorklet / Worker içine taşınır, yoksa ana iş parçacığında çalışırlar.
import { carById } from './specs.js';
// ───────────────────────────── MOTOR ─────────────────────────────
/** Silindir ateşleme darbeleri -> egzoz borusu dalga kılavuzu -> gövde rezonansları. mono-blok işler. */
export function engineCore(sr) {
  // n silindir, bank: her ateşlemenin hangi egzoz borusuna gittiği, amp: silindir farkı, a: darbe tepe konumu (çevrim), D: boru gecikmesi (sn), form: [Hz, Q, kazanç]
  const T = {
    i4: { n: 4, bank: [0, 0, 0, 0], amp: [1, .78, 1.14, .88], a: .0098, D: [.0084, .0031], r: .56, form: [[112, 1.6, 1.0], [285, 2.2, .75], [760, 2.0, .45]], turb: .55, drive: 1.9, pop: .5, inF: 380, inG: .55, mech: .05, lp: [1000, 8200], g: .72, red: 7000, vt: 0 },
    i4hi: { n: 4, bank: [0, 0, 0, 0], amp: [1, .88, 1.08, .93], a: .0086, D: [.0058, .0022], r: .5, form: [[165, 1.6, .7], [470, 2.4, .9], [1250, 2.2, .75]], turb: .5, drive: 1.7, pop: .4, inF: 620, inG: .95, mech: .06, lp: [1200, 10500], g: .78, red: 8200, vt: 5600 },
    i6t: { n: 6, bank: [0, 1, 0, 1, 0, 1], amp: [1, .84, 1.06, .88, 1.0, .92], a: .0088, D: [.0072, .0064], r: .52, form: [[130, 1.5, .9], [360, 2.6, 1.0], [980, 2.3, .55]], turb: .5, drive: 1.8, pop: .75, inF: 450, inG: .7, mech: .035, lp: [950, 8800], g: .78, red: 7800, vt: 0 },
    v8: { n: 8, bank: [0, 1, 1, 0, 1, 0, 0, 1], amp: [1.05, .9, 1.1, .95, .88, 1.08, .93, 1.02], a: .0092, D: [.0101, .0088], r: .62, form: [[74, 1.3, 2.6], [190, 2.0, .9], [720, 1.8, .7]], turb: .5, drive: 2.3, pop: .8, inF: 260, inG: .5, mech: .03, lp: [750, 7000], g: .56, red: 7000, vt: 0 },
    // 3 silindir: 240° aralıklı, hafif dengesiz pat pat; küçük turbo ıslığı, sakin egzoz
    i3t: { n: 3, bank: [0, 0, 0], amp: [1.06, .84, 1.0], a: .0125, D: [.0092, .0037], r: .58, form: [[96, 1.7, 1.25], [235, 2.2, .85], [640, 1.9, .30]], turb: .42, drive: 1.35, pop: .06, inF: 300, inG: .5, mech: .07, lp: [700, 4600], g: .74, red: 6200, vt: 0, tw: .5, wf: 2600, cu: .07 },
    // düz krank V8: eşit aralıklı, iki sıra dönüşümlü; f8 parlak, mc tok ve ıslıklı, ks sert ve tiz
    v8flat: { n: 8, bank: [0, 1, 0, 1, 0, 1, 0, 1], amp: [1, .9, 1.08, .94, .97, 1.05, .92, 1.03], a: .0078, D: [.0049, .0043], r: .5, form: [[150, 1.5, .9], [430, 2.4, 1.0], [1180, 2.3, .85]], turb: .5, drive: 2.1, pop: .85, inF: 560, inG: .7, mech: .03, lp: [1100, 10500], g: .57, red: 8000, vt: 0, tw: .7, wf: 2500, cu: .05 },
    v8flatM: { n: 8, bank: [0, 1, 0, 1, 0, 1, 0, 1], amp: [1.03, .86, 1.1, .9, .95, 1.07, .9, 1.04], a: .0086, D: [.0060, .0052], r: .54, form: [[118, 1.5, 1.15], [340, 2.3, 1.05], [900, 2.1, .6]], turb: .55, drive: 2.1, pop: .7, inF: 440, inG: .6, mech: .03, lp: [950, 8800], g: .54, red: 8200, vt: 0, tw: 1.35, wf: 2100, cu: .05 },
    v8flatK: { n: 8, bank: [0, 1, 0, 1, 0, 1, 0, 1], amp: [1, .93, 1.05, .96, .98, 1.03, .94, 1.02], a: .0074, D: [.0054, .0041], r: .52, form: [[135, 1.4, 1.1], [520, 2.5, 1.05], [1500, 2.4, .8]], turb: .6, drive: 2.5, pop: 1.0, inF: 520, inG: .75, mech: .03, lp: [1100, 11000], g: .60, red: 8500, vt: 0, tw: 1.2, wf: 1900, cu: .035 },
    // W16: çok sık ve kalın darbeler, dört turbo
    w16: { n: 16, bank: [0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1], amp: [1.35, .62, 1.05, .70, 1.28, .60, 1.10, .74, 1.32, .64, 1.02, .72, 1.25, .60, 1.12, .70], a: .0105, D: [.0112, .0096], r: .64, form: [[62, 1.2, 2.6], [150, 1.8, 1.5], [430, 1.8, .6]], turb: .6, drive: 2.2, pop: .5, inF: 210, inG: .6, mech: .02, lp: [650, 4200], g: .50, red: 6700, vt: 0, tw: 1.7, wf: 1700, cu: .06 },
    // düz altı: iki sıra sırayla ateşler, hırıltılı ve metalik
    f6t: { n: 6, bank: [0, 1, 0, 1, 0, 1], amp: [1.08, .80, .98, 1.02, .86, 1.05], a: .0094, D: [.0066, .0051], r: .56, form: [[105, 1.6, 1.2], [270, 2.3, 1.25], [820, 2.6, .7]], turb: .7, drive: 1.95, pop: .7, inF: 520, inG: .65, mech: .06, lp: [900, 8200], g: .74, red: 7200, vt: 0, tw: .9, wf: 2300, cu: .05 },
    // atmosferik V12: 8700'de çığlık
    v12: { n: 12, bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], amp: [1, .92, 1.05, .95, 1.02, .9, 1.04, .96, .98, 1.03, .93, 1.01], a: .0070, D: [.0046, .0039], r: .48, form: [[140, 1.4, .8], [560, 2.4, 1.0], [1650, 2.4, 1.0]], turb: .45, drive: 2.2, pop: 1.0, inF: 760, inG: .95, mech: .035, lp: [1200, 12500], g: .52, red: 8700, vt: 6200 },
  };
  let C = T.i4, ph = 0, fire = -1, seed = 12345, rpm = 900, load = 0, spool = 0, bov = 0, bovT = 0, cut = 0, limT = 0, lastLoad = 0, over = 0, popE = 0, popD = .99, popQ = -1, pop1 = 0, w1 = 0, w2 = 0, gw = 0, cutG = 1, on = 0, shiftPop = 0;
  const A = new Float64Array(16), N = 4096, M = N - 1, d0 = new Float32Array(N), d1 = new Float32Array(N), d2 = new Float32Array(N), z = new Float64Array(40); let wi = 0, vib = 0;
  const rnd = () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return seed / 2147483648; };
  const g01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  return {
    types: Object.keys(T), red: t => (T[t] || T.i4).red, setType(t) { C = T[t] || T.i4; }, event(e) { if (e === 'up') { cut = C.cu || .085; shiftPop = 1; if (spool > .3) { bov = spool; bovT = 0; } } else if (e === 'down') { cut = .03; popQ = .02; } else if (e === 'pop') popQ = 0; },
    /** L,R: Float32Array ; p {rpm,load,boost,limiter,whine,on} blok sonu hedef değerleri */
    process(L, R, p) {
      const n = L.length, dt = 1 / sr; if (p.on < .001 && on < .001) { L.fill(0); R.fill(0); on = 0; return; }
      const rT = Math.max(300, p.rpm || 0), dr = (rT - rpm) / n, lT = g01(p.load), dl = (lT - load) / n, don = (p.on - on) / n, red = C.red, bt = g01(p.boost / 1.3);
      // yük düşüşü: blow-off + geri patlama penceresi
      if (lastLoad > .45 && lT < .2) { if (spool > .28) { bov = spool; bovT = 0; } over = rT > red * .42 ? 1 : 0; } lastLoad += (lT - lastLoad) * (lT > lastLoad ? .3 : .12);
      const r01 = g01((rT - 700) / (red - 700)), F = C.form; const co = [];
      for (let i = 0; i < 3; i++) { const g = Math.tan(Math.PI * F[i][0] * (i ? .9 + .55 * r01 : 1) / sr), q = 1 / F[i][1]; co.push(g, 1 / (1 + g * (g + q)), q); }
      const vt = C.vt ? g01((rT - C.vt) / 350) : 0, inF = C.inF * (1 + .5 * r01 + .25 * vt), gi = Math.tan(Math.PI * inF / sr), qi = .38, ai = 1 / (1 + gi * (gi + qi));
      const fc = C.lp[0] + (C.lp[1] - C.lp[0]) * (.12 + .88 * lT) * (.3 + .7 * r01) + vt * 1500, kl = 1 - Math.exp(-2 * Math.PI * fc / sr), kt = 1 - Math.exp(-2 * Math.PI * (2600 + 3800 * r01) / sr), kr = 1 - Math.exp(-2 * Math.PI * 2600 / sr), ks = 1 - Math.exp(-2 * Math.PI * (560 + 640 * r01) / sr), sl = .84 - .40 * r01, sh = 1.7 + 2.0 * r01;
      const D0 = Math.floor(C.D[0] * sr), D1 = Math.floor(C.D[1] * sr), Dm = Math.floor(.0019 * sr), nc = C.n, jit = .05 + .16 * (1 - r01) * (1 - .5 * lT), idle = rT < 1500 ? 1 : 0;
      const tg = C.tw ?? 1, wf1 = (C.wf || 2100) + spool * 7600, bovF = 1300 + 3600 * Math.exp(-bovT * 7), gb = Math.tan(Math.PI * Math.min(.4 * sr, bovF) / sr), ab = 1 / (1 + gb * (gb + .55)), limOn = p.limiter > .5, gwI = 2 * Math.PI * (p.whine || 0) / sr;
      const pr = over * C.pop * (rT > red * .35 ? 1 : 0) * 11 * dt * (.4 + r01);
      for (let i = 0; i < n; i++) {
        rpm += dr; load += dl; on += don; ph += rpm / 120 * dt; if (ph >= 1) ph -= 1;
        const f = ph * nc, k = f | 0;
        if (limOn) { limT += dt; if (limT > .068) { limT = 0; popQ = popQ < 0 && rnd() > -.2 ? .001 : popQ; } } else limT = 0;
        if (cut > 0) { cut -= dt; if (cut <= 0 && shiftPop) { shiftPop = 0; if (C.pop > .3) popQ = .004; } }
        if (k !== fire) { fire = k; const c = cut > 0 || (limOn && limT < .034) ? .1 : 1; A[k] = C.amp[k] * (1 + rnd() * jit) * c * (.38 + .62 * load) * (idle && rnd() > .86 ? .55 : 1); }
        const nz = rnd(), a = C.a * (1.55 - .55 * load) * (1 - .22 * vt); let b0 = 0, b1 = 0, x = (f - k) / nc, kk = k;
        for (let j = 0; j < 3; j++) { const u = x / a; if (u < 14) { const v = A[kk] * (u * Math.exp(1 - u) - .16 * u * Math.exp(1 - u * .33) * .33); C.bank[kk] ? b1 += v : b0 += v; } x += 1 / nc; kk = kk ? kk - 1 : nc - 1; }
        // türbülans: darbeyle kapılanan gürültü
        z[0] += kt * (nz - z[0]); z[1] += .02 * (z[0] - z[1]); const tb = (z[0] - z[1]) * C.turb * (.25 + load); b0 += tb * Math.abs(b0) * 1.7; b1 += tb * Math.abs(b1) * 1.7;
        // geri patlamalar
        if (pr && rnd() * .5 + .5 < pr) popQ = 0; if (popQ >= 0) { popQ -= dt; if (popQ <= 0) { popQ = -1; popE = (.5 + .6 * Math.abs(rnd())) * C.pop * (.6 + .5 * r01); popD = Math.exp(-dt / (.004 + .010 * Math.abs(rnd()))); } }
        if (popE > .001) { popE *= popD; const pn = (nz * .9 + .16) * popE * 2.4; b0 += pn; if (nc > 4) b1 += pn * .7; }
        // iki boru: negatif yansımalı gecikme hattı
        const q0 = d0[wi - D0 & M], q1 = d1[wi - D1 & M]; z[2] += kr * (q0 - z[2]); z[3] += kr * (q1 - z[3]); const y0 = b0 - C.r * z[2], y1 = nc > 4 ? b1 - C.r * z[3] : b0 * .5 + (b0 * .5 - C.r * z[3]) * .7; d0[wi] = y0; d1[wi] = y1;
        let s = y0 + y1; z[4] += .0045 * (s - z[4]); s -= z[4];
        let o = s * .42; for (let q = 0; q < 3; q++) { const g = co[q * 3], a1 = co[q * 3 + 1], h = (s - z[6 + q * 2] * (co[q * 3 + 2] + g) - z[7 + q * 2]) * a1, v1 = g * h, bp = v1 + z[6 + q * 2]; z[6 + q * 2] = bp + v1; const v2 = g * bp, lp = v2 + z[7 + q * 2]; z[7 + q * 2] = lp + v2; o += bp * F[q][2] * co[q * 3 + 2]; }
        const dv = C.drive * (.55 + .75 * load); o *= dv; o = o / (1 + Math.abs(o) * .55) + .10 * o * o / (1 + o * o);
        z[14] += kl * (o - z[14]); z[15] += kl * (z[14] - z[15]); o = z[15] * .7 + z[14] * .3; z[24] += ks * (o - z[24]); o = z[24] * sl + (o - z[24]) * sh; z[16] += .003 * (o - z[16]); o -= z[16];
        // emme: valf darbeleri + hava gürültüsü, hava kutusu rezonansı
        const iv = Math.sin(6.283185 * f); let ix = (iv * .55 + iv * iv * iv * .5 + nz * (.18 + .3 * r01) * (iv > 0 ? iv : 0)) * load * (.25 + .75 * r01) * (1 + .9 * vt); { const h = (ix - z[18] * (qi + gi) - z[19]) * ai, v1 = gi * h, bp = v1 + z[18]; z[18] = bp + v1; const v2 = gi * bp, lp = v2 + z[19]; z[19] = lp + v2; ix = bp * .55; }
        // supap/zincir tıkırtısı
        const mt = f * 2 - (f * 2 | 0), me = (nz - z[20]) * Math.exp(-mt * 9) * C.mech * (.35 + r01); z[20] = nz;
        let m = o * (.62 + .38 * cutG) + ix * C.inG + me;
        // turbo ıslığı + blow-off (çırpınmalı)
        let tw = 0; if (bt > .01 || spool > .01) { spool += (bt - spool) * dt * (bt > spool ? 5 : 2.6); w1 += wf1 * dt; if (w1 > 1) w1 -= 1; w2 += wf1 * 1.496 * dt; if (w2 > 1) w2 -= 1; vib = nz * .1 + vib * .9; tw = tg * spool * spool * (.030 * Math.sin(6.283185 * w1 + vib * 2) + .010 * Math.sin(6.283185 * w2) + vib * .06 * load); }
        if (bov > .003) { bovT += dt; bov *= 1 - dt * 6.2; const fl = .55 + .45 * Math.sin(6.283185 * bovT * (30 - 26 * bovT)), h = (nz - z[22] * (.55 + gb) - z[23]) * ab, v1 = gb * h, bp = v1 + z[22]; z[22] = bp + v1; const v2 = gb * bp, lp = v2 + z[23]; z[23] = lp + v2; tw += bp * bov * fl * .42 * Math.min(1, tg); }
        if (gwI > 0) { gw += gwI; if (gw > 6.283185) gw -= 6.283185; m += (Math.sin(gw) + .4 * Math.sin(2 * gw)) * .012 * (.3 + .7 * load) * (.3 + r01); }
        m *= C.g * on * .62; m = m / (1 + Math.abs(m) * .62); tw *= on; d2[wi] = m; const m2 = d2[wi - Dm & M], sd = (y0 - y1) * (nc > 4 ? .035 : .012) * on; wi = wi + 1 & M;
        L[i] = m * .86 + m2 * .14 + sd + tw * .9; R[i] = m * .86 - m2 * .10 - sd + tw * 1.05;
      }
      over *= Math.exp(-n * dt / .75); if (lT > .2) over = 0;
    }
  };
}
const workletSrc = () => `const core=(${engineCore.toString()});
registerProcessor('e5-engine',class extends AudioWorkletProcessor{static get parameterDescriptors(){return[['rpm',900,0,12000],['load',0,0,1],['boost',0,0,2],['limiter',0,0,1],['whine',0,0,8000],['on',0,0,2]].map(a=>({name:a[0],defaultValue:a[1],minValue:a[2],maxValue:a[3],automationRate:'k-rate'}))}
constructor(o){super();this.c=core(sampleRate);this.p={};this.c.setType(o.processorOptions&&o.processorOptions.type);this.port.onmessage=e=>{const d=e.data;if(d.type)this.c.setType(d.type);if(d.ev)this.c.event(d.ev);if(d.end)this.end=1}}
process(i,o,q){const p=this.p;p.rpm=q.rpm[0];p.load=q.load[0];p.boost=q.boost[0];p.limiter=q.limiter[0];p.whine=q.whine[0];p.on=q.on[0];this.c.process(o[0][0],o[0][1]||o[0][0],p);return !this.end}})`;

// ───────────────────────────── ÖRNEK ÜRETİCİ (davul, bas, gitar, saz, efektler) ─────────────────────────────
export function synthKit(sr) {
  const TAU = Math.PI * 2; let seed = 777; const reseed = s => { seed = s | 0 || 1; }, R = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; };
  const hz = m => 440 * 2 ** ((m - 69) / 12), buf = d => new Float32Array(Math.max(8, Math.ceil(d * sr))), E = (t, tau) => Math.exp(-t / tau), th = Math.tanh, cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const saw = (p, d) => { let v = 2 * p - 1; if (p < d) { const t = p / d; v -= t + t - t * t - 1; } else if (p > 1 - d) { const t = (p - 1) / d; v -= t * t + t + t + 1; } return v; };
  /** Durum değişkenli süzgeç: f(x,fc,q) -> f.l alçak, f.b bant, f.h yüksek */
  const svf = () => { let a = 0, b = 0, lf = -1, g = 0; const f = (x, fc, q) => { if (fc !== lf) { lf = fc; g = Math.tan(Math.PI * cl(fc, 10, sr * .45) / sr); } const k = 1 / q, h = (x - a * (k + g) - b) / (1 + g * (g + k)), v1 = g * h, bp = v1 + a; a = bp + v1; const v2 = g * bp, lp = v2 + b; b = lp + v2; f.l = lp; f.b = bp * k; f.h = h; return lp; }; return f; };
  const gen = (d, f) => { const o = buf(d), n = o.length, fo = Math.min(n >> 2, sr * .004 | 0); for (let i = 0; i < n; i++) o[i] = f(i / sr, i); for (let i = 0; i < fo; i++) o[n - 1 - i] *= i / fo; return o; };
  const norm = (o, p) => { let m = 1e-9; for (const c of Array.isArray(o) ? o : [o]) for (const v of c) m = Math.max(m, Math.abs(v)); for (const c of Array.isArray(o) ? o : [o]) for (let i = 0; i < c.length; i++) c[i] *= p / m; return o; };
  /** Sonsuz döngü: kuyruğu başa eşit güçle karıştırır */
  const loop = (d, f, xf = .12) => { const x = sr * xf | 0, n = sr * d | 0, a = new Float32Array(n + x); for (let i = 0; i < n + x; i++) a[i] = f(i / sr, i); const o = a.slice(0, n); for (let i = 0; i < x; i++) { const w = i / x; o[i] = a[i] * Math.sqrt(w) + a[n + i] * Math.sqrt(1 - w); } return o; };
  const lpn = k => { let y = 0; return x => y += k * (x - y); };
  const METAL = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523].map(v => v * 312);
  /** Karplus-Strong tel */
  const pluck = (f, d, { dec = .996, br = .5, pos = .13, hard = .6 } = {}) => {
    const L = sr / f - br, n = Math.floor(L), fr = L - n, m = n + 1, D = new Float32Array(m), e = new Float32Array(m), o = buf(d), pp = Math.max(1, Math.floor(n * pos)); let y = 0, w = 0, l = 0;
    for (let i = 0; i < m; i++) e[i] = y += hard * (R() - y); for (let i = 0; i < m; i++) D[i] = e[i] - .9 * e[(i - pp + m) % m];
    for (let i = 0; i < o.length; i++) { const r = D[w + 1 === m ? 0 : w + 1] * (1 - fr) + D[w] * fr; o[i] = r; D[w] = dec * (r * (1 - br) + l * br); l = r; if (++w === m) w = 0; } return o;
  };
  const G = {
    // — davullar —
    kick: (n, d, o = {}) => { const f0 = o.f || 47, sw = o.sw || 150, tl = o.tl || .16; let p = 0; return norm(gen(tl * 3.2, t => { p += (f0 + sw * E(t, .021) + 900 * E(t, .0022)) / sr; return th((Math.sin(TAU * p) * E(t, tl) * 1.9 + R() * .35 * E(t, .003)) * (o.dr || 1.2)); }), .95); },
    snare: (n, d, o = {}) => { const f = svf(), f2 = svf(), b = o.f || 192, tn = o.tn || .13; let p = 0, q = 0; return norm(gen(.42, t => { p += (b + 90 * E(t, .012)) / sr; q += (b * 1.73 + 60 * E(t, .01)) / sr; f(R(), 1500, .7); f2(f.h, 5200, .9); return th((Math.sin(TAU * p) * E(t, .075) * .95 + Math.sin(TAU * q) * E(t, .045) * .45 + f2.b * 1.2 * E(t, tn) + f.h * .5 * E(t, tn * .55) + R() * .6 * E(t, .003)) * 1.5); }), .9); },
    ghost: () => { const f = svf(); let p = 0; return norm(gen(.14, t => { p += 215 / sr; f(R(), 2600, .8); return Math.sin(TAU * p) * E(t, .03) * .5 + f.b * E(t, .03) * 1.4; }), .6); },
    clap: () => { const f = svf(), f2 = svf(); return norm(gen(.4, t => { let e = 0; for (const a of [0, .011, .021]) if (t >= a) e = Math.max(e, E(t - a, .006)); if (t > .03) e = Math.max(e, .7 * E(t - .03, .085)); f(R(), 1250, 1.6); f2(f.b, 700, .7); return f2.h * e; }), .8); },
    hat: (n, d, o = {}) => { const f = svf(), tl = o.tl || .028, P = METAL.map(() => Math.abs(R())); return norm(gen(tl * 6, t => { let s = 0; for (let i = 0; i < 6; i++) { P[i] += METAL[i] * 13.1 / sr; P[i] -= P[i] | 0; s += P[i] > .5 ? 1 : -1; } f(s * .12 + R() * .75, 7600, .8); return f.h * E(t, tl) * Math.min(1, t / .0006); }), .6); },
    crash: (n, d, o = {}) => { const mk = () => { const f = svf(), f2 = svf(), P = METAL.map(() => Math.abs(R())), tl = o.tl || .75; return gen(tl * 3.4, t => { let s = 0; for (let i = 0; i < 6; i++) { P[i] += METAL[i] * 7.3 / sr; P[i] -= P[i] | 0; s += P[i] > .5 ? 1 : -1; } f(s * .1 + R(), 3800 + 2500 * E(t, .1), .7); f2(f.h, 9500, .7); return (f2.l * .8 + f2.b * .4) * E(t, tl) * Math.min(1, t / .001); }); }; return norm([mk(), mk()], .6); },
    ride: () => { const P = METAL.map(() => Math.abs(R())), f = svf(); return norm(gen(.7, t => { let s = 0; for (let i = 0; i < 6; i++) { P[i] += METAL[i] * 9.7 / sr; P[i] -= P[i] | 0; s += Math.sin(TAU * P[i]); } f(s * .35 + R() * .25, 5200, .8); return f.h * (E(t, .22) * .7 + E(t, .012)); }), .5); },
    shaker: () => { const f = svf(); return norm(gen(.11, t => { f(R(), 6200, 1.2); return f.b * Math.min(1, t / .018) * E(Math.max(0, t - .018), .024); }), .5); },
    tom: (n) => { let p = 0; const f = hz(n || 45); return norm(gen(.5, t => { p += f * (1 + .7 * E(t, .03)) / sr; return th(Math.sin(TAU * p) * E(t, .15) * 1.6 + R() * .2 * E(t, .008)); }), .85); },
    dum: () => { let p = 0, q = 0; return norm(gen(.6, t => { p += (86 + 46 * E(t, .02)) / sr; q += 213 / sr; return th(Math.sin(TAU * p) * E(t, .17) * 1.35 + Math.sin(TAU * q) * E(t, .05) * .3 + R() * .22 * E(t, .005)); }), .92); },
    tek: (n, d, o = {}) => { const M = [512, 797, 1130, 1490, 2210], f = svf(), k = (o.k || 1) * (1 + R() * .012); return norm(gen(.22, t => { let s = 0; for (let i = 0; i < 5; i++) s += Math.sin(TAU * M[i] * k * t + i) * E(t, .05 / (1 + i * .55)) * [.7, 1, .8, .6, .5][i]; f(R(), 4200, .8); return s * .5 + f.b * 1.6 * E(t, .008); }), .8); },
    ka: () => { const f = svf(); return norm(gen(.12, t => { f(R(), 1700, 1.1); return (Math.sin(TAU * 640 * t) * .6 + Math.sin(TAU * 990 * t) * .5) * E(t, .016) + f.b * 1.2 * E(t, .011); }), .7); },
    zil: () => { const M = [4210, 5630, 6820, 8940]; return norm(gen(.35, t => { let s = 0; for (let i = 0; i < 4; i++) s += Math.sin(TAU * M[i] * t + i * 2); return s * (E(t, .02) + .35 * E(t, .1)) * .25; }), .5); },
    // — baslar —
    sub: (n, d, o = {}) => { const f = hz(n), sl = o.sl ? hz(o.sl) : f; let p = 0; return gen(d, t => { p += (sl + (f - sl) * Math.min(1, t / .07)) / sr; const a = Math.min(1, t / .004) * Math.min(1, (d - t) / .012); return th((Math.sin(TAU * p) + .16 * Math.sin(2 * TAU * p)) * 1.25) * a * .85; }); },
    b808: (n, d, o = {}) => { const f = hz(n), sl = o.sl ? hz(o.sl) : f * 1.6, st = o.sl ? .09 : .018; let p = 0; return gen(d, t => { p += (f + (sl - f) * E(t, st)) / sr; return th(Math.sin(TAU * p) * 3.1 * E(t, .55)) * Math.min(1, t / .002) * Math.min(1, (d - t) / .015) * .85; }); },
    /** Reese / neuro: ayrık testereler + süzgeç hareketi */
    reese: (n, d, o = {}) => { const f = hz(n), det = o.det || .011, wob = o.wob || 0, lo = o.lo || 260, hi = o.hi || 1500, mk = q => { const F = svf(), F2 = svf(), P = [Math.abs(R()), Math.abs(R()), Math.abs(R())]; return gen(d, t => { let s = 0; for (let i = 0; i < 3; i++) { const df = f * (1 + (i - 1) * det * q) * (i === 1 ? 1 : 1) / sr; P[i] += df; if (P[i] >= 1) P[i] -= 1; s += saw(P[i], df); } const m = wob ? .5 - .5 * Math.cos(TAU * wob * t) : E(t, o.env || .25), fc = lo + (hi - lo) * m * m; F(th(s * .8), fc, o.q || 1.6); F2(th(F.l * 2.2), 95, .7); return F2.h * .62 * Math.min(1, t / .004) * Math.min(1, (d - t) / .012); }); }; return [mk(1), mk(1.35)]; },
    /** Elektro bas: kare+testere, rezonanslı zarf */
    ebass: (n, d, o = {}) => { const f = hz(n), F = svf(), F2 = svf(); let p = 0, q = .3; const hi = o.hi || 2600; return gen(d, t => { const df = f / sr; p += df; if (p >= 1) p -= 1; q += df * 1.004; if (q >= 1) q -= 1; let h = p + .5; if (h >= 1) h -= 1; const x = saw(q, df) * .7 + (saw(p, df) - saw(h, df)) * .5; F(x, 130 + hi * E(t, o.env || .085), o.q || 2.4); F2(th(F.l * 2.1), 60, .7); return F2.h * .6 * Math.min(1, t / .003) * Math.min(1, (d - t) / .01); }); },
    /** FM hırlama */
    growl: (n, d, o = {}) => { const f = hz(n), w = o.wob || 8, F = svf(); let p = 0, m = 0; return gen(d, t => { p += f / sr; m += f * (o.rt || 2) / sr; const l = .5 - .5 * Math.cos(TAU * w * t), x = Math.sin(TAU * p + (1.2 + 6 * l) * Math.sin(TAU * m)) + .4 * Math.sin(TAU * p * 1.007 + 3 * l * Math.sin(TAU * m * .5)); F(th(x * 1.8), 350 + 3300 * l, 2.2); return (F.l * .5 + F.b * .4) * Math.min(1, t / .004) * Math.min(1, (d - t) / .012); }); },
    // — sentezler —
    pluck: (n, d, o = {}) => { const f = hz(n), F = svf(); let p = 0, q = .5; const tl = o.tl || .16; return gen(Math.min(1, tl * 5), t => { const df = f / sr; p += df; if (p >= 1) p -= 1; q += df * 1.006; if (q >= 1) q -= 1; return F(saw(p, df) + saw(q, df), 300 + (o.hi || 5200) * E(t, tl * .45), 1.7) * E(t, tl) * Math.min(1, t / .002) * .42; }); },
    /** Süper testere akoru; notes: midi dizisi */
    ssaw: (n, d, o = {}) => { const mk = ch => { const V = []; for (const m of o.ch || [n]) for (let i = 0; i < 5; i++) V.push([hz(m) * (1 + (i - 2) * .0042 * (1 + ch * .23)), Math.abs(R())]); const F = svf(), rl = o.rl || .05, at = o.at || .004, g = .55 / Math.sqrt(V.length); return gen(d + rl, t => { let s = 0; for (const v of V) { const df = v[0] / sr; v[1] += df; if (v[1] >= 1) v[1] -= 1; s += saw(v[1], df); } F(s * g, o.fc || 9000, .8); return F.l * Math.min(1, t / at) * (t > d ? 1 - (t - d) / rl : 1) * (o.tl ? E(t, o.tl) : 1); }); }; return [mk(0), mk(1)]; },
    pad: (n, d, o = {}) => G.ssaw(n, d, { fc: 1500, at: .5, rl: .8, ...o }),
    lead: (n, d, o = {}) => { const f = hz(n), sl = o.sl ? hz(o.sl) : f, F = svf(); let p = 0, q = 0, r = .2; return gen(d + .08, t => { const fq = (f + (sl - f) * E(t, .025)) * (1 + .006 * Math.sin(TAU * 5.6 * t) * Math.min(1, t * 3)), df = fq / sr; p += df; if (p >= 1) p -= 1; q += df * 1.007; if (q >= 1) q -= 1; r += df * .5; if (r >= 1) r -= 1; F(th((saw(p, df) + saw(q, df) + .5 * saw(r, df)) * .7), 1200 + (o.hi || 4200) * E(t, .4), 1.4); return F.l * .45 * Math.min(1, t / .004) * (t > d ? 1 - (t - d) / .08 : 1); }); },
    acid: (n, d, o = {}) => { const f = hz(n), sl = o.sl ? hz(o.sl) : f, F = svf(); let p = 0; return gen(d, t => { const df = (f + (sl - f) * E(t, .03)) / sr; p += df; if (p >= 1) p -= 1; F(saw(p, df), (o.lo || 350) + (o.hi || 2600) * E(t, .09), 7); return th(F.l * 1.5) * .5 * Math.min(1, t / .003) * Math.min(1, (d - t) / .008); }); },
    /** FM elektrikli piyano */
    ep: (n, d) => { const f = hz(n); return gen(d + .3, t => (Math.sin(TAU * f * t + 1.5 * E(t, .35) * Math.sin(TAU * f * t)) * E(t, 1.3) + .16 * Math.sin(TAU * f * 2 * t + .9 * E(t, .05) * Math.sin(TAU * f * 14 * t)) * E(t, .3)) * .36 * (1 + .12 * Math.sin(TAU * 4.6 * t)) * Math.min(1, t / .003) * (t > d ? Math.max(0, 1 - (t - d) / .3) : 1)); },
    ney: (n, d, o = {}) => { const f = hz(n), sl = o.sl ? hz(o.sl) : f * .985, F = svf(); let p = 0; return gen(d + .15, t => { const v = Math.min(1, Math.max(0, t - .18) * 2.5); p += (f + (sl - f) * E(t, .06)) * (1 + .0075 * v * Math.sin(TAU * 5.1 * t)) / sr; F(R(), f * 2, 3); const e = Math.min(1, t / .07) * (t > d ? Math.max(0, 1 - (t - d) / .15) : 1); return (Math.sin(TAU * p) * .6 + .28 * Math.sin(2 * TAU * p) + .12 * Math.sin(3 * TAU * p) + F.b * .55 + R() * .02) * e * (.42 + .05 * v * Math.sin(TAU * 5.1 * t)); }); },
    // — teller —
    gtr: (n, d, o = {}) => { const mu = o.mute, N = o.ch || [n, n + 7, n + 12], out = buf(d); reseed(n * 131 + (o.v || 0) * 977 + (mu ? 5 : 0)); N.forEach((m, j) => { const a = pluck(hz(m) * (1 + (o.v ? .0018 : -.0012) + R() * .0006), d, { dec: mu ? .955 : .9975, br: mu ? .42 : .28, pos: .11, hard: mu ? .42 : .7 }); const s = j * .0025 * sr | 0; for (let i = s; i < out.length; i++) out[i] += a[i - s] * (j ? .75 : 1); }); const fo = .008 * sr | 0; for (let i = 0; i < fo; i++) out[out.length - 1 - i] *= i / fo; return norm(out, .8); },
    saz: (n, d, o = {}) => { reseed(n * 71 + (o.v || 0) * 13 + 3); const L = Math.max(d, .5), F = svf(), F2 = svf(), f = hz(n), a = pluck(f * 1.0016, L, { dec: .9955, br: .22, pos: .085, hard: .95 }), b = pluck(f * .9982, L, { dec: .995, br: .24, pos: .1, hard: .95 }), c = pluck(f * .5, L, { dec: .993, br: .3, pos: .12, hard: .8 }), dl = .003 * sr | 0; return norm(gen(L, (t, i) => { const x = a[i] + (i > dl ? b[i - dl] * .8 : 0) + (i > dl * 2 ? c[i - dl * 2] * .32 : 0); F(x, 420, 1.2); F2(x, 2900, 1.1); return (x * .5 + F.b * .5 + F2.b * .75 + R() * .5 * E(t, .0025)) * (o.st && t > o.st ? E(t - o.st, .03) : 1); }), .75); },
    // — geçiş efektleri —
    riser: (n, d) => { const mk = () => { const F = svf(); let p = 0; return gen(d, t => { const u = t / d; F(R(), 300 * 2 ** (u * 5), 2.2); p += 110 * 2 ** (u * 3) / sr; return (F.b * .8 + saw(p % 1, .02) * .06 * u) * u * u; }); }; return norm([mk(), mk()], .55); },
    down: (n, d) => { const mk = () => { const F = svf(); return gen(d, t => { F(R(), 6000 * E(t, d * .3) + 120, 1.4); return F.b * E(t, d * .4); }); }; return norm([mk(), mk()], .5); },
    boom: () => { let p = 0; const F = svf(); return norm(gen(2.2, t => { p += (34 + 70 * E(t, .09)) / sr; F(R(), 900 * E(t, .25) + 60, .8); return th(Math.sin(TAU * p) * E(t, .55) * 1.7 + F.l * .9 * E(t, .4)); }), .9); },
    rev: (n, d) => { const c = G.crash(0, 0, { tl: d * .45 }); return c.map(a => { const m = Math.ceil(d * sr), o = new Float32Array(m); for (let i = 0; i < m; i++) o[m - 1 - i] = a[i] || 0; return o; }); },
    vinyl: (n, d) => { const f = svf(); let c = 0; return gen(d, () => { if (R() > .99985) c = R(); c *= .93; f(R() * .05, 2500, .7); return c * .35 + f.b * .22; }); },
  };
  // ——— oyun efektleri ———
  const BP = (x, F, fs, q) => { let s = 0; for (let i = 0; i < fs.length; i++) { F[i](x, fs[i], q); s += F[i].b; } return s; };
  const S = {
    noise: () => [loop(3.1, R), loop(3.3, R).slice(0, sr * 3.1 | 0)],
    pink: () => { const mk = () => { let a = 0, b = 0, c = 0; return loop(3.7, () => { const w = R(); a = .99765 * a + w * .099; b = .963 * b + w * .2965; c = .57 * c + w * 1.0527; return (a + b + c + w * .1848) * .16; }, .3); }; return [mk(), mk()]; },
    /** Lastik ciyaklaması: yapış-kay osilasyonu, titreşen kısmi tonlar + kauçuk gürültüsü */
    squeal: () => { const P = [0, 0, 0], F = svf(), F2 = svf(), w = [lpn(.0012), lpn(.0009), lpn(.004)]; return norm(loop(2.6, t => { const j = w[0](R()) * 1.6, k = w[1](R()) * 1.8, am = 1 + w[2](R()) * 5, f0 = 742 * (1 + j * .5); P[0] += f0 / sr; P[1] += f0 * 1.334 * (1 + k * .3) / sr; P[2] += f0 * 2.02 / sr; const s = Math.sin(TAU * P[0] + .9 * Math.sin(TAU * P[0])) * .8 + Math.sin(TAU * P[1]) * .45 + Math.sin(TAU * P[2]) * .3; F(R(), 1150, 2); F2(R(), 420, 1.2); return th(s * am * .9) * .55 + F.b * .75 + F2.b * .5; }, .25), .8); },
    /** Kayan lastik uğultusu (ıslak/çakıl) */
    skid: () => { const F = svf(), F2 = svf(), w = lpn(.01); return norm(loop(2.2, () => { const n = R(); F(n, 620, .9); F2(n, 2100, .8); return (F.b + F2.b * .5) * (1 + 4 * w(R())); }), .7); },
    scrape: () => { const F = [0, 0, 0, 0, 0].map(svf), w = lpn(.03), fs = [870, 1630, 2540, 3710, 5200]; let g = 0; return norm(loop(1.9, () => { if (R() > .992) g = 1; g *= .9975; const n = R() * (.45 + g + Math.abs(w(R())) * 3); return th(BP(n, F, fs, 6) * 1.6 + n * .15); }), .8); },
    nitro: () => { const mk = () => { const F = svf(), F2 = svf(), F3 = svf(), w = lpn(.02); return loop(2.3, () => { const n = R(); F(n, 170, 1.1); F2(n, 720, .9); F3(n, 4300, .8); return th((F.b * 2.2 + F2.b * 1.1) * (1 + 3 * w(R()))) + F3.b * .55; }); }; return norm([mk(), mk()], .75); },
    nitroOn: () => { const F = svf(); let p = 0; return norm(gen(.9, t => { F(R(), 900 + 6000 * (1 - E(t, .09)), 1.3); p += (55 + 90 * E(t, .05)) / sr; return F.b * E(t, .22) * Math.min(1, t / .01) + Math.sin(TAU * p) * E(t, .13) * .9; }), .85); },
    nitroOff: () => { const F = svf(); return norm(gen(.55, t => { F(R(), 5200 * E(t, .16) + 600, 1.5); return F.b * E(t, .13); }), .5); },
    rain: () => { const mk = () => { const F = svf(), D = [svf(), svf()]; let a = 0, b = 0; return loop(3.3, () => { if (R() > .9972) a = .6 + R() * .4; if (R() > .9985) b = 1; a *= .985; b *= .992; F(R(), 5200, .7); D[0](R() * a, 1900, 2); D[1](R() * b, 780, 2.5); return F.b * .22 + D[0].b * .9 + D[1].b * .9; }); }; return norm([mk(), mk()], .6); },
    /** Banket uyarı çizgisi: saniyede ~20 vuruş (playbackRate hızla) */
    rumble: () => { const F = svf(); return norm(loop(1, t => { const u = t * 22 % 1; F(R() * .7 + 1, 150, 1.6); return (F.b * 1.4 + Math.sin(TAU * 78 * t) * .7) * Math.exp(-u * 5) + R() * .06; }, .02), .8); },
    /** Geçen araç: lastik uğultusu + uzak motor */
    traffic: () => { const F = svf(), F2 = svf(), w = lpn(.0008); let p = 0; return norm(loop(3, () => { const n = R(); F(n, 920, .8); F2(n, 240, .8); p += 74 / sr; if (p > 1) p -= 1; return (F.b + F2.b * .9) * (1 + 6 * w(R())) + th(Math.sin(TAU * p) * 2 + Math.sin(TAU * 2 * p)) * .10; }), .75); },
    truck: () => { const F = svf(), F2 = svf(); let p = 0; return norm(loop(3, () => { const n = R(); F(n, 520, .7); p += 31 / sr; const u = p % 1, k = Math.exp(-u * 6); F2(k * (1 + n * .5), 130, 1.3); return F.b * .45 + F2.l * 1.1 + Math.sin(TAU * p * 6) * .06; }), .8); },
    /** Metrobüs: dizel uğultu + turbo + klima */
    metrobus: () => { const F = svf(), F2 = svf(); let p = 0; return norm(loop(3, t => { const n = R(); F(n, 780, .7); p += 36 / sr; const u = p * 3 % 1; F2(Math.exp(-u * 5) * (1 + n * .4), 145, 1.6); return F.b * .5 + F2.l * .9 + Math.sin(TAU * 1240 * t) * .035 + Math.sin(TAU * p * 12) * .07; }), .8); },
    whoosh: () => { const F = svf(), F2 = svf(); return norm(gen(.62, t => { const u = t / .62, e = Math.exp(-(((u - .36) / .17) ** 2)); F(R(), 420 + 1500 * e, .9); F2(R(), 130, .9); return (F.b + F2.b * .7) * e; }), .85); },
    /** Alt geçit basıncı */
    whup: () => { const F = svf(), F2 = svf(); return norm(gen(.42, t => { const u = t / .42, e = Math.exp(-(((u - .35) / .16) ** 2)); F(R(), 160 + 260 * e, .8); F2(R(), 1300, .7); return (F.b * 1.6 + F2.b * .4) * e; }), .85); },
    thump: () => { let p = 0; const F = svf(); return norm(gen(.6, t => { p += (46 + 95 * E(t, .025)) / sr; F(R(), 420, .8); return th(Math.sin(TAU * p) * E(t, .11) * 2 + F.l * E(t, .05) * 2.4); }), .95); },
    crunch: () => { const F = [0, 0, 0, 0, 0, 0].map(svf), fs = [310, 640, 1120, 1870, 2950, 4300]; let g = 1; return norm(gen(.85, t => { if (R() > .9965 - .004 * E(t, .1)) g = .5 + .6 * E(t, .2); g *= .9972; const n = R() * g; return th((BP(n, F, fs, 4) * 1.4 + n * .5) * 1.8) * E(t, .2); }), .9); },
    crunch2: () => { const M = [233, 417, 683, 1091, 1733, 2417], F = svf(); return norm(gen(.7, t => { let s = 0; for (let i = 0; i < 6; i++) s += Math.sin(TAU * M[i] * (1 - .05 * t) * t + i) * E(t, .16 / (1 + i * .4)); F(R(), 1500, .7); return th(s * .5 + F.b * 2 * E(t, .045)); }), .85); },
    glass: () => { const V = []; for (let i = 0; i < 46; i++) V.push([Math.abs(R()) ** 1.7 * .8, 2600 + Math.abs(R()) * 7200, .008 + Math.abs(R()) * .045, Math.abs(R())]); const F = svf(); return norm(gen(1.25, t => { let s = 0; for (const v of V) if (t > v[0]) { const q = t - v[0]; if (q < v[2] * 7) s += Math.sin(TAU * v[1] * q) * E(q, v[2]) * v[3]; } F(R(), 5200, .8); return s * .4 + F.h * E(t, .05) * .9; }), .7); },
    debris: () => { const V = []; for (let i = 0; i < 16; i++) V.push([.05 + Math.abs(R()) * .9, 500 + Math.abs(R()) * 2300, .01 + Math.abs(R()) * .03]); return norm(gen(1.3, t => { let s = 0; for (const v of V) if (t > v[0]) { const q = t - v[0]; if (q < .2) s += (Math.sin(TAU * v[1] * q) + R() * .5) * E(q, v[2]) * (1 - v[0] * .6); } return s * .5; }), .5); },
    clunk: () => { const F = svf(); return norm(gen(.13, t => { F(R(), 1400, 1.4); return Math.sin(TAU * 165 * t) * E(t, .018) + F.b * E(t, .009) * 1.4 + (t > .035 ? Math.sin(TAU * 260 * t) * E(t - .035, .012) * .6 : 0); }), .7); },
    land: () => { let p = 0; const F = svf(); return norm(gen(.5, t => { p += (52 + 40 * E(t, .03)) / sr; F(R(), 700, .8); return Math.sin(TAU * p) * E(t, .1) + F.b * E(t, .06) + Math.sin(TAU * 880 * t) * .1 * E(t, .03); }), .9); },
    ...Object.fromEntries([0, 1, 2].map(k => ['gull' + k, () => { reseed(501 + k * 37); const n = [4, 2, 6][k], len = [.36, .62, .2][k], ga = [.42, .8, .24][k], F = svf(), F2 = svf(); let p = 0; return norm(gen(n * ga + .4, t => { const i = Math.min(n - 1, t / ga | 0), u = (t - i * ga) / len; if (u >= 1) return 0; const f = (900 + 90 * k) * (1 + .5 * Math.sin(Math.PI * Math.min(1, u * 1.5)) - .28 * u) * (1 + .02 * Math.sin(TAU * 31 * t)); p += f / sr; const x = th((Math.sin(TAU * p) + .8 * Math.sin(2 * TAU * p) + .6 * Math.sin(3 * TAU * p) + .3 * R()) * 1.2); F(x, 1950, 2.2); F2(x, 3300, 2.5); return (F.b + F2.b * .7) * Math.sin(Math.PI * u) ** .6 * (1 - i / n * .45); }), .7); }])),
    ferry: () => { const F = svf(); let a = 0, b = 0, c = 0; return norm(gen(4.6, t => { const e = Math.min(1, t / .25) * (t > 3.2 ? Math.max(0, 1 - (t - 3.2) / 1.3) : 1), j = 1 - .03 * E(t, .2); a += 98 * j / sr; b += 123.5 * j / sr; c += 196.8 * j / sr; F(th((saw(a % 1, .003) + saw(b % 1, .003) * .8 + saw(c % 1, .005) * .4) * 1.2) + R() * .1, 620, 1); return F.l * e * e; }), .8); },
    ...Object.fromEntries([['hornA', 392, 494], ['hornB', 466, 587], ['hornT', 185, 233]].map(([k, a, b]) => [k, () => { const F = svf(), F2 = svf(), n = Math.round(a * .8), A = n / .8, B = Math.round(b * .8) / .8; let p = 0, q = 0; return norm(loop(.8, () => { p += A / sr; q += B / sr; p %= 1; q %= 1; const x = th((saw(p, A / sr) + saw(q, B / sr)) * 1.6); F(x, a * 5, 1.4); F2(x, 260, .7); return F.b * .7 + F2.h * .4; }, .01), .75); }])),
    shutter: () => { const F = svf(), K = [[0, 1], [.052, .8], [.07, .5]]; return norm(gen(.4, t => { let s = 0; F(R(), 3600, 1.1); for (const [a, g] of K) if (t >= a) s += (F.b * 1.6 + Math.sin(TAU * 1900 * t) * .5) * E(t - a, .006) * g; if (t > .08 && t < .26) s += Math.sin(TAU * (520 + 900 * t) * t) * .10 + F.b * .12; return s; }), .85); },
    beepLo: () => gen(.34, t => th((Math.sin(TAU * 523.25 * t) + .3 * Math.sin(TAU * 1046.5 * t) + .15 * Math.sin(TAU * 1569.75 * t)) * 1.3) * E(Math.max(0, t - .16), .05) * Math.min(1, t / .002) * .6),
    beepHi: () => gen(.95, t => th((Math.sin(TAU * 1046.5 * t) + .4 * Math.sin(TAU * 1568 * t) + .25 * Math.sin(TAU * 2093 * t)) * 1.2) * E(Math.max(0, t - .45), .12) * Math.min(1, t / .002) * .6),
    uiMove: () => norm(gen(.07, t => Math.sin(TAU * (1450 - 5200 * t) * t) * E(t, .012) + R() * .25 * E(t, .002)), .4),
    uiOk: () => { const F = svf(); return norm(gen(.32, t => { F(R(), 2600, 1); return Math.sin(TAU * 620 * t + 2 * E(t, .03) * Math.sin(TAU * 1240 * t)) * E(t, .05) + (t > .06 ? Math.sin(TAU * 930 * (t - .06)) * E(t - .06, .08) * .9 : 0) + F.b * E(t, .01); }), .5); },
    uiBack: () => norm(gen(.22, t => Math.sin(TAU * (540 - 900 * t) * t) * E(t, .05) + R() * .2 * E(t, .003)), .45),
    uiErr: () => norm(gen(.32, t => th(Math.sin(TAU * 146 * t) * 3 + Math.sin(TAU * 155 * t) * 2) * (t < .1 || t > .15 ? 1 : 0) * E(t, .3)), .4),
    uiTab: () => { const F = svf(); return norm(gen(.2, t => { F(R(), 700 + 16000 * t, 2); return F.b * Math.sin(Math.PI * Math.min(1, t / .2)); }), .35); },
    uiBuy: () => norm(gen(.7, t => { let s = 0;[0, .07, .14].forEach((a, i) => { if (t > a) s += Math.sin(TAU * [1318, 1760, 2637][i] * (t - a)) * E(t - a, .12); }); return s + R() * E(t, .01); }), .5),
    /** Hava tabancası + metal: parça takma */
    uiWrench: () => { const F = svf(), F2 = svf(); return norm(gen(.75, t => { const u = t * 27 % 1, e = t < .45 ? 1 : E(t - .45, .03); F(R(), 2400, 1.6); F2(R(), 5200, .8); return (F.b * Math.exp(-u * 7) * 1.6 + F2.b * .35 + Math.sin(TAU * 410 * t) * Math.exp(-u * 9) * .5) * e; }), .5); },
    check: () => norm(gen(.6, t => Math.sin(TAU * 988 * t) * E(t, .07) + (t > .09 ? Math.sin(TAU * 1480 * (t - .09)) * E(t - .09, .16) : 0)), .5),
    score: () => norm(gen(.25, t => Math.sin(TAU * 1760 * t + E(t, .02) * Math.sin(TAU * 3520 * t)) * E(t, .05)), .35),
    win: () => { const N = [[0, 62], [.13, 66], [.26, 69], [.39, 74], [.39, 78], [.39, 81], [.39, 50]], o = buf(2.4), o2 = buf(2.4); reseed(9); for (const [a, m] of N) { const v = G.ssaw(m, m === 74 || m > 76 || m < 60 ? 1.4 : .16, { rl: .5, tl: 1.1 }), s = a * sr | 0; for (let i = 0; i < v[0].length && s + i < o.length; i++) { o[s + i] += v[0][i]; o2[s + i] += v[1][i]; } } return norm([o, o2], .75); },
    lose: () => { const N = [[0, 62], [.22, 60], [.44, 57], [.44, 53], [.44, 38]], o = buf(2.2), o2 = buf(2.2); reseed(10); for (const [a, m] of N) { const v = G.ssaw(m, a > .4 ? 1.1 : .2, { rl: .5, tl: .8, fc: 2400 }), s = a * sr | 0; for (let i = 0; i < v[0].length && s + i < o.length; i++) { o[s + i] += v[0][i]; o2[s + i] += v[1][i]; } } return norm([o, o2], .65); },
    // — polis —
    /** Siren: frekans eğrisi tam sayı periyoda ölçeklenir, döngü dikişsiz; korna sürücüsü tınısı */
    ...(() => {
      const siren = (d, fr) => { const n = sr * d | 0, a = new Float32Array(n); let sum = 0; for (let i = 0; i < n; i++) sum += fr(i / sr) / sr; const k = Math.round(sum) / sum, F = svf(), F2 = svf(), F3 = svf(); for (let q = 0; q < 2; q++) { let p = 0; for (let i = 0; i < n; i++) { const df = fr(i / sr) * k / sr; p += df; p %= 1; const x = th((saw(p, df) + .55 * Math.sin(TAU * p)) * 1.8); F(x, 1050, 1.1); F2(x, 2350, 1.6); F3(x, 380, .7); a[i] = th((F.b * .9 + F2.b * .55 - F3.l * .25) * 1.4); } } return norm(a, .8); };
      return {
        sirWail: () => siren(4.4, t => { const u = t / 4.4, w = u < .42 ? (u / .42) ** .8 : 1 - ((u - .42) / .58) ** .75; return 560 * (1360 / 560) ** w; }),
        sirYelp: () => siren(1.36, t => { const u = t * 4 / 1.36 % 1, w = u < .45 ? u / .45 : 1 - (u - .45) / .55; return 620 * (1420 / 620) ** w; }),
        sirHilo: () => siren(2.2, t => { const u = t / 1.1 % 2 % 1 < .5 ? 0 : 1, e = Math.min(1, (t / 1.1 % .5) * 22); return u ? 455 + (610 - 455) * (1 - e) * 0 + 155 * e : 610 - 155 * e; })
      };
    })(),
    /** Telsiz: mandal sesi, bant sınırlı anlaşılmaz konuşma heceleri, kapanış cızırtısı */
    ...Object.fromEntries([0, 1, 2].map(v => ['telsiz' + v, () => {
      reseed(4100 + v * 37); const d = [1.15, .85, 1.5][v], F = svf(), F2 = svf(), F3 = svf(), H = svf(), syl = []; let t0 = .12; while (t0 < d - .22) { const l = .06 + Math.abs(R()) * .11; syl.push([t0, l, 380 + Math.abs(R()) * 420, 1100 + Math.abs(R()) * 1300, 108 + R() * 16]); t0 += l + (R() > .55 ? .1 : .018); } let p = 0, j = 0;
      return norm(gen(d, t => { while (j < syl.length - 1 && t > syl[j + 1][0]) j++; const q = syl[j], u = (t - q[0]) / q[1], e = u > 0 && u < 1 ? Math.sin(Math.PI * u) ** .5 : 0; p += (q[4] + 14 * Math.sin(t * 9)) / sr; p %= 1; const n = R(), x = (saw(p, .003) + n * .25) * e; F(x, q[2], 3); F2(x, q[3], 4); const click = t < .02 ? Math.sin(TAU * 1500 * t) * .7 : 0, sq = t < .1 || t > d - .13 ? n * .5 : n * .05; F3((F.b + F2.b * .8) * 2.4 + sq + click, 1500, .8); H(th(F3.b * 2.4), 420, .7); return H.h; }), .6);
    }])),
    /** Gök gürültüsü: çatırtı + uzun yuvarlanma */
    gok: () => { reseed(77); const mk = () => { const F = svf(), F2 = svf(), w = lpn(.0006), w2 = lpn(.01), P = [0, .35 + R() * .1, .9 + R() * .2, 1.6 + R() * .3, 2.5 + R() * .4]; return gen(5.6, t => { let e = 0; for (let i = 0; i < 5; i++) if (t > P[i]) e += [1, .8, .7, .5, .35][i] * Math.min(1, (t - P[i]) / .05) * E(t - P[i], .55 + i * .12); const n = R(); F(n, 70 + 260 * E(t, .5), .7); F2(n, 1400 * E(t, .22) + 200, .8); return th(F.l * e * (1.6 + 26 * Math.abs(w(R()))) + F2.b * E(t, .16) * (.7 + 3 * Math.abs(w2(R())))); }); }; return norm([mk(), mk()], .9); },
    /** Takip müziği: 150 vuruş/dk, 8 ölçü, iki eşzamanlı katman (A: davul + bas, B: gerilim) */
    ...(() => {
      const bpm = 150, st = 60 / bpm / 4, bars = 8, N = Math.round(bars * 16 * st * sr), C = {}, hit = (o, k, mk, step, g, pan = 0) => { const v = C[k] ||= mk(), a = Array.isArray(v) ? v : [v, v], at = Math.round(step * st * sr), gl = g * Math.cos((pan + 1) * Math.PI / 4) * 1.414, gr = g * Math.sin((pan + 1) * Math.PI / 4) * 1.414; for (let i = 0; i < a[0].length; i++) { const j = (at + i) % N; o[0][j] += a[0][i] * gl; o[1][j] += a[1][i] * gr; } }, RT = [38, 38, 34, 36, 38, 38, 41, 33], fin = (o, g) => norm(o.map(c => c.map(x => th(x * g))), .85);
      return {
        takipA: () => { reseed(501); const o = [new Float32Array(N), new Float32Array(N)]; for (let b = 0; b < bars; b++) { const z = b * 16, r = RT[b]; for (const i of [0, 4, 8, 12]) hit(o, 'k', () => G.kick(0, .3, { f: 48, sw: 170, tl: .12 }), z + i, .85); for (const i of b % 4 === 3 ? [4, 12, 14, 15] : [4, 12]) hit(o, 's', () => G.snare(0, .3, { f: 200 }), z + i, .62); for (let i = 0; i < 16; i++) { if (i % 2 === 0) hit(o, 'h', () => G.hat(0, .1), z + i, i % 4 === 2 ? .30 : .15, .25); if (i % 4 !== 0) hit(o, 'b' + r + (i % 8 === 7), () => G.ebass(r + (i % 8 === 7 ? 12 : 0), st * .92, { hi: 1500 }), z + i, .46); hit(o, 'sh', () => G.shaker(), z + i, .10, -.35); } hit(o, 'sub' + r, () => G.sub(r - 12 < 24 ? r : r - 12, st * 15), z, .34); if (b % 4 === 0) hit(o, 'cr', () => G.crash(0, 0, { tl: .8 }), z, .30); } return fin(o, .9); },
        takipB: () => { reseed(502); const o = [new Float32Array(N), new Float32Array(N)], A = [0, 7, 12, 7, 15, 12, 7, 14]; for (let b = 0; b < bars; b++) { const z = b * 16, r = RT[b] + 24; for (let i = 0; i < 16; i++) { const m = r + A[(i + (b & 1) * 3) % 8]; hit(o, 'p' + m, () => G.pluck(m, st, { tl: .10 }), z + i, i % 4 === 0 ? .36 : .24, i & 1 ? .4 : -.4); } hit(o, 'st' + r, () => G.ssaw(r, st * 3, { ch: [r, r + 3, r + 7], fc: 2600, rl: .2, tl: .5 }), z, .42); hit(o, 'st' + r, null, z + 6, .34); hit(o, 'st' + r, null, z + 11, .30); for (const i of [2, 5, 10, 13]) hit(o, 't' + i % 2, () => G.tom(i % 2 ? 41 : 45), z + i, .34, i % 2 ? .5 : -.5); if (b === 7) hit(o, 'ri', () => G.riser(0, st * 16), z, .5); } return fin(o, .9); }
      };
    })(),
    /** Uzak şehir uğultusu */
    city: () => { const mk = () => { const F = svf(), F2 = svf(), w = lpn(.0003); return loop(5.3, () => { const n = R(); F(n, 145, .7); F2(n, 520, .6); return (F.b + F2.b * .25) * (1 + 9 * w(R())); }, .5); }; return norm([mk(), mk()], .6); },
    /** Tünel darbe yanıtı */
    ir: () => { const mk = k => { const F = lpn(.32); return gen(2.4, t => { let e = E(t, .62); const x = R(); return (t < .004 ? 0 : 1) * (F(x) * .8 + x * .25 * E(t, .2)) * e * (1 + (Math.sin(TAU * (9 + k) * t) > .9 ? .8 * E(t, .3) : 0)); }); }; const o = [mk(0), mk(2)]; for (const c of o) { let s = 0; for (const v of c) s += v * v; s = 1 / Math.sqrt(s); for (let i = 0; i < c.length; i++) c[i] *= s; } return o; },
  };
  return { G, S, R, reseed, svf, hz, sr };
}

// ───────────────────────────── MÜZİK ─────────────────────────────
// Parçalar vuruş vuruş, ayrı iş parçacığında hesaplanır; ana iş parçacığı yalnızca hazır tamponları ileri tarihli çalar.
// Veri yolları: 0 davul 1 bas 2 sentez 3 gitar 4 solo 5 efekt
export function musicCore(sr, kit) {
  const { G, R, reseed, svf } = kit;
  /** 16'lık kalıp: 'x' tam, 'o' orta, '.' boş, rakam = şiddet/9 */
  const pat = (s, f) => { let i = 0; for (const c of s) { if (c === ' ') continue; if (c !== '.' && c !== '-') f(i, c === 'x' ? 1 : c === 'o' ? .55 : +c / 9); i++; } };
  /** 'adım:nota:süre' ezgi satırı */
  const mel = (s, f) => { for (const w of s.trim().split(/\s+/)) { const [a, n, d] = w.split(':'); f(+a, +n, +d); } };
  const TR = [];
  TR.push({
    title: 'Gece Vardiyası', artist: 'Mecidiye Kolektif', genre: 'Drum & Bass', bpm: 174, bars: 112, gain: .85, air: .15, dly: [3, .38],
    bus: { 1: { sc: .6, g: .74 }, 2: { sc: .5, dl: .22, rv: .3, fc: b => b < 16 ? 500 + 380 * b : b < 48 ? 7000 : b < 64 ? 900 + (b - 48) ** 2 * 45 : b < 72 ? 1500 + (b - 64) * 1300 : b < 104 ? 9000 : 9000 * .72 ** (b - 104) + 300 }, 4: { sc: .3, dl: .35, rv: .3 }, 5: { rv: .35 }, 0: { rv: .04, fc: b => b < 8 ? 600 + b * 250 : 20000 } },
    make(A) {
      const CH = [[53, 60, 63, 68, 72], [49, 56, 60, 65, 68], [44, 56, 60, 63, 67], [51, 55, 58, 63, 70]], RT = [29, 25, 32, 27];
      const drums = (b, v, fill) => {
        pat(v ? 'x.x.......x.....' : 'x.........x.....', (i, g) => A(b, i, 0, 'kick', 0, g, .3, { f: 52, sw: 170, tl: .10, dr: 1.6 })); pat(fill ? '....x..o....xoxx' : '....x.......x...', (i, g) => A(b, i, 0, 'snare', 0, g * .95, .3, { f: 205, tn: .11 }));
        if (v) pat('.......4.4.....5', (i, g) => A(b, i, 0, 'ghost', 0, g, .1)); pat(v ? 'x.6.x.6.x.6.x.6.' : '..x...x...x...x.', (i, g) => A(b, i, 0, 'hat', 0, g * .42, .1, {}, .22)); pat('.3.3.3.3.3.3.3.3', (i, g) => A(b, i + .12, 0, 'shaker', 0, g * .8, .1, {}, -.3)); if (v) pat('x...x...x...x...', (i, g) => A(b, i, 0, 'ride', 0, g * .3, .7, {}, .35));
      };
      const bass = (b, v) => { const i = (b >> 2) % 4, r = RT[i], q = b % 4, t3 = i ? 4 : 3, t7 = i === 1 || i === 2 ? 11 : 10; A(b, 0, 1, 'sub', r, .62, 7); A(b, 0, 1, 'reese', r + 12, .5, 6, { lo: 180, hi: 1500, wob: q === 1 ? 5.8 : 0, env: .5 });
        if (q < 3) { A(b, 7, 1, 'growl', r + 12, .42, 2, { wob: 11.6 }); A(b, 9, 1, 'reese', r + 24, .4, 1, { hi: 3000, env: .06 }); A(b, 10, 1, 'sub', r, .6, 5); A(b, 10, 1, v ? 'growl' : 'reese', r + 12, .5, 5, v ? { wob: 5.8, rt: 3 } : { hi: 2200, wob: 11.6 }); } else { A(b, 6, 1, 'growl', r + 12 + t3, .45, 3, { wob: 23.2 }); A(b, 10, 1, 'sub', r + t3, .6, 3); A(b, 10, 1, 'growl', r + 12 + t3, .5, 3, { wob: 11.6, rt: 3 }); A(b, 13, 1, 'growl', r + t7, .5, 3, { wob: 23.2, rt: 1 }); } };
      for (let b = 0; b < 112; b++) {
        const c = CH[(b >> 2) % 4], drop1 = b >= 16 && b < 48, brk = b >= 48 && b < 64, bld = b >= 8 && b < 16 || b >= 64 && b < 72, drop2 = b >= 72 && b < 104;
        if (b % 4 === 0) A(b, 0, 2, 'pad', 0, drop1 || drop2 ? .34 : .62, 62, { ch: c, fc: 2600 });
        if (b < 8 && b > 1) { pat('x.........x.....', (i, g) => A(b, i, 0, 'kick', 0, g * .7, .3, { f: 52, tl: .1 })); pat('....x..4....x...', (i, g) => A(b, i, 0, 'snare', 0, g * .7, .3, { f: 205 })); pat('x.x.x.x.x.x.x.x.', (i, g) => A(b, i, 0, 'hat', 0, g * .3, .1)); }
        if (!drop1 && !drop2 || b >= 88) pat('x..x..x..x..x.x.', (i, g) => A(b, i, 2, 'pluck', c[1 + (i * 2 + b) % 4] + 12, g * .42, 1, { tl: .12 }, i % 4 ? .35 : -.35));
        if (bld) { const u = b % 8; pat(u < 4 ? 'x...x...x...x...' : u < 6 ? 'x.x.x.x.x.x.x.x.' : u < 7 ? 'xxxxxxxxxxxxxxxx' : 'xxxxxxxx........', (i, g) => A(b, i, 0, 'snare', 0, g * (.3 + u * .07), .2, { f: 205 + u * 12, tn: .07 })); if (u === 0) A(b, 0, 5, 'riser', 0, .55, 120); }
        if (drop1 || drop2) { drums(b, drop2 || b >= 32, b % 8 === 7); bass(b, drop2 || b >= 32); if (b % 16 === 0 || b === 32) { A(b, 0, 5, 'boom', 0, .8, 20); A(b, 0, 5, 'crash', 0, .5, 40); } if (b % 16 === 15) A(b, 8, 5, 'rev', 0, .45, 8); }
        if (brk && b >= 56) pat('x.......x.......', (i, g) => A(b, i, 0, 'kick', 0, g * .6, .3, { f: 50, tl: .12 })); if (b === 48 || b === 104) { A(b, 0, 5, 'down', 0, .5, 60); A(b, 0, 5, 'boom', 0, .7, 20); }
        if (brk || drop2 && b >= 80) { const M = ['0:72:6 6:75:2 8:77:6 14:75:2', '0:72:4 4:68:4 8:67:8', '0:72:6 6:75:2 8:79:6 14:77:2', '0:75:4 4:77:2 6:75:2 8:70:8', '0:80:6 6:79:2 8:77:4 12:75:4', '0:72:12 12:70:2 14:68:2', '0:70:6 6:72:2 8:75:4 12:77:4', '0:79:8 8:77:4 12:75:4']; mel(M[b % 8], (a, n, d) => A(b, a, 4, 'lead', n, brk ? .33 : .36, d, { hi: brk ? 1500 : 5200 })); }
        if (b >= 104) { if (b < 110) drums(b, 0, 0); }
      }
    }
  }, {
    title: 'Asfalt Yanıyor', artist: 'Refüj', genre: 'Breakbeat / Nu-metal', bpm: 136, bars: 92, gain: .84, air: .1, dly: [3, .3],
    bus: { 0: { rv: .06, drv: 1.5 }, 1: { sc: .4, g: .66 }, 2: { sc: .3, dl: .25, rv: .2, fc: b => b < 8 ? 700 + b * 500 : 8000 }, 3: { sc: .12, rv: .07, amp: 1, fc: b => b < 4 ? 900 + b * 900 : 20000 }, 4: { dl: .3, rv: .22, sc: .2 }, 5: { rv: .3 } },
    make(A) {
      // drop-D: güç akorları; m = avuç içi susturma
      const riffA = ['0:38:2 3:38m:1 4:38m:1 6:41:2 9:38m:1 10:38m:1 11:43:1 12:44:2 14:43:2', '0:38:2 3:38m:1 4:38m:1 6:41:2 9:38m:1 10:38m:1 11:36:1 12:41:2 14:36:2'], riffB = ['0:38:7 7:38m:1 8:41:7 15:41m:1', '0:36:7 7:36m:1 8:43:4 12:44:2 14:43:2', '0:38:7 7:38m:1 8:46:7 15:46m:1', '0:45:7 7:45m:1 8:44:4 12:43:2 14:41:2'];
      const gt = (b, s, v = 1) => { for (const w of s.split(' ')) { const [a, n, d] = w.split(':'), m = n.endsWith('m'), N = parseInt(n); for (const q of [0, 1]) A(b, +a, 3, 'gtr', N, v * (m ? .85 : 1), +d, { mute: m, v: q }, q ? .95 : -.95); A(b, +a, 1, 'ebass', N - 12, .5 * v, +d, { hi: 1300, env: .2, q: 1.2 }); A(b, +a, 1, 'sub', N - 12, .34 * v, +d); } };
      const drums = (b, k) => {
        const F = b % 8 === 7; pat(['x..x......x.....', 'x.x....x..x..x..', 'x.......x.x.....'][k], (i, g) => A(b, i, 0, 'kick', 0, g, .3, { f: 54, sw: 190, tl: .11, dr: 1.7 })); pat(F ? '....x..4..x.xxxx' : k === 1 ? '....x..4.4..x..4' : '....x....4..x...', (i, g) => A(b, i, 0, g < .5 ? 'ghost' : 'snare', 0, g, .3, g < .5 ? {} : { f: 178, tn: .16 }));
        pat(k === 2 ? 'x...x...x...x...' : 'x.6.x.6.x.6.x.6.', (i, g) => A(b, i, 0, 'hat', 0, g * .5, .2, k === 2 ? { tl: .11 } : i % 8 === 6 ? { tl: .09 } : {}, .2)); if (k === 1) pat('.4.4.4.4.4.4.4.4', (i, g) => A(b, i + .1, 0, 'shaker', 0, g, .1, {}, -.35)); if (F) pat('........x.o.....', (i, g) => A(b, i, 0, 'tom', 45 - i / 2, g, .4, {}, -.3)); };
      for (let b = 0; b < 92; b++) {
        const intro = b < 8, v1 = b >= 8 && b < 24, c1 = b >= 24 && b < 40, brk = b >= 40 && b < 52, bld = b >= 52 && b < 56, c2 = b >= 56 && b < 88, out = b >= 88;
        if (intro) { gt(b, riffA[b % 2], b < 4 ? .6 : .9); if (b >= 4) pat('x...x...x...x...', (i, g) => A(b, i, 0, 'hat', 0, g * .5, .2, { tl: .1 })); if (b === 7) { pat('........xxxxxxxx', (i, g) => A(b, i, 0, 'snare', 0, g * (.4 + i * .035), .2, { f: 178 })); A(b, 8, 5, 'rev', 0, .5, 8); } }
        if (v1) { drums(b, 1); if (b >= 16) gt(b, riffA[b % 2], .8); else { const r = [38, 38, 41, 36][(b >> 1) % 4]; pat('x..x..x.x..x..x.', (i, g) => A(b, i, 1, 'acid', r - 12 + (i === 8 ? 12 : 0), g * .7, 1.6, { hi: 900 + (b - 8) * 260 })); A(b, 0, 1, 'sub', r - 12, .5, 14); } if (b % 4 === 3) pat('x.x.x...', (i, g) => A(b, i + 8, 4, 'lead', [74, 77, 80][i / 2], g * .3, 1.6)); }
        if (c1 || c2) { const alt = c2 && b >= 72; drums(b, alt ? 1 : 2); gt(b, alt && b < 80 ? riffA[b % 2] : riffB[b % 4]); if (b % 8 === 0) { A(b, 0, 5, 'crash', 0, .6, 40); if (b % 16 === 8) A(b, 0, 5, 'boom', 0, .7, 20); }
          const H = ['0:74:3 3:77:3 6:81:2 8:80:4 12:77:4', '0:79:3 3:77:3 6:74:2 8:72:4 12:69:4', '0:74:3 3:77:3 6:81:2 8:82:6 14:81:2', '0:81:4 4:80:4 8:79:4 12:77:2 14:74:2']; if (!alt || b >= 80) mel(H[b % 4], (a, n, d) => { A(b, a, 4, 'lead', n, .34, d * .92, { hi: 5500 }); if (c2) A(b, a, 4, 'lead', n - 12, .2, d * .92, { hi: 3000 }, .3); });
          A(b, 0, 2, 'pad', 0, .26, 14, { ch: [[50, 57, 62, 65], [48, 55, 60, 67], [50, 58, 62, 65], [57, 61, 64, 69]][b % 4], fc: 3500, at: .05 }); }
        if (brk) { const r = [50, 46, 41, 48][(b >> 1) % 4]; pat('x..x..x...x..x..', (i, g) => A(b, i, 2, 'pluck', r + [0, 7, 12, r === 50 ? 15 : 16][(i + b) % 4] + 12, g * .5, 2, { tl: .22, hi: 3200 }, i % 2 ? .4 : -.4)); if (b % 2 === 0) A(b, 0, 2, 'pad', 0, .55, 30, { ch: [r, r + 7, r + 12, r + (r === 50 ? 15 : 16)], fc: 1800 }); if (b >= 44) { pat('x.....x...x.....', (i, g) => A(b, i, 0, 'kick', 0, g * .8, .3)); pat('....x.......x...', (i, g) => A(b, i, 0, 'clap', 0, g * .6, .3)); } if (b === 40) A(b, 0, 5, 'down', 0, .5, 40); }
        if (bld) { const u = b - 52; pat(u < 2 ? 'x...x...x...x...' : u < 3 ? 'x.x.x.x.x.x.x.x.' : 'xxxxxxxxxxxx....', (i, g) => A(b, i, 0, 'snare', 0, g * (.45 + u * .12), .2, { f: 178 + u * 14 })); pat('xxxxxxxxxxxxxxxx', (i, g) => u < 3 && A(b, i, 3, 'gtr', 38, .3 + u * .15, 1, { mute: true, v: i & 1 }, i & 1 ? .9 : -.9)); if (!u) A(b, 0, 5, 'riser', 0, .6, 60); }
        if (out) { if (b < 91) gt(b, riffA[b % 2], .9); else { gt(b, '0:38:16'); A(b, 0, 5, 'crash', 0, .6, 40); A(b, 0, 0, 'kick', 0, 1, .3); } if (b < 91) drums(b, 0); }
      }
    }
  }, {
    title: 'Neon Boğaz', artist: 'Köprü Trafiği', genre: 'Electro House', bpm: 128, bars: 88, gain: .95, air: .9, dly: [3, .42],
    bus: { 0: { rv: .03, g: .72 }, 1: { sc: .85, g: .72, fc: b => b >= 40 && b < 56 ? 400 : 20000 }, 2: { sc: .8, dl: .2, rv: .28, fc: b => b < 8 ? 350 * 1.35 ** b : b < 16 ? 4000 : b < 40 ? 10000 : b < 56 ? 500 * 1.21 ** (b - 40) : b < 80 ? 12000 : 12000 * .68 ** (b - 80) + 200 }, 4: { sc: .45, dl: .35, rv: .3 }, 5: { rv: .35 } },
    make(A) {
      const CH = [[55, 62, 67, 70, 74], [51, 58, 63, 67, 70], [46, 58, 62, 65, 70], [53, 57, 60, 65, 72]], RT = [31, 27, 34, 29];
      for (let b = 0; b < 88; b++) {
        const c = CH[(b >> 1) % 4], r = RT[(b >> 1) % 4], intro = b < 16, d1 = b >= 16 && b < 40, brk = b >= 40 && b < 56, d2 = b >= 56 && b < 80, out = b >= 80;
        const kick = b >= 4 && b < 15 || d1 && b < 39 || b >= 48 && b < 54 && 0 || d2 || out && b < 86; if (kick) pat(d1 && b % 8 === 7 ? 'x...x...x...x.x.' : 'x...x...x...x...', (i, g) => A(b, i, 0, 'kick', 0, g, .4, { f: 46, sw: 165, tl: .17, dr: 1.4 }));
        if (b >= 8 && b < 15 || d1 || d2 || out) { pat('....x.......x...', (i, g) => { A(b, i, 0, 'clap', 0, g * .75, .3); if (d1 || d2) A(b, i, 0, 'snare', 0, g * .35, .3, { f: 210 }); }); pat('..x...x...x...x.', (i, g) => A(b, i, 0, 'hat', 0, g * .5, .3, { tl: .075 }, .12)); pat('x.43x.43x.43x.43', (i, g) => A(b, i, 0, 'hat', 0, g * .28, .1, {}, -.25)); }
        if (d1 || d2) { // atışmalı elektro bas
          pat(b % 2 ? '..x.x.xx..x.x.x.' : '..xx..x.x.xx..x.', (i, g) => { const hi = (i * 7 + b * 3) % 5 === 0 ? 12 : 0; A(b, i, 1, 'ebass', r + 12 + hi, g * .62, 1, { hi: d2 ? 4200 : 2800, env: .07, q: 3 }); }); pat('..x...x...x...x.', (i, g) => A(b, i, 1, 'sub', r, g * .55, 2));
          if (b % 4 === 3) { A(b, 8, 1, 'growl', r + 12, .55, 4, { wob: 8.5, rt: 3 }); A(b, 12, 1, 'growl', r + 19, .55, 4, { wob: 17, rt: 2 }); }
          pat(d2 ? 'x..x..x..x..x.x.' : 'x..x..x.........', (i, g) => A(b, i, 2, 'ssaw', 0, g * (d2 ? .62 : .5), 1.7, { ch: c.slice(1).map(n => n + (d2 ? 12 : 0)).concat(c[1]), fc: 11000, rl: .06 })); if (b === 16 || b === 56 || b === 32 || b === 72) { A(b, 0, 5, 'crash', 0, .55, 40); A(b, 0, 5, 'boom', 0, .75, 20); }
        }
        if (!d1 && b < 80 && b % 2 === 0) A(b, 0, 2, 'pad', 0, d2 ? .22 : .5, 30, { ch: c, fc: 5000, at: .1 });
        if (intro || brk || out || b >= 24 && d1) pat('x.xx.x.xx.xx.x.x', (i, g) => A(b, i, d1 ? 4 : 2, 'pluck', c[1 + (i * 3 + b * 5) % 4] + 12, g * .36, 1, { tl: .13, hi: 6000 }, i % 2 ? .4 : -.4));
        if (brk || d2) mel(['0:74:3 3:79:3 6:82:4 10:81:2 12:79:4', '0:77:3 3:79:5 8:74:6 14:72:2', '0:70:3 3:74:3 6:79:4 10:77:2 12:74:4', '0:75:4 4:74:4 8:70:8', '0:74:3 3:77:3 6:82:4 10:84:2 12:82:4', '0:81:3 3:77:5 8:74:8', '0:72:3 3:77:3 6:81:4 10:82:2 12:84:4', '0:81:6 6:79:2 8:77:8'][b % 8], (a, n, d) => A(b, a, 4, 'lead', n, brk ? .34 : .38, d * .95, { hi: brk ? 1800 + (b - 40) * 200 : 5600, sl: a ? 0 : n - 2 }));
        if (b >= 12 && b < 16 || b >= 52 && b < 56) { const u = b % 4; pat(u < 2 ? 'x...x...x...x...' : u < 3 ? 'x.x.x.x.x.x.x.x.' : 'xxxxxxxxxx......', (i, g) => A(b, i, 0, 'snare', 0, g * (.35 + u * .1), .2, { f: 210 + u * 20, tn: .07 })); if (!u) A(b, 0, 5, 'riser', 0, .6, 58); }
        if (b === 40 || b === 80) { A(b, 0, 5, 'down', 0, .55, 50); A(b, 0, 5, 'boom', 0, .7, 20); } if (b === 0) A(b, 0, 5, 'down', 0, .3, 40);
      }
    }
  }, {
    title: 'Hicaz Ekspres', artist: 'Topkapı Garajı', genre: 'Anadolu Bass', bpm: 124, bars: 84, gain: .86, air: .55, dly: [3, .32],
    bus: { 0: { rv: .10, g: .85 }, 1: { sc: .65, g: .6 }, 2: { sc: .5, rv: .3, dl: .12, fc: b => b < 16 ? 1200 + b * 250 : b >= 40 && b < 52 ? 1600 + (b - 40) * 350 : 7000 }, 4: { rv: .24, dl: .16, sc: .15 }, 5: { rv: .35 } },
    make(A) {
      // Re hicaz: D Eb F# G A Bb C
      const saz = ['0:69:2 2:70:1 3:69:1 4:67:2 6:66:2 8:67:1 9:69:1 10:67:1 11:66:1 12:63:2 14:66:2', '0:62:2 2:63:1 3:66:1 4:67:2 6:66:1 7:63:1 8:62:4 12:62:1 13:62:1 14:62:2', '0:69:2 2:70:1 3:72:1 4:74:2 6:72:2 8:70:1 9:72:1 10:70:1 11:69:1 12:67:2 14:69:2', '0:70:1 1:69:1 2:67:1 3:66:1 4:67:1 5:66:1 6:63:1 7:66:1 8:62:4 12:62:1 13:62:1 14:62:2'];
      const hook = ['0:74:3 3:74:1 4:75:2 6:74:2 8:72:2 10:70:2 12:69:4', '0:70:3 3:72:1 4:70:2 6:69:2 8:67:2 10:66:2 12:69:4', '0:69:2 2:70:1 3:72:1 4:70:2 6:69:2 8:67:2 10:69:1 11:67:1 12:66:2 14:63:2', '0:66:2 2:67:1 3:66:1 4:63:2 6:66:2 8:62:6 14:62:1 15:62:1'];
      const taksim = ['0:69:6 6:70:2 8:69:8', '0:67:3 3:66:1 4:67:4 8:69:8', '0:74:6 6:72:2 8:70:4 12:69:4', '0:70:2 2:69:2 4:67:2 6:66:2 8:63:2 10:66:2 12:62:4'];
      const CH = [[50, 57, 62, 66, 69], [51, 58, 63, 67, 70], [50, 57, 62, 66, 69], [48, 55, 60, 63, 67]], RT = [26, 27, 26, 24];
      const dar = (b, v, g0 = 1) => { pat(v ? 'x.......x.......' : 'x.....x.x.......', (i, g) => A(b, i, 0, 'dum', 0, g * .8 * g0, .5)); pat('..x...x.....x...', (i, g) => A(b, i, 0, 'tek', 0, g * .62 * g0, .2, { k: 1 }, .25)); pat(v ? '.34.43.4.43.34.7' : '...3...3.3...3.4', (i, g) => A(b, i + .06, 0, i % 3 ? 'ka' : 'tek', 0, g * .75 * g0, .2, i % 3 ? {} : { k: 1.12 }, -.3)); if (b % 4 === 3) pat('............5678', (i, g) => A(b, i, 0, 'tek', 0, g * .7 * g0, .2, { k: 1.06 }, .1)); pat('x...x...x...x...', (i, g) => A(b, i, 0, 'zil', 0, g * .16 * g0, .3, {}, .5)); };
      const play = (b, s, v, o = {}, tr) => mel(s, (a, n, d) => { const k = tr && d >= 4 ? 1 : 0; if (k) for (let i = 0; i < d; i += .5) A(b, a + i, 4, 'saz', n, v * (.55 + .3 * (i / d)) * (i % 1 ? .7 : 1), 1, { v: i * 2 & 3, st: .1 }, .06); else A(b, a, 4, 'saz', n, v, Math.max(1.6, d), { v: a & 1, ...o }, -.06); });
      for (let b = 0; b < 84; b++) {
        const intro = b < 8, v1 = b >= 8 && b < 16, d1 = b >= 16 && b < 40, brk = b >= 40 && b < 52, d2 = b >= 52 && b < 76, out = b >= 76, c = CH[b % 4], r = RT[b % 4];
        if (intro) { play(b, taksim[b % 4], .6, {}, 1); if (b % 4 === 0) A(b, 0, 2, 'pad', 0, .55, 62, { ch: [38, 50, 57, 62], fc: 1300 }); if (b >= 4) dar(b, 0, .6); if (b === 6) A(b, 0, 5, 'riser', 0, .3, 30); }
        if (v1) { dar(b, 1); play(b, saz[b % 4], .62); A(b, 0, 2, 'pad', 0, .36, 14, { ch: c, fc: 2200, at: .05 }); if (b >= 12) pat('x...x...x...x...', (i, g) => A(b, i, 0, 'kick', 0, g * .9, .4, { f: 47, tl: .16 })); if (b === 12) A(b, 0, 5, 'riser', 0, .5, 60); if (b === 15) pat('xxxxxxxxxxxx....', (i, g) => A(b, i, 0, 'snare', 0, g * (.25 + i * .03), .2)); }
        if (d1 || d2) {
          const h = d2 || b >= 28; dar(b, 1, .8); pat(h ? 'x..x..x...x..x..' : 'x.....x...x.....', (i, g) => A(b, i, 0, 'kick', 0, g, .4, { f: 48, sw: 170, tl: .16, dr: 1.5 })); pat(b % 8 === 7 ? '....x..o..x.x.xx' : '....x.......x...', (i, g) => { A(b, i, 0, 'snare', 0, g * .8, .3, { f: 190 }); A(b, i, 0, 'clap', 0, g * .5, .3); }); pat('x.xxx.xxx.xxx.xx', (i, g) => A(b, i, 0, 'hat', 0, g * (i % 4 ? .22 : .34), .1, {}, .2));
          A(b, 0, 1, 'b808', r, .72, 5); A(b, 6, 1, 'b808', r, .66, 4); A(b, 10, 1, 'b808', b % 4 === 1 ? r - 1 : r, .7, 5, b % 2 ? { sl: r + 12 } : {}); pat(h ? '..x..x..x..x..x.' : '........x..x..x.', (i, g) => A(b, i, 1, 'growl', r + 12 + (i === 14 && r === 26 ? 1 : 0), g * .4, 1.6, { wob: 8.3, rt: b % 2 ? 3 : 2 }));
          play(b, (b >> 2) % 2 && !d2 ? saz[b % 4] : hook[b % 4], .66); if (h) mel(hook[b % 4], (a, n, d) => A(b, a, 4, 'lead', n, .22, d * .9, { hi: 4800, sl: d > 2 ? n - 1 : 0 }, .15)); if (h) pat('x..x..x.', (i, g) => A(b, i, 2, 'ssaw', 0, g * .42, 1.5, { ch: c.slice(1), fc: 7000 }));
          if (b === 16 || b === 28 || b === 52 || b === 64) { A(b, 0, 5, 'crash', 0, .5, 40); A(b, 0, 5, 'boom', 0, .75, 20); } if (b % 12 === 3) A(b, 8, 5, 'rev', 0, .35, 8);
        }
        if (brk) { if (b % 2 === 0) A(b, 0, 2, 'pad', 0, .6, 30, { ch: CH[(b >> 1) % 4], fc: 2600 }); mel(['0:81:7 8:82:3 12:81:4', '0:79:4 4:78:4 8:81:8', '0:86:6 6:84:2 8:82:4 12:81:4', '0:79:3 3:78:3 6:75:2 8:74:8'][b % 4], (a, n, d) => A(b, a, 4, 'ney', n - 0, .42, d, { sl: a ? n + 1 : n - 1 })); if (b >= 44) dar(b, b >= 48 ? 1 : 0, .75); if (b === 40) A(b, 0, 5, 'down', 0, .5, 40); if (b === 48) A(b, 0, 5, 'riser', 0, .55, 60); if (b === 51) pat('x.x.x.x.xxxx....', (i, g) => A(b, i, 0, 'snare', 0, g * (.3 + i * .03), .2)); }
        if (out) { dar(b, 1, .9 - (b - 76) * .06); play(b, b === 83 ? '0:62:16' : saz[b % 4], .6 - (b - 76) * .03, {}, b === 83); if (b % 4 === 0) A(b, 0, 2, 'pad', 0, .4, 60, { ch: CH[0], fc: 1500 }); }
      }
    }
  }, {
    title: 'Haliç Dumanı', artist: 'Balat 03.00', genre: 'Trip-hop / Garaj', bpm: 88, bars: 56, gain: .9, air: .4, dly: [3, .4],
    bus: { 0: { rv: .10, drv: 1.3 }, 1: { sc: .4, g: .72 }, 2: { sc: .25, rv: .28, dl: .15, fc: b => b < 4 ? 900 + b * 700 : b >= 28 && b < 32 ? 1400 : 5200 }, 4: { rv: .4, dl: .35 }, 5: { rv: .2 } },
    make(A) {
      const CH = [[45, 60, 64, 67, 71], [41, 57, 60, 64, 67], [38, 60, 65, 69, 72], [40, 59, 62, 68, 74]], RT = [33, 29, 26, 28];
      for (let b = 0; b < 56; b++) {
        const q = b % 4, c = CH[q], r = RT[q], full = b >= 8 && b < 28 || b >= 32 && b < 52, sw = i => i + (i % 2 ? .32 : 0);
        if (b % 4 === 0) A(b, 0, 5, 'vinyl', 0, .22, 64); for (const [a, v, d] of [[0, .5, 9], [10, .34, 5]]) c.forEach((n, j) => A(b, a + j * .12, 2, 'ep', n, v * (j ? .8 : .7), d, {}, (j - 2) * .16)); if (b % 2) A(b, 14, 2, 'ep', c[4] + 12, .22, 2, {}, .3);
        if (b >= 4) { pat(full ? 'x......xx.x.....' : 'x.........x.....', (i, g) => A(b, sw(i), 0, 'kick', 0, g * .95, .4, { f: 48, sw: 110, tl: .15 })); pat(b % 8 === 7 ? '....x..3....x.4x' : '....x..3.3..x...', (i, g) => A(b, sw(i) + .1, 0, g < .5 ? 'ghost' : 'snare', 0, g * .85, .3, g < .5 ? {} : { f: 172, tn: .15 })); pat('x.5.x.5.x.5.x.53', (i, g) => A(b, sw(i), 0, 'hat', 0, g * .3, .1, i === 10 ? { tl: .08 } : {}, .2)); }
        if (full) { A(b, 0, 1, 'sub', r, .72, 6); A(b, 7, 1, 'sub', r + 12, .5, 1.5); A(b, 8, 1, 'sub', r, .66, 4); A(b, 13, 1, 'sub', r + 7, .55, 2.5, { sl: r }); if (b >= 16) A(b, 0, 1, 'reese', r + 12, .16, 14, { lo: 160, hi: 700, wob: .37 }); }
        if (b >= 12 && b < 28 || b >= 36 && b < 52) mel(['0:76:5 6:74:2 8:72:6 14:71:2', '0:69:8 10:72:2 12:71:4', '0:77:5 6:76:2 8:74:4 12:72:4', '0:71:4 4:68:4 8:71:8', '0:79:6 6:76:2 8:76:6 14:77:2', '0:76:4 4:72:4 8:69:8', '0:74:3 3:76:1 4:77:4 8:81:6 14:80:2', '0:80:6 6:77:2 8:76:8'][b % 8], (a, n, d) => A(b, a, 4, 'ney', n, .36, d, { sl: n - 1 }));
        if (b >= 24 && b < 32 || b >= 44) pat('x..x..x..x..x...', (i, g) => A(b, i, 4, 'pluck', c[1 + (i + b) % 4] + 12, g * .16, 2, { tl: .2, hi: 2200 }, i % 2 ? .5 : -.5)); if (b === 8 || b === 32) A(b, 0, 5, 'crash', 0, .3, 40); if (b === 7 || b === 31) A(b, 8, 5, 'rev', 0, .3, 8);
      }
    }
  });
  const NB = 6;
  class Song {
    constructor(i) {
      const T = this.T = TR[i]; this.spb = sr * 60 / T.bpm; this.beats = T.bars * 4 + 6; this.k = 0; this.pos = 0; this.vo = []; this.cache = new Map(); this.ev = []; this.ei = 0; const st = this.spb / 4;
      T.make((bar, step, bus, inst, note, vel, dur, o = {}, pan = 0) => { this.ev.push({ t: Math.round((bar * 16 + step) * st), bus, inst, note, vel, dur: dur * st / sr, o, pan, kick: inst === 'kick' && vel > .5 }); }); this.ev.sort((a, b) => a.t - b.t);
      this.sc = 1e9; const mk = f => Array.from({ length: NB }, f); this.F = mk(() => [svf(), svf()]); this.fc = new Float64Array(NB).fill(20000);
      this.dn = Math.round(T.dly[0] * st); this.dl = [new Float32Array(this.dn), new Float32Array(this.dn)]; this.dp = 0; this.dlp = [0, 0];
      this.cb = [1557, 1617, 1491, 1422, 1277, 1356].map((v, i) => [0, 1].map(c => ({ b: new Float32Array(Math.round((v + c * 23) * sr / 44100)), i: 0, l: 0 }))); this.ap = [556, 341].map(v => [0, 1].map(c => ({ b: new Float32Array(Math.round((v + c * 23) * sr / 44100)), i: 0 })));
      this.amp = [0, 1].map(() => ({ hp: svf(), pre: svf(), c1: svf(), c2: svf(), pk: svf(), bo: svf(), dc: 0 })); this.m = [0, 0, 0, 0]; this.dcc = [0, 0];
    }
    get length() { return this.beats * this.spb / sr; }
    sample(e) { const D = e.inst, one = /^(kick|snare|ghost|clap|hat|crash|ride|shaker|tom|dum|tek|ka|zil|boom)$/.test(D), k = D + '|' + e.note + '|' + (one ? '' : e.dur.toFixed(3)) + '|' + JSON.stringify(e.o) + (/(tek|ka|ghost|hat)/.test(D) ? e.t % 3 : ''); let s = this.cache.get(k); if (!s) { s = G[D](e.note, e.dur, e.o); if (!Array.isArray(s)) s = [s, s]; this.cache.set(k, s); } return s; }
    /** Sonraki vuruş: {l,r,end} */
    next() {
      const T = this.T, p0 = this.pos, p1 = Math.round((this.k + 1) * this.spb), n = p1 - p0, bar = this.k / 4, air = T.air || 0, L = new Float32Array(n), Rr = new Float32Array(n), B = this.B && this.B[0][0].length >= n ? this.B : this.B = Array.from({ length: NB }, () => [new Float32Array(n + 4), new Float32Array(n + 4)]); for (const b of B) { b[0].fill(0); b[1].fill(0); }
      while (this.ei < this.ev.length && this.ev[this.ei].t < p1) { const e = this.ev[this.ei++], s = this.sample(e), a = (e.pan + 1) * Math.PI / 4; this.vo.push({ s, i: 0, d: Math.max(0, e.t - p0), gl: e.vel * Math.cos(a) * 1.414, gr: e.vel * Math.sin(a) * 1.414, b: e.bus }); }
      const kicks = []; for (let i = this.ei - 1; i >= 0 && this.ev[i].t >= p0; i--) if (this.ev[i].kick) kicks.unshift(this.ev[i].t - p0);
      this.vo = this.vo.filter(v => { const [a, b] = v.s, o = B[v.b], m = Math.min(n - v.d, a.length - v.i); for (let j = 0, w = v.d, q = v.i; j < m; j++, w++, q++) { o[0][w] += a[q] * v.gl; o[1][w] += b[q] * v.gr; } v.i += m; v.d = 0; return v.i < a.length; });
      const cfg = []; for (let b = 0; b < NB; b++) { const c = T.bus[b] || {}; cfg.push([c.sc || 0, c.dl || 0, c.rv || 0, c.drv || 0, c.g ?? 1]); }
      const [dL, dR] = this.dl, fb = T.dly[1], S1 = .13 * sr, m = this.m; let kn = 0, end = this.k >= this.beats - 6 ? 1 - (this.k - this.beats + 6) / 6 : 1; const end2 = this.k >= this.beats - 6 ? 1 - (this.k - this.beats + 7) / 6 : 1, fcT = []; for (let b = 0; b < NB; b++) fcT.push(T.bus[b]?.fc ? T.bus[b].fc(bar) : 20000);
      for (let i = 0; i < n; i++) {
        if (kn < kicks.length && kicks[kn] === i) { this.sc = 0; kn++; } const u = this.sc++ / S1, duck = u < 1 ? 1 - (u < .02 ? u * 50 : (1 - u) ** 1.35) : 0 + 1, dk = 1 - duck; let l = 0, r = 0, dl = 0, dr = 0, rl = 0, rr = 0;
        for (let b = 0; b < NB; b++) {
          let x = B[b][0][i], y = B[b][1][i]; const c = cfg[b];
          if (b === 3 && T.bus[3]?.amp) { x = this.cab(0, x); y = this.cab(1, y); }
          if (fcT[b] < 19000 || this.fc[b] < 19000) { if (!(i & 31)) this.fc[b] += (fcT[b] - this.fc[b]) * .02; x = this.F[b][0](x, this.fc[b], .9); y = this.F[b][1](y, this.fc[b], .9); }
          if (c[3]) { x = Math.tanh(x * c[3]) / c[3] * 1.15; y = Math.tanh(y * c[3]) / c[3] * 1.15; } const g = (1 - c[0] * dk) * c[4]; x *= g; y *= g; l += x; r += y; dl += x * c[1]; dr += y * c[1]; rl += x * c[2]; rr += y * c[2];
        }
        // çapraz yankı
        const p = this.dp, a = dL[p], b2 = dR[p]; this.dlp[0] += .35 * (a - this.dlp[0]); this.dlp[1] += .35 * (b2 - this.dlp[1]); dL[p] = dl + this.dlp[1] * fb; dR[p] = dr * .6 + this.dlp[0] * fb; if (++this.dp >= this.dn) this.dp = 0; l += a; r += b2; rl += a * .25; rr += b2 * .25;
        // yankılanım: 6 tarak + 2 tüm-geçiren
        for (let c = 0; c < 2; c++) { const x = (c ? rr + rl * .3 : rl + rr * .3) * .16; let o = 0; for (const q of this.cb) { const z = q[c], v = z.b[z.i]; z.l = v * .72 + z.l * .28; z.b[z.i] = x + z.l * .83; if (++z.i === z.b.length) z.i = 0; o += v; } for (const q of this.ap) { const z = q[c], v = z.b[z.i], w = o + v * .5; z.b[z.i] = w; o = v - w * .5; if (++z.i === z.b.length) z.i = 0; } if (c) r += o; else l += o; }
        // ana yol: DC süzgeci + yumuşak sınırlayıcı (tepe < 0.84)
        m[0] += .0035 * (l - m[0]); m[1] += .0035 * (r - m[1]); l = (l - m[0]) * T.gain; r = (r - m[1]) * T.gain; m[2] += .34 * (l - m[2]); m[3] += .34 * (r - m[3]); l += (l - m[2]) * air; r += (r - m[3]) * air; const e = end + (end2 - end) * i / n; L[i] = .84 * Math.tanh(l * .95) * e; Rr[i] = .84 * Math.tanh(r * .95) * e;
      }
      this.pos = p1; this.k++; return { l: L, r: Rr, end: this.k >= this.beats };
    }
    /** Gitar amfisi: ön süzgeç, iki kademe bozulma, kabin */
    cab(c, x) { const a = this.amp[c]; a.hp(x, 105, .7); a.pre(a.hp.h, 850, .8); let v = Math.tanh((a.hp.h + a.pre.b * 1.1) * 7 + .12); a.dc += .003 * (v - a.dc); v = Math.tanh((v - a.dc) * 2.6); a.c1(v, 4300, .9); a.c2(a.c1.l, 5200, .75); a.pk(a.c2.l, 2300, 1.4); a.bo(a.c2.l, 125, 1.3); return (a.c2.l * .55 + a.pk.b * .32 + a.bo.b * .5) * .36; }
  }
  return { list: TR.map(({ title, artist, genre, bpm, bars }) => ({ title, artist, genre, bpm, bars })), song: i => { reseed(1000 + i * 77); return new Song(i); } };
}

// ───────────────────────────── ÇALIŞMA ZAMANI ─────────────────────────────
const workerSrc = () => `const E=(${engineCore.toString()}),K=(${synthKit.toString()}),MC=(${musicCore.toString()});let k,m,song,id;
onmessage=e=>{const d=e.data;if(d.sr){k=K(d.sr);m=MC(d.sr,k)}
if(d.sfx)for(const n of d.sfx){k.reseed(n.length*991+n.charCodeAt(0)*17);let o=k.S[n]();if(!Array.isArray(o))o=[o];postMessage({n,o},o.map(a=>a.buffer))}
if(d.load!==undefined){song=m.song(d.load);id=d.id}
if(d.next&&song&&d.id===id){const c=song.next();c.id=id;c.next=1;if(c.end)song=null;postMessage(c,[c.l.buffer,c.r.buffer])}}`;
const SFX = ['uiMove', 'uiOk', 'uiBack', 'uiErr', 'uiTab', 'uiBuy', 'uiWrench', 'beepLo', 'beepHi', 'noise', 'pink', 'squeal', 'skid', 'traffic', 'thump', 'crunch', 'crunch2', 'clunk', 'whoosh', 'whup', 'hornA', 'hornB', 'hornT', 'nitroOn', 'nitro', 'nitroOff', 'scrape', 'glass', 'debris', 'rumble', 'rain', 'land', 'truck', 'metrobus', 'shutter', 'check', 'score', 'city', 'ir', 'gull0', 'gull1', 'gull2', 'ferry', 'win', 'lose', 'sirWail', 'sirYelp', 'telsiz0', 'telsiz1', 'telsiz2', 'sirHilo', 'takipA', 'takipB', 'gok'];
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (v, a, b) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, rr = (a, b) => a + (b - a) * Math.random();
const blobURL = s => URL.createObjectURL(new Blob([s], { type: 'text/javascript' }));

/** AudioWorklet motoru; worklet yoksa aynı çekirdekle önceden hesaplanmış devir döngüleri arasında geçiş yapan yedek. */
class Engine {
  constructor(ac, out, type, worklet) {
    this.ac = ac; this.out = out; this.type = type; this.last = {};
    if (worklet) { this.node = new AudioWorkletNode(ac, 'e5-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { type } }); this.node.connect(out); this.P = {}; for (const n of ['rpm', 'load', 'boost', 'limiter', 'whine', 'on']) this.P[n] = this.node.parameters.get(n); }
    else this.loops(type);
  }
  loops(type) {
    if (this.L) for (const l of this.L) { l.s.stop(); l.g.disconnect(); } const c = Engine.cache ||= {}, sr = this.ac.sampleRate, red = engineCore(sr).red(type);
    c[type] ||= [.12, .27, .44, .64, .84, 1].flatMap(k => [.04, 1].map(load => { const e = engineCore(sr); e.setType(type); let rpm = Math.max(850, red * k); const cyc = Math.round(.55 * rpm / 120), n = Math.round(cyc * 120 / rpm * sr), w = sr * .35 | 0; rpm = cyc * 120 * sr / n; const x = sr * .03 | 0, L = new Float32Array(w + n + x), R = L.slice(); for (let i = 0; i < L.length; i += 256) e.process(L.subarray(i, i + 256), R.subarray(i, i + 256), { rpm, load, boost: 0, limiter: 0, whine: 0, on: 1 });
      const b = this.ac.createBuffer(2, n, sr);[L, R].forEach((a, ch) => { const o = b.getChannelData(ch); for (let i = 0; i < n; i++) { o[i] = a[w + i]; if (i < x) { const u = i / x; o[i] = o[i] * u + a[w + n + i] * (1 - u); } } }); return { b, rpm, load }; }));
    this.L = c[type].map(l => { const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = l.b; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.out); s.start(); return { ...l, s, g }; });
  }
  setType(t) { if (t === this.type || !t) return; this.type = t; this.node ? this.node.port.postMessage({ type: t }) : this.loops(t); }
  event(ev) { if (this.node) this.node.port.postMessage({ ev }); else if (ev === 'up') this.dip = .08; }
  set(rpm, load, boost, limiter, whine, on, dt = .016) {
    const t = this.ac.currentTime;
    if (this.P) { const P = this.P, l = this.last, s = (n, v, tc, e) => { if (Math.abs((l[n] ?? 1e9) - v) > e) { P[n].setTargetAtTime(v, t, tc); l[n] = v; } }; s('rpm', rpm, .018, 1); s('load', load, .022, .004); s('boost', boost, .03, .004); s('limiter', limiter, .001, .1); s('whine', whine, .02, 1); s('on', on, .05, .002); return; }
    this.dip = Math.max(0, (this.dip || 0) - dt); const lim = this.dip > 0 || limiter && t % .068 < .034 ? .25 : 1, A = this.L; for (let i = 0; i < A.length; i += 2) { const r = A[i].rpm, p = i ? A[i - 2].rpm : 0, n = i + 2 < A.length ? A[i + 2].rpm : 1e5; let w = rpm < r ? (i ? cl((rpm - p) / (r - p)) : 1) : i + 2 < A.length ? cl((n - rpm) / (n - r)) : 1; w = Math.sqrt(w) * on * lim; for (let j = 0; j < 2; j++) { const q = A[i + j]; q.g.gain.setTargetAtTime(w * Math.sqrt(j ? load : 1 - load), t, .02); q.s.playbackRate.setTargetAtTime(cl(rpm / r, .3, 3), t, .02); } }
  }
}

/** Radyo: iş parçacığından gelen vuruş tamponlarını ileri tarihli çalar */
class Radio {
  constructor(ac, out, send, local, onTitle) { Object.assign(this, { ac, out, send, local, onTitle }); this.i = -1; this.id = 0; this.deck = null; this.want = 0; }
  start(i, at = 0, fade = .5) {
    const ac = this.ac, now = ac.currentTime, o = this.deck; if (o) { const e = at ? Math.max(at, now) : now; o.g.gain.cancelScheduledValues(e); o.g.gain.setTargetAtTime(0, e, fade / 3); for (const s of o.src) try { s.stop(e + fade * 2 + .1); } catch { } }
    const g = ac.createGain(); g.gain.value = 1; g.connect(this.out); this.i = i; this.deck = { id: ++this.id, g, src: new Set(), base: 0, pos: 0, at, pend: 0, done: false, told: false, end: 0 }; this.send({ load: i, id: this.id });
  }
  chunk(c) {
    const d = this.deck, ac = this.ac, sr = ac.sampleRate; if (!d || c.id !== d.id) return; d.pend--; const now = ac.currentTime; if (!d.base) d.base = Math.ceil(Math.max(d.at, now + .08) * sr); let t = d.base + d.pos; if (t < (now + .01) * sr) { d.base += Math.ceil((now + .06) * sr) - t; t = d.base + d.pos; }
    const b = ac.createBuffer(2, c.l.length, sr); b.copyToChannel(c.l, 0); b.copyToChannel(c.r, 1); const s = ac.createBufferSource(); s.buffer = b; s.connect(d.g); s.start(t / sr); d.src.add(s); s.onended = () => { d.src.delete(s); s.disconnect(); if (d !== this.deck && !d.src.size) d.g.disconnect(); }; d.pos += c.l.length; if (c.end) { d.done = true; d.end = (d.base + d.pos) / sr; }
  }
  pump(list) {
    const d = this.deck; if (!d) return; const now = this.ac.currentTime, sr = this.ac.sampleRate; if (d.base && !d.told && now >= d.base / sr - .02) { d.told = true; this.onTitle(this.i); }
    if (d.done) { if (now > d.end - 5) this.start((this.i + 1) % list.length, d.end - 2.2, 2); return; }
    const hor = d.base ? (d.base + d.pos) / sr - now : 0; if (this.local) { if (hor < 1.2) { d.pend++; this.send({ next: 1, id: d.id }); } } else while (d.pend < 3 && hor + d.pend * .5 < 5) { d.pend++; this.send({ next: 1, id: d.id }); }
  }
}

/** Bütün oyun seslerinin düğüm grafiği. OfflineAudioContext ile de kurulabilir (testler). */
export class SoundWorld {
  static async make(ac, ctx) { let wl = false; try { if (ac.audioWorklet) { const u = blobURL(workletSrc()); await ac.audioWorklet.addModule(u); URL.revokeObjectURL(u); wl = true; } } catch { } return new SoundWorld(ac, ctx, wl); }
  constructor(ac, ctx, worklet) {
    this.ac = ac; this.ctx = ctx; this.worklet = worklet; this.B = {}; this.lv = new Map(); this.lastPlay = {}; const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }; this.G = G;
    const clip = ac.createWaveShaper(), N = 4097, cv = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .6 ? a : .6 + .26 * Math.tanh((a - .6) / .26)); } clip.curve = cv; clip.connect(ac.destination); this.tail = clip;
    const cmp = ac.createDynamicsCompressor(); cmp.threshold.value = -12; cmp.knee.value = 8; cmp.ratio.value = 6; cmp.attack.value = .004; cmp.release.value = .16; const mk = G(.8, clip); cmp.connect(mk); this.master = G(1, cmp);
    this.sfxVol = G(.8, this.master); this.musVol = G(.4, this.master); this.duckG = G(1, this.musVol); this.radioG = null; this.chase = null; this.sirens = []; this.musLP = ac.createBiquadFilter(); this.musLP.type = 'lowpass'; this.musLP.frequency.value = 20000; this.musLP.Q.value = .3; this.musLP.connect(this.duckG); this.music = this.musLP; this.radioG = G(1, this.musLP); this.chaseG = G(0, this.musLP);
    this.uiG = G(.7, this.sfxVol); this.worldG = G(0, this.sfxVol); this.cabin = ac.createBiquadFilter(); this.cabin.type = 'highshelf'; this.cabin.frequency.value = 1400; this.cabin.gain.value = 0; this.cabin.connect(this.worldG); this.world = G(1, this.cabin); this.verb = null; this.wetG = G(0, this.worldG);
    this.engG = G(.5, this.world); this.engine = new Engine(ac, this.engG, ctx.player?.spec?.sound || carById(ctx.profile?.car).sound || 'i4', worklet); this.rival = null; this.voices = []; this.duckL = 0; this.duckHold = 0; this.scr = 0; this.scrG = 0; this.lastRpm = 0; this.wasN = false; this.tun = 0; this.gullT = 4; this.ferryT = 9; this.crossI = -1; this.pS = 0; this.V = { traffic: [], horn: null };
    this.cross = Float64Array.from((ctx.world?.cross || []).map(c => c[0])).sort(); this.crossK = [...(ctx.world?.cross || [])].sort((a, b) => a[0] - b[0]).map(c => (c[1] === 0 ? .28 : .8) * cl((c[3] || 6) / 14, .5, 1.2));
  }
  /** Üretilmiş örnek geldi */
  add(n, chs) {
    const b = this.ac.createBuffer(chs.length, chs[0].length, this.ac.sampleRate); chs.forEach((c, i) => b.copyToChannel(c, i)); this.B[n] = b; const ac = this.ac;
    if (n === 'ir') { this.verb = ac.createConvolver(); this.verb.normalize = false; this.verb.buffer = b; this.verb.connect(this.wetG); }
    const LOOPS = { noise: [['wind', 'bandpass', 420, .5], ['hiss', 'highpass', 2600, .5], ['spray', 'bandpass', 900, .5]], pink: [['road', 'lowpass', 260, .7], ['rainLo', 'bandpass', 420, .5]], squeal: [['sqF', 'peaking', 900, 1], ['sqR', 'peaking', 700, 1]], skid: [['skid', 'peaking', 700, 1]], scrape: [['scrape', 'peaking', 2000, 1]], nitro: [['nitro', 'lowpass', 9000, .5]], rain: [['rain', 'peaking', 2000, 1]], rumble: [['rumble', 'lowpass', 1200, .5]], city: [['city', 'lowpass', 1800, .5]] }[n];
    if (LOOPS) for (const [k, type, f, q] of LOOPS) { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = this.G(0, this.world); s.buffer = b; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl).connect(g); s.start(0, Math.random() * b.duration * .9); this.lv.set(k, { s, f: fl, g, v: 0, r: 1, fv: f }); }
  }
  /** Döngü katmanı: kazanç, hız, süzgeç (yalnızca değişince yazar) */
  lay(k, v, r, f, tc = .05) { const l = this.lv.get(k); if (!l) return; const t = this.ac.currentTime; if (Math.abs(v - l.v) > .0015 || v === 0 && l.v) { l.g.gain.setTargetAtTime(v, t, tc); l.v = v; } if (v > 0) { if (r && Math.abs(r - l.r) > .004) { l.s.playbackRate.setTargetAtTime(r, t, tc); l.r = r; } if (f && Math.abs(f - l.fv) > 8) { l.f.frequency.setTargetAtTime(f, t, tc); l.fv = f; } } }
  play(n, gain = 1, { pan = 0, rate = 1, out, delay = 0, gap = 0, dur = 0, lp = 0 } = {}) {
    const b = this.B[n], ac = this.ac, t = ac.currentTime; if (!b || gain < .003 || gap && t - (this.lastPlay[n] ?? -9) < gap) return null; this.lastPlay[n] = t; const s = ac.createBufferSource(), g = this.G(gain), p = ac.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; p.pan.value = cl(pan, -1, 1); let h = s; if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; h = s.connect(f); } h.connect(g).connect(p).connect(out || this.world);
    if (dur) { s.loop = true; const a = t + delay; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(gain, a + .015); g.gain.setValueAtTime(gain, a + dur); g.gain.linearRampToValueAtTime(0, a + dur + .05); s.start(a); s.stop(a + dur + .06); } else s.start(t + delay); s.onended = () => p.disconnect(); return s;
  }
  /** Konumlu tek atım */
  at(n, x, y, z, gain, o = {}) { const c = this.ctx.camera.matrixWorld.elements, dx = x - c[12], dy = (y || 0) - c[13], dz = z - c[14], d = Math.hypot(dx, dy, dz) || 1, ref = o.ref || 9; return this.play(n, gain * ref / (ref + d), { ...o, pan: (dx * c[0] + dy * c[1] + dz * c[2]) / (d + 3) * .9, lp: d > 60 ? 9000 / (1 + (d - 60) / 90) : 0 }); }
  duck(a, hold = .3) { this.duckL = Math.max(this.duckL, a); this.duckHold = Math.max(this.duckHold, hold); }
  setVol(m, s) { const t = this.ac.currentTime; this.musVol.gain.setTargetAtTime(cl(m) ** 1.6 * 1.05, t, .04); this.sfxVol.gain.setTargetAtTime(cl(s) ** 1.6 * 1.05, t, .04); }
  tunnel(on) { if (on === this.tun || !this.verb) return; this.tun = on; const t = this.ac.currentTime; if (on) { clearTimeout(this.tunT); if (!this.tunC) { this.world.connect(this.verb); this.tunC = true; } this.wetG.gain.setTargetAtTime(.55, t, .12); } else { this.wetG.gain.setTargetAtTime(0, t, .35); this.tunT = setTimeout(() => { if (!this.tun && this.tunC) { this.world.disconnect(this.verb); this.tunC = false; } }, 2500); } }

  // ——— olaylar ———
  crash(e) {
    const f = e.force || 0, k = cl(f / 16), own = e.player !== false && !(e.v && e.v !== this.ctx.player), wall = e.kind === 'wall', P = (n, g, o) => own ? this.play(n, g, { pan: rr(-.25, .25), ...o }) : this.at(n, e.x, e.y, e.z, g * 1.3, { ref: 14, ...o }); if (f < .8) return;
    P('thump', .35 + .75 * k, { rate: rr(.9, 1.1) * (1.15 - .25 * k), gap: .1 }); P(wall ? 'crunch' : 'crunch2', .12 + .8 * k, { rate: rr(.88, 1.12), gap: .1 }); if (f > 6) P(wall ? 'crunch2' : 'crunch', .5 * k, { rate: rr(.7, .9), delay: .02 }); if (f > 8) { P('glass', .55 * k, { rate: rr(.9, 1.1), delay: .03 }); P('debris', .5 * k, { rate: rr(.85, 1.1), delay: .12 }); } if (own) this.duck(.35 + .45 * k, .2 + k * .5);
  }
  shift(e) { if (e.v && e.v !== this.ctx.player || e.player === false) return; this.engine.event(e.up ? 'up' : 'down'); this.play('clunk', .16, { rate: rr(.92, 1.1), pan: .1 }); }
  scrape(e) { const c = this.ctx.camera.matrixWorld.elements, dx = e.x - c[12], dz = e.z - c[14]; if (dx * dx + dz * dz > 900) return; this.scr = .13; this.scrG = Math.max(this.scrG * .7, cl(e.force ?? .5)); }
  ui(k) { const [n, g, r = 1] = { move: ['uiMove', .8], tick: ['uiMove', .55, 1.25], hover: ['uiMove', .5, 1.1], select: ['uiOk', 1], ok: ['uiOk', 1], back: ['uiBack', 1], error: ['uiErr', .8], tab: ['uiTab', 1], buy: ['uiBuy', 1], wrench: ['uiWrench', 1], install: ['uiWrench', 1] }[k] || ['uiMove', .8]; this.play(n, g, { out: this.uiG, rate: r * rr(.98, 1.02), gap: .025 }); if (k === 'buy') this.play('uiWrench', .7, { out: this.uiG, delay: .12 }); }

  // ——— her kare ———
  frame(dt) {
    const ctx = this.ctx, ac = this.ac, t = ac.currentTime, v = ctx.player, drv = ctx.mode === 'drive' && !!v, U = ctx.uniforms, wet = U.uWet.value, rain = U.uRain.value;
    if (this.worldOn !== drv) { this.worldOn = drv; this.worldG.gain.setTargetAtTime(drv ? 1 : 0, t, drv ? .12 : .08); if (!drv) this.scr = 0; }
    this.duckHold -= dt; if (this.duckHold <= 0) this.duckL *= Math.exp(-dt * 2.6); const dg = 1 - this.duckL; if (Math.abs(dg - (this.dg ?? 9)) > .004) { this.dg = dg; this.duckG.gain.setTargetAtTime(dg, t, .03); }
    if (!drv) { if (this.revT > 0) this.revStep(dt); else this.engine.set(900, 0, 0, 0, 0, 0); if (this.idle) return; this.idle = true; this.quiet(); for (const k of this.lv.keys()) this.lay(k, 0); for (const q of this.voices) this.drop(q); if (this.rival) this.rival.e.set(900, 0, 0, 0, 0, 0); if (this.hornS) { this.hornS.stop(); this.hornS = null; } this.wasN = false; return; }
    this.idle = false; this.revT = 0; const sp = v.speed || 0, spec = v.spec || {}, cam = ctx.camMode % 4;
    // motor
    this.engine.setType(spec.sound || 'i4'); let load = v.throttle || 0; if (sp < 2) { load = Math.max(load, cl((v.rpm - this.lastRpm) / Math.max(dt, .004) / 9000)); } this.lastRpm = v.rpm; const inn = cam >= 2 ? 1 : 0;
    this.engine.set(v.rpm || 900, load, (v.boost || 0) * Math.min(1.3, .45 + (spec.turbo || 0) * .65), v.limiter ? 1 : 0, v.gear === -1 ? 260 + sp * 95 : v.gear === 1 || v.gear === 2 ? sp * (v.gear === 1 ? 88 : 56) : 0, 1 + (v.nitroOn ? .12 : 0), dt);
    if (this.inn !== inn) { this.inn = inn; this.cabin.gain.setTargetAtTime(inn ? -5 : 0, t, .08); this.engG.gain.setTargetAtTime(inn ? .56 : .5, t, .08); }
    // lastik / yol / rüzgâr
    const k = sp / 60, sf = sm(v.slipF || 0, .38, 1.05), sR = sm(Math.max(v.slipR || 0, v.hand && sp > 4 ? .75 : 0), .38, 1.05), mv = sm(sp, 2, 9), dry = 1 - .78 * wet, air = v.airborne ? 0 : 1, sl = Math.max(sf, sR) * mv * air;
    this.lay('sqF', sf * mv * air * dry * .26, .96 + .14 * sf + sp * .0016, 0, .035); this.lay('sqR', sR * mv * air * dry * .34, .82 + .16 * sR + sp * .0014, 0, .035); this.lay('skid', sl * (.10 + .26 * wet), .8 + k * .4);
    this.lay('road', air * Math.min(1, sp / 32) * (.26 + .06 * inn), .8 + k * .35, 170 + sp * 5.5, .08); this.lay('wind', Math.min(.42, k * k * .24), .85 + k * .3, 260 + sp * 13, .12); this.lay('hiss', air * wet * Math.min(1, sp / 34) ** 1.4 * .10, 1, 2200 + sp * 22, .08); this.lay('spray', air * wet * Math.min(1, sp / 40) ** 1.5 * .16, 1, 620 + sp * 8, .08);
    this.lay('rumble', v.onShoulder && sp > 5 ? .30 * cl(sp / 20, .3) * air : 0, cl(sp / 24, .3, 3), 500 + sp * 14, .02); this.lay('rain', rain * (inn ? .40 : .26), 1 + .06 * k); this.lay('rainLo', rain * (inn ? .34 : .16), 1.2, 380 + sp * 4); const day = U.uDay ? U.uDay.value : 0; this.lay('city', (.10 * (1 - cl(k * 1.2)) + .03) * (1 + .7 * day), 1 + .12 * day, 1300 + 1900 * day); // gündüz şehir daha dolu ve parlak
    this.scr -= dt; if (this.scr <= 0) this.scrG = 0; this.lay('scrape', this.scr > 0 ? (.10 + .34 * this.scrG) * cl(sp / 8, .2) : 0, .8 + k * .5, 0, .025);
    // nitro
    if (v.nitroOn !== this.wasN) { if (v.nitroOn) { this.play('nitroOn', .7, { gap: .25 }); } else this.play('nitroOff', .4, { gap: .25 }); this.wasN = v.nitroOn; } this.lay('nitro', v.nitroOn ? .36 : 0, .92 + k * .16, 0, v.nitroOn ? .06 : .1);
    // korna
    const hk = !!ctx.input?.k?.has('KeyH'); if (hk && !this.hornS) { const n = /^(v|w)/.test(spec.sound || '') ? 'hornA' : 'hornB', b = this.B[n]; if (b) { const s = this.hornS = ac.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = { i4: .92, i4hi: 1.06, i6t: 1, v8: .9 }[spec.sound] || 1; this.hornG ||= this.G(.32, this.world); s.connect(this.hornG); s.start(); } } else if (!hk && this.hornS) { this.hornS.stop(); this.hornS = null; }
    this.tunnel(ctx.track?.isTunnel?.(v.s) || false);
    // üstten geçen köprülerin basınç vuruşu
    const s = v.s, C = this.cross; if (Math.abs(s - this.pS) > 25 || this.crossI < 0) { let i = 0; while (i < C.length && C[i] < s) i++; this.crossI = i; } else { let i = this.crossI; const o = i; while (i < C.length && C[i] < s) i++; while (i > 0 && C[i - 1] >= s) i--; if (i !== o) { this.crossI = i; if (sp > 12) this.play('whup', this.crossK[Math.min(i, o)] * cl((sp - 8) / 45) * .8, { rate: .8 + k * .4, gap: .12 }); } } this.pS = s;
    // Boğaz ve Haliç: martılar, vapur düdüğü
    const N = ctx.world?.named; if (N) { const near = (a, m) => 1 - cl(Math.max(a[0] - s, s - a[1], 0) / m), w = Math.max(near(N.bosphorus, 1300), near(N.halic, 900) * .8); if (w > .05) { if ((this.gullT -= dt * w) < 0) { this.gullT = rr(2.2, 7); this.play('gull' + (Math.random() * 3 | 0), rr(.07, .17) * w, { pan: rr(-.9, .9), rate: rr(.88, 1.15), lp: rr(3500, 9000) }); } if ((this.ferryT -= dt * w) < 0) { this.ferryT = rr(16, 34); this.play('ferry', rr(.16, .26) * w, { pan: rr(-.8, .8), rate: rr(.86, 1.12), lp: 900 }); } } }
    this.around(dt, v, sp); this.police(dt, v);
  }
  /** Sirenler (en yakın iki birim: Doppler, uzaklık, pan) ve takip müziği katmanı */
  police(dt, v) {
    const ac = this.ac, t = ac.currentTime, P = this.ctx.police, m = this.ctx.camera.matrixWorld.elements, Q = this.sirens, U = P?.units; while (Q.length < 2) { const g = this.G(0), f = ac.createBiquadFilter(), p = ac.createStereoPanner(); f.type = 'lowpass'; f.connect(g).connect(p).connect(this.world); Q.push({ u: null, s: null, n: '', g, f, p, hold: 0 }); }
    let a = null, b = null, da = 620, db = 620; if (U) for (let i = 0; i < U.length; i++) { const u = U[i]; if (!u.siren || u.mode === 'dead') continue; const d = Math.hypot(u.x - m[12], u.z - m[14]) * (u === Q[0].u || u === Q[1].u ? .8 : 1); if (d < da) { b = a; db = da; a = u; da = d; } else if (d < db) { b = u; db = d; } }
    if (a === Q[1].u || b && b === Q[0].u) { const x = a; a = b; b = x; }
    for (let j = 0; j < 2; j++) {
      const q = Q[j], u = j ? b : a; q.hold -= dt; if (!u) { if (q.s) { q.g.gain.setTargetAtTime(0, t, .12); q.s.stop(t + .8); q.s = null; q.u = null; q.n = ''; } continue; }
      const dx = u.x - m[12], dz = u.z - m[14], d = Math.hypot(dx, dz) || 1, want = u.type === 'van' ? 'sirHilo' : d < 55 || P.level >= 4 && (u.id & 1) ? 'sirYelp' : 'sirWail'; if (q.u !== u || q.n !== want && q.hold < 0) { const bf = this.B[want]; if (!bf) continue; if (q.s) { q.s.stop(t + .05); } q.u = u; q.n = want; q.hold = 2.4; q.s = ac.createBufferSource(); q.s.buffer = bf; q.s.loop = true; q.base = .94 + (u.id * .37 % 1) * .12; q.s.connect(q.f); q.s.start(t, Math.random() * bf.duration); }
      const vr = ((u.body.vx - v.vx) * dx + (u.body.vz - v.vz) * dz) / d; q.g.gain.setTargetAtTime((j ? .20 : .27) * Math.min(1, 26 / (d + 14)) * (d > 420 ? cl((620 - d) / 200) : 1), t, .06); q.p.pan.setTargetAtTime(cl((dx * m[0] + dz * m[2]) / (d + 5), -1, 1) * .85, t, .05); q.s.playbackRate.setTargetAtTime(q.base * cl(343 / (343 + vr), .72, 1.38), t, .05); q.f.frequency.setTargetAtTime(700 + 8200 * Math.min(1, 42 / (d + 12)), t, .08);
    }
    // müzik: radyo kısılır, takip katmanı girer; gözden kaybolunca gerilim katmanı çekilir
    const L = P?.active ? P.level : 0, on = L > 0 && this.B.takipA && this.B.takipB, K = this.chase; if (on && !K) { const mk = n => { const s = ac.createBufferSource(), g = this.G(0, this.chaseG); s.buffer = this.B[n]; s.loop = true; s.connect(g); s.start(t + .06); return { s, g, v: 0 }; }; this.chase = { a: mk('takipA'), b: mk('takipB'), off: 0 }; this.chaseG.gain.setTargetAtTime(1, t, .25); this.radioG.gain.setTargetAtTime(0, t, .35); }
    if (K) { if (!L) { if (!K.off) { K.off = t + 3.2; this.chaseG.gain.setTargetAtTime(0, t, .7); this.radioG.gain.setTargetAtTime(1, t, .9); } else if (t > K.off) { K.a.s.stop(); K.b.s.stop(); K.a.g.disconnect(); K.b.g.disconnect(); this.chase = null; } } else { if (K.off) { K.off = 0; this.chaseG.gain.setTargetAtTime(1, t, .25); this.radioG.gain.setTargetAtTime(0, t, .35); } const va = P.seen ? .62 + .05 * L : .42, vb = P.seen ? .12 + .13 * L : .06; if (Math.abs(va - K.a.v) > .01) { K.a.v = va; K.a.g.gain.setTargetAtTime(va, t, .4); } if (Math.abs(vb - K.b.v) > .01) { K.b.v = vb; K.b.g.gain.setTargetAtTime(vb, t, .6); } } }
  }
  quiet() { const t = this.ac.currentTime; for (const q of this.sirens) if (q.s) { q.g.gain.setTargetAtTime(0, t, .05); q.s.stop(t + .4); q.s = null; q.u = null; q.n = ''; } if (this.chase && !this.ctx.police?.active) { this.chaseG.gain.setTargetAtTime(0, t, .4); this.radioG.gain.setTargetAtTime(1, t, .6); this.chase.a.s.stop(t + 2.5); this.chase.b.s.stop(t + 2.5); this.chase = null; } }
  thunder(d) { const k = cl(1.15 - d / 3800, .12, 1); this.play('gok', .85 * k, { delay: Math.min(9, d / 343), rate: rr(.82, 1.08) * (d > 1500 ? .85 : 1), lp: 5200 / (1 + d / 420), pan: rr(-.5, .5) }); }
  drop(q) { if (!q.b) return; q.b = null; q.g.gain.setTargetAtTime(0, this.ac.currentTime, .06); q.s.stop(this.ac.currentTime + .4); q.s = null; }
  /** Çevredeki araçlar: en yakın 4 gövde sürekli ses + geçiş uğultusu (Doppler, pan); en yakın rakip gerçek motor */
  around(dt, v, sp) {
    const ac = this.ac, t = ac.currentTime, A = this.ctx.bodies, V = this.voices, m = this.ctx.camera.matrixWorld.elements, cx = m[12], cz = m[14], sy = Math.sin(v.yaw), cy = Math.cos(v.yaw); let rb = null, rd = 95 * 95, nb = null, nd = 70 * 70;
    while (V.length < 4) { const g = this.G(0), f = ac.createBiquadFilter(), p = ac.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = 3000; f.connect(g).connect(p).connect(this.world); V.push({ b: null, s: null, g, f, p, fw: 0 }); }
    outer: for (let i = 0; i < A.length; i++) { const b = A[i], dx = b.x - cx, dz = b.z - cz, d = dx * dx + dz * dz; if (b.kind === 'rival') { if (d < rd) { rd = d; rb = b; } continue; } if (d > nd) continue; for (let j = 0; j < 4; j++) if (V[j].b === b) continue outer; nd = d; nb = b; }
    let far = null, fd = 0; for (let j = 0; j < 4; j++) {
      const q = V[j]; if (!q.b) { if (nb) { const T = nb.T || nb, n = T.metro ? 'metrobus' : T.heavy || T.bus || nb.mass > 6000 ? 'truck' : 'traffic', bf = this.B[n]; if (bf) { q.b = nb; q.lv = n === 'traffic' ? .30 : .46; q.s = ac.createBufferSource(); q.s.buffer = bf; q.s.loop = true; q.base = rr(.9, 1.12); q.s.connect(q.f); q.s.start(0, Math.random() * 2.5); q.fw = 0; } nb = null; } continue; }
      const b = q.b, dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz) || 1; if (d > 85 || !A.includes(b)) { this.drop(q); continue; } if (d > fd) { fd = d; far = q; }
      const bs = Math.hypot(b.vx || 0, b.vz || 0), vr = ((b.vx || 0) - v.vx) * dx / d + ((b.vz || 0) - v.vz) * dz / d, pan = (dx * m[0] + dz * m[2]) / (d + 2.5) * .95, dop = cl(343 / (343 + vr), .72, 1.38);
      q.g.gain.setTargetAtTime(q.lv * Math.min(1, 7 / (d + 2)) * (.35 + .65 * Math.min(1, bs / 25)), t, .04); q.p.pan.setTargetAtTime(cl(pan, -1, 1), t, .03); q.s.playbackRate.setTargetAtTime(q.base * dop * (.7 + Math.min(1, bs / 30) * .4), t, .04); q.f.frequency.setTargetAtTime(700 + 5200 * Math.min(1, 9 / (d + 1)), t, .05);
      const px = b.x - v.x, pz = b.z - v.z, fw = px * sy + pz * cy, rel = Math.abs(((b.vx || 0) - v.vx) * sy + ((b.vz || 0) - v.vz) * cy), lead = rel * .2; // tepe noktası geçiş anına denk gelsin
      const fl = fw - Math.sign(q.fw || fw) * lead; if (q.fw && fl * q.fw < 0 && rel > 8) { const lat = Math.abs(px * cy - pz * sy); if (lat < 9) this.play('whoosh', cl(rel / 45) * cl(1.25 - lat / 9) * (q.lv > .4 ? 1 : .7) * .75, { pan: -Math.sign(px * cy - pz * sy) * .75, rate: cl(.75 + rel / 90, .7, 1.7) * (q.lv > .4 ? .75 : 1), gap: .07 }); } q.fw = fl || q.fw;
    }
    if (nb && far && fd > Math.sqrt(nd) + 14) this.drop(far);
    // rakip motoru
    if (rb && !this.rival) { const g = this.G(0), p = ac.createStereoPanner(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.connect(g).connect(p).connect(this.world); this.rival = { g, p, f, e: new Engine(ac, f, rb.rival?.spec?.sound || 'i4', this.worklet), b: rb, gear: 0 }; }
    const r = this.rival; if (r) { if (!rb) { if (r.b) { r.b = null; r.e.set(900, 0, 0, 0, 0, 0); r.g.gain.setTargetAtTime(0, t, .1); } } else { const R = rb.rival || {}, S = R.spec || {}, dx = rb.x - cx, dz = rb.z - cz, d = Math.sqrt(rd) || 1; if (r.b !== rb) { r.b = rb; r.e.setType(S.sound || 'i4'); r.gear = R.gear; }
      if (R.gear !== r.gear) { r.e.event(R.gear > r.gear ? 'up' : 'down'); r.gear = R.gear; } const vr = ((rb.vx || 0) - v.vx) * dx / d + ((rb.vz || 0) - v.vz) * dz / d; r.e.set((R.rpm01 ?? .5) * (S.redline || 7000) * cl(343 / (343 + vr), .75, 1.35), R.hold ? cl(R.rpm01) : (R.acc ?? 1) > .3 ? 1 : .15, (S.turbo || 0) * .8, 0, 0, 1, dt); r.g.gain.setTargetAtTime(.62 * Math.min(1, 6.5 / (d + 1)), t, .05); r.p.pan.setTargetAtTime(cl((dx * m[0] + dz * m[2]) / (d + 3), -1, 1) * .9, t, .04); r.f.frequency.setTargetAtTime(900 + 9000 * Math.min(1, 10 / (d + 1)), t, .06); } }
  }
  /** Garajda gaz verme */
  rev(sound) { this.engine.setType(sound); this.revT = 2.3; this.rr = 900; }
  revStep(dt) { this.revT -= dt; const u = 2.3 - this.revT, L = u < .45 || u > .8 && u < 1.15 ? 1 : 0; this.rr += ((L ? 6600 : 900) - this.rr) * (1 - Math.exp(-dt * (L ? 5 : 2.6))); if (!this.worldRev) { this.worldRev = true; this.worldG.gain.setTargetAtTime(.75, this.ac.currentTime, .05); } this.engine.set(this.rr, L, L * .8, 0, 0, 1, dt); if (this.revT <= 0) { this.worldRev = false; this.worldG.gain.setTargetAtTime(0, this.ac.currentTime, .15); } }
}

export async function create(ctx) {
  const Ev = ctx.events, S = ctx.profile.settings; let ac = null, W = null, worker = null, radio = null, kit = null, mus = null, starting = null, wakeT = 0, muteT = 0; const LIST = musicCore(8000, synthKit(8000)).list, first = Math.random() * LIST.length | 0, q = [];
  const got = d => { if (d.n) W.add(d.n, d.o); else if (d.next) radio.chunk(d); };
  const vols = () => W?.setVol(api.volume.music, api.volume.sfx);
  /** Worker açılamazsa (CSP vb.) aynı çekirdekler ana iş parçacığında, kare başına küçük parçalarla */
  const local = () => { kit = synthKit(ac.sampleRate); mus = musicCore(ac.sampleRate, kit); let song = null, id = 0; q.push(...SFX); return m => { if (m.load !== undefined) { song = mus.song(m.load); id = m.id; } else if (m.next && song && m.id === id) { const c = song.next(); c.id = id; c.next = 1; if (c.end) song = null; got(c); } }; };
  const shouldRun = () => !document.hidden && (ctx.mode !== 'pause' || performance.now() < wakeT);
  const sync = () => { if (!ac || ac.state === 'closed') return; if (shouldRun()) { if (ac.state !== 'running') ac.resume().catch(() => { }); } else if (ac.state === 'running') ac.suspend().catch(() => { }); };
  const wake = (ms, music) => { if (ctx.mode !== 'pause') return; wakeT = performance.now() + ms; if (W) W.music.frequency.setTargetAtTime(music ? 20000 : 10, ac.currentTime, .01); sync(); setTimeout(sync, ms + 30); };
  async function boot() {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); ac.resume().catch(() => { }); W = await SoundWorld.make(ac, ctx); api.world = W; api.ac = ac; vols(); let send;
    try { const u = blobURL(workerSrc()); worker = new Worker(u); await new Promise((ok, no) => { worker.onerror = e => { e.preventDefault?.(); no(e); }; worker.onmessage = e => { worker.onmessage = e => got(e.data); got(e.data); ok(); }; worker.postMessage({ sr: ac.sampleRate, sfx: SFX.slice(0, 1) }); setTimeout(no, 6000); }); worker.onerror = null; worker.postMessage({ sfx: SFX.slice(1) }); send = m => worker.postMessage(m); } catch { worker?.terminate(); worker = null; send = local(); }
    radio = api.radio = new Radio(ac, W.radioG, send, !worker, i => { api.index = i; Ev.emit('music', { title: LIST[i].title, artist: LIST[i].artist, genre: LIST[i].genre, index: i, count: LIST.length }); }); radio.start(first); sync();
  }
  const api = {
    playlist: LIST, index: -1, volume: { music: S.music ?? .55, sfx: S.sfx ?? .85 }, get track() { return api.index < 0 ? { title: '', artist: '' } : LIST[api.index]; }, get running() { return ac?.state === 'running'; },
    /** İlk kullanıcı hareketinde çağrılır; hareket yoksa sessizce bekler (tarayıcı uyarısı üretmez) */
    unlock(force) { if (starting) { sync(); return starting; } if (!force && navigator.userActivation && !navigator.userActivation.hasBeenActive) return Promise.resolve(); return starting = boot().catch(e => { console.error('ses', e); }); },
    setVolumes(m, s) { if (m && typeof m === 'object') { s = m.sfx; m = m.music; } api.volume.music = m ?? S.music ?? .55; api.volume.sfx = s ?? S.sfx ?? .85; vols(); wake(1600, true); },
    nextTrack(step = 1) { if (!radio) return; W.play('uiTab', .8, { out: W.uiG, rate: .7 }); radio.start((radio.i + step + LIST.length) % LIST.length); wake(4000, true); },
    ui(k) { if (!W) return; wake(700, false); if (k === 'rev') return api.rev(); W.ui(k); },
    /** Garaj/menüde seçili aracın motorunu gazla */
    rev(sound) { if (!W || ctx.mode === 'drive') return; W.rev(sound || carById(ctx.profile.car).sound); },
    update(dt) {
      if (ctx.input.hit?.('KeyN')) api.nextTrack(); if (!W || !radio) return; if (q.length) got((n => { kit.reseed(n.length * 991 + n.charCodeAt(0) * 17); let o = kit.S[n](); if (!Array.isArray(o)) o = [o]; return { n, o }; })(q.shift())); if (ac.state !== 'running') return; W.frame(dt); radio.pump(LIST);
    }
  };
  for (const e of ['pointerdown', 'keydown', 'touchend', 'gamepadconnected']) addEventListener(e, () => api.unlock(), { capture: true, passive: true }); document.addEventListener('visibilitychange', sync);
  const on = (e, f) => Ev.on(e, d => { if (W && ac.state === 'running') f(d || {}); }), D = f => d => { if (ctx.mode === 'drive') f(d); };
  Ev.on('mode', ({ to }) => { if (!W) return; clearTimeout(muteT); const t = ac.currentTime; if (to === 'pause') { W.worldG.gain.setTargetAtTime(0, t, .03); W.worldOn = false; W.music.frequency.setTargetAtTime(500, t, .05); wakeT = performance.now() + 260; muteT = setTimeout(sync, 280); } else { sync(); W.music.frequency.setTargetAtTime(20000, t, .06); } });
  on('crash', D(e => W.crash(e))); on('traffic:crash', D(e => W.crash({ ...e, kind: 'car', player: false }))); on('shift', D(e => W.shift(e))); on('scrape', D(e => W.scrape(e))); on('land', D(e => { if (e.player === false) return; const g = cl((e.force || 3) / 8, .15); W.play('land', g * .9, { rate: rr(.92, 1.06), gap: .15 }); }));
  on('joint', D(e => W.play('thump', .05 + .13 * (e.force || .5), { rate: e.front ? 1.75 : 1.6, gap: .012 }))); on('traffic:horn', D(e => { const tr = e.kind === 'truck', n = tr ? 'hornT' : Math.random() < .5 ? 'hornA' : 'hornB', r = rr(.88, 1.12), d = tr ? rr(.6, 1.3) : rr(.18, .7); W.at(n, e.x, e.y, e.z, tr ? .75 : .5, { ref: 14, rate: r, dur: d, delay: e.delay || 0 }); if (!tr && Math.random() < .35) W.at(n, e.x, e.y, e.z, .5, { ref: 14, rate: r, dur: d * .6, delay: (e.delay || 0) + d + .1 }); }));
  on('radar', D(() => { W.play('shutter', .6, { gap: .3 }); W.duck(.4, .25); })); on('race:countdown', e => { const go = !(e.n > 0); W.play(go ? 'beepHi' : 'beepLo', .75, { out: W.uiG, gap: .3 }); W.duck(.5, go ? .5 : .7); }); on('race:tick', () => W.play('beepLo', .35, { out: W.uiG, rate: 1.5, gap: .2 })); on('race:checkpoint', () => W.play('check', .8, { out: W.uiG })); on('race:round', () => W.play('check', .7, { out: W.uiG, rate: .8 }));
  const end = win => { W.play(win ? 'win' : 'lose', .85, { out: W.uiG, gap: 1 }); W.duck(.7, 1.6); }; on('race:finish', e => end(e.place ? e.place <= 1 : !e.failed)); on('race:challenge', e => end(e.won)); on('score', D(e => { if (e.kind !== 'radar') W.play('score', .4, { out: W.uiG, rate: 1 + Math.min(.6, ((e.mult || 1) - 1) * .08), gap: .12 }); })); on('police:radio', D(e => W.play('telsiz' + (e.kind === 'bust' || e.kind === 'block' ? 2 : e.kind === 'unit' ? 1 : 0), e.kind === 'unit' ? .16 : .26, { out: W.uiG, gap: 2.5, rate: rr(.94, 1.08), pan: .25 })));
  on('police:level', D(() => W.play('check', .35, { out: W.uiG, rate: .62, gap: 1 }))); on('police:busted', e => { if (!e.race) { W.play('lose', .8, { out: W.uiG, gap: 1 }); W.duck(.7, 1.8); } }); on('police:escaped', e => { if (!e.race) { W.play('win', .7, { out: W.uiG, gap: 1 }); W.duck(.6, 1.6); } }); on('thunder', D(e => W.thunder(Math.max(0, e.dist ?? 1200))));
  on('nearmiss', D(() => W.play('whoosh', .3, { pan: rr(-.5, .5), rate: rr(1.1, 1.35), gap: .35 })));
  return api;
}

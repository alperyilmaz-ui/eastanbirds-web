// Araç dinamiği. 120 Hz dış adım, 4 alt adım (480 Hz) lastik/aktarma organları.
// İşaretler: r = sağa dönüş hızı (+), yaw' = -r. pitch/roll/pitchRoad = three.js rotation.x / rotation.z (pitch + burun aşağı, roll + sağa yatma).
// Gövde: v.x,v.z = dingiller arası orta nokta (model kökeni), v.vx,v.vz = ağırlık merkezi hızı.
// wheelSpin/wheelY sırası: ön sol, ön sağ, arka sol, arka sağ. drift + : araç burnunun sağına doğru kayıyor (sola drift).
import { clamp } from './core.js';
const T_LANE = 3.5, G = 9.81, SUB = 4, RPM = 30 / Math.PI, { sin, cos, abs, min, max, hypot, sqrt, atan, atan2, sign, PI, exp } = Math;
export const JOINT = 40; // köprü/viyadük genleşme derzi aralığı (s'nin katları)

// Lastik eğrisi: rho = normalize birleşik kayma (1 = tepe). Tepe sonrası düşüş arkada daha yumuşak (kontrollü drift).
const CF = 1.42, BF = Math.tan(PI / 2 / CF), CR = 1.3, BR = Math.tan(PI / 2 / CR);
const KPK = 0.105, APF = 0.145, APR = 0.125; // tepe boyuna kayma, ön/arka tepe kayma açısı (tan)

/** 'Gerçekçi' yardım seviyesinde aracın kendi donanımı (yazılmayanlarda ABS ve çekiş kontrolü var) */
const REAL = { simsek: { abs: 0, tc: 0 }, poyraz: { abs: 1, tc: 0 }, kasirga: { abs: 1, tc: 0 } }, STOCK = { abs: 1, tc: 1 };
/** Araç başına ayar: eff aktarma verimi, kf ön tork payı, launch debriyaj devri (redline oranı), rf ön yalpa payı, tc çekiş kontrol kayma hedefi, asist drift desteği, cl yere basma, dragK hava direnci çarpanı.
 *  İsteğe bağlı (yoksa eski davranış): esc denge kontrolü gücü, roll/pit yalpa ve kafa atma çarpanı, xb düz frende / xt düz kalkışta ek boyuna tutuş, af yere basmanın ön payı, wait vites sonrası bekleme, sg çift kavramada vites geçerken kalan tork (0.12 üstü: çekiş kesilmez), tcr çekiş kontrolünün gazı geri verme hızı, lag turbo dolma hızı çarpanı, lc kalkış kontrolünün hazır tuttuğu turbo, ie motor+volan ataleti, bm asistin tuttuğu en büyük drift açısı */
export const CAL = {
  simsek:  { eff: 0.82, kf: 0,    launch: 0.50, rf: 0.55, tc: 1.55, assist: 3.6, cl: 0.10, dragK: 1.08, bias: 0.62, rg: 1.05, tall: 0.36 },
  poyraz:  { eff: 1.02, kf: 1,    launch: 0.60, rf: 0.44, tc: 1.25, assist: 2.6, cl: 0.16, dragK: 1.25, bias: 0.66, rg: 1.02, tall: 0.36 },
  kasirga: { eff: 1.03, kf: 0.40, launch: 0.82, rf: 0.52, tc: 1.5,  assist: 3.0, cl: 0.22, dragK: 1.37, bias: 0.62, rg: 1.05, tall: 0.12 },
  bozkurt: { eff: 1.01, kf: 0,    launch: 0.46, rf: 0.57, tc: 1.1,  assist: 3.8, cl: 0.16, dragK: 1.28, bias: 0.60, rg: 1.15, tall: -0.18 },
  kamiq:   { eff: 0.92, kf: 1,    launch: 0.36, rf: 0.58, tc: 1.05, assist: 2.2, cl: 0.02, dragK: 0.94, bias: 0.72, rg: 1.16, tall: 0.36, esc: 5.5, roll: 1.75, pit: 1.6, xb: 0.33, wait: 0.30, sg: 0.35, lag: 0.85, bm: 0.20 },
  f8:      { eff: 0.87, kf: 0,    launch: 0.45, rf: 0.50, tc: 1.10, assist: 3.6, cl: 0.62, dragK: 1.10, bias: 0.56, rg: 1.12, tall: 0.40, roll: 0.55, pit: 0.6, xb: 0.03, af: 0.42, wait: 0.16, sg: 0.45, lag: 2, ie: 0.17, xt: 0.12, tcr: 25, lc: 0.5 },
  mc720:   { eff: 0.83, kf: 0,    launch: 0.5, rf: 0.55, tc: 1.05, assist: 3.4, cl: 0.85, dragK: 1.11, bias: 0.56, rg: 1.16, tall: 0.25, roll: 0.45, pit: 0.5, xb: 0, af: 0.44, wait: 0.16, sg: 0.45, lag: 2.2, ie: 0.16, xt: 0.22, lc: 0.6, tcr: 25 },
  jesko:   { eff: 0.79, kf: 0,    launch: 0.45, rf: 0.55, tc: 1.05, assist: 3.6, cl: 1.45, dragK: 1.08, bias: 0.56, rg: 1.18, tall: 0.05, roll: 0.40, pit: 0.5, xb: 0, af: 0.44, wait: 0.12, sg: 0.70, lag: 1.4, ie: 0.13, xt: 0.05, tcr: 25, lc: 0.4 },
  chiron:  { eff: 0.83, kf: 0.42, launch: 0.5, rf: 0.56, tc: 1.25, assist: 2.8, cl: 0.40, dragK: 1.13, bias: 0.60, rg: 1.12, tall: 0.05, roll: 0.60, pit: 0.7, xb: 0, af: 0.40, wait: 0.18, sg: 0.45, lag: 2, ie: 0.34, xt: 0.13, tcr: 25, lc: 0.6 },
  p911:    { eff: 0.84, kf: 0.33, launch: 0.55, rf: 0.60, tc: 1.30, assist: 3.0, cl: 0.45, dragK: 1.17, bias: 0.55, rg: 1.12, tall: 0.12, roll: 0.55, pit: 0.6, xb: 0, af: 0.38, wait: 0.16, sg: 0.45, lag: 2.5, ie: 0.14, xt: 0.26, tcr: 25, lc: 0.85 },
  svj:     { eff: 0.85, kf: 0.35, launch: 0.6, rf: 0.55, tc: 1.30, assist: 3.0, cl: 1.10, dragK: 1.03, bias: 0.57, rg: 1.12, tall: 0.45, roll: 0.40, pit: 0.45, xb: 0, af: 0.44, wait: 0.20, ie: 0.16, xt: 0.38, tcr: 30 },
};
const smooth = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => atan2(sin(a), cos(a));
function hash(n) { n = sin(n * 127.1) * 43758.5453; return n - Math.floor(n); }
/** Pürüzsüz 1B gürültü, -1..1 */
function noise(x, k) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (hash(i + k) * (1 - u) + hash(i + 1 + k) * u) * 2 - 1; }

class Vehicle {
  constructor(ctx, spec, opt = {}) {
    this.ctx = ctx; this.spec = spec; this.isPlayer = !!opt.isPlayer; this.id = spec.id; const c = this.cal = CAL[spec.id] || CAL.simsek;
    const L = this.L = spec.wheelbase; this.a = L * (1 - spec.front); this.b = L * spec.front; this.off = L / 2 - this.a; // AM, orta noktanın bu kadar önünde
    this.mass = spec.mass; this.Iz = spec.mass * (spec.L ** 2 + spec.W ** 2) / 12 * 1.08; this.hl = spec.L / 2; this.hw = spec.W / 2; this.R = spec.wheelR; this.trackW = spec.W - 0.24;
    this.Iwf = 2 * 0.5 * 21 * this.R ** 2 * 1.5; this.Iwr = this.Iwf * 1.05; this.Ie = c.ie || 0.09 + 0.022 * spec.cyl * (spec.cyl > 6 ? 1.15 : 1);
    this.Tpk = 0; for (const p of spec.torque) this.Tpk = max(this.Tpk, p[1]);
    { const k = (spec.powerMul || 1) ** c.tall; this.gears = spec.gears.map((q, i, A) => q * k ** (-i / (A.length - 1))); } // güçlenince üst vitesler uzar
    this.nG = spec.gears.length; this.kf = c.kf; this.stiff = spec.stiff || 1; this.shiftTime = (spec.shiftTime ?? 0.32);
    this.cEsc = c.esc || 0; this.gRoll = c.roll ?? 1; this.gPit = c.pit ?? 1; this.xb = c.xb || 0; this.xt = c.xt || 0; this.lc = c.lc || 0; this.tcR = c.tcr || 9; this.af = c.af ?? 0.45; this.wait = c.wait ?? 0.45; this.sg = c.sg ?? 0.12; this.lagK = c.lag ?? 1; this.bm = c.bm ?? (c.kf < 0.5 ? 0.62 : c.kf < 1 ? 0.48 : 0.36);
    this.nitK = min(1, sqrt(700 / spec.power)); // 700 hp üstünde nitro katkısı kısılır
    this.drag = 0.5 * 1.2 * spec.cd * spec.area * c.dragK; this.down = 0.5 * 1.2 * c.cl * spec.area;
    // en uygun yükseltme devirleri
    this.upR = []; for (let i = 0; i < this.nG - 1; i++) { const q = this.gears[i + 1] / this.gears[i]; let r = spec.redline * 0.975; for (let n = spec.redline * 0.6; n < r; n += 50) if (this.torqueAt(n) < this.torqueAt(n * q) * q) { r = n; break; } this.upR.push(r); }
    this.x = this.y = this.z = this.yaw = this.pitch = this.roll = this.vx = this.vz = this.speed = this.fwdSpeed = this.yawRate = this.s = this.d = 0;
    this.rpm = spec.idle; this.gear = 1; this.throttle = this.brake = this.steerAngle = 0; this.hand = false; this.nitro = 1; this.nitroOn = false; this.boost = 0; this.slipF = this.slipR = this.drift = 0;
    this.wheelSpin = [0, 0, 0, 0]; this.wheelY = [0, 0, 0, 0]; this.lateralG = this.longG = 0; this.airborne = this.onShoulder = this.limiter = false; this.auto = true; this.pitchRoad = 0; this.heave = 0; this.side = 1; this.wallContact = false; this.clutchSlip = 0;
    this.wf = this.wr = 0; this.we = spec.idle / RPM; this.p = {}; this._lag = 0; this._ev = { up: true };
    this._reset(); this._good = new Float64Array(6);
    this._state = { steer: 0, spin: this.wheelSpin, wheelY: this.wheelY, brake: 0, reverse: false, headlights: true, nitro: false, pitch: 0, roll: 0, heave: 0, rpm01: 0, time: 0 };
  }
  _reset() {
    this.yawRate = 0; this.r = 0; this.ax = this.ay = 0; this.lim = this.jf = this.jr = this.lastF = 0; this.thr = 0; this.cut = 1; this.shiftT = 0; this.shiftWait = 0; this.revHold = 0; this.limT = 0; this.vy = 0; this.pv = this.rv = this.hv = 0; this.pitch = this.roll = this.heave = 0; this.dAct = 0; this.handT = 0; this.scrapeT = 0; this.crashT = 0; this.slopeF = null; this.slopeAcc = 0; this.jd = [0, 0]; this.jBridge = 0; this.boost = 0; this.wasAir = 0; this.wallN = 0; this.keyT = 1; this.hb = false; this.catT = 0; this.kLn = this.vLn = 0; this._ext = null; this._lag = 0; this.rhoF = this.rhoR = this.kSF = this.kSR = this.drift = 0; this.slipF = this.slipR = 0; this.bumpT = 0;
  }
  torqueAt(r) { const T = this.spec.torque; if (r <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (r <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]); } const e = T[T.length - 1]; return max(0, e[1] * (1 - (r - e[0]) / 1500)); }
  ratio(g) { return (g > 0 ? this.gears[g - 1] : g < 0 ? -this.gears[0] * 0.95 : 0) * this.spec.final; }
  place(s, d, dir = 1, speed = 0) {
    const T = this.ctx.track; this.side = d >= 0 ? 1 : -1; s = clamp(s, 25, T.length - 25);
    const lo = T.halfGap(s) + 0.6 + this.hw, hi = T.outer(s, this.side) - 0.4 - this.hw; d = this.side * clamp(abs(d), lo, max(lo, hi));
    const f = T.pos(s, d, {}); this._reset(); this.x = f.x; this.z = f.z; this.y = f.y; this.yaw = atan2(f.tx * dir, f.tz * dir); this.vx = sin(this.yaw) * speed; this.vz = cos(this.yaw) * speed; this.s = s; this.d = d; this.speed = abs(speed); this.fwdSpeed = speed; this.pitchRoad = -atan(f.slope * dir);
    this.wf = this.wr = speed / this.R; this.gear = 1; for (let i = 1; i < this.nG; i++) if (abs(speed) / this.R * this.ratio(i) * RPM > this.spec.redline * 0.66) this.gear = i + 1;
    this.we = max(this.spec.idle / RPM, this.wr * this.ratio(this.gear)); this.rpm = this.we * RPM; this.steerAngle = 0; this.throttle = this.brake = 0; this.hand = this.nitroOn = this.limiter = this.airborne = false; this.drift = 0; this._save();
  }
  _save() { const g = this._good; g[0] = this.x; g[1] = this.z; g[2] = this.yaw; g[3] = this.s; g[4] = this.d; g[5] = this.y; }
  _shift(g) {
    if (g === this.gear) return; const up = g > this.gear; this.gear = g; this.shiftT = g === 0 ? 0.05 : up ? this.shiftTime : this.shiftTime * 0.7; this.shiftWait = this.shiftT + (up ? this.wait : 0.18); this.ctx.events?.emit('shift', { gear: g, up, player: this.isPlayer, v: this });
  }
  /** Dış darbe (trafik/rakip çarpması): n yönünde `imp` N·s. px,pz verilirse dönme de uygulanır. */
  onHit(imp, nx, nz, rel = 0, px, pz) {
    this._unlerp(); this.vx += imp * nx / this.mass; this.vz += imp * nz / this.mass;
    if (px !== undefined) { const rx = px - this.x, rz = pz - this.z; this.r = clamp(this.r - clamp((rz * nx - rx * nz) * imp / this.Iz, -1.6, 1.6), -5, 5); }
  }
  _unlerp() { const e = this._ext; if (e) { if (this.x === e[0] && this.z === e[1] && this.yaw === e[2]) { this.x = e[3]; this.z = e[4]; this.yaw = e[5]; } this._ext = null; } }

  step(dt, c) {
    const ctx = this.ctx, S = this.spec, T = ctx.track, R = this.R, m = this.mass, cal = this.cal; this._unlerp(); this._lag = max(this._lag - dt, -0.2);
    if (this.isPlayer) this.auto = ctx.profile?.settings?.auto ?? true;
    let cs = +c.steer || 0, ct = clamp(+c.throttle || 0, 0, 1), cb = clamp(+c.brake || 0, 0, 1); cs = clamp(cs, -1, 1); const hand = !!c.hand;
    // ---- gövde ekseni
    let sy = sin(this.yaw), cy = cos(this.yaw); const u0 = this.vx * sy + this.vz * cy, w0 = -this.vx * cy + this.vz * sy, spd = hypot(u0, w0);
    // ---- geri vites / vites mantığı
    this.shiftT = max(0, this.shiftT - dt); this.shiftWait = max(0, this.shiftWait - dt); let g = this.gear;
    if (g >= 0) { if (cb > 0.3 && ct < 0.1 && u0 < 0.6 && !hand) { this.revHold += dt; if (this.revHold > 0.22) this._shift(-1); } else this.revHold = 0; }
    else if (ct > 0.1 && cb < 0.1 && u0 > -0.8) { this._shift(1); this.revHold = 0; }
    g = this.gear; const wet = ctx.uniforms?.uWet?.value ?? 0, rev = g < 0; let thrIn = rev ? cb : ct, brk = rev ? ct : cb;
    const roadRpm = abs(u0) / R * abs(this.ratio(g || 1)) * RPM;
    if (g > 0 && this.auto) {
      if (this.shiftWait <= 0) {
        const up = g < this.nG ? this.upR[g - 1] : 1e9, part = 0.45 + 0.55 * smooth(max(thrIn, this.nitroOn ? 1 : 0), 0.1, 0.85), dn = g > 1 ? roadRpm * this.gears[g - 2] / this.gears[g - 1] : 1e9, sliding = abs(this.drift) > 0.22;
        if (g < this.nG && ((this.rpm > up * part && roadRpm > up * part * 0.8 && !sliding && !hand && u0 > 0) || (this.limT > 0.45 && roadRpm > S.redline * 0.5))) this._shift(g + 1);
        else if (g > 1 && dn < this.upR[g - 2] * (thrIn > 0.6 ? 0.80 : brk > 0.2 ? 0.66 : 0.40)) this._shift(g - 1);
      }
    } else if (!this.auto) {
      if (c.shiftUp && g < this.nG) this._shift(g + 1);
      else if (c.shiftDown && g > -1) { const n = g - 1; if (n > 0 ? roadRpm * this.gears[n - 1] / this.gears[g - 1] < S.redline * 1.03 : n === 0 || u0 < 1.5) this._shift(n); }
      else if (g === 0 && ct > 0.5 && this.we * RPM < S.idle * 1.2 && u0 > -0.5 && spd < 1) this._shift(1);
    }
    g = this.gear; const shifting = this.shiftT > 0; if (rev && u0 < -13) thrIn *= max(0, 1 - (-13 - u0) / 2);
    this.thr += (thrIn - this.thr) * (1 - exp(-dt * (thrIn > this.thr ? 14 : 20))); if (this.thr < 0.002) this.thr = 0;
    this.throttle = this.thr; this.brake = brk; this.hand = hand;
    // ---- nitro
    const cap = S.nitroCap || 0; this.nitroOn = !!c.nitro && cap > 0 && this.nitro > (this.nitroOn ? 0 : 0.04) && ct > 0.3 && g > 0 && u0 > 3;
    if (this.nitroOn) this.nitro = max(0, this.nitro - dt / (2.4 + cap * 1.3)); else if (cap > 0) this.nitro = min(1, this.nitro + dt * (0.012 + 0.0005 * spd + 0.09 * smooth(abs(this.drift), 0.15, 0.5) * smooth(spd, 8, 16))); else this.nitro = 0;
    // ---- turbo
    const rn = this.rpm / S.redline, bt = S.turbo > 0 ? this.thr * max(smooth(rn, 0.22, 0.52), this.lc * (1 - smooth(spd, 8, 16)) * (ct > 0.9 && g === 1 ? 1 : 0)) * (shifting ? 0.55 : 1) : 0; this.boost += (bt - this.boost) * (1 - exp(-dt * (bt > this.boost ? (1.8 + 4 * rn) * this.lagK : 7)));
    const turboMul = S.turbo > 0 ? 1 - min(0.42, 0.40 * S.turbo) * (1 - this.boost) : 1, nitMul = this.nitroOn ? 1 + ((S.nitroPower || 1.1) - 0.88) * this.nitK : 1;
    // ---- drift etkinliği, direksiyon
    const beta = spd > 2.5 && u0 > -1 ? atan2(w0, max(u0, 0.01)) : 0; this.handT = hand ? 0.7 : max(0, this.handT - dt);
    const wantD = smooth(abs(beta), 0.10, 0.26) * smooth(spd, 5, 9) * (u0 > 0 ? 1 : 0); this.dAct += (wantD - this.dAct) * (1 - exp(-dt * 10));
    const r = this.r, muW = 1 - 0.21 * wet - 0.05 * wet * smooth(spd, 35, 75), mu = S.mu * muW;
    // oyuncu yardımları (c.as): rakipler, pilot ve ölçümlerde yok
    const A = c.as || null, own = A && !A.abs ? REAL[this.id] || STOCK : STOCK; if (hand) this.hb = true; else if (this.handT <= 0 && this.dAct < 0.15) this.hb = false;
    // niyet: gaz (yüksek hızda sayılmaz) ya da el freni -> sürücü drifti sürdürmek istiyor; yoksa araç kendini toplar
    const intent = max(smooth(this.thr, 0.15, 0.5) * (this.kf === 1 ? 0.3 : 1) * (1 - smooth(spd, 31, 41)) * (A && !this.hb ? A.pwr : 1), smooth(this.handT, 0, 0.3));
    const vfl = w0 + this.a * r, bf = spd > 3 && u0 > 1 ? atan2(vfl, u0) : 0;
    const frac = 1.08 - 0.70 * smooth(spd, 8, 62); if (A) cs = this._assist(dt, A, cs, u0 > 2 ? spd : 0, spd, beta, mu, frac);
    const into = this.wallN * cs > 0 ? 0.5 : 1, lim = into * (1 - 0.65 * smooth(abs(beta), 0.05, 0.18) * (1 - intent)) * min(S.steer, this.L * mu * G * 0.92 / max(spd * spd, 4) + APF * frac), csG = (A ? A.cs : 0.72) * this.dAct + 0.25 * (1 - this.dAct) * smooth(abs(bf), 0.03, 0.10);
    const dTgt = clamp(cs * lim * (1 - 0.35 * this.dAct * (cs * bf > 0 ? 1 : 0)) + bf * csG, -S.steer, S.steer); this.steerAngle += (dTgt - this.steerAngle) * (1 - exp(-dt * 16));
    const de = this.steerAngle, sd = sin(de), cd = cos(de);
    // ---- yol eğimi
    const P = this.p, along = P.tx === undefined ? 1 : sy * P.tx + cy * P.tz, slope = this.slopeF ?? 0, Fgx = P.tx === undefined ? 0 : -m * G * slope * P.tx, Fgz = P.tx === undefined ? 0 : -m * G * slope * P.tz;
    // ---- düşey yükler
    const air = this.airborne, gv = air ? 0 : clamp(G + this.slopeAcc, 0.35 * G, 1.7 * G), dn = this.down * spd * spd, h = S.cgH, tx = m * this.ax * h / this.L;
    const Nf = air ? 0 : max(m * 0.05 * G, m * gv * this.b / this.L - tx + dn * this.af), Nr = air ? 0 : max(m * 0.05 * G, m * gv * this.a / this.L + tx + dn * (1 - this.af));
    const lt = this.ay * h * m / this.trackW, qF = min(1, abs(lt) * cal.rf * 2 / max(Nf, 1)), qR = min(1, abs(lt) * (1 - cal.rf) * 2 / max(Nr, 1));
    const sh = (this.onShoulder ? 0.94 : 1) * (1 + (this.xb * brk + this.xt * this.thr * (1 - smooth(spd, 24, 48))) * (1 - smooth(abs(this.ay), 1.5, 6))), Df = mu * sh * Nf * (1 - 0.13 * qF * qF), Dr = mu * sh * Nr * (1 - 0.13 * qR * qR) * (hand ? 0.94 : cal.rg);
    // ---- çekiş kontrolü (kayma hedefi); drift ve el freninde gevşer
    const rwd = this.kf < 0.5; let tcT = own.tc ? cal.tc + (rwd ? 1.9 : 0.3) * smooth(abs(cs), 0.35, 0.9) * smooth(30 - spd, 0, 14) + (rwd ? 3.4 : 1.4) * max(this.dAct, this.handT > 0 ? 1 : 0) : 1e3;
    if (A && A.tc && !this.hb) tcT = min(tcT, A.tc);
    const qd = rev ? -1 : 1, qb = u0 < -0.5 ? -1 : 1, dsl = this.kf === 1 ? this.kSF * qd : this.kf === 0 ? this.kSR * qd : max(this.kSF * qd, this.kSR * qd), cT = clamp(1 - (dsl - tcT) * 0.7, 0.06, 1); this.cut += (cT - this.cut) * (1 - exp(-dt * (cT < this.cut ? 40 : this.tcR)));
    // ---- limitör
    if (this.rpm > S.redline) this.lim = 0.055; this.lim = max(0, (this.lim || 0) - dt); this.limiter = this.lim > 0; this.limT = this.limiter ? this.limT + dt : max(0, this.limT - dt * 2);
    // ---- fren
    const Bt = brk * S.brake * m * G * 1.22 * R, abF = clamp(1 - (max(0, -this.kSF * qb) - 0.95) * 0.9, 0.12, 1), abR = clamp(1 - (max(0, -this.kSR * qb) - 0.8) * 1.0, 0.1, 1);
    let Bf = Bt * cal.bias, Br = Bt * (1 - cal.bias); if (spd > 3 && own.abs) { Bf = min(Bf * abF, Df * R * 1.06); Br = min(Br * abR, Dr * R * 1.0); } if (hand) Br += 1.5 * m * G * R * 0.6;
    const hd = dt / SUB, If = this.Iwf, Ir = this.Iwr, Gr = (shifting && this.sg <= 0.12) || g === 0 ? 0 : this.ratio(g), kf = this.kf, kr = 1 - kf, eff = cal.eff, idle = S.idle / RPM, red = S.redline / RPM;
    const arc = A ? A.arc : 1, esc = max(this.cEsc, A ? A.esc * (this.hb ? 0.5 : 1) : 0) * (this.handT > 0 ? 0 : 1) * smooth(spd, 5, 10), roll = 0.012 * m * G; let ux = this.vx, uz = this.vz, om = this.r, yaw = this.yaw, x = this.x + sy * this.off, z = this.z + cy * this.off, aX = 0, aY = 0, rhF = 0, rhR = 0, kSF = 0, kSR = 0, svF = 0, svR = 0, we = this.we, wf = this.wf, wr = this.wr, slipC = 0;
    for (let k = 0; k < SUB; k++) {
      sy = sin(yaw); cy = cos(yaw); const u = ux * sy + uz * cy, w = -ux * cy + uz * sy, spk = hypot(u, w);
      const vF = w + this.a * om, uF = u * cd + vF * sd, wF = -u * sd + vF * cd, vR = w - this.b * om;
      const dF = max(abs(uF), 3), dR = max(abs(u), 3);
      const sxF = (wf * R - uF) / dF / KPK, syF = wF / dF / APF, sxR = (wr * R - u) / dR / KPK, syR = vR / dR / APR, rF = hypot(sxF, syF), rR = hypot(sxR, syR);
      const gF = rF < 0.01 ? CF * BF : sin(CF * atan(BF * rF)) / rF, gR = rR < 0.01 ? CR * BR : sin(CR * atan(BR * rR)) / rR; // sekant sertlik
      const KF = Df * gF / KPK / dF, KR = Dr * gR / KPK / dR; // N / (m/s)
      // motor + debriyaj (örtük)
      const rp = we * RPM; let Te = this.torqueAt(rp) * this.thr * turboMul * nitMul * this.cut * (this.limiter ? 0 : 1) * (shifting ? this.sg : 1) - (0.05 + 0.11 * we / red) * this.Tpk * (1 - this.thr);
      if (we < idle) Te = max(Te, 0) + (idle - we) * 3; const we0 = we + hd * Te / this.Ie;
      const IF = If + hd * R * R * KF, IR = Ir + hd * R * R * KR; let nf = (If * wf + hd * R * KF * uF) / IF, nr = (Ir * wr + hd * R * KR * u) / IR, Tc = 0;
      if (Gr !== 0 && !(hand && kr > 0)) {
        const wd = Gr * (kf * nf + kr * nr), wl = red * cal.launch * (0.45 + 0.55 * this.thr), q = clamp((we0 - idle * 0.92) / max(1, wl - idle), 0, 1.4), cp = this.Tpk * 1.9 * nitMul * max(q * q, smooth(wd, idle * 1.15, idle * 1.8));
        Tc = clamp((we0 - wd) / (hd * (1 / this.Ie + Gr * Gr * (kf * kf / IF + kr * kr / IR))), -cp, cp); slipC = we0 - wd; const Tw = Tc * Gr * (Tc > 0 ? eff : 1);
        nf += hd * kf * Tw / IF; nr += hd * kr * Tw / IR;
        if (kf > 0 && kf < 1) { const Tl = clamp((nf - nr) / (hd * (1 / IF + 1 / IR)), -260 - 0.35 * abs(Tw), 260 + 0.35 * abs(Tw)); nf -= hd * Tl / IF; nr += hd * Tl / IR; }
      }
      we = clamp(we0 - hd * Tc / this.Ie, idle * 0.7, red * 1.12);
      const bF = hd * Bf / IF, bR = hd * Br / IR; nf = abs(nf) <= bF ? 0 : nf - sign(nf) * bF; nr = abs(nr) <= bR ? 0 : nr - sign(nr) * bR; wf = nf; wr = nr;
      let FxF = KF * (wf * R - uF), FyF = -Df * gF * syF, FxR = KR * (wr * R - u), FyR = -Dr * gR * syR; { const q = hypot(FxF, FyF); if (q > Df) { FxF *= Df / q; FyF *= Df / q; } const e = hypot(FxR, FyR); if (e > Dr) { FxR *= Dr / e; FyR *= Dr / e; } }
      let Fe = 0; const Fl = FxF * cd - FyF * sd + FxR - (this.drag * spk + roll / max(spk, 1)) * u, Fs = FxF * sd + FyF * cd + FyR - this.drag * 1.3 * spk * w;
      let Mz = this.a * (FxF * sd + FyF * cd) - this.b * FyR;
      // destek: sabit yaw sönümü + drift açısı tutucu
      if (u > 2 && !air) {
        Mz -= this.Iz * om * 0.35;
        if (this.dAct > 0.01) { const b = atan2(w, u), bm = this.bm, bt = intent * (cs * b < 0 ? -cs * bm : abs(cs) < 0.2 ? b * 0.25 : 0), rC = Fs / m / max(spk, 4), rd = rC - 1.9 * (bt - b), lim2 = 1 + 2 * smooth(abs(b), 0.75, 1.15);
          Mz += arc * clamp(this.Iz * cal.assist * this.dAct * lim2 * (rd - om), -0.42 * m * G * this.L, 0.42 * m * G * this.L) * (hand ? 0.45 : 1); }
        // ESC: el freni yokken burun fazla dönerse tek teker freniyle toparlar
        if (esc > 0) { const b = atan2(w, u), q = smooth(abs(b), 0.045, 0.11); if (q > 0) { Mz += clamp(this.Iz * esc * q * (Fs / m / max(spk, 4) + 2.2 * b - om), -0.30 * m * G * this.L, 0.30 * m * G * this.L); Fe = 0.10 * m * G * q; } }
      }
      const ax = ((Fl - Fe) * sy - Fs * cy + Fgx) / m, az = ((Fl - Fe) * cy + Fs * sy + Fgz) / m; ux += ax * hd; uz += az * hd; om = clamp(om + Mz / this.Iz * hd, -5, 5); yaw -= om * hd; x += ux * hd; z += uz * hd;
      aX += Fl / m / SUB; aY += Fs / m / SUB; rhF += rF / SUB; rhR += rR / SUB; kSF += sxF / SUB; kSR += sxR / SUB; svF += hypot(wf * R - uF, wF) / SUB; svR += hypot(wr * R - u, vR) / SUB;
    }
    // ---- durağan tutma: titreşimsiz park
    const sp1 = hypot(ux, uz); if (sp1 < 0.35 && this.thr < 0.03 && abs(om) < 0.5) { const q = sp1 < 0.06 ? 0 : exp(-dt * 12); ux *= q; uz *= q; om *= q; if (q === 0) { wf = wr = 0; aX = aY = 0; } }
    if (Gr === 0 || shifting) slipC = 0; this.clutchSlip = slipC; this.we = we; this.rpm = we * RPM; this.wf = wf; this.wr = wr; this.vx = ux; this.vz = uz; this.r = om; this.yaw = wrap(yaw); sy = sin(this.yaw); cy = cos(this.yaw); this.x = x - sy * this.off; this.z = z - cy * this.off;
    const kA = 1 - exp(-dt * 16); this.ax += (aX - this.ax) * kA; this.ay += (aY - this.ay) * kA; this.kSF = kSF; this.kSR = kSR; this.rhoF = rhF; this.rhoR = rhR;
    const kS = 1 - exp(-dt * 18); this.slipF += (clamp((rhF - 0.95) * 0.75, 0, 1.5) * smooth(svF, 0.8, 3.5) * (air ? 0 : 1) - this.slipF) * kS; this.slipR += (clamp((rhR - 0.95) * 0.75, 0, 1.5) * smooth(svR, 0.8, 3.5) * (air ? 0 : 1) - this.slipR) * kS;
    this._walls(dt); this._bodies(dt); this._road(dt, along);
    // ---- NaN emniyeti
    if (!(isFinite(this.x + this.z + this.vx + this.vz + this.yaw + this.r + this.we + this.wf + this.wr + this.y))) { const q = this._good; this._reset(); this.x = q[0]; this.z = q[1]; this.yaw = q[2]; this.s = q[3]; this.d = q[4]; this.y = q[5]; this.vx = this.vz = this.wf = this.wr = this.steerAngle = 0; this.we = idle; this.rpm = S.idle; this.nitro = isFinite(this.nitro) ? this.nitro : 0; T.project(this.x, this.z, this.s, P); } else this._save();
    sy = sin(this.yaw); cy = cos(this.yaw); this.speed = hypot(this.vx, this.vz); this.fwdSpeed = this.vx * sy + this.vz * cy; const wl = -this.vx * cy + this.vz * sy; this.yawRate = -this.r; this.lateralG = this.ay / G; this.longG = this.ax / G; this.drift = this.speed > 3 && this.fwdSpeed > -1 ? atan2(wl, max(this.fwdSpeed, 0.01)) : 0;
    const q = this.wheelSpin, dw = this.r * this.trackW * 0.5 / R; q[0] = (q[0] + (this.wf + (wf ? dw : 0)) * dt) % (2 * PI); q[1] = (q[1] + (this.wf - (wf ? dw : 0)) * dt) % (2 * PI); q[2] = (q[2] + (this.wr + (wr ? dw : 0)) * dt) % (2 * PI); q[3] = (q[3] + (this.wr - (wr ? dw : 0)) * dt) % (2 * PI);
  }

  /** Oyuncu direksiyonu: `cs` istenen yanal tutuş kesri (-1..1). Lastik eğrisi tersine çevrilip direksiyon kesrine dönüştürülür, böylece tepki her hızda ve araçta doğrusal olur.
   *  Üstüne seviyeye göre yalpa sönümü, yola paralel tutma ve kaymada aşırı ters direksiyon törpüsü eklenir. Tutuş sınırı değişmez: sonuç yine -1..1 arası direksiyondur. */
  _assist(dt, A, cs, fwd, spd, beta, mu, frac) {
    const T = this.ctx.track, P = this.p, S = this.spec, hi = smooth(fwd, 8, 16); this.keyT = abs(cs) > 0.02 ? 0 : this.keyT + dt; let F = cs;
    // kaymaya karşı kırılan direksiyon: araç toparlanırken tuş hâlâ basılıysa öbür yana savurmasın
    if (A.cat) { if (this.hb && this.handT > 0 || cs * beta <= 0 && this.dAct > 0.3 || abs(cs) < 0.02) this.catT = 0; else if (cs * beta > 0 && this.dAct > 0.3) this.catT = 0.45; else this.catT = max(0, this.catT - dt); if (this.catT > 0) F *= A.cat; }
    if (A.lane && P.tx !== undefined && !this.wallContact && fwd > 8) {
      const vs = this.vx * P.tx + this.vz * P.tz, q = vs >= 0 ? 1 : -1; let vr = (this.vx * P.nx + this.vz * P.nz) * q; const a = 1 - smooth(abs(vr) / spd, 0.10, 0.25), calm = a * hi * (1 - smooth(abs(beta), 0.06, 0.12));
      if (calm > 0) {
        const f0 = this._f0 || (this._f0 = {}), f1 = this._f1 || (this._f1 = {}), sa = this.s + q * spd * 0.30, hs = 14 + spd * 0.3; T.frame(sa - hs, f0); T.frame(sa + hs, f1); // harita verisi desimetre adımlı: geniş aralık + süzgeç, yoksa yüksek hızda direksiyon titrer
        const k0 = atan2(f0.tx * f1.tz - f0.tz * f1.tx, f0.tx * f1.tx + f0.tz * f1.tz) / (2 * hs) * q; this.kLn += (k0 - this.kLn) * (1 - exp(-dt * 5)); this.vLn += (vr - this.vLn) * (1 - exp(-dt * 9)); const k = this.kLn; vr = this.vLn;
        let want = 0; if (A.ctr && T.inner) { const ad = this.d * this.side, n = max(1, T.laneCount(this.s, this.side)), i = clamp(Math.round((ad - T.inner(this.s)) / T_LANE - 0.5), 0, n - 1); want = clamp(((T.inner(this.s) + (i + 0.5) * T_LANE) - ad) * this.side * q * 0.5, -0.5, 0.5) * A.ctr; }
        const m = mu * G, cap = A.max; F += clamp(k * spd * spd / m * A.lane, -cap, cap) * calm * (1 - abs(cs)) + clamp(-(vr - want) * A.damp / m, -cap, cap) * calm * smooth(this.keyT, 0, 0.25);
      }
    }
    F = clamp(F, -1, 1); const f = abs(F), geo = min(S.steer, this.L * mu * G * 0.92 / max(spd * spd, 4)), slip = APF * frac, lim = min(S.steer, geo + slip); let de = sign(F) * (f * geo * (1 + this.down * spd * spd / (this.mass * G)) + slip * Math.tan(Math.asin(min(f, 1)) / CF) / BF);
    if (A.yd) de -= clamp(A.yd * (this.r - F * mu * (G + this.down * spd * spd / this.mass) / max(spd, 6)), -0.5 * slip, 0.5 * slip) * hi * (1 - this.dAct) * (1 - f * f);
    return clamp(de / lim, -1, 1);
  }

  /** Yol yüzeyi, eğim, süspansiyon, derzler */
  _road(dt, along0) {
    const T = this.ctx.track, P = T.project(this.x, this.z, this.s, this.p), k = this.stiff; this.s = P.s; this.d = P.d; const y = P.y + T.camber(P.s, P.d), sy = sin(this.yaw), cy = cos(this.yaw), al = sy * P.tx + cy * P.tz, vs = this.vx * P.tx + this.vz * P.tz;
    const o = this.slopeF; if (o === null) { this.slopeF = P.slope; this.slopeAcc = 0; this.y = y; } else { this.slopeF += (P.slope - o) * (1 - exp(-dt * 14)); const acc = clamp((this.slopeF - o) / dt * vs, -14, 14); this.slopeAcc += (acc - this.slopeAcc) * (1 - exp(-dt * 12)); }
    // havalanma: yol altımızdan g'den hızlı kaçarsa
    const rv = this.slopeF * vs; if (this.airborne) { this.vy -= G * dt; this.y += this.vy * dt; this.wasAir += dt; if (this.y <= y) { const f = max(0, rv - this.vy); this.y = y; this.airborne = false; this.hv -= min(2.2, f * 0.6); if (this.wasAir > 0.12 || f > 1.2) this.ctx.events?.emit('land', { force: f, player: this.isPlayer, v: this }); this.vy = rv; } }
    else { this.vy = rv; this.y = y; this.wasAir = 0; if (this.slopeAcc < -G * 1.02) this.airborne = true; }
    this.pitchRoad = -atan(this.slopeF * al); const ad = abs(P.d); this.onShoulder = ad > T.outer(P.s, this.side) - 2.4 - this.hw * 0.4;
    // pürüz + derz
    const sp = this.speed, amp = (0.0035 + (this.onShoulder ? 0.004 : 0)) * smooth(sp, 0.5, 6), W = this.wheelY, dir = al >= 0 ? 1 : -1, hx = this.L / 2 * dir, onB = T.isBridge(P.s); let kick = 0;
    for (let i = 0; i < 4; i++) { const f = i < 2, xs = P.s + (f ? hx : -hx), lane = (i & 1) + (f ? 0 : 0.03); W[i] = amp * (noise(xs * 0.9, lane * 57) + 0.5 * noise(xs * 2.7, lane * 91 + 7)); }
    for (let i = 0; i < 2; i++) { const n = Math.floor((P.s + (i ? -hx : hx)) / JOINT); if (n !== this.jd[i]) { if (onB && sp > 3 && abs(n - this.jd[i]) === 1) { kick = smooth(sp, 3, 40); (i ? (this.jr = 1) : (this.jf = 1)); this.pv += (i ? 1 : -1) * 0.16 * kick / sqrt(k); this.hv += 0.10 * kick; if (this.isPlayer) this.ctx.events?.emit('joint', { force: kick, front: !i }); } this.jd[i] = n; } }
    const dj = exp(-dt * 30); this.jf = (this.jf || 0) * dj; this.jr = (this.jr || 0) * dj; W[0] += this.jf * 0.018; W[1] += this.jf * 0.018; W[2] += this.jr * 0.018; W[3] += this.jr * 0.018;
    // gövde: 2. mertebe yay-sönüm (pitch/roll/heave)
    const wp = 10.5 * sqrt(k), wr = 10 * sqrt(k), wh = 11 * sqrt(k), zt = 0.42 + 0.05 * k, tp = clamp(-this.ax / G * 0.040 * this.gPit / k, -0.055, 0.06), tr = clamp(-this.ay / G * 0.062 * this.gRoll / k, -0.10, 0.10), th = -min(0.05, (this.down * sp * sp / this.mass + clamp(this.slopeAcc, -9, 9)) / (wh * wh)), bn = (W[0] + W[1] - W[2] - W[3]) * 0.5 / this.L, br = (W[0] + W[2] - W[1] - W[3]) * 0.5 / this.trackW, bh = (W[0] + W[1] + W[2] + W[3]) * 0.25;
    this.pv += ((tp - bn - this.pitch) * wp * wp - 2 * zt * wp * this.pv) * dt; this.pitch = clamp(this.pitch + this.pv * dt, -0.12, 0.12); this.rv += ((tr + br - this.roll) * wr * wr - 2 * zt * wr * this.rv) * dt; this.roll = clamp(this.roll + this.rv * dt, -0.14, 0.14); this.hv += ((th + bh - this.heave) * wh * wh - 2 * zt * wh * this.hv) * dt; this.heave = clamp(this.heave + this.hv * dt, -0.09, 0.09);
  }

  /** Bariyerler: orta refüj ve dış duvar. Dört köşe, ardışık itki. */
  _walls(dt) {
    const T = this.ctx.track, P = T.project(this.x, this.z, this.s, this.p), sd = this.side; this.s = P.s; this.d = P.d; this.crashT = max(0, this.crashT - dt); this.scrapeT = max(0, this.scrapeT - dt);
    const s = P.s, ad = P.d * sd, ext = this.hl + 0.35; let lo = T.halfGap(s) + 0.5, hi = T.outer(s, sd) - 0.3; this.wallContact = false; this.wallN = 0;
    const endS = s < 22 ? 1 : s > T.length - 22 ? -1 : 0; if (endS) { const lim = endS > 0 ? 22 : T.length - 22, pen = (lim - s) * endS; this.x += P.tx * pen * endS; this.z += P.tz * pen * endS; const vt = (this.vx * P.tx + this.vz * P.tz) * endS; if (vt < 0) { this.vx -= P.tx * vt * endS * 1.15; this.vz -= P.tz * vt * endS * 1.15; if (vt < -1.5) this._crash(-vt, this.x, this.z, 'wall'); } T.project(this.x, this.z, this.s, P); }
    if (ad - lo > ext + 0.4 && hi - ad > ext + 0.4) return;
    const sy = sin(this.yaw), cy = cos(this.yaw), nx = P.nx * sd, nz = P.nz * sd, m = this.mass, I = this.Iz; let px = 0, pz = 0, best = 0, bn = 0, hitV = 0, cx = 0, cz = 0, cn = 0, tan = 0;
    const gx = this.x + sy * this.off, gz = this.z + cy * this.off; let om = -this.r; // dünya: v = om × r  ->  (om*rz, -om*rx)
    const dn = abs(this.vx * nx + this.vz * nz);
    for (let i = 0; i < 4; i++) {
      const lx = i < 2 ? this.hl : -this.hl, ly = i & 1 ? this.hw : -this.hw, ox = sy * lx - cy * ly, oz = cy * lx + sy * ly, ds = ox * P.tx + oz * P.tz, dc = ad + ox * nx + oz * nz, sc = s + ds, l = T.halfGap(sc) + 0.5, h = T.outer(sc, sd) - 0.3, inn = l - dc, out = dc - h, w = inn > out ? 1 : -1, pen = max(inn, out); if (pen <= 0) continue;
      // duvar normali (genişlik değişimlerinde eğik)
      const sl = w > 0 ? (T.halfGap(sc + 3) - T.halfGap(sc - 3)) / 6 : (T.outer(sc + 3, sd) - T.outer(sc - 3, sd)) / 6; let Nx = (nx - P.tx * sl) * w, Nz = (nz - P.tz * sl) * w; const q = hypot(Nx, Nz); Nx /= q; Nz /= q;
      const rx = this.x + ox - gx, rz = this.z + oz - gz, vx = this.vx + om * rz, vz = this.vz - om * rx, vn = vx * Nx + vz * Nz; if (pen > best) { best = pen; bn = w; px = Nx; pz = Nz; }
      cx += this.x + ox; cz += this.z + oz; cn++;
      if (vn < 0) {
        const rn = rz * Nx - rx * Nz, e = vn < -1.5 ? clamp(0.30 + vn * 0.014, 0.05, 0.25) : 0, j = -(1 + e) * vn / (1 / m + rn * rn / I), tX = -Nz, tZ = Nx, vt = vx * tX + vz * tZ, rt = rz * tX - rx * tZ, mf = -vn > 7 ? 0.36 : 0.11, jt = clamp(-vt / (1 / m + rt * rt / I), -mf * j, mf * j);
        this.vx += (j * Nx + jt * tX) / m; this.vz += (j * Nz + jt * tZ) / m; om += (rn * j + rt * jt) / I; hitV = max(hitV, -vn); tan = max(tan, abs(vt));
      } else tan = max(tan, abs(vx * -Nz + vz * Nx));
    }
    if (!cn) return; this.wallContact = true; this.wallN = -bn * sd * (sy * P.tx + cy * P.tz >= 0 ? 1 : -1); /* + : duvar aracın sağında */ this.x += px * best; this.z += pz * best; P.d += sd * bn * best; cx /= cn; cz /= cn;
    // sıyırma: aracı duvara paralel hizala
    const al = sy * P.tx + cy * P.tz, sp = hypot(this.vx, this.vz); if (sp > 4) { const dir = al >= 0 ? 1 : -1, er = wrap(atan2(P.tx * dir, P.tz * dir) - this.yaw), into = er * dir * sd * bn; /* >0: burun duvara dönük */ if (abs(er) < 0.6) { om += (clamp(er * 4, -1.2, 1.2) - om) * (1 - exp(-dt * (hitV > 5 ? 3 : 9))); } const f = exp(-dt * (0.05 + 0.10 * smooth(dn, 0, 2))); this.vx *= f; this.vz *= f; }
    this.r = clamp(-om, -4.5, 4.5);
    if (hitV > 1.3) this._crash(hitV, cx, cz, 'wall'); if (tan > 2.5 && this.scrapeT <= 0) { this.scrapeT = 0.045; this.ctx.events?.emit('scrape', { x: cx, y: this.y + 0.45, z: cz, force: clamp(0.25 + tan / 70 + hitV * 0.15, 0, 1), vx: this.vx, vz: this.vz, nx: px, nz: pz, player: this.isPlayer, v: this }); }
  }
  _crash(f, x, z, kind) { if (this.crashT > 0 && f < this.lastF * 1.5) return; this.crashT = 0.22; this.lastF = f; this.rv += (hash(x) - 0.5) * min(1.2, f * 0.12); this.pv += min(0.8, f * 0.05); this.ctx.events?.emit('crash', { force: f, x, y: this.y + 0.5, z, kind, player: this.isPlayer, v: this }); }

  /** Yönlü kutu çarpışmaları (SAT) + itki */
  _bodies() {
    const B = this.ctx.bodies; if (!B || !B.length) return; const a1 = this._ca || (this._ca = new Float64Array(8)), a2 = this._cb || (this._cb = new Float64Array(8)); const m = this.mass, I = this.Iz;
    for (let bi = 0; bi < B.length; bi++) {
      const b = B[bi]; if (b === this || b.v === this || b.vehicle === this || b.veh === this || b.ghost) continue; const dx = b.x - this.x, dz = b.z - this.z, rr = b.hl + b.hw + this.hl + this.hw; if (dx * dx + dz * dz > rr * rr || abs((b.y || 0) - this.y) > 3.5) continue;
      const s1 = sin(this.yaw), c1 = cos(this.yaw), s2 = sin(b.yaw), c2 = cos(b.yaw); let pen = 1e9, nx = 0, nz = 0, hit = true;
      for (let k = 0; k < 4 && hit; k++) { const X = k === 0 ? s1 : k === 1 ? -c1 : k === 2 ? s2 : -c2, Z = k === 0 ? c1 : k === 1 ? s1 : k === 2 ? c2 : s2, D = dx * X + dz * Z, r1 = this.hl * abs(s1 * X + c1 * Z) + this.hw * abs(-c1 * X + s1 * Z), r2 = b.hl * abs(s2 * X + c2 * Z) + b.hw * abs(-c2 * X + s2 * Z), p = r1 + r2 - abs(D); if (p <= 0) hit = false; else if (p < pen) { pen = p; const q = D >= 0 ? 1 : -1; nx = X * q; nz = Z * q; } }
      if (!hit) continue; // n: bizden karşıya
      // temas noktası: birbirinin içindeki köşelerin ortalaması
      let px = 0, pz = 0, n = 0; for (let i = 0; i < 4; i++) { const e = i < 2 ? 1 : -1, f = i & 1 ? 1 : -1; let X = this.x + s1 * this.hl * e - c1 * this.hw * f, Z = this.z + c1 * this.hl * e + s1 * this.hw * f, qx = X - b.x, qz = Z - b.z; if (abs(qx * s2 + qz * c2) < b.hl + 0.05 && abs(-qx * c2 + qz * s2) < b.hw + 0.05) { px += X; pz += Z; n++; } X = b.x + s2 * b.hl * e - c2 * b.hw * f; Z = b.z + c2 * b.hl * e + s2 * b.hw * f; qx = X - this.x; qz = Z - this.z; if (abs(qx * s1 + qz * c1) < this.hl + 0.05 && abs(-qx * c1 + qz * s1) < this.hw + 0.05) { px += X; pz += Z; n++; } }
      if (n) { px /= n; pz /= n; } else { px = this.x + dx * 0.5; pz = this.z + dz * 0.5; }
      const mb = b.mass || 1400, gx = this.x + s1 * this.off, gz = this.z + c1 * this.off, rx = px - gx, rz = pz - gz; let om = -this.r; const vx = this.vx + om * rz - (b.vx || 0), vz = this.vz - om * rx - (b.vz || 0), vn = vx * nx + vz * nz, sh = mb / (m + mb); this.x -= nx * pen * min(1, sh + 0.25); this.z -= nz * pen * min(1, sh + 0.25);
      if (vn <= 0) continue; const rn = (rz * nx - rx * nz) * 0.75, j = (vn > 2 ? 1.2 : 1) * vn / (1 / m + 1 / mb + rn * rn / I), tX = -nz, tZ = nx, vt = vx * tX + vz * tZ, rt = (rz * tX - rx * tZ) * 0.75, jt = clamp(vt / (1 / m + 1 / mb + rt * rt / I), -0.22 * j, 0.22 * j);
      this.vx -= (j * nx + jt * tX) / m; this.vz -= (j * nz + jt * tZ) / m; om -= clamp((rn * j + rt * jt) / I, -1.8, 1.8); this.r = clamp(-om, -4.5, 4.5); b.onHit?.(j, nx, nz, vn, px, pz);
      if (vn > 1.2) this._crash(vn * (0.5 + sh), px, pz, 'car'); else if (abs(vt) > 2.5 && this.scrapeT <= 0) { this.scrapeT = 0.05; this.ctx.events?.emit('scrape', { x: px, y: this.y + 0.5, z: pz, force: clamp(0.2 + abs(vt) / 40, 0, 1), vx: this.vx, vz: this.vz, nx: -nx, nz: -nz, player: this.isPlayer, v: this }); }
    }
    // çarpışma bizi duvarın dışına ittiyse: bir sonraki adımda _walls düzeltir (kenar konumu 1B olduğundan tünelleme olmaz)
  }

  /** Modeli güncelle. 120 Hz adım ile ekran hızı arasındaki artığı ekstrapole eder (144 Hz ekranlarda titreme olmaz). */
  syncModel(dt) {
    this._unlerp(); this._lag = clamp(this._lag + dt, 0, 1 / 120); const l = this._lag, x = this.x, z = this.z, yw = this.yaw; if (l > 1e-5 && this.speed > 0.5) { this.x += this.vx * l; this.z += this.vz * l; this.yaw -= this.r * l; const e = this._eb || (this._eb = [0, 0, 0, 0, 0, 0]); e[0] = this.x; e[1] = this.z; e[2] = this.yaw; e[3] = x; e[4] = z; e[5] = yw; this._ext = e; }
    const M = this.model; if (!M) return; const g = M.group; g.rotation.order = 'YXZ'; g.position.set(this.x, this.y, this.z); g.rotation.set(this.pitchRoad, this.yaw, 0);
    const S = this._state; S.steer = this.steerAngle; S.brake = this.brake > 0.05 || (this.hand && this.speed > 0.5) ? max(this.brake, 0.6) : 0; S.reverse = this.gear < 0; S.nitro = this.nitroOn; S.pitch = this.pitch; S.roll = this.roll; S.heave = this.heave; S.rpm01 = clamp(this.rpm / this.spec.redline, 0, 1); S.time = this.ctx.time; M.setState?.(S);
  }
}
export async function create(ctx) { return { createVehicle: (spec, opt) => new Vehicle(ctx, spec, opt), JOINT, update() { } }; }

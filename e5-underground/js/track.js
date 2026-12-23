// Yol geometrisi: OpenStreetMap'ten çıkarılmış gerçek E-5 / D-100 / O-1 ekseni.
// s: rotanın başından itibaren metre (batı -> doğu). d: eksenden yanal metre (+ = güney / doğuya giderken sağ).
// Dünya: x = doğu, y = yukarı, z = güney (metre).
const LANE = 3.5, SHOULDER = 2.4;
function undelta(a) { const o = new Float64Array(a.length); let p = 0; for (let i = 0; i < a.length; i++) o[i] = (p += a[i]); return o; }
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
export class Track {
  constructor(world) {
    this.world = world; const n = this.n = world.n, S = this.step = world.step;
    this.length = (n - 1) * S;
    this.X = undelta(world.x).map(v => v / 10); this.Z = undelta(world.z).map(v => v / 10); this.Y = undelta(world.y).map(v => v / 100);
    this.gap = Float32Array.from(world.gap, v => v / 10);
    const sm = str => { const a = Float32Array.from(str, Number), o = new Float32Array(n); for (let i = 0; i < n; i++) { let t = 0, w = 0; for (let k = -6; k <= 6; k++) { t += a[Math.min(n - 1, Math.max(0, i + k))]; w++; } o[i] = t / w; } return o; };
    this.LE = sm(world.le); this.LW = sm(world.lw); this.leInt = world.le; this.lwInt = world.lw;
    this.flags = Uint8Array.from(world.fl, Number);
    this.speed = Uint8Array.from(world.spd.match(/1[012]|[2-9]/g), v => v * 10);
    this.terr = undelta(world.terr); this.lc = world.lc; this.off = world.terrOff; this.no = this.off.length;
    // hash grid for projection
    this.grid = new Map(); for (let i = 0; i < n; i++) { const k = this._k(this.X[i], this.Z[i]); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(i); }
  }
  _k(x, z) { return Math.floor(x / 200) * 100003 + Math.floor(z / 200); }
  _ix(s) { const u = Math.min(this.n - 1.001, Math.max(0, s / this.step)), i = Math.floor(u); return [i, u - i]; }
  _c(A, i, t) { const n = this.n - 1; return cr(A[Math.max(0, i - 1)], A[i], A[Math.min(n, i + 1)], A[Math.min(n, i + 2)], t); }
  _l(A, s) { const [i, t] = this._ix(s); return A[i] + (A[Math.min(this.n - 1, i + 1)] - A[i]) * t; }
  /** Eksen noktası + birim teğet. out: {x,y,z,tx,tz,nx,nz,slope,curv}  n = sağ (güney) yönü */
  frame(s, out = {}) {
    const [i, t] = this._ix(s), h = 0.5;
    out.x = this._c(this.X, i, t); out.z = this._c(this.Z, i, t); out.y = this._c(this.Y, i, t);
    const [a, u] = this._ix(s - h), [b, v] = this._ix(s + h);
    let tx = this._c(this.X, b, v) - this._c(this.X, a, u), tz = this._c(this.Z, b, v) - this._c(this.Z, a, u); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    out.tx = tx; out.tz = tz; out.nx = -tz; out.nz = tx; out.slope = (this._c(this.Y, b, v) - this._c(this.Y, a, u)) / l;
    return out;
  }
  /** (s,d) -> dünya. Yol yüzeyi yüksekliği (yh=true) */
  pos(s, d, out = {}) { this.frame(s, out); out.x += out.nx * d; out.z += out.nz * d; out.y += this.camber(s, d); return out; }
  /** İşaretli eğrilik 1/m (+ = doğuya giderken sağa dönüş) */
  curvature(s) { const a = this.frame(s - 12), b = this.frame(s + 12); return Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz) / 24; }
  /** Enine eğim (dever) kaynaklı yükseklik farkı */
  camber(s, d) { return 0; }
  heading(s, dir = 1) { const f = this.frame(s); return Math.atan2(f.tx * dir, f.tz * dir); } // three.js yaw: +z ileri
  /** Dünya -> (s,d). hint verilirse yakın çevrede arar (hızlı) */
  project(x, z, hint = -1, out = {}) {
    let b = -1, bd = Infinity; const X = this.X, Z = this.Z;
    if (hint >= 0) { const c = Math.round(hint / this.step); for (let i = Math.max(0, c - 12), e = Math.min(this.n - 1, c + 12); i <= e; i++) { const D = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (D < bd) { bd = D; b = i; } } }
    else { const cx = Math.floor(x / 200), cz = Math.floor(z / 200); for (let r = 0; r < 14 && b < 0; r++) for (let a = -r - 1; a <= r + 1; a++) for (let q = -r - 1; q <= r + 1; q++) for (const i of this.grid.get((cx + a) * 100003 + cz + q) || []) { const D = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (D < bd) { bd = D; b = i; } } }
    if (b < 0) b = 0; let s = b * this.step; const f = this._f || (this._f = {});
    for (let k = 0; k < 3; k++) { this.frame(s, f); s += (x - f.x) * f.tx + (z - f.z) * f.tz; s = Math.min(this.length, Math.max(0, s)); }
    this.frame(s, f); out.s = s; out.d = (x - f.x) * f.nx + (z - f.z) * f.nz; out.y = f.y; out.tx = f.tx; out.tz = f.tz; out.nx = f.nx; out.nz = f.nz; out.slope = f.slope; return out;
  }
  halfGap(s) { return this._l(this.gap, s); }                  // refüj yarı genişliği (iç bariyer buradadır)
  lanes(s, dir) { return this._l(dir > 0 ? this.LE : this.LW, s); } // kesirli şerit sayısı (genişlik geçişi yumuşak)
  laneCount(s, dir) { const i = Math.round(Math.min(this.n - 1, Math.max(0, s / this.step))); return +(dir > 0 ? this.leInt : this.lwInt)[i]; }
  inner(s) { return this.halfGap(s) + 0.6; }                   // 1. (sol) şeridin iç kenarı |d|
  outer(s, dir) { return this.inner(s) + this.lanes(s, dir) * LANE + SHOULDER; } // dış bariyer |d|
  /** Şerit merkezi: lane 0 = en soldaki (refüj tarafı) şerit. dir=+1 doğuya, -1 batıya. İşaretli d döner */
  laneD(s, dir, lane) { return dir * (this.inner(s) + (lane + 0.5) * LANE); }
  flag(s) { return this.flags[Math.round(Math.min(this.n - 1, Math.max(0, s / this.step)))]; }
  isBridge(s) { return (this.flag(s) & 3) !== 0; } isTunnel(s) { return (this.flag(s) & 4) !== 0; }
  limit(s) { return this.speed[Math.round(Math.min(this.n - 1, Math.max(0, s / this.step)))]; }
  /** Gerçek arazi yüksekliği (DEM). Yol kenarında yol kotuna harmanlanır; köprülerde harmanlanmaz. Su = -3 */
  ground(s, d) {
    const u = Math.min(this.terr.length / this.no - 1.001, Math.max(0, s / this.world.terrStep)), i = Math.floor(u), t = u - i, O = this.off, no = this.no; let k = 0; while (k < no - 2 && d > O[k + 1]) k++;
    const v = Math.min(1, Math.max(0, (d - O[k]) / (O[k + 1] - O[k]))), g = (a, b) => this.terr[a * no + b];
    const h = (g(i, k) * (1 - v) + g(i, k + 1) * v) * (1 - t) + (g(i + 1, k) * (1 - v) + g(i + 1, k + 1) * v) * t;
    if (this.isBridge(s)) return h; const e = this.outer(s, d < 0 ? -1 : 1) + 3, a = Math.abs(d); const w = Math.min(1, Math.max(0, (a - e) / 45)); return this._l(this.Y, s) * (1 - w) + h * w - (a > e - 3 ? 0.12 : 0.6);
  }
  /** 0 kentsel/bilinmiyor 1 su 2 orman 3 park/çim 4 mezarlık 5 tarla 6 sanayi 7 askeri 8 ticari 9 konut */
  landClass(s, d) { const i = Math.round(Math.min(this.terr.length / this.no - 1, Math.max(0, s / this.world.terrStep))); let b = 0, bd = 1e9; this.off.forEach((o, k) => { const q = Math.abs(o - d); if (q < bd) { bd = q; b = k; } }); return +this.lc[i * this.no + b]; }
  /** {ilce, mahalle} */
  zone(s) { const Z = this.world.zones; let a = 0, b = Z.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (Z[m][0] <= s) a = m; else b = m - 1; } let [i, m] = Z[a][1].split('|'); const N = this.world.named; if (s > N.bosphorus[0] && s < N.bosphorus[1]) { i = 'Boğaziçi'; m = '15 Temmuz Şehitler Köprüsü'; } else if (s > N.halic[0] && s < N.halic[1]) { i = 'Haliç'; m = 'Haliç Köprüsü'; } return { ilce: i, mahalle: m, from: Z[a][0] }; }
}
export { LANE, SHOULDER };

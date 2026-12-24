// İstanbul trafiği: iki yönde yaşayan akış (IDM takip + MOBIL şerit değiştirme), metrobüs hattı, makas (yakın geçiş) algılama.
// Bütün araçlar (s, |d|) yol koordinatında yürür; çarpışınca serbest gövdeye (dünya koordinatı) geçer.
import * as THREE from 'three';
import { clamp } from './core.js';
const LANE = 3.5, AHEAD = 960, AHEAD_MAX = 1500, BEHIND = 720, IN = 0.6, G = 9.81;
const DRIVE = 0, FREE = 1, STOPPED = 2;
const SWT = 1.25; // kaçınma manevrası süresi
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const R = Math.random, rr = (a, b) => a + (b - a) * R();
// km başına şerit başına araç (Yoğun ayarının taban değeri)
const DENS = [[0, 3.2], [15000, 4], [22000, 6], [36000, 6], [45000, 7.5], [56000, 9], [62000, 11], [66000, 13], [77000, 14], [84000, 14.5], [94000, 15.5], [97500, 14], [101500, 14.5], [111500, 13.5], [114000, 11.5], [124000, 11], [131000, 9], [139000, 7]];
const density = s => { let i = 0; while (i < DENS.length - 2 && DENS[i + 1][0] < s) i++; const [a, x] = DENS[i], [b, y] = DENS[i + 1]; return x + (y - x) * clamp((s - a) / (b - a), 0, 1); };
// Ayar 1.6 (Yoğun) = eski Normal; ayar 1 (Normal) bunun %60'ı
const K_SET = .6, K_MAX = 1.6;
// Günün saatine göre yoğunluk (24 saat ortalaması ~1)
const HOURS = [[0, .74], [2, .58], [4, .56], [5.5, .68], [7, 1.18], [8.5, 1.34], [10, 1.14], [12.5, 1.02], [15.5, 1.1], [17, 1.24], [18.5, 1.34], [20, 1.16], [21.5, .98], [23, .88], [24, .74]];
export const hourFactor = h => { h = ((h % 24) + 24) % 24; let i = 0; while (i < HOURS.length - 2 && HOURS[i + 1][0] <= h) i++; const [a, x] = HOURS[i], [b, y] = HOURS[i + 1]; return x + (y - x) * (h - a) / (b - a); };
/* Sürücü kişilikleri. mood: hız çarpanı, Th: takip süresi (sn), react: tepki süresi, sig: sinyal verme olasılığı, lane: 0 sol .. 1 sağ şerit eğilimi, gain: şerit değiştirme eşiği,
   wander: şerit içinde gezinme (m), mirror: aynadan fark etme, lc: şerit geçiş süresi çarpanı, cool: şerit değiştirmeler arası bekleme çarpanı, panic: gereksiz ani fren eğilimi.
   see: hızlı yaklaşana tepki ağırlıkları [yol ver, tereddüt, donup kal, umursama, fren testi] */
const PERS = {
  sakin: { w: 34, mood: [.9, 1.0], Th: [1.45, 2.0], am: [1.2, 1.7], bb: [1.7, 2.3], react: [.35, .6], sig: .95, lane: .7, gain: .5, wander: .13, mirror: .9, polite: [.65, 1], lc: 1.15, cool: 1.3, panic: .7, see: [74, 14, 6, 6, 0] },
  aceleci: { w: 18, mood: [1.14, 1.32], Th: [.65, .95], am: [2.1, 2.9], bb: [2.6, 3.5], react: [.2, .38], sig: .35, lane: .1, gain: .18, wander: .17, mirror: .8, polite: [0, .6], lc: .74, cool: .5, panic: 1, see: [46, 6, 0, 42, 6] },
  dalgin: { w: 14, mood: [.86, 1.08], Th: [1.05, 1.7], am: [1.2, 1.9], bb: [2.2, 3.2], react: [.8, 1.25], sig: .5, lane: .45, gain: .5, wander: .46, mirror: .3, polite: [.3, .8], lc: 1.1, cool: 1.2, panic: 2.2, see: [40, 28, 26, 6, 0] },
  acemi: { w: 11, mood: [.74, .87], Th: [1.9, 2.6], am: [.9, 1.3], bb: [2.4, 3.2], react: [.65, .95], sig: 1, lane: .85, gain: .85, wander: .24, mirror: .55, polite: [.5, 1], lc: 1.4, cool: 2, panic: 2.6, see: [24, 34, 40, 2, 0] },
  taksi: { w: 0, mood: [1.04, 1.2], Th: [.7, 1.05], am: [1.9, 2.6], bb: [2.4, 3.3], react: [.22, .4], sig: .3, lane: .45, gain: .16, wander: .2, mirror: .85, polite: [.1, .75], lc: .78, cool: .45, panic: .8, see: [58, 6, 0, 33, 3] },
  usta: { w: 0, mood: [.94, 1.03], Th: [1.6, 2.1], am: [.8, 1.0], bb: [1.6, 2.1], react: [.4, .6], sig: 1, lane: 1, gain: .6, wander: .1, mirror: .95, polite: [.55, 1], lc: 1.3, cool: 1.6, panic: .15, see: [60, 0, 34, 6, 0] },
};
for (const k in PERS) PERS[k].name = k; const CAR_PERS = Object.values(PERS).filter(p => p.w);
const PAINT = [[0xe9ebec, 30], [0xb4b9bd, 17], [0x6d7378, 15], [0x17191c, 17], [0x23344f, 7], [0x7d1416, 6], [0x0f4c8a, 3], [0x5a4a3a, 2], [0x2c4a3a, 1.5], [0xb8a888, 1.5]].map(([h, w]) => [new THREE.Color(h), w]);
const pick = (a, w) => { let t = 0; for (const x of a) t += w(x); t *= R(); for (const x of a) if ((t -= w(x)) <= 0) return x; return a[a.length - 1]; };

function boxGeo(parts) { // yedek / uzak LOD gövdesi: [w,h,l,x,y,z,topScale,shade]
  const P = [], N = [], C = [], I = [];
  for (const [w, h, l, x, y, z, k = 1, c = 1] of parts) {
    const g = new THREE.BoxGeometry(w, h, l), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.computeVertexNormals(); const b = P.length / 3; for (let i = 0; i < p.count; i++) { P.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); N.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); C.push(c, c, c); } for (const i of g.index.array) I.push(i + b);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.setIndex(I); return o;
}
const shell = (hw, hl, h) => h > 2.2 ? boxGeo([[hw * 2, h - .5, hl * 2, 0, (h - .5) / 2 + .45, 0, .98, 1], [hw * 1.9, .5, hl * 1.9, 0, .45, 0, 1, .05]])
  : boxGeo([[hw * 2, h * .42, hl * 2, 0, h * .40, 0, .95, 1], [hw * 1.8, h * .36, hl * 1.1, 0, h * .79, -hl * .08, .72, .08], [hw * 1.9, h * .2, hl * 1.8, 0, h * .16, 0, 1, .03]]);
const FALLBACK = [['sedan', .88, 2.25, 1.45, 1300, 34], ['hatch', .86, 2.0, 1.48, 1150, 26], ['taksi', .88, 2.25, 1.5, 1350, 9], ['suv', .94, 2.3, 1.7, 1700, 12], ['minibus', 1.0, 3.0, 2.6, 2800, 5], ['panelvan', .95, 2.5, 2.0, 1900, 7], ['kamyon', 1.24, 4.6, 3.4, 11000, 4], ['otobus', 1.27, 6.0, 3.1, 12500, 2], ['metrobus', 1.27, 9.0, 3.1, 17000, 0]];

export async function create(ctx) {
  const { buildFleet, setFleetUniforms } = await import('./fleet.js'); setFleetUniforms(ctx.uniforms);
  const { track, world, scene, bodies, events } = ctx, LEN = track.length, S = track.step, nS = track.n;
  // ---------- ayırmasız yol örnekleyici
  const X = track.X, Y = track.Y, Z = track.Z; let fx = 0, fy = 0, fz = 0, tx = 0, tz = 1, fsl = 0;
  function frame(s) {
    const u = Math.min(nS - 1.001, Math.max(0, s / S)), i = Math.floor(u), t = u - i, a = i ? i - 1 : 0, b = i, c = Math.min(nS - 1, i + 1), d = Math.min(nS - 1, i + 2), t2 = t * t, t3 = t2 * t;
    const w0 = .5 * (-t + 2 * t2 - t3), w1 = .5 * (2 - 5 * t2 + 3 * t3), w2 = .5 * (t + 4 * t2 - 3 * t3), w3 = .5 * (-t2 + t3), v0 = .5 * (-1 + 4 * t - 3 * t2), v1 = .5 * (-10 * t + 9 * t2), v2 = .5 * (1 + 8 * t - 9 * t2), v3 = .5 * (-2 * t + 3 * t2);
    fx = X[a] * w0 + X[b] * w1 + X[c] * w2 + X[d] * w3; fy = Y[a] * w0 + Y[b] * w1 + Y[c] * w2 + Y[d] * w3; fz = Z[a] * w0 + Z[b] * w1 + Z[c] * w2 + Z[d] * w3;
    tx = X[a] * v0 + X[b] * v1 + X[c] * v2 + X[d] * v3; tz = Z[a] * v0 + Z[b] * v1 + Z[c] * v2 + Z[d] * v3; const l = Math.hypot(tx, tz) || 1; fsl = (Y[a] * v0 + Y[b] * v1 + Y[c] * v2 + Y[d] * v3) / l; tx /= l; tz /= l;
  }
  const lin = (A, s) => { const u = Math.min(nS - 1.001, Math.max(0, s / S)), i = Math.floor(u); return A[i] + (A[i + 1] - A[i]) * (u - i); };
  const inner = s => lin(track.gap, s) + IN, lanesF = (s, dir) => lin(dir > 0 ? track.LE : track.LW, s), laneN = (s, dir) => track.laneCount(s, dir), laneAd = (s, L) => inner(s) + (L + .5) * LANE;
  const outerAd = (s, dir) => inner(s) + lanesF(s, dir) * LANE + 2.4;

  // ---------- tipler
  let raw = null; try { raw = ctx.mods.cars?.buildTraffic?.(); } catch (e) { console.error('traffic: buildTraffic', e); }
  const fallbackMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .35, envMapIntensity: .8 });
  if (!raw?.length) raw = []; else raw = raw.map(t => ({ ...t }));
  try { for (const f of await buildFleet()) { const o = raw.find(t => t.type === f.type), q = { ...f, geometry: f.mid, materials: f.material, material: f.material, lampsLocal: f.lampsLocal }; if (o) Object.assign(o, q); else raw.push(q); } } catch (e) { console.error('traffic: fleet', e); }
   const have = new Set(raw.map(t => (t.type || t.name || '').toLowerCase()));
  if (!raw.length || ![...have].some(n => /metrob/.test(n))) for (const [type, hw, hl, h, mass, weight] of FALLBACK) if (!raw.some(r => r._fb === undefined) || type === 'metrobus') raw.push({ type, name: type, hw, hl, h, mass, weight, _fb: 1, geometry: shell(hw, hl, h), materials: fallbackMat });
  const group = new THREE.Group(); group.name = 'traffic'; group.matrixAutoUpdate = true; scene.add(group);
  const farMat = fallbackMat;
  const types = raw.map((r, i) => {
    const n = ((r.type || '') + ' ' + (r.name || '')).toLowerCase(), metro = /metrob/.test(n), heavy = !metro && (/kamyon(?!et)|t[ıi]r\b|truck|semi|çekici|cekici|damper|tanker|beton/.test(n)), bus = !metro && !/minib|midib/.test(n) && /otob|coach|\bbus/.test(n), dolmus = /dolmu|minib/.test(n), van = /van|kamyonet|transit|pickup/.test(n), taxi = /taks|taxi/.test(n);
    return { i, src: r, name: r.name || r.type, type: r.type, hl: r.hl, hw: r.hw, h: r.h || 1.5, mass: r.mass || 1300, weight: r.weight ?? 1, metro, heavy, bus, dolmus, van, taxi, near: null, far: null, nn: 0, nf: 0 };
  });
  const road = types.filter(t => !t.metro && t.weight > 0), metroT = types.find(t => t.metro);
  // ---------- örneklenmiş meshler. aLamp = (fren, far, sol sinyal, sağ sinyal); aBend = körük açısı
  const lampAttr = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  function inst(geo, mat, cap, own) {
    const g = own ? geo : geo.clone(); g.userData.shared = true; const l = lampAttr(cap), fxA = lampAttr(cap); g.setAttribute('aLamp', l); g.setAttribute('aFx', fxA);
    const m = new THREE.InstancedMesh(g, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.count = 0; m.userData.lamp = l; m.userData.fx = fxA; m.userData.noSh = true; group.add(m); return m; // güneş gölgesini aşağıdaki sade vekil gövdeler düşürür
  }
  for (const t of types) { const cap = t.metro ? 24 : t.weight > 15 || road.length < 6 ? 110 : 56; t.cap = cap; t.near = inst(t.src.geometry, t.src.materials || t.src.material, cap); t.far = inst(shell(t.hw, t.hl, t.h), farMat, cap, true); t.R = t.src.R || .32; t.nh = 0; t.hero = null; t.heroCap = 0;
    const H = t.src.hero; if (H?.solid) { t.heroCap = t.metro || t.bus ? 8 : 12; t.hero = inst(H.solid, t.src.material, t.heroCap); if (H.glass) { const g = H.glass.clone(); g.userData.shared = true; g.setAttribute('aLamp', t.hero.userData.lamp); g.setAttribute('aFx', t.hero.userData.fx); const m = t.glass = new THREE.InstancedMesh(g, t.src.glassMaterial, 1); m.instanceMatrix = t.hero.instanceMatrix; m.instanceColor = t.hero.instanceColor; m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = 3; m.layers.set(1); group.add(m); } } }

  // ---------- güneş gölgesi vekilleri: bütün tipler için 2 çizim (alçak / yüksek gövde). Katman 2 yalnız fx'in gölge geçişinde görünür
  const SHN = 72, shadowProxy = [[1, 1, 1], [1, 1, 3]].map(a => { const m = new THREE.InstancedMesh(shell(...a).scale(1, 1 / a[2], 1), fallbackMat, SHN); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.layers.set(2); group.add(m); return m; });
  // ---------- ışık spriteları, yol ışık havuzları, temas gölgeleri
  const MAXL = 1700, MAXP = 420, U = ctx.uniforms, dyn = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
  const lampG = quad(), lP = dyn(MAXL, 4), lC = dyn(MAXL, 4), lD = dyn(MAXL, 3); lampG.setAttribute('aP', lP); lampG.setAttribute('aC', lC); lampG.setAttribute('aD', lD);
  const lampM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uFogDensity: U.uFogDensity, uRain: U.uRain, uH: { value: 720 }, uDay: U.uDay || { value: 0 } },
    vertexShader: `attribute vec4 aP,aC;attribute vec3 aD;varying vec2 vQ;varying vec3 vC;varying float vS;uniform float uFogDensity,uRain,uH,uDay;
      void main(){vec4 mv=modelViewMatrix*vec4(aP.xyz,1.);float dist=length(mv.xyz);vec3 d=normalize((modelViewMatrix*vec4(aD,0.)).xyz);float f=dot(d,-mv.xyz/max(dist,.01));
      float lobe=aC.a>1.5?smoothstep(-.12,.3,f):(aC.a>.5?smoothstep(-.02,.22,f)*.6+.4*pow(max(f,0.),2.):smoothstep(-.02,.12,f)*(.28+.72*pow(max(f,0.),7.)));
      float px=dist/(projectionMatrix[1][1]*uH*.5);float sz=aP.w*(1.+uRain*.35)*(aC.a<.5?mix(.55,1.35,clamp(pow(max(f,0.),7.),0.,1.)):1.);float mn=px*2.4;float k=min(1.,sz/mn);sz=max(sz,mn);
      float fg=uFogDensity*dist*.62;vC=aC.rgb*lobe*exp(-fg*fg)*mix(.35,1.,k)*mix(1.,.62,uDay);vQ=position.xy;vS=clamp(sz/px/9.,0.,1.);
      mv.xyz*=1.-min(.45,dist*.2)/max(dist,.01);mv.xy+=position.xy*sz;gl_Position=lobe<.004?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`,
    fragmentShader: `uniform float uDay;varying vec2 vQ;varying vec3 vC;varying float vS;void main(){float r=dot(vQ,vQ);if(r>1.)discard;float e=1.-r;float core=exp(-r*mix(5.,42.,vS));float halo=exp(-r*5.)*mix(.13,.035,uDay)*e;float i=core*e+halo*vS;gl_FragColor=vec4(vC*i+vec3(1.)*dot(vC,vec3(.33))*core*core*.22*vS,1.);}`,
  });
  const lampMesh = new THREE.Mesh(lampG, lampM); lampMesh.frustumCulled = false; lampMesh.renderOrder = 6; group.add(lampMesh);
  const poolG = quad(), pX = dyn(MAXP, 4), pD = dyn(MAXP, 4), pC = dyn(MAXP, 4); poolG.setAttribute('aX', pX); poolG.setAttribute('aD', pD); poolG.setAttribute('aC', pC);
  const poolV = `attribute vec4 aX,aD,aC;varying vec2 vQ;varying vec4 vC;varying float vF;uniform float uFogDensity;
      void main(){vec2 h=aD.xy;vec3 f=vec3(h.x,aD.w,h.y),r=vec3(h.y,0.,-h.x);float w=position.x*aX.w,l=position.y*aD.z;vec4 mv=modelViewMatrix*vec4(aX.xyz+r*w+f*l,1.);vQ=position.xy;vC=aC;float g=uFogDensity*length(mv.xyz);vF=exp(-g*g);gl_Position=projectionMatrix*mv;gl_Position.z-=.0006*gl_Position.w*.1;}`;
  const poolM = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uFogDensity: U.uFogDensity, uWet: U.uWet, uDay: U.uDay || { value: 0 } }, vertexShader: poolV,
    fragmentShader: `varying vec2 vQ;varying vec4 vC;varying float vF;uniform float uWet,uDay;void main(){float i;
      if(vC.a<.5){float t=clamp((vQ.y+1.)*.5,0.001,.999);float w=mix(.2,.92,pow(t,.6));float x=vQ.x/w;float x1=(x-.32)*2.3,x2=(x+.32)*2.3,t3=(t-.16)*7.;float two=exp(-x1*x1)+exp(-x2*x2);i=two*smoothstep(0.,.10,t)*pow(1.-t,1.7)*(1.+2.2*exp(-t3*t3))*smoothstep(1.,.7,abs(vQ.x));i*=mix(1.,.6,uWet);}
      else{float r=length(vQ*vec2(1.,1.));i=pow(max(0.,1.-r),1.6);}gl_FragColor=vec4(vC.rgb*i*vF*(1.-uDay*.94),1.);}`,
  });
  const poolMesh = new THREE.Mesh(poolG, poolM); poolMesh.frustumCulled = false; poolMesh.renderOrder = 4; poolMesh.layers.set(1); group.add(poolMesh);
  const shG = quad(), sX = dyn(MAXP, 4), sD = dyn(MAXP, 4), sC = dyn(MAXP, 4); shG.setAttribute('aX', sX); shG.setAttribute('aD', sD); shG.setAttribute('aC', sC);
  const shM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { uFogDensity: U.uFogDensity }, vertexShader: poolV, fragmentShader: `varying vec2 vQ;varying vec4 vC;varying float vF;void main(){vec2 a=abs(vQ);float e=(1.-smoothstep(vC.x,1.,a.x))*(1.-smoothstep(vC.y,1.,a.y));gl_FragColor=vec4(0.,0.,0.,e*vC.a*vF);}` });
  const shMesh = new THREE.Mesh(shG, shM); shMesh.frustumCulled = false; shMesh.renderOrder = 3; shMesh.layers.set(1); group.add(shMesh);

  // ---------- durum
  const cars = [], pool = [], lists = { 1: [], '-1': [] }, buses = [], busPool = [], blocks = [], nextGap = {}; let kDens = ctx.profile?.settings?.traffic ?? 1, kEvent = 1, AH = AHEAD, rainTh = 1, rainB = 1, rainV = 1, filled = false, lastS = -1e9, combo = 0, comboT = 0, clock = 0, uid = 1;
  const P = { proxy: true, player: true, p: 0, ad: 0, vd: 0, hl: 2.2, hw: .9, v: 0, dir: 1, on: false, key: -1e9 }, fProx = []; const stats = { cars: 0, buses: 0, spawned: 0, hits: 0, nearmiss: 0, laneChanges: 0, swerves: 0, bumps: 0, flashes: 0, yields: 0, pulled: 0, rx: { move: 0, hesitate: 0, freeze: 0, ignore: 0, check: 0, late: 0 } };
  const gapFor = (dir, edge, L) => { const k = dir * 100 + edge * 10 + L + 1000; return nextGap[k] ??= 30; }, setGap = (dir, edge, L, v) => { nextGap[dir * 100 + edge * 10 + L + 1000] = v; };
  // ---------- yoğunluk: saat, etkinlik, küme ve boşluk dalgası
  const kNow = () => Math.min(K_MAX, kDens * K_SET * kEvent * hourFactor(ctx.clock?.h ?? 23));
  const hash = i => { let a = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d); a ^= a >>> 15; a = Math.imul(a, 0x2545f491); return ((a ^ a >>> 13) >>> 0) / 4294967296; };
  /** akışla birlikte ilerleyen küme/boşluk dalgası (ortalama 1); şeritler ortak, hafif kaymalı */
  function wave(p, dir, L, k) { const u = (p - 24 * clock) / 210 + L * .13 + dir * 3000, i = Math.floor(u), f = u - i, n = hash(i) + (hash(i + 1) - hash(i)) * f * f * (3 - 2 * f), a = clamp(1.25 - k * .45, .55, 1); return 1 + a * (clamp((n - .5) * 1.7 + .5, 0, 1) - .5) * 1.75; }
  function headway(p, dir, L, n, sg = 1) {
    const k = kNow(), w = n > 2 ? (L === 0 ? .72 : L === n - 1 ? 1.05 : 1.15) : L === 0 ? .8 : 1.15, M = 1000 / (density(p * dir) * k * w); if (!(M < 9000)) return Infinity;
    const m = Math.min(22, M * .45); let E = -Math.log(1 - R() * .985) * (M - m) * 1.03, x = m; while (E > 0 && x < 2400) { E -= 12 * wave(p + sg * x, dir, L, k); x += 12; } return Math.max(m, x + Math.min(0, E) + R() * 2);
  }
  const chooseType = (L, n) => pick(road, t => { let w = t.weight; if (t.heavy) w *= L === 0 ? 0 : L === n - 1 ? 2.2 : .5; else if (t.bus) w *= L === 0 ? 0 : 1.2; else if (t.dolmus) w *= L === n - 1 ? 2.6 : L === 0 ? 0 : .5; else if (t.van) w *= L === 0 ? .4 : 1.2; return w; });
  function speedFor(c, s) { // istenen hız: şerit + mizaç + yol sınırı
    const n = laneN(s, c.dir), l = n > 1 ? c.tl / (n - 1) : .5; let v = 112 - 30 * l; const lim = track.limit(s); if (lim >= 30 && lim < 80) v *= .82; if (c.limp) return 5.5; v *= rainV * (c.per.panic > 2 ? .5 + .5 * rainV : 1);
    if (c.T.heavy) v = Math.min(v, 82); else if (c.T.bus) v = Math.min(v, 95); else if (c.T.dolmus) v = Math.min(v, 90); return v / 3.6 * c.mood * (c.per.name === 'dalgin' ? 1 + .06 * Math.sin(clock * .23 + c.phase * 20) : 1);
  }
  function choosePers(L, n) { const l = n > 1 ? L / (n - 1) : .5; return pick(CAR_PERS, p => p.w * Math.exp(-((p.lane - l) ** 2) * 2.6)); }
  function makeCar(T, dir, s, L) {
    const c = pool.pop() || { onHit: null, col: new THREE.Color() }; c.T = T; c.id = uid++; c.traffic = true; c.type = T.type; c.dir = dir; c.s = s; c.p = s * dir; c.lane = c.tl = c.lf = L; c.from = L; c.lc = 1; c.lcDur = 3; c.lcWait = 0; c.off = rr(-.28, .28); c.offT = c.off; c.ev = 0; c.evT = 0; c.evHold = 0;
    c.hl = T.hl; c.hw = T.hw; c.h = T.h; c.mass = T.mass; c.mode = DRIVE; const q = c.per = T.heavy || T.bus ? PERS.usta : T.taxi || T.dolmus ? PERS.taksi : choosePers(L, laneN(s, dir)); c.pers = q.name;
    c.mood = rr(q.mood[0], q.mood[1]); c.slow = T.heavy && R() < .3; if (c.slow) c.mood *= .66; c.Th = rr(q.Th[0], q.Th[1]); c.am = rr(q.am[0], q.am[1]); c.bb = rr(q.bb[0], q.bb[1]); c.react = rr(q.react[0], q.react[1]); c.polite = rr(q.polite[0], q.polite[1]); c.usesBlink = R() < q.sig; c.wan = T.heavy || T.bus ? .1 : q.wander; c.curious = R() < .7;
    c.lag = 0; c.sit = R() * .25; c.stopP = 1e12; c.cap = 1e3; c.must = 0; c.mask = 0; c.gapAd = 0; c.let = 0; c.letCool = 0; c.lcStuck = 0; c.hzT = 0; c.flT = 0; c.flCool = rr(3, 9); c.yld = -9; c.yldAd = 0; c.mirT = -99; c.mirAt = 0; c.mirDo = 0; c.swT = 0; c.swA = 0; c.swCool = 0; c.limp = 0; c.limpT = rr(7, 15); c.lt = rr(.12, .88); c.rl = R(); c.lit = -1; c.spray = 0; c.broken = false; c.idle = 0;
    c.blink = 0; c.hazard = false; c.braking = false; c.brk = 0; c.phase = R(); c.a = 0; c.think = rr(.2, 1.5); c.cool = rr(1, 5); c.req = 0; c.reqT = 0; c.shock = 0; c.shockA = 0; c.honk = rr(0, 6); c.pull = 0; c.pullT = 0; c.nm = 0; c.nmMin = 9; c.nmRel = 0; c.hitT = -99; c.stopT = 0; c.life = 0; c.yo = 0; c.dyaw = 0; c.wr = 0; c.roll = 0; c.rollV = 0; c.pit = 0; c.exS = T.hl; c.exD = T.hw; c.adv = 0; c.boost = 1; c.hitDv = 0; c.fogl = !T.heavy && R() < .2; c.xen = R() < .38 ? 1 : 0; c.dead = false; c.big = R() < .012 ? 1 : 0;
    c.ad = laneAd(s, L) + c.off; c.d = c.ad * dir; c.v0 = speedFor(c, s); c.v = c.v0; if (T.taxi || T.dolmus && T.src.fixedColor !== false || T.src.colors) c.col.set(T.src.colors ? T.src.colors[Math.floor(R() * T.src.colors.length)] : T.src._fb ? (T.taxi ? 0xf2b200 : 0x4aa3c7) : 0xffffff); else c.col.copy(pick(PAINT, x => x[1])[0]);
    c.onHit ||= (J, nx, nz, rel, px, pz) => hit(c, J, nx, nz, rel, px, pz); c.acc = 0; toWorld(c, 0); c.bi = bodies.length; bodies.push(c); cars.push(c); lists[dir].push(c); stats.spawned++; return c;
  }
  function kill(c) { c.dead = true; const i = cars.indexOf(c); cars[i] = cars[cars.length - 1]; cars.pop(); const L = lists[c.dir], j = L.indexOf(c); if (j >= 0) L.splice(j, 1); const b = bodies.indexOf(c); if (b >= 0) { bodies[b] = bodies[bodies.length - 1]; bodies.pop(); } if (pool.length < 300) pool.push(c); }
  function toWorld(c, dt) {
    frame(c.s); const D = c.dir, d = c.ad * D; c.d = d; c.x = fx - tz * d; c.z = fz + tx * d; c.y = fy; c.slope = fsl * D; const lat = c.adv, vv = Math.max(c.v, 1.2), ym = .22 + .3 * clamp(1 - c.v / 7, 0, 1);
    const ty = clamp(Math.atan2(lat, vv), -ym, ym); c.dyaw += (ty - c.dyaw) * (dt ? 1 - Math.exp(-7 * dt) : 1); // ad artışı = kendi sağına kayma = yaw azalır
    c.yaw = Math.atan2(tx * D, tz * D) - c.dyaw + c.yo; const sx = tx * D, sz = tz * D, rx = -sz, rz = sx; c.vx = sx * c.v + rx * lat; c.vz = sz * c.v + rz * lat;
  }
  // ---------- çarpma
  function hit(c, J, nx, nz, rel, px, pz) {
    if (c.dead) return; let o = P, od = 1e9; const v = ctx.player; if (v) { od = (v.x - c.x) ** 2 + (v.z - c.z) ** 2; } let ox = v ? v.x : c.x - nx, oz = v ? v.z : c.z - nz;
    for (const b of bodies) if (!b.traffic) { const q = (b.x - c.x) ** 2 + (b.z - c.z) ** 2; if (q < od) { od = q; ox = b.x; oz = b.z; } }
    let ax = c.x - ox, az = c.z - oz; if (nx * ax + nz * az < 0) { nx = -nx; nz = -nz; } // itme, çarpandan bize doğru
    const dv = Math.min(28, Math.abs(J) / c.mass), was = c.hitT; c.hitT = clock; if (c.nm) c.nm = 2; c.hitDv = Math.max(dv, clock - was < 1 ? c.hitDv : 0);
    if (clock - was > .5) stats.hits++;
    const fX = Math.sin(c.yaw), fZ = Math.cos(c.yaw), lx = -ax, lz = -az; let u = clamp(lx * fX + lz * fZ, -c.hl, c.hl), w = clamp(lx * fZ - lz * fX, -c.hw, c.hw); let rx = fX * u + fZ * w, rz = fZ * u - fX * w; if (px !== undefined) { rx = px - c.x; rz = pz - c.z; }
    c.acc += dv; if (c.mode === DRIVE && c.acc < 1.5) { c.v = Math.max(0, c.v + (nx * fX + nz * fZ) * dv); const side = nx * -tz + nz * tx; c.shockA = -2.5; c.shock = .7; c.evT = clamp(c.evT + (side * c.dir > 0 ? .35 : -.35), -.8, .8); c.evHold = 1.2; honk(c, .25); return; }
    if (c.mode === DRIVE) { c.mode = FREE; c.wr = 0; c.life = 0; }
    c.broken = false; c.limp = 0; c.pull = 0; c.must = 0; c.swT = 0; c.stopP = 1e12;
    if (c.mode === STOPPED) c.mode = FREE;
    c.vx += nx * dv; c.vz += nz * dv; const I = (4 * (c.hl * c.hl + c.hw * c.hw)) / 12; c.wr = clamp(c.wr + (rz * nx - rx * nz) * dv / I * .55, -4.2, 4.2); c.rollV += (nx * fZ - nz * fX) * dv * .06; c.hazard = true; c.stopT = 0; c.ctrl = .35 + R() * .5;
  }
  function honk(c, delay = 0) { if (c.honk > 0) return; c.honk = rr(2.5, 7); events.emit('traffic:horn', { x: c.x, y: c.y + 1, z: c.z, kind: c.T.heavy || c.T.bus ? 'truck' : 'car', delay }); }
  const pr = {};
  function freeStep(c, dt) {
    let sx = Math.sin(c.yaw), cz = Math.cos(c.yaw), u = c.vx * sx + c.vz * cz, w = c.vx * cz - c.vz * sx; const sp = Math.hypot(u, w), beta = sp > 1 ? Math.atan2(w, Math.abs(u)) : 0, mu = 8.2 - (U.uWet.value || 0) * 2.2;
    if (sp > .3) { const spun = Math.abs(beta) > .22; const du = spun ? 2.2 : c.life > .5 ? 4.2 : 1.5, dw = mu * Math.min(1, Math.abs(w) / 1.2); u -= Math.sign(u) * Math.min(Math.abs(u), du * dt); w -= Math.sign(w) * Math.min(Math.abs(w), dw * dt); c.wr += (Math.sign(u) * beta * clamp(sp / 9, 0, 1.6) * 3.0 * c.ctrl) * dt; c.wr *= Math.exp(-(spun ? .9 : 2.6) * dt); if (Math.abs(beta) > .16 && sp > 6 && R() < dt * 26) ctx.mods.fx?.spawn?.('smoke', c.x - sx * c.hl * .6, c.y + .15, c.z - cz * c.hl * .6, c.vx * .2, .6, c.vz * .2); }
    else { u = w = 0; c.wr *= Math.exp(-9 * dt); }
    c.vx = u * sx + w * cz; c.vz = u * cz - w * sx; c.x += c.vx * dt; c.z += c.vz * dt; c.yaw = wrap(c.yaw + c.wr * dt); c.braking = true; c.life += dt;
    track.project(c.x, c.z, c.s, pr); const h = Math.atan2(pr.tx * c.dir, pr.tz * c.dir), ry = wrap(c.yaw - h); c.s = pr.s; c.p = c.s * c.dir; c.exS = c.hl * Math.abs(Math.cos(ry)) + c.hw * Math.abs(Math.sin(ry)); c.exD = c.hl * Math.abs(Math.sin(ry)) + c.hw * Math.abs(Math.cos(ry));
    const lo = lin(track.gap, c.s) + .5 + c.exD, hi = outerAd(c.s, c.dir) - .3 - c.exD; let ad = pr.d * c.dir; const nX = pr.nx * c.dir, nZ = pr.nz * c.dir; let push = 0; if (ad < lo) push = lo - ad; else if (ad > hi) push = hi - ad;
    if (push) { ad += push; c.x += nX * push; c.z += nZ * push; const vn = c.vx * nX + c.vz * nZ; if (vn * push < 0) { c.vx -= nX * vn * 1.28; c.vz -= nZ * vn * 1.28; const tv = c.vx * pr.tx + c.vz * pr.tz; c.vx -= pr.tx * tv * .06; c.vz -= pr.tz * tv * .06; c.wr = c.wr * .5 + clamp(vn * .12, -1.2, 1.2) * Math.sign(Math.sin(ry * 2) || 1) * c.dir * .6; if (Math.abs(vn) > 2) { const q = Math.sign(-push) * c.exD; for (let k = 0; k < 6; k++) ctx.mods.fx?.spawn?.('spark', c.x + nX * q, c.y + .5, c.z + nZ * q, c.vx * .5, 1.5, c.vz * .5); events.emit('traffic:crash', { x: c.x, y: c.y, z: c.z, force: Math.abs(vn) }); } } }
    c.ad = ad; c.d = ad * c.dir; c.y = pr.y; c.slope = pr.slope * c.dir * Math.cos(ry); c.v = (c.vx * pr.tx + c.vz * pr.tz) * c.dir; c.adv = 0; c.rollV += (-c.roll * 60 - c.rollV * 7) * dt + clamp(w * .02, -.2, .2) * dt * 8; c.roll = clamp(c.roll + c.rollV * dt, -.12, .12); c.pit *= Math.exp(-4 * dt);
    if (Math.hypot(c.vx, c.vz) < .35 && Math.abs(c.wr) < .15) { c.vx = c.vz = c.wr = 0; c.v = 0; c.mode = STOPPED; c.stopT = 0; c.hazard = true; c.ryStop = ry; if (c.ad - c.exD > inner(c.s) + laneN(c.s, c.dir) * LANE - .2) c.broken = true; }
  }
  function resume(c) { // hafif kazadan sonra yola devam
    const n = laneN(c.s, c.dir), L = clamp(Math.round((c.ad - inner(c.s)) / LANE - .5), 0, n - 1); c.mode = DRIVE; c.lane = c.tl = c.from = c.lf = L; c.lc = 1; c.off = c.ad - laneAd(c.s, L); c.offT = rr(-.25, .25); c.ev = c.evT = 0; c.yo = c.ryStop + c.dyaw; c.dyaw = 0; c.yo = c.ryStop; c.hazard = false; c.exS = c.hl; c.exD = c.hw; c.cool = 4; c.v = .1; c.mood *= .85; c.v0 = speedFor(c, c.s);
  }
  /** kazalı araç sırayla: hafifse devam eder, ortaysa dörtlülerle sağa çeker, ağırsa bekler; hiçbiri sonsuza dek yolu kapatmaz */
  let trap = 0; // oyuncu kaza yığınının ortasında kaç saniyedir duruyor
  function stopped(c, dt) {
    const boxed = trap > 1.5 && Math.abs(c.s - P.s) < 40; c.stopT += boxed ? dt * 5 : dt; c.v = 0; c.vx = c.vz = 0; c.adv = 0; c.a = 0; c.braking = c.stopT < 3 && c.stopT > 0; if (c.broken || c.stopT < 3.5) return; const ry = Math.abs(c.ryStop), big = c.T.heavy || c.T.bus;
    if (c.hitDv < 4.5 && ry < .5 && (big || c.rl < .45)) return resume(c); if (ry < 1.5 && c.stopT > (c.hitDv < 9 ? c.limpT : 38)) { resume(c); if (!big) { c.limp = 1; c.limpEnd = clock + 45; c.hazard = true; c.v0 = 5.5; } return; }
    const far = Math.abs(c.s - P.s); if (c.stopT > 75 && (far > 260 || (c.s - P.s) * ctx.dir < -60) || c.stopT > 150 && far > 60) kill(c);
  }
  // ---------- takip / komşu sorguları
  const idm = (c, gap, vl) => { if (gap < .4) return -9; const ss = 2.2 + Math.max(0, c.v * c.Th * rainTh + c.v * (c.v - vl) / (2 * Math.sqrt(c.am * c.bb * rainB))), q = ss / gap; return Math.max(-9, c.am * (-q * q)); };
  const freeA = c => { const r = c.v / Math.max(1, Math.min(c.v0, c.cap)); return r > 1 ? Math.max(-2, -c.am * (r - 1) * 5) : c.am * (1 - r * r * r * r); };
  let lead = null, lGap = 1e9;
  const latOf = (q, dt) => q.ad + (q.proxy ? q.vd * dt : 0);
  function findLead(L, i, c, ad, hw) { lead = null; lGap = 1e9; const look = 45 + c.v * 5, mg = c.v < 3 ? .07 : .28; for (let j = i + 1; j < L.length; j++) { const q = L[j], g = q.p - c.p - q.exS - c.exS; if (g > look) { if (q.p - c.p > look + 24) break; continue; } const o = q.exD + hw + mg; if (Math.abs(q.ad - ad) < o || Math.abs(latOf(q, .5) - ad) < o - .15 || (q.lc < 1 && Math.abs(laneAd(q.s, q.tl) - ad) < o - .4) || (q.pull === 3 && Math.abs(laneAd(q.s, q.lane) - ad) < o - .4)) { lead = q; lGap = g; return; } } }
  /** hedef şerit boş mu; ön/arka boşluk. iyi ise ivme, değilse -99 */
  function tryLane(L, i, c, T, urge) {
    if (c.mask >> T & 1) return -99; // o şerit ileride kapalı
    const ad = laneAd(c.s, T), w = c.hw + .35, front = 45 + c.v * 5; let af = 0;
    for (let j = i + 1; j < L.length; j++) { const q = L[j], g = q.p - c.p - q.exS - c.exS; if (g > front) break; const t = q.tl !== undefined && q.lc < 1 ? laneAd(q.s, q.tl) : 1e9; if (Math.abs(q.ad - ad) < q.exD + w || Math.abs(t - ad) < q.exD + w) { if (g < 2.5 + c.v * .18 * (1 - urge * .6) + Math.max(0, c.v - q.v) * (1.6 - urge * .6)) return -99; af = idm(c, g, q.v); break; } }
    for (let j = i - 1; j >= 0; j--) { const q = L[j], g = c.p - q.p - q.exS - c.exS; if (g > 260) break; const t = q.tl !== undefined && q.lc < 1 ? laneAd(q.s, q.tl) : 1e9; if (Math.abs(latOf(q, .8) - ad) < q.exD + w || Math.abs(t - ad) < q.exD + w) { const dv = Math.max(0, q.v - c.v), need = q.player ? (c.per.see[4] && c.polite < .06 ? 5 + dv * 1.1 : 7 + dv * 2.6) : q.let === c.id ? 1 + dv * .8 : 3 + q.v * .2 * (1 - urge * .6) + dv * (1.9 - urge * .5) + dv * dv * .02; if (g < need) return -99; break; } }
    return Math.min(af + freeA(c), c.am);
  }
  /** aracın sg yönünde (+1 sağ) çarpmadan kayabileceği mesafe */
  function room(L, i, c, sg) {
    let r = sg > 0 ? outerAd(c.s, c.dir) - .35 - c.exD - c.ad : c.ad - lin(track.gap, c.s) - .55 - c.exD;
    for (let k = -1; k <= 1; k += 2) for (let j = i + k; j >= 0 && j < L.length; j += k) { const q = L[j], g = (q.p - c.p) * k; if (g > 52) break; const w = Math.max(0, (c.v - q.v) * k); if (g - q.exS - c.exS > 1.2 + w * .4 + w * w / 14) continue; const e = (q.ad - c.ad) * sg; if (e > 0) { const f = e - q.exD - c.exD - .22; if (f < r) r = f; } }
    return Math.max(0, r);
  }
  /** kaçınma: boş yana ani kırma, ardından fazla toplama */
  function swerve(L, i, c, sg, late) { if (!sg) sg = room(L, i, c, 1) > room(L, i, c, -1) ? 1 : -1; const r = room(L, i, c, sg); if (r < .6) return false; c.swA = sg * Math.min(r - .1, late ? rr(.9, 1.45) : rr(1.2, 1.9)); c.swT = SWT; c.swCool = 8; stats.swerves++; return true; }
  function startLC(c, T, fast) { const r = T > c.lane ? 1 : -1; c.from = c.lf; c.tl = T; c.lc = 0; c.lcDur = (fast ? 1.9 : rr(2.7, 4.1) * c.per.lc); c.lcStuck = 0; c.lcWait = c.usesBlink && !fast ? rr(.5, 1.3) * c.per.lc : fast ? .15 : 0; c.blink = c.usesBlink || fast ? r : 0; stats.laneChanges++; }
  // ---------- olay yerleri: duran kazalı araç, duran polis/barikat, yolda duran oyuncu veya rakip
  const inc = { 1: [], '-1': [] }, incPool = []; let incT = 0; const merging = { 1: 0, '-1': 0 };
  function scanInc() {
    for (let dir = -1; dir <= 1; dir += 2) {
      const I = inc[dir]; while (I.length) incPool.push(I.pop()); let cur = null; merging[dir] = 0;
      for (const q of lists[dir]) {
        if (q.must) merging[dir]++; let kind = 0; if (q.proxy) { if (q.metro) continue; q.still = Math.abs(q.v) < 1.5 ? (q.still || 0) + .2 : 0; if (q.still > (q.police ? .3 : 2.5)) kind = q.police ? 2 : 3; } else if (q.mode === STOPPED ? !q.broken : q.mode === FREE && q.vx * q.vx + q.vz * q.vz < 25) kind = 1;
        if (!kind) continue; const n = laneN(q.s, dir); if (q.ad - q.exD > inner(q.s) + n * LANE - .15) continue;
        if (!cur || q.p - q.exS - cur.p1 > 16) { cur = incPool.pop() || { iv: new Float64Array(24) }; cur.p0 = q.p - q.exS; cur.p1 = q.p + q.exS; cur.kind = 0; cur.mask = 0; cur.m = 0; cur.s = q.s; I.push(cur); }
        cur.p0 = Math.min(cur.p0, q.p - q.exS); cur.p1 = Math.max(cur.p1, q.p + q.exS); if (kind === 2 || !cur.kind) cur.kind = kind; if (cur.m < 12) { cur.iv[cur.m * 2] = q.ad - q.exD; cur.iv[cur.m * 2 + 1] = q.ad + q.exD; cur.m++; }
        for (let l = 0; l < n; l++) if (Math.abs(laneAd(q.s, l) - q.ad) < q.exD + (kind === 2 ? 1.2 : 1.02)) cur.mask |= 1 << l;
      }
      for (const q of I) { // en geniş boşluk (emniyet şeridi dahil)
        const n = laneN(q.s, dir), full = (1 << n) - 1, hi = outerAd(q.s, dir) - .35; let at = lin(track.gap, q.s) + .5; q.all = (q.mask & full) === full; q.gapW = 0; q.gapAd = 0; if (!q.all) continue;
        for (let g = 0; g <= q.m; g++) { let nx = hi, e = hi; for (let k = 0; k < q.m; k++) if (q.iv[k * 2 + 1] > at + .01 && q.iv[k * 2] < nx) { nx = Math.max(at, q.iv[k * 2]); e = q.iv[k * 2 + 1]; } if (nx - at > q.gapW) { q.gapW = nx - at; q.gapAd = (nx + at) / 2; } if (nx >= hi) break; at = Math.max(at, e); }
        q.solid = q.kind === 2 || q.gapW < 2.3;
      }
    }
  }
  /** saniyede 5 kez: ilerideki olay, biten şerit, siren, karşı yoldaki kaza */
  function situ(c, n) {
    c.stopP = 1e12; c.cap = 1e3; c.must = 0; c.mask = 0; c.hold = 0; const on = c.lc < 1 ? c.tl : c.lane;
    for (const q of inc[c.dir]) {
      if (q.p1 < c.p - c.hl - 1) continue; const g = q.p0 - c.p - c.hl; if (g > Math.min(260, 70 + c.v * 9)) break; c.mask = q.mask; const m = q.kind === 2 ? 15 : 9.5;
      if (q.all) {
        if (q.solid || q.gapW < 2 * c.hw + .5) { c.stopP = q.p0 - m; c.hold = 1; }
        else if (g < 60) { const off = q.gapAd - c.ad; c.evT = clamp(q.gapAd - laneAd(c.s, c.lf) - c.off, -7, 7); c.evHold = .5; c.cap = Math.abs(off) > .4 && g < 12 ? 2 : 4.5; if (Math.abs(off) > .4) c.stopP = q.p0 - 2; if (c.lc >= 1) c.cool = Math.max(c.cool, 1); }
      } else if (q.mask >> on & 1) {
        let d = 1; for (; d < n; d++) { const a = on + d < n && !(q.mask >> on + d & 1), b = on - d >= 0 && !(q.mask >> on - d & 1); if (a || b) { c.must = a && b ? (R() < .5 ? 1 : -1) : a ? 1 : -1; if (c.mustP && a && b) c.must = c.mustP; break; } }
        c.stopP = q.p0 - m; if (g < 130 && c.v > 8 && c.hzT <= 0 && c.rl < .6) c.hzT = rr(3, 6.5);
      } else if (g < 75) c.cap = q.kind === 3 ? 17 : c.curious ? 8.5 : 12.5;
      break;
    }
    if (n > laneN(clamp(c.s + c.dir * (30 + c.v * 4.5), 0, LEN), c.dir) || on > n - 1) { // şerit bitiyor
      let x = 0, e = 30 + c.v * 4.5; for (; x < e; x += 15) if (laneN(clamp(c.s + c.dir * x, 0, LEN), c.dir) < on + 1) break; if (x < e || on > n - 1) { c.must = -1; c.stopP = Math.min(c.stopP, c.p + c.hl + Math.max(on > n - 1 ? 3 : 8, x + 4)); }
    }
    if (clock < c.yld) { // sirene yol ver
      const rel = laneAd(c.s, on) - c.yldAd; c.cap = Math.min(c.cap, Math.max(8, c.v0 * .72)); if (Math.abs(rel) < 2.5) { if (on < n - 1 && !(c.mask >> on + 1 & 1)) c.must = 1; c.evT = on < n - 1 ? .6 : Math.max(0, outerAd(c.s, c.dir) - .45 - c.hw - laneAd(c.s, on)); } else c.evT = rel > 0 ? .5 : -.4; c.evHold = .6;
    }
    if (c.curious) for (const q of inc[-c.dir]) { if (q.kind === 3) continue; const e = (q.s - c.s) * c.dir; if (e > -20 && e < 130) { c.cap = Math.min(c.cap, c.v0 * .62); if (c.evHold <= 0) c.offT = -.2; } }
    c.mustP = c.must;
  }
  function decide(L, i, c, aNow) {
    const n = laneN(c.s, c.dir), sA = clamp(c.s + c.dir * (30 + c.v * 4.5), 0, LEN), nA = Math.min(n, laneN(sA, c.dir)), lane = c.lane; c.v0 = speedFor(c, c.s) * c.boost;
    if (c.limp) { if (lane >= n - 1) { c.pull = 4; return; } c.must = 1; }
    if (c.must) { const T = lane + c.must; c.blink = c.must; c.think = .22; if (T >= 0 && T < n && tryLane(L, i, c, T, clock < c.yld || lane > n - 1 ? 1 : clamp(1.1 - (c.stopP - c.p) / 140, .3, 1)) > -50) { startLC(c, T, true); c.blink = c.must; c.cool = 3; } return; }
    if (c.req) { const o1 = lane < nA - 1 ? tryLane(L, i, c, lane + 1, .8) : -99; if (o1 > -50) { startLC(c, lane + 1, true); c.req = 0; c.cool = 9; c.boost = 1; return; } if (lane === nA - 1 && lane > 0) { const o2 = tryLane(L, i, c, lane - 1, .5); if (o2 > -50) { startLC(c, lane - 1, true); c.req = 0; c.cool = 9; return; } } if (c.evHold <= 0) { c.evT = lane < nA - 1 || nA === 1 ? .5 : -.4; c.evHold = .8; } c.boost = 1.18; c.think = .22; if (clock > c.reqT + 5) { c.req = 0; c.boost = 1; c.blink = 0; } return; }
    if (c.boost !== 1 && clock > c.reqT + 6) c.boost = 1; if (c.blink && !c.pull) c.blink = 0; if (c.cool > 0) return;
    const G = c.per, pref = c.T.heavy || c.T.dolmus ? nA - 1 : c.T.bus ? Math.max(1, nA - 1) : Math.round(G.lane * (nA - 1)), keep = G === PERS.aceleci || G === PERS.taksi ? .1 : .24; let best = -1, bg = G.gain;
    for (let k = -1; k <= 1; k += 2) { const T = lane + k; if (T < 0 || T >= nA) continue; if (T === 0 && nA > 1 && (c.T.heavy || c.T.dolmus && nA > 2)) continue; const a = tryLane(L, i, c, T, G === PERS.aceleci || G === PERS.taksi ? .45 : 0); if (a < -50) continue; const g = a - aNow + clamp(Math.abs(lane - pref) - Math.abs(T - pref), -1, 1) * keep; if (g > bg) { bg = g; best = T; } }
    if (best >= 0) { startLC(c, best, false); c.cool = rr(4, 11) * G.cool; }
    else if (c.T.dolmus && !c.pull && !c.mask && clock > c.yld && R() < .035 && lane === nA - 1 && n === nA && kDens > 0 && !(track.flag(c.s) & 7) && !(track.flag(sA) & 7) && lin(track.gap, c.s) < 8 && Math.abs(c.p - P.p) > 60) { c.pull = 1; c.pullT = rr(3.5, 8); }
  }
  function stepCar(L, i, c, dt) {
    c.acc *= Math.exp(-1.5 * dt); c.honk -= dt; c.cool -= dt; c.think -= dt; c.hzT -= dt; if (rainV < .84 && c.phase < .08 && c.hzT < .5) c.hzT = 2; c.flT -= dt; c.flCool -= dt; c.swCool -= dt; c.letCool -= dt; const n = laneN(c.s, c.dir), G = c.per; if ((c.sit -= dt) <= 0) { c.sit = .2; situ(c, n); }
    findLead(L, i, c, c.ad, c.exD); let a = freeA(c), led = lead, lg = lGap; if (led && lg < 0 && lg > -1.6 && !led.player && Math.abs(led.ad - c.ad) < led.exD + c.exD - .05) { bump(c, led, c.v - led.v); c.s = clamp(c.s + Math.max(lg, -9 * dt) * c.dir, 0, LEN); c.p = c.s * c.dir; } if (led) a = Math.min(a, freeA(c) + idm(c, lg, led.v));
    if (c.lc < 1) { findLead(L, i, c, laneAd(c.s, c.tl), c.exD - .15); if (lead && lead !== led) a = Math.min(a, freeA(c) + idm(c, Math.max(lGap, 3), lead.v) * .7); }
    const gs = c.stopP - c.p - c.hl; if (gs < 260) a = Math.min(a, c.hold && gs < 1 ? -c.v * 3 : gs < 1.5 ? (1.6 - c.v) * 2 : freeA(c) + idm(c, gs + 2, 0));
    if (merging[c.dir] && c.v < 24) { // fermuar: her sürücü bir aracı önüne alır
      const my = c.lc < 1 ? c.tl : c.lane; let q = null; for (let j = i + 1; j < L.length; j++) { const e = L[j], g = e.p - c.p; if (g > 42 || led && e.p >= led.p) break; if (e.proxy || !e.must || e.lane + e.must !== my || e.v > c.v + 5) continue; if (c.let === e.id || c.letCool <= 0 && c.polite > .2 && e.lc >= 1) { q = e; break; } }
      if (q) { c.let = q.id; a = Math.min(a, Math.max(-3, idm(c, Math.max(.6, q.p - c.p - q.exS - c.exS), q.v) * .7 + .3)); } else if (c.let) { c.let = 0; c.letCool = 6; }
    } else c.let = 0;
    // tepki gecikmesi: fren ihtiyacı doğunca kişiliğe göre geç basar (çok yakınsa refleks)
    if (a < c.a - 1.5 && c.v > 3) { if (c.lag < c.react && !(led && lg < 3 + Math.max(0, c.v - led.v) * 1.7)) { c.lag += dt; a = c.a; } } else c.lag = Math.max(0, c.lag - dt * 2);
    if (c.shock > 0) { c.shock -= dt; a = Math.min(a, c.shockA); }
    else if (c.v > 14 && !c.T.heavy && R() < dt * .0012 * G.panic) { c.shock = rr(.6, 1.7); c.shockA = -rr(4, 7.5) * rainB; } // ani fren: İstanbul klasiği
    if (a < -5.8 && led && c.v > 11 && c.v - led.v > 4 && lg < c.v * .6 && c.swT <= 0 && c.swCool <= 0) { c.swCool = 5; if (R() < .6) swerve(L, i, c, 0, false); if (R() < .3) honk(c, .3); }
    if (led && !led.proxy) {
      if (c.v > 9 && led.v < 4 && c.a < -2.6 && c.hzT <= 0 && c.rl < .6) c.hzT = rr(3, 6);
      if (c.flCool <= 0 && G.gain < .2 && lg < 24 && c.v > 12 && c.v0 - c.v > 5 && led.mode === DRIVE) { c.flCool = rr(18, 45); c.flT = .75; stats.flashes++; if (led.polite > .35 && !led.req && led.lc >= 1 && !led.pull) ask(led, led.react + rr(.3, 1)); }
    }
    if (c.v < .5) { c.idle += dt; if (c.idle > 3 && c.lc < .06 && c.lcWait <= 0 && c.lane < n) { c.tl = c.lane; c.lc = 1; c.lf = c.lane; c.blink = 0; } if (c.idle > 4 && G.gain < .2 && R() < dt * .05) honk(c); } else c.idle = 0;
    if (c.pull) { // dolmuş yolcu indirir/bindirir; 4: kazalı araç emniyet şeridine çeker
      if (c.pull === 1) { c.blink = 1; a = Math.min(a, -clamp((c.v - 1) * .35, 0, 2.6)); c.evT = 2.25; if (c.v < 1.4) { c.pull = 2; c.hazard = true; } } else if (c.pull === 2) { a = -3; c.pullT -= dt; if (c.pullT < 0) { let ok = true; for (let j = i - 1; j >= 0; j--) { const q = L[j], g = c.p - q.p; if (g > 90) break; if (Math.abs(q.ad - laneAd(c.s, c.lane)) < 2.2 && (q.v > 1 || q.v > 0 && c.pullT > -6) && g < 8 + q.v * 2.6) { ok = false; break; } } if (ok) { c.pull = 3; c.hazard = false; c.blink = -1; c.evT = 0; } } } else if (c.pull === 3) { if (Math.abs(c.ev) < .1) { c.pull = 0; c.blink = 0; } }
      else { c.evT = Math.max(0, outerAd(c.s, c.dir) - .4 - c.hw - laneAd(c.s, c.lane) - c.off); if (c.evT - c.ev < .25) { a = -2.5; if (c.v < .25) { c.mode = STOPPED; c.broken = true; c.stopT = -1e9; c.ryStop = 0; c.pull = 0; stats.pulled++; } } }
    }
    if (c.limp && clock > c.limpEnd && c.mode === DRIVE) { c.limp = 0; c.pull = 0; c.evT = 0; c.hazard = false; c.hzT = 8; c.think = 0; }
    if (c.think <= 0 && c.lc >= 1 && !c.pull) { c.think = rr(.45, 1.1); decide(L, i, c, Math.min(c.am, a)); const w = c.wan; if (c.big && a > -.5) c.offT = rr(-.5, .5); else if (R() < .22) c.offT = G === PERS.dalgin && Math.abs(c.off) > .3 ? -Math.sign(c.off) * rr(0, .15) : rr(-w, w); }
    if (led?.player && lg < 14 && c.v > 6 && led.v < c.v0 * .6 && c.a < -1.5) honk(c);
    c.a += (a - c.a) * Math.min(1, dt * (a < c.a - 2 ? 14 : 6)); if (a < -5) c.a = Math.min(c.a, a * .92); c.v = Math.max(0, c.v + c.a * dt); if (c.v < .05 && a < .1) c.v = 0;
    if (c.lc < 1) {
      if (c.lcWait > 0) { c.lcWait -= dt; if (c.lcWait <= 0 && tryLane(L, i, c, c.tl, .8) < -50 && c.lane <= n - 1) { c.tl = c.lane; c.lc = 1; c.blink = 0; c.lf = c.lane; c.think = .5; } }
      else {
        const np = Math.min(1, c.lc + dt * Math.min(1 / c.lcDur, c.v / 12)), nf = c.from + (c.tl - c.from) * smooth(np), sg = c.tl > c.from ? 1 : -1, dm = (nf - c.lf) * sg * LANE;
        if (dm > 1e-5 && dm > room(L, i, c, sg)) { c.lcStuck += dt; const back = c.lane === c.tl ? c.lane - sg : c.lane; if (c.lcStuck > 1.3 && c.lc < .7 && back >= 0 && back < n && !(c.mask >> back & 1)) { c.from = c.lf; c.tl = c.lane = back; c.lc = 0; c.lcWait = 0; c.lcDur = 2.2; c.lcStuck = 0; c.blink = 0; c.cool = 3; } }
        else { c.lcStuck = 0; c.lc = np; c.lf = nf; if (c.lc > .5) c.lane = c.tl; if (c.lc >= 1) { c.lf = c.lane = c.tl; c.blink = c.req ? c.blink : 0; c.v0 = speedFor(c, c.s) * c.boost; if (c.must) c.think = Math.min(c.think, .1); } }
      }
    } else if (c.lane > n - 1) c.think = Math.min(c.think, .1);
    if (c.evHold > 0) { c.evHold -= dt; if (c.evHold <= 0 && !c.pull) c.evT = 0; }
    const mv = clamp(c.v / 4, 0, 1); c.off += (c.offT - c.off) * Math.min(1, dt * (Math.abs(c.off) > .3 && G === PERS.dalgin ? 1.1 : .35)) * mv;
    let tg = c.evT, k = (c.pull ? 1.1 : 3.4) * mv, mx = 2.6; if (c.swT > 0) { c.swT -= dt; const u = SWT - c.swT; tg = u < .5 ? c.swA : u < .95 ? -c.swA * .42 : 0; k = 5.5 * mv; mx = 4.4; }
    let de = clamp((tg - c.ev) * k, -mx, mx) * dt; if (de > 4e-4 || de < -4e-4) { const r = room(L, i, c, de > 0 ? 1 : -1); if (de > r) de = r; else if (de < -r) de = -r; } c.ev += de;
    c.s = clamp(c.s + c.v * dt * c.dir, 0, LEN); c.p = c.s * c.dir; const lo = lin(track.gap, c.s) + .55 + c.hw, hi = outerAd(c.s, c.dir) - .35 - c.hw, ad = clamp(laneAd(c.s, c.lf) + c.off + c.ev, lo, hi); c.adv += ((ad - c.ad) / Math.max(dt, .001) - c.adv) * Math.min(1, dt * 10); c.ad = ad; if (c.yo) { c.yo *= Math.exp(-Math.min(1.6, c.v * .25) * dt); if (Math.abs(c.yo) < .002) c.yo = 0; }
    c.brk = Math.max(0, c.brk - dt); if (c.a < -1.0 || c.v < .3) c.brk = .22; c.braking = c.brk > 0; c.pit += (clamp(c.a, -9, 3) * .0056 - c.pit) * Math.min(1, dt * 7); c.roll += (clamp(c.dyaw * c.v * .02, -.045, .045) - c.roll) * Math.min(1, dt * 5);
    toWorld(c, dt);
  }
  /** arkadan dokunma: araçlar birbirinin içinden geçmez; hızlıysa ikisi de dörtlülerle sağa çeker */
  function bump(c, q, dv) {
    if (dv <= 0) return; const m = q.proxy ? 1 : q.mass / (c.mass + q.mass); c.v = Math.max(0, c.v - dv * Math.min(1, m * 1.15)); if (!q.proxy && q.mode === DRIVE) q.v += dv * (1 - m) * .85; if (dv < 2) return;
    stats.bumps++; c.hzT = Math.max(c.hzT, 6); if (!q.proxy) q.hzT = Math.max(q.hzT, 6); if (Math.abs(c.p - P.p) < 160 && c.dir === P.dir) events.emit('traffic:crash', { x: (c.x + q.x) / 2, y: c.y, z: (c.z + q.z) / 2, force: dv });
    if (dv > 4) for (const e of [c, q]) if (!e.proxy && e.mode === DRIVE && !e.pull && !e.T.heavy && !e.T.bus) { e.limp = 1; e.limpEnd = clock + 45; e.hazard = true; e.v0 = 5.5; e.think = Math.min(e.think, .6); }
  }
  // ---------- aynadan arkayı görme ve siren
  const RX = ['move', 'hesitate', 'freeze', 'ignore', 'check'], LATE = { sakin: .28, aceleci: .22, dalgin: .5, acemi: .45, taksi: .22, usta: .08 }; let mirClock = 0;
  function look(f) {
    if (!(f.v > 16)) return; const L = lists[f.dir], i = L.indexOf(f); if (i < 0) return;
    for (let j = i + 1; j < L.length; j++) {
      const c = L[j], g = c.p - f.p - (c.exS || 0) - f.exS; if (g > 190) break; if (c.proxy || c.mode !== DRIVE || c.pull || c.limp || g < 0) continue; const cl = f.v - c.v; if (cl < 8) continue; const ttc = g / cl; if (ttc > 5.2 || Math.abs(c.ad - f.ad) > 1.9) continue;
      if (clock - c.mirT > 9) { c.mirT = clock; c.mirDo = 0; c.mirAt = clock + c.react; if (R() < c.per.mirror * (1 - .25 * U.uRain.value)) { let t = R() * 100, k = 0; while (k < 4 && (t -= c.per.see[k]) > 0) k++; c.mirDo = k + 1; } }
      if (c.mirDo && clock >= c.mirAt && ttc > .8) {
        const k = c.mirDo; c.mirDo = 0; stats.rx[RX[k - 1]]++;
        if (k === 1) { if (!c.must) ask(c, 0); } else if (k === 2) { c.blink = 1; c.evT = .45; c.evHold = .7; c.shock = .45; c.shockA = -1; ask(c, 1.25); } else if (k === 3) { c.offT = c.off; c.shock = .8; c.shockA = -1.2; c.cool = Math.max(c.cool, 3); } else if (k === 5 && g > 24 && cl < 30 && ttc > 1.4) { c.shock = .5; c.shockA = -3.6; honk(c, .2); }
      } else if (ttc < 1.2 && ttc > .35 && cl > 13 && c.swT <= 0 && c.swCool <= 0 && c.lc >= 1) { c.swCool = 8; if (R() < LATE[c.pers] && swerve(L, j, c, Math.abs(f.vd) > .6 ? -Math.sign(f.vd) : Math.sign(c.ad - f.ad) || 1, true)) { stats.rx.late++; c.shock = .35; c.shockA = -2.4; if (R() < .5) honk(c, .25); } }
    }
  }
  function mirrors(dt) {
    if ((mirClock -= dt) > 0) return; mirClock = .1; if (P.on) look(P); for (const q of fProx) if (q.on && !q.siren) look(q);
    const N = ctx.police?.units; if (N) for (const u of N) { if (!u.siren || !(Math.abs(u.v) > 5) || !(u.s >= 0)) continue; const side = u.d >= 0 ? 1 : -1; if (u.dir && u.dir !== side) continue; const up = u.s * side, ad = Math.abs(u.d); for (const c of lists[side]) { const g = c.p - up; if (g < -6 || c.proxy || c.mode !== DRIVE || c.limp) continue; if (g > (c.pers === 'dalgin' ? 28 + u.v : 35 + u.v * 2.8)) { if (g > 260) break; continue; } if (clock > c.yld) { c.sit = Math.min(c.sit, c.react * .5); stats.yields++; } c.yld = clock + 1.1; c.yldAd = ad; } }
  }
  // ---------- oyuncu etkileşimi
  function interact(dt) {
    const v = ctx.player; if (!v) return; const L = lists[P.dir], near = 60; if (ctx.input?.hit?.('KeyH')) onHorn(null);
    if (ctx.input?.hit?.('KeyF') || ctx.flashNow) { ctx.flashNow = false; events.emit('flash', { x: v.x, y: v.y, z: v.z }); let best = null, bg = 110; for (const c of L) { if (c.proxy || c.mode || c.p <= P.p) continue; const g = c.p - P.p; if (g < bg && Math.abs(c.ad - P.ad) < c.hw + 1.5) { bg = g; best = c; } } if (best && best.polite > .14) ask(best, rr(.25, .8)); else if (best && R() < .5) { best.shock = .5; best.shockA = -2.5; } }
    for (const c of L) {
      if (c.proxy || c.mode !== DRIVE) continue; const dp = c.p - P.p, adp = Math.abs(dp); if (adp > near || c.limp) continue; const dad = c.ad - P.ad, side = Math.abs(dad) - c.hw - P.hw, ol = adp - c.hl - P.hl;
      if (ol < 2.5 && side < .75 && c.ev * dad > -.4 && !c.pull) { const t = clamp(c.ev + Math.sign(dad) * (.95 - Math.max(0, side)), -1.25, 1.25); c.evT = t; c.evHold = 1.1; if (side < .35) { c.shock = Math.max(c.shock, .25); c.shockA = -1.6; if (R() < dt * 1.2) honk(c, .3); } }
      if (P.v < -4 && dp > 0 && ol < 120 && Math.abs(dad) < 2.4) { c.evT = clamp(Math.sign(dad || 1) * 1.6, -1.6, 1.6); c.evHold = 1; c.shock = .3; c.shockA = -6; honk(c); }
    }
  }
  function ask(c, delay) { c.req = 1; c.reqT = clock + delay; c.think = delay; }
  const onHorn = e => { const v = ctx.player; if (!v) return; const x = e?.x ?? v.x, z = e?.z ?? v.z; for (const c of cars) { if (c.mode !== DRIVE) continue; const q = (c.x - x) ** 2 + (c.z - z) ** 2; if (q > 55 * 55 || c.dir !== P.dir) continue; const g = c.p - P.p; if (g < 0) continue; if (Math.abs(c.ad - P.ad) < 2) { if (c.polite > .3) ask(c, rr(.3, 1)); else if (R() < .3) { c.shock = .5; c.shockA = -3; } } else if (q < 600 && R() < .35) { c.evT = Math.sign(c.ad - P.ad) * .45; c.evHold = 1.2; } } };
  events.on('horn', onHorn);
  function nearMiss(dt) {
    comboT -= dt; if (comboT <= 0) combo = 0; const v = ctx.player; if (!v) return;
    for (const c of lists[P.dir]) {
      if (c.proxy && !c.metro) continue; const dp = Math.abs(c.p - P.p); if (dp > 40) { c.nm = 0; continue; } const ol = dp - c.exS - P.hl; if (ol < .2) { if (!c.nm) { c.nm = 1; c.nmMin = 9; c.nmRel = 0; } const g = Math.abs(c.ad - P.ad) - c.exD - P.hw; if (g < c.nmMin) c.nmMin = g; const r = Math.abs(P.v - c.v); if (r > c.nmRel) c.nmRel = r; if (clock - (c.hitT ?? -99) < 1) c.nm = 2; }
      else if (c.nm) { if (c.nm === 1 && c.nmMin < 1.1 && c.nmMin > -.35 && c.nmRel > 7 && v.speed > 19 && clock - lastCrash > .6) { combo++; comboT = 4.5; stats.nearmiss++; events.emit('nearmiss', { dist: Math.max(.05, c.nmMin), speed: v.speed, rel: c.nmRel, count: combo, side: Math.sign((c.ad - P.ad) * 1), oncoming: P.v < 0, x: c.x, y: c.y, z: c.z, type: c.T?.type || 'metrobus' }); if (R() < .3) honk(c, .15); } c.nm = 0; }
    }
  }
  let lastCrash = -9; events.on('crash', e => { if (e?.player === false) return; lastCrash = clock; combo = 0; });
  // ---------- listeler
  function proxy(q, s, d, vx, vz, hl, hw) { q.s = s; const dir = d >= 0 ? 1 : -1; frame(s); q.v = (vx * tx + vz * tz) * dir; q.vd = (vx * -tz + vz * tx) * dir; q.ad = Math.abs(d); q.p = s * dir; q.hl = q.exS = hl; q.hw = q.exD = hw; if (q.dir !== dir || !q.on) { if (q.on) drop(q); q.dir = dir; q.on = true; lists[dir].push(q); } }
  const drop = q => { const L = lists[q.dir], i = L.indexOf(q); if (i >= 0) L.splice(i, 1); q.on = false; };
  function foreign() {
    let k = 0; for (const b of bodies) if (!b.traffic) { const q = fProx[k] || (fProx[k] = { proxy: true, on: false, dir: 1 }); if (!(b.s >= 0)) { if (q.on) drop(q); k++; continue; } if (q.body !== b) { q.body = b; q.still = 0; } q.police = !!b.police; q.siren = q.police; k++; proxy(q, b.s, b.d, b.vx, b.vz, b.hl, b.hw); } for (; k < fProx.length; k++) if (fProx[k].on) drop(fProx[k]);
  }
  function sortList(L) { for (let i = 1; i < L.length; i++) { const c = L[i]; let j = i - 1; if (L[j].p <= c.p) continue; while (j >= 0 && L[j].p > c.p) { L[j + 1] = L[j]; j--; } L[j + 1] = c; } }
  function pileup(L) { // serbest araçların diğerlerine çarpması
    for (let i = 0; i < L.length; i++) { const c = L[i]; if (c.proxy || c.mode !== FREE) continue; for (let k = -1; k <= 1; k += 2) for (let j = i + k; j >= 0 && j < L.length; j += k) { const q = L[j], g = Math.abs(q.p - c.p) - q.exS - c.exS; if (Math.abs(q.p - c.p) > 26) break; if (q.proxy || g > 0) continue; const w = Math.abs(q.ad - c.ad) - q.exD - c.exD; if (w > 0) continue;
      const along = g > w; frame(c.s); let nx, nz; if (along) { const e = Math.sign(q.p - c.p) || 1; nx = tx * c.dir * e; nz = tz * c.dir * e; } else { const e = Math.sign(q.ad - c.ad) || 1; nx = -tz * c.dir * e; nz = tx * c.dir * e; }
      const pen = -Math.max(g, w), vr = (c.vx - q.vx) * nx + (c.vz - q.vz) * nz, m = c.mass * q.mass / (c.mass + q.mass); if (q.mode !== FREE && (vr > 1.2 || q.mode === DRIVE && pen > .25)) { q.mode = FREE; q.life = 0; q.hazard = true; q.ctrl = .7; q.wr = 0; }
      const share = q.mode === FREE ? .5 : 1; c.x -= nx * pen * share; c.z -= nz * pen * share; if (share < 1) { q.x += nx * pen * .5; q.z += nz * pen * .5; }
      if (vr > 0) { const J = vr * m * 1.2; c.vx -= nx * J / c.mass; c.vz -= nz * J / c.mass; q.vx += nx * J / q.mass; q.vz += nz * J / q.mass; const tw = clamp(vr * .1, 0, .9); c.wr += tw * (R() - .5) * 2; q.wr += tw * (R() - .5) * 2; if (vr > 2.5) { events.emit('traffic:crash', { x: (c.x + q.x) / 2, y: c.y, z: (c.z + q.z) / 2, force: vr }); for (let e = 0; e < 8; e++) ctx.mods.fx?.spawn?.('spark', (c.x + q.x) / 2, c.y + .6, (c.z + q.z) / 2, c.vx * .5, 2, c.vz * .5); } }
    } }
  }
  // ---------- doğma / ölme (yalnızca görüş dışı uçlarda)
  const minP = new Float64Array(8), maxP = new Float64Array(8);
  const blocked = (s, dir) => { for (const b of blocks) if (b.t > clock && b.side === dir && s > b.a && s < b.b) return true; return false; };
  function flow(dir) {
    const L = lists[dir], fwd = dir === ctx.dir, c0 = P.s * dir, lo = c0 - (fwd ? BEHIND : AH), hi = c0 + (fwd ? AH : BEHIND); minP.fill(1e12); maxP.fill(-1e12);
    for (let i = L.length - 1; i >= 0; i--) { const c = L[i]; if (c.metro) { if (c.p < minP[0]) minP[0] = c.p - 12; if (c.p > maxP[0]) maxP[0] = c.p + 12; continue; } if (c.proxy) continue; if (c.p < lo - 45 || c.p > hi + 45 || c.s < 25 || c.s > LEN - 25) { kill(c); continue; } const a = Math.min(7, c.tl); if (c.p < minP[a]) minP[a] = c.p; if (c.p > maxP[a]) maxP[a] = c.p; const b = Math.min(7, c.lane); if (c.p < minP[b]) minP[b] = c.p; if (c.p > maxP[b]) maxP[b] = c.p; }
    if (cars.length > 300 || kNow() < .02) return;
    for (let e = 0; e < 2; e++) { const p = e ? hi : lo, s = p * dir; if (s < 40 || s > LEN - 40 || blocked(s, dir)) continue; const n = laneN(s, dir); for (let l = 0; l < n; l++) { const g = e ? p - maxP[l] : minP[l] - p; if (g < gapFor(dir, e, l)) continue; const T = chooseType(l, n), need = T.hl + 8; setGap(dir, e, l, Math.max(18, headway(p, dir, l, n, e ? 1 : -1))); if (g < need + 8) continue; if (e && l === n - 1 && fwd && shoulderIn-- <= 0) { shoulderIn = Math.round(rr(45, 110)); breakdown(dir, s, n); } const ad = laneAd(s, l); let vl = 99, bad = false; for (const q of L) { const x = q.p - p, y = Math.abs(q.ad - ad) < (q.exD || 1) + T.hw + .3; if (y && Math.abs(x) < (q.exS || 3) + need) { bad = true; break; } if (y && x > 0 && x < 90) vl = Math.min(vl, Math.sqrt(q.v * q.v + 7 * (x - (q.exS || 3) - T.hl - 3))); } if (bad) continue; const c = makeCar(T, dir, s, l); c.v = Math.min(c.v, vl); } }
  }
  let shoulderIn = 12;
  function breakdown(dir, s, n) { if (track.flag(s) & 7) return; const T = pick(road, t => t.heavy || t.bus ? 0 : t.weight); if (T.heavy || T.bus) return; const c = makeCar(T, dir, s, n - 1); c.mode = STOPPED; c.v = 0; c.vx = c.vz = 0; c.ryStop = 0; c.ad = Math.max(inner(s) + lanesF(s, dir) * LANE + .1 + T.hw, outerAd(s, dir) - .4 - T.hw); c.hazard = true; c.broken = true; c.stopT = -1e9; c.adv = 0; c.v = 0; toWorld(c, 0); c.vx = c.vz = 0; }
  function fill() {
    while (cars.length) kill(cars[cars.length - 1]); const s0 = P.s; for (const k in nextGap) delete nextGap[k];
    for (let dir = -1; dir <= 1; dir += 2) { const fwd = dir === ctx.dir, c0 = s0 * dir, lo = c0 - (fwd ? BEHIND : AH), hi = c0 + (fwd ? AH : BEHIND); for (let l = 0; l < 6; l++) for (let p = lo - 900 - R() * 300; p < hi;) { const s = p * dir; if (s < 40 || s > LEN - 40) { p += 50; continue; } const n = laneN(s, dir); if (l >= n || blocked(s, dir)) { p += 40; continue; } const T = chooseType(l, n), q = p + T.hl; if (q < lo) { p = q + T.hl + Math.min(4000, headway(q, dir, l, n)) - 4; continue; } const near = dir === P.dir && Math.abs(q - c0) < 45 + T.hl; if (!near) makeCar(T, dir, q * dir, l); p = q + T.hl + Math.min(4000, headway(q, dir, l, n)) - 4; } }
    for (const d of [1, -1]) { sortList(lists[d]); const L = lists[d]; for (let i = L.length - 1; i >= 0; i--) { const c = L[i]; if (!c.proxy) { findLead(L, i, c, c.ad, c.exD); if (lead) c.v = Math.min(c.v, Math.max(8, lead.v + lGap * .12)); c.vx *= 1; } } }
    if (R() < .5) { const s = s0 + ctx.dir * rr(350, 800); if (s > 100 && s < LEN - 100) breakdown(ctx.dir, s, laneN(s, ctx.dir)); }
  }

  // ---------- metrobüs
  const M0 = 57560, M1 = 105760, XW0 = 97330, XW1 = 97560, XE0 = 101250, XE1 = 101450, BHL = metroT?.hl || 9, BHW = metroT?.hw || 1.27;
  const stns = (world.stations || []).map(a => ({ s: a[0], len: a[2] || 60, name: a[1] })).filter(a => lin(track.gap, a.s) > 5);
  const busD0 = s => { return Math.min(lin(track.gap, s) - 2.0, 3.56); };
  /** işaretli d: metrobüs yolunda SOL tarafta (ters akış), köprüde normal şeritte */
  function busD(s, dir) { const m = s <= XW0 || s >= XE1 ? 0 : s < XW1 ? smooth((s - XW0) / (XW1 - XW0)) : s <= XE0 ? 1 : 1 - smooth((s - XE0) / (XE1 - XE0)); const a = m < 1 ? -dir * busD0(s) : 0, b = m > 0 ? dir * laneAd(s, 0) : 0; return a + (b - a) * m; }
  const inX = s => (s > XW0 - 14 && s < XW1 + 6) || (s > XE0 - 6 && s < XE1 + 14);
  function makeBus(dir, s, v) { const b = busPool.pop() || {}; Object.assign(b, { T: metroT, traffic: true, metro: true, type: 'metrobus', dir, s, p: s * dir, v, a: 0, d: 0, ad: 0, hl: BHL, hw: BHW, h: metroT.h, exS: BHL, exD: BHW, mass: 17500, dwell: 0, done: 0, braking: false, yaw: 0, bend: 0, pit: 0, roll: 0, hazard: false, blink: 0, phase: R(), door: 0, col: b.col || new THREE.Color(metroT.src.colors?.[0] ?? 0xffffff), proxy: true, on: false, xen: 1, vd: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, slope: 0, nm: 0, hitT: -99, lt: .35, rl: .2, lit: -1, hzT: 0, flT: 0, spray: 0, v0: rr(66, 80) / 3.6, end: false, shake: 0 }); b.onHit ||= (J, nx, nz) => { b.hitT = clock; b.shake = Math.min(1, b.shake + Math.abs(J) / 60000); b.v *= .97; if (b.nm) b.nm = 2; }; bodies.push(b); buses.push(b); busPose(b, 0); return b; }
  function killBus(i) { const b = buses[i]; if (b.on) drop(b); const k = bodies.indexOf(b); if (k >= 0) { bodies[k] = bodies[bodies.length - 1]; bodies.pop(); } buses.splice(i, 1); busPool.push(b); }
  function at(s, dir) { const d = busD(s, dir); frame(s); ax = fx - tz * d; ay = fy; az = fz + tx * d; adN = d; } let ax = 0, ay = 0, az = 0, adN = 0;
  function busPose(b, dt) { // ön ve arka gövde yolu izler: gerçek körük açısı
    const j = b.dir, h = BHL; at(b.s + j * h * .85, j); const x1 = ax, y1 = ay, z1 = az; at(b.s - j * h * .85, j); const x3 = ax, y3 = ay, z3 = az; at(b.s, j); const od = b.d; b.d = adN; b.ad = Math.abs(adN); const y1a = Math.atan2(x1 - ax, z1 - az), y2a = Math.atan2(ax - x3, az - z3); b.bend = wrap(y1a - y2a); b.yaw = y2a + b.bend * .5; b.x = ax; b.y = ay; b.z = az; b.slope = (y1 - y3) / (1.7 * h); b.vx = Math.sin(b.yaw) * b.v; b.vz = Math.cos(b.yaw) * b.v; b.vd = 0; b.p = b.s * j; b.lat = dt ? (adN - od) / dt : 0; }
  let busGap = { 1: 300, '-1': 250 };
  function updBuses(dt) {
    if (!metroT) return; for (let i = buses.length - 1; i >= 0; i--) {
      const b = buses[i], j = b.dir, far = Math.abs(b.s - P.s); if (far > (j === ctx.dir ? AHEAD : AHEAD) + 80 || (b.end && far > 420)) { killBus(i); continue; }
      let a = 1.0 * (1 - (b.v / (b.v0 * rainV)) ** 4); const mixed = b.s > XW1 - 60 && b.s < XE0 + 60; if (inX(b.s + j * 30)) a = Math.min(a, (11 - b.v) * .5);
      let g = 1e9, vl = 0; for (const q of buses) if (q !== b && q.dir === j) { const e = q.p - b.p - 2 * BHL; if (e > -4 && e < g) { g = e; vl = q.v; } }
      if (mixed || inX(b.s + j * 25)) { const L = lists[j]; for (const q of L) if (q !== b && !(q.metro)) { const e = q.p - b.p - q.exS - BHL; if (e > -1 && e < g && Math.abs(q.ad - laneAd(q.s, 0)) < q.exD + 1.5) { g = Math.max(.5, e); vl = q.v; } } }
      if (g < 200) { const q = (3 + Math.max(0, b.v * 1.3 + b.v * (b.v - vl) / 2.4)) / Math.max(.4, g); a = Math.min(a, 1 - q * q); }
      if (!inX(b.s) && inX(b.s + j * 36)) { const out = !b.on; for (const q of buses) if (q.dir !== j && (inX(q.s) && Math.abs(q.s - b.s) < 400 || out && inX(q.s + q.dir * 90) && q.dwell <= 0)) a = Math.min(a, -Math.max(.5, b.v * 1.1)); } // yola çıkacak olan bekler
      // istasyon
      if (b.dwell > 0) { a = -3; if (b.v < .1) { b.dwell -= dt; b.door = Math.min(1, b.door + dt); } if (b.dwell <= 0) { b.door = 0; } }
      else if (!b.end) { let st = null, sd = 1e9; for (const q of stns) { const stop = q.s * j + Math.max(0, q.len / 2 - BHL - 3), e = stop - b.p; if (e > -1.5 && e < sd && q.s !== b.done) { sd = e; st = q; } } if (st && sd < 190) { const vt = Math.sqrt(Math.max(0, 2 * 1.15 * (sd - .3))); if (b.v > vt - .1) a = Math.min(a, clamp((vt - b.v) * 2.2 - 1.05, -3.2, 1)); if (sd < 1 && b.v < 1.2 || sd < .35) { b.dwell = rr(6, 13); b.done = st.s; } }
        const E = j > 0 ? M1 - b.s : b.s - M0; if (E < 60) { a = Math.min(a, -Math.max(.6, b.v * b.v / (2 * Math.max(2, E - 4)))); if (b.v < .3) b.end = true; } } else a = -3;
      b.a += (a - b.a) * Math.min(1, dt * 4); b.v = Math.max(0, b.v + b.a * dt); b.s = clamp(b.s + b.v * dt * j, 0, LEN); b.braking = b.a < -.5 || b.v < .2; b.pit = clamp(b.a, -4, 2) * .002; b.shake *= Math.exp(-2 * dt); b.roll = Math.sin(clock * 11 + b.phase * 9) * b.shake * .02; busPose(b, dt); b.blink = inX(b.s) ? (j > 0) === (b.s < 99000) ? 1 : -1 : 0; b.hazard = b.end;
      const inRoad = b.d * j > lin(track.gap, b.s) - .5; if (inRoad !== b.on) { if (inRoad) { b.on = true; lists[j].push(b); } else drop(b); }
    }
    for (let j = -1; j <= 1; j += 2) for (let e = 0; e < 2; e++) { const p = P.s * j + (e ? AHEAD : -AHEAD), s = p * j; if (s < M0 + 70 || s > M1 - 70 || inX(s)) continue; let g = 1e9; for (const b of buses) if (b.dir === j) g = Math.min(g, e ? p - b.p : b.p - p); if (s > XW1 && s < XE0 && lists[j].some(q => !q.proxy && Math.abs(q.p - p) < BHL + 16 && Math.abs(q.ad - laneAd(q.s, 0)) < 2.6)) continue; if (g > busGap[j]) { busGap[j] = rr(170, 620); makeBus(j, s, 18); } }
    for (let j = -1; j <= 1; j += 2) { const s = j > 0 ? M0 + 12 : M1 - 12; if (Math.abs(s - P.s) > 520 && Math.abs(s - P.s) < AHEAD) { let g = 1e9; for (const b of buses) if (b.dir === j) g = Math.min(g, Math.abs(b.s - s)); if (g > busGap[j] + 60) { busGap[j] = rr(170, 620); makeBus(j, s, 4); } } }
  }
  function fillBuses() { while (buses.length) killBus(buses.length - 1); if (metroT) for (let j = -1; j <= 1; j += 2) for (let p = P.s * j - AHEAD + rr(0, 200); p < P.s * j + AHEAD; p += rr(190, 640)) { const s = p * j; if (s > M0 + 70 && s < M1 - 70 && !inX(s) && !(s > XW0 && s < XE1 && Math.abs(s - P.s) < 60 && j === P.dir)) { const b = makeBus(j, s, 17); if (s > XW0 && s < XE1) for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (c.dir === j && c.lane === 0 && Math.abs(c.s - s) < BHL + 14) kill(c); } } } }

  // ---------- çizim
  const mt = new THREE.Matrix4(), me = mt.elements, camF = new THREE.Vector3(), cp = new THREE.Vector3(); let nl = 0, np = 0, ns = 0, ox = 0, oy = 0, oz = 0; const LQ = [0.5, .75, 1, 1.4];
  function lamp(x, y, z, size, r, g, b, kind, dx, dy, dz) { if (nl >= MAXL) return; const i = nl++, a = lP.array, c = lC.array, d = lD.array; a[i * 4] = x; a[i * 4 + 1] = y; a[i * 4 + 2] = z; a[i * 4 + 3] = size; c[i * 4] = r; c[i * 4 + 1] = g; c[i * 4 + 2] = b; c[i * 4 + 3] = kind; d[i * 3] = dx; d[i * 3 + 1] = dy; d[i * 3 + 2] = dz; }
  function ground(A, B, C, n, x, y, z, w, fxx, fzz, l, sl, r, g, b, k) { if (n >= MAXP) return n; A = A.array; B = B.array; C = C.array; const i = n * 4; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = w; B[i] = fxx; B[i + 1] = fzz; B[i + 2] = l; B[i + 3] = sl; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = k; return n + 1; }
  let heroD = 46;
  function shadowBody(c, x, y, z) { // gövdeden biraz küçük: aracın kendi üstüne leke düşmesin
    const T = c.T, m = shadowProxy[T.h > 2.2 ? 1 : 0], i = m.count; if (i >= SHN) return; m.count = i + 1; const a = m.instanceMatrix.array, o = i * 16, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), w = T.hw * .95, l = T.hl * .95, h = T.h * .95, sl = c.slope;
    a[o] = cs * w; a[o + 1] = c.roll * w; a[o + 2] = -sn * w; a[o + 3] = 0; a[o + 4] = -sn * sl * h; a[o + 5] = h; a[o + 6] = -cs * sl * h; a[o + 7] = 0; a[o + 8] = sn * l; a[o + 9] = sl * l; a[o + 10] = cs * l; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  }
  let sunOn = false, dayK = 0, lampK = 1;
  function draw(c, lodD) {
    const T = c.T, x = c.x - ox, y = c.y - oy, z = c.z - oz, cx = c.x - cp.x, cz = c.z - cp.z, dist2 = cx * cx + cz * cz, fwd = cx * camF.x + cz * camF.z, big = T.hl + 4; if (sunOn && dist2 < 57600) shadowBody(c, x, y, z); if (fwd < -big - 26) return; if (dist2 > 3600) { const lat = Math.abs(cx * camF.z - cz * camF.x); if (lat > fwd * 1.75 + 30) return; }
    const dist = Math.sqrt(dist2), nearL = dist < lodD * (T.metro || T.bus || T.dolmus || T.heavy ? 2.6 : 1), hero = T.hero && T.nh < T.heroCap && dist < heroD * (T.metro || T.bus || T.heavy ? 1.6 : 1), m = hero ? T.hero : nearL ? T.near : T.far, i = hero ? T.nh : nearL ? T.nn : T.nf; if (!hero && i >= T.cap) return; if (hero) T.nh++; else if (nearL) T.nn++; else T.nf++;
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), sl = c.slope + c.pit, il = 1 / Math.hypot(1, sl), Fx = sn * il, Fy = sl * il, Fz = cs * il, ro = c.roll; let Xx = cs, Xy = ro, Xz = -sn; const Yx = Fy * Xz - Fz * Xy, Yy = Fz * Xx - Fx * Xz, Yz = Fx * Xy - Fy * Xx;
    me[0] = Xx; me[1] = Xy; me[2] = Xz; me[4] = Yx; me[5] = Yy; me[6] = Yz; me[8] = Fx; me[9] = Fy; me[10] = Fz; me[12] = x; me[13] = y; me[14] = z; me[3] = me[7] = me[11] = 0; me[15] = 1; mt.toArray(m.instanceMatrix.array, i * 16); const col = m.instanceColor.array; const gr = m === T.far && T.heavy ? .75 : 0; col[i * 3] = c.col.r + (.42 - c.col.r) * gr; col[i * 3 + 1] = c.col.g + (.42 - c.col.g) * gr; col[i * 3 + 2] = c.col.b + (.42 - c.col.b) * gr;
    const want = lampK > c.lt || U.uRain.value > .25 && c.rl < .8 || (track.flag(c.s) & 4) ? 1 : 0; if (c.lit < 0) c.lit = want; else c.lit += clamp(want - c.lit, -ctx.dt * 3, ctx.dt * 3); const lit = Math.max(c.lit, c.flT > 0 && c.flT * 3.6 % 1 > .45 ? 1.9 : 0);
    const hz = c.hazard || c.hzT > 0 || U.uRain.value > .6 && c.rl < .13, on = (clock * 1.45 + c.phase) % 1 < .52, bl = on && (hz || c.blink < 0), br = on && (hz || c.blink > 0), la = m.userData.lamp.array; la[i * 4] = c.braking ? 1 : 0; la[i * 4 + 1] = T.metro && !T.src.mid ? c.bend : lit; if (nearL || hero) { c.spin = ((c.spin || 0) + (c.v || 0) * ctx.dt / T.R) % 6.2831853; const fa = m.userData.fx.array; fa[i * 4] = c.spin; fa[i * 4 + 1] = T.metro ? c.bend || 0 : 0; fa[i * 4 + 2] = c.fseed ??= Math.random(); } la[i * 4 + 2] = bl ? 1 : 0; la[i * 4 + 3] = br ? 1 : 0;
    // uç noktada yumuşak belirme
    const fade = clamp(((c.metro ? AHEAD : AH) + 50 - Math.abs(c.s - P.s)) / 90, 0, 1); if (fade <= 0) return;
    const L = T.lamps, facing = -(cx * sn + cz * cs); // >0: ön yüzü kameraya

    if (lit > .02 && facing > -T.hl * 1.2) { const h = lit * fade * (c.xen ? 9 : 7.5), r = h * (c.xen ? .86 : 1), g = h * (c.xen ? .95 : .80), b = h * (c.xen ? 1.12 : .52); for (let k = -1; k <= 1; k += 2) { const lx = L.hx * k, ly = L.hy, lz = L.hz; lamp(x + Xx * lx + Yx * ly + Fx * lz, y + Xy * lx + Yy * ly + Fy * lz, z + Xz * lx + Yz * ly + Fz * lz, .62, r, g, b, 0, Fx, Fy - .02, Fz); } }
    if ((c.braking || c.lit > .02) && facing < T.hl * 1.2) { const h = fade * (c.braking ? 6.5 : 1.7 * c.lit); for (let k = -1; k <= 1; k += 2) { const lx = L.tx * k, ly = L.ty, lz = L.tz; lamp(x + Xx * lx + Yx * ly + Fx * lz, y + Xy * lx + Yy * ly + Fy * lz, z + Xz * lx + Yz * ly + Fz * lz, c.braking ? .42 : .3, h, h * .045, h * .02, 1, -Fx, -Fy, -Fz); } if (c.braking && dist < 320 && !T.heavy) lamp(x + Yx * L.by + Fx * L.bz, y + Yy * L.by + Fy * L.bz, z + Yz * L.by + Fz * L.bz, .24, 4 * fade, .16 * fade, .08 * fade, 1, -Fx, -Fy, -Fz); }
    if (bl || br) for (let k = -1; k <= 1; k += 2) if (k > 0 ? bl : br) { const lx = (T.hw - .12) * k; const e = 4.6 * fade; lamp(x + Xx * lx + Yx * L.hy + Fx * L.hz * .97, y + Xy * lx + Yy * L.hy + Fy * L.hz, z + Xz * lx + Yz * L.hy + Fz * L.hz * .97, .4, e, e * .42, e * .03, 2, Fx + Xx * k * .5, 0, Fz + Xz * k * .5); lamp(x + Xx * lx + Yx * L.ty + Fx * L.tz * .97, y + Xy * lx + Yy * L.ty + Fy * L.tz, z + Xz * lx + Yz * L.ty + Fz * L.tz * .97, .4, e, e * .42, e * .03, 2, -Fx + Xx * k * .5, 0, -Fz + Xz * k * .5); }
    if (c.lit > .02 && (T.heavy || T.bus || T.metro)) { if (dist < 420) for (let k = -1; k <= 1; k += 2) { const e = 1.1 * fade * c.lit, lx = (T.hw - .15) * k, ly = T.h - .12; lamp(x + Xx * lx + Yx * ly + Fx * T.hl * .96, y + Yy * ly + Fy * T.hl, z + Xz * lx + Yz * ly + Fz * T.hl * .96, .22, e, e * .55, e * .1, 2, Fx, 0, Fz); lamp(x + Xx * lx + Yx * ly - Fx * T.hl * .98, y + Yy * ly - Fy * T.hl, z + Xz * lx + Yz * ly - Fz * T.hl * .98, .2, e, .03, .02, 2, -Fx, 0, -Fz); } }
    if (dist < 330) {
      const q = clamp((330 - dist) / 120, 0, 1) * fade, l = T.heavy || T.bus || T.metro ? 11 : 12.5, e = .165 * q * lit, sr = c.slope; let k = T.hl - .3 + l; if (e > .002 && dayK < .95) np = ground(pX, pD, pC, np, x + sn * k, y + sr * k + .05, z + cs * k, 4.3, sn, cs, l, sr, e * (c.xen ? .88 : 1), e * (c.xen ? .96 : .84), e * (c.xen ? 1.1 : .58), 0);
      const re = (c.braking ? .30 : .07 * c.lit) * q; k = -(T.hl + 1.0); if (re > .002 && dayK < .95) np = ground(pX, pD, pC, np, x + sn * k, y + sr * k + .05, z + cs * k, T.hw * 1.7, sn, cs, 2.6, sr, re, re * .05, re * .03, 1);
      if ((bl || br) && dayK < .95) { const s2 = (br ? -1 : 0) + (bl ? 1 : 0), a2 = .11 * q; np = ground(pX, pD, pC, np, x + cs * s2 * T.hw, y + .055, z - sn * s2 * T.hw, T.hw * 1.6 + 1, sn, cs, T.hl + 1.6, sr, a2, a2 * .42, a2 * .03, 1); }
      if (dist > 84 || !ctx.mods.fx) ns = ground(sX, sD, sC, ns, x, y + .03, z, T.hw + .38, sn, cs, T.hl + .42, sr, T.hw * .78 / (T.hw + .38), T.hl * .86 / (T.hl + .42), 0, (.82 - .2 * dayK) * q);
    }
  }
  const up = (a, n, k) => { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * k); a.needsUpdate = true; } };
  for (const T of types) { // lamba konumları: araç modeli bildirirse onlar, yoksa ölçülerden
    const g = T.src.lamps || T.src.lampsLocal || T.src.lampGeo || {}, v = (a, i, d) => { const q = a?.[0] ?? a; const n = Array.isArray(q) ? q[i] : q && q[['x', 'y', 'z'][i]]; return Number.isFinite(n) ? n : d; }, H = g.head || g.heads || g.headlights || g.front, B = g.tail || g.tails || g.taillights || g.rear, tall = T.heavy || T.bus || T.metro;
    T.lamps = { hx: Math.abs(v(H, 0, T.hw - .27)), hy: v(H, 1, tall ? .78 : T.h > 1.9 ? .85 : .66), hz: v(H, 2, T.hl - .04), tx: Math.abs(v(B, 0, T.hw - .22)), ty: v(B, 1, tall ? .95 : T.h > 1.9 ? 1.0 : .86), tz: v(B, 2, -T.hl + .03), by: T.h > 1.9 ? T.h - .12 : T.h * .9, bz: T.h > 1.9 ? -T.hl : -T.hl * .55 };
  }
  const size = new THREE.Vector2();
  function render() {
    const v = ctx.player; if (!v) return; ox = Math.round(v.x); oy = Math.round(v.y); oz = Math.round(v.z); group.position.set(ox, oy, oz); group.updateMatrixWorld(true); ctx.camera.getWorldDirection(camF); camF.y = 0; camF.normalize(); cp.copy(ctx.camera.position); if ((cp.x - v.x) ** 2 + (cp.z - v.z) ** 2 > 1e6) { cp.set(v.x, v.y, v.z); camF.set(Math.sin(v.yaw), 0, Math.cos(v.yaw)); }
    for (const T of types) T.nn = T.nf = T.nh = 0; heroD = 46 * [.4, .7, 1, 1.5][ctx.quality ?? 2]; nl = np = ns = 0; dayK = U.uDay?.value || 0; lampK = ctx.clock?.head ?? U.uLamps?.value ?? 1; const lod = 170 * LQ[ctx.quality ?? 2] * (1 + .5 * dayK); sunOn = (ctx.clock?.el ?? -1) > -.03; for (const m of shadowProxy) m.count = 0; for (const c of cars) draw(c, lod); for (const b of buses) draw(b, lod);
    for (const m of shadowProxy) { m.visible = m.count > 0; if (m.count) up(m.instanceMatrix, m.count, 16); }
    for (const T of types) for (let k = 0; k < 2; k++) { const m = k ? T.far : T.near, n = k ? T.nf : T.nn; m.count = n; m.visible = n > 0; if (n) { up(m.instanceMatrix, n, 16); up(m.instanceColor, n, 3); up(m.userData.lamp, n, 4); up(m.userData.fx, n, 4); } }
    for (const T of types) if (T.hero) { const m = T.hero, n = T.nh; m.count = n; m.visible = n > 0; if (T.glass) { T.glass.count = n; T.glass.visible = n > 0; } if (n) { up(m.instanceMatrix, n, 16); up(m.instanceColor, n, 3); up(m.userData.lamp, n, 4); up(m.userData.fx, n, 4); } }
    up(lP, nl, 4); up(lC, nl, 4); up(lD, nl, 3); lampG.instanceCount = nl; up(pX, np, 4); up(pD, np, 4); up(pC, np, 4); poolG.instanceCount = np; up(sX, ns, 4); up(sD, ns, 4); up(sC, ns, 4); shG.instanceCount = ns; ctx.renderer.getDrawingBufferSize(size); lampM.uniforms.uH.value = size.y; stats.lamps = nl; stats.pools = np;
  }
  // ---------- ana adım
  function sub(dt) {
    clock += dt; for (let j = -1; j <= 1; j += 2) sortList(lists[j]); if ((incT -= dt) <= 0) { incT = .2; scanInc(); } interact(dt); mirrors(dt); nearMiss(dt);
    for (let j = -1; j <= 1; j += 2) { const L = lists[j]; for (let i = L.length - 1; i >= 0; i--) { const c = L[i]; if (c.proxy) continue; if (c.mode === DRIVE) stepCar(L, i, c, dt); else if (c.mode === FREE) freeStep(c, dt); else stopped(c, dt); } pileup(L); }
    updBuses(dt);
  }
  function update(dt) {
    const v = ctx.player; if (!v) return; P.s = v.s; const sp = v.spec || {}, wt = clamp(U.uWet.value, 0, 1), rn = clamp(U.uRain.value, 0, 1); rainV = 1 - .04 * wt - .15 * rn; rainTh = 1 + .1 * wt + .4 * rn; rainB = 1 - .05 * wt - .33 * rn;
    AH += clamp(clamp((v.speed + 33) * 8.1, AHEAD, AHEAD_MAX) - AH, -60 * dt, 220 * dt); // hızlı gidene araçlar daha uzaktan doğar
    proxy(P, v.s, v.d, v.vx, v.vz, (sp.L || 4.4) / 2, (sp.W || 1.8) / 2); if (!filled || Math.abs(v.s - lastS) > 420) { AH = clamp((v.speed + 33) * 8.1, AHEAD, AHEAD_MAX); foreign(); fill(); fillBuses(); filled = true; } lastS = v.s; foreign();
    let k = dt > .034 ? 2 : 1; for (let i = 0; i < k; i++) sub(dt / k); flow(1); flow(-1);
    // lastik serpintisi (fx okur) ve görüş dışında kalan kazalı araçlar
    for (const c of cars) c.spray = wt < .25 ? 0 : Math.min(1, (wt - .15) * clamp((c.v - 9) / 20, 0, 1) * (c.mass > 6000 ? 1.1 : .6) * (1 + .35 * rn)); for (const b of buses) b.spray = wt < .25 ? 0 : (wt - .15) * clamp((b.v - 9) / 20, 0, 1);
    trap = ctx.player && ctx.mode === 'drive' && ctx.player.speed < 1.5 ? trap + dt : 0;
    if (trap > 5) { let q = null, qd = 25; for (const c of cars) if (c.mode !== DRIVE && !c.broken && c.dir === P.dir && Math.abs(c.s - P.s) < qd) { q = c; qd = Math.abs(c.s - P.s); } trap = 3.2; if (q) { kill(q); stats.freed = (stats.freed || 0) + 1; } } // temas eden enkaz hiç durulmaz: en yakını kaldır
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (c.mode === STOPPED && !c.broken) { const q = (c.s - P.s) * ctx.dir; if (q < -130 && c.stopT > 4) kill(c); } }
    stats.cars = cars.length; stats.buses = buses.length; render();
  }
  events.on('reset', () => { const v = ctx.player; if (v) for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (c.mode !== DRIVE && !c.broken && Math.abs(c.s - v.s) < 45 && c.dir * v.d > 0) kill(c); } }); // R: önündeki enkaz kalkar
  function clear(s0, s1, side = 0) { // yarış ızgarası: aralığı ve arkasından gelecekleri boşalt
    const a = Math.min(s0, s1), b = Math.max(s0, s1); for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (side && c.dir !== side) continue; const back = c.dir > 0 ? c.s < b && c.s > a - 760 : c.s > a && c.s < b + 760; if ((c.s > a - 6 && c.s < b + 6) || back) kill(c); }
    for (let i = blocks.length - 1; i >= 0; i--) if (blocks[i].t < clock) blocks.splice(i, 1); for (const d of side ? [side] : [1, -1]) blocks.push({ side: d, a: d > 0 ? a - 1100 : a, b: d > 0 ? b : b + 1100, t: clock + 14 });
    for (let i = buses.length - 1; i >= 0; i--) { const q = buses[i]; if (q.on && (!side || q.dir === side) && q.s > a - 60 && q.s < b + 60) killBus(i); }
  }
  events.on('teleport', e => { const v = ctx.player; if (!v) return; P.s = v.s; if (filled && Math.abs(v.s - lastS) < 420) { const dir = v.d >= 0 ? 1 : -1; for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i], q = (c.s - v.s) * dir; if (c.dir === dir && q > -38 && q < 30) kill(c); } } else filled = false; });
  events.on('mode', e => { if (e.to === 'menu') group.visible = false; else group.visible = true; });
  const ans = { ds: 0, dd: 0, v: 0, hl: 0, hw: 0 };
  /** Rakip YZ için en yakın engel. dir: gidiş yönü, ds: tampon mesafesi, dd: işaretli d farkı, v: dir yönündeki hız */
  function ahead(s, d, dir, dist = 120, half = 1.15, self = null) {
    const side = d >= 0 ? 1 : -1, L = lists[side], p = s * side, f = side === dir; let best = null, bd = dist; const ad = Math.abs(d);
    for (const q of L) { if (q === P || (q.proxy && !q.metro) || q === self) continue; const g = (f ? q.p - p : p - q.p); if (g < 0 || g - q.exS > bd) continue; if (Math.abs(q.ad - ad) > q.exD + half && !(q.lc < 1 && q.lcWait <= .3 && Math.abs(laneAd(q.s, q.tl) - ad) < q.exD + half)) continue; bd = Math.max(0, g - q.exS); best = q; }
    if (!best) return null; ans.ds = bd; ans.dd = best.ad * side - d; ans.v = f ? best.v : -best.v; ans.hl = best.exS; ans.hw = best.exD; return ans;
  }
  return { update, cars, buses, clear, ahead, stats, setDensity(k) { kDens = Math.max(0, k); for (const g in nextGap) delete nextGap[g]; }, get density() { return kDens; },
    /** etkinlik türüne göre çarpan: makas > 1, hız yarışı < 1, serbest sürüş 1 */
    setEventFactor(k) { k = +k || 0; kEvent = clamp(k > 1 ? 1 + (k - 1) * 2.2 : k, 0, 2.5); /* kalabalık etkinlikler (makas) eski yoğunluğunu korusun: puan hedefleri ona göre */ for (const g in nextGap) delete nextGap[g]; }, get effective() { return kNow(); }, hourFactor, incidents: inc, refill() { filled = false; }, types, group, flash() { ctx.flashNow = true; }, render, stations: stns, _lists: lists };
}

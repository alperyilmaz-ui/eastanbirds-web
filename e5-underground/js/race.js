// E-5 Underground — kariyer, yarış kuralları, rakip yapay zekâsı, radar, serbest kapışmalar.
// ---------------------------------------------------------------------------------------------
// API (ctx.mods.race)
//  EVENTS[]  {id,name,type,typeName,stage,stageName,s0,s1,dir,rounds?,laps,km,from,to,rivals[{name,car}],rivalCount,reward,rep,
//             desc,goal,unlock (metin), unlocked (bool), done (bool), records {place,time,score,plays}|null, boss, final}
//  STAGES[]  {n,name,desc,unlocked,done,total}      TYPES {sprint:'Sprint',…}
//  start(id) stop() restart() active(null|durum) hud() filterControls(c) lockReset() challenge() (serbestte selektör = F)
//  prompt    null | {name,car,dist}  yakındaki serbest rakip      pilot(v,c,{speed}) yapay sürücü (test / vitrin)
// Olaylar: race:countdown{n} race:start{id,name,type} race:checkpoint{i,n,name,split,bonus} race:round{round,rounds,table}
//  race:finish{id,name,type,won,place,total,time,score,reward,rep,record,failed,reason,table[{name,car,time,gap,you}],unlocked[]}
//  race:challenge{won,name,reward,rep} race:prompt{name}|null race:msg{text,sub,tone:'info'|'good'|'bad'|'gold'} score{kind,points,label}
//  radar{speed,limit,name,record,s,rep}
// hud(): null (serbest) | {type,title,phase:'grid'|'race'|'interval'|'done',time,countdown,pos,total,progress,dist(m kalan),
//  checkpoint{i,n,name,dist}, timeLeft, score,pending,mult,combo(0..1 kalan süre),targets[{label,value,hit}],
//  rivals[{name,car,gap(m,+ önde),s,d,color,pos}], shift{rpm01,lo,hi,good,state,last}|null, shiftLight(0..1), lead(boss farkı m), leadGoal,
//  round,rounds,table, wrongWay, s0,s1,dir, speedTarget}
// ---------------------------------------------------------------------------------------------
import * as THREE from 'three';
import { CARS, carById, tunedSpec, defaultTuning } from './specs.js';
import { rng, clamp, lerp } from './core.js';
const G = 9.81, LANE = 3.5;
export const TYPES = { sprint: 'Sprint', drag: 'Drag', drift: 'Drift', makas: 'Makas', turnuva: 'Turnuva', zaman: 'Zaman Karşı', radar: 'Radar', boss: 'Düello', final: 'Final', outrun: 'Kapışma', kacis: 'Kaçış' };
const STAGE_DEF = [
  { n: 1, name: 'Batı Kapısı', desc: 'Beylikdüzü, Avcılar, Küçükçekmece' }, { n: 2, name: 'Marmara Kıyısı', desc: 'Silivri, Kumburgaz, Büyükçekmece' },
  { n: 3, name: 'Surların Dışı', desc: 'Bakırköy, Zeytinburnu, Topkapı, Haliç' }, { n: 4, name: 'Anadolu Yakası', desc: 'Kadıköy, Maltepe, Kartal, Pendik, Tuzla' }, { n: 5, name: 'Boğaz', desc: 'Çağlayan, Mecidiyeköy, köprü, Altunizade' }];
const DRIVERS = ['Jilet Tarık', 'Zımba Erol', 'Fişek Nilay', 'Dayı Rıza', 'Şimal Ece', 'Egzoz Hakan', 'Kontak Suat', 'Pusula Derya', 'Rüzgâr Selin', 'Beton Orhan', 'Viraj Mert', 'Turbo Nuri', 'Sessiz Kenan', 'Makas Cemal', 'Vites Aslı', 'Lodos Umut', 'Kıvılcım Ada', 'Çelik Bora', 'Hızır Volkan', 'Gölge Pelin', 'Asfalt Yılmaz', 'Tilki Sinan', 'Nitro Gizem', 'Poyraz Ali'];
const PAINTS = ['#d8dde2', '#101216', '#b3151b', '#e8a90c', '#1465c8', '#0f7a4a', '#6b22b8', '#e4571b', '#16a3b8', '#8c9299', '#c2185b', '#3c4148'], NEONS = ['#ff3b1f', '#19e3ff', '#b43cff', '#37ff6b', '#ff2ea6', '#ffd21f', '#3a6bff'];
const HANDICAP = [1.05, 1.038, 1.026, 1.014, 1.006], POINTS = [10, 7, 5, 3, 2, 1];

// ---- araç sınıfına göre rakip kadrosu ve hedef çarpanları (klasik araçlarda hepsi 1)
const NV = 146, catOf = id => carById(id).cat || 'efsane';
const DRIFT_K = { kamiq: .6, f8: .4, mc720: .4, jesko: .4, p911: .6, svj: .6 }, MAKAS_K = { gunluk: .75, super: 1.5 };
// ---- performans modeli: aynı motor tork eğrisiyle boylamsal ivme tablosu (1 m/s adım)
function perfTable(spec, scale = 1, launch = 1) {
  const N = NV, a = new Float32Array(N), tq = spec.torque, T = r => { if (r <= tq[0][0]) return tq[0][1]; for (let i = 1; i < tq.length; i++) if (r <= tq[i][0]) return lerp(tq[i - 1][1], tq[i][1], (r - tq[i - 1][0]) / (tq[i][0] - tq[i - 1][0])); return 0; };
  const trac = { RWD: .62, FWD: .54, AWD: .98 }[spec.drive] * spec.mass * G * spec.mu * launch;
  for (let v = 0; v < N; v++) { let F = 0; for (const g of spec.gears) { const q = g * spec.final / spec.wheelR, r = v * q * 9.5493; if (r > spec.redline) continue; F = Math.max(F, T(Math.max(r, 3200)) * q * .86); } a[v] = (Math.min(trac, F * .95 * scale) - .61 * spec.cd * spec.area * v * v - .013 * spec.mass * G) / spec.mass; }
  let top = N - 2; for (let v = 5; v < N; v++) if (a[v] <= .02) { top = v; break; }
  return { a, top, mu: spec.mu, brake: 8.6 * spec.brake };
}
const accAt = (p, v) => { const i = clamp(v | 0, 0, NV - 2), t = v - i; return p.a[i] + (p.a[i + 1] - p.a[i]) * clamp(t, 0, 1); };
function sprintTime(p, L = 2500) { let v = 0, x = 0, t = 0; while (x < L && t < 400) { v = Math.max(.5, v + accAt(p, v) * .1); x += v * .1; t += .1; } return t; }

export async function create(ctx) {
  const { track, world, profile, events: bus, scene } = ctx, LEN = track.length;
  // ---- eğrilik tablosu (10 m) — pist taraması ve yapay zekâ için
  const KN = Math.floor(LEN / 10) + 1, K = new Float32Array(KN); for (let i = 0; i < KN; i++) K[i] = track.curvature(i * 10);
  const kAt = s => K[clamp(Math.round(s / 10), 0, KN - 1)];
  const kMax = (a, b) => { let m = 0; for (let i = Math.max(0, a / 10 | 0), e = Math.min(KN - 1, b / 10 | 0); i <= e; i++) m = Math.max(m, Math.abs(K[i])); return m; };
  const kSum = (a, b) => { let m = 0, p = 0; for (let i = Math.max(1, a / 10 | 0), e = Math.min(KN - 1, b / 10 | 0); i <= e; i++) { m += Math.abs(K[i]) * 10; p += Math.abs(K[i] - K[i - 1]) * 60; } return m + p; };
  const crossS = world.cross.map(c => c[0]).sort((a, b) => a - b);
  const clearOfCross = (s, dir) => { for (let k = 0; k < 14; k++) { if (!crossS.some(c => Math.abs(c - s) < 16) && !track.isTunnel(s)) return s; s += dir * 12; } return s; };
  // ---- gerçek konumlar
  const st = n => { const q = world.stations.find(x => x[1].startsWith(n)); if (!q) throw Error('istasyon ' + n); return q[0]; };
  const zone = (i, m) => { const Z = world.zones, k = Z.findIndex(z => z[1] === i + '|' + m || (!m && z[1].startsWith(i + '|'))); if (k < 0) throw Error('bölge ' + i + m); return Z[k][0]; };
  const best = (a, b, L, f) => { let bs = a, bv = Infinity; for (let s = a; s + L <= b; s += 50) { const v = f(s, s + L); if (v < bv - 1e-9) { bv = v; bs = s; } } return bs; };
  const straight = (a, b, L) => best(a, b, L, (p, q) => kMax(p, q) + crossS.filter(c => c > p && c < q).length * 2e-5);
  const curvy = (a, b, L) => best(a, b, L, (p, q) => -kSum(p, q));
  const STN = world.stations;
  const place = s => { let b = null, bd = 420; for (const q of STN) { const d = Math.abs(q[0] - s); if (d < bd) { bd = d; b = q[1]; } } if (b) return b.split(/ - | \/ /)[0]; return track.zone(s).mahalle || track.zone(s).ilce; };
  // radarlar: aynı yöndeki 80 m'den yakın kayıtlar tek kamera
  const CAMS = []; for (const [s, side] of [...world.cams].sort((a, b) => a[0] - b[0])) if (!CAMS.some(c => c.side === side && Math.abs(c.s - s) < 80)) { const l = track.limit(s); CAMS.push({ s, side, limit: l >= 50 ? l : 90, name: place(s), t: -99 }); }
  const camsIn = (a, b, dir) => CAMS.filter(c => c.side === dir && c.s > Math.min(a, b) && c.s < Math.max(a, b)).sort((p, q) => (p.s - q.s) * dir);
  // en çok kamera içeren aralık
  const camRun = (a, b, dir, L) => { let bs = a, bn = -1; for (let s = a; s + L <= b; s += 100) { const n = camsIn(s + 700, s + L - 150, dir).length; if (n > bn) { bn = n; bs = s; } } return dir > 0 ? [bs, bs + L] : [bs + L, bs]; };

  // ---- kariyer
  const EVENTS = [], BOSS = { 1: ['Haramidere Kemal', 'bozkurt'], 2: ['Lodos Yavuz', 'kasirga'], 3: ['Surların Leylası', 'poyraz'], 4: ['Tuzla Ejderi Baran', 'kasirga'], 5: ['E-5 Sultanı', 'bozkurt'] };
  const order = { sprint: 0, makas: 0 };
  /** Rakibin aracı oyuncunun sınıfına uyar: süper spora süper spor, Kamiq'e gündelik araçlar. Kadro her denemede değişir. */
  function rosterCar(own, seed, i) {
    const cat = catOf(profile.car); if (cat === 'efsane') return own; const f = rng(seed * 613 + 17);
    if (cat === 'gunluk') { const L = ['simsek', 'kamiq', 'poyraz', 'simsek', 'kamiq']; return L[((f() * 5 | 0) + i) % 5]; }
    const L = CARS.filter(c => c.cat === 'super' && c.id !== profile.car).map(c => c.id); for (let k = L.length - 1; k > 0; k--) { const j = f() * (k + 1) | 0, t = L[k]; L[k] = L[j]; L[j] = t; } return L[i % L.length];
  }
  const tgtK = type => type === 'drift' ? DRIFT_K[profile.car] || 1 : type === 'makas' ? MAKAS_K[catOf(profile.car)] || 1 : 1, scaleT = (t, type) => { const k = tgtK(type); return k === 1 ? t : t.map(x => Math.round(x * k / 250) * 250); };
  function add(stage, type, id, name, s0, s1, o = {}) {
    s0 = clamp(Math.round(s0), 260, LEN - 260); s1 = clamp(Math.round(s1), 260, LEN - 260); const dir = o.dir || (s1 > s0 ? 1 : -1);
    s0 = clearOfCross(s0, dir); s1 = clearOfCross(s1, dir); const no0 = type === 'kacis' ? 500 + EVENTS.length : EVENTS.reduce((q, e) => q + (e.type !== 'kacis' ? 1 : 0), 0), seed = rng(no0 * 7919 + 31), n = o.n ?? 0, rivals = []; // kaçış görevleri eski kadroların tohumunu kaydırmaz
    if (type === 'boss') rivals.push({ name: BOSS[stage][0], car: BOSS[stage][1], boss: true });
    else for (let i = 0, off = seed() * DRIVERS.length | 0; i < n; i++) rivals.push({ name: DRIVERS[(off + i * 5) % DRIVERS.length], car: CARS[(seed() * 4 + i) % 4 | 0].id });
    rivals.forEach((r, i) => { r.seed = no0 * 101 + i * 17 + 5; if (!r.boss) { const own = r.car, no = no0; Object.defineProperty(r, 'car', { enumerable: true, get: () => rosterCar(own, no + (profile.best[id]?.plays || 0) * 3, i) }); } });
    const rounds = o.rounds?.map(([a, b]) => { const d = b > a ? 1 : -1; return { s0: clearOfCross(Math.round(a), d), s1: clearOfCross(Math.round(b), d), dir: d }; });
    if (rounds) { s0 = rounds[0].s0; s1 = rounds[0].s1; }
    const km = (rounds || [{ s0, s1 }]).reduce((t, r) => t + Math.abs(r.s1 - r.s0), 0) / 1000;
    const f = track.frame(s0), ev = { id, name, type, typeName: TYPES[type], stage, stageName: STAGE_DEF[stage - 1].name, s0, s1, dir, laps: 1, km: +km.toFixed(1), from: place(s0), to: place(s1), x: f.x, z: f.z, rivals, rivalCount: rivals.length, rounds, reward: o.reward, rep: o.rep, traffic: o.traffic ?? 1, boss: type === 'boss', final: !!o.final, p: { ...o.p }, police: o.police || null, desc: o.desc || '', goal: '', need: o.need || 0 };
    const yon = dir > 0 ? 'Ankara yönü' : 'Edirne yönü';
    if (o.p?.targets) Object.defineProperty(ev.p, 'targets', { enumerable: true, get: () => scaleT(o.p.targets, type) });
    const goal = () => ({ sprint: `${n + 1} araç, ${km.toFixed(1)} km. Birinci ol.`, final: `${n + 1} araç, ${km.toFixed(1)} km. Birinci ol.`, drag: `${Math.abs(s1 - s0)} m düz. Vitesi yeşilde at, birinci ol.`, drift: `${km.toFixed(1)} km içinde ${ev.p.targets?.[1]} drift puanı. Duvar zinciri siler.`, makas: `${km.toFixed(1)} km içinde ${ev.p.targets?.[1]} makas puanı.`, turnuva: '3 ayak, puan usulü. Toplamda birinci ol.', zaman: 'Süre bitmeden sıradaki kapıya yetiş.', radar: 'Her radarı hedef hızın üstünde geç.', boss: 'Rakibine 300 m fark at.', kacis: o.p?.mode === 'nokta' ? `${km.toFixed(1)} km ötedeki ${place(s1)} çıkışına yakalanmadan ulaş.` : o.p?.mode === 'dayan' ? `Yakalanmadan ${o.p.time} saniye dayan.` : `${Math.floor(o.p?.time / 60)} dakika içinde polise izini kaybettir.` })[type]; Object.defineProperty(ev, 'goal', { enumerable: true, get: goal });
    ev.dirName = yon; EVENTS.push(ev); return ev;
  }
  const rw = (stage, k) => Math.round([2600, 4200, 6800, 10500, 15000][stage - 1] * k / 100) * 100, rp = (stage, k) => Math.round([120, 200, 320, 480, 700][stage - 1] * k);
  const R = (stage, k, o) => ({ reward: rw(stage, k), rep: rp(stage, k), ...o });
  { // 1 — Batı Kapısı
    const dr = straight(st('Beykent') - 300, st('Küçükçekmece'), 1600), dv = curvy(st('Beykent'), st('Sefaköy'), 2800), rd = camRun(st('Beykent'), 68800, 1, 5200);
    add(1, 'sprint', 's1-beylikduzu', 'Beylikdüzü Siftahı', st('Beykent'), st('Haramidere Sanayi'), R(1, 1, { n: 3, traffic: .7, desc: 'İlk gece, ilk yarış. Metrobüs durağından Haramidere rampasına.' }));
    add(1, 'drag', 's1-drag', 'Beylikdüzü Drag', dr + 150, dr + 1350, R(1, .9, { n: 1, traffic: 0, desc: 'Batı yakasının en düz 1200 metresi. Işığı bekle.' }));
    add(1, 'makas', 's1-makas', 'Avcılar Makası', st('Avcılar Merkez') + 2300, st('Haramidere Sanayi'), R(1, 1, { traffic: 1.25, p: { targets: [1500, 3000, 5500] }, desc: 'Üniversite kampüsünün önünden Edirne yönüne, trafiğin içinden.' }));
    add(1, 'radar', 's1-radar', 'Esenyurt Flaşı', rd[0], rd[1], R(1, 1, { traffic: .5, p: { speed: 140 }, desc: 'Cezayı kimin yiyeceği belli. En yüksek hızı kameraya yazdır.' }));
    add(1, 'drift', 's1-drift', place(dv + 1400) + ' Kaydırması', dv, dv + 2800, R(1, 1, { traffic: 0, p: { targets: [2500, 5000, 9000] }, desc: 'Yol boş, asfalt ıslak. Arkayı bırak.' }));
    add(1, 'zaman', 's1-zaman', 'Göl Üstü Zamana Karşı', st('Şükrübey'), st('Cennet') + 1200, R(1, 1, { traffic: .7, p: { slack: 1.46 }, desc: 'Küçükçekmece Gölü ile Marmara arasındaki dar şeritten geç.' }));
    add(1, 'kacis', 's1-kacis', 'İlk Siren', st('Şükrübey'), st('Şükrübey') + 11000, R(1, 1.2, { traffic: .7, need: 1, p: { mode: 'iz', time: 180, level: 1, max: 2 }, desc: 'Avcılar’da bir ekip peşine takıldı. Gözden kaybol, sonra gazı kes.' }));
    add(1, 'boss', 's1-boss', 'Düello: Haramidere Kemal', st('Haramidere') - 600, st('Sefaköy') + 1500, R(1, 2.4, { police: [{ at: .3, level: 1, max: 2 }], traffic: .8, need: 4, desc: 'Haramidere rampasını otuz yıldır kimseye vermedi.' }));
  }
  { // 2 — Marmara Kıyısı
    const a = zone('Silivri', 'Semizkumlar'), dr = straight(zone('Silivri', 'Selimpaşa'), 36000, 1600), rd = camRun(12800, 20000, 1, 6200);
    add(2, 'sprint', 's2-silivri', 'Silivri Sahil Sprinti', zone('Silivri', 'Mimar Sinan'), zone('Silivri', 'Cumhuriyet') + 2400, R(2, 1, { n: 3, traffic: .8, desc: 'İki şerit, deniz sağında, hata payı yok.' }));
    add(2, 'drag', 's2-drag', 'Selimpaşa Drag', dr + 150, dr + 1350, R(2, .9, { n: 2, traffic: 0, desc: 'Selimpaşa düzlüğü. Gaz sonuna kadar.' }));
    add(2, 'radar', 's2-radar', 'Kınalı Kameraları', rd[0], rd[1], R(2, 1, { traffic: .5, p: { speed: 165 }, desc: 'Kınalı ayrımından Semizkumlar’a art arda radarlar.' }));
    { const c = curvy(zone('Büyükçekmece', 'Fatih') - 1000, st('Beykent') - 300, 2600); add(2, 'drift', 's2-drift', 'Büyükçekmece Virajları', c, c + 2600, R(2, 1, { traffic: 0, p: { targets: [2500, 5000, 9000] }, desc: 'E-5’in en keskin dönüşü burada: yarıçap yaklaşık 90 metre.' })); }
    add(2, 'sprint', 's2-kumburgaz', 'Kumburgaz Gecesi', zone('Büyükçekmece', 'Güzelce') + 1200, zone('Büyükçekmece', 'Celaliye') + 2400, R(2, 1.2, { police: [{ at: .35, level: 1, max: 2 }], n: 4, traffic: .9, desc: 'Yazlıkların arasından Edirne yönüne.' }));
    add(2, 'zaman', 's2-zaman', 'Mimarsinan Köprüsü', zone('Büyükçekmece', 'Bahçelievler'), zone('Büyükçekmece', 'Fatih') + 400, R(2, 1.1, { traffic: .65, p: { slack: 1.42 }, desc: 'Güzelce’den Büyükçekmece Gölü’nün ağzına.' }));
    add(2, 'kacis', 's2-kacis', 'Sahil Takibi', zone('Büyükçekmece', 'Celaliye') + 600, zone('Büyükçekmece', 'Güzelce') + 1000, R(2, 1.3, { traffic: .7, need: 1, p: { mode: 'nokta', slack: 2, level: 2, max: 3 }, desc: 'Yazlıkların önünden Güzelce’ye. Ekipler önünü kesmeye çalışacak.' }));
    add(2, 'boss', 's2-boss', 'Düello: Lodos Yavuz', zone('Büyükçekmece', 'Kamiloba'), zone('Büyükçekmece', 'Fatih') + 1500, R(2, 2.4, { police: [{ at: .3, level: 2, max: 2 }], traffic: .9, need: 4, desc: 'Sahil yolunun fatihi. Lodosta bile gaz kesmez.' }));
  }
  { // 3 — Surların Dışı
    const dr = straight(st('Yenibosna'), st('Edirnekapı'), 1600), dv = curvy(st('Küçükçekmece'), st('Merter'), 3000), rd = [st('Bahçelievler') - 250, st('Mecidiyeköy') + 250];
    add(3, 'sprint', 's3-yenibosna', 'Yenibosna – Topkapı', st('Yenibosna'), st('Topkapı'), R(3, 1, { police: [{ at: .35, level: 2, max: 3 }], n: 4, desc: 'Şirinevler, İncirli, Merter. Sonunda surlar.' }));
    add(3, 'makas', 's3-makas', 'Merter Makası', st('Cevizlibağ'), st('Yenibosna') - 800, R(3, 1, { traffic: 1.4, p: { targets: [3500, 6500, 11000] }, desc: 'Üç şerit, dolu trafik. Aynaya değil boşluğa bak.' }));
    add(3, 'drag', 's3-drag', place(dr) + ' Drag', dr + 150, dr + 1350, R(3, .9, { n: 3, traffic: .25, desc: 'Metrobüs hattının yanında, arada gerçek trafik var.' }));
    add(3, 'drift', 's3-drift', place(dv + 1500) + ' Kaydırması', dv, dv + 3000, R(3, 1, { traffic: 0, p: { targets: [4000, 8000, 14000] }, desc: 'Uzun kavisler. Açıyı koruyan kazanır.' }));
    add(3, 'radar', 's3-radar', 'Sur Dışı Radarları', rd[0], rd[1], R(3, 1.2, { traffic: .5, p: { speed: 180 }, desc: 'İncirli, Topkapı, Haliç çıkışı, Çağlayan. Dört kamera, tek nefes.' }));
    add(3, 'turnuva', 's3-turnuva', 'Sur Dışı Turnuvası', st('Sefaköy'), st('Şirinevler') + 400, R(3, 2, { police: [{ round: 1, at: .3, level: 2, max: 3 }], n: 4, traffic: .8, rounds: [[st('Sefaköy'), st('Şirinevler') + 400], [st('Topkapı'), st('İncirli')], [st('Zeytinburnu'), st('Edirnekapı')]], desc: 'Sefaköy, İncirli, Edirnekapı. Üç ayak, tek kupa.' }));
    add(3, 'kacis', 's3-kacis', 'Sur Dibinde İki Dakika', st('Yenibosna'), st('Yenibosna') + 13500, R(3, 1.4, { traffic: .8, need: 1, p: { mode: 'dayan', time: 120, level: 3, max: 4 }, desc: 'Yenibosna’dan Haliç’e bütün telsizler seni arıyor. Süre bitene kadar durma.' }));
    add(3, 'boss', 's3-boss', 'Düello: Surların Leylası', st('Şirinevler'), st('Okmeydanı') + 1500, R(3, 2.4, { police: [{ at: .25, level: 2, max: 3 }], need: 4, desc: 'Topkapı’dan Haliç’e kadar her şeridi ezbere bilir.' }));
  }
  { // 4 — Anadolu Yakası
    const z = (i, m) => zone(i, m), dr = straight(131000, 137800, 1600), dv = curvy(st('Altunizade') + 300, zone('Ataşehir', 'Kozyatağı'), 3200), rd = camRun(102000, 111000, -1, 8500);
    add(4, 'sprint', 's4-kartal', 'Maltepe – Kartal Sprinti', z('Maltepe', 'Küçükyalı Merkez'), z('Kartal', 'Orta'), R(4, 1, { police: [{ at: .3, level: 2, max: 3 }], n: 4, desc: 'Adalar sağında, gökdelenler solunda.' }));
    add(4, 'drag', 's4-drag', 'Tuzla Drag', dr + 150, dr + 1350, R(4, .9, { n: 3, traffic: .2, desc: 'E-5’in en düz kesimi. Tersane işçileri tribünde.' }));
    add(4, 'drift', 's4-drift', place(dv + 1600) + ' Kaydırması', dv, dv + 3200, R(4, 1, { traffic: 0, p: { targets: [5000, 9500, 16000] }, desc: 'Çamlıca’nın eteğinden Kadıköy’e inen gerçek virajlar.' }));
    add(4, 'zaman', 's4-zaman', 'Pendik – Tuzla Ekspresi', z('Pendik', 'Kaynarca'), z('Tuzla', 'Yayla'), R(4, 1.1, { traffic: .8, p: { slack: 1.36 }, desc: 'Sabiha Gökçen’e uçağı kaçıran var.' }));
    add(4, 'makas', 's4-makas', 'Bostancı Makası', z('Maltepe', 'Zümrütevler'), z('Kadıköy', 'Örnek') + 700, R(4, 1, { traffic: 1.5, p: { targets: [4500, 8000, 13500] }, desc: 'Bostancı, Kozyatağı, Göztepe. Akış yoğun.' }));
    add(4, 'radar', 's4-radar', 'Kozyatağı Kameraları', rd[0], rd[1], R(4, 1, { traffic: .5, p: { speed: 190 }, desc: 'Kozyatağı’ndan Altunizade’ye, köprü yönü.' }));
    add(4, 'kacis', 's4-kacis', 'Kartal Çemberi', z('Pendik', 'Kaynarca'), z('Maltepe', 'Küçükyalı Merkez') - 1500, R(4, 1.5, { traffic: .7, need: 1, p: { mode: 'iz', time: 300, level: 2, max: 4, cool: .75 }, desc: 'Pendik’ten köprü yönüne. Çember kapanmadan izini kaybettir.' }));
    add(4, 'boss', 's4-boss', 'Düello: Tuzla Ejderi Baran', z('Kartal', 'Soğanlık Yeni'), z('Tuzla', 'İstasyon') + 1200, R(4, 2.4, { police: [{ at: .25, level: 3, max: 4 }], need: 4, desc: 'Anadolu yakasında farlarını gören sağa çekilir.' }));
  }
  { // 5 — Boğaz
    const [b0, b1] = world.named.bosphorus, [v0, v1] = world.named.mecidiyekoyViaduct, [h0, h1] = world.named.halic;
    add(5, 'sprint', 's5-halic', 'Haliç Geçişi', st('Topkapı'), st('Darülaceze'), R(5, 1, { police: [{ at: .35, level: 2, max: 3 }], n: 5, desc: 'Surlardan çık, Haliç Köprüsü’nü geç, Okmeydanı’na tırman.' }));
    add(5, 'drag', 's5-drag', 'Boğaz Köprüsü Drag', b0 + 160, Math.min(b1 - 60, b0 + 1360), R(5, 1.2, { n: 3, traffic: 0, desc: 'İki kıta arasında, 64 metre yukarıda, 1200 metre.' }));
    add(5, 'makas', 's5-makas', 'Mecidiyeköy Makası', st('Zincirlikuyu') + 400, st('Halıcıoğlu') + 300, R(5, 1.1, { traffic: 1.6, p: { targets: [5500, 9500, 16000] }, desc: 'Viyadüğün üstü, gece yarısı, trafik hiç bitmez.' }));
    add(5, 'turnuva', 's5-turnuva', 'Boğaz Turnuvası', st('Çağlayan'), b0 - 200, R(5, 2, { police: [{ round: 1, at: .3, level: 2, max: 3 }, { round: 2, at: .3, level: 3, max: 4 }], n: 5, traffic: .9, rounds: [[h0 - 1200, v0 - 100], [b1 + 2200, st('Mecidiyeköy') + 300], [v1, st('Acıbadem') + 400]], desc: 'Haliç, Boğaz, Acıbadem. Şehrin en iyileri burada.' }));
    add(5, 'final', 's5-kitalar', 'Kıtalar Arası', v0 - 400, b1 + 3000, R(5, 1.8, { police: [{ at: .35, level: 2, max: 3 }], n: 5, need: 3, desc: 'Avrupa’da başla, 15 Temmuz Şehitler Köprüsü’nü geç, Asya’da bitir.' }));
    add(5, 'kacis', 's5-kacis', 'Köprüden Önce Son Barikat', st('Çağlayan'), b1 + 2600, R(5, 1.8, { traffic: .7, need: 1, p: { mode: 'nokta', slack: 2.1, level: 4, max: 5 }, desc: 'Barikatların boşluğunu bul, köprüyü geç, Asya’ya ulaş.' }));
    add(5, 'boss', 's5-boss', 'Düello: E-5 Sultanı', st('Uzunçayır') + 900, st('Halıcıoğlu'), R(5, 3, { police: [{ at: .3, level: 3, max: 5 }], need: 4, desc: 'Adını kimse bilmez. Farları köprüde görünürse iş ciddidir.' }));
    add(5, 'final', 's5-butun-e5', 'Bütün E-5', 320, LEN - 420, R(5, 8, { police: [{ at: .12, level: 1, max: 3 }, { at: .48, level: 2, max: 4 }, { at: .8, level: 3, max: 5 }], n: 4, need: 6, final: true, desc: 'Silivri’den Gebze sınırına, tek nefeste. Yaklaşık elli dakika.' }));
  }
  const byId = new Map(EVENTS.map(e => [e.id, e]));
  const recOf = id => { const r = profile.best[id]; return r && typeof r === 'object' ? r : null; };
  const winsIn = n => EVENTS.reduce((a, e) => a + (e.stage === n && profile.done[e.id] ? 1 : 0), 0);
  const stageOpen = n => n <= 1 || !!profile.done['s' + (n - 1) + '-boss'];
  for (const e of EVENTS) {
    e.unlock = e.need ? `${e.stage}. bölümde ${e.need} galibiyet` : e.stage > 1 ? `${BOSS[e.stage - 1][0]} düellosunu kazan` : 'Açık';
    Object.defineProperties(e, { unlocked: { enumerable: true, get: () => stageOpen(e.stage) && winsIn(e.stage) >= e.need }, done: { enumerable: true, get: () => !!profile.done[e.id] }, records: { enumerable: true, get: () => recOf(e.id) } });
    Object.defineProperty(e, 'unlockText', { get: () => stageOpen(e.stage) ? e.unlock : `${BOSS[e.stage - 1][0]} düellosunu kazan` });
  }
  const STAGES = STAGE_DEF.map(d => ({ ...d, get unlocked() { return stageOpen(d.n); }, get done() { return winsIn(d.n); }, total: EVENTS.filter(e => e.stage === d.n).length }));

  // ------------------------------------------------------------------------------------------ rakip
  const GH = { s: 0, hl: 2.2 }, tmpP = {}, bodyList = ctx.bodies; let rivals = [];
  /** Oyuncu aracının gerçek ivme tablosu: aynı fizik motoru boş yolda (Tuzla düzlüğü) hızlandırılır, sonuç araç+ayar+ıslaklık başına saklanır */
  const measured = new Map();
  // Son hıza ulaşmaya gerçek düzlük yetmeyince (yavaş ya da çok hızlı araç) ölçüm sonsuz düz yolda sürer
  const FLAT = { length: 1e7, frame(s, o = {}) { o.x = s; o.y = o.z = o.tz = o.nx = o.slope = 0; o.tx = o.nz = 1; return o; }, pos(s, d, o = {}) { this.frame(s, o); o.z = d; return o; }, project(x, z, h, o = {}) { this.frame(x, o); o.s = x; o.d = z; return o; }, camber: () => 0, halfGap: () => -400, outer: () => 800, isBridge: () => false };
  /** near: yolda ölçüm yapma (takılır); aynı aracın en yakın ıslaklıktaki sonucunu kullan */
  function playerPerf(near) {
    const spec = ctx.player?.spec || tunedSpec(profile.car, profile.tuning[profile.car]), wet = ctx.uniforms.uWet.value, key = profile.car + JSON.stringify(profile.tuning[profile.car]?.perf) + Math.round(wet * 5); if (measured.has(key)) return measured.get(key); if (near) { const pre = key.slice(0, -1); let q = null; for (let i = 1; i < 6 && !q; i++) q = measured.get(pre + (+key.slice(-1) - i)) || measured.get(pre + (+key.slice(-1) + i)); if (q) return q; }
    const base = perfTable(spec, 1, 1 - .22 * wet); if (!ctx.mods.physics?.createVehicle) return base; const keep = ctx.bodies; let res = base;
    try {
      ctx.bodies = []; const v = ctx.mods.physics.createVehicle(spec, { isPlayer: false }), ev = ctx.events.emit; ctx.events.emit = () => { }; const c = { throttle: 1, brake: 0, steer: 0, hand: false, nitro: false, shiftUp: false, shiftDown: false }, tm = [0]; let t = 0;
      try { v.place(135100, track.laneD(135100, 1, 1), 1, 0); v.auto = true; for (; t < 75 && v.s < 138300; t += 1 / 120) { let a = track.heading(v.s + 20, 1) - v.yaw + (v.d - track.laneD(v.s, 1, 1)) * .02; a = Math.atan2(Math.sin(a), Math.cos(a)); c.steer = clamp(-a * 3, -.4, .4); v.step(1 / 120, c); while (v.speed >= tm.length) tm.push(t); }
        if (catOf(profile.car) !== 'efsane') { const T0 = ctx.track; try { ctx.track = FLAT; v.place(5000, 0, 1, v.speed); let v0 = v.speed, tc = 0; c.steer = 0; for (const t1 = t + 110; t < t1; t += 1 / 120) { v.step(1 / 120, c); while (v.speed >= tm.length) tm.push(t); if ((tc += 1 / 120) >= 3) { if (v.speed - v0 < .12) break; v0 = v.speed; tc = 0; } } } finally { ctx.track = T0; } } } finally { ctx.events.emit = ev; }
      if (tm.length > 25) { const a = new Float32Array(NV), top = tm.length - 1; for (let i = 0; i < NV; i++) { const p = Math.max(0, i - 2), q = Math.min(top, i + 3); a[i] = i < top - 1 ? (q - p) / Math.max(.02, tm[q] - tm[p]) : -.12 * (i - top + 2); } res = { a, top, mu: spec.mu * (1 - .21 * wet), brake: base.brake }; }
    } catch (e) { console.error('ölçüm', e); } ctx.bodies = keep; measured.set(key, res); return res;
  }
  ctx.events.on('freeroam', () => { playerPerf(); }); // ölçüm sürüş başında yapılsın
  function lookFor(r, stage) {
    const f = rng(r.seed * 131 + 7), O = ctx.mods.cars?.OPTIONS || {}, pick = (a, d) => (f() * (Array.isArray(a) ? a.length : d)) | 0, t = defaultTuning(r.car), lv = clamp(stage - 1 + (r.boss ? 1 : 0), 0, 3);
    t.paint = PAINTS[f() * PAINTS.length | 0]; t.neon = NEONS[f() * NEONS.length | 0]; t.rims = pick(O.rims, 4); t.spoiler = pick(O.spoilers, 3); t.kit = pick(O.kits, 3); t.hood = pick(O.hoods, 2); t.vinyl = pick(O.vinyls, 4); t.vinylColor = NEONS[f() * NEONS.length | 0];
    t.finish = r.boss ? 'pearl' : t.finish; if (Array.isArray(O.finishes) && !O.finishes.some(x => (x.id || x) === t.finish)) t.finish = defaultTuning(r.car).finish; t.plate = '34 ' + String.fromCharCode(65 + (f() * 22 | 0), 65 + (f() * 22 | 0)) + ' ' + (100 + f() * 899 | 0);
    if (r.boss) { t.paint = ['#0c0c10', '#14305c', '#7a0f3c', '#0e3b2a', '#17120a'][stage - 1]; t.neon = NEONS[stage - 1]; }
    for (const k in t.perf) t.perf[k] = catOf(profile.car) === 'gunluk' && !r.boss ? 0 : clamp(lv - (f() < .4 ? 1 : 0), 0, 3); return t;
  }
  class Rival {
    constructor(def, stage, { s, dir, lane, speed = 0, hand = 1.02, wander = false }) {
      this.name = def.name; this.car = def.car; this.def = def; this.free = wander; this.stage = stage; this.boss = !!def.boss; const tun = this.tun = lookFor(def, stage), spec = this.spec = tunedSpec(def.car, tun); this.color = tun.neon;
      this.rand = rng(def.seed * 977 + (ctx.time * 60 | 0)); this.setPerf(hand);
      this.dir = dir; this.s = s; this.d = track.laneD(s, dir, lane); this.v = speed; this.latV = 0; this.lane = lane; this.tD = this.d; this.yawErr = 0; this.yawV = 0; this.stun = 0; this.spin = 0; this.steer = 0; this.acc = 0; this.pitch = 0; this.think = this.rand() * .12; this.blk = null; this.mist = 6 + this.rand() * 14; this.lift = 0; this.nit = 0; this.nitCd = 5 + this.rand() * 8; this.fin = 0; this.hold = false; this.wander = wander; this.cruise = 0; this.hitCd = 0; this.gear = 1; this.rpm01 = .2; this.brk = 0; this.aggr = .8 + this.rand() * .5;
      const self = this; this.body = { kind: 'rival', rival: this, x: 0, z: 0, y: 0, yaw: 0, hl: spec.L / 2, hw: spec.W / 2, vx: 0, vz: 0, mass: spec.mass, s, d: this.d, onHit(J, nx, nz) { self.hit(Math.abs(J) / spec.mass, nx, nz); } };
      this.state = { steer: 0, spin: [0, 0, 0, 0], wheelY: [0, 0, 0, 0], brake: 0, reverse: false, headlights: true, nitro: 0, pitch: 0, roll: 0, rpm01: .2, time: 0 };
      try { this.model = ctx.mods.cars?.buildCar?.(def.car, tun, { player: false }); } catch (e) { console.error('rakip modeli', e); }
      if (!this.model?.group) { const m = new THREE.Mesh(new THREE.BoxGeometry(spec.W, spec.H * .7, spec.L), new THREE.MeshStandardMaterial({ color: tun.paint, metalness: .4, roughness: .35 })); m.geometry.translate(0, spec.H * .5, 0); const g = new THREE.Group(); g.add(m); this.model = { group: g }; }
      this.grp = this.model.group; this.grp.rotation.order = 'YXZ'; scene.add(this.grp); bodyList.push(this.body); this.sync(0);
    }
    /** Güç, oyuncunun aracıyla karşılaştırılıp ölçeklenir: hızlı araba kolay, yavaş araba imkânsız olmasın */
    setPerf(hand) {
      const pp = playerPerf(this.free), wet = 1 - .22 * ctx.uniforms.uWet.value, old = catOf(profile.car) === 'efsane', S0 = this.spec, gl = S0.redline / 9.5493 / (S0.gears[S0.gears.length - 1] * S0.final / S0.wheelR), str = this.str = old ? 1 : Math.max(1, pp.top * 1.03 / gl), S = str > 1 ? { ...S0, final: S0.final / str } : S0, mix = old ? .22 : .12, ref = perfTable(S, 1, wet), solve = (f, tgt) => { let a = old ? .35 : .12, b = old ? 2.6 : 5; for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (f(m) > tgt) a = m; else b = m; } return (a + b) / 2; };
      const far = (sprintTime(pp) * (1 - mix) + sprintTime(ref) * mix) * hand, near = (sprintTime(pp, 350) * (1 - mix) + sprintTime(ref, 350) * mix) * hand; let k = 1, l = wet; for (let i = 0; i < 2; i++) { k = solve(m => sprintTime(perfTable(S, m, l)), far); l = solve(m => sprintTime(perfTable(S, k, m), 350), near); }
      this.perf = perfTable(S, k, l); this.perf.mu = S.mu * wet; if (!old) { const m = ctx.player?.spec || S; this.perf.mu = lerp(S.mu, m.mu, .8) * wet; this.perf.brake = 8.6 * lerp(S.brake, m.brake, .8); } this.mu0 = this.perf.mu / wet; this.br0 = this.perf.brake;
    }
    hit(dv, nx, nz) {
      const P = ctx.player; if (P && nx * (this.body.x - P.x) + nz * (this.body.z - P.z) < 0) { nx = -nx; nz = -nz; } dv = Math.min(dv, 14); track.frame(this.s, tmpP);
      const al = (nx * tmpP.tx + nz * tmpP.tz) * dv, la = (nx * tmpP.nx + nz * tmpP.nz) * dv; this.v = Math.max(0, this.v + al * this.dir); this.latV = clamp(this.latV + la, -9, 9); this.stun = Math.max(this.stun, clamp(dv * .16, 0, 1.4)); this.yawV += clamp(la * .32, -1.6, 1.6) * (P && (P.s - this.s) * this.dir < 0 ? 1 : -1);
    }
    update(dt, race) {
      const { dir, spec, perf } = this; { const w = 1 - .22 * ctx.uniforms.uWet.value - .06 * ctx.uniforms.uRain.value; perf.mu = this.mu0 * w; perf.brake = this.br0 * (.12 + .88 * w); } const P = ctx.player, gapP = P ? (this.s - P.s) * dir : 0, near = Math.abs(gapP) < 900, W = spec.W / 2;
      this.hitCd -= dt; this.stun = Math.max(0, this.stun - dt);
      if (this.hold) { this.v = 0; this.acc = 0; this.rpm01 = .45 + .4 * Math.abs(Math.sin(ctx.time * 3 + this.def.seed)); this.sync(dt); return; }
      // hız hedefi: ilerideki virajlar
      let vT = perf.top + 6; const grip = perf.mu * G * (this.boss ? .93 : .86);
      for (let L = 0, LM = 190 + Math.max(0, this.v - 72) * 10; L < LM; L += 22) { const k = Math.abs(kAt(this.s + dir * L)); if (k > .0008) { const vc2 = grip / k, v = Math.sqrt(vc2 + 2 * 6.2 * Math.max(0, L - 8)); if (v < vT) vT = v; } }
      if (!near) vT = Math.min(vT, perf.top * (gapP > 0 ? .74 : .88)); if (!near && gapP > 0 && race?.t > 30 && !this.fin) vT = Math.min(vT, Math.max(31, (P.s - race.s0) * dir / race.t * 1.01));                       // uzakta trafik canlandırılmaz; kayıp süreyi telafi
      if (race && !this.fin && (race.type === 'boss' || race.type === 'outrun') && gapP > 130) vT = Math.min(vT, Math.max(31, P.speed + 1 + Math.max(0, 300 - gapP) * .05));
      if (this.cruise) vT = Math.min(vT, this.cruise);
      // hata ve nitro
      if (race && !this.fin) {
        this.mist -= dt; if (this.mist < 0) { this.mist = (this.boss ? 26 : 13) + this.rand() * 18; this.lift = .4 + this.rand() * .9; if (this.rand() < .5) { this.yawV += (this.rand() - .5) * .5; this.latV += (this.rand() - .5) * 2.2; } }
        this.nitCd -= dt; if (this.nit > 0) this.nit -= dt; else if (this.nitCd < 0 && this.v > 22 && Math.abs(kAt(this.s + dir * 80)) < .0012 && gapP < 60) { this.nit = 2 + this.rand() * 1.4; this.nitCd = 16 + this.rand() * 12; }
      }
      this.lift = Math.max(0, this.lift - dt);
      // şerit / trafik kararı ~9 Hz
      this.think -= dt; if (this.think < 0) { this.think = .11; this.decide(near); }
      if (this.blk) { const b = this.blk, g = (b.s - this.s) * dir - (b.exS || b.hl || 2.2) - spec.L / 2, bv = this.blkV; if (g > -2) vT = Math.min(vT, Math.max(g > 1.2 && Math.abs(this.tD - this.d) > .7 ? 3.2 : 0, bv + (g - 5) * .75)); }
      this.jam = this.v < .6 && !this.fin && near ? (this.jam || 0) + dt : Math.max(0, (this.jam || 0) - dt * 3); if (this.jam > 2.2) this.back = 1.5; this.state.reverse = this.back > 0; if (this.back > 0) { this.back -= dt; this.jam = 0; let ok = true; for (const b of bodyList) if (b !== this.body && b.s !== undefined) { const g = (this.s - b.s) * dir; if (g > 0 && g < (b.exS || b.hl || 2.2) + spec.L / 2 + .7 && Math.abs(b.d - this.d) < (b.exD || b.hw || .9) + W) ok = false; } if (ok) this.s -= dir * 2.4 * dt; this.sync(dt); return; }
      // boylamsal
      let band = 1; if (race && !this.fin) band = gapP < -50 ? 1 + Math.min(this.boss ? .26 : .14, (-gapP - 50) / (this.boss ? 900 : 1800)) : gapP > 90 ? 1 - Math.min(.24, (gapP - 90) / 1500) : 1; if (race?.type === 'drag') band = 1;
      let a = accAt(perf, this.v / Math.sqrt(band)) * (band > 1 ? band : 2 * band - 1); a -= G * (this.slope || 0) * dir; if (this.nit > 0) a += 2.6 * clamp(1 - this.v / 95, .15, 1); if (this.lift > 0 || this.stun > .25) a = Math.min(a, -1.2);
      const need = (vT - this.v) * 2.2; if (need < a) a = Math.max(need, -perf.brake); this.brk = a < -2.2 ? 1 : 0; this.acc += (a - this.acc) * Math.min(1, dt * 9); this.v = Math.max(0, this.v + this.acc * dt);
      // yanal: hedefe kritik sönümlü, hıza bağlı yanal hız sınırı
      const lmax = Math.min(this.stun > 0 ? 1 : 4.6 * this.aggr, Math.max(this.v * .13, Math.min(2, this.v * .38))), wantV = clamp((this.tD - this.d) * 1.5, -lmax, lmax), la = clamp((wantV - this.latV) * 5, -7.5, 7.5); this.latV += la * dt;
      const k = kAt(this.s); this.s = clamp(this.s + dir * this.v * dt / clamp(1 - k * this.d, .6, 1.5), 40, LEN - 40); this.d += this.latV * dt;
      const lo = track.halfGap(this.s) + .55 + W, hi = track.outer(this.s, dir) - .35 - W, ad = this.d * dir; if (ad < lo || ad > hi) { const e = ad < lo ? lo : hi, h = Math.abs(this.latV); this.d = e * dir; if (h > 1.2) { this.v *= 1 - Math.min(.3, h * .03); this.stun = Math.max(this.stun, .2); if (near && gapP > -60 && gapP < 160) ctx.mods.fx?.spawn?.('spark', this.body.x, this.body.y + .5, this.body.z); } this.latV *= -.25; }
      // savrulma yayı
      this.yawV += (-this.yawErr * 22 - this.yawV * 6.5) * dt; this.yawErr = clamp(this.yawErr + this.yawV * dt, -1.1, 1.1); this.steer += (clamp((la * .035 + k * dir * 2.6), -.45, .45) - this.steer) * Math.min(1, dt * 8);
      this.spin += this.v * dt / spec.wheelR; if (near) this.collide(dt); this.sync(dt);
    }
    decide(near) {
      const { dir, s, spec } = this, n = Math.max(1, track.laneCount(s + dir * 25, dir)), P = ctx.player, W = spec.W / 2; let bs = -1e9, bl = this.lane, bb = null, bbV = 0; const k80 = kAt(s + dir * 70) * dir, look = this.v * 3.2 + 30;
      for (let L = 0; L < n; L++) {
        const d = track.laneD(s + dir * 20, dir, L); let sc = -Math.abs(d - this.d) * .16 - (L === this.lane ? 0 : .35), blk = null, bg = 1e9, bv = 0;
        if (Math.abs(k80) > .0007) sc += (k80 > 0 ? L : n - 1 - L) * Math.min(1.1, Math.abs(k80) * 420); else sc -= Math.abs(L - Math.min(1, n - 1)) * .12;  // iç kulvar
        if (near) for (let i = -1; i < bodyList.length; i++) {
          const b = i < 0 ? P : bodyList[i]; if (!b || b === this.body || b.s === undefined || b.d * dir < 0) continue; const ds = (b.s - s) * dir; if (ds < -14 || ds > look) continue;
          const hw = b.exD || b.hw || .9, hl = b.exS || b.hl || 2.2, bvv = b.vx * this.tx + b.vz * this.tz, g = ds - hl - spec.L / 2, mid = Math.min(d, this.d), mad = Math.max(d, this.d);
          if (g < 1.5 && ds > -hl - spec.L / 2 - (bvv > this.v ? (bvv - this.v) * .9 : 0) - 1) { if (Math.abs(b.d - this.d) > hw + W && b.d > mid - hw - W && b.d < mad + hw + W && L !== this.lane) sc -= 9; continue; } // yan dolu
          if (Math.abs(b.d - d) < hw + W + .35 && g > 0) { const cl = Math.max(this.v, 9) - bvv, tt = cl > .5 ? g / cl : 99; if (tt < 4.5) sc -= (4.5 - tt) * 1.5; else if (cl > -2) sc -= .25; if (g < bg) { bg = g; blk = b; bv = bvv; } }
        }
        if (sc > bs) { bs = sc; bl = L; bb = blk; bbV = bv; }
      }
      if (this.lock) { bl = this.lane; bb = null; } this.lane = bl; this.tD = track.laneD(s + dir * 20, dir, bl);
      // seçilen şeride geçerken hâlâ önünde olan araç
      let blk = bb, bv = bbV; if (near) { let bg = 1e9; for (let i = -1; i < bodyList.length; i++) { const b = i < 0 ? P : bodyList[i]; if (!b || b === this.body || b.s === undefined || b.d * dir < 0) continue; const g = (b.s - s) * dir - (b.exS || b.hl || 2.2) - spec.L / 2; if (g < -1 || g > look) continue; const pd = this.d + clamp(this.tD - this.d, -1, 1) * Math.min(Math.abs(this.tD - this.d), .45 * Math.max(0, g) / 6); if (Math.abs(b.d - pd) < (b.exD || b.hw || .9) + W + .15 && g < bg) { bg = g; blk = b; bv = b.vx * this.tx + b.vz * this.tz; } } }
      if (near) { const q = ctx.mods.traffic?.ahead?.(s, this.d + clamp(this.tD - this.d, -1.2, 1.2), dir, look, W + .15, this.body); if (q && (!blk || q.ds < (blk.s - s) * dir - (blk.hl || 2.2) - spec.L / 2 - 1)) { const g = q.ds - spec.L / 2, c2 = this.v - q.v; this.blk = g < 14 + c2 * c2 / 11 + c2 * .5 ? (GH.s = s + dir * (q.ds + 2.2), GH) : null; this.blkV = q.v; if (this.blk) return; } }
      const cl = this.v - bv; this.blk = blk && (blk.s - s) * dir < 14 + cl * cl / 11 + cl * .5 ? blk : null; this.blkV = bv;
    }
    collide() {
      const { dir, body, spec } = this; for (let i = 0; i < bodyList.length; i++) {
        const b = bodyList[i]; if (b === body || b.s === undefined || b.d * dir < 0) continue; const ds = (b.s - this.s) * dir, px = spec.L / 2 + (b.exS || b.hl || 2.2) - Math.abs(ds); if (px <= 0) continue; const dd = b.d - this.d, py = spec.W / 2 + (b.exD || b.hw || .9) - Math.abs(dd); if (py <= 0) continue;
        const bv = b.vx * this.tx + b.vz * this.tz, m = b.mass || 1400, f = m / (m + spec.mass);
        if (py < px) { const sg = Math.sign(dd) || 1; this.d -= sg * py * f; const rel = Math.abs(this.latV); this.latV = -sg * Math.min(1.2, .4 + rel * .3); this.v *= 1 - .4 * Math.min(.05, rel * .01); if (this.hitCd < 0 && rel > 1.5) { this.hitCd = .5; b.onHit?.(rel * spec.mass * f, this.nx * sg, this.nz * sg, rel); } }
        else if (ds > 0) { const rel = this.v - bv; this.s -= dir * px * (b.rival ? .5 : 1); if (rel > 0) { this.v -= rel * f * 1.15; if (this.v < 0) this.v = 0; if (rel > 3) { this.stun = Math.max(this.stun, Math.min(1.2, rel * .07)); this.yawV += (this.rand() - .5) * rel * .12; } if (this.hitCd < 0) { this.hitCd = .5; b.onHit?.(rel * spec.mass * f, this.tx, this.tz, rel); } } }
      }
    }
    sync(dt) {
      const p = track.pos(this.s, this.d, tmpP), dir = this.dir, b = this.body; this.slope = p.slope; this.tx = p.tx * dir; this.tz = p.tz * dir; this.nx = p.nx; this.nz = p.nz; const yaw = Math.atan2(this.tx + p.nx * this.latV / Math.max(6, this.v), this.tz + p.nz * this.latV / Math.max(6, this.v)) + this.yawErr;
      b.x = p.x; b.y = p.y; b.z = p.z; b.yaw = yaw; b.s = this.s; b.d = this.d; b.vx = this.tx * this.v + p.nx * this.latV; b.vz = this.tz * this.v + p.nz * this.latV; this.x = p.x; this.y = p.y; this.z = p.z; this.yaw = yaw;
      const P = ctx.player, vis = !P || Math.abs(P.s - this.s) < 750; this.grp.visible = vis; if (!vis) return; this.pitch += (-this.acc * .0055 - this.pitch) * Math.min(1, dt * 7);
      this.grp.position.set(p.x, p.y, p.z); this.grp.rotation.set(-Math.atan(p.slope * dir), yaw, 0);
      const st = this.state; if (this.model.setState) { // vites / devir yalnızca görsel ve ses için
        const sp = this.spec, q = sp.final / (this.str || 1) / sp.wheelR * 9.5493; if (!this.hold) { let r = this.v * sp.gears[this.gear - 1] * q; if (r > sp.redline * .95 && this.gear < sp.gears.length) this.gear++; else if (this.gear > 1 && this.v * sp.gears[this.gear - 2] * q < sp.redline * .72) this.gear--; r = this.v * sp.gears[this.gear - 1] * q; this.rpm01 = clamp(r / sp.redline, .12, 1); }
        st.steer = this.steer; st.spin[0] = st.spin[1] = st.spin[2] = st.spin[3] = this.spin; st.brake = this.brk; st.nitro = this.nit > 0 ? 1 : 0; st.pitch = this.pitch; st.roll = clamp(this.latV * .008, -.05, .05); st.rpm01 = this.rpm01; st.time = ctx.time; this.model.setState(st);
      }
    }
    dispose() { const i = bodyList.indexOf(this.body); if (i >= 0) bodyList.splice(i, 1); scene.remove(this.grp); if (this.model.dispose) this.model.dispose(); }
  }
  const clearRivals = () => { for (const r of rivals) r.dispose(); rivals = []; };

  // ------------------------------------------------------------------------------------------ neon kapılar, meşaleler, viraj okları
  const V = makeVisuals(ctx, { kAt, LEN });

  // ------------------------------------------------------------------------------------------ yarış durumu
  let A = null, prevS = 0, prevRpm = 0, prevGear = 1, prompt = null, topSeen = 0;
  // Drag'da vites elle: fizik her adımda ayardan okuduğu için özelliği araçta kilitliyoruz (kayıtlı ayara dokunmadan)
  const manual = (v, on) => Object.defineProperty(v, 'auto', on ? { configurable: true, enumerable: true, get: () => false, set() { } } : { configurable: true, enumerable: true, writable: true, value: profile.settings.auto ?? true });
  // çabuk devirlenen süper sporlarda ışık biraz erken yanar ve pencere genişler; seri şanzımanda art arda vites suç değil
  const dct = v => !!v.spec.shift, shiftAt = (v, g) => g >= v.spec.gears.length ? v.spec.redline * 2 : dct(v) ? Math.min(v.upR?.[g - 1] ?? 1e9, v.spec.redline * .955) : v.upR?.[g - 1] ?? idealShift(v.spec, g), winLo = v => dct(v) ? .06 : .035, winHi = v => dct(v) ? .034 : .022, winOk = v => dct(v) ? .15 : .1, gapT = v => dct(v) ? .2 + (v.shiftTime ?? .1) : .55;
  const msg = (text, sub = '', tone = 'info') => bus.emit('race:msg', { text, sub, tone });
  const H = { type: '', title: '', phase: '', time: 0, countdown: null, pos: 1, total: 1, progress: 0, dist: 0, checkpoint: { i: 0, n: 0, name: '', dist: 0 }, timeLeft: null, score: 0, pending: 0, mult: 1, combo: 0, targets: [], rivals: [], shift: null, shiftLight: 0, lead: 0, leadGoal: 0, round: 1, rounds: 1, table: null, wrongWay: false, s0: 0, s1: 0, dir: 1, speedTarget: 0, limit: 0 };
  const shiftH = { rpm01: 0, lo: 0, hi: 0, good: 0, state: 'bekle', last: '' };
  const idealShift = (spec, g) => { const tq = spec.torque, T = r => { if (r <= tq[0][0]) return tq[0][1]; for (let i = 1; i < tq.length; i++) if (r <= tq[i][0]) return lerp(tq[i - 1][1], tq[i][1], (r - tq[i - 1][0]) / (tq[i][0] - tq[i - 1][0])); return tq[tq.length - 1][1]; }, a = spec.gears[g - 1], b = spec.gears[g]; if (!b) return spec.redline * 2; for (let r = spec.redline * .7; r < spec.redline * .965; r += 40) if (T(r) * a <= T(r * b / a) * b) return r; return spec.redline * .965; };
  /** İdeal tur süresi: hızlanma tablosu + viraj sınırı (zamana karşı süre hesabı) */
  function parTime(p, a, b, dir, v = 0) { let t = 0; const g = p.mu * G * .85, tE = p.top > 49 ? 49 + Math.min(catOf(profile.car) === 'super' ? 9 : 99, (p.top - 49) * .3) : p.top; for (let s = a; (b - s) * dir > 0; s += dir * 20) { let vm = tE; /* trafik: 176 km/sa üstü ancak kısmen kullanılabilir */ for (let L = 0; L < 160; L += 40) { const k = Math.abs(kAt(s + dir * L)); if (k > .0008) vm = Math.min(vm, Math.sqrt(g / k + 12 * L)); } v = Math.min(vm, Math.sqrt(Math.max(25, v * v + 2 * accAt(p, v) * 20))); t += 20 / v; } return [t, v]; }
  function begin(ev, opt = {}) {
    stop(); const lead = ev.rounds ? ev.rounds[0] : ev; A = { ev, type: ev.type, round: 0, rounds: ev.rounds?.length || 1, table: new Map(), t: 0, phase: 'grid', cd: 0, results: null };
    ctx.spawnPlayer(lead.s0, lead.dir, 1, 0); setupRound(lead); ctx.setMode('drive'); profile.stats.races++; return true;
  }
  function setupRound(r) {
    const ev = A.ev, v = ctx.player, { s0, s1, dir } = r, L = Math.abs(s1 - s0), n = ev.rivals.length; clearRivals(); V.clear();
    Object.assign(A, { s0, s1, dir, L, t: 0, phase: 'grid', cd: 4.2, n: 99, cps: [], cp: 0, score: 0, pend: 0, mult: 1, comboT: 0, chain: 0, wrong: 0, place: 1, finOrder: 0, hits: [], time0: 0, lead: 0, lastCrash: -9, launch: 0, bonus: 0, warned: 0, resetT: -99, shiftAt: -9, td: null, tv: 0 });
    // ızgara: rakipler önde ve yanda, oyuncu arkada (drag ve düelloda yan yana)
    const lanes = track.laneCount(s0, dir), side = ev.type === 'drag' || ev.type === 'boss', slots = []; for (let i = 0; i <= n; i++) slots.push(side ? { lane: i % lanes, row: i / lanes | 0 } : { lane: i % lanes, row: i / lanes | 0 });
    const rows = slots[n].row, mine = side ? slots[Math.min(1, n)] : slots[n]; slots.splice(slots.indexOf(mine), 1);
    const back = s => s0 - dir * (3.2 + (rows - 0 - s.row) * 0 + s.row * 9.5 + (side ? 0 : s.lane * 2.4));
    const hc = HANDICAP[ev.stage - 1] + (profile.done[ev.id] ? 0 : Math.min(6, profile.best[ev.id]?.plays || 0) * .014); /* kaybettikçe rakip biraz yavaşlar */ ev.rivals.forEach((d, i) => { const q = slots[i], x = new Rival(d, ev.stage, { s: back(q), dir, lane: q.lane, hand: d.boss ? hc - .022 : hc + (i - (n - 1) / 2) * .012 }); x.hold = true; if (ev.type === 'drag') x.lock = true; rivals.push(x); });
    A.lane = mine.lane; ctx.placePlayer(back(mine), dir, mine.lane, 0); A.hx = v.x; A.hz = v.z; A.hyaw = v.yaw; v.nitro = 1; prevS = v.s;
    const T = ctx.mods.traffic; if (T?.setEventFactor) { T.setDensity?.(profile.settings.traffic ?? 1); T.setEventFactor(ev.traffic); } else T?.setDensity?.(ev.traffic * (profile.settings.traffic ?? 1)); ctx.mods.police?.stop?.(); A.pol = 0; A.pt = 0; T?.clear?.(Math.min(s0, s0 + dir * 420) - 90, Math.max(s0, s0 + dir * 420) + (dir < 0 ? 90 : 0), dir); if (!ev.traffic) T?.clear?.(Math.min(s0, s1) - 200, Math.max(s0, s1) + 500, dir);
    // ara noktalar
    const step = ev.type === 'zaman' ? 1150 : ev.id === 's5-butun-e5' ? 4600 : ev.type === 'drag' ? 0 : ev.type === 'boss' || ev.type === 'kacis' && ev.p.mode !== 'nokta' ? 0 : 1900, m = step ? Math.max(1, Math.round(L / step)) : 1; for (let i = 1; i < m; i++) { const s = clearOfCross(s0 + dir * L * i / m, dir); A.cps.push({ s, name: place(s) }); }
    const pp = playerPerf(); topSeen = pp.top;
    if (ev.type === 'zaman') { const ref = pp, pts = [s0, ...A.cps.map(c => c.s), s1]; let vv = 0; A.grants = []; for (let i = 1; i < pts.length; i++) { const [t, v2] = parTime(ref, pts[i - 1], pts[i], dir, vv); vv = v2 * .93; A.grants.push(Math.round((t * ev.p.slack + (i === 1 ? 5 : .6)) * 2) / 2); } A.left = A.grants[0]; }
    if (ev.type === 'kacis') A.left = ev.p.time || Math.round((parTime(pp, s0, s1, dir)[0] * ev.p.slack + 20) / 5) * 5;
    if (ev.type === 'radar') { A.cams = camsIn(s0 + dir * 500, s1, dir).map(c => ({ ...c, target: Math.round(Math.min(ev.p.speed * (catOf(profile.car) === 'super' ? clamp((pp.top / 65) ** .6, 1, 1.3) : 1) + 8 * (rng(c.s)() - .5), pp.top * 3.6 * .8) / 5) * 5, got: 0 })); }
    if (ev.type === 'radar') H.targets = A.cams.map(c => ({ label: c.name, value: c.target, hit: null, got: 0, s: c.s })); else if (ev.p.targets) H.targets = ev.p.targets.map((v, i) => ({ label: ['Bronz', 'Gümüş', 'Altın'][i], value: v, hit: false })); else H.targets = [];
    H.rivals = rivals.map(x => ({ name: x.name, car: carById(x.car).name, gap: 0, s: x.s, d: x.d, color: x.color, pos: 0, time: 0 })); A.sorted = [...rivals, null]; H.type = ev.type; H.title = ev.name; H.total = n + 1; H.s0 = s0; H.s1 = s1; H.dir = dir; H.round = A.round + 1; H.rounds = A.rounds; H.leadGoal = ev.type === 'boss' ? 300 : 0; H.checkpoint.n = A.cps.length + 1; H.shift = ev.type === 'drag' ? shiftH : null; shiftH.last = ''; H.table = null; H.wrongWay = false;
    manual(v, ev.type === 'drag'); V.course(A); H.speedTarget = 0;
  }
  function stop() { if (!A && !rivals.length) { V.clear(); return; } const had = A; A = null; clearRivals(); V.clear(); prompt = null; wanderT = 6; if (had) { ctx.mods.police?.stop?.(); (ctx.mods.traffic?.setEventFactor?.(1), ctx.mods.traffic?.setDensity?.(profile.settings.traffic ?? 1)); if (ctx.player) manual(ctx.player, false); } }
  const prog = r => r ? (r.s - A.s0) * A.dir : (ctx.player.s - A.s0) * A.dir;

  function finish(place, o = {}) {
    if (!A || A.phase === 'done') return; const ev = A.ev, v = ctx.player;
    if (ev.free) { const won = place === 1, name = rivals[0]?.name; A.phase = 'done'; const rep = won ? 60 + (rivals[0]?.stage || 1) * 25 : 0, reward = won ? 400 + (rivals[0]?.stage || 1) * 350 : 0; profile.money += reward; profile.rep += rep; profile.save(); bus.emit('race:challenge', { won, name, reward, rep }); msg(won ? 'FARK ATTIN' : 'KAÇIRDIN', won ? `${name} geride kaldı  +${reward} ₺` : `${name} gözden kayboldu`, won ? 'gold' : 'bad'); const keep = rivals; rivals = []; A = null; V.clear(); wander.push(...keep); for (const r of keep) { r.cruise = won ? 24 : 55; r.done = true; } (ctx.mods.traffic?.setEventFactor?.(1), ctx.mods.traffic?.setDensity?.(profile.settings.traffic ?? 1)); return; }
    A.endT ??= A.t; if (o.bust && ev.rounds) A.round = A.rounds - 1; else if (ev.rounds && A.round < A.rounds - 1) ctx.mods.police?.stop?.();
    // sıralama tablosu
    const rows = [{ name: 'Sen', car: carById(profile.car).name, time: o.failed ? null : A.t, you: true, p: o.failed ? -1 : 1e9 }]; for (const r of rivals) rows.push({ name: r.name, car: carById(r.car).name, time: r.fin || (o.failed ? null : A.t + Math.max(.05, (A.L - prog(r)) / Math.max(18, r.perf.top * .8))), p: r.fin ? 2e9 - r.fin : prog(r) });
    if (!rivals.length) rows[0].p = 1; const byTime = rivals.length && ev.type !== 'boss'; if (byTime) rows.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9)); else if (ev.type === 'boss') rows.sort((a, b) => (place === 1) === !!a.you ? -1 : 1); if (byTime) place = rows.findIndex(r => r.you) + 1; rows.forEach(r => { r.gap = r.time != null && rows[0].time != null ? r.time - rows[0].time : 0; delete r.p; if (ev.type === 'boss') r.time = null; });
    if (ev.rounds) {
      rows.forEach((r, i) => { const q = A.table.get(r.name) || { name: r.name, car: r.car, you: r.you, points: 0, time: 0 }; q.points += POINTS[i] || 0; q.last = POINTS[i] || 0; q.time += r.time || 0; A.table.set(r.name, q); });
      const tab = [...A.table.values()].sort((a, b) => b.points - a.points || a.time - b.time); H.table = tab; A.round++;
      if (A.round < A.rounds) { A.phase = 'interval'; A.wait = 6; bus.emit('race:round', { round: A.round, rounds: A.rounds, place, table: tab }); msg(`${A.round}. AYAK: ${place}. SIRA`, `Toplam ${tab.find(r => r.you).points} puan. Sıradaki: ${placeName(ev.rounds[A.round].s0)}`, place === 1 ? 'gold' : 'info'); return; }
      place = tab.findIndex(r => r.you) + 1; rows.length = 0; rows.push(...tab.map(r => ({ ...r, gap: 0 })));
    }
    A.phase = 'done'; const target = !!ev.p.targets || ev.type === 'radar' || ev.type === 'zaman', won = !o.failed && (target ? place <= 2 : place === 1);
    const old = recOf(ev.id), first = !profile.done[ev.id], openBefore = EVENTS.filter(e => e.unlocked).map(e => e.id), k = o.failed ? 0 : [1, target ? .7 : .45, target ? .35 : .25, .1][place - 1] || 0;
    const reward = Math.round(ev.reward * k * (won && !first ? .45 : 1) / 50) * 50, rep = Math.round(ev.rep * (o.failed ? .05 : k) * (won && !first ? .5 : 1)), time = +A.t.toFixed(3), score = Math.round(A.score);
    const rec = { place: o.failed ? old?.place || 0 : old?.place ? Math.min(old.place, place) : place, time: ev.rounds || o.failed || ev.type === 'boss' ? old?.time || 0 : old?.time ? Math.min(old.time, time) : time, score: Math.max(old?.score || 0, score), plays: (old?.plays || 0) + 1 }; const record = !o.failed && !!old?.plays && (ev.p.targets ? score > (old.score || 0) : ev.type !== 'boss' && !ev.rounds && !!old.time && time < old.time);
    profile.best[ev.id] = rec; if (won) { profile.done[ev.id] = rec.place; profile.stats.wins++; } profile.money += reward; profile.rep += rep; profile.save();
    const opened = EVENTS.filter(e => e.unlocked && !openBefore.includes(e.id)).map(e => ({ id: e.id, name: e.name })); A.results = { id: ev.id, name: ev.name, type: ev.type, typeName: ev.typeName, stage: ev.stage, won, place, total: rows.length, time, score, reward, rep, record, failed: !!o.failed, reason: o.reason || '', table: rows, unlocked: opened, targets: H.targets, first: won && first, maxSpeed: Math.round(A.maxV * 3.6) || 0 };
    V.finishFlash(won); bus.emit('race:finish', A.results); msg(o.failed ? 'YARIŞ BİTTİ' : target ? ['ALTIN', 'GÜMÜŞ', 'BRONZ', 'YETMEDİ'][place - 1] : place === 1 ? ev.type === 'kacis' ? 'KURTULDUN' : 'KAZANDIN' : place + '. SIRA', o.reason || (won ? `+${reward} ₺  +${rep} itibar` : ''), won ? 'gold' : 'bad');
  }
  const placeName = place;

  // ---- polis
  bus.on('police:busted', e => { if (e.race && A && A.phase === 'race') finish(rivals.length + 1, { failed: true, bust: true, reason: `Polise yakalandın, ${(e.fine || 0).toLocaleString('tr-TR')} ₺ ceza` }); });
  bus.on('police:escaped', () => { if (!A || A.phase !== 'race' || A.ev.free) return; if (A.type === 'kacis') finish(1, { reason: '' }); else msg('POLİS GERİDE KALDI', 'İzini kaybettiler', 'good'); });
  function police(dt, pr) {
    const L = A.ev.police, M = ctx.mods.police; if (!M) return;
    if (A.type === 'kacis') { if (A.pol || A.t < 2) return; A.pol = 1; const p = A.ev.p, up = catOf(profile.car) === 'super' ? 1 : 0; M.engage?.({ level: p.level, max: p.max, cool: (p.cool || 1) * (1 + .4 * up) }); msg(p.mode === 'nokta' ? 'KAÇ' : p.mode === 'dayan' ? 'DAYAN' : 'İZİNİ KAYBETTİR', p.mode === 'nokta' ? `${place(A.s1)} çıkışına ulaş` : p.mode === 'dayan' ? 'Süre bitene kadar yakalanma' : 'Süre bitmeden gözden kaybol', 'bad'); return; }
    if (!L || A.pol >= L.length) return; const q = L[A.pol]; if ((q.round ?? 0) !== A.round) { if ((q.round ?? 0) < A.round) A.pol++; return; } if (pr < q.at * A.L) return; A.pol++; M.engage?.({ level: q.level, max: q.max, cool: .8 }); msg('POLİS', 'Yarış ihbar edildi, yakalanan kaybeder', 'bad');
  }

  // ---- puan olayları
  bus.on('nearmiss', e => {
    if (!A || A.phase !== 'race') return; const P = ctx.player; P.nitro = Math.min(1, P.nitro + .03); if (A.type !== 'makas') return; const kmh = P.speed * 3.6; if (kmh < 70) return;
    A.chain++; A.mult = Math.min(8, 1 + A.chain * .25); A.comboT = 4.2; const close = clamp(1.5 - (e?.dist ?? .8), .35, 1.4), pts = Math.round(110 * (kmh / 100) ** 1.5 * close * A.mult / 5) * 5; A.score += pts; bus.emit('score', { kind: 'makas', points: pts, label: close > 1.1 ? 'KIL PAYI' : close > .8 ? 'YAKIN MAKAS' : 'MAKAS', mult: A.mult });
  });
  bus.on('crash', e => {
    if (!A || A.phase !== 'race' || (e?.force ?? 5) < 2.2 || e.player === false) return; A.lastCrash = A.t;
    if (A.type === 'makas' && A.chain) { A.chain = 0; A.mult = 1; A.comboT = 0; msg('ZİNCİR KOPTU', '', 'bad'); }
    if (A.type === 'drift' && A.pend > 0) { msg('DUVAR', `-${Math.round(A.pend * A.mult)} puan`, 'bad'); A.pend = 0; A.mult = 1; A.chain = 0; A.comboT = 0; }
  });
  bus.on('mode', e => { if (e.to === 'menu') { for (const w of wander) w.dispose(); wander.length = 0; if (prompt) { prompt = null; bus.emit('race:prompt', null); } } });
  bus.on('shift', e => {
    if (!A || A.type !== 'drag' || A.phase !== 'race' || A.ev.free || !e?.up || (e.gear || 0) < 2 || e.player === false) return; const P = ctx.player, sp = P.spec, g = clamp(e.gear - 1, 1, sp.gears.length - 1), id = shiftAt(P, g), x = (prevRpm - id) / sp.redline; let q = 'kotu', t = 'KÖTÜ VİTES', kick = -.5; const quick = A.t - (A.shiftAt ?? -9) < gapT(P); A.shiftAt = A.t;
    if (quick) t = 'ACELE ETTİN'; else if (x > -winLo(P) && x < winHi(P)) { q = 'mukemmel'; t = 'MÜKEMMEL VİTES'; kick = .9; } else if (x > -winOk(P) && x <= -winLo(P)) { q = 'iyi'; t = 'İYİ VİTES'; kick = .3; } else if (x >= winHi(P)) t = 'GEÇ KALDIN'; else t = 'ERKEN VİTES';
    shiftH.last = t.toLocaleLowerCase('tr').replace(/^./, c => c.toLocaleUpperCase('tr')); const f = kick / Math.max(1, P.speed); P.vx *= 1 + f; P.vz *= 1 + f; const pts = q === 'mukemmel' ? 100 : q === 'iyi' ? 40 : 0; A.score += pts; bus.emit('score', { kind: 'vites', points: pts, label: t, quality: q });
  });

  // ---- yapay sürücü: bitiş sonrası devralma, test ve tanıtım
  const pil = { lane: 1, t: 0, steer: 0, blk: null, bv: 0 };
  function pilot(v, c, { speed = 90, dir = v.d >= 0 ? 1 : -1 } = {}) {
    const n = track.laneCount(v.s, dir), tx = Math.sin(v.yaw), tz = Math.cos(v.yaw), look = v.speed * 3.4 + 25; pil.t -= 1; pil.lane = Math.min(pil.lane, n - 1);
    if (pil.t < 0) {
      pil.t = 6; let bs = -1e9, bl = pil.lane, bg = 1e9; pil.blk = null; const hw = v.spec.W / 2, L2 = v.spec.L / 2;
      for (let L = 0; L < n; L++) {
        const d = track.laneD(v.s, dir, L); let sc = -Math.abs(d - v.d) * .16 - (L === pil.lane ? 0 : .4);
        for (const b of bodyList) {
          if (b.d * dir < 0) continue; const ds = (b.s - v.s) * dir, hl = b.exS || b.hl || 2.2, bw = b.exD || b.hw || .9; if (ds > look || ds < -hl - L2 - 9) continue; const bv = b.vx * tx + b.vz * tz, cl = Math.max(v.speed, 9) - bv, g = ds - hl - L2, ov = Math.abs(b.d - v.d) < bw + hw + .1;
          if (g < 2 && !ov) { if (ds > -hl - L2 - 1.5 - Math.max(0, -cl) * 1.2 && b.d > Math.min(d, v.d) - bw - hw - .2 && b.d < Math.max(d, v.d) + bw + hw + .2) sc -= 14; continue; }
          if (g > 0 && Math.abs(b.d - d) < bw + hw + .3) { const tt = cl > .5 ? g / cl : 99; if (tt < 5) sc -= (5 - tt) * 2; else if (g < 40) sc -= .4; }
          if (g > -1 && g < bg) { const reach = .4 * Math.max(0, g) / 6, pd = v.d + clamp(d - v.d, -reach, reach); if (L === pil.lane && (ov && g < 25 || Math.abs(b.d - pd) < bw + hw + .2)) { bg = g; pil.blk = b; pil.bv = bv; } }
        } if (sc > bs) { bs = sc; bl = L; }
      } pil.lane = bl;
    }
    let vT = speed; const grip = (v.spec.mu || 1) * G * .72; for (let L = 0; L < 200; L += 25) { const k = Math.abs(kAt(v.s + dir * L)); if (k > .0008) vT = Math.min(vT, Math.sqrt(grip / k + 9 * Math.max(0, L - 10))); }
    if (pil.blk) { const g = (pil.blk.s - v.s) * dir - (pil.blk.hl || 2.2) - 2.2, cl = v.speed - pil.bv; if (cl > 0 && g < 10 + cl * cl / 12 + cl * .5) vT = Math.min(vT, Math.max(0, pil.bv + (g - 5) * .6)); }
    const s2 = clamp(v.s + dir * (10 + v.speed * .8), 0, LEN), p = track.pos(s2, track.laneD(s2, dir, pil.lane), tmpP); let a = Math.atan2(p.x - v.x, p.z - v.z) - (v.speed > 5 ? Math.atan2(v.vx, v.vz) * .5 + v.yaw * .5 : v.yaw); a = Math.atan2(Math.sin(a), Math.cos(a));
    c.steer = clamp(-a * 2.6, -1, 1); c.throttle = v.speed < vT ? 1 : 0; c.brake = v.speed > vT + 1.5 ? clamp((v.speed - vT) * .18, .15, 1) : 0; c.hand = false; c.nitro = false; const dr = v.drift || 0; if (Math.abs(dr) > .06) { c.steer = clamp(c.steer + dr * 1.8, -1, 1); c.throttle *= clamp(1.3 - Math.abs(dr) * 5, .2, 1); } return c;
  }
  let edge = 0;
  function filterControls(c) {
    const v = ctx.player; if (!A) return c;
    if (A.phase === 'grid') { c.steer = 0; c.nitro = false; c.brake = 0; c.shiftUp = c.shiftDown = false; A.thr = c.throttle; if (A.thr > .5) A.revT = (A.revT || 0) + ctx.dt; else A.revT = 0; return c; }
    if (A.phase === 'done' || A.phase === 'interval') { const sh = v.auto === false && v.rpm > v.spec.redline * .9; pilot(v, c, { speed: 24, dir: A.dir }); c.shiftUp = sh; if (v.speed > 30) c.brake = Math.max(c.brake, .35); return c; }
    if (A.type === 'drag') { // şerit kilitli direksiyon: dokun -> şerit değiştir
      const e = c.steer > .32 ? 1 : c.steer < -.32 ? -1 : 0, n = track.laneCount(v.s, A.dir); if (e && e !== edge && !ctx.autopilot) A.lane = clamp(A.lane + e, 0, n - 1); edge = e; A.lane = Math.min(A.lane, n - 1);
      const ad = Math.abs(track.laneD(v.s, A.dir, A.lane)); A.td ??= Math.abs(v.d); A.tv = (A.tv || 0) + clamp((clamp((ad - A.td) * 2.2, -3.6, 3.6) - (A.tv || 0)) * 6, -9, 9) * ctx.dt; A.td += A.tv * ctx.dt; const look = 9 + v.speed * .5, p = track.pos(v.s + A.dir * look, (A.td + A.tv * .5) * A.dir, tmpP); let a = Math.atan2(p.x - v.x, p.z - v.z) - (v.speed > 5 ? Math.atan2(v.vx, v.vz) * .6 + v.yaw * .4 : v.yaw); a = Math.atan2(Math.sin(a), Math.cos(a)); const sm = clamp(.55 - v.speed * .009, .14, .5), dr = v.drift || 0; c.steer = clamp(clamp(-a * (3 + 40 / (v.speed + 6)), -sm, sm) + dr * 2.2, -.9, .9); if (Math.abs(dr) > .07) c.throttle *= clamp(1.35 - Math.abs(dr) * 5, .25, 1); c.hand = false; if (ctx.autopilot && v.rpm > shiftAt(v, Math.max(1, v.gear)) * .985 && A.t - (A.shiftAt ?? -9) > gapT(v) + .15) c.shiftUp = true;
    }
    if (A.type === 'drift') c.nitro = false; return c;
  }
  /** Sıfırlama yeri: önü en açık şerit; hepsi tıkalıysa biraz geriden dene */
  function freeSpot(s, dir, again) {
    let bs = s, bl = 1, bg = -1; for (let k = 0; k < 5; k++) { const q = clamp(s - dir * k * 14, 60, LEN - 60), n = track.laneCount(q, dir); for (let L = 0; L < n; L++) { const d = track.laneD(q, dir, L); let g = 90; for (const b of bodyList) { if (b.d * dir < 0 || Math.abs(b.d - d) > (b.exD || b.hw || .9) + 1.2) continue; const x = (b.s - q) * dir; if (x > -9 && x < 95) g = Math.min(g, x < 7 ? 0 : x - (b.exS || b.hl || 2.2) - 2.4); } g -= k * 5 + Math.abs(L - 1) * 2; if (g > bg) { bg = g; bs = q; bl = L; } } if (bg > 45) break; }
    if (bg < 20 || again) { const a = bs + dir * 110, b = bs - dir * 14; ctx.mods.traffic?.clear?.(Math.min(a, b), Math.max(a, b), dir); bg = 60; } return { s: bs, lane: bl, gap: bg };
  }
  const lockReset = () => { if (!A) return false; if (A.phase !== 'race') return true; const v = ctx.player; if (A.type === 'drag' && (v.speed > 4 || A.t < 5) || A.t - (A.resetT ?? -9) < 1.5) return true; const again = A.t - (A.resetT ?? -99) < 12; A.resetT = A.t; const sp = freeSpot(v.s, A.dir, again); ctx.placePlayer(sp.s, A.dir, A.type === 'drag' ? A.lane = sp.lane : sp.lane, sp.gap > 30 ? 12 : 6); A.td = Math.abs(ctx.player.d); A.tv = 0; A.pend = 0; A.chain = 0; A.mult = 1; prevS = ctx.player.s; bus.emit('reset', {}); msg('YOLA DÖNDÜN', '', 'info'); return true; };

  // ------------------------------------------------------------------------------------------ serbest sürüş rakipleri + radar
  const wander = []; let wanderT = 7, wIdx = 0;
  function freeRoam(dt) {
    const P = ctx.player, side = P.d >= 0 ? 1 : -1; wanderT -= dt; let near = null, nd = 60;
    for (let i = wander.length - 1; i >= 0; i--) { const r = wander[i]; r.update(dt, null); const g = (r.s - P.s) * side; if (g > 1000 || g < -420 || r.dir !== side && Math.abs(g) > 250 || r.s < 100 || r.s > LEN - 100) { r.dispose(); wander.splice(i, 1); wanderT = Math.max(wanderT, 8); continue; } if (!r.done && r.dir === side && Math.abs(g) < nd) { nd = Math.abs(g); near = r; } }
    if (!wander.length && wanderT < 0 && P.speed > 8) { wanderT = 20; const s = P.s + side * 420; if (s > 1500 && s < LEN - 1500) { wIdx++; const f = rng((ctx.time * 1000 | 0) + wIdx), stage = STAGES.filter(x => x.unlocked).length, r = new Rival({ name: DRIVERS[f() * DRIVERS.length | 0], car: rosterCar(CARS[f() * 4 | 0].id, (ctx.time * 10 | 0) + wIdx * 7, 0), seed: f() * 9999 | 0 }, stage, { s, dir: side, lane: 1, speed: 27, hand: HANDICAP[stage - 1] + .005 }); r.cruise = 25 + f() * 7; r.wander = true; wander.push(r); } }
    if (near) { if (!prompt) { prompt = { name: near.name, car: carById(near.car).name, dist: nd }; bus.emit('race:prompt', prompt); msg(near.name.toLocaleUpperCase('tr'), 'Selektör yap (F), kapışma başlasın', 'info'); } prompt.dist = nd; if (ctx.input.hit('KeyF')) challenge(); } else if (prompt) { prompt = null; bus.emit('race:prompt', null); }
  }
  function challenge() {
    if (A || !prompt) return false; const P = ctx.player, i = wander.findIndex(r => r.name === prompt.name && !r.done); if (i < 0) return false; const r = wander.splice(i, 1)[0]; for (const w of wander) w.dispose(); wander.length = 0; rivals = [r]; r.cruise = 0; r.nit = 1.5; const dir = r.dir, s1 = clamp(P.s + dir * 12000, 300, LEN - 300);
    A = { ev: { id: '_kapisma', free: true, name: 'Kapışma: ' + r.name, type: 'outrun', stage: r.stage, rivals: [r.def], p: {} }, type: 'outrun', round: 0, rounds: 1, table: new Map(), phase: 'race', t: 0, s0: P.s, s1, dir, L: Math.abs(s1 - P.s), cps: [], cp: 0, score: 0, pend: 0, mult: 1, chain: 0, comboT: 0, wrong: 0, lead: 0, lastCrash: -9, maxV: 0 }; prompt = null; bus.emit('race:prompt', null);
    Object.assign(H, { type: 'outrun', title: A.ev.name, total: 2, s0: A.s0, s1, dir, leadGoal: 300, targets: [], shift: null, countdown: null, round: 1, rounds: 1, table: null, wrongWay: false, rivals: [{ name: r.name, car: carById(r.car).name, gap: 0, s: r.s, d: r.d, color: r.color, pos: 0, time: 0 }] }); A.sorted = [r, null]; V.flash(P); bus.emit('race:start', { id: '_kapisma', name: A.ev.name, type: 'outrun' }); msg('KAPIŞMA', '300 m fark atan kazanır', 'gold'); return true;
  }
  function radar(P) {
    const a = prevS, b = P.s, dir = b >= a ? 1 : -1, side = P.d >= 0 ? 1 : -1; if (dir !== side || Math.abs(b - a) > 60 || a === b) return;
    for (const c of CAMS) { if (c.side !== side || (c.s - a) * dir <= 0 || (c.s - b) * dir > 0) continue; const kmh = P.speed * 3.6; let hit = null;
      if (A?.cams && A.phase === 'race') { const q = A.cams.find(x => x.s === c.s); if (q) { const i = A.cams.indexOf(q), ok = kmh >= q.target; q.got = kmh; H.targets[i].got = Math.round(kmh); H.targets[i].hit = ok; hit = ok; A.score += Math.round(kmh); bus.emit('score', { kind: 'radar', points: Math.round(kmh), label: ok ? 'HEDEF GEÇİLDİ' : 'YAVAŞ KALDIN' }); msg(Math.round(kmh) + ' km/sa', ok ? `Hedef ${q.target}` : `Hedef ${q.target} idi`, ok ? 'good' : 'bad'); } }
      if (kmh > c.limit * 1.1 && ctx.time - c.t > 8) { c.t = ctx.time; const k = 'radar:' + c.s + ':' + c.side, old = +profile.best[k] || 0, record = kmh > old + .5, rep = A ? 0 : Math.round(clamp((kmh - c.limit) / 6, 2, 30) * (record ? 1 : .3)); if (record) profile.best[k] = Math.round(kmh); profile.rep += rep; profile.stats.radar++; V.camFlash(c); bus.emit('radar', { speed: Math.round(kmh), limit: c.limit, name: c.name, record: record && old > 0, s: c.s, rep, target: hit }); } }
  }

  // ------------------------------------------------------------------------------------------ ana güncelleme
  function update(dt) {
    const P = ctx.player; if (!P) return; radar(P); if (!A) { freeRoam(dt); prevS = P.s; V.update(dt, null); return; } if (wander.length) { if (A.ev.free) for (let i = wander.length - 1; i >= 0; i--) wander[i].update(dt, null); else { for (const w of wander) w.dispose(); wander.length = 0; } }
    const ev = A.ev, dir = A.dir;
    if (A.phase === 'grid') {
      P.x = A.hx; P.z = A.hz; P.yaw = A.hyaw; P.vx = P.vz = 0; P.r = 0; A.cd -= dt; const n = Math.max(0, Math.ceil(A.cd)); if (n !== A.n && n <= 3) { A.n = n; if (n > 0) bus.emit('race:countdown', { n }); } for (const r of rivals) r.update(dt, A);
      if (A.cd <= 0) { A.phase = 'race'; A.maxV = 0; for (const r of rivals) { r.hold = false; r.react = 0; } bus.emit('race:countdown', { n: 0 }); bus.emit('race:start', { id: ev.id, name: ev.name, type: ev.type }); V.go(); if (A.revT > .15 && A.revT < .95) { A.push = 1; msg('MÜKEMMEL KALKIŞ', '', 'good'); } if (P.gear < 1) P.gear = 1; }
    } else if (A.phase === 'race') {
      A.t += dt; A.maxV = Math.max(A.maxV || 0, P.speed); if (A.push > 0) { A.push -= dt; const f = 2.4 * dt * (P.throttle || 0), y = P.yaw; P.vx += Math.sin(y) * f; P.vz += Math.cos(y) * f; }
      for (const r of rivals) { r.update(dt, A); if (!r.fin && prog(r) >= A.L) { r.fin = Math.max(.01, A.t - (prog(r) - A.L) / Math.max(1, r.v)); r.cruise = 24; r.lock = false; } }
      rules(dt, P, ev, dir);
    } else { if (A.phase === 'interval') { A.wait -= dt; for (const r of rivals) { r.cruise = 24; r.update(dt, null); } if (A.wait <= 0) { const nx = ev.rounds[A.round]; setupRound(nx); } } else for (const r of rivals) { r.cruise = 26; r.update(dt, null); } }
    prevS = P.s; prevRpm = P.rpm || 0; prevGear = P.gear; if (A) V.update(dt, A);
  }
  function rules(dt, P, ev, dir) {
    const pr = (P.s - A.s0) * dir;
    const along = (P.vx * Math.sin(track.heading(P.s, dir)) + P.vz * Math.cos(track.heading(P.s, dir))); A.wrong = along < -3 ? A.wrong + dt : 0; const ww = A.wrong > .9; if (ww && !H.wrongWay) msg('TERS YÖN', 'Dönmek için R', 'bad'); H.wrongWay = ww;
    if (P.speed < 2 && A.t > 5) { A.stuck = (A.stuck || 0) + dt; if (A.stuck > 2.5) { A.stuck = -6; msg('SIKIŞTIN MI?', 'R ile yola dön', 'info'); } } else A.stuck = 0;
    let pl = 1; for (const r of rivals) if (r.fin || prog(r) > pr) pl++; if (A.placeT === undefined) A.placeT = 0; A.place = pl;
    // ara noktalar
    const cp = A.cps[A.cp]; if (cp && pr >= (cp.s - A.s0) * dir) { A.cp++; let bonus = 0; if (A.type === 'zaman') { bonus = A.grants[A.cp]; A.left += bonus; } V.passed(A.cp - 1); bus.emit('race:checkpoint', { i: A.cp, n: A.cps.length + 1, name: cp.name, split: A.t, bonus, place: pl }); if (A.type === 'zaman') msg(cp.name.toLocaleUpperCase('tr'), `+${bonus.toFixed(1)} sn`, 'good'); else if (A.type === 'final' || A.type === 'sprint') msg(cp.name.toLocaleUpperCase('tr'), rivals.length ? `${pl}. sıra` : '', 'info'); }
    police(dt, pr); if (!A || A.phase !== 'race') return;
    if (A.type === 'kacis') { if (A.pol) A.left -= dt; const md = ev.p.mode; if (md !== 'dayan' && A.left < 5 && A.warned !== Math.ceil(A.left)) { A.warned = Math.ceil(A.left); bus.emit('race:tick', { n: A.warned }); } if (A.left <= 0) return md === 'dayan' ? finish(1, { reason: 'Süre doldu, seni bulamadılar' }) : finish(4, { failed: true, reason: md === 'nokta' ? 'Süre doldu, çember kapandı' : 'Süre doldu, izini kaybettiremedin' }); if (pr >= A.L) return finish(1, { reason: md === 'nokta' ? '' : 'Bölgeden çıktın' }); return; }
    if (A.type === 'zaman') { A.left -= dt; if (A.left < 5 && A.warned !== Math.ceil(A.left)) { A.warned = Math.ceil(A.left); bus.emit('race:tick', { n: A.warned }); } if (A.left <= 0) return finish(4, { failed: true, reason: 'Süre doldu' }); }
    if (A.type === 'makas') { A.comboT -= dt; if (A.comboT <= 0 && A.chain) { A.chain = 0; A.mult = 1; } }
    if (A.type === 'drift') {
      const ang = Math.abs(P.drift || 0), kmh = P.speed * 3.6, on = ang > .14 && ang < 1.75 && kmh > 38 && !P.airborne && A.t - A.lastCrash > .5; if (on) { const pts = (Math.min(ang, 1.1) * 57.3) * (kmh / 60) * 1.5 * dt; A.pend += pts; A.chain += dt; A.mult = Math.min(6, 1 + Math.floor(A.chain / 1.4) * .5); A.comboT = 1.5; } else if (A.pend > 0) { A.comboT -= dt; if (A.comboT <= 0) bank(); }
    }
    if (ev.p.targets) for (const t of H.targets) if (!t.hit && A.score >= t.value) { t.hit = true; msg(t.label.toLocaleUpperCase('tr') + ' HEDEF', `${t.value} puan`, 'gold'); }
    if (A.type === 'boss' || A.type === 'outrun') { A.lead = pr - prog(rivals[0]); if (A.t > 4) { if (A.lead > 300) return finish(1); if (A.lead < -300) return finish(2, { reason: 'Rakip 300 m fark attı' }); } }
    if (pr >= A.L) { A.t -= Math.min(dt, (pr - A.L) / Math.max(1, P.speed)); if (A.type === 'drift' && A.pend > 0) { bank(); for (const t of H.targets) if (A.score >= t.value) t.hit = true; } // çizgide açık kalan zincir madalyaya da sayılır
      if (A.type === 'boss' || A.type === 'outrun') return finish(A.lead >= 0 ? 1 : 2);
      if (ev.p.targets) { const n = H.targets.filter(t => t.hit).length; return finish(4 - n, n < 2 ? { reason: n ? 'Kazanmak için gümüş gerekiyor' : 'Hedef puan tutmadı' } : {}); }
      if (A.type === 'radar') { const n = H.targets.filter(t => t.hit).length, m = H.targets.length - n; return finish(m === 0 ? 1 : m === 1 && n ? 2 : m === 2 && n > 1 ? 3 : 4, { reason: `${n}/${H.targets.length} radar` }); }
      if (A.type === 'zaman') return finish(A.left > 6 ? 1 : 2, { reason: `${A.left.toFixed(1)} sn kala bitirdin` });
      return finish(pl); }
  }
  function bank() { const pts = Math.round(A.pend * A.mult / 5) * 5; A.score += pts; A.pend = 0; A.chain = 0; A.mult = 1; if (pts >= 50) bus.emit('score', { kind: 'drift', points: pts, label: pts > 4000 ? 'EFSANE DRIFT' : pts > 1500 ? 'SAĞLAM DRIFT' : 'DRIFT' }); }

  function hud() {
    if (!A) return null; const P = ctx.player, raw = (P.s - A.s0) * A.dir, pr = clamp(raw, 0, A.L); H.phase = A.phase; H.time = A.t; H.countdown = A.phase === 'grid' ? Math.max(1, Math.min(3, Math.ceil(A.cd))) : null; if (A.phase === 'grid') { A.place = 1; for (const o of rivals) if (prog(o) > raw) A.place++; } H.pos = A.place || 1; H.progress = A.phase === 'done' ? 1 : pr / A.L; H.dist = A.L - pr; H.timeLeft = A.type === 'zaman' || A.type === 'kacis' ? Math.max(0, A.left) : null; H.score = Math.round(A.score); H.pending = Math.round(A.pend); H.mult = A.mult; H.combo = A.type === 'makas' ? clamp(A.comboT / 4.2, 0, 1) : clamp(A.comboT / 1.5, 0, 1); H.lead = A.lead;
    const cp = A.cps[A.cp], cs = cp ? cp.s : A.s1; H.checkpoint.i = A.cp; H.checkpoint.name = cp ? cp.name : 'Bitiş'; H.checkpoint.dist = Math.max(0, (cs - P.s) * A.dir);
    for (let i = 0; i < rivals.length; i++) { const r = rivals[i], h = H.rivals[i]; if (!h) break; h.gap = (r.s - P.s) * A.dir; h.s = r.s; h.d = r.d; h.time = r.fin; let p = 1; const q = r.fin ? 1e7 - r.fin : prog(r); for (const o of rivals) if (o !== r && (o.fin ? 1e7 - o.fin : prog(o)) > q) p++; if (raw > q) p++; h.pos = p; }
    if (A.cams) { const c = A.cams.find(c => (c.s - P.s) * A.dir > 0); H.speedTarget = c ? c.target : 0; H.camDist = c ? (c.s - P.s) * A.dir : 0; H.camName = c ? c.name : ''; }
    if (H.shift) { const sp = P.spec, g = Math.max(1, P.gear), id = Math.min(1, shiftAt(P, g) / sp.redline), x = (P.rpm || 0) / sp.redline; shiftH.rpm01 = x; const lo = winLo(P), hi = winHi(P), ok = winOk(P); shiftH.good = id - ok; shiftH.lo = id - lo; shiftH.hi = id + hi; shiftH.state = g >= sp.gears.length ? 'son' : x > id + hi ? 'gec' : x > id - lo ? 'simdi' : x > id - ok ? 'hazir' : 'bekle'; H.shiftLight = clamp((x - (id - .3)) / .3, 0, 1); } else H.shiftLight = 0;
    return H;
  }
  const api = {
    EVENTS, STAGES, TYPES, CAMS, start(id) { const e = byId.get(id); if (!e) { console.warn('etkinlik yok', id); return false; } for (const w of wander) w.dispose(); wander.length = 0; return begin(e); }, restart() { const id = A?.ev.id; if (id && byId.has(id)) { const e = byId.get(id); return begin(e); } return false; }, stop, update, filterControls, lockReset, hud, challenge, pilot, playerPerf, accAt, kAt,
    get active() { return A; }, get rivals() { return rivals.length ? rivals : wander; }, get prompt() { return prompt; }, isUnlocked: id => !!byId.get(id)?.unlocked, _debug: { straight, curvy, kSum, kMax, sprintTime, perfTable, parTime, V, wander },
  };
  return api;
}

// ================================================================================================ görseller
function makeVisuals(ctx, { kAt, LEN }) {
  const { scene, track, world } = ctx, root = []; let arrows = null, arrowAt = -1e9, course = null, goT = -1, flashes = [];
  const boxG = new THREE.BoxGeometry(1, 1, 1), glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.55)'); r.addColorStop(.5, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const steel = new THREE.MeshStandardMaterial({ color: 0x23262d, metalness: .75, roughness: .42 }), COL = { start: new THREE.Color(.1, 1, .45), cp: new THREE.Color(1, .55, .06), fin: new THREE.Color(1, .08, .32) };
  const poolG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), planeG = new THREE.PlaneGeometry(1, 1);
  const matN = {}, matP = {}, matC = {}; for (const k in COL) {
    matN[k] = new THREE.MeshBasicMaterial({ color: COL[k].clone().multiplyScalar(5) });
    matP[k] = new THREE.MeshBasicMaterial({ map: glowTex, color: COL[k].clone().multiplyScalar(.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    matC[k] = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: COL[k] }, t: ctx.uniforms.uTime, a: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float t,a;void main(){float e=pow(1.-u.y,3.)*.5+.02;float l=.6+.4*sin(u.x*90.+t*2.)*sin(u.x*37.-t*1.3);float edge=smoothstep(0.,.04,u.x)*smoothstep(1.,.96,u.x);gl_FragColor=vec4(c*e*l*edge*a*.8,1.);}' });
  }
  const flareM = new THREE.PointsMaterial({ map: glowTex, color: new THREE.Color(6, .9, .35), size: 1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  function banner(kind, text, sub, W) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'), css = { start: '#2bff86', cp: '#ffa028', fin: '#ff3a70' }[kind]; g.fillStyle = '#07080c'; g.fillRect(0, 0, 1024, 128);
    if (kind === 'fin') { for (let i = 0; i < 64; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 && (i < 11 || i > 52)) { g.fillStyle = '#d8dce4'; g.fillRect(i * 16, j * 16, 16, 16); } } else { g.fillStyle = css; for (let i = 0; i < 6; i++) for (const m of [0, 1]) { const x = m ? 1000 - i * 30 : 24 + i * 30; g.globalAlpha = .25 + i * .13; g.beginPath(); const q = m ? -1 : 1; g.moveTo(x, 24); g.lineTo(x + q * 18, 64); g.lineTo(x, 104); g.lineTo(x + q * 12, 104); g.lineTo(x + q * 30, 64); g.lineTo(x + q * 12, 24); g.fill(); } g.globalAlpha = 1; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = css; let fs = sub ? 66 : 88; const F = z => `italic 800 ${z}px "Saira Condensed", "Arial Narrow", Impact, sans-serif`; g.font = F(fs); while (g.measureText(text).width > 620) g.font = F(fs -= 4); g.fillText(text, 512, sub ? 46 : 68); if (sub) { g.fillStyle = '#f2f4f8'; let z = 38; g.font = F(z); while (g.measureText(sub).width > 620) g.font = F(z -= 2); g.fillText(sub, 512, 100); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.7, 1.7, 1.7) });
  }
  function gate(s, dir, kind, text, sub) {
    const grp = new THREE.Group(), f = track.frame(s), a = track.halfGap(s) + .12, b = track.outer(s, dir) + .25, mid = (a + b) / 2, W = b - a, H = 7.1; grp.position.set(f.x + f.nx * mid * dir, f.y, f.z + f.nz * mid * dir); grp.rotation.set(0, Math.atan2(-f.tx * dir, -f.tz * dir), 0); // +z = gelen sürücüye bakan yüz
    const add = (g, m, x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); grp.add(o); return o; };
    const beams = []; const bx = (x, y, z, sx, sy, sz, r = 0) => { const g = boxG.clone(); g.scale(sx, sy, sz); if (r) g.rotateZ(r); g.translate(x, y, z); beams.push(g); };
    for (const e of [-1, 1]) { const x = e * W / 2; for (const [p, q] of [[-.22, -.22], [.22, -.22], [-.22, .22], [.22, .22]]) bx(x + p, H / 2 + .6, q, .07, H + 1.2, .07); for (let i = 0; i < 8; i++) bx(x, .55 + i * .98, .22, .66, .045, .045, i % 2 ? .95 : -.95); bx(x, .12, 0, .9, .24, .9); }
    for (const y of [H, H + 1.25]) for (const z of [-.22, .22]) bx(0, y, z, W, .07, .07); for (let i = 0, n = Math.round(W / 1.2); i < n; i++) bx(-W / 2 + (i + .5) * W / n, H + .62, -.22, 1.55, .045, .045, i % 2 ? .78 : -.78);
    const m = new THREE.Mesh(mergeBoxes(beams), steel); grp.add(m);
    const bw = Math.min(W - 1.6, 10.5); const ban = add(planeG, banner(kind, text, sub, bw), 0, H + .62, .3, bw, bw / 8, 1); ban.userData.own = true;
    for (const e of [-1, 1]) add(boxG, matN[kind], e * (W / 2 - .32), H / 2 + .4, .26, .07, H - .4, .07); add(boxG, matN[kind], 0, H - .12, .27, W - .7, .07, .07); add(boxG, matN[kind], 0, H + 1.38, .27, W - .7, .05, .05);
    const pool = add(poolG, matP[kind], 0, .035, 1, W * 1.25, 1, 11); pool.layers.set(1); pool.rotation.x = Math.atan(f.slope) * dir; const cur = add(planeG, matC[kind], 0, 1.7, 0, W - 1, 3.4, 1); grp.userData = { s, kind, cur, pool };
    const pts = []; for (const e of [-1, 1]) for (let i = 0; i < 4; i++) pts.push(e * (W / 2 - .55), .28, 3 + i * 5); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); grp.add(new THREE.Points(pg, flareM));
    scene.add(grp); root.push(grp); return grp;
  }
  function mergeBoxes(list) { let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index.count; } const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Uint16Array(m); let o = 0, q = 0; for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.index.count; i++) I[q++] = g.index.array[i] + o; o += g.attributes.position.count; g.dispose(); } const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setIndex(new THREE.BufferAttribute(I, 1)); return r; }
  // viraj okları: tek InstancedMesh, oyuncunun çevresindeki 700 m için yeniden dizilir
  const AN = 72, arrowTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; for (const x of [18, 62]) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 24, 14); g.lineTo(x + 54, 64); g.lineTo(x + 24, 114); g.lineTo(x, 114); g.lineTo(x + 30, 64); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  const aMat = new THREE.MeshBasicMaterial({ map: arrowTex }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), Pp = new THREE.Vector3(), CC = new THREE.Color(), fr = {};
  function layoutArrows(s, A) {
    if (!arrows) { arrows = new THREE.InstancedMesh(planeG, aMat, AN); arrows.frustumCulled = false; arrows.setColorAt(0, CC.set(1, 1, 1)); } if (!arrows.parent) scene.add(arrows);
    const { dir } = A, o = track.frame(s); arrows.position.set(o.x, o.y, o.z); let n = 0; const from = Math.floor(s / 16) - dir * 4;
    for (let i = 0; i < 48 && n < AN; i++) { const q = (from + dir * i) * 16; if ((q - A.s0) * dir < 0 || (A.s1 - q) * dir < 0) continue; const k = kAt(q) * dir; if (Math.abs(k) < .0021) continue; // viraj sağa -> dış kenar sol (refüj)
      const right = k > 0, d = right ? track.halfGap(q) + .1 : track.outer(q, dir) + .15; track.frame(q, fr); const x = fr.x + fr.nx * d * dir - o.x, z = fr.z + fr.nz * d * dir - o.z, yaw = Math.atan2(-fr.tx * dir, -fr.tz * dir) + (right ? .55 : -.55); Q.setFromAxisAngle(UP, yaw); S.set(right ? 1.25 : -1.25, 1.25, 1); Pp.set(x, fr.y - o.y + 1.75, z); M.compose(Pp, Q, S); arrows.setMatrixAt(n, M); arrows.userData[n] = i; n++; }
    arrows.count = n; arrows.instanceMatrix.needsUpdate = true; arrowAt = s;
  }
  aMat.side = THREE.DoubleSide;
  const sprM = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(14, 15, 18), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), camS = [0, 1].map(() => { const s = new THREE.Sprite(sprM); s.visible = false; s.userData.t = 0; scene.add(s); return s; });
  return {
    clear() { for (const g of root) { scene.remove(g); g.traverse(o => { if (o.isPoints) o.geometry.dispose(); else if (o.isMesh && o.geometry !== boxG && o.geometry !== planeG && o.geometry !== poolG) o.geometry.dispose(); if (o.userData.own) { o.material.map.dispose(); o.material.dispose(); } }); } root.length = 0; if (arrows?.parent) scene.remove(arrows); course = null; },
    course(A) { course = A; arrowAt = -1e9; const ev = A.ev; gate(A.s0, A.dir, 'start', ev.type === 'drag' ? 'DRAG' : 'BAŞLANGIÇ', ev.name); gate(A.s1, A.dir, 'fin', 'BİTİŞ', ''); if (A.cps.length <= 14) A.cps.forEach((c, i) => { c.g = gate(c.s, A.dir, 'cp', c.name.toLocaleUpperCase('tr'), `${i + 1} / ${A.cps.length + 1}`); }); },
    passed(i) { const g = course?.cps[i]?.g; if (g) g.userData.cur.visible = g.userData.pool.visible = false; }, go() { goT = 0; const g = root[0]; if (g) g.userData.cur.visible = false; }, finishFlash() { const g = root[1]; if (g) g.userData.cur.visible = false; },
    camFlash(c) { const f = track.frame(c.s), d = (track.outer(c.s, c.side) + .6) * c.side, s = camS[0]; s.position.set(f.x + f.nx * d, f.y + 4.6, f.z + f.nz * d); s.scale.setScalar(16); s.visible = true; s.userData.t = .22; },
    flash() { },
    update(dt, A) {
      for (const s of camS) if (s.visible) { s.userData.t -= dt; const t = s.userData.t; s.scale.setScalar(t > .16 || t < .1 && t > .04 ? 18 : .01); if (t <= 0) s.visible = false; }
      if (!A || !course) return; const P = ctx.player, t = ctx.time; flareM.size = .85 + .25 * Math.sin(t * 31) * Math.sin(t * 17.3); for (const g of root) g.visible = Math.abs(g.userData.s - P.s) < 1000;
      // uzun koşuda kapılar yaklaştıkça kurulur
      if (A.cps.length > 14 && (A._g ?? -1) !== A.cp) { A._g = A.cp; for (let i = root.length - 1; i > 1; i--) { const g = root[i]; if (Math.abs(g.userData.s - P.s) > 300 || root.length > 4) { scene.remove(g); g.traverse(o => { if (o.userData.own) { o.material.map.dispose(); o.material.dispose(); } }); root.splice(i, 1); } } const c = A.cps[A.cp]; if (c && !c.g) c.g = gate(c.s, A.dir, 'cp', c.name.toLocaleUpperCase('tr'), `${A.cp + 1} / ${A.cps.length + 1}`); }
      if (Math.abs(P.s - arrowAt) > 48) layoutArrows(P.s, A); if (arrows?.count) { for (let i = 0; i < arrows.count; i++) { const w = .5 + .5 * Math.sin(t * 7 - arrows.userData[i] * .9), k = 1 + w * w * 4.5; arrows.setColorAt(i, CC.setRGB(k, k * .42, k * .05)); } arrows.instanceColor.needsUpdate = true; }
    },
  };
}

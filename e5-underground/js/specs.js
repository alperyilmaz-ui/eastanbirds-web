// 4 kurgusal + 7 gerçek araç. Fizik SI birimleriyle.
// cat: sınıf (CATS), box: şanzıman adı, ref: [0-100 sn, azami km/h] fizikte ölçülen stok değer (garaj çubukları buna oturtulur), shift: vites geçiş süresi (varsa çift kavrama / seri)
export const CARS = [
  { id: 'simsek', cat: 'efsane', name: 'Şimşek 131', cls: 'Klasik sedan', drive: 'RWD', year: 1990, price: 0,
    desc: 'Mahallenin efsanesi. Hafif, arkadan itişli, yan gitmeyi sever.',
    mass: 1020, power: 135, redline: 7000, idle: 900, L: 4.25, W: 1.65, H: 1.40, wheelbase: 2.49, cgH: 0.54, front: 0.53, wheelR: 0.30,
    torque: [[900, 105], [2000, 140], [3500, 165], [4800, 172], [6000, 155], [7000, 125]], gears: [3.75, 2.18, 1.42, 1.05, 0.86], final: 4.1, turbo: 0,
    cd: 0.42, area: 1.95, mu: 0.98, brake: 0.95, steer: 0.60, cyl: 4, sound: 'i4' },
  { id: 'poyraz', cat: 'efsane', name: 'Poyraz GTi', cls: 'Hot hatch', drive: 'FWD', year: 2006, price: 0,
    desc: 'Önden çekiş, yüksek devir. Şerit değiştirirken en kıvrak olan.',
    mass: 1190, power: 220, redline: 8200, idle: 950, L: 4.15, W: 1.77, H: 1.42, wheelbase: 2.57, cgH: 0.50, front: 0.61, wheelR: 0.31,
    torque: [[950, 130], [2500, 180], [4500, 205], [6200, 218], [7500, 205], [8200, 175]], gears: [3.27, 2.13, 1.52, 1.15, 0.92, 0.74], final: 4.6, turbo: 0,
    cd: 0.33, area: 2.10, mu: 1.06, brake: 1.02, steer: 0.62, cyl: 4, sound: 'i4hi' },
  { id: 'kasirga', cat: 'efsane', name: 'Kasırga R4', cls: 'Turbo coupe', drive: 'AWD', year: 2002, price: 0,
    desc: 'Çift turbo, dört çeker. Kalkışta ve ıslakta rakipsiz.',
    mass: 1540, power: 340, redline: 7800, idle: 950, L: 4.60, W: 1.79, H: 1.36, wheelbase: 2.67, cgH: 0.49, front: 0.56, wheelR: 0.33,
    torque: [[950, 180], [2500, 300], [3800, 410], [5200, 420], [6800, 370], [7800, 300]], gears: [3.83, 2.36, 1.69, 1.31, 1.00, 0.79], final: 3.55, turbo: 0.9,
    cd: 0.34, area: 2.15, mu: 1.10, brake: 1.08, steer: 0.58, cyl: 6, sound: 'i6t' },
  { id: 'bozkurt', cat: 'efsane', name: 'Bozkurt V8', cls: 'Amerikan kası', drive: 'RWD', year: 2012, price: 0,
    desc: 'Büyük hacim, büyük tork. Düzlükte canavar, virajda saygı ister.',
    mass: 1690, power: 455, redline: 7000, idle: 750, L: 4.80, W: 1.92, H: 1.39, wheelbase: 2.72, cgH: 0.52, front: 0.54, wheelR: 0.35,
    torque: [[750, 350], [2000, 470], [3500, 540], [4500, 560], [6000, 500], [7000, 400]], gears: [2.97, 2.07, 1.43, 1.00, 0.84, 0.56], final: 3.73, turbo: 0,
    cd: 0.36, area: 2.30, mu: 1.07, brake: 1.05, steer: 0.55, cyl: 8, sound: 'v8' },
  { id: 'kamiq', cat: 'gunluk', name: 'Skoda Kamiq 1.0 TSI', short: 'Kamiq', cls: 'Kompakt SUV', drive: 'FWD', year: 2020, price: 0,
    desc: 'Üç silindirli 1.0 TSI ve DSG. Gündelik hayatın arabası, yüksek oturur, sakin ve öngörülebilir gider.',
    mass: 1262, power: 115, redline: 6200, idle: 800, L: 4.241, W: 1.793, H: 1.553, wheelbase: 2.651, cgH: 0.59, front: 0.60, wheelR: 0.329,
    torque: [[800, 90], [1500, 165], [2000, 200], [3500, 200], [4500, 178], [5500, 147], [6200, 118]], gears: [3.765, 2.273, 1.531, 1.133, 0.840, 0.683, 0.568], final: 4.80, turbo: 0.6,
    cd: 0.34, area: 2.36, mu: 0.93, brake: 1.05, steer: 0.60, cyl: 3, sound: 'i3t', box: '7 ileri DSG', ref: [9.9, 193], shift: 0.20 },
  { id: 'f8', cat: 'super', name: 'Ferrari F8 Tributo', short: 'F8 Tributo', cls: 'Süper spor', drive: 'RWD', year: 2020, price: 0,
    desc: 'Ortada çift turbo V8, arkadan itiş. Burnu çok çabuk döner, gazı nazik ister.',
    mass: 1435, power: 720, redline: 8000, idle: 900, L: 4.611, W: 1.979, H: 1.206, wheelbase: 2.650, cgH: 0.44, front: 0.415, wheelR: 0.340,
    torque: [[900, 330], [2000, 560], [3250, 770], [5500, 750], [7000, 700], [8000, 632]], gears: [3.08, 2.19, 1.63, 1.29, 1.03, 0.84, 0.69], final: 4.30, turbo: 1.0,
    cd: 0.34, area: 2.05, mu: 1.24, brake: 1.22, steer: 0.58, cyl: 8, sound: 'v8flat', box: '7 ileri çift kavrama', ref: [2.9, 341], shift: 0.08 },
  { id: 'mc720', cat: 'super', name: 'McLaren 720S', short: '720S', cls: 'Süper spor', drive: 'RWD', year: 2020, price: 0,
    desc: 'Karbon gövde, çift turbo V8. Sınıfının en hafifi, yüksek hızda yere yapışır.',
    mass: 1419, power: 720, redline: 8200, idle: 850, L: 4.543, W: 1.930, H: 1.196, wheelbase: 2.670, cgH: 0.43, front: 0.42, wheelR: 0.343,
    torque: [[850, 300], [2500, 600], [4000, 720], [5500, 770], [7000, 715], [8200, 610]], gears: [3.98, 2.61, 1.91, 1.48, 1.16, 0.91, 0.69], final: 3.31, turbo: 1.1,
    cd: 0.33, area: 2.02, mu: 1.26, brake: 1.25, steer: 0.58, cyl: 8, sound: 'v8flatM', box: '7 ileri çift kavrama', ref: [2.9, 341], shift: 0.08 },
  { id: 'jesko', cat: 'super', name: 'Koenigsegg Jesko', short: 'Jesko', cls: 'Megacar', drive: 'RWD', year: 2021, price: 0,
    desc: '1280 beygir ve yalnız arka tekerler. Düz yolda sınır yok, ıslakta sağ ayağına sahip çık.',
    mass: 1420, power: 1280, redline: 8500, idle: 900, L: 4.610, W: 2.030, H: 1.210, wheelbase: 2.700, cgH: 0.42, front: 0.44, wheelR: 0.345,
    torque: [[900, 450], [2700, 1000], [4000, 1290], [5100, 1500], [6200, 1420], [7000, 1290], [7800, 1168], [8500, 1040]], gears: [3.9, 2.75, 2.05, 1.58, 1.26, 1.02, 0.84, 0.70, 0.58], final: 2.9, turbo: 1.3,
    cd: 0.32, area: 1.95, mu: 1.32, brake: 1.18, steer: 0.56, cyl: 8, sound: 'v8flatK', box: '9 ileri LST', ref: [2.7, 436], shift: 0.04 },
  { id: 'chiron', cat: 'super', name: 'Bugatti Chiron', short: 'Chiron', cls: 'Hiper GT', drive: 'AWD', year: 2020, price: 0,
    desc: 'Dört turbolu W16, dört çeker, 1500 beygir. Ağır ama kalkışı ve son hızı akıl almaz.',
    mass: 1996, power: 1500, redline: 6700, idle: 750, L: 4.544, W: 2.038, H: 1.212, wheelbase: 2.711, cgH: 0.45, front: 0.43, wheelR: 0.355,
    torque: [[750, 700], [2000, 1600], [4000, 1600], [6000, 1600], [6700, 1560]], gears: [3.25, 2.10, 1.50, 1.15, 0.93, 0.77, 0.63], final: 3.0, turbo: 1.4,
    cd: 0.36, area: 2.07, mu: 1.25, brake: 1.06, steer: 0.54, cyl: 16, sound: 'w16', box: '7 ileri çift kavrama', ref: [2.4, 419], shift: 0.10 },
  { id: 'p911', cat: 'super', name: 'Porsche 911 Turbo S', short: '911 Turbo S', cls: 'Spor GT', drive: 'AWD', year: 2021, price: 0,
    desc: 'Motor arkada, güç dört tekerde. Her havada, her virajda güven veren 650 beygir.',
    mass: 1640, power: 650, redline: 7200, idle: 800, L: 4.535, W: 1.900, H: 1.303, wheelbase: 2.450, cgH: 0.46, front: 0.39, wheelR: 0.342,
    torque: [[800, 330], [2000, 700], [2500, 800], [4000, 800], [5500, 780], [6750, 676], [7200, 610]], gears: [4.89, 3.17, 2.15, 1.56, 1.18, 0.94, 0.76, 0.61], final: 3.02, turbo: 1.1,
    cd: 0.33, area: 2.08, mu: 1.22, brake: 1.07, steer: 0.60, cyl: 6, sound: 'f6t', box: '8 ileri PDK', ref: [2.7, 329], shift: 0.08 },
  { id: 'svj', cat: 'super', name: 'Lamborghini Aventador SVJ', short: 'Aventador SVJ', cls: 'Süper spor', drive: 'AWD', year: 2020, price: 0,
    desc: 'Atmosferik 6.5 V12, 8500 devir. Sert, gürültülü ve dramatik.',
    mass: 1690, power: 770, redline: 8700, idle: 950, L: 4.943, W: 2.098, H: 1.136, wheelbase: 2.700, cgH: 0.42, front: 0.43, wheelR: 0.350,
    torque: [[950, 380], [2500, 540], [4500, 650], [6750, 720], [8500, 636], [8700, 600]], gears: [3.909, 2.438, 1.81, 1.458, 1.185, 0.967, 0.844], final: 3.87, turbo: 0,
    cd: 0.36, area: 2.05, mu: 1.26, brake: 1.25, steer: 0.58, cyl: 12, sound: 'v12', box: '7 ileri ISR', ref: [2.8, 350], shift: 0.07 },
];
/** Garaj ve kariyerde kullanılan araç sınıfları */
export const CATS = [{ id: 'efsane', name: 'Efsaneler' }, { id: 'gunluk', name: 'Gündelik' }, { id: 'super', name: 'Süper sporlar' }];
export const carById = id => CARS.find(c => c.id === id) || CARS[0];
export const PERF = { engine: 'Motor', turbo: 'Turbo', gearbox: 'Şanzıman', tires: 'Lastik', brakes: 'Fren', weight: 'Hafifletme', nitro: 'Nitro', susp: 'Süspansiyon' }; // seviye 0-3
export const PERF_COST = [0, 4000, 11000, 26000];
export function defaultTuning(id) {
  const c = { simsek: ['#c9ced3', '#ff7a18'], poyraz: ['#0b5bd3', '#19e3ff'], kasirga: ['#7d1fd1', '#b43cff'], bozkurt: ['#b80d12', '#ff2b2b'], kamiq: ['#5b626b', null], f8: ['#b80d12', null], mc720: ['#ff5a0a', null], jesko: ['#eef0f2', null], chiron: ['#0b3fd3', null], p911: ['#c9ced3', null], svj: ['#04683a', null] }[id] || ['#888', '#0ff'];
  return { paint: c[0], finish: 'metallic', paint2: '#0a0a0c', vinyl: 0, vinylColor: '#ffffff', rims: 0, rimColor: '#c8ccd2', neon: c[1], neonPulse: false, spoiler: 0, kit: 0, hood: 0, tint: 0.55, headlight: '#eaf2ff',
    plate: { simsek: '34 E5 131', poyraz: '34 GTI 34', kasirga: '34 R4 2002', bozkurt: '34 V8 571', kamiq: '34 KMQ 100', f8: '34 F8 720', mc720: '34 MC 720', jesko: '34 JSK 300', chiron: '34 W16 400', p911: '34 TS 911', svj: '34 SVJ 63' }[id] || '34 E5 34', perf: { engine: 0, turbo: 0, gearbox: 0, tires: 0, brakes: 0, weight: 0, nitro: 1, susp: 0 } };
}
/** Performans parçaları uygulanmış fizik değerleri */
export function tunedSpec(id, tuning) {
  const b = carById(id), p = tuning.perf, s = { ...b };
  s.powerMul = 1 + (p.engine * 0.09 + p.turbo * 0.08) * Math.min(1, 700 / b.power) ** 0.7; s.torque = b.torque.map(([r, t]) => [r, t * s.powerMul]); s.power = Math.round(b.power * s.powerMul);
  s.turbo = Math.min(1.5, b.turbo + p.turbo * 0.25); s.mass = b.mass * (1 - p.weight * 0.045); s.mu = b.mu * (1 + p.tires * 0.045); s.brake = b.brake * (1 + p.brakes * 0.08);
  s.shiftTime = b.shift ? b.shift * (1 - p.gearbox * 0.2) : 0.32 - p.gearbox * 0.075; s.final = b.final * (1 + p.gearbox * 0.01); s.nitroCap = p.nitro; s.nitroPower = 1 + p.nitro * 0.13; s.stiff = 1 + p.susp * 0.25; s.cgH = b.cgH - p.susp * 0.02; return s;
}

// Resimli reklamlar (yol panoları) ve Boğaz Köprüsü girişlerindeki videolu dev ekranlar.
// road.js panoları çizerken pickAd / IMAGE_ADS / drawImageAds kullanır.
import * as THREE from 'three';
/** Dosya adresi: tek dosyalık sürümde gömülü veri, geliştirmede ./assets/ */
export const asset = n => window.__ASSETS__?.[n] || './assets/' + n;
/** zones: yalnız bu s aralıklarında görünür (yoksa yolun geneli) */
export const IMAGE_ADS = [{ file: 'koray.jpg', bg: '#0b1c3a' }, { file: 'kemal.jpg', bg: '#0c0c0e', zone: [70000, 76400] }];
export const inZone = (a, s) => !a.zone || (s >= a.zone[0] && s <= a.zone[1]);
/** Panonun iki yüzü [ön, arka]. nText yazılı reklam + bölgesiz resimler sırayla döner: aynı reklam 1,5 km'den önce tekrar görünmez */
export function pickAd(ci, dir, s, nText) {
  const wide = [], zoned = []; IMAGE_ADS.forEach((a, i) => { if (!a.zone) wide.push(nText + i); else if (inZone(a, s)) zoned.push(nText + i); });
  const N = nText + wide.length, id = k => { k = ((k % N) + N) % N; return k < nText ? k : wide[k - nText]; };
  let f = id(ci * 2 + (dir > 0 ? 0 : 7)), b = id(ci * 2 + (dir > 0 ? 8 : 1)); if (zoned.length) { const z = zoned[Math.abs(ci >> 1) % zoned.length]; if (ci % 2 === 0) f = z; else b = z; } return [f, b];
}
/** Resimleri atlasa çizer; yüklenince dokuyu tazeler. cell(i) -> {x,y,w,h} */
export function drawImageAds(g, texture, cell) { IMAGE_ADS.forEach((a, i) => { const c = cell(i), im = new Image(); g.fillStyle = a.bg; g.fillRect(c.x, c.y, c.w, c.h); im.onload = () => { g.drawImage(im, c.x, c.y, c.w, c.h); texture.needsUpdate = true; }; im.onerror = () => console.warn('reklam yüklenemedi', a.file); im.src = asset(a.file); }); }

const SCREENS = [{ s: 98330, dir: 1 }, { s: 100095, dir: -1, up: 3 }], W = 21, H = 7;
export async function create(ctx) {
  const { track: T, scene, uniforms: U, profile } = ctx, grp = new THREE.Group(); grp.name = 'led'; grp.visible = false; scene.add(grp);
  const poster = new THREE.TextureLoader().load(asset('kartal.jpg')); poster.colorSpace = THREE.SRGBColorSpace; poster.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: poster, toneMapped: false }), dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .6, metalness: .4 });
  const place = SCREENS.map(q => {
    const d = q.dir * (T.outer(q.s, q.dir) + 12.5), o = T.pos(q.s, d, {}), gy = T.ground(q.s, d), cy = Math.max(o.y, gy) + 6 + (q.up || 0) + H / 2, g = new THREE.Group(); g.position.set(o.x, cy, o.z); g.rotation.y = T.heading(q.s, q.dir) + Math.PI + .16;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); scr.position.z = .32; g.add(scr); const box = (w, h, l, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), dark); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
    box(W + .5, H + .5, .6, 0, 0, 0); const pl = cy - H / 2 - gy + 1.5; for (const x of [-6, 6]) box(.6, pl, .6, x, -H / 2 - pl / 2, -.1); g.updateMatrixWorld(true); grp.add(g); return { g, s: q.s, dir: q.dir };
  });
  let vid = null, tex = null, bad = false, playing = false;
  function open() { if (vid || bad) return; vid = document.createElement('video'); vid.muted = vid.loop = vid.playsInline = true; vid.preload = 'auto'; vid.onerror = () => { bad = true; mat.map = poster; mat.needsUpdate = true; }; vid.onplaying = () => { if (!tex) { tex = new THREE.VideoTexture(vid); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; } if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; } };
    const u = asset('kartal.mp4'); if (u.startsWith('data:')) { const b = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); vid.src = URL.createObjectURL(new Blob([a], { type: 'video/mp4' })); } else vid.src = u; }
  return {
    screens: place, get video() { return vid; },
    update() {
      const v = ctx.player; let near = 1e9; if (v) for (const p of place) { const q = Math.abs(p.s - v.s); if (q < near) near = q; p.g.visible = q < 1500; } grp.visible = near < 1500; if (!grp.visible && !playing) return;
      const day = U.uDay?.value || 0; mat.color.setScalar(1.35 + day * .35); // gündüz de okunur kalsın
      const want = near < 700 && profile.settings.videoAds !== false && ctx.mode === 'drive' && !bad;
      if (want && !playing) { open(); playing = true; vid.play().catch(() => { playing = false; bad = true; }); } else if (!want && playing) { playing = false; vid.pause(); if (profile.settings.videoAds === false) { mat.map = poster; mat.needsUpdate = true; } }
    },
  };
}

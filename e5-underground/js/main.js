import * as THREE from 'three';
import { Track } from './track.js';
import { CARS, tunedSpec } from './specs.js';
import { Emitter, Input, loadProfile, damp, clamp } from './core.js';
const Q = new URLSearchParams(location.search), boot = document.getElementById('boot'), bootT = document.getElementById('boot-t'), bootB = document.getElementById('boot-b');
const step = (t, f) => { if (bootT) bootT.textContent = t; if (bootB) bootB.style.width = Math.round(f * 100) + '%'; return new Promise(r => setTimeout(r, 0)); };
const NAMES = ['fx', 'cars', 'physics', 'road', 'city', 'landmarks', 'traffic', 'race', 'audio', 'ui'];
async function start() {
  await step('Harita verisi okunuyor', .05);
  try { await Promise.race([Promise.all(['italic 800 20px "Saira Condensed"', '800 20px "Saira Condensed"', '700 20px "Saira Condensed"', '600 20px Saira'].map(f => document.fonts.load(f, 'ŞşİıĞğ₺A'))), new Promise(r => setTimeout(r, 4000))]); } catch { }
  const world = window.__WORLD__ || await (await fetch('./data/world.json')).json();
  const track = new Track(world), profile = loadProfile();
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', canvas: document.getElementById('gl') });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 6000); camera.layers.enable(1); scene.add(camera);
  const ctx = window.__game = {
    THREE, scene, camera, renderer, track, world, profile, events: new Emitter(), input: new Input(), mods: {}, streamers: [], bodies: [], time: 0, viewScale: 1, quality: 2,
    mode: 'menu', // 'menu' | 'garage' | 'drive' | 'pause' | 'results'
    uniforms: { uTime: { value: 0 }, uWet: { value: 0.75 }, uRain: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uReflTex: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uFogColor: { value: new THREE.Color(0x0b0d18) }, uFogDensity: { value: 0.00085 } },
    player: null, dir: 1, camMode: profile.settings.camera, dt: 0,
  };
  ctx.scene.fog = new THREE.FogExp2(ctx.uniforms.uFogColor.value, ctx.uniforms.uFogDensity.value);
  ctx.setQuality = q => { ctx.quality = q; ctx.viewScale = [0.6, 0.8, 1, 1.15][q]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [0.7, 0.85, 1.25, 2][q])); resize(); ctx.events.emit('quality', q); };
  const resize = () => { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); ctx.mods.fx?.resize?.(w, h); };
  addEventListener('resize', resize);
  for (let i = 0; i < NAMES.length; i++) {
    const n = NAMES[i]; await step({ fx: 'Görüntü işleme', cars: 'Araçlar hazırlanıyor', physics: 'Fizik', road: 'E-5 asfaltlanıyor', city: 'İstanbul kuruluyor', landmarks: 'Simge yapılar', traffic: 'Trafik salınıyor', race: 'Yarışlar', audio: 'Ses', ui: 'Arayüz' }[n], .15 + .7 * i / NAMES.length);
    if ((Q.get('skip') || '').split(',').includes(n)) continue;
    try { ctx.mods[n] = await (await import('./' + n + '.js')).create(ctx); } catch (e) { console.error('MODULE ' + n + ' FAILED', e); }
  }
  ctx.setQuality({ dusuk: 0, orta: 1, yuksek: 2, ultra: 3 }[Q.get('q') || profile.settings.quality] ?? 2);
  /** Oyuncu aracını (yeniden) oluşturur */
  ctx.spawnPlayer = (s, dir = 1, lane = 1, speed = 0) => {
    const old = ctx.player; if (old?.model) { scene.remove(old.model.group); old.model.dispose?.(); }
    const id = profile.car, tun = profile.tuning[id], v = ctx.mods.physics.createVehicle(tunedSpec(id, tun), { isPlayer: true });
    v.id = id; v.model = ctx.mods.cars.buildCar(id, tun, { player: true }); scene.add(v.model.group); ctx.player = v; ctx.dir = dir; ctx.placePlayer(s, dir, lane, speed); return v;
  };
  ctx.placePlayer = (s, dir = 1, lane = 1, speed = 0) => { const v = ctx.player; ctx.dir = dir; v.place(clamp(s, 60, track.length - 60), track.laneD(s, dir, Math.min(lane, track.laneCount(s, dir) - 1)), dir, speed); camInit = true; for (const st of ctx.streamers) st.update(v.s, dir, true); ctx.events.emit('teleport', { s, dir }); };
  /** Serbest sürüş başlat */
  ctx.startFree = (s, dir = 1) => { ctx.spawnPlayer(s, dir, 1, 14); ctx.mods.race?.stop?.(); ctx.setMode('drive'); ctx.events.emit('freeroam', { s, dir }); };
  ctx.setMode = m => { const o = ctx.mode; ctx.mode = m; document.body.classList.toggle('menu-open', m !== 'drive'); ctx.events.emit('mode', { from: o, to: m }); };
  // ---- kamera
  let camInit = true; const cp = new THREE.Vector3(), cl = new THREE.Vector3(), tmp = new THREE.Vector3(), fr = {}; let fov = 62, yawL = 0, shake = 0;
  ctx.events.on('crash', e => { if (profile.settings.shake) shake = Math.min(1, shake + (e.force || 0) / 14); });
  function updateCamera(dt) {
    const v = ctx.player; if (!v) return; const kmh = v.speed * 3.6, back = ctx.input.k.has('KeyB'); let vy = v.yaw; if (v.speed > 4) { let b = Math.atan2(v.vx, v.vz) - v.yaw; b = Math.atan2(Math.sin(b), Math.cos(b)); vy += clamp(b, -.7, .7) * .45; }
    if (camInit) yawL = vy; let dy = vy - yawL; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yawL += dy * (1 - Math.exp(-7.5 * dt)); const y = back ? yawL + Math.PI : yawL, sx = Math.sin(y), cz = Math.cos(y), m = ctx.camMode % 4;
    const D = [5.4, 7.6, 0, 0][m] + (m < 2 ? Math.min(1.1, kmh / 260) + (v.nitroOn ? .35 : 0) : 0), Ht = [1.75, 2.5, .98, 1.12][m];
    if (m < 2) { tmp.set(v.x - sx * D, v.y + Ht, v.z - cz * D); cl.set(v.x + sx * 5, v.y + .85, v.z + cz * 5); }
    else { const f = m === 2 ? (back ? 1.5 : 1.75) : .1; tmp.set(v.x + sx * f, v.y + Ht, v.z + cz * f); cl.set(v.x + sx * 30, v.y + Ht - .5 + Math.sin(-(v.pitchRoad || 0)) * 30 * (back ? -1 : 1), v.z + cz * 30); }
    if (camInit || m >= 2) cp.copy(tmp); else { cp.x = tmp.x; cp.z = tmp.z; cp.y = damp(cp.y, tmp.y, 14, dt); } camInit = false;
    shake = Math.max(0, shake - dt * 2.4); const a = (shake * shake * .28 + clamp((kmh - 150) / 260, 0, 1) * .012 + (v.nitroOn ? .012 : 0)) * (profile.settings.shake ? 1 : 0), t = ctx.time * 37; camera.position.set(cp.x + Math.sin(t * 1.3) * a, cp.y + Math.sin(t * 1.7 + 1) * a, cp.z + Math.cos(t * 1.1) * a);
    if (m < 2) { const p = track.project(camera.position.x, camera.position.z, v.s, fr); camera.position.y = Math.max(camera.position.y, p.y + .6); }
    camera.lookAt(cl); camera.rotateZ(-(v.roll || 0) * .25); fov = damp(fov, [58, 60, 68, 66][m] + clamp(kmh / 300, 0, 1) * 17 + clamp((kmh - 300) / 150, 0, 1) * 5 + (v.nitroOn ? 8 : 0), 4, dt); if (Math.abs(camera.fov - fov) > .02) { camera.fov = fov; camera.updateProjectionMatrix(); } if (v.model) v.model.group.visible = m < 2;
  }
  // ---- döngü: sabit adım fizik (120 Hz)
  let last = performance.now(), acc = 0; const H = 1 / 120; ctx.stats = { fps: 60 };
  function frame(now) {
    requestAnimationFrame(frame); let dt = Math.min(.1, (now - last) / 1000); last = now; if (dt <= 0) return; ctx.stats.fps += (1 / dt - ctx.stats.fps) * .05; tick(dt);
  }
  function tick(dt, render = true) {
    ctx.dt = dt; ctx.time += dt; const M = ctx.mods, I = ctx.input;
    if (ctx.mode === 'drive' && ctx.player) {
      const v = ctx.player; let c = I.read(dt, v.speed); if (ctx.autopilot) c = ctx.autopilot(v, c); if (M.race?.filterControls) c = M.race.filterControls(c) || c;
      M.traffic?.update?.(dt); M.race?.update?.(dt); acc += dt; let n = 0; while (acc >= H && n++ < 14) { v.step(H, c); c.shiftUp = c.shiftDown = false; acc -= H; } if (n >= 14) acc = 0;
      v.syncModel(dt); ctx.dir = Math.cos(v.yaw - track.heading(v.s, 1)) >= 0 ? 1 : -1; for (const st of ctx.streamers) st.update(v.s, ctx.dir);
      if (I.hit('KeyC')) { ctx.camMode = (ctx.camMode + 1) % 4; profile.settings.camera = ctx.camMode; }
      if (I.hit('KeyR') && !M.race?.lockReset?.()) { const L = v.d >= 0 ? 1 : -1; ctx.placePlayer(v.s, L, 1, 8); ctx.events.emit('reset', {}); }
      if (I.hit('KeyT') && !M.race?.active) { ctx.placePlayer(v.s, v.d >= 0 ? -1 : 1, 1, Math.min(v.speed, 14)); ctx.events.emit('uturn', {}); }
      updateCamera(dt); profile.stats.km += v.speed * dt / 1000; profile.stats.topSpeed = Math.max(profile.stats.topSpeed, v.speed * 3.6);
    }
    const U = ctx.uniforms; U.uTime.value = ctx.time; U.uCamPos.value.copy(camera.position);
    for (const n of ['road', 'city', 'landmarks', 'cars', 'audio', 'ui', 'fx']) { try { M[n]?.update?.(dt, ctx.time); } catch (e) { if (!M[n]._err) { M[n]._err = 1; console.error('UPDATE ' + n, e); } } }
    if (render) { if (M.fx?.render) M.fx.render(dt); else renderer.render(scene, camera); } I.endFrame();
  }
  ctx.tick = tick; // testler için: ctx.tick(1/60)
  await step('Hazır', 1); boot?.remove(); resize();
  if (Q.has('s')) { if (Q.get('car')) profile.car = Q.get('car'); ctx.startFree(+Q.get('s'), +(Q.get('dir') || 1)); if (Q.has('cam')) ctx.camMode = +Q.get('cam'); }
  else ctx.events.emit('ready', {});
  if (Q.has('auto')) { const tgt = +(Q.get('auto') || 120) / 3.6; ctx.autopilot = (v, c) => { const dir = v.d >= 0 ? 1 : -1, look = 10 + v.speed * .7, s2 = clamp(v.s + dir * look, 0, track.length), p = track.pos(s2, track.laneD(s2, dir, +(Q.get('lane') || 1))); let a = Math.atan2(p.x - v.x, p.z - v.z) - v.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); return { ...c, steer: clamp(-a * 3, -1, 1), throttle: v.speed < tgt ? 1 : 0, brake: v.speed > tgt + 3 ? .5 : 0, hand: false, nitro: Q.has('nitro') }; }; }
  window.__ready = true; requestAnimationFrame(frame);
}
start().catch(e => { console.error('BOOT', e); if (bootT) bootT.textContent = 'Başlatılamadı: ' + e.message; });

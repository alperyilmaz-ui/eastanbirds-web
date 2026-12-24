// Trafik filosu altyapısı: malzeme, örnek nitelikleri, ayrıntı seviyeleri. Modeller fleet-cars.js, fleet-buses.js, fleet-trucks.js içinde.
import * as THREE from 'three';
import { tools } from './cars.js';
/* Işık/özel türleri (mat.kind) */
export const K = { NONE: 0, HEAD: 1, TAIL: 2, SIGL: 3, SIGR: 4, INTERIOR: 5, LED: 6, ROOF: 7, PLATE: 8, DRL: 9, MARKER: 10 };
/** Gün ışığı değişkenleri: traffic.js ctx.uniforms'a bağlar (setFleetUniforms), bağlanmazsa gece kabul edilir */
export const FU = { uLamps: { value: 1 }, uDay: { value: 0 } };
export function setFleetUniforms(U) { if (U?.uLamps) FU.uLamps = U.uLamps; if (U?.uDay) FU.uDay = U.uDay; }
const WHITE = [.004, .004]; // atlasın sol-alt köşesi düz beyaz kalmalı
/** Model toplayıcı. mat: {c:[r,g,b] doğrusal renk, paint:0..1 (örnek rengiyle çarpım), rough, metal, kind, uv:true -> g.uv atlası kullanır} */
export class FleetBag {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.b = []; this.w = []; this.i = []; this.wheel = null; this.bend = null; }
  /** g: {p,n,uv,i} (cars.js tools biçimi). M: Matrix4|null. both: x ekseninde aynala (iki taraf) */
  add(mat, g, M = null, both = false) {
    const v = new THREE.Vector3(), nm = M && new THREE.Matrix3().getNormalMatrix(M), c = mat.c || [1, 1, 1];
    for (let s = 0; s < (both ? 2 : 1); s++) {
      const base = this.p.length / 3, sx = s ? -1 : 1, flip = !!(M && M.determinant() < 0) !== !!s;
      for (let k = 0; k < g.p.length; k += 3) {
        v.set(g.p[k], g.p[k + 1], g.p[k + 2]); if (M) v.applyMatrix4(M); const x = v.x * sx, y = v.y, z = v.z; this.p.push(x, y, z);
        v.set(g.n[k], g.n[k + 1], g.n[k + 2]); if (M) v.applyMatrix3(nm).normalize(); this.n.push(v.x * sx, v.y, v.z);
        const q = k / 3 * 2; if (mat.uv) this.u.push(g.uv[q], g.uv[q + 1]); else this.u.push(WHITE[0], WHITE[1]);
        if (mat.vc && g.c) this.c.push(c[0] * g.c[k], c[1] * g.c[k + 1], c[2] * g.c[k + 2]); else this.c.push(c[0], c[1], c[2]);
        this.m.push(mat.paint || 0, mat.rough ?? .5, mat.metal || 0, mat.kind || 0); this.b.push(this.bend ? this.bend(z, x, y) : 0);
        if (this.wheel) this.w.push(this.wheel[0], this.wheel[1], 1); else this.w.push(0, 0, 0);
      }
      for (let k = 0; k < g.i.length; k += 3) { const a = g.i[k] + base, b = g.i[k + 1] + base, d = g.i[k + 2] + base; if (flip) this.i.push(a, d, b); else this.i.push(a, b, d); }
    }
  }
  /** fn içindeki parçalar (y,z) dingili etrafında döner */
  spin(y, z, fn) { this.wheel = [y, z]; fn(); this.wheel = null; }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F('position', this.p, 3); F('normal', this.n, 3); F('uv', this.u, 2); F('color', this.c, 3); F('aM', this.m, 4); F('aB', this.b, 1); F('aW', this.w, 3); g.setIndex(this.i); g.computeBoundingSphere(); g.userData.shared = true; return g;
  }
}
// aLamp = (fren 0/1, far düzeyi 0..1 (selektörde 2), sol sinyal, sağ sinyal): park/iç/marker ışıkları da far düzeyini izler
const VDEF = `uniform float uLamps,uDay; attribute vec4 aM; attribute float aB; attribute vec3 aW; attribute vec4 aLamp; attribute vec4 aFx; varying vec2 vRM; varying vec3 vEm; varying float vKind;
vec3 fRot(vec3 v){ if(aW.z>.5){ float c=cos(aFx.x), s=sin(aFx.x); v=vec3(v.x, v.y*c-v.z*s, v.y*s+v.z*c); } return v; }
vec3 fBend(vec3 v){ if(aB!=0.){ float a=aB*aFx.y*.5, c=cos(a), s=sin(a); v=vec3(v.x*c+v.z*s, v.y, v.z*c-v.x*s); } return v; }`;
function patchVertex(s) {
  s.uniforms.uLamps = FU.uLamps; s.uniforms.uDay = FU.uDay;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VDEF)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = fBend(fRot(objectNormal));')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 o=vec3(0.,aW.xy); transformed = fBend(fRot(transformed-o*aW.z)+o*aW.z); }');
}
/** Tek opak malzeme. opt: {map, ledRows, ledH, plateRows, plateH}: LED ve plaka UV'leri 0. satıra göre verilir, örnek tohumu satır seçer (aşağı doğru, v azalır) */
export function solidMaterial(opt = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: opt.map || null, envMapIntensity: 1 }), f = v => (+v || 0).toFixed(5); m.userData.shared = true;
  m.onBeforeCompile = s => {
    patchVertex(s); s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `vColor = color;
#ifdef USE_INSTANCING_COLOR
 vColor = color*mix(vec3(1.), instanceColor.xyz, aM.x);
#endif
 vRM=aM.yz; float k=floor(aM.w+.5); vKind=k; vEm=vec3(0.);
 float lit=min(aLamp.y,1.);
 if(k==1.) vEm=vec3(4.6,4.8,5.2)*aLamp.y*mix(1.,.6,uDay); else if(k==2.) vEm=vec3(1.0,.02,.015)*(lit+aLamp.x*mix(4.2,3.4,uDay)); else if(k==3.) vEm=vec3(3.8,1.15,.05)*aLamp.z; else if(k==4.) vEm=vec3(3.8,1.15,.05)*aLamp.w;
 else if(k==5.) vEm=vec3(.62,.57,.46)*lit*mix(1.,.35,uDay); else if(k==6.) vEm=vec3(3.4,1.45,.18); else if(k==7.) vEm=vec3(2.2,1.6,.42)*lit*mix(1.,.5,uDay); else if(k==8.) vEm=vec3(.10)*lit; else if(k==9.) vEm=vec3(2.6,2.8,3.2)*mix(1.,.55,uDay); else if(k==10.) vEm=vec3(1.8,.75,.08)*lit;
#ifdef USE_MAP
 if(k==6.) vMapUv.y -= floor(fract(aFx.z)*${f(opt.ledRows || 1)})*${f(opt.ledH)};
 if(k==8.) vMapUv.y -= floor(fract(aFx.z*7.31)*${f(opt.plateRows || 1)})*${f(opt.plateH)};
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; varying vec3 vEm; varying float vKind;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', `{ vec3 e=vEm;
#ifdef USE_MAP
 e*=sampledDiffuseColor.rgb;
#endif
 totalEmissiveRadiance += e; }`);
  };
  m.customProgramCacheKey = () => 'fleet-s' + [opt.ledRows, opt.ledH, opt.plateRows, opt.plateH, !!opt.map].join(); return m;
}
let glassM = null;
/** Saydam cam: vertex rengi = cam tonu, aM.y pürüz; aM.x (paint) = opaklık (0 -> .42) */
export function glassMaterial() {
  if (glassM) return glassM; const m = glassM = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: .06, metalness: .1, envMapIntensity: 1.5 }); m.userData.shared = true;
  m.onBeforeCompile = s => { patchVertex(s); s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color; vRM = aM.xy; vEm = vec3(0.); vKind = 0.;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; varying vec3 vEm; varying float vKind;')
    .replace('#include <opaque_fragment>', `float gA = vRM.x>0. ? vRM.x : .42; float gS = clamp(max(max(reflectedLight.directSpecular.r+reflectedLight.indirectSpecular.r, reflectedLight.directSpecular.g+reflectedLight.indirectSpecular.g), reflectedLight.directSpecular.b+reflectedLight.indirectSpecular.b),0.,1.); diffuseColor.a = clamp(gA+gS*.8,0.,1.);\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'fleet-g'; return m;
}
let FLEET = null;
/** [{type,name,hl,hw,h,mass,weight,R(teker yarıçapı),colors,lampsLocal:{head,tail}, hero:{solid,glass}, mid, material}] */
export async function buildFleet() {
  if (FLEET) return FLEET; const kit = { THREE, K, FleetBag, solidMaterial, glassMaterial, ...tools }, out = [];
  for (const load of [() => import('./fleet-cars.js'), () => import('./fleet-buses.js'), () => import('./fleet-vans.js'), () => import('./fleet-trucks.js'), () => import('./fleet-coach.js')]) { try { out.push(...await (await load()).build(kit)); } catch (e) { if (!/Failed to fetch|404/.test(e.message)) console.error('fleet', e); } }
  return FLEET = out;
}

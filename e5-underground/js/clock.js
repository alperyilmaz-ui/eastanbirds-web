// Oyun saati ve gün ışığı. Diğer modüller yalnız buradaki uniform'ları ve ctx.clock'u okur.
// ctx.clock = { h:0..24, day:0..1 (gündüz), dusk:0..1 (alçak güneş), lamps:0..1 (sokak lambası/pencere/tabela), text:'19:24', phase:'gece'|'safak'|'gunduz'|'aksam' }
// ctx.uniforms: uDay, uDusk, uLamps, uSunDir (dünya, güneşe doğru birim), uSunCol (doğrusal HDR), uSkyCol (gökten gelen dolgu, doğrusal)
// ctx.uniforms.uE5 / uE5S: bütün gündüz verisi tek dizide + güneş gölgesi haritası. GLSL karşılığı DAYGL (aşağıda); three'nin ışıklı malzemelerine otomatik eklenir.
import * as THREE from 'three';
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const FIXED = { gunduz: 13, gunbatimi: 18.9, gece: 23 }, HOURS_PER_SEC = 1 / 60; // 1 gerçek dakika = 1 oyun saati
export const RISE = 6.2, SET = 19.6;
/** Güneş yüksekliğine (sinüs) göre anahtar renkler: güneş, tepe, ufuk, güneş yönündeki ufuk, gökten dolgu, yerden dolgu */
const KEYS = [
  [-.25, [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
  [-.12, [0, 0, 0], [.006, .012, .035], [.045, .034, .055], [.16, .055, .035], [.03, .035, .06], [.02, .018, .02]],
  [-.03, [0, 0, 0], [.022, .045, .12], [.13, .10, .16], [.70, .24, .09], [.14, .15, .24], [.07, .06, .06]],
  [.04, [2.6, .85, .20], [.045, .090, .25], [.36, .22, .28], [1.7, .62, .16], [.42, .36, .52], [.22, .14, .10]],
  [.14, [4.9, 2.10, .70], [.058, .120, .42], [.56, .31, .43], [1.7, .72, .24], [.68, .62, .98], [.50, .30, .18]],
  [.35, [4.8, 3.6, 2.45], [.045, .135, .38], [.36, .42, .50], [.77, .68, .54], [1.20, 1.24, 1.40], [1.12, .89, .62]],
  [.70, [4.95, 4.45, 3.7], [.035, .120, .37], [.32, .44, .57], [.47, .53, .60], [1.48, 1.56, 1.68], [1.50, 1.24, .93]]];
/* uE5 düzeni: 0-2 gölge uzayı eksenleri (xyz, kayma) · 3 köken.xyz, gölge gücü · 4 güneş yönü, gündüz ortam ağırlığı · 5 gece ortam ağırlığı, day, lamps, dusk
   6 tepe rengi, gece göğü ağırlığı · 7 ufuk rengi, bulut · 8 güneş tarafı ufku, - · 9 güneş rengi, yağmur · 10 gök dolgusu, - · 11 yer dolgusu, - · 12 yakın/uzak oranı, doku adımı, yumuşaklık, tünel */
export const DAYGL = /* glsl */`
#ifndef E5D
#define E5D
uniform vec4 uE5[13];uniform highp sampler2DShadow uE5S;
#define e5Day uE5[5].y
#define e5Lamp uE5[5].z
#define e5LampT max(uE5[5].z,uE5[12].w)
#define e5Dusk uE5[5].w
#define e5Sun uE5[4].xyz
#define e5SunC uE5[9].rgb
#define e5SkyE uE5[10].rgb
#define e5GndE uE5[11].rgb
/** gökyüzü ışınımı (bulutsuz, güneş diski hariç) */
vec3 e5sky(vec3 d){float y=max(d.y,0.),mu=max(dot(d,e5Sun),0.);vec2 a=d.xz/max(length(d.xz),1e-4),b=e5Sun.xz/max(length(e5Sun.xz),1e-4);float az=.5+.5*dot(a,b);
 vec3 hz=mix(uE5[7].rgb,uE5[8].rgb,az*az*(.35+.65*az));vec3 c=mix(uE5[6].rgb,hz,exp(-y*(4.2-1.4*e5Dusk)));c=mix(c,hz,.35*exp(-y*14.));
 float gl=.010*pow(mu,5.)+.035*pow(mu,28.)+.10*pow(mu,220.);return c+e5SunC*gl*(1.-.85*uE5[9].w);}
/** yöne bağlı sis rengi (geceleri fc aynen döner) */
vec3 e5fogC(vec3 fc,vec3 d){if(uE5[6].w>=1.)return fc;return max(fc-uE5[7].rgb*.7-uE5[8].rgb*.3,0.)+e5sky(normalize(vec3(d.x,length(d.xz)*.035,d.z)));}
/** yansıma yönünden ışınım: ufkun altı yer rengi */
vec3 e5env(vec3 d){return mix(e5GndE*.12,e5sky(d),smoothstep(-.10,.03,d.y));}
/** yayınık gök+yer dolgusu (ışınım/pi) */
vec3 e5amb(float ny){return mix(e5GndE,e5SkyE,.5+.5*ny)*.3183;}
/** güneş görünürlüğü. rel: kameraya göre dünya konumu, N: dünya normali */
float e5sh(vec3 rel,vec3 N){float k=uE5[3].w;if(k<=0.)return 1.;float nl=dot(N,e5Sun);if(nl<=-.2)return 1.-k;vec3 p=rel+(cameraPosition-uE5[3].xyz);
 vec3 c=vec3(dot(p,uE5[0].xyz)+uE5[0].w,dot(p,uE5[1].xyz)+uE5[1].w,dot(p,uE5[2].xyz)+uE5[2].w);float R=uE5[12].x,ts=uE5[12].y;vec2 q=c.xy-.5;float m=max(abs(q.x),abs(q.y))*2.;if(m>=1.||c.z>=1.)return 1.;
 float sl=sqrt(clamp(1.-nl*nl,0.,1.)),near=step(max(abs(q.x-uE5[10].w),abs(q.y-uE5[11].w))*2.*R,.94);float off=(near>.5?.030:.030*R)*(.6+1.5*sl);p+=N*off;c=vec3(dot(p,uE5[0].xyz)+uE5[0].w,dot(p,uE5[1].xyz)+uE5[1].w,dot(p,uE5[2].xyz)+uE5[2].w-.00005);
 vec2 uv=c.xy-.5;float sp;if(near>.5){uv=(uv-vec2(uE5[10].w,uE5[11].w))*R+.5;uv.x=.5+uv.x*.5;sp=uE5[12].z;}else{uv+=.5;uv.x*=.5;sp=1.1;}
 float r=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,s=0.;vec2 e=vec2(ts*.5,ts)*sp;
 for(int i=0;i<6;i++){float a=r+float(i)*2.399963,l=sqrt((float(i)+.5)/6.);s+=textureLod(uE5S,vec3(uv+vec2(cos(a),sin(a))*l*e*1.6,c.z),0.);}
 s/=6.;s=mix(s,1.,smoothstep(.82,1.,m));return 1.-k*(1.-s);}
#endif
`;
/** three'nin ışıklı malzemelerine güneş gölgesi ve gündüz ortam yansıması ekler (bir kez, malzemeler derlenmeden önce) */
function patchThree(U) {
  const C = THREE.ShaderChunk, rep = (k, a, b) => { if (!C[k].includes(a)) { console.error('gün ışığı yaması: ' + k); return; } C[k] = C[k].replace(a, () => b); };
  C.lights_pars_begin = DAYGL + C.lights_pars_begin; C.envmap_physical_pars_fragment = DAYGL + C.envmap_physical_pars_fragment;
  rep('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n		if(uE5[3].w>0.)directLight.color*=e5sh((vec4(geometryPosition,0.)*viewMatrix).xyz,(vec4(geometryNormal,0.)*viewMatrix).xyz);');
  rep('envmap_physical_pars_fragment', 'return PI * envMapColor.rgb * envMapIntensity;', 'return PI * envMapColor.rgb * envMapIntensity * uE5[5].x;');
  rep('envmap_physical_pars_fragment', 'return envMapColor.rgb * envMapIntensity;', 'vec3 e5r = envMapColor.rgb * uE5[5].x; if(uE5[4].w>0.) e5r += textureCubeUV( uEnvDay, reflectVec, roughness ).rgb * uE5[4].w; return e5r * envMapIntensity;');
  C.envmap_physical_pars_fragment = 'uniform sampler2D uEnvDay;\n' + C.envmap_physical_pars_fragment;
  rep('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogV;'); rep('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogV = mvPosition.xyz;');
  rep('fog_pars_fragment', 'varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogV;'); C.fog_pars_fragment = DAYGL + C.fog_pars_fragment; rep('fog_fragment', 'mix( gl_FragColor.rgb, fogColor, fogFactor )', 'mix( gl_FragColor.rgb, e5fogC( fogColor, ( vec4( vFogV, 0. ) * viewMatrix ).xyz ), fogFactor )');
  THREE.UniformsLib.fog.uE5 = U.uE5; for (const n in THREE.ShaderLib) if (THREE.ShaderLib[n].uniforms.fogColor) THREE.ShaderLib[n].uniforms.uE5 = U.uE5;
  for (const n of ['standard', 'physical', 'lambert', 'phong', 'toon']) Object.assign(THREE.ShaderLib[n].uniforms, { uE5: U.uE5, uE5S: U.uE5S, uEnvDay: U.uEnvDay });
}
export async function create(ctx) {
  const U = ctx.uniforms, S = ctx.profile.settings, Q = new URLSearchParams(location.search).get('saat'), E = new Float32Array(13 * 4);
  Object.assign(U, { uDay: { value: 0 }, uDusk: { value: 0 }, uLamps: { value: 1 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0, 0, 0) }, uSkyCol: { value: new THREE.Color(0, 0, 0) }, uE5: { value: E }, uE5S: { value: null }, uEnvDay: { value: null } });
  E[5 * 4] = 1; E[5 * 4 + 2] = 1; E[6 * 4 + 3] = 1; E[7 * 4 + 3] = .5; E[12 * 4] = 6; E[12 * 4 + 1] = 1 / 2048; E[12 * 4 + 2] = 1.6;
  const c = ctx.clock = { h: 23, day: 0, dusk: 0, lamps: 1, text: '23:00', phase: 'gece', fixed: false, el: -1, light: 0, head: 1, rain: 0, version: 0 };
  const sun = [0, 0, 0], tmp = [0, 0, 0]; let last = -1;
  function key(el, k, out) { let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1], t = Math.min(1, Math.max(0, (el - a[0]) / (b[0] - a[0]))); for (let j = 0; j < 3; j++) out[j] = a[k][j] + (b[k][j] - a[k][j]) * t; return out; }
  function apply() {
    const h = c.h, a = (h - RISE) / (SET - RISE) * Math.PI, el = Math.sin(a) * .98; // güneş yükselimi; gece eksi
    c.el = el; c.day = smooth(-.03, .3, el); c.dusk = smooth(-.16, .02, el) * (1 - smooth(.12, .42, el)); c.lamps = 1 - smooth(-.02, .26, el); c.light = smooth(-.25, -.035, el);
    const az = Math.cos(a), y = Math.max(el, .035), z = .72, n = Math.hypot(az, y, z); U.uSunDir.value.set(az / n, y / n, z / n); // doğudan (+x) doğar, güneyden (+z) geçer, batıda batar
    const rn = c.rain, sl = 1 - .9 * rn, gr = (o, k = .8) => { const m = (o[0] * .3 + o[1] * .5 + o[2] * .2); for (let i = 0; i < 3; i++) o[i] += (m * [.95, 1, 1.06][i] - o[i]) * rn * k; return o; }; key(el, 1, sun); for (let i = 0; i < 3; i++) sun[i] *= sl; U.uSunCol.value.setRGB(sun[0], sun[1], sun[2]); gr(key(el, 5, tmp)); U.uSkyCol.value.setRGB(tmp[0], tmp[1], tmp[2]); U.uDay.value = c.day; U.uDusk.value = c.dusk; U.uLamps.value = c.lamps;
    E[16] = az / n; E[17] = y / n; E[18] = z / n; E[20] = c.lamps; E[21] = c.day; E[22] = c.lamps; E[23] = c.dusk; for (let q = 0; q < 6; q++) { key(el, [2, 3, 4, 1, 5, 6][q], tmp); if (q === 3) for (let i = 0; i < 3; i++) tmp[i] *= sl; else { gr(tmp, .9); const dk = 1 - .24 * rn * c.day; for (let i = 0; i < 3; i++) tmp[i] *= dk; } if (q === 0) for (let i = 0; i < 3; i++) tmp[i] += rn * E[28 + i] * .55; const o = (6 + q) * 4; E[o] = tmp[0]; E[o + 1] = tmp[1]; E[o + 2] = tmp[2]; } E[27] = 1 - smooth(-.16, .05, el);
    c.version++; c.phase = c.day > .6 ? 'gunduz' : c.day > .02 || c.dusk > .1 ? (h < 12 ? 'safak' : 'aksam') : 'gece'; const m = Math.floor(h * 60); if (m !== last) { last = m; c.text = String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  }
  const pick = () => { const m = S.time; c.fixed = Q != null || m !== 'akan'; if (Q != null) c.h = +Q || 0; else if (m !== 'akan') c.h = FIXED[m] ?? 23; else c.h = S.clockH ?? 18.5; apply(); };
  patchThree(U); pick(); ctx.events.on('settings', e => { if (e.key === 'time') pick(); });
  let sv = 0;
  return { /** yağmur göğü griye çeker (fx çağırır) */ rain(r) { if (Math.abs(r - c.rain) > .01 || (r === 0 && c.rain)) { c.rain = r; apply(); } }, set(h) { c.h = ((h % 24) + 24) % 24; apply(); }, update(dt) { if (c.fixed || ctx.mode !== 'drive') return; c.h = (c.h + dt * HOURS_PER_SEC) % 24; S.clockH = c.h; apply(); if ((sv += dt) > 30) { sv = 0; ctx.profile.save(); } } };
}

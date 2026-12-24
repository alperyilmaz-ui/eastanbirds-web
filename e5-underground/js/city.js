// İstanbul: arazi, deniz/göl, 25 bin gerçek bina, camiler, bitki örtüsü, akaryakıt istasyonları, ufuk ışıkları ve gökyüzü.
// Tek bir ortak gölgelendirici bütün yapıları çizer; ışıklar pişirilmiştir (bake), sahneye ışık eklenmez.
import * as THREE from 'three';
import { ChunkStreamer, rng, clamp, lerp } from './core.js';
import { DAYGL } from './clock.js';

// ---------------------------------------------------------------- yüzey türleri (gölgelendirici ile ortak)
const M = { APT: 0, APT2: 1, HOUSE: 2, IND: 3, OFFICE: 4, RETAIL: 5, PUBLIC: 7, ROOF: 9, TILE: 10, PLAIN: 11, WHITE: 12, HUE: 13, STONE: 14, LEAD: 15, METAL: 16, GREEN: 17, SHOP: 18, BALC: 19, RED: 20, TANK: 21, SOLAR: 22 };
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const h2 = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- birleştirilmiş geometri yazıcısı
class Builder {
  constructor(cap = 60000) { this.p = new Float32Array(cap * 3); this.n = new Int8Array(cap * 4); this.f = new Float32Array(cap * 4); this.b = new Uint8Array(cap * 4); this.i = new Uint32Array(cap * 2); this.cap = cap; this.reset(); }
  reset() { this.nv = 0; this.ni = 0; return this; }
  get full() { return this.nv > this.cap - 900 || this.ni > this.cap * 2 - 3000; }
  v(x, y, z, nx, ny, nz, u, v, L, H, type, seed, lamp, flag) {
    const k = this.nv++, a = k * 3, c = k * 4; this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.n[c] = nx * 127; this.n[c + 1] = ny * 127; this.n[c + 2] = nz * 127;
    this.f[c] = u; this.f[c + 1] = v; this.f[c + 2] = L; this.f[c + 3] = H; this.b[c] = type; this.b[c + 1] = seed; this.b[c + 2] = lamp; this.b[c + 3] = flag; return k;
  }
  tri(a, b, c) { this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c; }
  /** a->b kenarı; dış normal (ez,-ex). Taban y0, tavan y1, zemin kotu g (v = y-g) */
  wall(ax, az, bx, bz, y0, y1, g, H, type, seed, la, lb, flag = 0) {
    const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez); if (L < .05) return; const nx = ez / L, nz = -ex / L;
    const a = this.v(ax, y0, az, nx, 0, nz, 0, y0 - g, L, H, type, seed, la, flag), b = this.v(bx, y0, bz, nx, 0, nz, L, y0 - g, L, H, type, seed, lb, flag), c = this.v(bx, y1, bz, nx, 0, nz, L, y1 - g, L, H, type, seed, lb, flag), d = this.v(ax, y1, az, nx, 0, nz, 0, y1 - g, L, H, type, seed, la, flag);
    this.tri(a, c, b); this.tri(a, d, c);
  }
  /** Yönlü kutu: (tx,tz) uzun eksen; faces: alt yüz isteğe bağlı */
  box(cx, y0, cz, hx, h, hz, tx, tz, type, seed, lamp, g = y0, bottom = false, flag = 0) {
    const ax = tx * hx, az = tz * hx, bx = -tz * hz, bz = tx * hz, X = [cx - ax - bx, cx + ax - bx, cx + ax + bx, cx - ax + bx], Z = [cz - az - bz, cz + az - bz, cz + az + bz, cz - az + bz], y1 = y0 + h;
    for (let k = 0; k < 4; k++) { const j = (k + 1) & 3; this.wall(X[k], Z[k], X[j], Z[j], y0, y1, g, h, type, seed, lamp, lamp, flag); }
    const q = (y, ny) => { const o = this.nv; for (let k = 0; k < 4; k++) this.v(X[k], y, Z[k], 0, ny, 0, k === 1 || k === 2 ? hx * 2 : 0, y - g, hx * 2, h, type, seed, lamp, flag); if (ny > 0) { this.tri(o, o + 2, o + 1); this.tri(o, o + 3, o + 2); } else { this.tri(o, o + 1, o + 2); this.tri(o, o + 2, o + 3); } };
    q(y1, 1); if (bottom) q(y0, -1);
  }
  cyl(cx, y0, cz, r0, r1, h, seg, type, seed, lamp, g = y0, H = h) {
    const o = this.nv, sl = (r0 - r1) / Math.max(h, .01); for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 1 / Math.hypot(1, sl); this.v(cx + c * r0, y0, cz + s * r0, c * q, sl * q, s * q, a * r0, y0 - g, 6.283 * r0, H, type, seed, lamp, 0); this.v(cx + c * r1, y0 + h, cz + s * r1, c * q, sl * q, s * q, a * r0, y0 + h - g, 6.283 * r0, H, type, seed, lamp, 0); }
    for (let k = 0; k < seg; k++) { const a = o + k * 2; this.tri(a, a + 1, a + 2); this.tri(a + 1, a + 3, a + 2); }
  }
  dome(cx, y0, cz, r, hy, seg, rings, type, seed, lamp, g = y0) {
    const o = this.nv, w = seg + 1; for (let j = 0; j <= rings; j++) { const p = j / rings * Math.PI / 2, cp = Math.cos(p), sp = Math.sin(p); for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.v(cx + c * r * cp, y0 + sp * hy, cz + s * r * cp, c * cp, sp, s * cp, a * 3, y0 + sp * hy - g, 19, hy, type, seed, lamp, 0); } }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const a = o + j * w + k; this.tri(a, a + w, a + 1); if (j < rings - 1) this.tri(a + 1, a + w, a + w + 1); }
  }
  finish() {
    const g = new THREE.BufferGeometry(), n = this.nv; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, n * 4), 4, true)); g.setAttribute('aF', new THREE.BufferAttribute(this.f.slice(0, n * 4), 4)); g.setAttribute('aB', new THREE.BufferAttribute(this.b.slice(0, n * 4), 4));
    g.setIndex(new THREE.BufferAttribute(n < 65535 ? Uint16Array.from(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni), 1)); g.computeBoundingSphere(); return g;
  }
}
class SignBuilder {
  constructor(cap = 6000) { this.p = new Float32Array(cap * 3); this.u = new Float32Array(cap * 2); this.r = new Uint16Array(cap * 4); this.c = new Uint8Array(cap * 4); this.g = new Uint8Array(cap * 4); this.cap = cap; this.reset(); }
  reset() { this.n = 0; return this; }
  /** Merkez c, sağ yön (rx,rz), genişlik w, yükseklik h. fg/bg: [r,g,b], style 0 ışıklı kutu, 1 neon/kanal harf, 2 reklam panosu; th: yazının panel içindeki yüksekliği */
  add(slot, cx, cy, cz, rx, rz, w, h, fg, bg, style, th = .7, up = null) {
    if (this.n > this.cap - 4) return; const tw = Math.min(w * .94, h * th * slot.asp), hh = tw / slot.asp, U = w / tw / 2, V = h / hh / 2, ux = up ? up[0] : 0, uy = up ? up[1] : 1, uz = up ? up[2] : 0;
    for (let k = 0; k < 4; k++) { const a = k === 1 || k === 2 ? 1 : -1, b = k > 1 ? 1 : -1, n = this.n++; this.p[n * 3] = cx + rx * a * w / 2 + ux * b * h / 2; this.p[n * 3 + 1] = cy + uy * b * h / 2 + (up ? up[3] * a * w / 2 : 0); this.p[n * 3 + 2] = cz + rz * a * w / 2 + uz * b * h / 2; this.u[n * 2] = .5 + a * U; this.u[n * 2 + 1] = .5 + b * V; this.r.set(slot.r, n * 4); this.c[n * 4] = fg[0]; this.c[n * 4 + 1] = fg[1]; this.c[n * 4 + 2] = fg[2]; this.c[n * 4 + 3] = style; this.g[n * 4] = bg[0]; this.g[n * 4 + 1] = bg[1]; this.g[n * 4 + 2] = bg[2]; this.g[n * 4 + 3] = n >> 2 & 255; }
  }
  finish() {
    const n = this.n; if (!n) return null; const g = new THREE.BufferGeometry(), I = new Uint16Array(n / 4 * 6); for (let q = 0; q < n / 4; q++) { const a = q * 4; I.set([a, a + 1, a + 2, a, a + 2, a + 3], q * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('aU', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2)); g.setAttribute('aR', new THREE.BufferAttribute(this.r.slice(0, n * 4), 4)); g.setAttribute('aC', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4)); g.setAttribute('aG', new THREE.BufferAttribute(this.g.slice(0, n * 4), 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
  }
}

// ---------------------------------------------------------------- ortak GLSL
const GL = DAYGL + /* glsl */`
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float bx(float x,float a,float b,float w){return clamp((x-a)/w+.5,0.,1.)-clamp((x-b)/w+.5,0.,1.);}
`;
const FOGF = /* glsl */`
#ifdef USE_FOG
 float fd=fogDensity*vFogDepth; float fq=fd*fd; gl_FragColor.rgb=mix(max(gl_FragColor.rgb-gEm,0.),e5fogC(fogColor,(vec4(vFogV,0.)*viewMatrix).xyz),1.-exp(-fq))+gEm*exp(-fq*.32);
#endif`;
const FACADE = /* glsl */`
vec3 gEm=vec3(0.);float gGl=0.,gCur=0.;
const vec3 PAL[10]=vec3[10](vec3(.52,.47,.38),vec3(.55,.52,.46),vec3(.50,.36,.29),vec3(.56,.49,.31),vec3(.40,.41,.42),vec3(.60,.59,.56),vec3(.38,.44,.37),vec3(.45,.27,.20),vec3(.36,.40,.46),vec3(.52,.42,.36));
vec3 hue(float h){return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);}
vec3 lampCol(float h){return h<.55?vec3(1.,.66,.34):h<.8?vec3(1.,.84,.62):h<.95?vec3(.74,.88,1.):vec3(.45,.6,1.);}
// oda içi: yalancı derinlik (interior mapping)
vec3 room(vec2 p,vec2 sz,vec3 r,float h,vec3 lc){
  float D=3.6;vec3 a=vec3(r.x>0.?(sz.x-p.x)/max(r.x,1e-3):p.x/max(-r.x,1e-3),r.y>0.?(sz.y-p.y)/max(r.y,1e-3):p.y/max(-r.y,1e-3),D/max(r.z,1e-3));
  float t=min(a.x,min(a.y,a.z));vec3 q=vec3(p,0.)+r*t;float fall=1./(1.+.16*dot(q-vec3(sz.x*.5,sz.y*.85,1.8),q-vec3(sz.x*.5,sz.y*.85,1.8)));
  vec3 c=a.z<=t+1e-4?mix(vec3(.62,.55,.45),vec3(.42,.46,.5),h)*(1.-.55*bx(q.x/sz.x,.15+.3*h,.45+.3*h,.03)*bx(q.y/sz.y,0.,.62,.03)):a.y<=t+1e-4?(r.y>0.?vec3(.95)+3.*smoothstep(.55,.2,length(q.xz-vec2(sz.x*.5,1.8))):vec3(.22,.15,.1)):vec3(.55,.5,.43);
  return c*lc*fall*1.25;}
void shade(vec3 V,out vec3 alb,out vec3 bake){
  int T=int(vB.x+.5);float S=vB.y,FL=vB.w,u=vF.x,v=vF.y,L=vF.z,H=vF.w;vec3 N=normalize(vN),tv=vec3(-N.z,0.,N.x);
  vec3 paint=PAL[int(mod(S*7.+floor(S/10.),10.))]*(.8+.35*h1(vec2(S,3.)));alb=paint;vec3 em=vec3(0.);
  float dirt=vn(vec2(u*.35+S,v*.12))*.5+vn(vec2(u*1.7+S,v*.25))*.3;float dist=length(V);vec3 VD=V/dist;
  bool shop=mod(FL,2.)>.5;float occ=1.;
  if(T<=7&&N.y<.5){
    bool off=T==4,ind=T==3,ret=T==5;
    float gf=shop||ret?4.1:off?4.4:3.1,fh=off?3.7:ret?5.:ind?6.:3.,top=ind?0.:off?1.2:.95,nf=max(1.,floor((H-gf-top)/fh+.5));fh=max(1.6,(H-gf-top)/nf);
    float bw=off?1.55:ind?6.:ret?6.:(3.+1.1*h1(vec2(S,9.))),nc=max(1.,floor(L/bw+.5));bw=L/nc;
    float X=u/bw,Y=(v-gf)/fh,cx=floor(X),cy=floor(Y),fx=X-cx,fy=Y-cy,wx=max(fwidth(X),1e-4),wy=max(fwidth(v)/fh,1e-4);
    float far=smoothstep(.38,.95,max(wx,wy)),body=step(gf,v)*step(v,H-top);
    float hb=h1(vec2(S,floor(L*3.))),hc=h1(vec2(cx+S*3.1,cy*7.+S));
    vec3 r=vec3(dot(VD,tv),VD.y,max(-dot(VD,N),.02));
    alb*=.84-.28*dirt;
    if(off){ // cam giydirme cephe
      float st=h1(vec2(S,1.));vec3 fr=mix(vec3(.05,.06,.07),vec3(.17,.175,.18),step(.55,st));
      float sp=bx(fy,st<.5?.24:.36,.97,wy),mu=bx(fx,.05,.95,wx);float g=sp*mu*body;
      float grp=floor(cx/3.),fl=h1(vec2(cy,S+5.)),lit=step(1.-(fl>.8?.86:fl<.3?.07:.34),h1(vec2(grp+S,cy*3.)));
      vec3 lc=mix(vec3(.80,.92,1.),vec3(1.,.86,.66),step(.62,h1(vec2(S+cy,2.))));
      vec3 R=reflect(VD,N);vec3 sky=mix(vec3(.05,.042,.045),vec3(.006,.009,.02),clamp(R.y*1.4,0.,1.));float fres=.06+.6*pow(1.-r.z,4.);
      vec3 e=vec3(0.);if(lit>0.&&far<1.){e=room(vec2((mod(cx,3.)+fx)*bw,fy*fh),vec2(bw*3.,fh),r,hc,lc)*.8;}
      {float kl=exp2(ceil(log2(max(max(wx,wy)*2.2,1.))));float sp=h1(floor(vec2(X*.5,Y)/kl)+S);e=mix(e,lc*(.12*mix(lit,.33,far)+1.1*step(.72,sp)*fract(sp*53.)*(.4+fl)),far);}float gm=mix(g,.62*body,far);
      em+=gm*(e*(1.-fres)+sky*fres);alb=mix(fr,vec3(.015,.02,.028),gm);gGl=gm;
      if(v<gf){float lb=bx(v,.2,3.6,fwidth(v))*bx(fract(u/3.1),.03,.97,fwidth(u)/3.1);em+=lb*vec3(1.,.88,.68)*.34*(.5+.5*h1(vec2(floor(u/9.3),S)))*(.6+.4*v/3.6);alb=mix(vec3(.26,.25,.24),vec3(.02),lb);gGl=lb;}
      float led=step(.72,h1(vec2(S,21.)));em+=led*bx(v,H-1.,H-.6,fwidth(v))*mix(vec3(.2,.5,1.4),vec3(1.4,1.1,.7),step(.5,h1(vec2(S,22.))));
    }else if(ind){
      alb=mix(vec3(.30,.32,.34),paint*.8,.45)*(.82+.18*mix(sin(u*21.),0.,smoothstep(.1,.5,fwidth(u)*3.)))*(1.-.35*dirt);
      float hs=bx(v,H-2.4,H-1.3,fwidth(v))*bx(fx,.08,.92,wx);float lit=step(.6,h1(vec2(S,floor(cx/2.))));alb=mix(alb,vec3(.03),hs);gGl=hs*.6;em+=hs*lit*vec3(.75,.9,1.)*.55;
      float dr=step(.62,h1(vec2(cx,S+9.)))*bx(fx,.2,.8,wx)*bx(v,0.,4.2,fwidth(v));alb=mix(alb,vec3(.22,.23,.25)*(.8+.2*sin(v*25.)*(1.-far)),dr);em+=vec3(1.,.8,.5)*.5*bx(fx,.42,.58,wx)*bx(v,4.7,5.,fwidth(v))*step(.5,h1(vec2(cx,S)));
    }else if(ret){
      alb=mix(vec3(.45,.46,.48),paint,.3)*(1.-.12*bx(fract(u/2.4),.0,.02,fwidth(u)/2.4)-.12*bx(fract(v/1.2),.0,.03,fwidth(v)/1.2));
      float g=bx(v,.3,3.7,fwidth(v))*bx(fx,.03,.97,wx);vec3 lc=mix(vec3(1.,.9,.74),vec3(.85,.94,1.),h1(vec2(cx,S)));em+=g*mix(room(vec2(fx*bw,v),vec2(bw,4.),r,hc,lc)*1.5,lc*.6,far);alb*=1.-g;gGl=g;
      vec3 ac=hue(h1(vec2(S,31.)))*.8+.2;em+=ac*1.3*bx(v,H-.75,H-.45,fwidth(v));em+=ac*.14*exp(-abs(v-H+.6)*.7)+ac*.10*exp(-abs(v-4.2));
      float pn=step(.6,h1(vec2(floor(cx/2.),S+cy)))*bx(fract(X/2.),.06,.94,wx)*bx(v,5.,H-2.,fwidth(v))*step(9.,H);em+=pn*hue(h1(vec2(floor(cx/2.),S)))*.10;
    }else{ // konut / okul
      bool pub=T==7;float colH=h1(vec2(cx*1.7+S,S*.37)),balc=pub||T==2?0.:step(.58,colH);float blind=step(hb,.26)*step(L,17.)*(shop?0.:1.);
      float W0=pub?.12:mix(.24,.12,h1(vec2(S,4.))),y0=balc>.5?.03:.33,y1=.83;
      float win=bx(fx,W0,1.-W0,wx)*bx(fy,y0,y1,wy)*body;win*=1.-blind*step(.22,colH);
      float pl=pub?.16:.30+.16*h1(vec2(S,6.));float lit=step(1.-pl,hc);float hr=h1(vec2(cx*5.+S,cy+77.));vec3 lc=lampCol(hr)*(.45+.8*h1(vec2(hr*91.,S)));
      // kat silmeleri, renk bantları
      float bandS=step(.5,h1(vec2(S,12.)));float bd=bx(fy,-.01,.07,wy)+bx(fy,.96,1.1,wy);alb*=1.+.22*bd*body*bandS*(1.-far);vec3 p2=PAL[int(mod(S*3.+5.,10.))];if(h1(vec2(S,15.))>.62)alb=mix(alb,p2*.75,bx(fx,-.1,.12,wx)*body*.9);
      vec3 e=vec3(0.);
      if(far<1.&&win>0.){vec2 wp=vec2((fx-W0)/(1.-2.*W0),(fy-y0)/(y1-y0));float fr=bx(wp.x,.05,.95,wx*1.5)*bx(wp.y,.05,.95,wy*1.7)*(1.-bx(wp.x,.475,.525,wx*1.5));
        if(lit>.5){float cu=h1(vec2(hr*37.,cx));e=cu<.5?lc*(.42+.1*sin(wp.x*46.+cu*20.)*(1.-smoothstep(.02,.08,wx)))*mix(1.,.72,wp.y)*(cu<.18?step(wp.y*.99,1.)*smoothstep(0.,.03,abs(wp.x-.5)-.18*cu*4.)*.8+.2:1.):room(vec2(fx*bw,fy*fh),vec2(bw,fh),r,hc,lc);}
        else{vec3 R=reflect(VD,N);e=mix(vec3(.030,.026,.028),vec3(.004,.006,.013),clamp(R.y*2.,0.,1.))*(.35+pow(1.-r.z,3.));}
        e*=fr;alb=mix(alb,mix(vec3(.46),vec3(.02),fr),win);gGl=win*fr*(1.-far);gCur=step(.42,hr)*smoothstep(.02,.0,abs(wp.x-.5)-.18-.4*hr);}
      {float kl=exp2(ceil(log2(max(max(wx,wy)*2.2,1.))));vec2 gc=floor(vec2(X,Y)/kl);float sp=h1(gc+S*1.7);e=mix(e*win,mix(lc,lampCol(fract(sp*17.)),.7)*pl*(.16+2.6*step(.80,sp)*fract(sp*53.))*body*(1.-blind*.8),far);}alb=mix(alb,alb*mix(.78,.72,e5Lamp),far*body);gGl=max(gGl,far*body*.16*(1.-blind));em+=e;
      // balkon: çıkma gölgesi ve korkuluk
      if(balc>.5){float bz=bx(fx,.04,.96,wx)*body;float par=bx(fy,.0,.33,wy);float gl=step(.55,h1(vec2(S,8.)));alb=mix(alb,mix(paint*1.05,vec3(.12,.14,.15),gl),par*bz*(1.-far));gGl*=1.-par*bz*(1.-far)*(1.-.5*gl);em*=1.-par*bz*(1.-far)*(gl>.5?.55:1.);occ*=1.-.35*bz*bx(fy,.78,1.,wy)*(1.-far);}
      // klima
      else if(far<.9&&hc<.0+.34*h1(vec2(S,17.))&&!pub){float ax=(fx-.72)*bw,ay=(fy-.17)*fh;float b=bx(ax,-.42,.42,wx*bw)*bx(ay,-.3,.3,wy*fh)*body;float c=smoothstep(.24,.2,length(vec2(ax+.1,ay)));alb=mix(alb,mix(vec3(.62),vec3(.1),c*.7),b*(1.-far));}
      alb*=1.-.3*bx(v,-2.,.7,.05);
      if(shop&&v<gf){ // dükkân katı
        float sb=max(1.,floor(L/4.8+.5)),sx=u/L*sb,si=floor(sx),sf=sx-si,sw=max(fwidth(sx),1e-4),hs=h1(vec2(si+S*1.3,S)),pw=L/sb;float gl=bx(sf,.05,.95,sw)*bx(v,.35,3.05,fwidth(v));
        alb=vec3(.12)*(1.-gl)+gl*.02;gGl=gl;
        if(hs<.36){alb=mix(alb,vec3(.34,.35,.37)*(.75+.25*sin(v*38.)*(1.-smoothstep(.03,.12,fwidth(v)))),gl);gGl=0.;}
        else{vec3 lc=mix(mix(vec3(1.,.85,.62),vec3(.88,.96,1.),step(.62,hs)),hue(hs*7.),.12);vec3 e=room(vec2(sf*pw,v),vec2(pw,3.3),r,hs,lc)*2.6;float sh=bx(fract(v/.55),.0,.12,fwidth(v)/.55)*step(v,1.9)*(1.-far);e*=1.-.5*sh;e*=1.-.9*bx(abs(sf-.5),.0,.012,sw);em+=gl*e;}
        em+=bx(sf,.03,.97,sw)*bx(v,3.15,3.95,fwidth(v))*(hs<.36?.12:.5)*mix(vec3(.55,.06,.05),hue(floor(hs*41.)/7.)*.55+.05,.6);
      }}
    if(v>H-.22)alb=mix(alb,vec3(.36),.5);
    em*=ret?1.4:off?2.:2.5;
  }else if(T==9){alb=vec3(.115,.11,.105)*(.75+.5*vn(vec2(u,v)*.6+S));}
  else if(T==10){float r=mix(.5,fract(v*3.2),1.-smoothstep(.1,.5,fwidth(v)*3.2)),q=mix(.5,abs(sin(u*11.)),1.-smoothstep(.1,.5,fwidth(u)*3.5));alb=mix(vec3(.30,.105,.055),vec3(.20,.075,.045),vn(vec2(u,v)*1.3+S))*(.55+.35*r+.25*q);}
  else if(T==11)alb=vec3(.30,.29,.28)*(1.-.3*dirt);
  else if(T==12){alb=vec3(.7);em=vec3(1.,.97,.9)*(1.15+.2*sin(S));if(N.y<-.5)em*=1.+3.*step(.72,fract(u*.25))*1.;}
  else if(T==13){vec3 c=hue(S/255.);alb=c*.4;em=(c*.92+.05)*1.0;}
  else if(T==14){alb=vec3(.50,.46,.39)*(1.-.35*dirt)*(.92+.08*bx(fract(v/.5),.04,1.,fwidth(v)/.5));float up=exp(-max(v,0.)/(H*.55+3.));em=alb*vec3(1.,.78,.47)*(.10+.62*up);if(FL>1.5&&N.y<.5){float n=max(1.,floor(L/3.2+.5)),X=u/L*n,f=fract(X)-.5,wx=fwidth(X);float yy=v/H;float a=smoothstep(.2+wx,.2-wx,abs(f)+max(0.,yy-.62)*1.6)*bx(yy,.28,.8,fwidth(yy));em=mix(em,vec3(1.,.70,.36)*.85*(.7+.3*sin(f*40.)*(1.-smoothstep(.02,.1,wx))),a);}}
  else if(T==15){alb=vec3(.27,.30,.32)*(.8+.2*mix(1.,step(.12,fract(u*2.)),1.-smoothstep(.1,.5,fwidth(u)*2.)));em=alb*mix(vec3(.30,.36,.34),vec3(.09,.12,.16),clamp(N.y,0.,1.));}
  else if(T==16)alb=vec3(.13,.135,.14);
  else if(T==17){alb=vec3(.05,.3,.1);em=vec3(.12,2.6,.75);}
  else if(T==18){float X=u/2.2;float g=bx(fract(X),.03,.97,fwidth(X))*bx(v,.25,3.,fwidth(v));alb=vec3(.4);em=N.y<.5?g*room(vec2(fract(X)*2.2,v),vec2(2.2,3.2),vec3(dot(VD,tv),VD.y,max(-dot(VD,N),.02)),h1(vec2(floor(X),S)),vec3(.95,.97,1.))*1.7:vec3(0.);}
  else if(T==19){float gl=step(.55,h1(vec2(S,8.)));alb=mix(paint*1.02,vec3(.10,.12,.13),gl*step(v,H-.12)*step(.16,v))*(1.-.2*dirt);}
  else if(T==20){alb=vec3(.4,.02,.02);em=vec3(3.,.1,.06);}
  else if(T==21)alb=vec3(.55,.57,.6);
  else if(T==22)alb=vec3(.02,.03,.07);
  // pişirilmiş ışık: E-5 lambaları + sokak aydınlatması + şehir parıltısı
  float vv=max(v,0.);float lm=vLamp*exp(-pow(max(vv-7.,0.)/13.,2.));float st=.55+.45*vn(vec2(u*.07+S,S));float street=N.y>.5?.07:.55*st*exp(-vv/7.)+.05;if(N.y>.5)lm*=.5;
  bake=alb*occ*(vec3(1.,.74,.44)*(lm*.95+street)+vec3(.075,.066,.072)*(1.+.3*N.y))*e5Lamp;
  if(e5Lamp<1.){float dk=1.-e5Lamp;em*=e5Lamp+.05*dk;if(T==9)alb*=1.+1.2*dk;if(T==10)alb*=1.+.35*dk;if(T==17)alb=mix(alb,vec3(.10,.22,.13),dk);
   if(gGl>0.){vec3 R=reflect(VD,N);R.xz+=(h1(floor(vec2(u*.45,v*.33))+S)-.5)*.10;R.y+=(h1(floor(vec2(u*.45,v*.33))+S+3.)-.5)*.06;float cw=clamp(-dot(VD,N),0.,1.),F=.07+.80*pow(1.-cw,4.);if(T==4)F=.22+.7*pow(1.-cw,4.);
    vec3 rf=e5env(normalize(R));float city=smoothstep(.16,-.02,R.y-.10*h1(vec2(floor(R.x*14.),floor(R.z*14.))));rf=mix(rf,e5GndE*.10+e5SkyE*.03,city*.75);
    alb=mix(alb,mix(alb,vec3(.42,.40,.36),gCur*.75),gGl*dk);alb*=1.-F*gGl*dk;em+=gGl*dk*F*rf;}
   occ=mix(1.,occ,.8);float ao=N.y>.5?1.:mix(.62,1.,smoothstep(-1.,7.,v));alb*=mix(1.,occ*ao,dk);}
  gEm=em;
}`;

/** Yapılar için ortak malzeme (binalar, camiler, istasyonlar, uzak kuleler) */
function buildingMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF;attribute vec4 aB;varying vec4 vF;flat varying vec4 vB;varying float vLamp;varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aF;vB=aB;vLamp=aB.z/255.;vN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vF;flat varying vec4 vB;varying float vLamp;varying vec3 vN;\n' + GL + FACADE)
      .replace('#include <color_fragment>', 'vec3 cAlb,cBake;shade((vec4(-vViewPosition,0.)*viewMatrix).xyz,cAlb,cBake);diffuseColor.rgb=cAlb;totalEmissiveRadiance+=cBake+gEm;').replace('#include <fog_fragment>', FOGF);
  }; m.customProgramCacheKey = () => 'e5city'; return m;
}

// ---------------------------------------------------------------- tabela atlası
const SHOPS = ['ECZANE', 'KEBAP', 'OTO YIKAMA', 'LASTİK', 'MARKET', 'TEKEL', 'ÇİĞ KÖFTE', 'OTEL', 'DÖNER', 'BERBER', 'KUAFÖR', 'BÜFE', 'PİDE & LAHMACUN', 'KASAP', 'MANAV', 'FIRIN', 'UNLU MAMULLER', 'BÖREKÇİ', 'ÇAY OCAĞI', 'KIRAATHANE', 'EMLAK', 'NALBUR', 'ELEKTRİK', 'TESİSAT', 'OTO TAMİR', 'OTO ELEKTRİK', 'ROT BALANS', 'EGZOZ', 'YEDEK PARÇA', 'OTO GALERİ', 'RENT A CAR', 'MOBİLYA', 'HALI SAHA', 'BEYAZ EŞYA', 'TELEKOM', 'KIRTASİYE', 'OPTİK', 'KUYUMCU', 'DÜĞÜN SALONU', 'PLAYSTATION CAFE', 'İNTERNET CAFE', 'KURU TEMİZLEME', 'TERZİ', 'ÇİÇEKÇİ', 'PETSHOP', 'KOKOREÇ', 'MİDYE DOLMA', 'TANTUNİ', 'BALIK EKMEK', 'İŞKEMBE', 'KÜNEFE', 'BAKLAVA', 'DONDURMA', 'KURUYEMİŞ', 'SÜRÜCÜ KURSU', 'DİŞ KLİNİĞİ', 'VETERİNER', 'SPOR SALONU', 'BİLARDO', 'ÇORBACI 7/24', 'NAKLİYAT', 'ÇİLİNGİR', 'KARGO', 'AKÜ', 'OTO CAM', 'EKSPERTİZ'];
const EXTRA = ['95 OKTAN 54,20', 'MOTORİN 55,87', 'LPG 28,95', 'AÇIK', '24 SAAT', 'SEVELİM SEVİLELİM', 'HASTANE', 'OTOPARK', 'AVM'];
const up = s => s.toLocaleUpperCase('tr-TR');
function makeAtlas(names, aniso) {
  const W = 4096, RH = 64, all = [...new Set([...SHOPS, ...EXTRA, ...names])], slots = new Map(), probe = document.createElement('canvas').getContext('2d');
  const font = 'bold 46px "Arial Narrow","Roboto Condensed",Arial,sans-serif'; probe.font = font; let x = 0, row = 0; const place = [];
  for (const t of all) { const w = Math.min(720, Math.ceil(probe.measureText(t).width) + 20); if (x + w > W) { x = 0; row++; } if ((row + 1) * RH > 4096) break; place.push([t, x, row, w]); x += w; }
  const H = THREE.MathUtils.ceilPowerOfTwo((row + 1) * RH), data = new Uint8Array(W * H), strip = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = strip; const g = cv.getContext('2d', { willReadFrequently: true });
  for (let y0 = 0; y0 < H; y0 += strip) {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, strip); g.fillStyle = '#fff'; g.font = font; g.textBaseline = 'middle'; g.textAlign = 'center';
    for (const [t, px, r, w] of place) if (r * RH >= y0 && r * RH < y0 + strip) g.fillText(t, px + w / 2, r * RH - y0 + 34, w - 16);
    const d = g.getImageData(0, 0, W, Math.min(strip, H - y0)).data; for (let i = 0, n = W * Math.min(strip, H - y0); i < n; i++) data[y0 * W + i] = d[i * 4];
  }
  for (const [t, px, r, w] of place) slots.set(t, { r: [px, r * RH, w, RH], asp: w / RH });
  const tex = new THREE.DataTexture(data, W, H, THREE.RedFormat); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = aniso; tex.needsUpdate = true; tex.userData = { W, H }; return { tex, slots };
}
function signMaterial(tex) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tA: { value: tex }, uE5: THREE.UniformsLib.fog.uE5, uS: { value: new THREE.Vector2(1 / tex.userData.W, 1 / tex.userData.H) }, uTime: { value: 0 } },
    vertexShader: `attribute vec2 aU;attribute vec4 aR,aC,aG;varying vec2 vU;flat varying vec4 vR,vC,vG;\n#include <fog_pars_vertex>\nvoid main(){vU=aU;vR=aR;vC=aC;vG=aG;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform sampler2D tA;uniform vec2 uS;uniform float uTime;varying vec2 vU;flat varying vec4 vR,vC,vG;\n#include <fog_pars_fragment>\n` + GL + `
    void main(){vec2 q=clamp(vU,0.,1.);vec2 uv=(vR.xy+vec2(q.x,1.-q.y)*vR.zw)*uS;vec2 g=vec2(vU.x,-vU.y)*vR.zw*uS;vec2 dx=dFdx(g),dy=dFdy(g);float in1=step(abs(vU.x-.5),.5)*step(abs(vU.y-.5),.5);
      float m=textureGrad(tA,uv,dx,dy).r*in1;m=smoothstep(.28,.72,m);float gl=textureGrad(tA,uv,dx+vec2(12.*uS.x,0.),dy+vec2(0.,12.*uS.y)).r*in1;
      vec3 fg=pow(vC.rgb/255.,vec3(2.2)),bg=pow(vG.rgb/255.,vec3(2.2));float st=vC.a,k=vG.a;vec3 e;float a=1.;
      float fl=(h1(vec2(k,1.))>.93)?(.45+.55*step(.35,h1(vec2(floor(uTime*11.),k)))):1.;
      if(st<.5){e=mix(bg*1.7+.015,fg*2.6,m)*fl;}
      else if(st<1.5){e=(fg*3.4*m+fg*gl*.55)*fl;a=clamp(m+gl*.5,0.,1.);e/=max(a,.02);}
      else{vec2 c=vU-.5;float w=smoothstep(-.6,.6,c.y+.35*sin(c.x*2.3+k));e=mix(bg*.35,bg*1.05,w);float d=abs(c.y-.34*sin(c.x*3.+k*.7)-.9);e+=fg*.25*smoothstep(.22,.2,d);e=mix(e,fg*1.15,m);e*=.95+.35*exp(-(c.y+1.6)*(c.y+1.6));}
      float dk=1.-e5Lamp;if(dk>0.){vec3 pa=st<.5?mix(bg,fg,m):st<1.5?mix(fg*.75,vec3(dot(fg,vec3(.33)))*.6,.15):mix(bg*.9,fg,m);pa=pa*.72+.02;vec3 dl=e5SunC*.3183*.55+e5amb(.2);float a2=st<.5?1.:st<1.5?m:1.;e=e*(e5Lamp+.12*dk)*mix(1.,step(.01,a2),dk)+pa*dl*dk;a=mix(a,a2,dk);}gl_FragColor=vec4(e,a);
      #ifdef USE_FOG
      float fd=fogDensity*vFogDepth;float fk=exp(-fd*fd*mix(1.,.4,e5Lamp));gl_FragColor.rgb=gl_FragColor.rgb*fk+(dk>0.?e5fogC(fogColor,(vec4(vFogV,0.)*viewMatrix).xyz)*(1.-fk)*dk:vec3(0.));
      #endif
    }` });
}

// ---------------------------------------------------------------- arazi
const LCOL = [[.115, .110, .105], [.03, .035, .035], [.020, .028, .015], [.036, .047, .024], [.030, .046, .022], [.074, .064, .036], [.120, .115, .108], [.045, .051, .028], [.125, .120, .115], [.105, .100, .092]];
function terrainMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT;attribute vec2 aK;varying vec4 vT;varying vec2 vK;varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=aT;vK=aK;vP=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT;varying vec2 vK;varying vec2 vP;vec3 gEm=vec3(0.);\n' + GL)
      // vT: x = s (40 m'ye göre), y = |d|-dış kenar, z = |d|-lamba, w = yan yol maskesi ; vK: x = kentleşme, y = 1 yol şeridi
      .replace('#include <color_fragment>', `vec3 a=vColor;vec2 P=vP;float dd=length(vViewPosition),n1=vn(P*.11),n2=vn(P*.9),n3=dd<90.?vn(P*7.):.5;float ur=vK.x;
      float gr=smoothstep(.0,.05,a.g-a.r);a*=.62+.5*n1+.28*n2+.30*(n3-.5);a=mix(a,a*vec3(1.25,1.02,.7),gr*n2*.5);
      float lot=step(.45,h1(floor(P/vec2(38.,31.))));a=mix(a,mix(vec3(.036),vec3(.15,.145,.135),lot)*(.75+.4*n2),ur*.55*(1.-gr));
      float e=vT.y,w=fwidth(e)+.02;
      if(vK.y>.5){float yy=vT.w*bx(e,8.6,15.6,w);float ped=vT.w*(bx(e,7.2,8.6,w)+bx(e,15.6,18.4,w));a=mix(a,vec3(.034,.035,.038)*(.8+.4*n2+.2*n3),yy);a=mix(a,vec3(.17,.16,.15)*(.85+.25*n3)*(1.-.25*bx(fract(vT.x/1.),.0,.05,.03)*step(dd,60.)),ped);
        a=mix(a,vec3(.42),vT.w*(bx(e,8.85,8.97,w)+bx(e,15.25,15.37,w)+bx(e,12.04,12.16,w)*step(.5,fract(vT.x/8.)))*.8);
        a=mix(a,vec3(.26,.24,.21),vT.w*bx(e,15.6,15.85,w)*.6);}
      if(e5Lamp<1.){float dk=1.-e5Lamp,yol=vK.y>.5?vT.w*bx(e,7.2,18.4,w):0.;float n4=vn(P*.032+7.),n5=dd<220.?vn(P*2.6+3.):.5,n6=dd<45.?vn(P*23.):.5;gr=smoothstep(.003,.0085,vColor.g-vColor.r);float orm=smoothstep(.030,.022,vColor.r)*gr;vec3 g1=mix(mix(vec3(.105,.150,.040),vec3(.070,.095,.034),orm),mix(vec3(.205,.195,.080),vec3(.120,.115,.052),orm),smoothstep(.30,.78,n4*.6+n1*.5)),dg=g1*(.62+.42*n2+.34*n5)*(.72+.5*n3*n6+.12*n6);dg=mix(dg,vec3(.215,.165,.108)*(.7+.5*n3),smoothstep(.70,.86,n1*.55+n5*.45)*.7);
       vec3 da=mix(vColor*(1.75+.5*n2)*(.8+.4*n3),dg,gr);da=mix(da,mix(vec3(.17,.165,.16),vec3(.30,.285,.26),lot)*(.75+.4*n2),ur*.6*(1.-gr));da=mix(da,a*mix(2.6,1.6,smoothstep(.1,.3,a.g)),yol);a=mix(a,da,dk);}
      diffuseColor.rgb=a;
      float sx=mod(vT.x,40.)-20.;float r2=sx*sx+vT.z*vT.z;float pool=vK.y*(1.15*exp(-r2/170.)+.30*exp(-r2/900.)+.05*exp(-vT.z*vT.z/2600.));
      float sy=vT.w*(1.1*exp(-(pow(mod(vT.x+10.,36.)-18.,2.)+pow(e-13.5,2.))/60.)+.16*bx(e,2.,30.,10.));
      vec2 cq=P/42.,ci=floor(cq),cf=(fract(cq)-.5-.3*(vec2(h1(ci),h1(ci+7.))-.5))*42.;float loc=ur*step(.35,h1(ci+3.))*(.75*exp(-dot(cf,cf)/110.)+.05);
      totalEmissiveRadiance+=a*(vec3(1.,.74,.44)*(pool+sy)+mix(vec3(1.,.62,.30),vec3(.95,.92,.82),step(.6,h1(ci+5.)))*loc*1.5+vec3(.085,.074,.080)*(1.+ur))*e5Lamp;`).replace('#include <fog_fragment>', FOGF);
  }; m.customProgramCacheKey = () => 'e5ground'; m.userData.noSh = true; return m;
}

// ---------------------------------------------------------------- deniz ve göl
function waterMaterial(ctx, maskTex) {
  return new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uE5: ctx.uniforms.uE5, uTime: ctx.uniforms.uTime, tMask: { value: maskTex }, uMoon: { value: MOON } },
    vertexShader: `varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform float uTime;uniform sampler2D tMask;uniform vec3 uMoon;varying vec3 vW;\n#include <fog_pars_fragment>\n` + GL + `
    vec3 col(float h){return h<.5?vec3(1.,.62,.28):h<.76?vec3(1.,.87,.66):h<.86?vec3(.7,.88,1.):h<.92?vec3(1.,.16,.1):h<.96?vec3(.2,1.,.45):vec3(.35,.5,1.);}
    // ufuktaki ışık sütunları: azimut hücreleri
    vec3 streak(float az,float el,float n,float k,float seed){float x=az*n,i=floor(x),f=fract(x)-.5;float h=h1(vec2(mod(i,n*6.28318),seed)),b=h1(vec2(mod(i,n*6.28318),seed+9.));float on=step(.50,h);return col(b)*on*(.3+1.6*pow(h1(vec2(i,seed+4.)),3.))*exp(-f*f*26.)*exp(-max(el,0.)*k*(.6+b));}
    void main(){vec3 V=vW-cameraPosition;float D=length(V);V/=D;float lod=clamp(1.-D/900.,0.,1.);vec2 p=vW.xz;float t=uTime;
      vec2 g=vec2(vn(p*.09+t*.22)-.5,vn(p*.09+31.-t*.19)-.5)*.10+vec2(vn(p*.45+t*.7)-.5,vn(p.yx*.45-t*.6)-.5)*.11+vec2(vn(p*1.9-t*1.1)-.5,vn(p.yx*1.9+t*1.3)-.5)*.11*lod;
      vec3 N=normalize(vec3(g.x,1.,g.y));vec2 vd=normalize(V.xz);float along=dot(g,vd),side=dot(g,vec2(-vd.y,vd.x));
      float el=abs(V.y)+along*1.15+.02;float az=atan(V.x,V.z)+side*.10;float lx=fract(az/6.2831853+1.);float land=texture2D(tMask,vec2(lx,.5)).r;
      float F=.03+.97*pow(1.-clamp(dot(-V,N),0.,1.),5.);
      vec3 sky=mix(fogColor*1.35+vec3(.018,.012,.008)*land,vec3(.004,.007,.016),smoothstep(0.,.55,max(el,0.)));
      vec3 c=mix(vec3(.0040,.0085,.0125),sky*1.25,F);
      float brk=.55+.9*smoothstep(.42,.72,vn(vec2(dot(p,vec2(-vd.y,vd.x))*.12,dot(p,vd)*.55)+vec2(0.,t*.9)));
      vec3 L=streak(az,el,70.,7.,1.)*1.5+streak(az+.013,el,150.,11.,2.)*1.1+streak(az+.004,el,310.,16.,3.)*.8;L+=vec3(1.,.63,.32)*.10*exp(-max(el,0.)*13.);
      c+=L*land*brk*(.10+F*1.25);
      vec3 R=reflect(V,normalize(vec3(g.x*1.6,1.,g.y*1.6)));float mo=pow(max(dot(R,uMoon),0.),420.);c+=vec3(.75,.84,1.)*mo*1.6;
      if(uE5[6].w<1.){float dk=1.-uE5[6].w;c*=mix(1.,0.,dk)+dk*e5Lamp*.6;
       vec2 wd=vec2(vn(p*.013+t*.02),vn(p*.013-t*.02+9.));float ch=.55+.9*wd.x;vec3 Nd=normalize(vec3(g.x*1.15*ch,1.,g.y*1.15*ch));float rough=clamp(D/1800.,0.,1.);vec3 Rd=reflect(V,Nd);Rd.y=abs(Rd.y)+.02+.16*rough;Rd=normalize(Rd);
       float cs=clamp(dot(-V,Nd),0.,1.),Fd=.02+.98*pow(1.-cs,5.);Fd=mix(Fd,min(Fd,.62),rough*.6+.25);vec3 deep=mix(vec3(.010,.040,.055),vec3(.016,.066,.074),wd.y)*(e5SunC*max(e5Sun.y,0.)*.42+e5SkyE*.5);
       vec3 dc=mix(deep,e5sky(Rd)*(.80+.20*wd.x),Fd);vec3 H=normalize(e5Sun-V);float nh=max(dot(normalize(vec3(g.x*2.2,1.,g.y*2.2)),H),0.),sp=pow(nh,mix(900.,140.,rough))*mix(26.,4.,rough);sp*=.35+1.3*step(.5,h1(floor(p*1.3)+floor(t*5.)))*lod+.35*(1.-lod);dc+=e5SunC*sp*(.03+.9*pow(1.-max(dot(H,-V),0.),5.))*2.2;
       c+=dc*dk;}
      gl_FragColor=vec4(c,1.);
      #ifdef USE_FOG
      float fd=fogDensity*vFogDepth;gl_FragColor.rgb=mix(gl_FragColor.rgb,e5fogC(fogColor,V),1.-exp(-fd*fd*.6));
      #endif
    }` });
}

// ---------------------------------------------------------------- gökyüzü
const MOON = new THREE.Vector3(-.52, .42, .74).normalize();
function skyMesh(ctx) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: { uTime: ctx.uniforms.uTime, uFog: ctx.uniforms.uFogColor, uMoon: { value: MOON }, uGlow: { value: 1 }, uRain: ctx.uniforms.uRain, uE5: ctx.uniforms.uE5, uFogN: { value: new THREE.Color() }, uBolt: ctx.uniforms.uBolt || { value: new THREE.Vector4() } },
    vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;gl_Position.z=p.w*.99999;}`,
    fragmentShader: `uniform float uTime,uGlow,uRain;uniform vec4 uBolt;uniform vec3 uFog,uMoon;varying vec3 vD;` + DAYGL + GL + `
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.62,1.18,-1.18,1.62)*p+3.7;a*=.5;}return s;}
    void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 zen=vec3(.0026,.0042,.0115);
      vec3 c=mix(uFog,zen,1.-exp(-y*4.6));float az=atan(d.x,d.z);float gl=exp(-y*7.5)*(.75+.25*sin(az*2.+1.)+.18*sin(az*5.));c+=vec3(.21,.122,.068)*gl*uGlow*smoothstep(-.035,.012,d.y);
      vec2 q=d.xz/(y+.14);float w=fbm(q*.75+uTime*.0035);float cl=smoothstep(.46-.22*uRain,.80,w+.18*fbm(q*2.7-uTime*.004));float shade=fbm(q*1.9+9.);
      float md=dot(d,uMoon);vec2 st=d.xz/(1.+d.y)*230.;vec2 si=floor(st),sf=fract(st)-.5;float sh=h1(si);vec2 so=vec2(h1(si+3.),h1(si+5.))-.5;float s=step(.962,sh)*smoothstep(.11,.0,length(sf-so*.7))*(.35+.65*h1(si+9.))*(.75+.25*sin(uTime*3.+sh*900.));
      c+=mix(vec3(.75,.85,1.),vec3(1.,.85,.7),h1(si+1.))*s*.55*smoothstep(.12,.5,y)*(1.-cl);
      vec3 mr=normalize(cross(uMoon,vec3(0.,1.,0.))),mu=cross(mr,uMoon);vec2 mp=vec2(dot(d,mr),dot(d,mu))/.0165;float r=length(mp);float disc=smoothstep(1.,.93,r)*step(0.,md);
      float ph=smoothstep(-.35,.25,mp.x*.8+mp.y*.35+sqrt(max(0.,1.-r*r))*.45);float cr=.72+.38*fbm(mp*2.3+4.);c=mix(c,vec3(1.,.97,.88)*1.5*cr*ph+vec3(.012),disc*(1.-cl*.75));
      c+=vec3(.42,.50,.66)*(.16*exp((md-1.)*900.)+.045*exp((md-1.)*60.))*(1.-.4*cl);
      vec3 cc=mix(vec3(.135,.082,.058)*(.4+1.2*exp(-y*3.)),vec3(.017,.018,.028),smoothstep(.1,.9,y+shade*.3))*(.55+.9*shade)+vec3(.10,.12,.16)*pow(max(md,0.),40.)*.5;
      c=mix(c,cc*uGlow,cl*.82*smoothstep(.0,.16,y));
      if(uE5[6].w<1.){c*=uE5[6].w;vec3 dv=vec3(d.x,y,d.z);vec3 sk=e5sky(normalize(vec3(d.x,max(y,.012),d.z)));float mu=dot(d,e5Sun),cv=uE5[7].w;
       vec2 cp=d.xz/(y+.10)*1.05;float t2=uTime*.0045;vec2 wp=vec2(fbm(cp*.55+3.),fbm(cp*.55+11.))*.9;float n1=fbm(cp*.62+wp+t2),n2=fbm(cp*2.3+wp*2.-t2*1.6);float dn=n1*.80+n2*.24;float th=mix(.66,.24,cv);float cu=smoothstep(th,th+.20,dn),thick=smoothstep(th+.03,th+.36,dn);
       vec2 sd=e5Sun.xz/max(e5Sun.y+.25,.2)*.16;float ns=fbm((cp+sd)*.62+wp+t2)*.80+fbm((cp+sd)*2.3+wp*2.-t2*1.6)*.24;float shd=clamp((dn-ns)*2.6+.60,0.,1.);
       vec3 sc=e5SunC*.3183;float hg=.30+1.5*pow(max(mu,0.),10.)*(1.-thick)+.35*pow(max(mu,0.),3.);vec3 lit=sc*(.52+.55*shd)*(.72+hg*.45)*(1.-.20*e5Day),amb=e5SkyE*.3183*(1.15-.45*thick)*(1.-.48*e5Day)+uE5[7].rgb*.22;vec3 cc2=lit*(1.-.55*thick*(1.-shd))+amb;
       cc2=mix(cc2,uE5[7].rgb*.95+vec3(.02),uE5[9].w*.75);float fz=smoothstep(.015,.17,y);cc2=mix(sk,cc2,fz*.92);
       float ci=smoothstep(.42,.85,fbm(vec2(d.x*.9+d.z*.5,d.z*2.6-d.x*1.2)/(y+.22)*1.3+t2*.5))*.42*(1.-uE5[9].w);sk=mix(sk,sc*.62+e5SkyE*.26,ci*fz);
       float ds=smoothstep(.99988,.99996,mu);sk+=e5SunC*(ds*26.+.9*pow(max(mu,0.),2600.))*(1.-uE5[9].w);c+=mix(sk,cc2,cu*smoothstep(.0,.05,y));if(d.y<0.)c=mix(c,uFog,smoothstep(0.,-.05,d.y)*(1.-uE5[6].w));}
      if(uBolt.w>.002){float ca=dot(d.xz,uBolt.xy)/max(length(d.xz),1e-3),fl=uBolt.w;c+=vec3(.40,.46,.72)*fl*(.16+.8*pow(max(ca,0.),5.))*exp(-y*2.)*(.45+.9*shade)*smoothstep(-.03,.02,d.y);
        if(uBolt.z>0.&&ca>0.){float x=d.x*uBolt.y-d.z*uBolt.x+(vn(vec2(y*13.+uBolt.z,uBolt.z))-.5)*.17+(vn(vec2(y*52.,uBolt.z+5.))-.5)*.04,w=abs(x);c+=vec3(2.4,2.8,4.)*fl*(smoothstep(.0032,.0006,w)*(.5+.9*vn(vec2(y*30.,uBolt.z)))+.06*exp(-w*40.))*smoothstep(.62,.36,y+shade*.12);}}
       c+=(h1(gl_FragCoord.xy)-.5)*.0012;gl_FragColor=vec4(max(c,0.),1.);}` }));
  m.renderOrder = -10; m.frustumCulled = false; m.onBeforeRender = (r, s, cam) => { m.position.setFromMatrixPosition(cam.matrixWorld); m.updateMatrixWorld(true); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); }; return m;
}

// ---------------------------------------------------------------- uzak ışıklar
function pointsMaterial(ctx) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLamps: ctx.uniforms.uLamps, uTime: ctx.uniforms.uTime, uPx: { value: 1 }, uFogD: ctx.uniforms.uFogDensity },
    vertexShader: `attribute vec4 aP;uniform float uTime,uPx,uFogD,uLamps;varying vec3 vC;varying float vS;
    void main(){vec4 m=modelViewMatrix*vec4(position,1.);float d=length(m.xyz);gl_Position=projectionMatrix*vec4(m.xyz*(1.-min(45./d,.25)),1.);float k=aP.a,ph=fract(sin(dot(position.xz,vec2(12.98,78.2)))*43758.5);float I=1.,sz=aP.w;vec3 c=aP.rgb;
      bool bc=c.g<.12;if(bc){float b=fract(uTime*.55+ph);I=.12+2.4*smoothstep(.0,.08,b)*smoothstep(.42,.25,b);sz*=1.4;}else I=.8+.2*sin(uTime*(1.5+ph*4.)+ph*40.);
      float px=sz*uPx*620./max(d,1.);float mn=1.7*uPx;I*=px<mn?max(px*px/(mn*mn),.16):1.;px=clamp(px,mn,46.*uPx);gl_PointSize=px*(bc?1.8:1.5);vS=px;float f=uFogD*d;vC=c*I*exp(-f*f*.08)*6.5*uLamps*uLamps;if(uLamps<.01)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `varying vec3 vC;varying float vS;void main(){float r=length(gl_PointCoord-.5)*2.;float a=exp(-r*r*5.5)*smoothstep(1.,.7,r);gl_FragColor=vec4(vC*a,1.);}` });
}

// ---------------------------------------------------------------- ağaçlar
function leafTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = S * 2; c.height = S; const g = c.getContext('2d'), R = rng(77);
  for (let i = 0; i < 2600; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 215 * (.72 + .28 * Math.sin(a * 5 + 1)), x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, l = 120 + R() * 135; g.save(); g.translate(x, y); g.rotate(R() * 6.283); g.fillStyle = `rgb(${l * .82 | 0},${l | 0},${l * .55 | 0})`; g.beginPath(); g.ellipse(0, 0, 8 + R() * 6, 3.5 + R() * 3, 0, 0, 7); g.fill(); g.restore(); }
  g.save(); g.translate(S, 0); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.strokeStyle = '#4a3a28'; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 512); g.lineTo(256, 30); g.stroke();
  for (let i = 0; i < 1500; i++) { const t = Math.pow(R(), .8), y = 14 + t * 470, w = (14 + t * 205) * (.72 + .28 * Math.abs(Math.sin(t * 23))), x = 256 + (R() * 2 - 1) * w, l = 90 + R() * 130, dx = Math.sign(x - 256) * (12 + R() * 20); g.strokeStyle = `rgb(${l * .66 | 0},${l | 0},${l * .62 | 0})`; g.lineWidth = 3.5 + R() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + 8 + R() * 14); g.stroke(); } g.restore();
  // renk sızması: saydam alanlara koyu yeşil yay
  const d = g.getImageData(0, 0, S * 2, S), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = 70; p[i + 1] = 88; p[i + 2] = 48; p[i + 3] = 0; }
  const t = new THREE.DataTexture(new Uint8Array(p.buffer), S * 2, S); t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function treeGeometry(kind) { // 0 geniş yapraklı (birim: yükseklik 1), 1 iğne yapraklı
  const P = [], N = [], U = [], I = [], R = rng(5 + kind), v = (x, y, z, nx, ny, nz, u, w) => { P.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l); U.push(u, w); return P.length / 3 - 1; };
  const tr = kind ? .28 : .5, sg = 5; for (let k = 0; k < sg; k++) { const a = k / sg * 6.283, b = (k + 1) / sg * 6.283, r0 = .028, r1 = .016, o = [v(Math.cos(a) * r0, -.05, Math.sin(a) * r0, Math.cos(a), 0, Math.sin(a), -1, 0), v(Math.cos(b) * r0, -.05, Math.sin(b) * r0, Math.cos(b), 0, Math.sin(b), -1, 0), v(Math.cos(b) * r1, tr, Math.sin(b) * r1, Math.cos(b), 0, Math.sin(b), -1, .5), v(Math.cos(a) * r1, tr, Math.sin(a) * r1, Math.cos(a), 0, Math.sin(a), -1, .5)]; I.push(o[0], o[2], o[1], o[0], o[3], o[2]); }
  if (!kind) for (let k = 0; k < 26; k++) { // küresel dağılmış yaprak kartları
    const f = (k + .5) / 26, ph = Math.acos(1 - 2 * f), th = k * 2.39996, q = k ? .17 + .075 * Math.sin(k * 7.1) : 0, cx = Math.sin(ph) * Math.cos(th) * q, cz = Math.sin(ph) * Math.sin(th) * q, cy = .66 + Math.cos(ph) * q * .85, s = .125 + R() * .06, a = R() * 6.283, b = (R() - .5) * 1.5, tx = Math.cos(a), tz = Math.sin(a), ux = -tz * Math.sin(b), uy = Math.cos(b), uz = tx * Math.sin(b), o = [];
    for (let j = 0; j < 4; j++) { const e = j === 1 || j === 2 ? 1 : -1, w = j > 1 ? 1 : -1, x = cx + (tx * e + ux * w) * s, y = cy + uy * w * s, z = cz + (tz * e + uz * w) * s; o.push(v(x, y, z, x, (y - .62) * 1.1 + .03, z, e > 0 ? .5 : 0, w > 0 ? 1 : 0)); } I.push(o[0], o[1], o[2], o[0], o[2], o[3]);
  } else for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI, tx = Math.cos(a), tz = Math.sin(a), s = .27, o = []; for (let j = 0; j < 4; j++) { const e = j === 1 || j === 2 ? 1 : -1, w = j > 1 ? 1 : 0; o.push(v(tx * e * s, .06 + w * .96, tz * e * s, tx * e, .35, tz * e, e > 0 ? 1 : .5, w)); } I.push(o[0], o[1], o[2], o[0], o[2], o[3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.userData.shared = true; g.computeBoundingSphere(); return g;
}
function treeMaterial(ctx, tex) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => {
    s.uniforms.tL = { value: tex }; s.uniforms.uTime = ctx.uniforms.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;varying vec3 vI;varying vec3 vL;uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vQ=uv;vL=vec3(position.y,normal.y,0.);
      #ifdef USE_INSTANCING_COLOR
      vI=instanceColor;
      #else
      vI=vec3(.5);
      #endif
      transformed.xz+=vec2(sin(uTime*1.3+vI.b*40.+position.y*5.),cos(uTime*1.1+vI.b*30.+position.x*9.))*.011*position.y*position.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;varying vec3 vI;varying vec3 vL;uniform sampler2D tL;vec3 gEm=vec3(0.);\n' + GL).replace('#include <color_fragment>', `vec3 a=vec3(.045,.036,.028);
      if(vQ.x>=0.){vec4 t=texture2D(tL,vQ);float al=(t.a-.42)/max(fwidth(t.a),.08)+.5;if(al<.5)discard;if(e5Lamp<1.&&vQ.x<.5){vec2 lq=(vQ-vec2(.25,.5))*vec2(4.,2.);float ho=vn(vQ*vec2(64.,32.)+vI.b*31.)*.6+vn(vQ*vec2(150.,75.)+vI.b*17.)*.4;vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));float eg=1.-smoothstep(.10,.42,abs(dot(fn,normalize(vViewPosition))));if(ho<(1.-e5Lamp)*(.12+.50*dot(lq,lq)+.75*eg))discard;}a=t.rgb*mix(vec3(.15,.18,.085),vec3(.27,.225,.10),vI.r);a=mix(vec3(dot(a,vec3(.3,.55,.15))),a,.62)*.9;if(e5Lamp<1.){vec3 da=t.rgb*mix(vec3(.20,.225,.095),vec3(.36,.30,.115),vI.r*vI.r);da=mix(vec3(dot(da,vec3(.3,.55,.15))),da,.80);da*=.50+.70*smoothstep(.25,.95,vL.x);a=mix(a,da,1.-e5Lamp);}}else a*=1.+2.*(1.-e5Lamp);
      diffuseColor.rgb=a;float lo=1.25-vL.x*.75;totalEmissiveRadiance+=a*(vec3(1.,.76,.44)*vI.g*1.7*lo*(.65-.35*vL.y)+vec3(.045,.042,.048))*e5Lamp;if(vQ.x>=0.&&e5Lamp<1.){vec3 vv=normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz);totalEmissiveRadiance+=a*vec3(.95,1.05,.45)*e5SunC*.3183*(1.-e5Lamp)*(.10+.55*pow(max(dot(vv,e5Sun),0.),4.));}`).replace('#include <fog_fragment>', FOGF)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  }; m.customProgramCacheKey = () => 'e5tree'; m.userData.leaf = tex; return m;
}
function streetLampGeometry() { // direk + armatür + zemin ışık havuzu + hale (toplamsal)
  const P = [], C = [], I = [], q = (a, b, c, d, ca, cb, cc, cd) => { const o = P.length / 3; P.push(...a, ...b, ...c, ...d); C.push(...ca, ...cb, ...cc, ...cd); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const k = (u, v, t) => [u, v, t]; for (const [x, z] of [[.06, 0], [0, .06]]) q([-x, 0, -z], [x, 0, z], [x, 7.5, z], [-x, 7.5, -z], k(0, 0, 2), k(0, 0, 2), k(1, 0, 2), k(1, 0, 2));
  q([-9, .25, -9], [9, .25, -9], [9, .25, 9], [-9, .25, 9], k(-1, -1, 0), k(1, -1, 0), k(1, 1, 0), k(-1, 1, 0)); q([0, 7.5, 0], [0, 7.5, 0], [0, 7.5, 0], [0, 7.5, 0], k(-1, -1, 1), k(1, -1, 1), k(1, 1, 1), k(-1, 1, 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.userData.shared = true; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 14); return g;
}
function streetLampMaterial(ctx) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: { uE5: ctx.uniforms.uE5, uFogD: ctx.uniforms.uFogDensity },
    vertexShader: `attribute vec3 aC;varying vec3 vC;varying vec3 vI;uniform float uFogD;void main(){vC=aC;vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);if(aC.z>.5&&aC.z<1.5)m.xy+=aC.xy*max(1.1,-m.z*.012);gl_Position=projectionMatrix*m;float f=uFogD*length(m.xyz);vI=instanceColor*exp(-f*f*.5);}`,
    fragmentShader: `varying vec3 vC;varying vec3 vI;` + DAYGL + `void main(){float r=length(vC.xy),a=vC.z<.5?.085*exp(-r*r*3.2)*smoothstep(1.,.6,r):vC.z<1.5?(4.*exp(-r*r*42.)+.22*exp(-r*r*5.))*smoothstep(1.,.5,r):.02*vC.x*vC.x;gl_FragColor=vec4(vI*a*e5Lamp,0.);if(vC.z>1.5){float dk=1.-e5Lamp;gl_FragColor+=vec4(vec3(.22,.23,.24)*(e5SunC*.12+e5amb(0.))*dk,dk);}}` });
}

// ================================================================ modül
export async function create(ctx) {
  const { track, world, scene } = ctx, N = track.n, LMAX = track.length, nC = world.bld.length;
  let owned = []; try { const lm = await import('./landmarks.js'); if (lm.ownedBy) owned = lm.ownedBy(world) || []; } catch (e) { /* simge yapılar henüz yok */ }
  const isOwned = (x, z, r = 0) => { for (const o of owned) if ((o[0] - x) ** 2 + (o[1] - z) ** 2 < (o[2] + r) ** 2) return true; return false; };
  // ---- arazi örnekleme (küçük, yüksek göletler krater olmasın diye düzeltilmiş kopya)
  const no = track.no, OFF = track.off, terr = Float32Array.from(track.terr), rows = terr.length / no, TS = world.terrStep, lc = new Uint8Array(terr.length); for (let i = 0; i < lc.length; i++) lc[i] = +track.lc[i];
  { const seen = new Uint8Array(lc.length); for (let i = 0; i < lc.length; i++) if (lc[i] === 1 && !seen[i]) { const st = [i], comp = []; seen[i] = 1; let sum = 0, n = 0; while (st.length) { const c = st.pop(), r = c / no | 0, k = c % no; comp.push(c); for (const [dr, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const R = r + dr, K = k + dk; if (R < 0 || K < 0 || R >= rows || K >= no) continue; const q = R * no + K; if (lc[q] === 1) { if (!seen[q]) { seen[q] = 1; st.push(q); } } else { sum += terr[q]; n++; } } } if (comp.length < 14 && n && sum / n > 22) for (const c of comp) { terr[c] = sum / n - 1; lc[c] = 3; } } }
  const colOf = d => { let k = 0; while (k < no - 2 && d > OFF[k + 1]) k++; return k; };
  function G(s, d) { // track.ground ile aynı, köprü altı düzeltmeli
    const u = clamp(s / TS, 0, rows - 1.001), i = u | 0, t = u - i, k = colOf(d), v = clamp((d - OFF[k]) / (OFF[k + 1] - OFF[k]), 0, 1), a = i * no + k, b = a + no, h = (terr[a] * (1 - v) + terr[a + 1] * v) * (1 - t) + (terr[b] * (1 - v) + terr[b + 1] * v) * t, A = Math.abs(d), Y = track._l(track.Y, s), e = track.outer(s, d < 0 ? -1 : 1) + 3;
    if (track.isBridge(s)) { const w = clamp((A - e - 6) / 45, 0, 1); return Math.min(h, lerp(Y - 1.6, Math.max(h, Y - 1.6), w)); }
    const w = clamp((A - e) / 45, 0, 1); return Y * (1 - w) + h * w - (A > e - 3 ? .12 : .6);
  }
  const LC = (s, d) => { const i = clamp(Math.round(s / TS), 0, rows - 1), k = colOf(d), q = d - OFF[k] > OFF[k + 1] - d ? k + 1 : k; return lc[i * no + q]; };
  const metro = s => s > 57500 && s < 105700 && track.halfGap(s) >= 5.5, lampAt = (s, side) => metro(s) ? track.outer(s, side) : 0;
  // kentleşme: 250 m'lik parçalardaki gerçek bina sayısının yumuşatılmışı
  const dens = new Float32Array(nC); for (let i = 0; i < nC; i++) { let a = 0, w = 0; for (let k = -4; k <= 4; k++) { const c = world.bld[i + k]; if (c) { const q = 5 - Math.abs(k); a += c.length * q; w += q; } } dens[i] = clamp(a / w / 55, 0, 1) * .75 + (i * 250 > 57000 ? .25 : 0); }
  const urb = s => dens[clamp(s / 250 | 0, 0, nC - 1)];
  // ---- en yakın yol noktası (kaba tarama + projeksiyon)
  const CS = 20, nK = Math.ceil(N / CS), KX = new Float64Array(nK), KZ = new Float64Array(nK); for (let i = 0; i < nK; i++) { KX[i] = track.X[i * CS]; KZ[i] = track.Z[i * CS]; }
  const pr = {}, near = (x, z, hint = -1, rad = 40) => { let lo = 0, hi = nK, b = 0, bd = Infinity; if (hint >= 0) { const c = hint / (CS * 10) | 0; lo = Math.max(0, c - rad); hi = Math.min(nK, c + rad); } for (let i = lo; i < hi; i++) { const D = (KX[i] - x) ** 2 + (KZ[i] - z) ** 2; if (D < bd) { bd = D; b = i; } } return track.project(x, z, b * CS * 10, pr); };

  // ---- ilgi noktalarını gerçek binalara bağla
  const cen = world.bld.map((c, i) => c.map(b => { const p = b[2], n = p.length / 2; let x = 0, z = 0, A = 0; for (let k = 0; k < n; k++) { const j = (k + 1) % n; x += p[2 * k]; z += p[2 * k + 1]; A += p[2 * k] * p[2 * j + 1] - p[2 * j] * p[2 * k + 1]; } return [x / n / 10, z / n / 10, A / 200]; }));
  const signOf = new Map(), skipB = new Set(), fuel = new Map(), key = (c, j) => c * 1000 + j, tp = {}, brand = n => up((n || '').replace(/\s+/g, ' ').trim()).slice(0, 34);
  const SKIPN = /^(.{0,3}|cami.*|villa|yurt|su deposu|güvenlik binası|depo|trafo.*|wc|a\d+|b\d+|.*blok.*|.*apartman.*|.*sitesi|.*mescit.*|.*camii?|tower|\d+.*)$/i;
  for (const p of world.poi) {
    const [s, d, kind, name] = p; if (kind === 'fuel') { const c = s / 250 | 0; (fuel.get(c) || fuel.set(c, []).get(c)).push(p); track.pos(s, d, tp); for (let q = c - 1; q <= c + 1; q++) cen[q]?.forEach((e, j) => { const x = track.X[q * 25] + e[0], z = track.Z[q * 25] + e[1]; if (Math.hypot(x - tp.x, z - tp.z) < 24 && world.bld[q][j][1] < 95) skipB.add(key(q, j)); }); continue; }
    if (!/mall|hotel|hospital|university|^car$|car_repair/.test(kind) || !name || SKIPN.test(name)) continue; track.pos(s, d, tp); const c = s / 250 | 0; let best = -1, bs = 1e9;
    for (let q = c - 1; q <= c + 1; q++) cen[q]?.forEach((e, j) => { const x = track.X[q * 25] + e[0], z = track.Z[q * 25] + e[1], A = Math.abs(e[2]), D = Math.hypot(x - tp.x, z - tp.z) - Math.sqrt(A) * (kind === 'mall' ? 1 : .5); if (D < 45 && D < bs) { bs = D; best = key(q, j); } }); if (best >= 0 && !signOf.has(best)) signOf.set(best, [brand(name), kind]);
  }
  world.bld.forEach((c, i) => c.forEach((b, j) => { if (b[3] && b[0] !== 6 && !SKIPN.test(b[3]) && !signOf.has(key(i, j))) { const nm = b[3]; signOf.set(key(i, j), [brand(nm), /hastane/i.test(nm) ? 'hospital' : /otel|hotel/i.test(nm) ? 'hotel' : /avm|outlet|park$|koçtaş|bauhaus|carrefour|alışveriş/i.test(nm) ? 'mall' : 'name']); } }));
  const tallName = world.tall.filter(t => t[9] && t[9].length > 3).map(t => brand(t[9]));
  const atlas = makeAtlas([...new Set([...world.poi.filter(p => p[2] === 'fuel').map(p => brand(p[3])), ...tallName, ...[...signOf.values()].map(v => v[0])])], Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy())), slot = t => atlas.slots.get(t);

  // ---- malzemeler
  const bMat = buildingMaterial(), sMat = signMaterial(atlas.tex), tMat = terrainMaterial(), pMat = pointsMaterial(ctx), leaf = leafTexture(), trMat = treeMaterial(ctx, leaf), tG = [treeGeometry(0), treeGeometry(1)], slG = streetLampGeometry(), slM = streetLampMaterial(ctx);
  const B = new Builder(90000), S = new SignBuilder();
  sMat.uniforms.uTime = ctx.uniforms.uTime;

  // ---- akış: karede en çok bir şehir parçası
  let token = -1; const perf = {}; const stream = (name, o) => {
    const b0 = o.build; perf[name] = [0, 0, 0]; o.build = (i, a, b) => { const t = performance.now(), r = b0(i, a, b), d = performance.now() - t, q = perf[name]; q[0]++; q[1] += d; q[2] = Math.max(q[2], q[0] > 4 ? d : 0); token = ctx.time; return r; };
    const st = new ChunkStreamer(ctx, o), up0 = st.update.bind(st); st.update = (s, dir, force) => { if (!force && token === ctx.time) return 0; return up0(s, dir, force); }; return st;
  };
  const origin = (s, snap = 0) => { const f = track.frame(s, {}); return snap ? { x: Math.round(f.x / snap) * snap, z: Math.round(f.z / snap) * snap } : { x: f.x, z: f.z }; };

  // ================================================== doluluk ızgarası (ağaç, lamba, yan yol için)
  const OC = 6, OS = 42, OD = 110, occ = new Map();
  function occupancy(c) {
    let o = occ.get(c); if (o) return o; o = new Uint8Array(OS * OD); if (occ.size > 40) occ.delete(occ.keys().next().value); occ.set(c, o); const q = {};
    for (let k = c - 1; k <= c + 1; k++) world.bld[k]?.forEach((b, j) => { if (skipB.has(key(k, j))) return; const p = b[2]; let s0 = 1e9, s1 = -1e9, d0 = 1e9, d1 = -1e9; for (let i = 0; i < p.length; i += 2) { track.project(track.X[k * 25] + p[i] / 10, track.Z[k * 25] + p[i + 1] / 10, k * 250 + 125, q); s0 = Math.min(s0, q.s); s1 = Math.max(s1, q.s); d0 = Math.min(d0, q.d); d1 = Math.max(d1, q.d); } mark(o, c, s0 - 2, s1 + 2, d0 - 2, d1 + 2); });
    for (let k = c - 1; k <= c + 1; k++) for (const p of fuel.get(k) || []) { const F = fuelPos(p); mark(o, c, p[0] - 24, p[0] + 24, F - 14, F + 16); } return o;
  }
  const mark = (o, c, s0, s1, d0, d1) => { for (let a = Math.max(0, (s0 - c * 250) / OC | 0), e = Math.min(OS - 1, (s1 - c * 250) / OC | 0); s1 >= c * 250 && a <= e; a++) for (let b = Math.max(0, (d0 / OC + OD / 2) | 0), f = Math.min(OD - 1, (d1 / OC + OD / 2) | 0); b <= f; b++) o[a * OD + b] = 1; };
  const isOcc = (o, c, s, d) => { const a = (s - c * 250) / OC | 0, b = (d / OC + OD / 2) | 0; return a < 0 || b < 0 || a >= OS || b >= OD ? 0 : o[a * OD + b]; };
  const fuelPos = p => { const sd = p[1] < 0 ? -1 : 1; return sd * Math.max(Math.abs(p[1]), track.outer(p[0], sd) + 17); };
  /** Yan yol bu noktada var mı (kentsel, köprü değil, bina yok) */
  const service = (s, sd) => { if (urb(s) < .34 || track.isBridge(s) || track.isTunnel(s)) return 0; const c = clamp(s / 250 | 0, 0, nC - 1), o = occupancy(c), e = track.outer(s, sd), l = LC(s, sd * (e + 30)); if (l === 1 || l === 2 || l === 7) return 0; return isOcc(o, c, s, sd * (e + 10)) || isOcc(o, c, s, sd * (e + 15)) ? 0 : 1; };

  // ================================================== arazi şeritleri (yola hizalı, |d| < 118)
  const REL = [0, 4.5, 8, 16, 26, 44, 70], EDGE = 118, nCol = 3 + 2 * (REL.length + 2);
  stream('strip', { size: 500, ahead: 2200, behind: 700, build(i, s0, s1) {
    const o = origin(s0, 256), nr = Math.round((s1 - s0) / 10) + 1, P = new Float32Array(nr * nCol * 3), Nn = new Float32Array(nr * nCol * 3), C = new Float32Array(nr * nCol * 3), T = new Float32Array(nr * nCol * 4), K = new Float32Array(nr * nCol * 2), I = new Uint16Array((nr - 1) * (nCol - 1) * 6), f = {}, sb = Math.floor(s0 / 360) * 360; let v = 0, ii = 0;
    for (let r = 0; r < nr; r++) {
      const s = Math.min(LMAX, s0 + r * 10), br = track.isBridge(s); track.frame(s, f); const ur = urb(s);
      for (let c = 0; c < nCol; c++, v++) {
        const m = (nCol - 1) / 2, a = Math.abs(c - m), sd = c < m ? -1 : 1, e = track.outer(s, sd); let D, sk = 0; if (a <= 1) D = a * e * .5; else { const q = a - 2; if (q < REL.length) D = e + REL[q]; else { D = EDGE; sk = q > REL.length ? 1 : 0; } }
        const d = D * sd, y = G(s, d) - (sk ? 5 : 0) - (!br && a <= 2 ? .35 : 0), cl = LC(s, d), g = D > e + 24 && cl !== 0 ? LCOL[cl] : D < e + 7.9 || ur < .34 ? LCOL[cl === 0 || cl === 9 || cl === 8 ? 3 : cl] : LCOL[cl];
        P[v * 3] = f.x + f.nx * d - o.x; P[v * 3 + 1] = y; P[v * 3 + 2] = f.z + f.nz * d - o.z; Nn[v * 3 + 1] = 1; C[v * 3] = g[0]; C[v * 3 + 1] = g[1]; C[v * 3 + 2] = g[2];
        T[v * 4] = s - sb; T[v * 4 + 1] = D - e; T[v * 4 + 2] = D - lampAt(s, sd); T[v * 4 + 3] = a >= 2 ? service(s, sd) : 0; K[v * 2] = cl === 2 || cl === 3 || cl === 4 || cl === 5 || cl === 7 || cl === 1 ? 0 : ur * smooth(e + 14, e + 30, D); K[v * 2 + 1] = br ? 0 : 1;
        if (r < nr - 1 && c < nCol - 1) { const p = v, q = v + nCol; I[ii++] = p; I[ii++] = p + 1; I[ii++] = q; I[ii++] = p + 1; I[ii++] = q + 1; I[ii++] = q; }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 4)); g.setAttribute('aK', new THREE.BufferAttribute(K, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, tMat); m.position.set(o.x, 0, o.z); m.layers.set(1); return m;
  } });
  tMat.side = THREE.DoubleSide;

  // ================================================== uzak arazi: dünya ızgarası (kıvrımlarda katlanmaz)
  const TSZ = 1024, TN = 25, tiles = new Map(), hb = new Float32Array((TN + 3) ** 2), tIdx = new THREE.BufferAttribute(new Uint16Array((TN - 1 + 1) * TN * 6), 1); { let k = 0; const w = TN + 1; for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const a = j * w + i; tIdx.array.set([a, a + w, a + 1, a + 1, a + w, a + w + 1], k); k += 6; } }
  function buildTile(tx, tz, hint) {
    const w = TN + 1, st = TSZ / TN, x0 = tx * TSZ, z0 = tz * TSZ, n = w * w, P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), C = new Float32Array(n * 3), T = new Float32Array(n * 4), K = new Float32Array(n * 2); let any = false;
    for (let j = -1; j <= w; j++) for (let i = -1; i <= w; i++) {
      const x = x0 + i * st, z = z0 + j * st, q = near(x, z, hint, 45), A = Math.abs(q.d), dd = clamp(q.d, -1600, 1600); let y = G(q.s, dd) - 6 * clamp((138 - A) / 40, 0, 1); const cl = LC(q.s, dd); if (A > 1600 && cl !== 1) y += (vnoise(x / 420, z / 420) - .35) * Math.min(1, (A - 1600) / 900) * 60; hb[(j + 1) * (w + 2) + i + 1] = y; any = true;
      if (i >= 0 && j >= 0 && i < w && j < w) { const v = j * w + i, u = urb(q.s), g = cl === 0 && u < .3 ? LCOL[(h2(x / 300, z / 300) > .6) ? 3 : 5] : LCOL[cl]; P[v * 3] = i * st; P[v * 3 + 1] = y; P[v * 3 + 2] = j * st; C[v * 3] = g[0]; C[v * 3 + 1] = g[1]; C[v * 3 + 2] = g[2]; K[v * 2] = cl === 0 || cl === 6 || cl === 8 || cl === 9 ? smooth(.12, .5, u) : 0; T[v * 4 + 1] = 99; T[v * 4 + 2] = 99; }
    }
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const c = (j + 1) * (w + 2) + i + 1, a = hb[c - 1] - hb[c + 1], b = hb[c - w - 2] - hb[c + w + 2], l = Math.hypot(a, b, st * 2), v = (j * w + i) * 3; Nn[v] = a / l; Nn[v + 1] = st * 2 / l; Nn[v + 2] = b / l; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 4)); g.setAttribute('aK', new THREE.BufferAttribute(K, 2)); g.setIndex(tIdx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, tMat); m.position.set(x0, 0, z0); m.layers.set(1); return any ? m : null;
  }
  const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j), h2(i + 1, j), a), lerp(h2(i, j + 1), h2(i + 1, j + 1), a), b); };
  const wantT = []; perf.tile = [0, 0, 0];
  ctx.streamers.push({ live: new Map(), size: TSZ, update(s, dir, force) {
    if (!force && token === ctx.time) return; track.frame(s, tp); const R = 2500 * Math.min(1.1, ctx.viewScale), cx = tp.x + tp.tx * dir * 700, cz = tp.z + tp.tz * dir * 700;
    for (const [k, t] of tiles) if (Math.hypot((t.tx + .5) * TSZ - cx, (t.tz + .5) * TSZ - cz) > R + 1300) { if (t.m) { scene.remove(t.m); t.m.geometry.dispose(); } tiles.delete(k); }
    wantT.length = 0; for (let a = Math.floor((cx - R) / TSZ); a <= Math.floor((cx + R) / TSZ); a++) for (let b = Math.floor((cz - R) / TSZ); b <= Math.floor((cz + R) / TSZ); b++) { const D = Math.hypot((a + .5) * TSZ - cx, (b + .5) * TSZ - cz); if (D < R + 300 && !tiles.has(a * 4096 + b)) wantT.push([D, a, b]); } if (!wantT.length) return; wantT.sort((a, b) => a[0] - b[0]);
    for (const [, a, b] of force ? wantT : wantT.slice(0, 1)) { const t = performance.now(), m = buildTile(a, b, s), d = performance.now() - t; perf.tile[0]++; perf.tile[1] += d; perf.tile[2] = Math.max(perf.tile[2], perf.tile[0] > 6 ? d : 0); token = ctx.time; tiles.set(a * 4096 + b, { tx: a, tz: b, m }); if (m) scene.add(m); }
  } });

  // ================================================== yapılar
  const WARM = [[255, 236, 200], [255, 255, 255], [255, 214, 90], [255, 90, 70], [120, 255, 190], [130, 210, 255]], BGS = [[196, 22, 24], [18, 82, 190], [12, 120, 62], [210, 120, 12], [18, 18, 22], [120, 20, 110], [230, 190, 30], [10, 120, 140], [180, 30, 60]];
  /** Duvarın E-5 lambalarından aldığı ışık (0-255) */
  const lampLvl = (s, d, nx, nz, sd) => { const a = Math.max(2, Math.abs(d) - lampAt(s, sd)), c = Math.max(0, -sd * (nx * pr.nx + nz * pr.nz)); return 255 * clamp((.25 + .75 * c) * Math.pow(17 / (a + 9), 1.45) * (c > 0 ? 1 : .15), 0, 1) | 0; };
  const px = new Float64Array(400), pz = new Float64Array(400), con = [];
  function mosque(x, z, g, area, name, church, seed, r) { // Kıbleye dönük: kubbe, son cemaat yeri, minareler
    const fx = .476, fz = .879, tx = -fz, tz = fx, sd = clamp(Math.sqrt(area) * .92, 9, 36), h = 4 + sd * .34, st = M.STONE; const at = (a, b) => [x + tx * a + fx * b, z + tz * a + fz * b];
    if (/sinagog|cemevi/i.test(name) || church) { B.box(x, g - 3, z, sd * .34, h + 5, sd * .5, tx, tz, st, seed, 0, g, false, 2); if (church) { const p = at(0, -sd * .5); B.box(p[0], g, p[1], 2.2, h + 13, 2.2, tx, tz, st, seed, 0, g, false, 2); B.cyl(p[0], g + h + 13, p[1], 2.6, .05, 5, 4, M.LEAD, seed, 0, g); } return; }
    B.box(x, g - 4, z, sd / 2, h + 4, sd / 2, tx, tz, st, seed, 0, g, false, 2); const R = sd * .36, seg = sd > 20 ? 24 : 16; B.cyl(x, g + h, z, R * 1.06, R, R * .32, seg, st, seed, 0, g + h - 3, 8); B.dome(x, g + h + R * .32, z, R, R * .82, seg, 6, M.LEAD, seed, 0); B.cyl(x, g + h + R * 1.14 - .1, z, .14, .02, 1.6 + R * .1, 5, M.WHITE, 40, 0);
    if (sd > 17) for (const [a, b] of [[.36, .36], [-.36, .36], [.36, -.36], [-.36, -.36]]) { const p = at(a * sd, b * sd); B.dome(p[0], g + h, p[1], sd * .115, sd * .1, 10, 3, M.LEAD, seed, 0); }
    if (sd > 24) for (const [a, b] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5]]) { const p = at(a * sd * .72, b * sd * .72); B.dome(p[0], g + h - .3, p[1], sd * .2, sd * .17, 14, 4, M.LEAD, seed, 0); }
    { const n = Math.max(3, Math.round(sd / 4.2)), ph = h * .52, p0 = at(0, -sd * .5 - 2.2); B.box(p0[0], g - 3, p0[1], sd / 2, ph + 3, 2.2, tx, tz, st, seed, 0, g, false, 2); for (let k = 0; k < n; k++) { const p = at((k + .5) / n * sd - sd / 2, -sd * .5 - 2.2); B.dome(p[0], g + ph, p[1], sd / n * .42, sd / n * .36, 8, 3, M.LEAD, seed, 0); } }
    const nm = sd < 20 ? 1 : sd < 34 ? 2 : 4, mh = 17 + sd * .95, mr = .75 + sd * .022, tops = [];
    for (let k = 0; k < nm; k++) { const p = at((k % 2 ? -1 : 1) * (sd / 2 + mr * .4), (k < 2 ? -1 : 1) * sd * .5), Y = g + h * .8; B.box(p[0], g - 3, p[1], mr * 1.35, h * .8 + 3, mr * 1.35, tx, tz, st, seed, 0, g); B.cyl(p[0], Y, p[1], mr * 1.2, mr, 1.5, 10, st, seed, 0, g, mh); B.cyl(p[0], Y + 1.5, p[1], mr, mr * .86, mh * .72 - 1.5, 10, st, seed, 0, g, mh);
      for (const q of sd > 18 ? [.46, .72] : [.7]) { const y = Y + mh * q; B.cyl(p[0], y - 1.1, p[1], mr, mr * 1.75, 1.1, 10, st, seed, 0, y - 3, 6); B.cyl(p[0], y, p[1], mr * 1.75, mr * 1.75, .8, 10, st, seed, 0, y - 2, 6); B.cyl(p[0], y - .16, p[1], mr * 1.8, mr * 1.8, .16, 10, M.GREEN, seed, 0); }
      B.cyl(p[0], Y + mh * .72, p[1], mr * .72, mr * .68, mh * .1, 10, st, seed, 0, g + 6, mh); B.cyl(p[0], Y + mh * .82, p[1], mr * .95, .05, mh * .19, 10, M.LEAD, seed, 0); B.cyl(p[0], Y + mh * 1.01, p[1], .1, .02, 1.1, 4, M.WHITE, 40, 0); tops.push([p[0], Y + mh * .66, p[1]]); }
    if (nm >= 2 && sd > 26) { const [a, b] = tops, L = Math.hypot(a[0] - b[0], a[2] - b[2]), rx = tx, rz = tz; S.add(slot('SEVELİM SEVİLELİM'), (a[0] + b[0]) / 2, a[1] - 1, (a[2] + b[2]) / 2, rx, rz, L * .86, 3.4, [255, 214, 130], [0, 0, 0], 1, .9); }
  }
  function station(p, o, R) { // akaryakıt istasyonu
    const s = p[0], sd = p[1] < 0 ? -1 : 1, d = fuelPos(p); if (track.isBridge(s) && G(s, d) < track._l(track.Y, s) - 3) return; const f = track.pos(s, d, {}), g = Math.max(G(s, d), G(s, d - sd * 6)) + .02, tx = f.tx, tz = f.tz, nx = f.nx * sd, nz = f.nz * sd, x = f.x - o.x, z = f.z - o.z, nm = brand(p[3]), sl = slot(nm) || slot('24 SAAT');
    const hues = { OPET: [152, [20, 60, 170]], SHELL: [36, [200, 20, 20]], 'PETROL OFİSİ': [250, [190, 16, 30]], BP: [92, [10, 120, 50]], TOTALENERGİES: [2, [210, 30, 40]], AYTEMİZ: [22, [230, 110, 10]], LUKOIL: [252, [200, 20, 30]], 'TÜRKİYE PETROLLERİ': [250, [200, 20, 30]] }, H = hues[nm] || [Math.floor(R() * 255), [20, 60, 140]];
    const W = 12, D = 6.5, y = g + 5.3; B.box(x, g - 2, z, 21, 2.04, 13, tx, tz, M.PLAIN, 3, 150, g - 3); B.box(x, y, z, W, .95, D, tx, tz, M.HUE, H[0], 90, y, false); // tava, alın bandı
    B.box(x, y - .06, z, W - .15, .1, D - .15, tx, tz, M.WHITE, 2, 0, y, true); B.box(x, y + .82, z, W + .06, .16, D + .06, tx, tz, M.WHITE, 2, 0, y);
    for (const a of [-7, 0, 7]) { for (const b of [-3, 3]) { const X = x + tx * a + nx * b, Z = z + tz * a + nz * b; B.box(X, g, Z, .2, 5.3, .2, tx, tz, M.TANK, 1, 160, g); } const X = x + tx * a, Z = z + tz * a; for (const b of [-3, 3]) { const u = X + nx * b, w = Z + nz * b; B.box(u, g, w, 1.9, .18, .6, tx, tz, M.PLAIN, 1, 220, g); for (const e of [-.9, .9]) { B.box(u + tx * e, g + .15, w + tz * e, .42, 1.75, .28, tx, tz, M.TANK, 1, 230, g); B.box(u + tx * e, g + 1.5, w + tz * e, .43, .3, .29, tx, tz, M.HUE, H[0], 200, g); } } }
    { const X = x + nx * 14, Z = z + nz * 14; B.box(X, g - 1.5, Z, 9, 5.3, 3.6, tx, tz, M.SHOP, 60, 90, g); B.box(X - nx * .1, g + 3.05, Z - nz * .1, 9.1, .85, 3.75, tx, tz, M.HUE, H[0], 80, g); }
    // yazılar: yoldan okunur (sağ yön = up x normal, normal yola bakar)
    const rnx = -nx, rnz = -nz, rx = rnz, rz = -rnx; S.add(sl, x - nx * (D + .12), y + .47, z - nz * (D + .12), rx, rz, 7, .8, [255, 255, 255], H[1], 0, .86);
    for (const e of [-1, 1]) S.add(sl, x + tx * e * (W + .12), y + .47, z + tz * e * (W + .12), tz * e, -tx * e, 5.5, .8, [255, 255, 255], H[1], 0, .86);
    const dT = track.outer(s, sd) + 6.2, q = track.pos(s - sd * 16, dT * sd, {}), X = q.x - o.x, Z = q.z - o.z, gy = G(s - sd * 16, dT * sd); B.box(X, gy - 1, Z, .18, 10.4, 1.35, tx, tz, M.METAL, 1, 160, gy); // fiyat totemi: trafiğe bakar
    for (const e of [-1, 1]) { const rxx = tz * e, rzz = -tx * e, u = X + tx * e * .22, w = Z + tz * e * .22; S.add(sl, u, gy + 8.4, w, rxx, rzz, 2.6, 1.7, [255, 255, 255], H[1], 0, .8); S.add(slot('95 OKTAN 54,20'), u, gy + 6.7, w, rxx, rzz, 2.6, .95, [255, 70, 50], [12, 12, 16], 0, .8); S.add(slot('MOTORİN 55,87'), u, gy + 5.6, w, rxx, rzz, 2.6, .95, [255, 190, 60], [12, 12, 16], 0, .8); S.add(slot('LPG 28,95'), u, gy + 4.5, w, rxx, rzz, 2.6, .95, [90, 255, 120], [12, 12, 16], 0, .8); }
  }
  const mosq = new Map(); world.mosque.forEach(m => { const c = m[2] / 250 | 0; (mosq.get(c) || mosq.set(c, []).get(c)).push(m); });
  function buildReal(i, s0, s1) {
    const list = world.bld[i] || [], o = { x: track.X[Math.min(N - 1, i * 25)], z: track.Z[Math.min(N - 1, i * 25)] }, R = rng(i * 7919 + 13); B.reset(); S.reset(); let nBal = 0, nShop = 0; const ur = urb(s0);
    for (let j = 0; j < list.length; j++) {
      if (B.full) break; const b = list[j], c = cen[i][j]; let type = b[0]; if (skipB.has(key(i, j)) || isOwned(o.x + c[0], o.z + c[1])) continue; const seed = h2(i * 131 + 7, j) * 255 | 0, H = Math.max(3, b[1] / 10), A = Math.abs(c[2]);
      track.project(o.x + c[0], o.z + c[1], s0 + 125, pr); const S0 = pr.s, D0 = pr.d, sd = D0 < 0 ? -1 : 1, aD = Math.abs(D0);
      if (type === 6) { let dup = false; for (let q = i - 1; q <= i + 1 && !dup; q++) for (const m of mosq.get(q) || []) if (Math.hypot(m[0] - o.x - c[0], m[1] - o.z - c[1]) < 45) dup = true; if (!dup && A > 60) mosque(c[0], c[1], G(S0, D0), A, b[3] || '', 0, seed, R); continue; }
      const p = b[2], n = Math.min(60, p.length / 2); for (let k = 0; k < n; k++) { const q = c[2] > 0 ? k : n - 1 - k; px[k] = p[q * 2] / 10; pz[k] = p[q * 2 + 1] / 10; }
      const sg = signOf.get(key(i, j)); if (type === 0) type = H > 34 ? (seed & 1 ? 4 : 0) : A > 2600 && H < 20 ? (h2(seed, 5) > .5 ? 5 : 3) : A > 900 && H < 9 ? 3 : A < 190 && H < 8 && ur < .6 ? 2 : seed & 1; if (sg) { if (sg[1] === 'mall' && A > 350) type = 5; else if (sg[1] === 'hospital') type = 7; else if (sg[1] === 'hotel' && type < 2) type = 0; } else if (type === 1) type = seed & 1;
      const g = G(S0, D0); let gm = g; for (let k = 0; k < n; k += n > 10 ? 3 : 1) { const dx = px[k] - c[0], dz = pz[k] - c[1]; gm = Math.min(gm, G(S0 + dx * pr.tx + dz * pr.tz, D0 + dx * pr.nx + dz * pr.nz)); }
      const y1 = g + H, y0 = gm - 1.5, nr = aD < 165, tile = n === 4 && type < 3 && H < 17 && (type === 2 || h2(seed, 91) < .5), par = !tile && nr && H > 5 ? .9 : 0;
      let front = -1, fL = 0;
      for (let k = 0; k < n; k++) {
        const q = (k + 1) % n, ax = px[k], az = pz[k], bx = px[q], bz = pz[q], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez); if (L < .1) continue; const nx = ez / L, nz = -ex / L, face = -sd * (nx * pr.nx + nz * pr.nz), da = D0 + (ax - c[0]) * pr.nx + (az - c[1]) * pr.nz, db = D0 + (bx - c[0]) * pr.nx + (bz - c[1]) * pr.nz;
        if (face > .55 && L > fL) { fL = L; front = k; } const shop = type < 2 && L > 4 && ur > .42 && aD < 130 && face > .3 && H > 6 && h2(seed, 33) < .82 ? 1 : 0;
        B.wall(ax, az, bx, bz, y0, y1, g, H, type, seed, lampLvl(S0, da, nx, nz, sd), lampLvl(S0, db, nx, nz, sd), shop);
        if (par) B.wall(bx, bz, ax, az, y1 - par, y1, g, H, M.PLAIN, seed, 20, 20);
        if (shop && nShop < 150 && aD < 115) { const sb = Math.max(1, Math.floor(L / 4.8 + .5)), w = L / sb; for (let t = 0; t < sb && nShop < 150; t++) { const h = h2(seed * 31 + t, k + j * 7); if (h < .14) continue; const u = (t + .5) / sb, X = ax + ex * u + nx * .16, Z = az + ez * u + nz * .16, T = SHOPS[h * 9973 % SHOPS.length | 0], neon = h2(seed + t, 51) < .3; nShop++;
          S.add(slot(T), X, g + 3.55, Z, nz, -nx, w * .93, .84, neon ? WARM[2 + (h * 877 | 0) % 4] : WARM[(h * 877 | 0) % 2], neon ? [10, 10, 14] : BGS[(h * 7919 | 0) % BGS.length], neon ? 0 : 0, .78);
          if (h2(seed + t * 3, 52) < .20 && L > 5 && H > 8) { const bh = 3.4, X2 = ax + ex * (t + .08) / sb + nx * .75, Z2 = az + ez * (t + .08) / sb + nz * .75; S.add(slot(T), X2, g + 6.4, Z2, 0, 0, bh, .95, WARM[(h * 379 | 0) % 6], h > .6 ? BGS[(h * 97 | 0) % 9] : [8, 8, 12], 0, .74, [nx, 0, nz, 1]); }
          if (h2(seed + t, 53) < .3 && aD < 80) { const o0 = B.nv, a0 = t / sb + .03 / sb, a1 = (t + 1) / sb - .03 / sb, hu = h * 255 | 0; for (const [e, y, ot] of [[a0, 3.1, .1], [a1, 3.1, .1], [a1, 2.6, 1.3], [a0, 2.6, 1.3]]) B.v(ax + ex * e + nx * ot, g + y, az + ez * e + nz * ot, nx * .3, .9, nz * .3, 0, 3, 1, 3, M.BALC, hu, 90, 0); B.tri(o0, o0 + 1, o0 + 2); B.tri(o0, o0 + 2, o0 + 3); B.tri(o0, o0 + 2, o0 + 1); B.tri(o0, o0 + 3, o0 + 2); } } }
        // çıkma balkonlar (gölgelendiricideki sütun düzeniyle aynı ızgara)
        if (type < 2 && aD < 78 && face > .2 && L > 6 && H > 6.5 && nBal < 260) { const lv = lampLvl(S0, (da + db) / 2, nx, nz, sd), gf = shop ? 4.1 : 3.1, bwT = 3 + 1.1 * hashGL(seed, 9), nc = Math.max(1, Math.floor(L / bwT + .5)), bw = L / nc, nf = Math.max(1, Math.floor((H - gf - .95) / 3 + .5)), fh = Math.max(1.6, (H - gf - .95) / nf); for (let u = 0; u < nc; u++) if (hashGL(u * 1.7 + seed, seed * .37) >= .58) for (let f = 0; f < nf && nBal < 260; f++) { nBal++; const m = (u + .5) / nc; B.box(ax + ex * m + nx * .55, g + gf + f * fh - .12, az + ez * m + nz * .55, bw * .46, 1.08, .56, ex / L, ez / L, M.BALC, seed, lv, g + gf + f * fh - .12, true); } }
      }
      // çatı
      if (tile) { roofHip(n, y1, seed, H, g); if (nr && h2(seed, 71) < .5) rooftop(c, y1 + 1.4, A, seed, .5); }
      else { const o0 = B.nv, ry = y1 - par; for (let k = 0; k < n; k++) B.v(px[k], ry, pz[k], 0, 1, 0, px[k], pz[k], 1, 1, M.ROOF, seed, 25, 0); if (n === 4) { fan(o0); } else { con.length = 0; for (let k = 0; k < n; k++) con.push(new THREE.Vector2(px[k], pz[k])); for (const t of THREE.ShapeUtils.triangulateShape(con, [])) tri(o0 + t[0], o0 + t[1], o0 + t[2]); } if (nr && A > 70 && type !== 3) rooftop(c, ry, A, seed, 1); }
      // tabela: çatı harfleri ya da cephe panosu
      if (sg && slot(sg[0]) && front >= 0 && aD < 330) { const k = front, q = (k + 1) % n, ax = px[k], az = pz[k], ex = px[q] - ax, ez = pz[q] - az, L = fL, nx = ez / L, nz = -ex / L, sl = slot(sg[0]), big = sg[1] === 'mall', th = clamp(L * .8 / sl.asp, .8, big ? 6 : 3.2) * (aD > 120 ? 1.15 : 1), w = Math.min(th * sl.asp, Math.max(L, 12) * 1.05), hh = w / sl.asp, X = ax + ex * .5, Z = az + ez * .5, fg = sg[1] === 'hospital' ? [255, 60, 60] : sg[1] === 'hotel' ? [255, 196, 90] : WARM[seed % 6];
        if (big && H > hh + 6) { S.add(sl, X + nx * .3, y1 - hh * .5 - 1.6, Z + nz * .3, nz, -nx, w * 1.12, hh * 1.35, [255, 255, 255], BGS[seed % 9], 0, .72); }
        else { S.add(sl, X + nx * .1, y1 + hh * .55 + .5, Z + nz * .1, nz, -nx, w * 1.02, hh * 1.05, fg, [0, 0, 0], 1, .95); B.box(X, y1 - .3, Z, w * .5, .9, .07, ex / L, ez / L, M.METAL, 1, 30, y1); }
        if (sg[1] === 'hospital') B.box(X + nx * .4, y1 - 2.6, Z + nz * .4, 1.1, .5, .12, ex / L, ez / L, M.RED, 1, 0, y1), B.box(X + nx * .4, y1 - 3.1, Z + nz * .4, .32, 1.5, .12, ex / L, ez / L, M.RED, 1, 0, y1); }
    }
    for (const m of mosq.get(i) || []) if (!isOwned(m[0], m[1])) mosque(m[0] - o.x, m[1] - o.z, G(m[2], m[3]), m[4], m[5] || '', m[7], h2(i, m[3]) * 255 | 0, R);
    for (const p of fuel.get(i) || []) { const q = track.pos(p[0], p[1], {}); if (!isOwned(q.x, q.z)) station(p, o, R); }
    if (!B.nv) return null; const G0 = new THREE.Group(), m = new THREE.Mesh(B.finish(), bMat); G0.add(m); const sg = S.finish(); if (sg) { const q = new THREE.Mesh(sg, sMat); q.renderOrder = 3; G0.add(q); } G0.position.set(o.x, 0, o.z); return G0;
  }
  const hashGL = (x, y) => { const fr = v => v - Math.floor(v); let a = fr(x * .1031), b = fr(y * .1031), c = fr(x * .1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
  const tri = (a, b, c) => { const P = B.p, cr = (P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]) - (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3] - P[a * 3]); cr < 0 ? B.tri(a, b, c) : B.tri(a, c, b); }, fan = o => { tri(o, o + 1, o + 2); tri(o, o + 2, o + 3); };
  function roofHip(n, y, seed, H, g) { // kırma çatı, 40 cm saçak
    const L0 = Math.hypot(px[1] - px[0], pz[1] - pz[0]), L1 = Math.hypot(px[2] - px[1], pz[2] - pz[1]), r = L0 >= L1 ? 0 : 1, ix = [r, r + 1, (r + 2) & 3, (r + 3) & 3], W = Math.min(L0, L1), LL = Math.max(L0, L1), cx = (px[0] + px[1] + px[2] + px[3]) / 4, cz = (pz[0] + pz[1] + pz[2] + pz[3]) / 4, X = [], Z = []; for (const k of ix) { const dx = px[k] - cx, dz = pz[k] - cz, l = Math.hypot(dx, dz) || 1, e = 1 + .6 / l; X.push(cx + dx * e); Z.push(cz + dz * e); }
    const t = clamp(W / LL * .5, .1, .5), h = W * .24, ax = lerp((X[0] + X[3]) / 2, (X[1] + X[2]) / 2, t), az = lerp((Z[0] + Z[3]) / 2, (Z[1] + Z[2]) / 2, t), bx = lerp((X[0] + X[3]) / 2, (X[1] + X[2]) / 2, 1 - t), bz = lerp((Z[0] + Z[3]) / 2, (Z[1] + Z[2]) / 2, 1 - t), yh = y + h;
    const f = (V, el) => { const a = V[0], b = V[1], ex = b[0] - a[0], ez = b[2] - a[2], l = Math.hypot(ex, ez) || 1, nx = ez / l * .43, nz = -ex / l * .43, o = B.nv; for (const v of V) B.v(v[0], v[1], v[2], nx, .9, nz, (v[0] - a[0]) * ex / l + (v[2] - a[2]) * ez / l, (v[1] - y) * 2.5, l, 5, M.TILE, seed, 30, 0); tri(o, o + 1, o + 2); if (V.length > 3) tri(o, o + 2, o + 3); };
    f([[X[0], y, Z[0]], [X[1], y, Z[1]], [bx, yh, bz], [ax, yh, az]]); f([[X[1], y, Z[1]], [X[2], y, Z[2]], [bx, yh, bz]]); f([[X[2], y, Z[2]], [X[3], y, Z[3]], [ax, yh, az], [bx, yh, bz]]); f([[X[3], y, Z[3]], [X[0], y, Z[0]], [ax, yh, az]]);
  }
  function rooftop(c, y, A, seed, k) { // su depoları, güneş enerjisi, çanak anten, asansör kulesi
    const r = Math.sqrt(A) * .28, q = (n) => (h2(seed, n) - .5) * 2 * r; if (k === 1 && A > 110) B.box(c[0] + q(1), y, c[1] + q(2), 1.6, 2.4, 1.9, 1, 0, M.PLAIN, seed, 25, y - 4);
    const nt = 1 + (h2(seed, 3) * 3 | 0); for (let t = 0; t < nt; t++) { const x = c[0] + q(10 + t), z = c[1] + q(20 + t); if (h2(seed, 30 + t) < .5) { B.box(x, y + .5, z, .95, .05, .7, 1, 0, M.SOLAR, seed, 20, y); B.cyl(x, y + .9, z - .7, .3, .3, .55, 6, M.TANK, seed, 40, y - 3); } else B.cyl(x, y + .1, z, .6, .6, 1.3, 7, M.TANK, seed, 40, y - 3); }
    if (h2(seed, 40) < .6) B.box(c[0] + q(41), y, c[1] + q(42), .03, 3.2, .03, 1, 0, M.METAL, seed, 20, y); if (h2(seed, 43) < .6) { const x = c[0] + q(44), z = c[1] + q(45); B.box(x, y, z, .03, 1, .03, 1, 0, M.METAL, seed, 20, y); B.cyl(x, y + .9, z, .1, .5, .18, 7, M.TANK, seed, 40, y - 3); }
  }
  stream('bld', { size: 250, ahead: 1900, behind: 450, build: buildReal });

  // ================================================== arka mahalleler (gerçek veri kuşağının ötesi, arazi sınıfına göre)
  stream('fill', { size: 250, ahead: 2000, behind: 300, build(i, s0) {
    const ur = urb(s0); if (ur < .06) return null; const o = origin(s0), R = rng(i * 104729 + 5), f = {}, oc = occupancy(i); B.reset(); let row = 0;
    for (let sd = -1; sd < 2; sd += 2) for (let d = ur > .42 ? 108 : 292; d < 1560; d += 21 + d * .022, row++) for (let s = s0 + R() * 8; s < s0 + 250;) {
      const w = 11 + R() * 12 + d * .006, dp = 10 + R() * 7, S1 = s + w / 2; s += w + (R() < .22 ? 13 : 2.5) + d * .004; const D = sd * (d + R() * 9), l = LC(S1, D), r = R(), r2 = R(), r3 = R(); if (B.full) break;
      if (l === 1 || r > (l === 9 || l === 8 ? .93 : l === 0 || l === 6 ? .90 : l === 2 || l === 4 ? 0 : .06) * smooth(.04, .7, ur)) continue;
      track.frame(S1, f); const x = f.x + f.nx * D, z = f.z + f.nz * D; if (d > 330) { near(x, z, S1, 14); if (Math.abs(pr.d) < d - 45) continue; } const g = G(S1, D); if (g < .4) continue; if (isOwned(x, z, 10)) continue; if (d < 300) { if (r2 < .3) continue; let hit = 0; for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) hit |= isOcc(oc, i, clamp(S1 + a * w * .7, s0, s0 + 249), D + b * 11); if (hit) continue; }
      const H = l === 6 ? 7 + r2 * 7 : ur < .45 ? 6 + r2 * 9 : 10 + r2 * 10 + (r3 > .93 ? 22 * r2 : 0), type = l === 6 ? (r3 < .7 ? 3 : 4) : H > 28 && r2 > .7 ? 4 : r3 * 2 | 0, a = (vnoise(x / 260, z / 260) - .5) * 1.4, ca = Math.cos(a), sa = Math.sin(a), tx = f.tx * ca - f.tz * sa, tz = f.tz * ca + f.tx * sa, X = x - o.x, Z = z - o.z, seed = r3 * 9973 % 255 | 0, hx = w / 2, hz = dp / 2;
      const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [X + tx * hx * p - tz * hz * q, Z + tz * hx * p + tx * hz * q]); for (let k = 0; k < 4; k++) { const A = P[k], C = P[(k + 1) & 3], nx = C[1] - A[1], nz = A[0] - C[0]; if ((nx * f.nx + nz * f.nz) * sd < w * .45) B.wall(A[0], A[1], C[0], C[1], g - 5, g + H, g, H, type, seed, 0, 0); }
      const hip = H < 17 && type < 2 && r2 < .55, o0 = B.nv; if (hip) { for (let k = 0; k < 4; k++) { px[k] = P[k][0]; pz[k] = P[k][1]; } roofHip(4, g + H, seed, H, g); } else { for (const p of P) B.v(p[0], g + H, p[1], 0, 1, 0, p[0], p[1], 1, 1, M.ROOF, seed, 10, 0); fan(o0); }
    }
    if (!B.nv) return null; const m = new THREE.Mesh(B.finish(), bMat); m.position.set(o.x, 0, o.z); return m;
  } });

  // ================================================== gerçek yüksek yapılar + ufuk ışık halısı (1 km'lik parçalar)
  const tallBy = new Map(); world.tall.forEach(t => { const c = clamp(t[2] / 1000 | 0, 0, 200); (tallBy.get(c) || tallBy.set(c, []).get(c)).push(t); });
  stream('tall', { size: 1000, ahead: 4300, behind: 900, build(i, s0) {
    const o = origin(s0), R = rng(i * 31337 + 3), G0 = new THREE.Group(); G0.position.set(o.x, 0, o.z); B.reset(); S.reset(); const P = [], C = [], pt = (x, y, z, r, g, b, s) => { P.push(x, y, z); C.push(r, g, b, s); };
    for (const t of tallBy.get(i) || []) { if (B.full) break; if (isOwned(t[0], t[1])) continue; const [x, z, s, d, w, l, an, H, gy, name] = t, tx = Math.cos(an), tz = -Math.sin(an), X = x - o.x, Z = z - o.z, seed = h2(x, z) * 255 | 0, type = H > 90 || w * l > 900 || name && /plaza|tower|kule|ofis|office|bank|holding|merkez/i.test(name) ? 4 : seed % 3 ? 0 : 4, g = Math.min(gy, G(clamp(s, 0, LMAX), clamp(d, -1600, 1600)) + 4), sh = H > 70 && seed % 4 === 0;
      if (sh) { B.box(X, g - 8, Z, w / 2, H * .82 + 8, l / 2, tx, tz, type, seed, 0, g); B.box(X, g + H * .82, Z, w * .38, H * .18, l * .38, tx, tz, type, seed, 0, g); } else { B.box(X, g - 8, Z, w / 2, H + 8, l / 2, tx, tz, type, seed, 0, g); B.box(X, g + H, Z, w * .22, 3.4, l * .22, tx, tz, M.PLAIN, seed, 0, g + H); }
      // B.box duvarları v=y-g kullanır, H parametresi kutu yüksekliğidir; kat ızgarası tutarlı
      pt(X, g + H + 4.5, Z, 1, .05, .03, 2.1); if (H > 75) for (const [a, b] of [[1, 1], [-1, -1]]) pt(X + tx * w * .5 * a - tz * l * .5 * b, g + H + 1, Z + tz * w * .5 * a + tx * l * .5 * b, 1, .05, .03, 1.7);
      const nm = name && slot(brand(name)); if (nm && name.length > 3) { const sd = d < 0 ? -1 : 1, f = track.frame(clamp(s, 0, LMAX), {}), c = [[tx, tz, w / 2, l], [-tx, -tz, w / 2, l], [-tz, tx, l / 2, w], [tz, -tx, l / 2, w]]; let b = c[0], bv = -9; for (const q of c) { const v = -sd * (q[0] * f.nx + q[1] * f.nz); if (v > bv) { bv = v; b = q; } } const wd = Math.min(b[3] * .95, 5.5 * nm.asp); S.add(nm, X + b[0] * (b[2] + .5), g + H - wd / nm.asp * .7 - .5, Z + b[1] * (b[2] + .5), b[1], -b[0], wd, wd / nm.asp, WARM[seed % 6], [0, 0, 0], 1, .98); } }
    for (const t of world.towers) if (t[2] >= s0 && t[2] < s0 + 1000 && !isOwned(t[0], t[1])) { const X = t[0] - o.x, Z = t[1] - o.z, g = t[5] - 2, H = t[4] || 40; B.cyl(X, g, Z, 2.4 + H * .012, .7, H * .72, 8, M.PLAIN, 9, 0, g, H); B.cyl(X, g + H * .72, Z, .55, .12, H * .28, 6, M.METAL, 9, 0, g, H); for (const k of [.4, .72, 1]) pt(X, g + H * k + 1, Z, 1, .05, .03, 2.4); }
    // ışık halısı
    const ur = urb(s0 + 500), n = 1500 * smooth(.05, .8, ur) + 60 | 0, f = {}; for (let k = 0; k < n; k++) { const s = s0 + R() * 1000, sd = R() < .5 ? -1 : 1, D = 330 + Math.pow(R(), .95) * 4000, c1 = LC(s, sd * Math.min(D, 1600)), rr = R(), r2 = R(), r3 = R(); if (c1 === 1 && (D < 1600 || rr > .015)) continue; if ((c1 === 2 || c1 === 5 || c1 === 4 || c1 === 7) && rr > .16) continue; track.frame(s, f); const x = f.x + f.nx * D * sd, z = f.z + f.nz * D * sd; near(x, z, s, 28); if (Math.abs(pr.d) < 300) continue; if (Math.abs(pr.d) < 1600 && LC(pr.s, pr.d) === 1) continue; const dd = clamp(pr.d, -1600, 1600); let y = c1 === 1 ? 3 : Math.max(0, G(pr.s, dd)) + 5 + r2 * 9 + (r2 > .9 ? 25 * r3 : 0); if (c1 !== 1) y += Math.max(0, Math.abs(pr.d) - 1600) * .012 * (1 + vnoise(x / 700, z / 700) * 2.5);
      const q = R(); q < .6 ? pt(x - o.x, y, z - o.z, 1, .56, .22, .5 + r3 * .7) : q < .9 ? pt(x - o.x, y, z - o.z, 1, .85, .62, .45 + r3 * .6) : q < .97 ? pt(x - o.x, y, z - o.z, .66, .85, 1, .5 + r3 * .6) : pt(x - o.x, y, z - o.z, r3 > .5 ? .2 : 1, .42, r3 > .5 ? 1 : .5, .7); }
    if (B.nv) G0.add(new THREE.Mesh(B.finish(), bMat)); const sg = S.finish(); if (sg) { const q = new THREE.Mesh(sg, sMat); q.renderOrder = 3; G0.add(q); }
    if (P.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(C, 4)); g.computeBoundingSphere(); const q = new THREE.Points(g, pMat); q.renderOrder = 2; G0.add(q); } return G0;
  } });

  // ================================================== ağaçlar, çalılar, ara sokak lambaları
  const mx = new THREE.Matrix4(), qt = new THREE.Quaternion(), vp = new THREE.Vector3(), vs = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  stream('green', { size: 250, ahead: 1300, behind: 300, build(i, s0, s1) {
    const o = origin(s0), R = rng(i * 65537 + 11), oc = occupancy(i), f = {}, A = [[], []], ur = urb(s0); const yng = s0 + 125, dk = world.cross.filter(c => c[0] > s0 - 90 && c[0] < s1 + 90), under = (s, d) => { for (const c of dk) if (d > c[5] - 4 && d < c[6] + 4 && Math.abs(s - c[0] - d * Math.tan(clamp(Math.atan(Math.tan(c[2])), -1.2, 1.2))) < c[3] / 2 + 5) return true; return false; };
    const put = (k, s, d, h, wd) => { if (s >= s1 || s < s0 || isOcc(oc, i, s, d) || h > 3 && under(s, d)) return; const sd = d < 0 ? -1 : 1, e = track.outer(s, sd), a = Math.abs(d), br = track.isBridge(s), gy = G(s, d); if (gy < .5 || a < e + 5 || (br && a < e + 12)) return; track.frame(s, f); const ld = a - lampAt(s, sd), sx = (s % 40) - 20, lv = br ? 0 : clamp(1.3 * Math.exp(-(ld * ld + sx * sx * .5) / 700) + (ur > .4 ? .13 * R() : .015), 0, 1); A[k].push(f.x + f.nx * d - o.x, gy - .1, f.z + f.nz * d - o.z, h, wd, R(), lv, R()); };
    for (const sd of [-1, 1]) {
      const e0 = track.outer(yng, sd), sv = ur > .34; for (let s = s0 + R() * 6; s < s1; s += 9 + R() * 11) { const e = track.outer(s, sd), l = LC(s, sd * (e + 20)), w = R(); if (w < (sv ? .62 : .34)) put(l === 2 && R() < .6 ? 1 : 0, s, sd * (e + 6.2 + R() * .8), 5.5 + R() * 4.5, 1); else if (w < .9) for (let q = 0; q < 3; q++) put(0, s + q * 1.6, sd * (e + 5.6 + R() * 1.2), 1.7 + R() * .8, 1.6); }
      for (let q = 0; q < 330; q++) { const d = e0 + 19 + Math.pow(R(), 1.35) * 400, s = s0 + R() * 250, l = LC(s, sd * d), p = l === 2 ? 1 : l === 3 ? .5 : l === 4 ? .6 : l === 7 ? .4 : l === 5 ? .06 : l === 1 ? 0 : l === 6 || l === 8 ? .05 : ur < .3 ? .09 : .16; if (R() > p) continue; const con = l === 4 ? R() < .75 : l === 2 ? R() < .55 : R() < .14; put(con ? 1 : 0, s, sd * d, con ? 8 + R() * 8 : 6 + R() * 6, l === 4 && con ? .5 : 1); }
    }
    const G0 = new THREE.Group(); G0.position.set(o.x, 0, o.z);
    for (let k = 0; k < 2; k++) { const a = A[k], n = a.length / 8; if (!n) continue; const m = new THREE.InstancedMesh(tG[k], trMat, n); for (let j = 0; j < n; j++) { const q = j * 8, h = a[q + 3], w = h * a[q + 4]; vp.set(a[q], a[q + 1] - (a[q + 4] > 1.2 ? h * .35 : 0), a[q + 2]); mx.compose(vp, qt.setFromAxisAngle(UPV, a[q + 7] * 6.283), vs.set(w, h, w)); m.setMatrixAt(j, mx); m.setColorAt(j, col.setRGB(a[q + 5], a[q + 6], a[q + 7])); } m.computeBoundingSphere(); G0.add(m); }
    return G0;
  } });

  stream('lamp', { size: 500, ahead: 2300, behind: 300, build(i, s0, s1) {
    const ur = urb(s0 + 250); if (ur < .2) return null; const o = origin(s0), R = rng(i * 65537 + 19), f = {}, L = [];
    for (const sd of [-1, 1]) { for (let s = Math.ceil((s0 - 8) / 36) * 36 + 8; s < s1; s += 36) if (s >= s0 && service(s, sd)) L.push([s, sd * (track.outer(s, sd) + 16.6), 1]); for (let q = 0; q < 95 * ur; q++) { const s = s0 + R() * (s1 - s0), d = sd * (track.outer(s, sd) + 32 + R() * 330), l = LC(s, d), c = s / 250 | 0; if (l !== 1 && l !== 2 && l !== 4 && !isOcc(occupancy(c), c, s, d)) L.push([s, d, R()]); } }
    if (!L.length) return null; const m = new THREE.InstancedMesh(slG, slM, L.length); let j = 0; for (const [s, d, r] of L) { track.frame(s, f); const y = G(s, d); if (y < .4) continue; mx.makeTranslation(f.x + f.nx * d - o.x, y, f.z + f.nz * d - o.z); m.setMatrixAt(j, mx); m.setColorAt(j++, r > .62 ? col.setRGB(1, .82, .56) : col.setRGB(1, .60, .26)); } m.count = j; m.position.set(o.x, 0, o.z); m.computeBoundingSphere(); m.renderOrder = 2; return m;
  } });

  // ================================================== su + gökyüzü
  const MW = 64, mask = new Uint8Array(MW * 4), mTex = new THREE.DataTexture(mask, MW, 1); mTex.wrapS = THREE.RepeatWrapping; mTex.magFilter = mTex.minFilter = THREE.LinearFilter; mTex.needsUpdate = true;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000, 1, 1).rotateX(-Math.PI / 2), waterMaterial(ctx, mTex)); water.layers.set(1); water.frustumCulled = false; water.position.y = -.9; water.renderOrder = 1; scene.add(water);
  const sky = skyMesh(ctx); scene.add(sky);
  const hasW = new Uint8Array(Math.ceil(LMAX / 500) + 1); for (let r = 0; r < rows; r++) for (let k = 0; k < no; k++) if (lc[r * no + k] === 1) hasW[r * TS / 500 | 0] = 1;
  let az = 0, curS = 0; function maskStep(n) { const c = ctx.camera.position; for (; n-- > 0; az = (az + 1) % MW) { const a = (az + .5) / MW * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a); let v = 0; for (const D of [180, 420, 800, 1300, 2000, 2900]) { const q = near(c.x + sx * D, c.z + cz * D, curS, 25), l = LC(q.s, clamp(q.d, -1600, 1600)); if (l !== 1) { v = (l === 2 || l === 5 ? .3 : 1) * (.35 + .65 * urb(q.s)) * (1 - D / 5200); break; } } mask[az * 4] = v * 255; mask[az * 4 + 3] = 255; } mTex.needsUpdate = true; }
  ctx.events.on('teleport', e => { curS = e.s; track.frame(e.s, tp); ctx.camera.position.set(tp.x, tp.y + 2, tp.z); maskStep(MW); });

  return {
    ground: G, landClass: LC, perf, water, sky, moon: MOON,
    update() {
      const c = ctx.camera.position; if (ctx.player) curS = ctx.player.s; water.position.x = Math.round(c.x / 64) * 64; water.position.z = Math.round(c.z / 64) * 64;
      const k = curS / 500 | 0; let w = 0; for (let q = -4; q <= 6; q++) w |= hasW[k + q] || 0; water.visible = !!w; if (w) maskStep(1);
      pMat.uniforms.uPx.value = ctx.renderer.domElement.height / 1080; sky.material.uniforms.uGlow.value = .45 + .75 * urb(curS);
    },
  };
}

// Вода. Три слоя волн (крупные, средние, рябь) каждый кадр считаются на видеокарте в текстуры
// смещений и уклонов. По уклонам и их разбросу строятся блики солнца, отражение неба и цвет глубины.
'use strict';
const HULL_GLSL = `
float hullHalf(float z,float y){ // полуширина корпуса, та же формула, что в boat.js
  float t=(z+3.9)/7.6; if(t<0.||t>1.) return -1.;
  float B=t<.62?1.32*pow(max(1.-pow(1.-t/.62,2.2),0.),.82):1.32-.34*pow((t-.62)/.38,2.);
  float S=.74+.34*(1.-t)*(1.-t);
  float K=mix(.12,-.42,smoothstep(0.,.34,t))+.44*smoothstep(.45,1.,t);
  float s=clamp((y-K)/(S-K),0.,1.); return y<K?-1.:B*pow(s,mix(.72,.36,smoothstep(0.,.45,t)));
}`;
class Water {
  constructor(renderer, scene, sky) {
    this.r = renderer; this.sky = sky; const N = 256;
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    const VS = `varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
    // --- генератор волн ---
    this.gen = CASC.map(c => {
      const rt = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
      rt.textures.forEach(x => { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; x.anisotropy = 8; });
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { W: { value: c.w.map(() => new THREE.Vector4()) }, L: { value: c.L } },
        vertexShader: `out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `precision highp float;in vec2 vUv;uniform vec4 W[${NW}];uniform float L;layout(location=0) out vec4 oD;layout(location=1) out vec4 oS;
        void main(){vec2 x=vUv*L;vec3 d=vec3(0.);vec2 s=vec2(0.);vec2 j=vec2(0.);
        for(int i=0;i<${NW};i++){vec4 w=W[i];float k=length(w.xy);float p=dot(w.xy,x)+w.w;float sn=sin(p)*w.z,cs=cos(p)*w.z;
          d.xz-=w.xy/k*sn;d.y+=cs;s-=w.xy*sn;j-=w.xy*w.xy/k*cs;}
        s/=max(vec2(1.)+j,vec2(.45));
        oD=vec4(d,j.x+j.y);oS=vec4(s,s*s);}`,
      });
      return { c, rt, mat };
    });
    // --- пенный след ---
    const mkW = () => new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
    this.wake = [mkW(), mkW()];
    // R — пузырьки, G — затишье за кормой, B и A — смещение
    // поверхности и её вертикальная скорость в мировой сетке 25 см.
    this.clearWake = true;
    this.wakeMat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { t: { value: null }, uBoat: { value: new THREE.Vector4() }, uV: { value: new THREE.Vector4() }, resetWake: { value: true }, dt: { value: 0 }, uT: { value: 0 } }, vertexShader: VS,
      fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec4 uBoat,uV;uniform bool resetWake;uniform float dt,uT;${HULL_GLSL}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float bell(float q){return exp(-q*q);}
      void main(){
        if(resetWake){gl_FragColor=vec4(0.);return;}
        float e=1./512.;vec4 c=texture2D(t,vUv);
        vec4 a=(texture2D(t,vUv+vec2(e,0))+texture2D(t,vUv-vec2(e,0))+texture2D(t,vUv+vec2(0,e))+texture2D(t,vUv-vec2(0,e)))*.25;
        vec2 w=vUv-fract(uBoat.xy/128.);w-=floor(w+.5);w*=128.;
        float cs=uBoat.z,sn=uBoat.w;
        vec2 l=vec2(w.x*cs+w.y*sn,-w.x*sn+w.y*cs);
        // Вода, вытесненная корпусом, расходится к бортам. Пузырьки
        // смещаются в мировых осях и продолжают прежний след на повороте.
        float force=0.;
        if(dot(l,l)<640.&&l.y>1.){
          float spread=.23*smoothstep(1.,4.5,l.y)*exp(-l.y*.087)*min(abs(uV.x),4.);
          float dir=tanh(l.x*2.7);
          vec2 offset=vec2(cs,sn)*spread*dir*dt/128.;
          c.rg=mix(c.rg,texture2D(t,vUv-offset).rg,.78);
          c.rg*=exp(-2.1*spread*(1.-dir*dir)*dt);
        }
        c.rg=mix(c.rg,a.rg,dt*vec2(.86,2.1));
        c.r=max(c.r*exp(-dt*.32)-dt*.012,0.);c.g*=exp(-dt*.17);
        if(dot(l,l)<45.){
          float sg=clamp(abs(uV.x)/3.2,0.,1.32);
          float power=sg*sg*smoothstep(.04,.48,sg);
          float hb=hullHalf(l.y,.095+clamp(l.x*uV.z,-.24,.25));
          float edge=abs(l.x)-max(hb,0.);
          float along=(hb>0.?1.:0.)*smoothstep(-3.7,-2.8,l.y);
          float side=along*bell((edge-.055)/.20)*mix(1.,.23,smoothstep(-2.2,1.9,l.y));
          float stern=bell(l.x/.52)*smoothstep(3.,3.55,l.y)*(1.-smoothstep(3.75,4.55,l.y));
          float noise=.48+.95*h(floor(vUv*512.)+floor(uT*13.));
          float spray=side*1.81+stern*.42;
          c.r=min(c.r+spray*power*noise*dt,1.);
          c.g=min(c.g+(stern*1.65+side*.6)*sg*dt*1.7,1.);
          // Давление у форштевня и у скулы, разрежение в кильватере.
          float bow=bell((l.y+2.62)/.76)*bell((abs(l.x)-.55)/.43);
          float aft=bell((l.y-2.54)/.89)*bell((abs(l.x)-.99)/.46);
          force=power*(2.6*bow+1.9*aft-1.1*stern);
        }
        // Расходимость и поперечные гребни возникают в самой сетке.
        // ω² ≈ g(k0 + k²/k0)/2 вблизи k0 ≈ 3 рад/м, шаг до 50 мс.
        float lap=64.*(a.b-c.b);
        c.a=(c.a+dt*(1.63*lap-14.72*c.b+force))*exp(-.53*dt);
        c.b+=c.a*dt;
        gl_FragColor=c;}`,
    });
    // --- рельеф для цвета воды ---
    const hf = new Uint16Array(HN * HN); for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(bedData[i]);
    this.bedTex = new THREE.DataTexture(hf, HN, HN, THREE.RedFormat, THREE.HalfFloatType); this.bedTex.minFilter = this.bedTex.magFilter = THREE.LinearFilter; this.bedTex.needsUpdate = true;
    this.foamTex = this.makeFoam();
    // --- отражение лодки и берегов ---
    this.refl = new THREE.WebGLRenderTarget(960, 600, { type: THREE.HalfFloatType, samples: 2 });
    this.rCam = new THREE.PerspectiveCamera(); this.rCam.matrixAutoUpdate = false; this.rCam.matrixWorldAutoUpdate = false;
    this.clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), .05);

    this.u = Object.assign({
      D0: { value: this.gen[0].rt.textures[0] }, D1: { value: this.gen[1].rt.textures[0] }, D2: { value: this.gen[2].rt.textures[0] },
      S0: { value: this.gen[0].rt.textures[1] }, S1: { value: this.gen[1].rt.textures[1] }, S2: { value: this.gen[2].rt.textures[1] },
      uBed: { value: this.bedTex }, uCorsica: { value: 0 }, uFoam: { value: this.foamTex }, uWake: { value: null }, uSkyCube: { value: sky.cube.texture }, uRefl: { value: this.refl.texture },
      uBoatInv: { value: new THREE.Matrix4() }, uBoatPos: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Color() }, uSss: { value: new THREE.Color() },
      uFog: { value: .00016 }, uRes: { value: new THREE.Vector2(1, 1) }, uWindK: { value: 1 }, uBurst: { value: 0 },
    }, sky.u);
    const geo = this.grid();
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `
      uniform sampler2D D0,D1,uBed,uWake;uniform vec3 uBoatPos;uniform float uCorsica;varying vec2 vX;varying vec3 vP;varying float vH;varying float vAtt;
      float bedAt(vec2 p){vec2 q=p/${SIZE.toFixed(1)}+.5;return texture2D(uBed,q).r;}
      void main(){vec2 x=position.xz+cameraPosition.xz;float r=length(position.xz);
        float dep=-bedAt(x);vAtt=.12+.88*smoothstep(.2,5.,dep);
        vAtt*=1.-uCorsica*.85*smoothstep(-540.,160.,x.x)*(1.-smoothstep(-10.,125.,x.y));
        float cell=max(r*.0175,.02);float l0=log2(max(cell/(251./256.),1.)),l1=log2(max(cell/(41./256.),1.));
        vec4 a=textureLod(D0,x/251.,l0),b=textureLod(D1,x/41.,l1);
        vec3 d=(a.xyz+b.xyz*(1.-smoothstep(150.,400.,r)))*vAtt*(1.-smoothstep(1500.,3500.,r));
        vec2 wp=x+d.xz;
        float dst=length(wp-uBoatPos.xz);
        if(dst<58.)d.y+=textureLod(uWake,wp/128.,0.).b*(1.-smoothstep(36.,58.,dst));
        vX=x;vec3 p=vec3(x.x,0.,x.y)+d;vP=p;vH=d.y;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `
      uniform sampler2D D0,D1,D2,S0,S1,S2,uBed,uFoam,uWake,uRefl;uniform samplerCube uSkyCube;uniform mat4 uBoatInv;uniform vec3 uBoatPos,uDeep,uSss;uniform float uFog,uWindK,uBurst,uCorsica;uniform vec2 uRes;
      varying vec2 vX;varying vec3 vP;varying float vH;varying float vAtt;
      ${SKY_GLSL}${GUST_GLSL}${HULL_GLSL}
      void main(){
        vec3 lb=(uBoatInv*vec4(vP,1.)).xyz;
        if(lb.y<1.05&&lb.z>-3.85&&lb.z<3.68&&abs(lb.x)<hullHalf(lb.z,lb.y)-.02) discard;
        vec3 toC=cameraPosition-vP;float dist=length(toC);vec3 V=toC/dist;
        float g=gust(vX,uTime)*(1.+uBurst*.8);float gk=clamp(g,.5,1.5);float rip=mix(.45,1.32,smoothstep(.62,1.32,g));
        vec4 s0=texture2D(S0,vX/251.),s1=texture2D(S1,vX/41.),s2=texture2D(S2,vX/7.3);
        // второй, повёрнутый образец ряби убирает повторяемость
        vec2 xr=mat2(.8,.6,-.6,.8)*vX;vec4 s3=texture2D(S2,xr/11.9+.37);vec2 s3r=mat2(.8,-.6,.6,.8)*s3.xy;
        vec4 wk=vec4(0.);vec2 wg=vec2(0.);float bd=length(vP.xz-uBoatPos.xz);
        if(bd<58.){
          float e=1./512.;vec2 q=vP.xz/128.;float f=1.-smoothstep(36.,58.,bd);
          wk=texture2D(uWake,q)*f;
          vec2 dx=texture2D(uWake,q+vec2(e,0)).rb-texture2D(uWake,q-vec2(e,0)).rb;
          vec2 dz=texture2D(uWake,q+vec2(0,e)).rb-texture2D(uWake,q-vec2(0,e)).rb;
          wg=(2.*vec2(dx.y,dz.y)+.11*vec2(dx.x,dz.x))*f;
        }
        float calm=1.-.55*clamp(wk.g,0.,1.);
        float a2=rip*calm*mix(.55,1.,vAtt);
        vec2 slope=(s0.xy+s1.xy*mix(.8,1.12,smoothstep(.7,1.3,g)))*vAtt+(s2.xy*.72+s3r*.5)*a2+wg;
        vec2 var=max(s0.zw-s0.xy*s0.xy,0.)+max(s1.zw-s1.xy*s1.xy,0.)+(max(s2.zw-s2.xy*s2.xy,0.)*.52+max(s3.zw-s3.xy*s3.xy,0.)*.25)*a2*a2;
        // уклон дальних волн, усреднённый по пикселю
        var+=vec2(.00055+.0011*rip*uWindK);
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
        float nv=dot(n,V);if(nv<.03){n=normalize(n+V*(.03-nv)*1.05);nv=.03;}
        float sig=sqrt(var.x+var.y);
        float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sig))/(1.+22.7*pow(sig,1.5));F=clamp(F,0.,1.);
        // --- отражение ---
        vec3 R=reflect(-V,n);R.y=abs(R.y)+sig*.22;R=normalize(R);
        vec3 sky=textureLod(uSkyCube,R,clamp(log2(1.+sig*42.),0.,5.)).rgb;
        vec2 suv=gl_FragCoord.xy/uRes;vec2 off=(mat3(viewMatrix)*vec3(n.x,0.,n.z)).xy;
        vec4 rf=texture2D(uRefl,vec2(suv.x+off.x*.10,suv.y-abs(off.y)*.02-length(n.xz)*.16/(1.+dist*.03)));
        sky=mix(sky,rf.rgb/max(rf.a,.001),clamp(rf.a,0.,1.)*.92);
        // --- солнце: вероятность того, что гребешок направит луч в глаз ---
        vec3 H=normalize(V+uSunDir);vec2 z=-H.xz/max(H.y,.05);vec2 dz=z-slope;
        float ex=dz.x*dz.x/var.x+dz.y*dz.y/var.y;
        float pdf=exp(-.5*ex)/(6.2832*sqrt(var.x*var.y));
        float FH=.02+.98*pow(1.-max(dot(H,V),0.),5.);
        float hy=max(H.y,.05);float spec=FH*pdf/(4.*hy*hy*hy*hy*max(nv,.09));
        vec3 sun=uSunCol*uSunPow*min(spec*.25,24.)*mix(.44,1.,vAtt);
        // --- толща воды ---
        float bedH=texture2D(uBed,vX/${SIZE.toFixed(1)}+.5).r;float dep=max(vP.y-bedH,0.);
        // Под сводом грота карта показывает высоту скалы над водой.
        // В тени уступов видна тёмная вода, полоса пены остаётся у входа.
        float cave=uCorsica*smoothstep(105.,148.,vX.y)*smoothstep(-.4,.74,bedH);
        dep+=4.2*cave;
        vec3 Tr=refract(-V,n,.75);float path=dep/max(-Tr.y,.35);
        vec2 bp=vP.xz+Tr.xz/max(-Tr.y,.35)*min(dep,12.);float bh=texture2D(uBed,bp/${SIZE.toFixed(1)}+.5).r;
        float sandN=vn(bp*.55)*.5+vn(bp*2.3)*.3+vn(bp*7.)*.2;
        float weed=smoothstep(.55,.72,vn(bp*.045)*.6+vn(bp*.16)*.4)*smoothstep(-1.,-3.,bh);
        vec3 sand=mix(vec3(.60,.51,.36),vec3(.76,.68,.50),sandN);sand=mix(sand,vec3(.07,.11,.06),weed*.8);
        vec4 ca=texture2D(S2,bp/9.+uTime*.004);float caust=1.+clamp((abs(ca.x)<.03?.6:0.)+.5-abs(ca.y)*4.,-.3,.8)*exp(-dep*.35);
        float day=clamp(uSunDir.y*2.2+.25,0.,1.);
        vec3 amb=uHor*.42+uZen*.5;
        vec3 light=amb+uSunCol*uSunPow*.17*day;
        float shelter = 1.-smoothstep(.15,.83,vAtt);
        vec3 absorb=exp(-path*(vec3(.42,.082,.066)+vec3(.07,.12,.10)*shelter));
        vec3 bedC=sand*light*caust*exp(-dep*vec3(.30,.05,.045));
        vec3 deep=uDeep*(light*1.25)*(1.+.25*(g-1.));
        // свет сквозь гребень
        float back=pow(max(dot(-V,normalize(uSunDir*vec3(1.,.35,1.))),0.),3.);
        float crest=clamp(vH*1.1+.18+dot(slope,-V.xz)*.55,0.,1.4);
        vec3 scat=uSss*light*(crest*(.35+1.7*back)*.55+.12);
        vec3 body=mix(deep+scat,bedC,absorb);
        // --- пена ---
        vec4 d0=texture2D(D0,vX/251.),d1=texture2D(D1,vX/41.),d2=texture2D(D2,vX/7.3);
        float J=(d0.w+d1.w)*vAtt+d2.w*.35;
        vec3 ft=texture2D(uFoam,vP.xz*.21+slope*.1).rgb;vec3 ft2=texture2D(uFoam,vP.xz*.83+3.+slope*.05).rgb;
        float fold=smoothstep(.62,1.15,-J*(.72+.38*uWindK)*mix(.8,1.18,smoothstep(.8,1.4,g)));
        float lace=ft.r*.62+ft2.r*.5;
        float foam=fold*smoothstep(.22,.75,lace+fold*.4)*.85;
        float shore=(1.-smoothstep(.0,.75,dep+(ft.g-.5)*.5+sin(uTime*.7+bedH*5.+vn(vP.xz*.1)*6.)*.16));
        foam=max(foam,shore*smoothstep(.25,.7,lace+shore*.45)*.9);
        // У борта короткие шапки пены, в следе — разрозненные пятна
        // разного размера. Деформация движется вместе с волной.
        if(bd<40.){
          vec2 swirl=vec2(vn(vP.xz*1.65+uTime*.15),vn(vP.zx*2.4-uTime*.18))-.5;
          vec2 patchP=vP.xz+.18*swirl+.13*slope;
          vec3 beads=texture2D(uFoam,mat2(.72,.69,-.69,.72)*patchP*.61).rgb;
          float foamN=vn(patchP*3.25+uTime*.21)*.53+beads.r*.41+ft2.g*.21;
          float wf=wk.r*(.24+.86*vn(patchP*1.7)+.39*beads.g);
          wf+=smoothstep(.05,.15,wk.b)*.31;
          foam=max(foam,smoothstep(.045,.65,wf*(.19+1.07*foamN))*smoothstep(.01,.24,wf)*.84);
          body=mix(body,vec3(.31,.67,.67)*light,smoothstep(.02,.84,wk.g)*(.16+.27*foamN));
        }
        foam*=exp(-dist*.0016);
        float ndl=clamp(dot(n,uSunDir)*.8+.25,0.,1.);
        vec3 foamC=(amb*.80+uSunCol*uSunPow*.17*ndl)*(.62+.48*clamp(lace,0.,1.));
        // --- сборка ---
        vec3 col=mix(body,sky,F)+sun*(1.-foam);
        col*=1.-.78*cave;
        col=mix(col,foamC,clamp(foam,0.,.94));
        vec3 hd=normalize(vec3(-V.x,.012,-V.z));vec3 hz=skyBase(hd);
        float fg=1.-exp(-dist*dist*uFog*uFog*.9-dist*uFog*.35);
        col=mix(col,hz,clamp(fg,0.,1.));
        gl_FragColor=vec4(col,1.);
      }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 500; scene.add(this.mesh);
    this.w = 0; this.acc = 0;
  }
  grid() {
    const A = 384, r = [0]; let d = .25; while (d < 9500) { r.push(d); d += Math.max(.085, d * .0175); }
    const pos = new Float32Array((r.length * A) * 3), idx = []; let k = 0;
    r.forEach((q, i) => { for (let a = 0; a < A; a++) { const t = (a + (i & 1) * .5) / A * Math.PI * 2; pos[k++] = Math.cos(t) * q; pos[k++] = 0; pos[k++] = Math.sin(t) * q; } });
    for (let i = 0; i < r.length - 1; i++) for (let a = 0; a < A; a++) { const b = (a + 1) % A, p = i * A + a, q = i * A + b, s = p + A, u = q + A; if (i & 1) idx.push(p, q, u, p, u, s); else idx.push(p, q, s, q, u, s); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  }
  makeFoam() {                          // бесшовная «кружевная» пена из ячеек
    const N = 256, d = new Uint8Array(N * N * 4), r = rng(7), sets = [9, 21, 44].map(c => ({ c, p: Array.from({ length: c * c }, () => [r(), r()]) }));
    const cell = (s, u, v) => { const x = u * s.c, y = v * s.c, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const m = s.p[((j + q + s.c) % s.c) * s.c + (i + w + s.c) % s.c]; const l = Math.hypot(i + w + m[0] - x, j + q + m[1] - y); if (l < a) { b = a; a = l; } else if (l < b) b = l; } return b - a; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, o = (j * N + i) * 4; const e = sets.map(s => 1 - smooth(0, .42, cell(s, u, v))); d[o] = 255 * clamp(e[0] * .45 + e[1] * .4 + e[2] * .35, 0, 1); d[o + 1] = 255 * e[1]; d[o + 2] = 255 * e[2]; d[o + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  pass(mat, rt) { this.quad.material = mat; this.r.setRenderTarget(rt); this.r.render(this.qScene, this.fsCam); }
  chart() {
    this.mats = null; // У нового района свои материалы для зеркального прохода.
    const data = this.bedTex.image.data;
    for (let i = 0; i < data.length; i++) data[i] = THREE.DataUtils.toHalfFloat(bedData[i]);
    this.bedTex.needsUpdate = true;
    this.u.uCorsica.value = corsica ? 1 : 0; this.clearWake = true;
  }
  simulate(t, dt, boat) {
    for (const g of this.gen) { const W = g.mat.uniforms.W.value; g.c.w.forEach((w, i) => W[i].set(w.kx, w.kz, w.amp, (w.ph - w.om * t) % 6.283185307)); this.pass(g.mat, g.rt); }
    const a = this.wake[this.w], b = this.wake[1 - this.w], u = this.wakeMat.uniforms;
    // При смене бухты или перезапуске урока старый след не должен
    // появиться рядом с новым стартом при повторении текстуры.
    u.resetWake.value = this.clearWake || Math.hypot(u.uBoat.value.x-boat.x,u.uBoat.value.y-boat.z)>4;
    this.clearWake = false;
    u.t.value = a.texture; u.dt.value = Math.min(dt, .05); u.uT.value = t; u.uBoat.value.set(boat.x, boat.z, Math.cos(boat.psi), Math.sin(boat.psi)); u.uV.value.set(boat.u, boat.v, boat.phi, 0);
    this.pass(this.wakeMat, b); this.w = 1 - this.w; this.u.uWake.value = b.texture; this.r.setRenderTarget(null);
    this.u.uWindK.value = clamp(Wind.base / 5.7, .4, 3.4);
    this.u.uBurst.value = Wind.burst; const p = this.sky.p; this.u.uDeep.value.setRGB(...p.deep); this.u.uSss.value.setRGB(...p.sss);
  }
  reflect(scene, cam) {                 // зеркальный рендер лодки и берегов
    const c = this.rCam, S = new THREE.Matrix4().makeScale(1, -1, 1);
    c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    // зеркалим мир, а не камеру: так экранные координаты совпадают с основной картинкой
    c.matrixWorldInverse.copy(cam.matrixWorldInverse).multiply(S); c.matrixWorld.copy(c.matrixWorldInverse).invert();
    const r = this.r, cp = r.clippingPlanes; r.clippingPlanes = [this.clip];
    const bg = scene.background; scene.background = null; r.setClearColor(0, 0); r.setRenderTarget(this.refl); r.clear();
    const su = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.flip(scene, true); r.render(scene, c); this.flip(scene, false);
    r.shadowMap.autoUpdate = su; r.clippingPlanes = cp; scene.background = bg; r.setRenderTarget(null);
  }
  flip(scene, on) {                     // при зеркалировании грани меняют направление обхода
    if (!this.mats) { this.mats = new Set(); scene.traverse(o => { if (o.material && o.layers.isEnabled(0)) for (const m of [].concat(o.material)) if (m.side === THREE.FrontSide) this.mats.add(m); }); }
    for (const m of this.mats) m.side = on ? THREE.BackSide : THREE.FrontSide;
  }
}

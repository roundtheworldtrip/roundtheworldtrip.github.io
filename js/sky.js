// Небо: градиент, солнце, облака. Тот же расчёт идёт в кубическую карту, которую отражает вода.
'use strict';
const SKIES = {
  morning: { name: 'Утро', az: 66, el: 17, zen: [.085, .21, .50], hor: [.62, .76, .90], glow: [1.0, .74, .46], sun: [1.0, .84, .62], power: 5.2, cloud: .50, deep: [.004, .040, .062], sss: [.03, .26, .24], exp: .80 },
  day:     { name: 'День', az: 40, el: 47, zen: [.055, .19, .52], hor: [.52, .72, .92], glow: [.9, .86, .74], sun: [1.0, .95, .86], power: 6.4, cloud: .46, deep: [.003, .046, .078], sss: [.02, .30, .30], exp: .72 },
  sunset:  { name: 'Закат', az: 74, el: 6.5, zen: [.085, .13, .31], hor: [.95, .56, .36], glow: [1.5, .62, .20], sun: [1.0, .52, .22], power: 4.4, cloud: .56, deep: [.006, .028, .046], sss: [.05, .16, .14], exp: .86 },
};
const SKY_GLSL = `
uniform vec3 uSunDir,uZen,uHor,uGlow,uSunCol; uniform float uSunPow,uCloud,uTime;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float cfbm(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*vn(p);p=m*p+7.3;a*=.5;}return s;}
vec3 skyBase(vec3 d){
  float y=max(d.y,0.);float mu=max(dot(d,uSunDir),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*4.2));
  c=mix(c,uZen*.72,smoothstep(.35,1.,y));
  float low=exp(-y*5.5);
  c+=uGlow*(.42*pow(mu,7.)*low+.30*pow(mu,48.)+.55*pow(mu,420.));
  return c;
}
vec3 skyColor(vec3 d){
  vec3 c=skyBase(d);
  if(d.y>.012){
    vec2 p=d.xz/(d.y+.26)*1.75+vec2(uTime*.0035,uTime*.006);
    float n=cfbm(p*.9+3.);
    float cov=smoothstep(uCloud,uCloud+.26,n);
    if(cov>.001){
      vec2 sd=normalize(uSunDir.xz)*.16;
      float n2=cfbm((p+sd)*.9+3.);
      float lit=clamp(.62+(n-n2)*3.2,0.,1.);
      float mu=max(dot(d,uSunDir),0.);
      vec3 shade=mix(uHor*.62,uZen*1.25,.35);
      vec3 cc=mix(shade,uSunCol*1.25+uHor*.22,lit);
      cc+=uGlow*pow(mu,10.)*(1.-cov)*1.3;
      float fade=smoothstep(.012,.16,d.y);
      c=mix(c,cc,cov*fade*.88);
    }
    float ci=cfbm(vec2(p.x*.35+p.y*.2,p.y*1.4)*.8+20.);
    c=mix(c,uSunCol*.9+uHor*.2,smoothstep(.5,.85,ci)*.22*smoothstep(.05,.4,d.y));
  }
  return c;
}`;
class Sky {
  constructor(renderer, scene) {
    this.u = { uSunDir: { value: new THREE.Vector3() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunPow: { value: 5 }, uCloud: { value: .5 }, uTime: { value: 0 } };
    const mk = disc => new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: !!disc, fog: false,
      vertexShader: `varying vec3 vD;void main(){vD=mat3(modelMatrix)*position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vD,1.);gl_Position=p.xyww;}`,
      fragmentShader: `varying vec3 vD;${SKY_GLSL}
      void main(){vec3 d=normalize(vD);vec3 c=skyColor(d);
      ${disc ? 'float m=dot(d,uSunDir);c+=uSunCol*uSunPow*9.*smoothstep(.99990,.99996,m)*step(-.01,d.y);' : ''}
      gl_FragColor=vec4(c,1.);}`,
    });
    const geo = new THREE.SphereGeometry(1, 48, 32);
    this.dome = new THREE.Mesh(geo, mk(true)); this.dome.frustumCulled = false; this.dome.renderOrder = 900; this.dome.layers.set(1);
    scene.add(this.dome);
    this.bakeScene = new THREE.Scene(); const m = new THREE.Mesh(geo, mk(false)); m.frustumCulled = false; this.bakeScene.add(m);
    this.cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeCam = new THREE.CubeCamera(.1, 10, this.cube);
    this.pmrem = new THREE.PMREMGenerator(renderer); this.renderer = renderer; this.scene = scene; this.last = -99;
  }
  set(key) {
    const s = SKIES[key], u = this.u; this.p = s; this.key = key;
    const a = (corsica ? { morning: 126, day: 157, sunset: 244 }[key] : s.az) * Math.PI / 180, e = s.el * Math.PI / 180;
    u.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
    u.uZen.value.setRGB(...s.zen); u.uHor.value.setRGB(...s.hor); u.uGlow.value.setRGB(...s.glow); u.uSunCol.value.setRGB(...s.sun);
    u.uSunPow.value = s.power; u.uCloud.value = s.cloud; this.last = -99; this.bakeEnv = true;
  }
  update(t) {
    this.u.uTime.value = t;
    if (t - this.last > 3) { this.last = t; this.cubeCam.update(this.renderer, this.bakeScene); }
    if (this.bakeEnv) { this.bakeEnv = false; if (this.env) this.env.dispose(); this.env = this.pmrem.fromCubemap(this.cube.texture); this.scene.environment = this.env.texture; }
  }
}

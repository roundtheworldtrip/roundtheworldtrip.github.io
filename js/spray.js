'use strict';
// Брызги. Три вида частиц: отдельные капли, россыпь капель и водяная пыль. Рождаются у носа, у наветренного борта,
// куда шлёпает волна, и на гребнях вокруг лодки, откуда их срывает ветер. Есть на любом ветре, на сильном больше и заметнее.
const KIND = [{ g: 9.8, drag: .7 }, { g: 7.0, drag: 1.5 }, { g: 1.1, drag: 2.6 }];      // тяжесть и как быстро уносит ветром
class Spray {
  constructor(scene) {
    const N = this.n = 9000, g = new THREE.BufferGeometry(), at = (n, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(N * k), k)); this.i = 0; this.pb = 0; this.wet = 0;
    this.p = Array.from({ length: N }, () => ({ l: 0, t: 1, k: 0, s: 0, gr: 0, a: 0, y0: 0, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0 })); at('position', 3); at('q', 4);      // q: размер, видимость, рисунок, поворот
    for (let i = 0; i < N; i++) g.attributes.q.setXYZW(i, 0, 0, i % 4, Math.random() * 6.283);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(1, 1, 1) }, sc: { value: new THREE.Color(1, 1, 1) }, sun: { value: new THREE.Vector3() }, h: { value: 800 }, map: { value: this.atlas() } },
      vertexShader: `attribute vec4 q;varying vec4 v;varying float lit;uniform float h;uniform vec3 sun;
        void main(){vec4 w=modelMatrix*vec4(position,1.),p=viewMatrix*w;gl_Position=projectionMatrix*p;float d=-p.z,px=h*q.x*projectionMatrix[1][1]/max(d,.05);
        v=vec4(q.y*smoothstep(.35,1.3,d)*min(1.,px/1.4),q.z,q.w,0.);lit=pow(max(dot(normalize(w.xyz-cameraPosition),sun),0.),7.);gl_PointSize=q.y>0.?clamp(px,1.4,420.):0.;if(q.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `varying vec4 v;varying float lit;uniform vec3 c,sc;uniform sampler2D map;
        void main(){vec2 p=gl_PointCoord-.5;float a;if(v.y<3.5){float s=sin(v.z),o=cos(v.z);p=mat2(o,s,-s,o)*p*1.36;if(max(abs(p.x),abs(p.y))>.49)discard;a=texture2D(map,(p+.5+vec2(mod(v.y,2.),floor(v.y/2.)))*.5).r;}else{float d=length(p)*2.;a=v.y<4.5?1.-smoothstep(.35,1.,d):(1.-d)*(1.-d)*step(d,1.);}
        a*=v.x;if(a<.004)discard;gl_FragColor=vec4(c+sc*lit,min(a,1.));}` });
    const o = this.pts = new THREE.Points(g, this.m); o.frustumCulled = false; o.layers.set(1); o.renderOrder = 950; scene.add(o);
  }
  atlas() {                               // четыре россыпи капель: гуще к середине, с хвостами наружу
    const r = rng(77); return canvasTex(512, 512, (c, w) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, w); c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 4; k++) { const X = (k % 2 + .5) * 256, Y = ((k / 2 | 0) + .5) * 256, dir = r() * 6.28; for (let i = 0; i < 330; i++) { const a = r() * 6.283, d = Math.pow(r(), 1.5) * 116 * (.30 + .70 * Math.pow(Math.abs(Math.cos((a - dir) * (k < 2 ? .5 : 1))), 1.6)) * (.8 + .2 * Math.sin(a * 5 + k)), R = .7 + Math.pow(r(), 5) * 5.5 * (1 - d / 170), b = .35 + .65 * r(), x = X + Math.cos(a) * d, y = Y + Math.sin(a) * d; const gr = c.createRadialGradient(x, y, 0, x, y, R * 1.5); gr.addColorStop(0, `rgba(255,255,255,${b})`); gr.addColorStop(.6, `rgba(255,255,255,${b * .7})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(x - R * 2, y - R * 2, R * 4, R * 4); }
        const g = c.createRadialGradient(X, Y, 0, X, Y, 84); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(X - 120, Y - 120, 240, 240); } });
  }
  born(k, x, y, z, vx, vy, vz, s, a, t) { const i = this.i++ % this.n, e = this.p[i], q = this.pts.geometry.attributes.q; e.k = k; e.x = x; e.y = e.y0 = y; e.z = z; e.vx = vx; e.vy = vy; e.vz = vz; e.s = s; e.a = a; e.l = e.t = t; q.setZ(i, k === 1 ? i % 4 : k ? 5 : 4); }
  // всплеск: n россыпей из точки, к ним капли и пыль; pw — сила
  burst(n, x, y, z, vx, vy, vz, sp, pw, near, big = 1) {
    const R = Math.random, j = () => (R() - .5) * 2 * sp; for (let i = 0; i < n; i++) {
      const u = .55 + R() * .75; this.born(1, x + j() * .12, y, z + j() * .12, vx * u + j(), vy * u, vz * u + j(), (.10 + .20 * R()) * (near ? .9 + 1.5 * pw : .8 + .7 * pw) * big, .6 + .4 * pw, .45 + .55 * R() + .35 * pw);
      if (near) for (let d = 0; d < 4; d++) { const w = .6 + R() * .9; this.born(0, x + j() * .1, y, z + j() * .1, vx * w + j() * 1.3, vy * w * 1.1, vz * w + j() * 1.3, .010 + .018 * R(), 1, .5 + .6 * R()); }
      if (R() < .15 + .65 * pw) this.born(2, x, y + .05, z, vx * .5 + j() * .5, vy * .45, vz * .5 + j() * .5, .30 + .5 * R() * (.5 + pw), (.06 + .16 * pw) * (near ? 1 : .8), .8 + R() * (.6 + pw)); }
  }
  update(G, dt) {
    const S = G.sim, R = Math.random, w = windAt(S.x, S.z, G.t), W = this.W = smooth(1, 15, w.speed), many = r => { const n = r * dt; return Math.floor(n) + (R() < n % 1 ? 1 : 0); }, V = this.v || (this.v = new THREE.Vector3()), M = G.boat.g.matrixWorld;
    const swell = smooth(.12, .94, exposure(S.x, S.z)) * shoreAtt(S.depth);
    const fx = Math.sin(S.psi), fz = -Math.cos(S.psi), hit = clamp((S.bowRel - this.pb) / Math.max(dt, .004), 0, 4); this.pb = S.bowRel; this.wet += (hit - this.wet) * Math.min(1, dt * 14);
    const wl = z => clamp(-S.bowRel * z / 2.6, -.25, .75) + .10;      // где вода у борта: брызги рождаются на ней, даже когда нос задран
    // нос режет волну: ровный веер по ходу и всплеск, когда нос падает в воду
    const go = smooth(.3, 2.6, S.u), slam = smooth(.22, 1.3, this.wet), pw = clamp(.20 + .50 * W + .45 * slam * (.35 + W), 0, 1);
    for (let n = many(go * (9 + swell * (25 + 130 * W)) + swell * slam * (.3 + .7 * go) * (110 + 460 * W)); n-- > 0;) { const s = R() < .5 ? -1 : 1, z = -3.55 + Math.pow(R(), 1.5) * 1.5, o = .5 + 1.1 * R() + 1.7 * pw * R(); V.set(s * Math.min(.10 + (z + 3.5) * .55, .9), wl(z), z).applyMatrix4(M); this.burst(1, V.x, V.y, V.z, fx * S.u * .65 - fz * s * o, .8 + 1.1 * R() + (2.6 + 2.2 * W) * pw * R(), fz * S.u * .65 + fx * s * o, .35, pw, true); }
    // волна шлёпает в наветренный борт
    const side = Math.sign(S.awa) || 1; for (let n = many(swell * (.5 + 1.9 * W) * (.4 + .6 * go)); n-- > 0;) { const z = -2.3 + R() * 3.4, u = .3 + .7 * R(); V.set(side * (z < -1.6 ? .85 : 1.08), wl(z) + .06, z).applyMatrix4(M); this.burst(Math.round(4 + (5 + 26 * W) * u), V.x, V.y, V.z, fx * S.u * .4 - fz * side * .8, 1.2 + (.9 + 3.2 * W) * u, fz * S.u * .4 + fx * side * .8, .55, clamp(.25 + W * u, 0, 1), true); }
    // гребни вокруг: ветер срывает верхушки
    for (let n = Math.min(24, many(swell * (260 + 900 * W))); n-- > 0;) {
      const a = R() * 6.283, d = 4 + 56 * Math.pow(R(), .8), x = S.x + fx * 12 + Math.cos(a) * d, z = S.z + fz * 12 + Math.sin(a) * d; V.set(x, 0, z); if (-bed(x, z) < 1.2) continue; const y = waveH(x, z, G.t); if (y < Sea.hs * lerp(.48, .15, W * W)) continue;
      V.set(x, 0, z).applyMatrix4(this.iv || (this.iv = new THREE.Matrix4())); if (Math.abs(V.x) < 1.6 && Math.abs(V.z) < 4.6) continue;
      // полоска вдоль гребня: много мелких россыпей, которые тянет по ветру
      const u = .4 + R(), c = 3 + Math.floor(u * (4 + 20 * W)), cx = -w.z / w.speed, cz = w.x / w.speed; for (let i = 0; i < c; i++) { const r = (R() - .5) * (.5 + .22 * c), lag = R() * .5, qx = x + cx * r - w.x / w.speed * lag, qz = z + cz * r - w.z / w.speed * lag, f = .25 + .45 * R(); this.burst(1, qx, y - .03 - lag * .1, qz, w.x * f, (.4 + 1.5 * W * R()) * u, w.z * f, .22, clamp(.18 + .9 * W * u, 0, 1), false, 1.1 + 1.7 * W); } }
    this.iv = (this.iv || new THREE.Matrix4()).copy(M).invert();
    const g = this.pts.geometry, P = g.attributes.position, Q = g.attributes.q, L = S.y - 1.6;
    for (let i = 0; i < this.n; i++) { const e = this.p[i]; if (e.l <= 0) { if (Q.getY(i) > 0) Q.setY(i, 0); continue; } const k = KIND[e.k], f = Math.min(1, dt * k.drag); e.l -= dt; e.vy -= k.g * dt; if (e.k === 2 && e.vy < -.5) e.vy = -.5; e.vx += (w.x - e.vx) * f; e.vz += (w.z - e.vz) * f; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (e.y < Math.max(e.y0 - .5, L)) e.l = 0;
      const u = 1 - e.l / e.t, s = e.s * (e.k ? 1 + (e.k === 1 ? 2.4 : 2.0) * Math.sqrt(u) : 1); P.setXYZ(i, e.x, e.y, e.z); Q.setX(i, s); Q.setY(i, e.l > 0 ? e.a * Math.min(1, u * 12) * (e.k === 2 ? 1 - u : Math.min(1, (1 - u) * (e.k ? 1.9 : 3))) : 0); }
    P.needsUpdate = Q.needsUpdate = true;
    const p = G.sky.p, U = this.m.uniforms; U.c.value.setRGB(p.hor[0] * .75 + p.sun[0] * .55, p.hor[1] * .75 + p.sun[1] * .55, p.hor[2] * .75 + p.sun[2] * .55); U.sc.value.setRGB(p.sun[0], p.sun[1], p.sun[2]).multiplyScalar(.9); U.sun.value.copy(G.sky.u.uSunDir.value);
    const rt = G.r.getRenderTarget(); U.h.value = (rt ? rt.height : G.r.domElement.height) * .5;
  }
}

// Острова, деревья, дома, маяк, буи.
'use strict';
const RACE = { x0: -8, x1: 68, z: 10, mx: 30, mz: -165 };   // линия старта и финиша, буй на ветру
class Land {
  constructor(scene, uTime) {
    this.scene = scene; this.t = uTime; this.terrain(); this.trees(); this.rocks(); this.village(); this.lighthouse(); this.buoys(); this.sant = new Santorini(this);
  }
  slope(x, z) { const e = 3; return Math.hypot(bed(x + e, z) - bed(x - e, z), bed(x, z + e) - bed(x, z - e)) / (2 * e); }
  terrain() {
    const parts = [this.grid(3.4, -SIZE / 2, SIZE / 2, -SIZE / 2, SIZE / 2, false), this.grid(2.1, -545, -90, -110, 560, true)];
    this.ground(parts);
  }
  // сетка суши. Санторини собирается отдельно и мельче, чтобы обрыв не был рубленым
  grid(st, x0, x1, z0, z1, own) {
    const n = Math.floor((x1 - x0) / st), k = Math.floor((z1 - z0) / st), w = n + 1, id = new Int32Array(w * (k + 1)).fill(-1), H = new Float32Array(w * (k + 1)), O = new Uint8Array(w * (k + 1)), P = [], S = [], I = [];
    for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) { const q = j * w + i, x = i * st + x0, z = j * st + z0, a = sant(x, z); H[q] = bed(x, z); O[q] = a && a.in ? 1 : 0; }
    const V = q => { if (id[q] < 0) { const x = q % w * st + x0, z = Math.floor(q / w) * st + z0; let h = H[q]; if (h > 2 && !O[q]) h += fbm(x * .11, z * .11, 3) * Math.min(3.2, (h - 2) * .4); id[q] = P.length / 3; P.push(x, h, z); S.push(O[q]); } return id[q]; };
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const q = j * w + i, c = [q, q + 1, q + w, q + w + 1]; if (Math.max(...c.map(e => H[e])) < -2.5 || c.every(e => O[e]) !== own) continue; const [A, B, D, E] = c.map(V); I.push(A, D, B, B, D, E); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  ground(parts) {
    const m = new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .8 });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS;varying float vS;varying vec3 vW;varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aS;vW=position;vWN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vS;varying vec3 vW;varying vec3 vWN;
        float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float vv(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
        float ff(vec2 p){return vv(p)*.5+vv(p*2.1+3.)*.27+vv(p*4.3+9.)*.15+vv(p*9.1)*.08;}`)
        .replace('#include <color_fragment>', `
        vec3 N0=normalize(vWN);float up=N0.y,h=vW.y;float n1=ff(vW.xz*.05),n2=ff(vW.xz*.45),n3=ff(vec2(vW.x+vW.z,vW.y*2.6)*.35);
        vec3 rock=mix(vec3(.36,.31,.26),vec3(.62,.56,.47),n3);rock*=.72+.5*n2;
        vec3 grass=mix(vec3(.10,.15,.045),vec3(.27,.27,.10),n1*.8+n2*.3);grass=mix(grass,vec3(.055,.095,.035),smoothstep(.45,.7,n2)*.75);
        vec3 sand=mix(vec3(.62,.52,.36),vec3(.78,.69,.51),n2);
        float rk=smoothstep(.86,.70,up+(n2-.5)*.22);
        vec3 c=mix(grass,rock,rk);
        float sd=1.-smoothstep(1.0,2.4,h+(n1-.5)*1.6);c=mix(c,mix(sand,rock,smoothstep(.93,.84,up)),sd);
        if(vS>.5){                                                          // Санторини: слои пепла и лавы, снаружи сухая трава
          float al=vW.x*.6+vW.z,hw=h+7.*(ff(vec2(al*.018,h*.03))-.5)+2.2*(ff(vec2(al*.09,h*.12))-.5);
          float b1=vv(vec2(hw*.17,1.5)),b2=vv(vec2(hw*.62,7.5)),b3=vv(vec2(hw*1.9,al*.05));
          vec3 lay=mix(vec3(.17,.125,.11),vec3(.36,.17,.11),smoothstep(.35,.65,b1));lay=mix(lay,vec3(.50,.39,.28),smoothstep(.52,.80,b2)*.8);
          lay=mix(lay,vec3(.66,.58,.48),smoothstep(56.,78.,hw)*.75);
          float pat=ff(vec2(al*.035+4.,h*.05));lay=mix(lay,vec3(.255,.205,.17)*(.7+.7*n2),smoothstep(.36,.66,pat)*.82);   // осыпи закрывают слои
          lay*=.70+.26*b3+.45*(n2-.3);float gul=ff(vec2(al*.16,h*.022)),cr=ff(vec2(al*.55,h*.16));lay*=(.60+.66*gul)*(.72+.5*cr);
          vec3 dry=mix(vec3(.30,.25,.15),vec3(.47,.40,.26),n1*.6+n2*.4);dry=mix(dry,vec3(.17,.19,.085),smoothstep(.5,.72,n2)*.6);
          c=mix(dry,lay,smoothstep(.93,.80,up+(n2-.5)*.1));
        }
        float wet=1.-smoothstep(.15,.7,h+(n2-.5)*.4);c*=mix(1.,.45,wet);
        diffuseColor.rgb=c;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {float e=.35;float k=ff(vW.xz*.45),kx=ff((vW.xz+vec2(e,0))*.45),kz=ff((vW.xz+vec2(0,e))*.45);normal=normalize(normal+(viewMatrix*vec4((k-kx),0.,(k-kz),0.)).xyz*2.4);}`);
    };
    for (const g of parts) { const t = new THREE.Mesh(g, m); t.receiveShadow = false; this.scene.add(t); }
  }
  blob(rad, sq, seed, det) { const g = new THREE.IcosahedronGeometry(rad, det), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .5 * vnoise(x / rad * 2.2 + seed, z / rad * 2.2 + y / rad * 1.7); p.setXYZ(i, x * k, y * k * sq, z * k); } g.computeVertexNormals(); return g; }
  tint(g, c, c2) { const p = g.attributes.position, a = new Float32Array(p.count * 3), A = new THREE.Color(c), B = new THREE.Color(c2 || c); g.computeBoundingBox(); const b = g.boundingBox; for (let i = 0; i < p.count; i++) { const k = (p.getY(i) - b.min.y) / Math.max(b.max.y - b.min.y, .01); const q = A.clone().lerp(B, k); a.set([q.r, q.g, q.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; }
  inst(geo, mat, list) { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color(); list.forEach((e, i) => { o.position.set(e.x, e.y, e.z); o.rotation.set(e.rx || 0, e.ry || 0, e.rz || 0); o.scale.set(e.s * (e.sx || 1), e.s * (e.sy || 1), e.s * (e.sz || 1)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (e.c) m.setColorAt(i, c.setRGB(e.c, e.c, e.c * .96)); }); m.frustumCulled = false; this.scene.add(m); return m; }
  trees() {
    const r = rng(11), pine = [], cyp = [], bush = []; let k = 0;
    while (k++ < 60000 && pine.length < 1500) { const x = (r() - .5) * 1500, z = (r() - .5) * 1540, h = bed(x, z); if (h < 3 || this.slope(x, z) > .75) continue; const own = sant(x, z); if (own && own.in) continue; const d = fbm(x * .014 + 30, z * .014, 3); if (d < -.06 + r() * .12) continue; const e = { x, y: h - .3, z, s: .75 + r() * .75, ry: r() * 6.3, rz: (r() - .5) * .14, c: .72 + r() * .5 }; const q = r(); if (q < .62) pine.push(e); else if (q < .72) cyp.push(e); else { e.s *= 1.1; bush.push(e); } }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, envMapIntensity: .6 });
    const bl = (rad, sq, s, x, y, z) => { const g = this.blob(rad, sq, s, 2); g.translate(x, y, z); return this.tint(g, 0x14260f, 0x4a6227); };
    const tr = new THREE.CylinderGeometry(.13, .24, 5.4, 6); tr.translate(0, 2.7, 0);
    this.inst(THREE.mergeGeometries([this.tint(tr, 0x4a3524), bl(2.2, .42, 1, 0, 5.6, 0), bl(1.6, .45, 5, 1.3, 5.1, .5), bl(1.5, .45, 9, -1.1, 5.0, -.7), bl(1.2, .5, 3, .1, 6.3, .3)].map(g => { g.deleteAttribute('uv'); return g; })), m, pine);
    const cg = this.blob(1, 4.2, 2, 2); cg.translate(0, 4, 0); this.inst(this.tint(cg, 0x0f1f10, 0x2c4422), m, cyp);
    this.inst(this.tint(this.blob(1.5, .6, 4, 2), 0x1b2c12, 0x56652c), m, bush);
  }
  rocks() {
    const r = rng(23), L = []; let k = 0; while (k++ < 90000 && L.length < 900) { const x = (r() - .5) * 1560, z = (r() - .5) * 1560, h = bed(x, z); if (h < -.9 || h > 1.6 || Math.hypot(x - SANT.px, z - SANT.pz) < 34 || Math.hypot(x - SHOAL.x, z - SHOAL.z) < 90) continue; if (fbm(x * .02, z * .02 + 80, 2) < 0) continue; const s = .5 + r() ** 3 * 3.2; L.push({ x, y: h + s * .1, z, s, rx: r() * 6, ry: r() * 6, rz: r() * 6, sy: .7, c: .7 + r() * .6 }); }
    const g = this.blob(1, .8, 8, 2); this.inst(this.tint(g, 0x6b6054, 0x8f8576), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, flatShading: true }), L);
  }
  village() {
    const r = rng(77), W = [], R = [], D = []; let k = 0;
    while (k++ < 40000 && W.length < 34) { const cx = 316, cz = 214; const x = cx + (r() - .5) * 190, z = cz + (r() - .5) * 190, h = bed(x, z); if (h < 2.2 || h > 26 || this.slope(x, z) > .42) continue; if (W.some(e => Math.hypot(e.x - x, e.z - z) < 11)) continue; const s = .9 + r() * .5, ry = Math.round(r() * 4) * Math.PI / 2 + (r() - .5) * .5; W.push({ x, y: h + 1.6 * s, z, s, ry, c: .82 + r() * .22 }); R.push({ x, y: h + 5 * s, z, s, ry, c: .8 + r() * .4 }); }
    this.houses = W;
    const wall = new THREE.BoxGeometry(7, 7, 5.4);
    const tex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#f5efe2'; c.fillRect(0, 0, w, h); c.fillStyle = '#35506a'; for (const x of [18, 54, 90]) for (const y of [22, 62]) c.fillRect(x, y, 16, 22); });
    this.inst(wall, new THREE.MeshStandardMaterial({ map: tex, roughness: .9 }), W);
    const roof = new THREE.CylinderGeometry(.01, 3.35, 2.2, 4, 1); roof.rotateY(Math.PI / 4); roof.scale(1.62, 1, 1.28); roof.translate(0, 1.15, 0); this.inst(roof, new THREE.MeshStandardMaterial({ color: 0xa9482b, roughness: .85, flatShading: true }), R);
  }
  lighthouse() {
    let x = 262, z = -240, b = -9; for (let i = -30; i <= 30; i += 3) for (let j = -30; j <= 30; j += 3) { const h = bed(262 + i, -240 + j); if (h > b) { b = h; x = 262 + i; z = -240 + j; } }
    const g = new THREE.Group(); g.position.set(x, b - .8, z); this.scene.add(g); this.light = { x, y: b + 19.6, z };
    const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
    const w = new THREE.MeshStandardMaterial({ roughness: .7, map: canvasTex(8, 256, (c, W, H) => { for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? '#b9301f' : '#f6f2e8'; c.fillRect(0, i * H / 5, W, H / 5 + 1); } }) }), d = new THREE.MeshStandardMaterial({ color: 0x23282d, roughness: .5 });
    add(new THREE.CylinderGeometry(1.75, 2.7, 17, 28), w, 8.5); add(new THREE.CylinderGeometry(2.5, 2.3, .5, 28), d, 17.2); add(new THREE.CylinderGeometry(1.35, 1.35, 2.3, 16), new THREE.MeshPhysicalMaterial({ color: 0x9fc4d6, roughness: .08, metalness: .2 }), 18.6); add(new THREE.SphereGeometry(1.55, 20, 10, 0, 7, 0, 1.57), new THREE.MeshStandardMaterial({ color: 0xb9301f, roughness: .5 }), 19.7);
    this.lamp = add(new THREE.SphereGeometry(.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c0 }), 18.7);
    const hs = new THREE.Mesh(new THREE.BoxGeometry(6, 3.4, 4.6), new THREE.MeshStandardMaterial({ color: 0xf3ede0, roughness: .9 })); hs.position.set(-5.5, 1.6, 2); g.add(hs); const rf = new THREE.Mesh(new THREE.CylinderGeometry(.01, 3.2, 1.7, 4).rotateY(Math.PI / 4).scale(1.45, 1, 1.15), new THREE.MeshStandardMaterial({ color: 0xa9482b, flatShading: true })); rf.position.set(-5.5, 4.1, 2); g.add(rf);
  }
  buoys(marks) {
    this.b = []; const G = new THREE.MeshStandardMaterial({ color: 0x0c8f4f, roughness: .45 }), R = new THREE.MeshStandardMaterial({ color: 0xd32418, roughness: .45 }), K = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .5 }), O = new THREE.MeshStandardMaterial({ color: 0xff6a13, roughness: .42, emissive: 0x3a1200 }), W = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: .6 });
    const mk = (x, z, kind) => {
      const g = new THREE.Group(), a = (geo, m, y) => { const e = new THREE.Mesh(geo, m); e.position.y = y; g.add(e); e.castShadow = true; };
      if (kind === 'race') { a(new THREE.CylinderGeometry(.95, .95, 2.1, 28), O, 1.0); a(new THREE.CylinderGeometry(.965, .965, .32, 28), W, 1.25); a(new THREE.SphereGeometry(.95, 28, 10, 0, 7, 0, 1.57).scale(1, .35, 1), O, 2.05); a(new THREE.CylinderGeometry(.02, .02, 2.0, 6), K, 3.2); a(new THREE.BoxGeometry(.7, .42, .02).translate(.35, 0, 0), O, 3.95); }
      else { const c = kind === 'R' ? R : kind === 'G' ? G : K; a(new THREE.CylinderGeometry(1.0, .85, .9, 24), c, .25); a(new THREE.CylinderGeometry(.16, .62, 2.6, 8), c, 1.9); if (kind === 'R') a(new THREE.CylinderGeometry(.34, .34, .62, 16), R, 3.5); if (kind === 'G') a(new THREE.ConeGeometry(.42, .8, 16), G, 3.6); if (kind === 'D') { a(new THREE.CylinderGeometry(.34, .52, .9, 8), R, 1.9); a(new THREE.SphereGeometry(.33, 16, 12), K, 3.5); a(new THREE.SphereGeometry(.33, 16, 12), K, 4.25); } }
      this.scene.add(g); this.b.push({ x, z, g, kind, y: 0 }); return this.b[this.b.length - 1];
    };
    if (marks) { for (const mark of marks) mk(...mark); return; }
    this.mark = mk(RACE.mx, RACE.mz, 'race'); mk(RACE.x0, RACE.z, 'race'); mk(RACE.x1, RACE.z, 'race'); mk(SHOAL.x, SHOAL.z, 'D'); this.gate = [mk(GATE.x - GATE.dx * 15, GATE.z - GATE.dz * 15, 'R'), mk(GATE.x + GATE.dx * 15, GATE.z + GATE.dz * 15, 'G')];
  }
  evening(v) { this.sant.evening(v); }
  floatMarks(t) {
    for (const b of this.b) { const h = waveH(b.x, b.z, t), hx = waveH(b.x + 1, b.z, t), hz = waveH(b.x, b.z + 1, t); b.g.position.set(b.x, h - .1, b.z); b.g.rotation.set(Math.atan(hz - h) * .8 + .04 * Math.sin(t * 1.7 + b.x), 0, -Math.atan(hx - h) * .8 + .05 * Math.sin(t * 1.3 + b.z)); }
  }
  update(t) {
    this.sant.update(t);
    this.floatMarks(t);
    const f = Math.max(0, Math.sin(t * .9)) ** 24; this.lamp.material.color.setRGB(1 + 9 * f, .9 + 8 * f, .6 + 5 * f);
  }
}

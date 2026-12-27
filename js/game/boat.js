// Модель яхты: корпус по формуле, палуба, рубка, рангоут, такелаж, живые паруса, приборы.
// Ось −z — нос, +x — правый борт, y = 0 — ватерлиния.
'use strict';
const HZ0 = -3.9, HL = 7.6;
const SHROUDS = [[[1.24, .82, -.43], [.66, 5, -.45]], [[.66, 5, -.45], [0, 8.05, -.55]], [[1.2, .82, -.20], [0, 4.9, -.55]]];   // ванты правого борта, снизу вверх
const hB = t => t < .62 ? 1.32 * Math.pow(Math.max(1 - Math.pow(1 - t / .62, 2.2), 0), .82) : 1.32 - .34 * ((t - .62) / .38) ** 2;
const hS = t => .74 + .34 * (1 - t) * (1 - t);
const hK = t => lerp(.12, -.42, smooth(0, .34, t)) + .44 * smooth(.45, 1, t);
const zT = z => (z - HZ0) / HL;
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function loft(rows, uv) {               // сетка по рядам точек
  const n = rows[0].length, P = [], U = [], I = [];
  rows.forEach((r, i) => r.forEach((p, j) => { P.push(...p); if (uv) U.push(...uv(p, i, j)); else U.push(j / (n - 1), i / (rows.length - 1)); }));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
class BoatModel {
  constructor(scene) {
    this.g = new THREE.Group(); this.g.rotation.order = 'YXZ'; scene.add(this.g);
    const M = this.M = {
      white: new THREE.MeshPhysicalMaterial({ color: 0xf1eee6, roughness: .5, clearcoat: .15, clearcoatRoughness: .3, side: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({ color: 0xa3a9ae, roughness: .18, metalness: 1 }),
      alu: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: .36, metalness: .9 }),
      black: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .5 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x07141c, roughness: .06, metalness: .1, clearcoat: 1 }),
      rope: new THREE.MeshStandardMaterial({ color: 0xe9e6db, roughness: .95 }), ropeR: new THREE.MeshStandardMaterial({ color: 0xb8322c, roughness: .95 }), ropeB: new THREE.MeshStandardMaterial({ color: 0x24539c, roughness: .95 }),
      varnish: new THREE.MeshPhysicalMaterial({ color: 0x8a4a1f, roughness: .3, clearcoat: 1, clearcoatRoughness: .1, map: this.wood('#ffffff', '#c79a6a') }),
      wire: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: .3, metalness: .9 }),
    };
    M.teak = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (c, w, h) => {
      const r = rng(4); for (let i = 0; i < 8; i++) { const b = 150 + r() * 26; c.fillStyle = `rgb(${b + 26},${b - 8},${b - 52})`; c.fillRect(i * 64, 0, 64, h); for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(${70 + r() * 60},${45 + r() * 30},20,${.05 + r() * .1})`; c.fillRect(i * 64 + r() * 62, 0, .6 + r() * 1.8, h); } c.fillStyle = '#1c1713'; c.fillRect(i * 64, 0, 5, h); const y = r() * h; c.fillRect(i * 64, y, 64, 3); }
    }, true), roughness: .78, side: THREE.DoubleSide });
    M.hull = new THREE.MeshPhysicalMaterial({ map: canvasTex(8, 1024, (c, w, h) => { const Y = y => h - (y + .5) / 1.7 * h; c.fillStyle = '#0e2a47'; c.fillRect(0, 0, w, h); c.fillStyle = '#8e2a22'; c.fillRect(0, Y(.06), w, h); c.fillStyle = '#f3efe4'; c.fillRect(0, Y(.13), w, Y(.075) - Y(.13)); }), roughness: .3, clearcoat: .7, clearcoatRoughness: .08, envMapIntensity: .6, side: THREE.DoubleSide });
    // Подвижные рефлексы воды под скулой. Яркость зависит от
    // освещения борта и его высоты над поверхностью.
    this.seaTime = { value: 0 };
    M.hull.onBeforeCompile = shader => {
      shader.uniforms.seaTime = this.seaTime;
      const decl = 'varying vec3 seaP;\n';
      shader.vertexShader = decl + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nseaP=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader = decl + 'uniform float seaTime;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 st = seaP.xz;
        float y = seaP.y + .044*sin(dot(st,vec2(4.,2.4))+1.9*seaTime);
        float ripple = sin(dot(st,vec2(5.5,6.3))+y*17.+seaTime*2.7);
        float glint = cos(dot(st,vec2(-3.3,7.4))+y*27.-seaTime*1.66+ripple*1.9);
        float weight = (1.-smoothstep(.06,.68,y))*(.15+.8*pow(max(0.,glint),4.));
        outgoingLight += vec3(.16,.71,.86)*weight*(.013+.31*length(reflectedLight.indirectDiffuse));
        #include <opaque_fragment>`);
    };
    this.hull(); this.deck(); this.cabin(); this.rig(); this.sails(); this.gear(); this.screens(); this.crew = new Crew(this); this.me = new Skipper(this); this.cast = { crew: this.crew, me: this.me };
    this.g.traverse(o => { if (o.isMesh) { o.castShadow = !o.userData.noCast; o.receiveShadow = true; o.frustumCulled = false; } });
  }
  wood(a, b) { return canvasTex(256, 256, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h); const r = rng(9); c.globalAlpha = .25; c.fillStyle = b; for (let i = 0; i < 160; i++) c.fillRect(r() * w, 0, .5 + r() * 2, h); }, true); }
  add(geo, mat, p) { const m = new THREE.Mesh(geo, mat); (p || this.g).add(m); return m; }
  box(w, h, d, x, y, z, mat, p) { const m = this.add(new THREE.BoxGeometry(w, h, d), mat, p); m.position.set(x, y, z); return m; }
  rod(a, b, r, mat, p, seg) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); const m = this.add(new THREE.CylinderGeometry(r, r, 1, seg || 8), mat, p); this.span(m, A, B); return m; }
  span(m, A, B) { const d = B.clone().sub(A); m.position.copy(A).addScaledVector(d, .5); m.scale.set(1, Math.max(d.length(), .001), 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
  tube(pts, r, mat, p, closed) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q)), !!closed, 'catmullrom', .2), pts.length * 10, r, 8, !!closed), mat, p); }
  hull() {
    const rows = [], NT = 64, NS = 18;
    for (let i = 0; i <= NT; i++) {
      const t = Math.pow(i / NT, 1.25), B = hB(t), S = hS(t), K = hK(t), e = lerp(.72, .36, smooth(0, .45, t)), z = HZ0 + t * HL, r = [];
      for (let j = -NS; j <= NS; j++) { const s = Math.pow(Math.abs(j) / NS, 1.6); r.push([Math.sign(j) * B * Math.pow(s, e), K + (S - K) * s, z]); }
      rows.push(r);
    }
    const uv = p => [.5, (p[1] + .5) / 1.7];
    this.add(loft(rows, uv), this.M.hull);
    const last = rows[NT], c = last.map(p => [0, p[1], p[2]]); this.add(loft([last, c], uv), this.M.hull);
    // Скруглённый верх транца закрывает зазор под выпуклой палубой.
    const edge = Array.from({ length: 25 }, (_, i) => hB(1) * (i / 12 - 1));
    this.add(loft([0, 1].map(k => edge.map(x => [x, hS(1) + k * .05 * (1 - (x / hB(1)) ** 2), HZ0 + HL])), uv), this.M.hull);
    // привальный брус и киль
    for (const s of [-1, 1]) this.tube(Array.from({ length: 26 }, (_, i) => { const t = i / 25; return [s * (hB(t) + .008), hS(t) - .035, HZ0 + t * HL]; }), .022, this.M.varnish);
    const pinstripe = new THREE.MeshStandardMaterial({ color: 0xe7d2a3, roughness: .34 });
    for (const side of [-1, 1]) {
      const stripe = rows.map(r => {
        const [x, y, z] = r[side < 0 ? 0 : r.length - 1], t = zT(z), exponent = lerp(.72, .36, smooth(0, .45, t));
        return [.088, .102].map(d => [x * Math.max(.001, 1 - d / (y - hK(t))) ** exponent + side * .003, y - d, z]);
      });
      if (side > 0) stripe.reverse();
      this.add(loft(stripe), pinstripe);
    }
    const kl = this.box(.09, .95, 1.1, 0, -.85, -.1, this.M.black); kl.userData.noCast = true;
  }
  deck() {
    const M = this.M, NT = 77, zs = Array.from({ length: NT + 1 }, (_, i) => HZ0 + HL * i / NT).concat([.9, 3.2]).sort((a, b) => a - b);
    const y = (x, t) => { const b = Math.max(hB(t), .001); return hS(t) + .05 * (1 - (x / b) ** 2); };
    const uv = p => [p[0] * 1.9, p[2] * .42];
    const strip = (f, sel) => { const zz = zs.filter(sel); return loft(zz.map(z => { const t = zT(z), b = hB(t), c = Math.min(.62, b * .5), [a, d] = f(b, c); return Array.from({ length: 7 }, (_, i) => { const x = lerp(a, d, i / 6); return [x, y(x, t), z]; }); }), uv); };
    for (const s of [strip((b, c) => [-b, -c], () => 1), strip((b, c) => [c, b], () => 1), strip((b, c) => [-c, c], z => z >= 3.2)]) this.add(s, M.teak);
    // Внутреннюю обшивку с проёмами показываем только при спуске.
    this.shell = new THREE.Group(); this.g.add(this.shell);
    this.add(strip((b, c) => [-c, c], z => z <= .9), M.teak, this.shell);
    // кокпит
    const d = .79, H = d - .22, cz = 2.05, l = 2.3;
    const fl = this.add(new THREE.PlaneGeometry(1.24, l), M.teak); fl.rotation.x = -Math.PI / 2; fl.position.set(0, .22, cz); { const u = fl.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2.3, u.getY(i)); }
    for (const s of [-1, 1]) {
      this.box(.02, H, l, s * .62, .22 + H / 2, cz, M.white);
      this.box(.30, .32, l, s * .47, .38, cz, M.white); this.box(.29, .025, l - .04, s * .47, .553, cz, M.teak);
      const co = this.tube([[s * .70, .80, .95], [s * .73, .90, 1.3], [s * .73, .90, 2.6], [s * .70, .82, 3.25]], .055, M.white); co.scale.set(1, 1, 1);
      this.tube([[s * .73, .955, 1.25], [s * .73, .955, 2.6]], .016, M.varnish);
    }
    this.box(1.24, H, .02, 0, .22 + H / 2, 3.2, M.white);
    this.box(1.24, H, .02, 0, .22 + H / 2, .9, M.white, this.shell);
  }
  cabin() {
    const M = this.M, rows = [], z0 = -2.0, z1 = .93;
    for (let i = 0; i <= 22; i++) {
      const q = i / 22, z = lerp(z0, z1, q), t = zT(z), dk = hS(t) + .02, w = lerp(.42, .80, smooth(0, .55, q)), top = lerp(.02, 1.27 - dk, smooth(0, .36, q));
      const c = [[1, 0], [.965, .45], [.93, .8], [.86, .95], [.72, 1.02], [.4, 1.075], [0, 1.095]]; const r = [];
      for (const [a, b] of c) r.push([-w * a, dk + top * b, z]); for (const [a, b] of c.slice(0, -1).reverse()) r.push([w * a, dk + top * b, z]);
      rows.push(r);
    }
    this.add(loft(rows), M.white, this.shell);
    const e = rows[22]; this.add(loft([e, e.map(p => [p[0], .5, p[2]])]), M.white, this.shell);
    // Стёкла с уплотнением и скруглёнными полированными рамами.
    const windows = new THREE.Group(); this.shell.add(windows);
    const pane = M.glass.clone(); pane.side = THREE.DoubleSide; pane.color.setHex(0x102935);
    for (const s of [-1, 1]) {
      const rim = [0,1].map(k => Array.from({length: 27}, (_,i) => {
        const q = .5 - .5*Math.cos(Math.PI*i/26), z = lerp(-1.05,.55,q);
        const w = lerp(.42,.80,smooth(0,.55,(z-z0)/(z1-z0)));
        const h = .078 * Math.min(1,Math.sqrt(Math.min(q,1-q)*4.6)) ** .68;
        const y = 1.03 + (k ? h : -h), slope = (y-1.03)/.078;
        return [s*(w*(.96-.015*slope)+.013),y,z];
      }));
      this.add(loft(rim),pane,windows);
      const path = rim[0].concat(rim[1].slice(1,-1).reverse());
      this.tube(path,.012,M.black,windows,true);
      this.tube(path.map(([x,y,z])=>[x+s*.008,y,z]),.007,M.alu,windows,true);
      for (const i of [9,17]) this.rod(rim[0][i],rim[1][i],.01,M.alu,windows,10);
    }
    Deck.batch(windows);
    Deck.companionway(this);
    this.box(.5, .045, .5, 0, 1.13, -1.35, M.glass, this.shell);
    for (const s of [-1, 1]) this.tube([[s * .62, 1.27, -.30], [s * .62, 1.35, -.38], [s * .55, 1.36, -1.0], [s * .54, 1.24, -1.1]], .016, M.varnish);
  }
  rig() {
    const M = this.M, mz = -.55, top = 9.7;
    const foot = 1.276;  // шпор мачты на усиленном бимсе над салоном
    const mast = this.add(new THREE.CylinderGeometry(.045, .062, top - foot, 16), M.alu); mast.scale.z = 1.35; mast.position.set(0, (top + foot) / 2, mz);
    this.boom = new THREE.Group(); this.boom.position.set(0, 2.02, mz + .07); this.g.add(this.boom);
    const b = this.add(new THREE.CylinderGeometry(.042, .05, 3.1, 14), M.alu, this.boom); b.rotation.x = Math.PI / 2; b.position.z = 1.55;
    this.rod([0, -.04, 1.4], [0, -.14, 1.4], .02, M.black, this.boom); this.box(.05, .10, .10, 0, -.10, 1.4, M.black, this.boom);
    const w = .0035;
    this.rod([0, 1.08, -3.82], [0, 8.05, mz], w, M.wire); const bz = 2.17; this.rod([0, 4, bz], [0, top, mz], w, M.wire); for (const s of [-1, 1]) this.rod([s * .80, .82, 3.60], [0, 4, bz], w, M.wire);   // ахтерштаг раздвоен, чтобы не проходить через рулевого
   
    for (const s of [-1, 1]) { const sp = [s * .66, 5.0, mz + .1]; this.rod([s * 1.24, .82, mz + .12], sp, w, M.wire); this.rod(sp, [0, 8.05, mz], w, M.wire); this.rod([s * 1.2, .82, mz + .35], [0, 4.9, mz], w, M.wire); this.rod([0, 5.05, mz], sp, .014, M.alu); }
    // указатель ветра на топе
    this.windex = new THREE.Group(); this.windex.position.set(0, top + .22, mz); this.g.add(this.windex); this.rod([0, top, mz], [0, top + .22, mz], .006, M.black);
    const red = new THREE.MeshStandardMaterial({ color: 0xe23b25, emissive: 0x651207, side: THREE.DoubleSide });
    const ar = new THREE.Shape(); ar.moveTo(-.34, 0); ar.lineTo(-.20, .07); ar.lineTo(-.20, .015); ar.lineTo(.16, .015); ar.lineTo(.30, .10); ar.lineTo(.30, -.10); ar.lineTo(.16, -.015); ar.lineTo(-.20, -.015); ar.lineTo(-.20, -.07);
    const am = this.add(new THREE.ShapeGeometry(ar), red, this.windex); am.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    this.mainSheet = this.rod([0, 0, 0], [0, 1, 0], .009, M.ropeB); this.mainSheet2 = this.rod([0, 0, 0], [0, 1, 0], .009, M.ropeB); this.jibSheet2 = this.rod([0, 0, 0], [0, 1, 0], .008, M.ropeR);
    this.jibSheet = this.rod([0, 0, 0], [0, 1, 0], .008, M.ropeR);
  }
  sails() {
    const sailTex = (jib) => canvasTex(1024, 1024, (c, w, h) => {
      c.fillStyle = '#f6f4ec'; c.fillRect(0, 0, w, h);
      const r = rng(jib ? 3 : 5);
      // Панели дакрона, двойной шов и усиления у трёх углов.
      for (let i = 0; i < 9; i++) {
        const y = h * i / 9;
        const tint = c.createLinearGradient(0, y, 0, y + h/9);
        tint.addColorStop(0, 'rgba(126,127,119,.095)');
        tint.addColorStop(.24, 'rgba(255,255,255,.02)');
        tint.addColorStop(.95, 'rgba(232,232,218,.08)');
        tint.addColorStop(1, 'rgba(136,128,112,.16)');
        c.fillStyle = tint; c.fillRect(0, y, w, h/9);
        for (const d of [-3, 0, 3]) {
          c.strokeStyle = d ? 'rgba(89,86,75,.22)' : 'rgba(255,255,255,.9)';
          c.lineWidth = d ? 1 : 3;
          c.beginPath(); c.moveTo(0, y+d); c.lineTo(w, y+d); c.stroke();
        }
      }
      for (let i = 0; i < 4500; i++) {
        c.strokeStyle = r() > .5 ? 'rgba(67,69,55,.05)' : 'rgba(255,255,255,.7)';
        c.lineWidth = r() * 1.5;
        const x = r()*w, y = r()*h;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 25 + r()*90, y + .5); c.stroke();
      }
      for (const [x,y,dx,dy] of [[0,h,1,-1],[w,h,-1,-1],[0,0,1,1]]) {
        c.save(); c.translate(x,y); c.scale(dx,dy);
        for (let i=0; i<4; i++) {
          const size = 174 - i*37;
          c.beginPath(); c.moveTo(0,0); c.lineTo(size*1.6,0); c.lineTo(size*.62,size*.44); c.lineTo(0,size*.71); c.closePath();
          c.fillStyle = 'rgba(145,145,131,.10)'; c.fill();
          c.strokeStyle='rgba(71,73,71,.34)'; c.lineWidth=1.2; c.stroke();
        }
        c.restore();
      }
      c.lineWidth=12; c.strokeStyle='rgba(145,144,135,.62)'; c.strokeRect(0,0,w,h);
      if (!jib) for (const v of [.2,.4]) {
        for (const x of [.03,.24,.46,.66,.83,.96]) {
          c.save(); c.translate(w*x,h*(1-v)); c.scale(1.75,.65);
          c.fillStyle='rgba(145,139,112,.33)'; c.beginPath(); c.arc(0,0,12,0,Math.PI*2); c.fill();
          c.lineWidth=3; c.strokeStyle='#777364'; c.beginPath(); c.arc(0,0,5,0,Math.PI*2); c.stroke(); c.restore();
        }
      }
      if (!jib) { c.fillStyle = 'rgba(40,60,85,.32)'; for (const y of [.17, .36, .55, .74]) c.fillRect(w * .38, h * y, w * .62, 9); c.fillStyle = '#123a63'; c.font = '700 92px Helvetica'; c.textAlign = 'center'; c.save(); c.translate(w * .42, h * .47); c.scale(1.35, .62); c.fillText('24', 0, 0); c.restore(); c.save(); c.translate(w * .45, h * .27); c.scale(1.6, .62); c.strokeStyle = '#c4392b'; c.lineWidth = 13; for (let k = 0; k < 2; k++) { c.beginPath(); for (let i = 0; i <= 40; i++) c.lineTo(-90 + i * 4.5, k * 34 + Math.sin(i / 40 * 12.56) * 14); c.stroke(); } c.restore(); }
      else { c.fillStyle = 'rgba(18,58,99,.88)'; c.fillRect(w * .955, 0, w * .045, h); c.fillRect(0, h * .965, w, h * .035); }
    });
    const mk = jib => {
      const m = new THREE.MeshStandardMaterial({ map: sailTex(jib), roughness: .72, side: THREE.DoubleSide, envMapIntensity: .75 });
      m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float bl=max(dot(-normal,directionalLights[0].direction),0.); reflectedLight.directDiffuse += diffuseColor.rgb*directionalLights[0].color*bl*.17*vec3(1.,.96,.86); float sh=mix(.62,1.06,pow(abs(dot(normal,normalize(vViewPosition))),.8)); reflectedLight.directDiffuse*=sh; reflectedLight.indirectDiffuse*=sh; }
        #endif`); };
      return m;
    };
    const NX = 24, NY = 26;
    const mesh = jib => { const g = loft(Array.from({ length: NY + 1 }, (_, i) => Array.from({ length: NX + 1 }, (_, j) => [j / NX, i / NY, 0]))); const s = this.add(g, mk(jib)); s.userData.nx = NX; s.userData.ny = NY; g.attributes.position.setUsage(THREE.DynamicDrawUsage); return s; };
    this.main = mesh(false); this.jib = mesh(true); this.bel = { m: 0, j: 0 };
    // «колдунчики» — ленточки, которые показывают обтекание
    this.tell = [];
    const tg = new THREE.PlaneGeometry(.30, .034, 8, 1); tg.translate(.15, 0, 0);
    for (const row of [6, 11, 16]) for (const side of [1, -1]) { const m = this.add(tg.clone(), new THREE.MeshStandardMaterial({ color: side > 0 ? 0x0f9d58 : 0xd8261c, emissive: side > 0 ? 0x06391f : 0x4d0b07, side: THREE.DoubleSide })); m.userData.noCast = true; this.tell.push({ m, row, side, col: 7, sail: 'jib' }); }
    const cloth = c => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: .9, emissive: c, emissiveIntensity: .25 });
    for (const row of [2, 5, 9]) for (const side of [1, -1]) { const m = this.add(tg.clone(), cloth(side > 0 ? 0x0f9d58 : 0xd8261c)); m.userData.noCast = true; m.scale.setScalar(1.25); this.tell.push({ m, row, side, col: 8, sail: 'main' }); }
    for (const s of [-1, 1]) for (const k of [.16, .30]) { const m = this.add(new THREE.PlaneGeometry(.42, .03, 10, 1).translate(.21, 0, 0), cloth(0xe23b25)); m.position.set(lerp(s * 1.24, s * .66, k), lerp(.82, 5, k), lerp(-.43, -.45, k)); m.userData.noCast = true; (this.yarn = this.yarn || []).push(m); }
    this.rod([0, 1.35, -3.693], [0, 1.68, -3.539], .012, this.M.rope);
    this.furl = this.rod([0, 1.68, -3.539], [0, 7.86, -.639], .05,
      new THREE.MeshStandardMaterial({ roughness:.74, map: canvasTex(128, 512, (c,w,h) => {
        c.fillStyle='#24466a'; c.fillRect(0,0,w,h);
        for (let i = -1; i < 16; i++) {
          c.fillStyle='rgba(20,33,57,.38)'; c.beginPath(); c.moveTo(0,i*32);
          c.lineTo(w,i*32+32); c.lineTo(w,i*32+34); c.lineTo(0,i*32+2); c.fill();
        }
      }) }));
    this.furlRest = this.furl.quaternion.clone();
    for (const row of [4, 10, 16, 21]) { const m = this.add(tg.clone(), new THREE.MeshStandardMaterial({ color: 0xe8462a, emissive: 0x541205, side: THREE.DoubleSide })); m.userData.noCast = true; this.tell.push({ m, row, side: 0, col: NX, sail: 'main' }); }
  }
  gear() {
    const M = this.M;
    for (const s of [-1, 1]) {
            const pt = [-2.6, -1.4, -.2, 1.0, 2.1].map(z => { const t = zT(z), x = s * (hB(t) - .06); this.rod([x, hS(t), z], [x * 1.0, hS(t) + .56, z], .011, M.steel); return [x, hS(t) + .55, z]; });
      const bow = [s * .33, hS(.06) + .58, -3.35], st = [s * .86, hS(1) + .58, 3.25], pts = [bow, ...pt, st];
      for (let i = 0; i < pts.length - 1; i++) { this.rod(pts[i], pts[i + 1], .004, M.wire); const lo = p => [p[0], p[1] - .28, p[2]]; this.rod(lo(pts[i]), lo(pts[i + 1]), .003, M.wire); }
      this.rod([s * .33, hS(.06), -3.35], bow, .013, M.steel); this.rod([s * .86, hS(1), 3.25], st, .013, M.steel);
    }
    this.tube([[-.33, 1.61, -3.35], [-.2, 1.63, -3.75], [0, 1.64, -3.9], [.2, 1.63, -3.75], [.33, 1.61, -3.35]], .013, M.steel); this.rod([0, 1.08, -3.78], [0, 1.64, -3.9], .013, M.steel);
    this.tube([[-.86, 1.32, 3.25], [-.84, 1.32, 3.6], [-.3, 1.32, 3.66]], .013, M.steel); this.tube([[.86, 1.32, 3.25], [.84, 1.32, 3.6], [.3, 1.32, 3.66]], .013, M.steel);
    for (const s of [-1, 1]) this.rod([s * .84, .76, 3.6], [s * .84, 1.32, 3.6], .013, M.steel);
    // блок гика-шкота на крыше рубки; погон стакселя, по которому каретка сама переезжает на другой борт
    this.box(.09, .05, .09, 0, 1.335, -.02, M.black); this.tube([[-.52, 1.27, -.90], [-.26, 1.325, -.97], [0, 1.34, -.99], [.26, 1.325, -.97], [.52, 1.27, -.90]], .012, M.black); this.car = this.box(.07, .05, .06, 0, 1.36, -.98, M.steel); this.box(.05, .04, .05, -.09, 1.33, -.62, M.black);
    // руль, штурвал стоит в js/skipper.js
    this.rud = new THREE.Group(); this.rud.position.set(0, 0, 3.733); this.g.add(this.rud);
    Deck.foredeck(this); Deck.stern(this);
    Deck.cockpit(this);
    // Спасательный круг и флаг.
    const lb = this.add(new THREE.TorusGeometry(.20, .055, 14, 36, Math.PI * 2), new THREE.MeshStandardMaterial({ map: canvasTex(256, 16, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f4f1ea' : '#e2521f'; c.fillRect(i * 32, 0, 32, h); } }), roughness: .7 })); lb.position.set(-.55, 1.12, 3.62);
    this.rod([.55, .78, 3.62], [.55, 1.95, 3.86], .012, M.varnish);
    this.flag = this.add(new THREE.PlaneGeometry(.62, .40, 22, 8), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8, map: canvasTex(192, 128, (c, w, h) => { c.fillStyle = '#f2efe6'; c.fillRect(0, 0, w, h); c.fillStyle = '#17487c'; c.fillRect(0, h * .62, w, h * .38); c.fillStyle = '#e2521f'; c.beginPath(); c.arc(w * .5, h * .60, 26, Math.PI, 0); c.fill(); }) })); this.flag.geometry.translate(.31, 0, 0); this.flag.position.set(.55, 1.72, 3.82);
    this.flag0 = this.flag.geometry.attributes.position.array.slice();
  }
  screens() {
    this.scr = {};
    const mk = (k, x) => { const c = document.createElement('canvas'); c.width = 384; c.height = 272; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = this.add(new THREE.PlaneGeometry(.295, .209), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(x, 1.075, .963); m.userData.noCast = true; this.scr[k] = { c, g: c.getContext('2d'), t }; };
    mk('sonar', .46); mk('speed', -.46);
  }
  drawScreens(sim, hist, log) {
    let { g, c, t } = this.scr.speed; const W = c.width, H = c.height; const bg = '#07131b';
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.textAlign = 'left'; g.fillStyle = '#8fb6c9'; g.font = '600 30px Helvetica'; g.fillText('ХОД, узлы', 22, 44); g.fillStyle = '#f3fbff'; g.font = '700 100px Helvetica'; g.fillText(Math.max(0, sim.u * KN).toFixed(1), 18, 138); drawLog(g, 18, 160, W - 36, 96, log); t.needsUpdate = true;
    ({ g, c, t } = this.scr.sonar); drawSonar(g, W, H, sim, hist, true); t.needsUpdate = true;
  }
  update(sim, t, dt) {
    this.seaTime.value = t;
    const g = this.g; g.position.set(sim.x, sim.y, sim.z); g.rotation.set(sim.pitch, -sim.psi, -sim.phi); g.updateMatrixWorld(true);
    const bm = Math.sign(sim.boom) * Math.min(Math.abs(sim.boom), 1.29); this.boom.rotation.y = bm; this.rud.rotation.y = sim.helm; this.windex.rotation.y = -sim.awa;
    const ease = (o, k, v) => { o[k] += (v - o[k]) * Math.min(1, dt * 6); };
    ease(this.bel, 'm', Math.sign(sim.alphaM) * (1 - .8 * sim.flow.m) * -1); ease(this.bel, 'j', Math.sign(sim.alphaJ) * (1 - .8 * sim.flow.j) * -1);
    const rf = sim.reefValue(1, .80, .60), aw = Math.min(sim.aws / 7, 1.8);
    const P = this.ph = this.ph || { f: 0, s: 0, y: 0 }; P.f += dt * (7 + aw * 5); P.s += dt * (9 + 5 * aw); P.y += dt * (9 + 6 * clamp(sim.aws / 6, .1, 1.5));
    // Грот опускается по ликпазу. Материал ниже ползуна собирается
    // складками вдоль гика, верхняя часть ещё держит форму на ветру.
    const down = 1 - sim.mainK * rf;
    this.shape(this.main, v => {
      const height = Math.max(0, v - down);
      const pleat = 1 - smooth(-.015,.043,v-down);
      const packed = down * (.09 * smooth(0,.18,v) + .075*v);
      const stack = Math.min(1, down * 4);
      return {
        o: [0, 2.10 + 7.35*height + packed, -.465],
        c: lerp(2.95,.22,v) + .42*Math.sin(Math.PI*v),
        a: bm + this.bel.m*.16*height*(.8+.5*sim.sheet),
        d: .105*(1-.25*v), stay: 1,
        fold: pleat * stack,
      };
    }, this.bel.m, sim.flow.m, aw, t, 1, sim.bub.m);
    for (const e of this.tell) if (e.sail === 'main') e.m.visible = e.row/this.main.userData.ny > down+.025;
    // стаксель
    const jk = sim.jibK;
    this.jib.visible = this.jibSheet.visible = jk > .012;
    const jr = sim.reefValue(1, .86, .68);
    // Рулон вращается на штаге и утолщается по мере уборки.
    const roll = 1 - jk * jr;
    this.furl.scale.x = this.furl.scale.z = .18 + .88 * Math.sqrt(roll);
    this.furl.quaternion.copy(this.furlRest); this.furl.rotateY(roll * 38);
    for (const e of this.tell) if (e.sail === 'jib') e.m.visible = jk > .9;
    this.shape(this.jib, v => {
      // Поднимаем галс на стропке над ограждением носа.
      const y = lerp(1.68, 7.86, v*jr);
      return { o: [0,y,-3.82+(y-1.08)*3.27/6.97],
        c: jk*(lerp(3.02*jr,.06,v)+.05*Math.sin(Math.PI*v)),
        a: sim.jibA + this.bel.j * .20 * v, d: .125, lift: .095*jk*(1-v) };
    }, this.bel.j, sim.flow.j, aw, t, 2, sim.bub.j);
    // шкоты
    const q = Math.sin(bm), w = Math.cos(bm), be = new THREE.Vector3(q * 1.4, 1.88, -.48 + w * 1.4);
    this.span(this.mainSheet, be, new THREE.Vector3(.025, 1.36, -.02)); this.span(this.mainSheet2, be.clone().add(new THREE.Vector3(.02, 0, .03)), new THREE.Vector3(-.03, 1.36, 0));
    const jp = this.jib.geometry.attributes.position, n = this.jib.userData.nx; const cl = new THREE.Vector3(jp.getX(n), jp.getY(n), jp.getZ(n));
    const kx = clamp(cl.x * .6, -.50, .50); this.carX = (this.carX || 0) + (kx - (this.carX || 0)) * Math.min(1, dt * 5); this.car.position.set(this.carX, 1.365 - .26 * this.carX ** 2, -.99 + .33 * this.carX ** 2); this.span(this.jibSheet, cl, this.car.position); this.span(this.jibSheet2, this.car.position, new THREE.Vector3(-.09, 1.345, -.62)); this.jibSheet2.visible = this.jibSheet.visible;
    this.tells(sim, t); this.crew.update(sim, t, dt);
    // флаг
    const f = this.flag.geometry.attributes.position, f0 = this.flag0;
    for (let i = 0; i < f.count; i++) {
      const x=f0[i*3], y=f0[i*3+1], phase=x*11-P.f+.6*y;
      const amp=x*(.037+.075*aw);
      const z=amp*(Math.sin(phase)+.27*Math.sin(2.15*phase+y*6+Math.sin(.6*t)));
      f.setXYZ(i, x-.56*z*z/(x+.05), y-x*x*.41/(1+aw)+.24*amp*Math.cos(phase+y*4), z);
    }
    f.needsUpdate = true; this.flag.geometry.computeVertexNormals();
    this.flag.rotation.y = Math.atan2(-Math.cos(sim.awa), -Math.sin(sim.awa));
  }
  shape(mesh, f, bel, luff, aw, t, seed, bub) {
    const p = mesh.geometry.attributes.position, nx = mesh.userData.nx, ny = mesh.userData.ny; let k = 0;
    for (let i = 0; i <= ny; i++) {
      const v = i / ny, r = f(v), s = Math.sin(r.a), c = Math.cos(r.a), st = r.stay ? this.stay(r.o[1], r.o[2], r.a, r.c) : null, wr = st && Math.abs(r.a) > Math.abs(st.th), sS = wr ? Math.sin(st.th) : 0, cS = wr ? Math.cos(st.th) : 0;
      for (let j = 0; j <= nx; j++) {
        const u = j / nx, l = r.c * u; let b = bel * r.d * r.c * 4 * u * (1 - u) * (1.35 - .7 * u);
        b += luff * r.c * .055 * (.4 + aw) * Math.sin(u * 7.5 - this.ph.s + v * 5 + seed) * u * (seed === 1 && i === 0 ? 0 : 1) + (1 - luff) * .006 * r.c * Math.sin(u * 9 - t * 6 + v * 11) * u * u;
        // передняя кромка теряет ветер первой: вмятина у мачты, которая дрожит
        if (bub > .01) { const w2 = Math.exp(-(((u - .18) / .15) ** 2)); b -= Math.sign(bel || 1) * bub * (1 - luff * .6) * r.c * w2 * (.095 + .070 * Math.sin(t * 17 + v * 9 + seed) + .026 * Math.sin(t * 29 - v * 15)); }
        if (r.fold) {
          const kink = Math.sin(i*2.35+u*.88);
          b = lerp(b, kink*(.068+.047*Math.sin(u*Math.PI))*smooth(0,.07,u), r.fold);
        }
        let ds = s, dc = c, px = 0, pz = 0, ll = l; if (st) { b *= 1 - st.e * (1 - smooth(0, .7, Math.abs(l - st.r))); if (wr) { if (l <= st.r) { ds = sS; dc = cS; } else { px = sS * st.r; pz = cS * st.r; ll = l - st.r; } } }
        p.setXYZ(k++, r.o[0] + px + ds * ll + dc * b, r.o[1] + (r.lift || 0) * u * u, r.o[2] + pz + dc * ll - ds * b);
      }
    }
    p.needsUpdate = true; mesh.geometry.computeVertexNormals();
  }
  stay(y, oz, a, ch) {                  // ванты на стороне гика: парус ложится на них, а не проходит насквозь
    const sg = Math.sign(a) || 1; let best = null;
    for (const [p, q] of SHROUDS) { if (y < p[1] || y > q[1]) continue; const k = (y - p[1]) / (q[1] - p[1]), x = lerp(p[0], q[0], k), dz = lerp(p[2], q[2], k) - oz; if (dz <= .02) continue; const r = Math.hypot(x, dz), th = Math.atan2(x, dz) - .06 / r; if (r < ch && (!best || th < best.th)) best = { r, th }; }
    if (!best || Math.abs(a) < best.th - .3) return null; best.e = smooth(-.3, 0, Math.abs(a) - best.th); best.th *= sg; return best;
  }
  hug(e, s, ang, fl, t) {               // ленточка лежит вдоль изогнутого паруса на своей стороне и не уходит сквозь него
    const q = e.m.geometry.attributes.position, p = s.geometry.attributes.position, n = s.userData.nx + 1, r0 = e.row * n;
    if (!e.b) { e.b = q.array.slice(); e.k = e.m.scale.x; e.m.scale.setScalar(1); e.m.position.set(0, 0, 0); e.m.rotation.set(0, 0, 0); }
    const a = this._ha || (this._ha = new THREE.Vector3()), b = this._hb || (this._hb = new THREE.Vector3()), T = this._ht || (this._ht = new THREE.Vector3()), ca = Math.cos(ang), sa = Math.sin(ang);
    for (let k = 0; k < q.count; k++) {
      const gx = e.b[k * 3] * e.k, gy = e.b[k * 3 + 1] * e.k; let dist = gx * ca;
      a.fromBufferAttribute(p, r0 + e.col);
      for (let c = e.col; c < n - 1; c++) { b.fromBufferAttribute(p, r0 + c + 1); const L = a.distanceTo(b); T.copy(b).sub(a).divideScalar(Math.max(L, 1e-6)); if (dist <= L || c === n - 2) break; dist -= L; a.copy(b); }
      const nl = Math.hypot(T.x, T.z) || 1, nx = T.z / nl, nz = -T.x / nl;
      const w = Math.sin(e.b[k * 3] * 26 - t * 19 + e.row) * .022 * fl * e.b[k * 3] * 5 * e.k, off = e.side * Math.max(.025, .065 + w);
      q.setXYZ(k, a.x + T.x * dist + nx * off, a.y + T.y * dist + gx * sa + gy, a.z + T.z * dist + nz * off);
    }
    q.needsUpdate = true;
  }
  tells(sim, t) {
    for (const y of this.yarn) { const w = clamp(sim.aws / 6, .1, 1.5); y.rotation.set(0, Math.atan2(-Math.cos(sim.awa), -Math.sin(sim.awa)) + .12 * Math.sin(t * 6 + y.position.y * 4), -.9 * (1 - smooth(1, 4, sim.aws)) - .1, 'YXZ'); const q = y.geometry.attributes.position; for (let k = 0; k < q.count; k++) q.setZ(k, Math.sin(q.getX(k) * 17 - this.ph.y) * .11 * q.getX(k)); q.needsUpdate = true; }
    for (const e of this.tell) {
      const mn = e.sail === 'main', a = Math.abs(mn ? sim.alphaM : sim.alphaJ) / RAD, sg = Math.sign(mn ? sim.boom : sim.jibA) || 1;
      const s = this[e.sail], p = s.geometry.attributes.position, n = s.userData.nx + 1, i = e.row * n + e.col, j = e.col ? i - 1 : i;
      const A = new THREE.Vector3().fromBufferAttribute(p, i), B = new THREE.Vector3().fromBufferAttribute(p, j), d = A.clone().sub(B).normalize();
      const nrm = new THREE.Vector3(d.z, 0, -d.x).normalize(); let up = 0, fl = .22;
      if (e.side) { const lee = e.side === sg; if (lee) { const st = smooth(21, 30, a); fl += st; up = -st * 1.25; } else { const lu = 1 - smooth(9, 14, a); fl += lu; up = lu * 1.1; } }
      else { const st = smooth(22, 32, a); fl += st * .9 + sim.flow.m * .5; up = -st * 1.45; }
      if (e.side) { this.hug(e, s, up + Math.sin(t * 13 + e.row) * .35 * fl, fl, t); continue; }
      e.m.position.copy(A); e.m.rotation.set(0, Math.atan2(-d.z, d.x), up + Math.sin(t * 13 + e.row) * .35 * fl, 'YXZ');
      const q = e.m.geometry.attributes.position; for (let k = 0; k < q.count; k++) q.setZ(k, Math.sin(q.getX(k) * 26 - t * 19 + e.row) * .022 * fl * q.getX(k) * 5); q.needsUpdate = true;
      if (e.sh) { const lee = e.side === sg; e.sh.visible = lee; if (lee) { e.sh.position.copy(A).addScaledVector(nrm, -.090 * e.side); e.sh.rotation.copy(e.m.rotation); e.sh.geometry.attributes.position.array.set(q.array); e.sh.geometry.attributes.position.needsUpdate = true; } }
    }
  }
}
function drawWind(g, W, sim) {            // прибор ветра и курса: картушка компаса вокруг, лодка в центре, жёлтая стрелка показывает, откуда дует
  const R = W / 2, s = W / 300; g.clearRect(0, 0, W, W); g.save(); g.translate(R, R); g.scale(s, s);
  g.fillStyle = 'rgba(5,18,28,.55)'; g.beginPath(); g.arc(0, 0, 146, 0, 7); g.fill();
  g.save(); g.rotate(-sim.psi); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 10) { g.save(); g.rotate(d * RAD); g.fillStyle = d % 30 ? 'rgba(190,220,235,.45)' : '#dcebf2'; g.fillRect(-1.5, -144, 3, d % 30 ? 7 : 12); if (d % 90 === 0) { g.font = '700 26px "Avenir Next",Helvetica'; g.fillStyle = d ? '#f2f8fb' : '#ff7a62'; g.fillText('СВЮЗ'[d / 90], 0, -117); } else if (d % 30 === 0) { g.font = '600 16px "Avenir Next",Helvetica'; g.fillStyle = '#b4ccd8'; g.fillText(d, 0, -119); } g.restore(); } g.restore();
  g.lineWidth = 6; g.strokeStyle = '#d8412f'; g.beginPath(); g.arc(0, 0, 96, -Math.PI / 2 - 1.05, -Math.PI / 2 - .12); g.stroke(); g.strokeStyle = '#25a566'; g.beginPath(); g.arc(0, 0, 96, -Math.PI / 2 + .12, -Math.PI / 2 + 1.05); g.stroke();
  g.fillStyle = 'rgba(242,248,251,.16)'; g.strokeStyle = 'rgba(242,248,251,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -80); g.bezierCurveTo(38, -34, 38, 30, 27, 72); g.lineTo(-27, 72); g.bezierCurveTo(-38, 30, -38, -34, 0, -80); g.fill(); g.stroke();
  g.save(); g.rotate(sim.awa); g.fillStyle = '#ffb52e'; g.beginPath(); g.moveTo(0, -50); g.lineTo(-15, -101); g.lineTo(0, -92); g.lineTo(15, -101); g.fill(); g.restore();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#f2f8fb'; g.font = '700 40px "Avenir Next",Helvetica'; g.fillText(String(Math.round(((sim.psi / RAD) % 360 + 360) % 360) % 360).padStart(3, '0') + '°', 4, 12); g.fillStyle = '#ffcf73'; g.font = '600 22px "Avenir Next",Helvetica'; g.fillText((sim.aws * KN).toFixed(0) + ' уз', 0, 42);
  g.restore();
}
function drawLog(g, x, y, w, h, log) {   // запись хода за последнюю минуту
  g.strokeStyle = 'rgba(190,220,235,.25)'; g.lineWidth = 1.5; for (let k = 0; k <= 6; k += 2) { g.beginPath(); g.moveTo(x, y + h - k / 7 * h); g.lineTo(x + w, y + h - k / 7 * h); g.stroke(); }
  g.strokeStyle = '#ffb52e'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); const n = log.length; for (let i = 0; i < n; i++) g.lineTo(x + w - (n - 1 - i) * w / 149, y + h - clamp(log[i], 0, 7) / 7 * h); g.stroke();
}
function drawSonar(g, W, H, sim, hist, small) {
  g.fillStyle = '#07131b'; g.fillRect(0, 0, W, H);
  const d = sim.depth, mx = Math.max(6, Math.ceil(Math.max(...hist, 4) / 5) * 5), top = 0, y = v => top + v / mx * (H - 6);
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0d3a55'); gr.addColorStop(1, '#07202f'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const n = hist.length, dx = W / 119; g.beginPath(); g.moveTo(W, H); for (let i = 0; i < n; i++) g.lineTo(W - i * dx, y(hist[n - 1 - i])); g.lineTo(W - (n - 1) * dx, H); g.closePath();
  const b = g.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#ffcf5a'); b.addColorStop(.5, '#e0762a'); b.addColorStop(1, '#6b2a18'); g.fillStyle = b; g.fill();
  g.strokeStyle = '#fff1b8'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(W - i * dx, y(hist[n - 1 - i])); g.stroke();
  g.setLineDash([8, 7]); g.strokeStyle = '#ff5a4a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y(sim.draft)); g.lineTo(W, y(sim.draft)); g.stroke(); g.setLineDash([]);
  g.textAlign = 'left'; g.shadowColor = '#000'; g.shadowBlur = 8; g.fillStyle = d < 2.2 ? '#ff7a68' : '#f3fbff';
  if (small) { g.fillStyle = '#bfe0ee'; g.font = '600 28px Helvetica'; g.fillText('ГЛУБИНА, м', 20, 42); g.fillStyle = d < 2.2 ? '#ff7a68' : '#f3fbff'; g.font = '700 104px Helvetica'; g.fillText(Math.max(0, d).toFixed(1), 16, 140); }
  g.shadowBlur = 0;
}

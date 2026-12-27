// Люди на борту. Person: общая фигура с руками и ногами. Crew: матрос. Он работает со шкотами у лебёдок,
// а когда паруса настроены, сидит за столиком под ветром, пьёт вино, подливает себе и рулевому, курит.
// Всё в осях лодки. В своих осях матрос смотрит в +z, правая рука у него со стороны −x.
'use strict';
const TBL = { y: .885, z: 1.70 }, SIT = { x: .47, y: .665, z: 1.62, hip: .702 }, MUG = { h: .200, r: .031, y0: .098, d: .072, foot: .034, hold: .058 }, BOT = { h: .300, r: .037 }, RAIL = { x: .34, y: 1.02, z: 2.20 }, DESK = { x: 0, y: .885, z: 1.925 }, MINE = { ...RAIL };   // MUG — бокал: высота, радиус края, дно и глубина чаши, основание, где его держат за ножку; BOT — бутылка. Бокал рулевого: подстаканник на колонке штурвала или столик, MINE — где он сейчас
// Затяжка: пальцы лежат поперёк лица ниже носа, локоть отведён, между губами и пальцами остаётся место (gap).
// Иначе кисть поднимается к самым глазам, и камера от первого лица оказывается внутри неё.
const PUFF = { dir: [-.93, .30, .20], gap: .034, hold: [-.004, .004, .146], elbow: [1.10, -.55, .05], fingers: [.20, .26, .75, .85, .50] };
// Жидкость в бокале. Профиль совпадает с внутренней стенкой сетки.
// Высоты в расчёте отсчитываются от дна чаши, ось Y — вдоль ножки.
class Wine {
  constructor(glass, bowl, wine, A, N) {
    Object.assign(this, { g: glass, wine, A, N });
    this.up = new THREE.Vector3(); this.q = new THREE.Quaternion();
    this.dir = new THREE.Vector3(); this.last = new THREE.Vector3();
    this.bowl = bowl;
    this.h = MUG.h - MUG.y0;
    this.cos = []; this.sin = [];
    for (let i = 0; i < A; i++) {
      this.cos.push(Math.cos(i * 2 * Math.PI / A)); this.sin.push(Math.sin(i * 2 * Math.PI / A));
    }
    this.vessel(false);
  }
  vessel(cup) {
    // Расчёт свободной поверхности одинаковый, но в термокружке
    // прямые стенки. При смене посуды пересчитываем сечения один раз.
    this.radii = cup ? [.0296, .0308] : this.bowl.map(([r]) => Math.max(0, r - .0006));
    this.level = null;
    this.slices = Array.from({length: 40}, (_, i) => this.radius(this.h * (i + .5) / 40));
  }
  radius(y) {
    const t = y * (this.radii.length - 1) / this.h, i = Math.floor(t);
    if (i < 0 || i >= this.radii.length - 1) return 0;
    return lerp(this.radii[i], this.radii[i + 1], t - i);
  }
  // Доля площади круга под секущей плоскостью на каждом уровне.
  volume(d, u, v) {
    const dy = this.h / this.slices.length;
    let sum = 0;
    for (let i = 0; i < this.slices.length; i++) {
      const r = this.slices[i], x = (d - (i + .5) * dy * v) / (r * u);
      if (x >= 1) sum += r * r;
      else if (x > -1) sum += r * r * (Math.acos(-x) + x * Math.sqrt(1 - x*x)) / Math.PI;
    }
    return sum;
  }
  plane(level, u, v) {
    const fill = level * MUG.d;
    if (u < .055) return fill * v;
    // Интеграл при вертикальном бокале с неполным последним слоем.
    let target = 0;
    const end = fill / this.h * this.slices.length;
    for (let i = 0; i < end; i++) target += this.slices[i] ** 2 * Math.min(1, end - i);
    let lo = -.055, hi = this.h * v - this.radii.at(-1) * u - .00035;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (this.volume(mid, u, v) < target) lo = mid; else hi = mid;
    }
    return lerp(fill * v, hi, smooth(.055, .13, u));
  }
  // В сечении через ось чаши ищем середину поверхности. При глотке
  // вся жидкость может находиться по одну сторону от оси ножки.
  center(d, u, v) {
    let a = Infinity, b = -Infinity;
    for (const sign of [-1, 1]) {
      let x = 0, y = 0, f = -d;
      for (let i = 1; i < this.radii.length; i++) {
        const X = sign * this.radii[i], Y = this.h * i / (this.radii.length - 1);
        const F = u * X + v * Y - d;
        if (f * F <= 0 && f !== F) {
          const s = f / (f - F), p = v * lerp(x, X, s) - u * lerp(y, Y, s);
          a = Math.min(a, p); b = Math.max(b, p);
        }
        x = X; y = Y; f = F;
      }
    }
    return (a + b) * .5;
  }
  update(level, dt) {
    const { wine, g, A, N, up, dir, q } = this;
    if (!(wine.visible = level > .012)) { up.setScalar(0); this.level = 0; return; }
    dir.set(0, 1, 0).applyQuaternion(g.getWorldQuaternion(q).invert());
    // Небольшое запаздывание при подъёме рукой. Крен и дифферент
    // уже входят в мировое вращение бокала.
    if (!up.lengthSq()) up.copy(dir);
    else up.lerp(dir, 1 - Math.exp(-dt * 22)).normalize();
    if (level === this.level && up.distanceToSquared(this.last) < 1e-6) return;
    this.level = level; this.last.copy(up);
    const len = Math.hypot(up.x, up.z), cx = len ? up.x / len : 1, cz = len ? up.z / len : 0;
    const v = Math.max(-.11, up.y), u = Math.sqrt(Math.max(0, 1 - v*v));
    const d = this.plane(level, u, v), mid = this.center(d, u, v);
    if (!Number.isFinite(mid)) { wine.visible = false; return; }
    const x = u * d + v * mid, y = v * d - u * mid;
    this.height = MUG.y0 + d / Math.max(.1, v);
    const p = wine.geometry.attributes.position;
    // Из середины зеркала проводим лучи до стенок. У верхнего кольца
    // отдельные нормали, поэтому блик не заворачивается на боковину.
    for (let j = 0; j <= N; j++) {
      const angle = j * Math.PI / (2 * N), h = Math.sin(angle), down = Math.cos(angle);
      for (let i = 0; i < A; i++) {
        const dx = h * this.cos[i] * v - down * u, dy = -h * this.cos[i] * u - down * v, dz = h * this.sin[i];
        let lo = 0, hi = .137;
        for (let k = 0; k < 11; k++) {
          const l = (lo + hi) / 2, r = this.radius(y + l * dy);
          if ((x + l * dx) ** 2 + (l * dz) ** 2 < r*r) lo = l; else hi = l;
        }
        const X = x + lo * dx, Y = MUG.y0 + y + lo * dy, Z = lo * dz;
        p.setXYZ(i + j*A, X*cx - Z*cz, Y, X*cz + Z*cx);
        if (j === N) p.setXYZ(i + (N+1)*A, X*cx - Z*cz, Y, X*cz + Z*cx);
      }
    }
    p.setXYZ(A * (N + 2), x*cx, y + MUG.y0, x*cz);
    p.needsUpdate = true; wine.geometry.computeVertexNormals();
  }
}

class Person {
  constructor(boat, look) {
    this.b = boat; this.v = Array.from({ length: 12 }, () => new THREE.Vector3());
    const std = (c, r, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r }, o));
    const stripes = n => canvasTex(16, 512, (c, w, h) => { c.fillStyle = '#f3f1ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d3f6e'; for (let i = 0; i < n; i++) c.fillRect(0, (i + .3) * h / n, w, h / n * .42); });
    const T = this.M = { skin: std(0xd99a72, .62), red: std(0xd27a5c, .6), hair: std(0x9a4e20, .9), navy: std(0x1b2d4a, .85), white: std(0xf4f2ec, .8), boot: std(0x23262b, .6), pants: std(0x1b2d4a, .85), eye: std(0xffffff, .25), dark: std(0x1a2a33, .3), shirt: std(0xffffff, .88, { map: stripes(11) }), sleeve: std(0xffffff, .88, { map: stripes(6) }),
      glass: Deck.glassMaterial(), wine: std(0x650519, .16, { emissive: 0x480419, emissiveIntensity: .42, envMapIntensity: .32, side: THREE.DoubleSide }),
      foil: std(0x721226, .28, { metalness: .48 }), bottle: new THREE.MeshPhysicalMaterial({ color: 0x172b14, roughness: .16, clearcoat: 1, clearcoatRoughness: .07, envMapIntensity: .6 }) };
    this.filter = Deck.filter();
    this.life = new Life(); this.face = new Face(); this.hp = new THREE.Vector3(0, 1.4, 2); this.sees = { yaw: 0, pitch: 0 }; this.mo = 0; this.inv = new THREE.Matrix4(); if (look) for (const k in look.mat) T[k] = std(...look.mat[k]); this.look = look || { beard: true, sailor: true }; this.body();
  }
  m(geo, mat, p, x, y, z, sx, sy, sz) { const o = this.b.add(geo, mat, p); o.position.set(x || 0, y || 0, z || 0); if (sx) o.scale.set(sx, sy, sz); return o; }
  ball(r, mat, p, x, y, z, sx, sy, sz) { return this.m(new THREE.SphereGeometry(r, 28, 20), mat, p, x, y, z, sx, sy, sz); }
  lathe(pr, mat, p) { return this.b.add(new THREE.LatheGeometry(pr.map(q => new THREE.Vector2(...q)), 36), mat, p); }
  table() { Deck.table(this); }
  // подстаканник рулевого на колонке штурвала
  holder() {
    const b = this.b, M = b.M, { x, y, z } = RAIL, r = MUG.foot + .010; this.m(new THREE.CylinderGeometry(r, r, .006, 32), M.steel, null, x, y - .004, z);
    for (const h of [.002, .048]) { const o = this.m(new THREE.TorusGeometry(r, .0035, 10, 40), M.steel, null, x, y + h, z); o.rotation.x = Math.PI / 2; }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .6, c = Math.cos(a) * r, d = Math.sin(a) * r; b.rod([x + c, y, z + d], [x + c, y + .048, z + d], .003, M.steel, null, 8); }
    b.rod([0, y - .02, 2.21], [x, y - .012, z], .011, M.steel, null, 14);
  }
  cigarette() {
    const T = this.M, c = this.cig = new THREE.Group(); this.g.add(c); c.scale.setScalar(1.06); const cy = (r, l, z, mat) => { const o = this.m(new THREE.CylinderGeometry(r, r, l, 14), mat, c, 0, 0, z); o.rotation.x = Math.PI / 2; return o; };
    cy(.0043, .024, .012, this.filter);
    cy(.00415, .046, .047, T.white);
    const ash = new THREE.MeshStandardMaterial({ color: 0x7d7772, roughness: 1 });
    cy(.0041, .003, .0715, ash);
    this.coal = cy(.00414, .0025, .074, new THREE.MeshStandardMaterial({ color: 0x491605, emissive: 0xf53c0a, roughness: 1 }));
    const end = this.lathe([[.0041, .075], [.0042, .077], [.0035, .080], [.002, .081], [0, .080]], ash, c);
    end.rotation.x = Math.PI / 2;
    const attr = end.geometry.attributes.position, rand = rng(301);
    for (let i = 0; i < attr.count; i++) attr.setY(i, attr.getY(i) + (rand() - .5) * .0018);
    end.geometry.computeVertexNormals();
    // дым живёт в мире, а не на лодке: его сносит ветром
    const N = 192, g = new THREE.BufferGeometry(); this.sm = Array.from({ length: N }, () => ({ l: 0, d: 1, a: 0, s: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })); this.sk = 0; this.puffT = 0; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('q', new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    this.smoke = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(1, 1, 1) }, h: { value: 800 } }, vertexShader: 'attribute vec2 q;varying float a;uniform float h;void main(){vec4 p=modelViewMatrix*vec4(position,1.);a=q.y*smoothstep(.12,.7,-p.z);gl_Position=projectionMatrix*p;gl_PointSize=q.y>0.?clamp(h*q.x*projectionMatrix[1][1]/-p.z,1.,320.):0.;}', fragmentShader: 'varying float a;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float k=1.-smoothstep(0.,1.,d);if(a<=0.)discard;gl_FragColor=vec4(c,k*k*a);}' }));
    this.smoke.frustumCulled = false; this.smoke.layers.set(1); this.smoke.renderOrder = 951; this.smoke.onBeforeRender = rr => { const t = rr.getRenderTarget(); this.smoke.material.uniforms.h.value = (t ? t.height : rr.domElement.height) * .5; }; this.b.g.parent.add(this.smoke);
  }
  waft(sim, t, dt, tip, mouth, dir, ex, lit) {
    const P = this.smoke.geometry.attributes.position, Q = this.smoke.geometry.attributes.q, w = windAt(sim.x, sim.z, t), s = Math.sin(sim.psi), c = Math.cos(sim.psi), bx = s * sim.u + c * sim.v, bz = -c * sim.u + s * sim.v, R = () => Math.random() - .5;
    const born = (p, v, a, sz, d) => { const e = this.sm[this.sk++ % this.sm.length]; e.p.copy(p); e.v.set(bx + v.x + R() * .10, v.y + R() * .08, bz + v.z + R() * .10); e.a = a; e.s = sz; e.l = e.d = d * (.8 + Math.random() * .4); };
    const up = this._up || (this._up = new THREE.Vector3(0, .22, 0)); this.puffT += lit === false ? 0 : dt * (31 + 42 * ex); while (this.puffT > 1) { this.puffT--; if (Math.random() < 42 * ex / (31 + 42 * ex)) born(mouth, dir, .30, .036, 2.1); else born(tip, up, .21, .014, 1.65); }
    const kx = bx + (w.x - bx) * .22, kz = bz + (w.z - bz) * .22;
    this.sm.forEach((e, i) => { if (e.l > 0) { e.l -= dt; const k = Math.min(1, dt * 2.2); e.v.x += (kx - e.v.x) * k; e.v.z += (kz - e.v.z) * k; e.v.y += (.20 - e.v.y) * k; const curl = (e.d - e.l) * .12;
      e.v.x += Math.sin(t * 5 + e.p.y * 8) * dt * curl; e.v.z += Math.cos(t * 4 + e.p.y * 8) * dt * curl;
      e.p.addScaledVector(e.v, dt); } const f = clamp(1 - e.l / e.d, 0, 1); P.setXYZ(i, e.p.x, e.p.y, e.p.z); Q.setXY(i, e.s + f * (e.s * 6 + .05), e.l > 0 ? e.a * Math.min(1, f * 12) * (1 - f) ** 1.5 : 0); }); P.needsUpdate = Q.needsUpdate = true;
    if (this.smoke.parent.fog) this.smoke.material.uniforms.c.value.copy(this.smoke.parent.fog.color).multiplyScalar(1.05);
  }
  body() {
    const T = this.M, g = this.g = new THREE.Group(); this.b.g.add(g);
    this.hips = this.ball(.165, T.pants, g, 0, 0, 0, 1.08, .72, .95);
    const t = this.torso = new THREE.Group(); g.add(t);
    const sh = this.lathe([[.150, -.03], [.172, .04], [.182, .12], [.180, .21], [.176, .30], [.170, .37], [.145, .425], [.095, .462], [.058, .48], [.052, .50]], T.shirt, t); sh.scale.z = .74; this.ball(.135, T.shirt, t, 0, .13, .045, 1.05, .95, .92);
    this.neck = this.m(new THREE.CylinderGeometry(.050, .056, .10, 20), T.skin, t, 0, .505, 0);
    for (const s of [-1, 1]) this.ball(.061, T.sleeve, t, s * .160, .392, 0);
    // голова
    const h = this.head = new THREE.Group(); h.rotation.order = 'YXZ'; h.position.set(0, .53, .008); t.add(h); const c = .115;
    this.ball(.102, T.skin, h, 0, c, 0, .93, 1.14, 1); this.ball(.024, T.red, h, 0, c - .012, .106, .95, .9, 1.05); for (const s of [-1, 1]) { this.ball(.022, T.skin, h, s * .097, c - .008, -.002, .5, 1.2, .85); this.ball(.026, T.red, h, s * .050, c - .012, .074, 1, .7, .6); }
    if (this.look.beard) { const bd = this.m(new THREE.SphereGeometry(.105, 32, 18, 0, 6.2832, 1.72, 1.42), T.hair, h, 0, c + .002, .010, .97, 1.28, 1.05); bd.rotation.x = -.16;
    this.ball(.05, T.hair, h, 0, c - .118, .050, 1.05, .9, .8); for (const s of [-1, 1]) { const q = this.ball(.026, T.hair, h, s * .026, c - .040, .098, 1.35, .5, .6); q.rotation.z = -s * .30; } }
    this.lip = this.ball(.013, T.red, h, 0, c - .060, .103, 1.5, .5, .6);
    this.eyes = []; for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * .036, c + .020, .084); h.add(e); this.ball(.0145, T.eye, e, 0, 0, 0, 1, .9, .7); this.ball(.0075, T.dark, e, 0, 0, .0072, 1, 1, .55); this.eyes.push(e); const q = this.ball(.018, T.hair, h, s * .037, c + .046, .090, 1.15, .32, .5); q.rotation.z = s * -.02; q.position.y += .004; }
    this.lids = [-1, 1].map(s => this.ball(.0165, T.skin, h, s * .036, c + .020, .084, 1.02, .95, .74));
    // волосы и бескозырка
    this.m(new THREE.SphereGeometry(.106, 28, 16, Math.PI, Math.PI, .5, 1.5), T.hair, h, 0, c + .004, -.006, .96, 1.1, 1);
    const cap = this.cap = new THREE.Group(); cap.position.set(0, c + .066, -.006); cap.rotation.set(-.10, 0, .09); h.add(cap); this.rib = []; if (!this.look.sailor) { cap.rotation.z = 0; const d = this.m(new THREE.SphereGeometry(.108, 32, 14, 0, 6.2832, 0, 1.55), T.cap, cap, 0, -.012, 0, .97, .86, 1.04), v = this.m(new THREE.CylinderGeometry(.088, .088, .008, 32, 1, false, -1.35, 2.7), T.cap, cap, 0, -.004, .052, 1, 1, 1.25); v.rotation.x = .14; d.rotation.x = 0; } else { this.m(new THREE.CylinderGeometry(.101, .099, .040, 36), T.navy, cap, 0, .012, 0); const cr = this.lathe([[.098, .030], [.122, .044], [.128, .056], [.118, .068], [.06, .076], [0, .077]], T.white, cap); cr.scale.z = 1.02; this.ball(.010, new THREE.MeshStandardMaterial({ color: 0xe2b23c, metalness: .8, roughness: .3 }), cap, 0, .014, .100, 1, 1, .5);
    this.rib = [-1, 1].map(s => { const o = this.m(new THREE.PlaneGeometry(.022, .19, 1, 8).translate(0, -.095, 0), new THREE.MeshStandardMaterial({ color: 0x1b2d4a, side: THREE.DoubleSide, roughness: .8 }), cap, s * .018, .0, -.104); return o; }); }
    // руки и ноги: каждая из двух звеньев, сустав считается сам
    const seg = (r1, r2, mat) => this.b.add(new THREE.CylinderGeometry(r2, r1, 1, 20), mat, g), limb = (r, a, b, l) => ({ a: seg(r[0], r[1], a), b: seg(r[1], r[2], b), j: this.ball(r[1] * 1.02, a, g), l });
    this.arm = [-1, 1].map(s => Object.assign(limb([.058, .046, .034], T.sleeve, T.skin, [.27, .25]), { s, hand: this.hand(s) }));
    this.leg = [-1, 1].map(s => Object.assign(limb([.083, .062, .050], T.pants, T.pants, [.41, .40]), { s, foot: this.foot() }));
  }
  hand(s) {                               // кулак вокруг ножки бокала или горлышка бутылки
    const T = this.M, h = new THREE.Group(); this.g.add(h); this.ball(.040, T.skin, h, 0, 0, 0, .75, 1.05, .95);
    for (let i = 0; i < 4; i++) { const f = this.m(new THREE.CapsuleGeometry(.0098, .034, 6, 12), T.skin, h, -s * .012, .027 - i * .018, .036); f.rotation.z = Math.PI / 2; } const th = this.m(new THREE.CapsuleGeometry(.011, .030, 6, 12), T.skin, h, -s * .016, .040, .010); th.rotation.set(.9, 0, s * .5); return h;
  }
  foot() { const T = this.M, f = new THREE.Group(); this.g.add(f); this.ball(.055, T.boot, f, 0, .0, .0, .9, 1, 1); this.ball(.055, T.boot, f, 0, -.022, .075, .92, .75, 1.9); this.m(new THREE.CapsuleGeometry(.040, .12, 6, 16).rotateX(Math.PI / 2).scale(1, .22, 1), T.white, f, 0, -.056, .055); return f; }
  glass(p) {                              // пустой бокал: основание, ножка и чаша; вино отдельным телом
    const T = this.M, { h, r, foot: f } = MUG, g = new THREE.Group(); p.add(g);
    const out = this.bowl().map(([R, y]) => [R + .0012, y]), inn = this.bowl().reverse();
    const shell = this.lathe([[0, .0005], [f - .002, .0005], [f, .0015], [f - .001, .003], [.014, .005],
      [.006, .009], [.0033, .021], [.0033, .079], [.005, .092], [.009, .098], ...out.slice(1), ...inn], T.glass, g);
    shell.renderOrder = 3; shell.userData.noCast = true;
    const rim = R => new THREE.TorusGeometry(R, .00105, 7, 48).rotateX(Math.PI / 2);
    const edges = THREE.mergeGeometries([rim(r + .0007).translate(0, h, 0), rim(f - .001).translate(0, .002, 0),
      new THREE.CylinderGeometry(.0025, .0025, .084, 10).translate(0, .052, 0)]);
    const highlight = this.m(edges, new THREE.MeshStandardMaterial({ color: 0xc3e0e6, roughness: .11, metalness: .42, opacity: .63, transparent: true, depthWrite: false }), g);
    highlight.renderOrder = 4; highlight.userData.noCast = true;
    const A = 32, N = 8, P = new Float32Array((A * (N + 2) + 1) * 3), ix = [], G = new THREE.BufferGeometry(); for (let i = 0; i < A; i++) { const j = (i + 1) % A; for (let n = 0; n < N; n++) { const a = i + n * A, b = j + n * A; ix.push(a, a + A, b, b, a + A, b + A); } ix.push((N + 1) * A + i, A * (N + 2), (N + 1) * A + j); }
    G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setIndex(ix); const w = this.m(G, T.wine, g); w.frustumCulled = false; return new Wine(g, this.bowl(), w, A, N);
  }
  bowl() { const o = []; for (let i = 0; i <= 14; i++) { const y = MUG.y0 + (MUG.h - MUG.y0) * i / 14; o.push([this.wide(y), y]); } return o; }
  wide(y) { const u = clamp((y - MUG.y0) / (MUG.h - MUG.y0), 0, 1); return u < .45 ? .0415 * Math.sqrt(1 - (1 - u / .45) ** 2) : lerp(.0415, MUG.r, smooth(.45, 1.12, u) * 1.12); }   // радиус чаши на высоте y
  sipAngle(level, tilt, carry) {
    // Угол, при котором вино доходит до кромки, зависит от остатка.
    if (!tilt) return .085 * carry;
    const {g, dir, q} = this.my;
    // Вертикаль в осях стоящего бокала. Рука компенсирует качку
    // в плоскости глотка, край остаётся у губ.
    dir.set(0, 1, 0).applyQuaternion(g.parent.getWorldQuaternion(q).invert());
    const z = dir.z * Math.cos(g.rotation.y) + dir.x * Math.sin(g.rotation.y);
    const tip = clamp(1.742 - level - Math.atan2(z, dir.y), .62, 1.59);
    return lerp(.085 * carry, tip, tilt);
  }
  drink() {
    const T = this.M, o = this.glass(this.seat); this.mug = o.g; this.my = o;
    const b = this.bot = new THREE.Group(), R = BOT.r; this.seat.add(b);
    this.lathe([[0, .019], [.022, .007], [.029, .001], [.033, .0003], [.036, .003], [R, .010], [R, .179],
      [.0366, .187], [.0355, .194], [.033, .200], [.023, .213], [.017, .222], [.015, .230],
      [.0142, .278], [.0163, .282], [.0164, .292], [.0141, .295], [.0141, .299], [.0132, BOT.h],
      [.010, BOT.h], [.009, .298], [.009, .258], [0, .254]], T.bottle, b);
    this.lathe([[.0153, .232], [.0147, .279], [.0169, .282], [.0169, .292], [.0142, .294]], T.foil, b);
    const ring = h => new THREE.TorusGeometry(.015, .0008, 6, 32).rotateX(Math.PI / 2).translate(0, h, 0);
    this.m(THREE.mergeGeometries([ring(.237), ring(.240), ring(.278)]), Deck.brass(), b);
    this.m(new THREE.CylinderGeometry(R + .00045, R + .00045, .083, 32, 1, true, -1.02, 2.24),
      new THREE.MeshStandardMaterial({ roughness: .77, map: Deck.label() }), b, 0, .107, 0);
    const geometry = new THREE.CylinderGeometry(1, 1, 1, 8, 10, true);
    this.jet = this.b.add(geometry, T.wine, this.seat);
    this.jet.frustumCulled = this.jet.visible = false;
    this.vertical = new THREE.Vector3(); this.seatQ = new THREE.Quaternion();
  }
  stream(from, to, flow, t) {
    // Парабола в осях скамьи. К середине дуги скорость растёт и
    // струя сужается. При открытии сначала до чаши долетает фронт.
    const p = this.jet.geometry.attributes.position, up = this.vertical;
    const fall = Math.max(.02, (from.y - to.y) * up.y), drop = .68 * fall;
    for (let j = 0; j <= 10; j++) {
      const k = j * flow / 10, arc = k * (1-k) * drop;
      const x = lerp(from.x, to.x, k) + up.x * arc, y = lerp(from.y, to.y, k) + up.y * arc;
      const z = lerp(from.z, to.z, k) + up.z * arc;
      const r = .004 * Math.sqrt(flow / (1 + 2.7*k)) * (1 + .067 * Math.sin(t*21 - 3*k));
      for (let i = 0; i <= 8; i++) {
        const a = i * Math.PI / 4;
        p.setXYZ(j*9+i, x + r * Math.sin(a), y, z + r * Math.cos(a));
      }
    }
    p.needsUpdate = true; this.jet.geometry.computeVertexNormals();
  }
  reach(L, A, B, pole) {                  // сустав между A и B на заданных длинах, B не дальше вытянутой руки
    const [a, b] = L.l, V = this.v, d = V[0].copy(B).sub(A), len = d.length();
    // В крайних положениях оставляем небольшой сгиб: иначе локоть может поменять сторону за кадр.
    // При полном разгибании высота локтя над плечом-кистью быстро
    // меняется. Последние сантиметры хода выбираем плавно.
    const max = (a+b)*.997, edge = max-.036;
    const n = len > edge ? edge+.036*Math.tanh((len-edge)/.036) : Math.max(len,Math.abs(a-b)+.008);
    if (len < 1e-6) d.set(0, -1, 0); else d.divideScalar(len);
    B.copy(A).addScaledVector(d, n);
    const x = clamp((a*a - b*b + n*n)/(2*n), -a, a);
    const J = V[1].copy(pole).addScaledVector(d,-pole.dot(d));
    if (J.lengthSq()<1e-6) {
      J.set(L.s,0,.3); J.addScaledVector(d,-J.dot(d));
    }
    J.normalize();
    // При совмещении направления плечо-кисть с направлением локтя
    // одного ориентира недостаточно. Переносим предыдущую плоскость
    // сгиба на новую ось и ограничиваем скорость поворота вокруг неё.
    if (L.plane) {
      const prev = L.plane, p = prev.axis.copy(prev.last).addScaledVector(d,-prev.last.dot(d));
      if (p.lengthSq()>1e-5) {
        p.normalize();
        const angle = Math.atan2(prev.cross.crossVectors(p,J).dot(d),p.dot(J));
        // Замедляем поворот до достижения нужной плоскости.
        const step = prev.step*Math.tanh(angle/(.16+prev.step));
        J.copy(p).applyAxisAngle(d,step);
      }
      prev.next.copy(J);
    }
    J.multiplyScalar(Math.sqrt(Math.max(0,a*a - x*x))).addScaledVector(d,x).add(A);
    this.b.span(L.a, A, J); this.b.span(L.b, J, B); L.j.position.copy(J);
  }
  aim(o) {                                // где собеседник: поворот и наклон головы, чтобы смотреть ему в лицо (оси лодки)
    this.torso.updateMatrix(); const v = this.v[0].copy(o).applyMatrix4(this.inv.copy(this.g.matrix).invert()).applyMatrix4(this.inv.copy(this.torso.matrix).invert()); v.y -= .53 + .10; this.sees.yaw = Math.atan2(v.x, v.z); this.sees.pitch = -Math.atan2(v.y, Math.hypot(v.x, v.z)); return this.sees;
  }
  seen() { this.hp.set(0, .12, .05).applyMatrix4(this.head.matrix).applyMatrix4(this.torso.matrix).applyMatrix4(this.g.matrix); }
  lips(v, x, y, z) { return this.man ? this.man.face(v, x, y, z) : v.set(x, y + .053, z + .116).applyMatrix4(this.head.matrix).applyMatrix4(this.torso.matrix); }   // точка у рта в осях фигуры
  puff(sim, t, dt, h, m, inh, ex, lit) {  // сигарета в пальцах руки h (m = 0) или в зубах (m = 1), дым от неё и изо рта
    const V = this.v, c = this.cig, g = this.g, hd = this.head, q = this._q || (this._q = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Euler()]); c.visible = lit;
    this.lips(V[2], .016, .001, -.010); q[0].copy(this.torso.quaternion).multiply(hd.quaternion).multiply(q[1].setFromEuler(q[2].set(.18 + .05 * Math.sin(t * 2.3), .22, 0)));
    V[8].set(-.012, .030, .034).applyQuaternion(h.quaternion).add(h.position); V[8].y += .012; q[1].setFromEuler(q[2].set(-.95, .35, 0)); if (this.man) { V[8].copy(this.man.cp); q[1].copy(this.man.cq); } c.position.lerpVectors(V[8], V[2], m); c.quaternion.slerpQuaternions(q[1], q[0], m); c.updateMatrix();
    this.coal.material.emissiveIntensity = .45 + .22 * Math.sin(t * 5) + 5 * inh; if (!(dt > 0)) return;
    const W = this.b.g.matrixWorld, tp = V[0].set(0, 0, .081).applyMatrix4(c.matrix).applyMatrix4(g.matrix).applyMatrix4(W), mo = this.lips(V[1], 0, .002, .009).applyMatrix4(g.matrix).applyMatrix4(W), dr = V[4].set(0, -.05, .75).applyQuaternion(hd.quaternion).applyQuaternion(this.torso.quaternion).applyQuaternion(g.quaternion).applyQuaternion(this.b.g.quaternion); this.waft(sim, t, dt, tp, mo, dr, ex, lit);
  }
  wear(id) {                              // модель загрузилась: прежняя фигура остаётся только расчётной, её не видно
    if (this.man || !self[id]) return; for (const o of this.g.children) if (o !== this.cig) o.visible = false; const M = this.man = new Man(self[id]); this.g.add(M.root); self[id] = null; M.cp = new THREE.Vector3(); M.cq = new THREE.Quaternion(); M.w = new THREE.Vector3(); M.z = new THREE.Vector3(0, 0, 1);
    this.fit();
    const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)), B = (x, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
    M.pose = { table: E(.21, -.62, 1.27), smoke: B(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...PUFF.dir)), held: new THREE.Vector3(...PUFF.hold), q: new THREE.Quaternion(), e: new THREE.Quaternion(), u: new THREE.Quaternion(), g: new THREE.Vector3(), talk: [E(-.30, -.30, .85), E(-.30, .30, -.85), E(-1.25, -.10, .55)] };   // talk: жест левой и правой, ладонь наполовину вверх; третий поворот проносит пальцы мимо края столика
    this.arms(M);
  }
  fit() {                                 // длины рук и ног у каждого свои
    const M = this.man; this.arm.forEach(a => { a.k = a.s > 0 ? 'Left' : 'Right'; a.l = M.H[a.k].arm.l; }); this.leg.forEach(l => { l.k = l.s > 0 ? 'Left' : 'Right'; l.l = M.H[l.k].leg.l; });
  }
  // Руки от первого лица: отдельная сетка на том же скелете. Меняясь местами, человек уносит её с собой.
  arms(M) {
    // от первого лица рисуются кисти, предплечья и низ рукава; рука растворяется только у плеча, за краем кадра
    // В тёплой одежде и дождевиках первой идёт голова. Перчатки и
    // рукава лежат в разных сетках Body, у них одна граница видимости.
    M.fp = [];
    M.cut = { value: new THREE.Vector2(...FADE[0]) };
    for (const src of M.mesh) if (src.name === 'Body') this.armMesh(M, src);
    const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    M.pose.talk.push(E(-1.25, .10, -.55)); M.pose.lap = [E(.80, .10, -1.35), E(.80, -.10, 1.35)]; M.pose.m = new THREE.Matrix4();
  }
  armMesh(M, src) {
    const g = src.geometry, p = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, ix = g.index.array, names = src.skeleton.bones.map(b => b.name), al = new Float32Array(p.count * 4).fill(1), v = new THREE.Vector3(), e = new THREE.Vector3(), d = new THREE.Vector3(), o = M.root.position;
    const q = { mid: (M.p0.LeftArm.x + M.p0.RightArm.x) / 2 / M.S }; q.mid -= o.x / M.S; for (const k of ['Left', 'Right']) { q[k + 'E'] = M.p0[k + 'ForeArm'].clone().sub(o).divideScalar(M.S); q[k + 'A'] = M.p0[k + 'Arm'].clone().sub(o).divideScalar(M.S); q[k + 'D'] = q[k + 'E'].clone().sub(q[k + 'A']); q[k + 'F'] = M.p0[k + 'Hand'].clone().sub(o).divideScalar(M.S).sub(q[k + 'E']); }
    // внутренняя сторона рукава в модели привязана к туловищу и тянулась бы за ним: здесь весь рукав едет только за рукой
    const fw = new THREE.BufferAttribute(new Float32Array(W.array), 4);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const k = v.x > q.mid ? 'Left' : 'Right', re = k === 'Left' ? /^Left(Shoulder|Arm|ForeArm|Hand)/ : /^Right(Shoulder|Arm|ForeArm|Hand)/; let far = 0; for (let n = 0; n < 4; n++) if (re.test(names[J.getComponent(i, n)])) far += W.getComponent(i, n);
      d.copy(q[k + 'D']); v.sub(q[k + 'A']); const t = Math.min(v.dot(d) / d.lengthSq(), 1), f = e.fromBufferAttribute(p, i).sub(q[k + 'E']).dot(q[k + 'F']) / q[k + 'F'].lengthSq(); let a = -9;
      if (far > .28) { a = Math.max(t, f > 0 ? 1 + f : t); for (let n = 0; n < 4; n++) { const mine = re.test(names[J.getComponent(i, n)]); fw.setComponent(i, n, mine ? W.getComponent(i, n) / far : 0); } }
      al[i * 4 + 3] = a;
    }
    const full = [], soft = [];
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i], b = ix[i + 1], c = ix[i + 2];
      const low = Math.min(al[4*a+3], al[4*b+3], al[4*c+3]);
      if (low > FADE[1][0]) (low >= FADE[0][1] ? full : soft).push(a, b, c);
    }
    for (const list of [full, soft]) {
      if (!list.length) continue;
      const G = new THREE.BufferGeometry(), mt = src.material.clone();
      for (const k in g.attributes) G.setAttribute(k, g.attributes[k]);
      G.setAttribute('skinWeight', fw); G.setIndex(list);
      if (list === soft) {
        G.setAttribute('color', new THREE.BufferAttribute(al, 4));
        mt.vertexColors = mt.transparent = true;
        mt.onBeforeCompile = h => {
          h.uniforms.cut = M.cut;
          h.vertexShader = 'uniform vec2 cut;\n' + h.vertexShader.replace('#include <color_vertex>',
            '#include <color_vertex>\nvColor.a = smoothstep(cut.x, cut.y, color.a);');
        };
      }
      mt.colorWrite = mt.depthWrite = true;
      const m = new THREE.SkinnedMesh(G, mt);
      m.frustumCulled = m.castShadow = m.visible = false;
      m.receiveShadow = m.userData.noCast = true;
      M.root.add(m); m.bind(src.skeleton, new THREE.Matrix4()); M.fp.push(m);
    }
  }
  // Что видно: 0 — весь человек, 1 — только его руки, 2 — всё, кроме головы. Тень всегда целая.
  mask(mode) {
    const M = this.man; if (!M || M.shown === mode) return; M.shown = mode;
    for (const m of M.mesh) m.material.colorWrite = m.material.depthWrite = !mode || mode === 2 && m.name === 'Body';
    for (const m of M.fp) m.visible = mode === 1;
  }
  // Поменялись местами: за секунду тело переходит из прежней позы в позу нового места.
  // Суставы считает та же механика, поэтому кисти огибают край столика, а ступни не скользят.
  freeze(time) {
    const M = this.man, g = this.g, h = {}, f = {}, b = {}; g.updateMatrix();
    for (const k of ['Left', 'Right']) h[k] = { p: M.P[k + 'Hand'].clone().applyMatrix4(g.matrix), q: g.quaternion.clone().multiply(M.D[k + 'Hand']).multiply(M.H[k].inv.clone().invert()) };
    for (const l of this.leg) f[l.s] = { p: l.foot.position.clone().applyMatrix4(g.matrix), yaw: g.rotation.y + l.foot.rotation.y };
    for (const n in M.B) if (/Hand./.test(n)) b[n] = M.B[n].quaternion.clone();
    return { t: 0, k: 0, time, p: g.position.clone(), yaw: g.rotation.y, torso: this.torso.quaternion.clone(), head: this.head.quaternion.clone(), h, f, b, v: new THREE.Vector3(), q: new THREE.Quaternion() };
  }
  shiftBody(dt) {                         // место фигуры
    const m = this.mix; if (!m) return; const g = this.g;
    if (m.t >= 1) { this.mix = null; return; }
    m.k = smooth(0, 1, m.t = Math.min(1, m.t + dt / m.time)); m.arc = 4 * m.k * (1 - m.k);
    g.position.lerpVectors(m.p, g.position, m.k); g.rotation.y = m.yaw + wrapPi(g.rotation.y - m.yaw) * m.k;
  }
  shiftTrunk() {                          // корпус и голова
    const m = this.mix; if (!m) return;
    this.torso.quaternion.slerp(m.torso, 1 - m.k); this.head.quaternion.slerp(m.head, 1 - m.k); this.torso.updateMatrix();
  }
  shiftHand(a, w, q) {                    // кисть отходит к себе и вверх, потом ложится на новое место
    const m = this.mix, h = m.h[a.k], p = m.v.copy(h.p).applyMatrix4(this.gi);
    w.lerpVectors(p, w, m.k); w.x += a.s * .10 * m.arc; w.y += .075 * m.arc; w.z -= .196 * m.arc;
    q.slerp(m.q.copy(this.g.quaternion).invert().multiply(h.q), 1 - m.k);
  }
  grip(v, H, q, s, r) { return v.set(-s * (.022 + r), 0, .062).applyQuaternion(q).negate().add(H); }   // где запястье, если кулак держит предмет радиуса r в точке H
  // Полуширина и глубина живота по высоте от таза, вместе с одеждой: пуховик толще поло на несколько сантиметров.
  waist() {
    const M = this.man; if (M.waist) return M.waist;
    const W = M.waist = Array.from({ length: 9 }, () => ({ x: .10, z: .10 })), h = M.p0.Hips, o = M.root.position;
    for (const { name, geometry: g, skeleton: k } of M.mesh) if (name === 'Body') {
      const p = g.attributes.position, J = g.attributes.skinIndex, w = g.attributes.skinWeight;
      for (let i = 0; i < p.count; i++) {
        let n = 0; for (let j = 1; j < 4; j++) if (w.getComponent(i, j) > w.getComponent(i, n)) n = j;
        const b = Math.floor((p.getY(i) * M.S + o.y - h.y) / .04) + 1;
        if (b < 0 || b >= W.length || !/^(Spine|Hips|(Left|Right)UpLeg)/.test(k.bones[J.getComponent(i, n)].name)) continue;
        W[b].x = Math.max(W[b].x, Math.abs(p.getX(i) * M.S + o.x - h.x)); W[b].z = Math.max(W[b].z, p.getZ(i) * M.S + o.z - h.z);
      }
    }
    return W;
  }
  // Свободная кисть не уходит в живот: ладонь, пальцы и большой палец обходят его сбоку, а в жесте (front = 1) спереди.
  clearBelly(w, q, s, f, front = 0) {
    if (!(f > 0)) return; const W = this.waist(), c = this.bellyPt || (this.bellyPt = new THREE.Vector3()), T = this.inv.copy(this.torso.matrix).invert(); let side = 0, out = 0;
    for (const [x, z] of [[0, 0], [0, .06], [0, .12], [0, .17], [-s * .055, .07], [-s * .07, .11]]) {
      c.set(x, 0, z).applyQuaternion(q).add(w).applyMatrix4(T); const t = clamp(c.y / .04 + .5, 0, W.length - 1.001), i = Math.floor(t), a = lerp(W[i].x, W[i + 1].x, t - i) + .022, b = lerp(W[i].z, W[i + 1].z, t - i) + .022;
      const u = c.x * s, v = Math.max(0, c.z); side = Math.max(side, a * Math.cbrt(Math.max(0, 1 - (v / b) ** 3)) - u); if (Math.abs(u) < a) out = Math.max(out, b * Math.cbrt(1 - (Math.abs(u) / a) ** 3) - c.z);
    }
    w.x += s * side * f * (1 - front); w.z += out * f * front;
  }
  // Высота руки над столом. Учитываем ладонь и кончики пальцев, в том числе
  // при возврате из жеста. На краю доски плавно снимаем ограничение.
  // Рука, которая уже держит предмет (free = 0), остаётся на нём: высоту хвата задаёт сам предмет.
  clearTable(w, q, tmp, free) {
    if (!free) return;
    const base = tmp.local.copy(w).applyMatrix4(this.g.matrix);
    if (base.y < .76 || base.y > 1.14 || base.z < 1.17 || base.z > 2.24 || Math.abs(base.x) > .44) return;
    const axis = tmp.palm.set(0, 0, 1).applyQuaternion(q).applyQuaternion(this.g.quaternion);
    let lift = 0;
    for (let i = 0; i < 3; i++) {
      const along = i * .084, x = base.x + along * axis.x, z = base.z + along * axis.z;
      const edge = Math.max(Math.abs(x) - .197, Math.abs(z - TBL.z) - .297);
      const floor = TBL.y + (i === 0 ? .069 : i === 1 ? .059 : .048);
      lift = Math.max(lift, (floor - base.y - along * axis.y) * (1 - smooth(.005, .081, edge)));
    }
    w.y += free * lift * smooth(.76, .875, base.y);
  }
  // Предел сгиба кисти относительно предплечья. Возвращает поворот, если пришлось довернуть.
  unbend(w, q, tmp) {
    const fore = tmp.fore.copy(w).sub(this.v[1]).normalize(), palm = tmp.palm.set(0, 0, 1).applyQuaternion(q);
    const angle = palm.angleTo(fore), limit = .73;
    if (angle <= limit) return null;
    const turn = tmp.turn.setFromAxisAngle(palm.cross(fore).normalize(), angle - limit - .07*Math.tanh((angle-limit)/.07));
    q.premultiply(turn);
    return turn;
  }
  swing(a, A, w, pole, q, contact, grip, dt) {
    // Ключица следует за локтем. При сильном перегибе разворачиваем кисть вокруг
    // места хвата и ещё раз решаем положение локтя с новым положением запястья.
    const M = this.man, tmp = this.wrist || (this.wrist = {
      end: new THREE.Vector3(), fore: new THREE.Vector3(), palm: new THREE.Vector3(),
      offset: new THREE.Vector3(), turn: new THREE.Quaternion(),
      rot: new THREE.Quaternion(), inverse: new THREE.Quaternion(), local: new THREE.Vector3()
    });
    if (this.mix) { this.shiftHand(a, w, q); grip *= smooth(.8, 1, this.mix.k); }
    this.clearTable(w, q, tmp, 1 - grip);
    // Сглаживаем цель в осях лодки до решения локтя. Чем ближе
    // к полному хвату, тем меньше запаздывание. При полном хвате
    // центр ладони следует за предметом в том же кадре.
    const turn = tmp.rot.copy(this.g.quaternion).multiply(q).normalize();
    const target = tmp.local.copy(w).applyMatrix4(this.g.matrix);
    const previous = a.motion || (a.motion = {
      rotation: turn.clone(), point: target.clone(), aim: turn.clone(), goal: target.clone()
    });
    if (!a.plane) a.plane = {
      last:new THREE.Vector3(), axis:new THREE.Vector3(), cross:new THREE.Vector3(), next:new THREE.Vector3()
    };
    a.plane.step = 4.7*dt;
    const lag = 1-grip;
    previous.goal.lerp(target,grip === 1 ? 1 : -Math.expm1(-dt*24/lag));
    previous.aim.slerp(turn,grip === 1 ? 1 : -Math.expm1(-dt*18/lag));
    turn.copy(previous.rotation).rotateTowards(previous.aim,6.1*dt)
      .premultiply(tmp.inverse.copy(this.g.quaternion).invert());
    w.copy(previous.goal).applyMatrix4(this.gi);
    if (grip) {
      // Поворачиваем вокруг точки хвата. Её влияние также исчезает
      // постепенно, иначе при отрыве запястье прыгает на несколько см.
      const d = tmp.turn.copy(q).invert().premultiply(turn);
      const offset = tmp.offset.copy(w).sub(contact).applyQuaternion(d).add(contact);
      w.lerp(offset,grip);
    }
    q.copy(turn);
    target.copy(w).applyMatrix4(this.g.matrix);
    const dist = previous.point.distanceTo(target), travel = lerp(2.12,2.83,grip)*dt;
    if (dist>travel) w.copy(target.lerp(previous.point,1-travel/dist)).applyMatrix4(this.gi);
    this.reach(a, A, tmp.end.copy(w), pole);
    M.lift(a.k, A, this.v[1]);
    M.joint(A, a.k + 'Arm');
    a.gap = w.distanceTo(A) - (a.l[0] + a.l[1]) * .997;
    this.reach(a, A, w, pole);
    for (let i = 0; i < 2; i++) {
      const turn = this.unbend(w, q, tmp);
      if (!turn || !grip || i) break;
      const offset = tmp.offset.copy(contact).sub(w).applyQuaternion(turn);
      w.lerp(offset.negate().add(contact),grip);
      this.reach(a, A, w, pole);
    }
    // Ограничитель угла кисти меняет высоту пальцев. Уточняем
    // запястье на выходе, когда уже известен окончательный поворот.
    const height = w.y;
    this.clearTable(w, q, tmp, 1 - grip);
    // Поднимаем не быстрее 2,4 м/с, чтобы кисть не подскакивала у кромки за один кадр.
    w.y = Math.min(w.y, Math.max(height, previous.point.y - this.g.position.y + 2.4 * dt));
    // А опускается она плавно, даже если край стола уже позади.
    a.up = Math.max(w.y - height, (a.up || 0) * Math.exp(-14 * dt) - .02 * dt);
    w.y = height + lerp(a.up, w.y - height, grip);
    if (w.y > height) {
      this.reach(a, A, w, pole);
      this.unbend(w, q, tmp);
    }
    previous.rotation.copy(this.g.quaternion).multiply(q).normalize();
    previous.point.copy(w).applyMatrix4(this.g.matrix);
    a.plane.last.copy(a.plane.next);
    M.hand(a.k, A, this.v[1], w, q, dt);
  }
  cigaretteGrip(a, q) {
    // Между фалангами, включая позы из записанного разговора.
    const M = this.man, v = this.v, mid = M.tip(v[5], a.k, 'Index3').add(M.tip(v[6], a.k, 'Middle3')).multiplyScalar(.5);
    this.g.worldToLocal(mid);
    M.cq.copy(q).multiply(M.pose.e.setFromUnitVectors(M.z, v[3].set(1, 0, 0)));
    M.cp.copy(mid).add(v[3].set(0, 0, -PUFF.gap).applyQuaternion(M.cq));
  }
  // Опора в осях лодки. Пока движется одна ступня, другая остаётся на месте.
  stepFoot(F, phase, start, end, x, y, z, height) {
    const f = smooth(start, end, phase);
    F.x = lerp(F.x, x, f); F.z = lerp(F.z, z, f);
    F.y = lerp(F.y, y, f) + height * 4 * f * (1 - f);
  }
  plant(l, F, yaw, spread) {
    const V = this.v, M = this.man, foot = l.foot;
    const A = M ? M.joint(V[10], l.k + 'UpLeg') : V[10].set(l.s * .088, -.01, .01);
    const m = this.mix; if (m) { const f = m.f[l.s]; F.lerpVectors(f.p, F, m.k); F.y += .035 * m.arc; yaw = f.yaw + wrapPi(this.g.rotation.y + yaw - f.yaw) * m.k - this.g.rotation.y; }
    F.applyMatrix4(this.gi);
    this.reach(l, A, F, V[4].set(l.s * spread, .55, 1));
    foot.position.copy(F);
    foot.rotation.set(0, yaw, 0);
    if (M) { M.limb(M.H[l.k].leg, A, V[1], F); M.put(l.k + 'Foot', foot.quaternion); }
  }
  fingers(k, a, b, t) { const c = this.fc || (this.fc = [0, 0, 0, 0, 0]); for (let i = 0; i < 5; i++) c[i] = lerp(a[i], b[i], t); this.man.curl(k, c); const m = this.mix; if (m) for (const n in m.b) if (n.startsWith(k)) this.man.B[n].quaternion.slerp(m.b[n], 1 - m.k); }
}
const POUR = { x: .55, y: -.3, z: .15, dx: .09, dy: .34, dz: .145, yaw: -.275 };       // наклон корпуса, сдвиг и разворот бутылки, когда наливает рулевому через столик
class Crew extends Person {
  constructor(boat) {
    super(boat); this.k = 1; this.side = 1; this.wait = 0; this.clock = 0; this.level = .85; this.fr = 1; this.wk = 0; this.wl = 1; this.job = null; this.linger = 0; this.q = [0, 0]; this.crank = 0; this.hw = [new THREE.Vector3(), new THREE.Vector3()]; this.gi = new THREE.Matrix4(); this.line = null; this.forMe = this.next = false; this.relief = this.manual = this.off = false; this.ask = null; this.smokes = true; this.lit = 1; this.slip = { mug: new THREE.Vector3(), bot: new THREE.Vector3() };
    this.seat = new THREE.Group(); boat.g.add(this.seat); this.table(); this.holder(); this.drink(); this.cigarette(); if (self.SAILOR) this.wear('SAILOR');
  }
  get galley() { return this.b.galley; }
  get tug() { return this._tug || (this._tug = new Tug(this, 'crew')); }
  get want() { return !this.steer && !this.relief && !this.mix && (!!this.job || this.linger > 0); }      // за штурвалом шкоты подождут
  // --- шкоты: по команде рулевого или сам. Верёвку двигает та же проводка, что и у игрока ---
  // Пора ли перенастроить парус. Порывы, волны и мелкие уходы с курса пропускает: ветер и крен сглажены, ошибка должна
  // быть заметной и продержаться. Зато начав, доводит шкот до места одним заходом и потом даёт лодке идти.
  trim(G, J, dt) {
    const S = G.sim, L = this.lines, a = Math.abs(S.awa), heel = Math.abs(S.phi) / RAD, c = this.calm || (this.calm = { a, heel, due: [0, 0], rest: [0, 0] });
    c.a += (a - c.a) * Math.min(1, dt * .35); c.heel += (heel - c.heel) * Math.min(1, dt * .3);
    const af = Math.max(c.a, 32 * RAD), up = clamp((c.heel - 22) / 40, 0, .3), idle = a < 27 * RAD;      // носом к ветру паруса полощут при любом шкоте: ждёт, пока лодка повернёт
    const can = i => !L[i].held && (i ? S.jibK > .9 : S.mainK > .93);
    const err = i => clamp(i ? (S.best(af, false) / RAD - 11) / 61 : (S.best(af, true) / RAD - 5) / 79 + up, 0, 1) - S[L[i].prop];
    for (const i of [0, 1]) c.rest[i] -= dt;
    if (J && (idle || !can(J.i) || err(J.i) * J.dir < .012)) { c.rest[J.i] = 25; c.last = J.i; J = null; }
    if (idle || J) { c.due[0] = c.due[1] = 0; return J; }
    const up2 = this.want || G.me?.out, pick = [0, 1].filter(can).map(i => {
      const e = err(i), big = Math.abs(e), gust = heel > 33 && e > .06, far = big > .27; c.due[i] = big > .12 || gust ? c.due[i] + dt : Math.max(0, c.due[i] - 2 * dt);
      const ripe = c.due[i] > (gust ? .6 : far ? 1.5 : 4) && (c.rest[i] <= 0 || far || gust) && (far || gust || !this.forMe && !this.next);
      return { i, dir: Math.sign(e), big, on: ripe || up2 && c.last !== i && big > .05 };      // раз уж встал, заодно поправит и второй парус
    }).filter(o => o.on).sort((x, y) => y.big - x.big)[0];
    return pick ? { i: pick.i, dir: pick.dir } : null;
  }
  // Стоит у лебёдки этой верёвки.
  by(l) { return this.wk > .97 && this.line === l && Math.abs(this.wl - l.side) < .25; }
  sheets(G, dt, cmd) {
    const L = this.lines = [G.main, G.jibR], me = G.me, mate = me?.out ? me.mate : null; let J = this.plan || null;
    const quiet = this.off || this.galley?.on;
    if (G.auto) { this.q[0] = this.q[1] = 0; J = this.trim(G, J, dt); }
    else {
      // Команда, отданная, пока матрос идёт к лебёдке, не пропадает. Короткое нажатие тоже даёт полсекунды работы.
      for (const i of [0, 1]) { const c = cmd[i], l = L[i]; if (c) this.q[i] = c * .5; else if (quiet || l.tug?.works || (this.by(l) || mate?.by(l)) && (this.q[i] < 0 ? l.lev <= SHUT : l.lev > .8)) this.q[i] -= clamp(this.q[i], -dt, dt); }
      const i = J && this.q[J.i] ? J.i : this.q[0] ? 0 : this.q[1] ? 1 : -1; J = i < 0 ? null : { i, dir: Math.sign(this.q[i]) };
    }
    this.plan = J; const l = J && L[J.i], swap = G.swap && (G.swap.busy || G.helm !== G.swap.at), rest = (...busy) => { for (const o of L) if (o.who === 'crew' && !busy.includes(o)) o.keys(0, dt); };
    // Верёвка лежит рядом с сидящим и идёт легко: подбирает её с места. Травить встаёт к стопору. Кто уже у лебёдки, там и доделывает.
    const near = l && J.dir < 0 && !l.open && l.lev <= SHUT && !swap && !mate && !this.want && this.wk <= 0, hand = near && [this.tug, me?.tug].find(T => T?.can(l));
    // Пересаживается как раз к этой верёвке: сначала сядет.
    const soon = near && !hand && !quiet && !this.steer && this.k !== this.side && this.side === l.side;
    if ((hand || soon) && !l.choose(dt)) { if (hand) hand.ask = { line: l, dir: J.dir }; rest(); l.who = 'crew'; this.job = null; this.dir = this.linger = 0; return; }
    if (quiet) {                          // ушёл вниз готовить или второй спит в каюте: рулевой сам понемногу подбирает шкоты, до лебёдки не ходит
      mate?.tend(G, null, dt); rest(mate?.line); this.job = null; this.dir = 0; this.linger = 0; if (J && !l.held && !mate) l.give(J.dir * dt * .05); return;
    }
    // Сидят оба: каждый работает со своей лебёдкой. Встают по очереди, вдвоём у рубки тесно.
    let mine = J, other = null;
    if (!l) this.hang = 0;
    else if (mate || me?.sit && me.dn === 1 && !swap && l.side === -Math.sign(this.k) && this.job?.i !== J.i && (this.hang || 0) < 14) {
      mine = null;
      if (l.side === -Math.sign(this.k)) { if (mate) other = J; else if (this.wk <= 0 && !this.want && !this.tug.on && me.lend(G, l)) other = J; else this.hang = (this.hang || 0) + dt; }
    }
    const now = me?.out ? me.mate : null; this.tend(G, mine, dt); now?.tend(G, swap || !me.sit ? null : other, dt, swap || !me.sit); rest(this.line, now?.line);
  }
  // Работа у своей лебёдки: рукоятка, рычаг стопора и верёвка.
  tend(G, J, dt, hurry) {
    const L = this.lines, was = this.line;
    if (was && this.by(was) && was.lev > SHUT && !was.open && (!J || L[J.i] !== was)) { this.linger = Math.max(this.linger, .4); if (J) { was.stay = 0; J = null; } }      // от открытого стопора не уходит
    this.job = J; if (J) { this.line = L[J.i]; this.linger = G.auto ? 1.4 : 4; } else this.linger = Math.max(0, (hurry ? Math.min(this.linger, .4) : this.linger) - dt);
    const l = this.line; this.dir = 0; if (!l) return;
    if (this.by(l) && !l.tug && !l.held) { if (J) { l.who = 'crew'; l.keys(J.dir, dt); this.dir = J.dir; } else if (l.who === 'crew') l.keys(0, dt); if (l.who === 'crew') l.act = 1; }
    else if (l.who === 'crew') l.keys(0, dt);
  }
  // Переносит кисть с ручки на барабан и обратно поверх лебёдки, а не сквозь неё.
  overWinch(w, q, f) {
    const c = this.overPt || (this.overPt = new THREE.Vector3());
    for (const l of this.lines || []) {
      c.set(0, 0, .07).applyQuaternion(q).add(w).applyMatrix4(this.g.matrix);
      const near = 1 - smooth(.105, .145, Math.hypot(c.x - l.wx, c.z - l.wz)), rise = l.y0 + .205 - c.y;
      if (near > 0 && rise > 0) w.add(c.set(0, near * rise * f, 0).applyQuaternion(this.rimQ.copy(this.g.quaternion).invert()));
    }
  }
  // Где на ободе лежит ладонь. Едет вместе со штурвалом, а уехав далеко, перехватывает.
  rimAt(sim, near, dt) {
    const h = this.rh || (this.rh = { g: 0, an: 0, mv: 1, up: 0 }), turn = -sim.helm * 4.2, c = near * 1.12;
    if (!this.rimPt) { this.rimPt = new THREE.Vector3(); this.rimQ = new THREE.Quaternion(); this.rimM = new THREE.Matrix4(); }
    if (this.hz < .75) { h.an = c; h.g = c + turn; h.mv = 1; h.up = 0; return h; }
    if (h.mv < 1) {
      h.mv = Math.min(1, h.mv + dt / .46);
      h.an = lerp(h.from, c + h.lead, smooth(0, 1, h.mv)); h.up = Math.sin(h.mv * Math.PI); h.g = h.an + turn;
    } else {
      h.an = h.g - turn; h.up = 0;
      const off = h.an - c;
      if (Math.abs(off) > .42) { h.mv = 0; h.from = h.an; h.lead = -Math.sign(off) * .30; }
    }
    return h;
  }
  get low() { return this.man ? SIT.hip : SIT.y; }       // таз сидящего. Место за столиком (seat) стоит на той же высоте, иначе рука и губы расходятся с бокалом
  stand(p, slip) { return slip.lengthSq() ? p.applyMatrix4(this.seat.matrix).add(slip).applyMatrix4(this.inv.copy(this.seat.matrix).invert()) : p; }
  serve() { if (!this.off) this.next = true; }           // рулевой поставил пустой бокал: налить ему
  update(sim, t, dt) {
    const V = this.v, S = smooth, D = 10, me = this.b.me;
    // сидит под ветром; после поворота ждёт, доделывает начатое и переходит вперёд столика на другую скамью.
    // Когда напротив сидит второй, пересаживаться незачем: у каждого борта уже есть свой человек.
    const w = !me.sit && Math.abs(sim.awa) < 165 * RAD && Math.abs(sim.awa) > .12 ? -Math.sign(sim.awa) : this.side; if (w !== this.side) this.wait += dt; else this.wait = 0;
    // Не меняем борт в середине переноса бокала через штурвал.
    // Если надо срочно выбрать шкот, работа у лебёдки остаётся доступна.
    // Поднятой бутылке нужно время на обратное движение. Начинаем
    // раньше, сохраняя прежнюю проверку смены галса перед переходом.
    const tug = this.tug; tug.step(dt);
    const phase = this.clock % (5 * D);
    const raised = phase > 4 * D + 1.98 && phase < 4 * D + 6.47;
    const prepare = this.wait > (raised ? .70 : 1.04) && !me.act && (me.sp === 0 || me.sp === 1) && me.dn === me.sp;
    const flip = prepare && this.wait > 1.6, sk = this.side - this.k;
    // Подать после того, как рулевой перенёс бокал и освободил руку.
    const ready = this.next && me.has && me.sp === (me.sit ? 1 : 0) && me.dn === me.sp && !me.act;
    if (ready && this.fr >= 1 && this.clock % D < .3) { this.next = false; this.forMe = true; this.clock = 4 * D; }
    // Под креном ставит бокал, опирается на стол и смотрит в сторону опасности.
    // Действия со шкотами остаются важнее позы за столом.
    const watch = this.watch, load = watch ? watch.brace : 0;
    this.life.focus = watch?.gaze || (this.steer || this.relief ? 'sea' : load > .45 ? 'sail' : null);
    this.none = clamp((this.none || 0) + (this.b.cleared ? dt : -dt) / .5, 0, 1);      // бокал унесли вниз: правая рука свободна
    // Держится, пока качка не уляжется на несколько секунд: иначе на каждой волне то бросал бы бокал, то снова брал.
    if (load > .46) { this.hold = true; this.lull = 0; } else if (this.hold && (this.lull = load < .3 ? this.lull + dt : 0) > 3.5) this.hold = false;
    const steer = this.steer || this.relief, helm = steer || this.hz > 0, alert = helm || this.hold || watch?.active && (!this.forMe || watch.active.urgent);
    const gl = this.galley, away = !!gl?.on;      // ушёл в кают-компанию
    const ea = this.eat, pressed = away || tug.on || alert || this.want || prepare || this.wk > 0 || sk || this.next && !this.b.cleared;
    if (ea) ea.rest = !!pressed || this.forMe || this.fr > 0;      // за едой бокал стоит, а срочное дело важнее еды
    const calm = pressed || !!ea?.on || !!this.b.cleared || !!gl?.dry;      // dry: бутылка пустая, пора за новой
    const dir = calm ? -1 : 1;
    // Повторная команда при возвращении за стол: погасить движение
    // кисти, прежде чем поднимать её обратно. У крайних поз скорость нулевая.
    if (!this.fr || this.fr === 1 || this.restDir == null) this.restDir = dir;
    else this.restDir += clamp(dir-this.restDir,-dt*9,dt*9);
    const duration = raised ? 1.28 : this.forMe ? .91 : .68;
    this.fr = clamp(this.fr + this.restDir * dt / duration, 0, 1);
    if (this.fr <= 0) {
      // Сняли с подачи на манёвр. Повторяем только незавершённую подачу.
      if (this.forMe) {
        this.next = me.level < .79 && this.clock % D < 5.3;
        this.forMe = false; this.clock = 0;
      } else this.clock = Math.floor(this.clock / D) * D;
      if (ready && !prepare && !this.want && !this.wk && !sk && !alert && !away && !this.b.cleared) {
        this.next = false; this.forMe = true; this.clock = 4 * D;
      }
      if (flip && !tug.on && !helm && !sk && this.wk <= 0 && !ea?.busy && ea?.state !== 'pull' && !away) { this.side = w; this.wait = 0; }
    }
    this.wk = clamp(this.wk + (this.want && !tug.on && this.fr <= 0 && !sk && !this.hz && !ea?.busy ? dt / 1.52 : this.want && !sk ? 0 : -dt / 1.58), 0, 1); if (this.line) this.wl += clamp(this.line.side - this.wl, -dt * 2.45, dt * 2.45);
    if (this.wk <= 0 && !tug.on) this.k += clamp(this.side - this.k, -dt / 1.47, dt / 1.47);
    this.hz = clamp((this.hz || 0) + (steer && !tug.on && this.fr <= 0 && this.wk <= 0 && !sk && !ea?.busy && !away ? dt : -dt) / 1.05, 0, 1);
    const hz = S(0, 1, this.hz), near = Math.sign(this.k) || 1, rim = this.rimAt(sim, near, dt);
    const wk = this.wk, W = S(.55, 1, wk), delta = this.line ? Math.abs(this.line.side - this.wl) : 0;
    // При переходе между лебёдками сначала отпускаем старую ручку.
    // На каждом конце дуги скорость относительно опоры должна быть нулевой.
    const hwT = W * (1 - S(.02, .99, delta));
    const grip = this.hq = (this.hq || 0) + clamp(hwT - (this.hq || 0), -dt * 2.45, dt * 2.45);
    const hw = S(0,1,grip);
    // Встаёт до поворота, обходит стол с носа и только потом садится.
    const across = 1 - Math.abs(this.k), k = Math.sin(this.k * Math.PI / 2), up = S(.02, .38, across);
    // kk: насколько сидит. Когда идёт вниз, посуда остаётся в осях своего места, а тело уходит.
    const kk = away ? this.k * gl.sit : this.k, across2 = 1 - Math.abs(kk), k2 = Math.sin(kk * Math.PI / 2), aisle2 = S(.08, .5, across2);
    const su = Math.max(S(.08, .51, across2), S(.08, .58, wk)), height = this.man ? 1.105 : .97;
    const g = this.g, st = this.seat, aisle = S(.08, .5, across), low = this.low;
    st.position.set(k * lerp(SIT.x, .25, aisle), lerp(low, height, up), SIT.z - .435 * aisle);
    st.rotation.y = -k * 1.26; st.updateMatrix();
    // Сначала обе ноги оказываются перед столом, только затем
    // переносим вес к нужному борту и разворачиваемся к рукоятке.
    const walk = S(.28, .96, wk), turn = S(.32, .91, wk);
    const step = Math.sin(Math.PI * walk) ** 2 + Math.sin(Math.PI * aisle2) ** 2;
    const shift = this.wl * (1.5 - .5*this.wl*this.wl);
    const clear = Math.max(S(.02, .44, across2), S(.05, .49, wk));
    const stand = Math.max(S(.21, .53, across2), S(.22, .58, wk));
    const along = SIT.z - .423 * clear - .055 * S(.45, .90, across2);
    g.position.set(lerp(k2 * lerp(SIT.x, .245, S(.16, .60, across2)), shift * .222 - .022, walk),
      lerp(low, height, stand) - .009 * step,
      lerp(along, 1.274, walk));
    // Уходим от косяка свободным плечом прежде, чем развернуться.
    g.position.z += .044 * S(.22, .45, wk) * (1 - S(.45, .66, wk));
    g.rotation.set(0, lerp(-k2 * 1.26 * (1 - .63 * clear), -(Math.sign(k) || 1) * Math.PI - .29 * shift, turn), 0); if (away) gl.place(g.position, g.rotation);

    if (!away && !wk && across > 0) {
      // Переносим посуду в осях корпуса. При вставании кисти не
      // должны догонять независимо движущееся место за столом.
      st.position.copy(g.position); st.rotation.y = g.rotation.y; st.updateMatrix();
    }
    // цикл: четыре раза глоток и затяжка, потом подливает с сигаретой в зубах; пока идёт, держит всё в руках, а к лебёдке уходит без бокала
    const beat = this.clock % D, cycle = Math.floor(this.clock / D);
    if (beat >= 9.3 && this.restCycle !== cycle) {
      this.restCycle = cycle;
      this.pauseAtTable = 2.5 + 6.5 * hash2(cycle, 37);
    }
    const own = this.manual && !this.forMe && cycle % 5 !== 4, pause = !this.manual && beat >= 9.3 && this.pauseAtTable > 0;
    if (pause) this.pauseAtTable -= dt;
    const talking = this.quiet && !this.forMe && (beat > 9.3 || beat < .2 || beat > 5.02 && beat < 5.28);
    this.lit = clamp(this.lit + (this.smokes && !ea?.on && !away ? dt : -dt) / .5, 0, 1); const lit = S(0, 1, this.lit);
    // На шкотах стоит игрок: глоток по кнопке, затяжка время от времени, если закурил.
    let run = !calm && !pause && !talking && !this.slipping;
    if (own && run) {
      if (beat < .15) { if (this.ask === 'sip' && this.level < .13) { this.clock = (cycle - cycle % 5 + 4) * D; this.ask = null; run = false; } this.idle = (this.idle || 0) + dt; if (!this.ask && this.smokes && this.idle > 3.6) this.ask = 'drag'; if (this.ask) this.idle = 0; if (this.ask === 'drag') this.clock = cycle * D + 5.29; run = !!this.ask; }
      else if (this.ask !== 'drag' && beat > 5.8) { this.clock = (cycle + 1) * D; this.ask = null; run = false; }
      else if (beat > 9.35) { this.clock = cycle * D; this.ask = null; run = false; }
    }
    if (run) this.clock += dt;
    const smoky = (own && this.ask !== 'drag' ? 0 : 1) * lit;
    const n = Math.floor(this.clock / D) % 5, c = this.clock % D, pour = n === 4, fr = S(0, 1, this.fr);
    // Освобождаем бокал сразу, как бутылка встала на стол. Длинная
    // пауза перед следующим глотком матроса больше не блокирует игрока.
    if (this.forMe && (!pour || c >= 6.52)) this.forMe = false;
    // При срочной команде сначала выпрямляем бутылку, затем опускаем её
    // на стол и лишь после касания отпускаем. fr убывает от единицы к нулю.
    const take = pour ? S(1.23, 1.97, c) * (1 - S(6.48, 7.12, c)) * (raised ? S(0, .28, this.fr) : fr) : 0;
    const grab = pour ? S(1.98, 2.58, c) * (1 - S(5.89, 6.47, c)) * S(.28, .58, this.fr) : 0;
    const tip = pour ? S(2.30, 3.12, c) * (1 - S(5.21, 6.08, c)) * S(.42, 1, this.fr) : 0;
    const lift = pour ? 0 : S(.3, 1.3, c) * (1 - S(4.0, 5.0, c)) * fr;
    const sip = pour ? 0 : S(1.2, 1.8, c) * (1 - S(3.5, 4.0, c)) * fr;
    const drag = (pour ? Math.max(S(.2, 1.0, c) * (1 - S(1.3, 1.95, c)), S(6.5, 7.14, c) * (1 - S(7.5, 8.3, c))) : S(5.3, 6.1, c) * (1 - S(7.1, 7.9, c))) * fr * smoky, teeth = pour && lit && c > 1.15 && c < 7.2 ? 1 : 0, inh = pour ? S(6.9, 7.2, c) * (1 - S(7.4, 7.6, c)) : S(6.1, 6.4, c) * (1 - S(6.9, 7.1, c)), ex = S(7.7, 8.19, c) * (1 - S(8.59, 9.22, c)) * (1 - su) * fr * smoky;
    if (sip > .9) this.level = Math.max(.10, this.level - dt * .095); if (tip > .97) { if (gl) gl.stock = Math.max(0, gl.stock - dt * .065); if (this.forMe) me.level = Math.min(.85, me.level + dt * .36); else this.level = Math.min(.85, this.level + dt * .35); }
    // корпус держится прямее лодки, при глотке откидывается, у лебёдки наклоняется вперёд
    // Line.update применит этот угол в конце текущего кадра. Если
    // прочитать поворот меша, ладонь отстанет от рукоятки на кадр.
    const ln = this.line, hh = ln ? (ln.ang == null ? ln.han.rotation.y : -ln.ang) : 0;
    // После последнего оборота не перехватываем ручку второй раз.
    // При короткой паузе в команде руки остаются на своих местах.
    if (!wk) this.lastGrip = null;
    if (this.job || this.dir) this.lastGrip = this.job ? this.job.dir : this.dir;
    const action = this.lastGrip || 0;
    // При стравливании снимаем руку с рукоятки, переносим её над
    // барабаном и ведём за концом рычага. Другой рукой держим шкот.
    const release = this.release = clamp((this.release || 0) +
      (action > 0 && ln && wk > .78 ? dt : -dt) / .42, 0, 1);
    const lever = S(0, 1, release);
    const grind = ln && ln.choose(this.dir < 0 ? 0 : dt);
    this.crank += ((ln && action < 0 && grind ? 1 : 0) - this.crank) * (1-Math.exp(-dt*8));
    // Тянет руками: перехват за перехватом, помогая корпусом. ho считает проводка, верёвка и ладонь идут вместе.
    this.heave = (this.heave || 0) + clamp((ln && action < 0 && !grind ? 1 : 0) - (this.heave || 0), -dt * 4.5, dt * 4.5);
    const heave = S(0, 1, this.heave) * hw, beatH = ln ? ln.ho - Math.floor(ln.ho) : 0, turnH = ln && Math.floor(ln.ho) % 2 ? -1 : 1;
    if (ln) for (const l of this.lines || [ln]) l.hk = l === ln ? heave : 0;
    const effort = heave * Math.sin(Math.PI * beatH) ** 2, strain = ln ? 1 - ln.hand() : 0;
    // При смене лебёдки углы рукояток независимы. Корпус успевает
    // выпрямиться между ними, даже если на вторую уже подана команда.
    const roll = ln ? Math.sin(hh)*this.crank*hw : 0;
    const far = this.far = (this.far || 0) + clamp(roll-(this.far || 0),-7*dt,7*dt);
    const reachSide = ln ? this.crank*S(-.49,.97,Math.sin(hh)+.43*Math.cos(hh)*ln.side)*hw : 0;
    this.press = (this.press || 0) + clamp(reachSide-(this.press || 0),-6.8*dt,6.8*dt);
    // На дальней дуге переносим вес вперёд без скольжения ступней.
    g.position.z -= .024 * W * this.press + .019 * hw * lever;
    g.position.x += .026 * W * this.press * shift;
    this.shiftBody(dt);
    // Дотягиваемся до колонки корпусом по мере наклона бутылки.
    const rail = this.forMe && MINE.x > .2, PL = POUR;
    const fa = rail && k < 0 && this.man ? (.36 * grab + .64 * S(0, .87, tip)) * -k : 0;
    if (fa) { g.position.x += PL.dx * fa; g.position.y += PL.dy * fa; g.position.z += PL.dz * fa; }
    g.updateMatrix();
    const pass = rail ? Math.max(0, k) * (.48 * grab + .52 * tip) : 0;
    if (!this.acts && this.man && Acts.load()) { this.acts = new Acts(); this.life.real = true; }
    const life = this.life, ac = this.acts, fo = (1 - lift) * (1 - take) * (1 - drag) * (1 - su); this.sipClose = lift; this.near = Math.max(lift, drag, ea?.near || 0); this.mo = Math.max(lift, drag, teeth, ex, su > .3 ? 1 : 0, ea?.mouth || 0); life.free = fo > .95 && !ea?.busy && !tug.on; this.canCall = Math.max(sip, drag, teeth * fr, ex * fr, ea?.mouth || 0) < .25;
    const brace = load * fo, attention = this.attention = (this.attention || 0) + ((life.focus ? 1 : 0) - (this.attention || 0)) * (1 - Math.exp(-dt * 6));
    const slim = away ? gl.slim : 0, still = away ? 1 - .8 * smooth(.10, .32, gl.down) : 1;      // на трапе и у плиты держится за проём и качается вместе с лодкой
    const ph = still * clamp(sim.phi, -.6, .6) * (.55 + .26 * brace), cy = Math.cos(g.rotation.y), sy = Math.sin(g.rotation.y); this.torso.rotation.set(-sim.pitch * .5 * cy * still - ph * sy + .05 + (away ? gl.lean : 0) + brace * .14 - (ac ? 0 : sip * .13) + life.tx * (1 - W) + .21 * Math.sin(su * Math.PI) + W * (.31 + .115 * far + .111 * lever) - heave * .10 - effort * (.05 + .15 * strain) + (this.forMe ? tip * (this.man ? .16 : .10) : 0) + fa * PL.x, fa * PL.y + (away ? gl.twist : 0) + pass * .65 + hz * near * .16 + (ln ? effort * .13 * turnH * ln.side : 0) + fo * life.yaw * (.14 + attention * .22), ph * cy + fa * PL.z - hz * near * .17 + fo * life.sw * .022 * (1 - brace));
    life.step(dt, this.aim(me.hp), k * .28 * (1 - W), W); const mo = ac && ac.step(dt, life), dk = ac && !pour && fr > 0 ? ac.sip(c) : null, _q = this._mq || (this._mq = new THREE.Quaternion()), I = this._iq || (this._iq = new THREE.Quaternion());
    // У клипа глотка разные начальная и конечная позы. Уводим
    // его в нейтральное положение до паузы и смены цикла.
    const sipPose = (own && this.ask === 'drag' ? 0 : 1) * fr * (1-su) * S(0,.35,c) * (1-S(4.85,5.75,c));
    if (mo) this.torso.quaternion.multiply(_q.slerpQuaternions(I, mo.T, (1 - lift) * (1 - grab) * (1 - su) * (1 - .85 * brace))); if (dk) this.torso.quaternion.multiply(_q.slerpQuaternions(I, dk.T, sipPose)); if (ea?.k) ea.body(this.torso.quaternion, 'T', this.bare ? .45 : 1); tug.body(this.torso.quaternion, 'T'); this.torso.updateMatrix();
    const glance = attention * W * (1 - this.crank);
    const hd = this.head; hd.rotation.set(.02 + (away ? gl.nod : 0) - sip * (ac ? .16 : .30) + fo * (life.pitch + life.nx) + glance * life.pitch * .36 + .10 * brace + take * .32 - fa * PL.x * .6 - ex * .16 - W * .30 * (1 - this.crank), (fo + glance * .35) * life.yaw + (away ? gl.yaw - .75 * gl.twist : 0) + pass * .25 + .22 * (take - tip) - .18 * tip, fo * life.roll); if (mo) hd.quaternion.multiply(_q.slerpQuaternions(I, mo.H, fo * .85 * (1 - .8 * attention))); if (dk) hd.quaternion.multiply(_q.slerpQuaternions(I, dk.H, .75 * sipPose)); if (ea?.k) ea.body(hd.quaternion, 'H', this.bare ? .3 : 1); tug.body(hd.quaternion, 'H');
    // До подъёма смотрим на горлышко, затем на край нужного бокала.
    // Если наливаем рулевому, цель может быть за столом у штурвала.
    const gaze = this.pourTarget || (this.pourTarget = new THREE.Vector3());
    if (take>0) {
      const vessel = V[1];
      if (this.forMe) vessel.set(MINE.x,MINE.y+MUG.h,MINE.z);
      else vessel.set(-.085,TBL.y+MUG.h-st.position.y,.375).applyMatrix4(st.matrix);
      this.stand(gaze.set(.116,TBL.y+.195-st.position.y,.385), this.slip.bot).applyMatrix4(st.matrix);
      gaze.lerp(vessel,S(.04,.96,grab));
      const d = V[2].copy(gaze).applyMatrix4(this.inv.copy(g.matrix).invert())
        .applyMatrix4(this.inv.copy(this.torso.matrix).invert());
      d.y -= .61;
      const yaw = clamp(Math.atan2(d.x,d.z),-.94,.94);
      const pitch = clamp(-Math.atan2(d.y,Math.hypot(d.x,d.z)),-.31,.62);
      const r = this.nodToGlass || (this.nodToGlass = new THREE.Euler());
      hd.quaternion.slerp(_q.setFromEuler(r.set(pitch,yaw,0,'YXZ')),.79*take);
    }
    this.shiftTrunk(); this.torso.updateMatrix(); hd.updateMatrix(); this.seen(); const man = this.man; if (man) { man.breathe(life.br, mo ? mo.L * fo : 0, mo ? mo.R * fo + (dk ? dk.R * sipPose : 0) : 0); man.trunk(this.torso.quaternion, hd.quaternion); } this.cap.position.z = -.006;
    const bl = (t * .27) % 1 < .035 ? 1 : 0, shut = Math.max(bl, sip); this.lids.forEach(l => { l.position.y = .135 + (1 - shut) * .016; l.scale.set(1.02, lerp(.55, .95, shut), lerp(.70, .98, shut)); }); this.lip.scale.y = .5 + .5 * S(4.6, 5.0, c) * (1 - S(5.4, 5.9, c)) * (pour ? 0 : 1) + .9 * ex;
    this.rib.forEach((o, i) => { o.rotation.x = .12 + clamp(sim.aws / 14, 0, .7) * (.7 + .3 * Math.sin(t * 7 + i)); o.rotation.z = (i ? -1 : 1) * .10 + .08 * Math.sin(t * 5 + i * 2); });
    // бокал: столик → рот. Бокал и бутылка живут в осях места за столиком и остаются там, пока матрос у лебёдки
    const mouth = this.lips(V[2], 0, 0, 0), ty = TBL.y - st.position.y, th = this.sipAngle(this.level, sip, lift), m = this.mug, rest = this.stand(V[3].set(-.085, ty, .375), this.slip.mug), held = V[4].set(-.13, .26, .27);
    this.slipping = this.slip.mug.lengthSq() > 0 && !up && !ea?.on;
    if (lift === 1 || up === 1) this.slip.mug.set(0, 0, 0); else if (this.fr === 1 && me.sp < .5) this.slip.mug.clampLength(0, Math.max(0, this.slip.mug.length() - dt * .22));      // придвигает свой бокал к себе
    const at = V[5].copy(mouth); at.y -= MUG.h * Math.cos(th) - MUG.r * Math.sin(th) * 1; at.z += MUG.h * Math.sin(th) + MUG.r * Math.cos(th); const go = V[6].copy(rest).lerp(at, lift); go.z += .065 * Math.sin(lift * Math.PI); go.y += .038 * Math.sin(lift * Math.PI); go.lerp(held, up); m.position.copy(go); m.rotation.x = -th; m.updateMatrix();
    this.my.update(this.level, dt);
    // бутылка: над своим бокалом или над бокалом рулевого, тогда горлышко смотрит от матроса
    const b = this.bot, bt = tip * (1.89 + .09 * S(3, 5.3, c)), br = this.stand(V[7].set(.116, ty, .385), this.slip.bot);
    const pt = this._pt || (this._pt = new THREE.Vector3());
    pt.copy(rest);
    // Донышко уходит наружу от локтя. Для каждого борта и положения
    // бокала подбираем направление, поворот ладони и подъём локтя (рад).
    let yaw = -.65, palm = .03, raise = 1.28;
    if (this.forMe) {
      pt.copy(MINE).applyMatrix4(this.inv.copy(st.matrix).invert());
      yaw = rail ? (k > 0 ? .85 : PL.yaw) : (k > 0 ? -.21 : -.46);
      palm = rail ? (k > 0 ? .42 : .12) : (k > 0 ? .20 : .24);
      raise = rail ? 1.02 : (k > 0 ? .97 : 1.12);
    }
    // Сначала приподнимает бутылку вертикально, затем ведёт горлышко над краем чаши.
    // К концу наклона точка опоры переходит с донышка на горлышко.
    const pourYaw = yaw * (rail && k > 0 ? tip : grab), cs = Math.cos(pourYaw), sn = -Math.sin(pourYaw);
    const off = .024 + Math.sin(bt) * BOT.h, pivot = S(0, .96, tip);
    const over = V[8].set(pt.x + off * cs, pt.y + MUG.h + .047 - Math.cos(bt) * BOT.h, pt.z + off * sn);
    if (pivot) {
      // При крене подаём горлышко чуть выше по склону палубы.
      const up = this.vertical.set(0, 1, 0).applyQuaternion(st.getWorldQuaternion(this.seatQ).invert());
      over.x += up.x * .054; over.z += up.z * .054;
    }
    br.y += .132 * grab;
    br.x += .048 * grab;
    br.lerp(over, pivot); if (pivot === 1 || up === 1) this.slip.bot.set(0, 0, 0);
    br.y += Math.sin(tip * Math.PI) * .025;
    br.lerp(held.set(.15, .226, .25), up);
    b.position.copy(br); b.rotation.set(0, pourYaw, bt, 'YXZ'); b.updateMatrix();
    const flow = S(.90, .985, tip);
    this.flowTime = flow && this.jet.visible ? this.flowTime + dt : 0;
    this.jet.visible = flow > 0;
    if (this.jet.visible) {
      const glass = this.forMe ? me.my : this.my;
      const from = V[8].set(-.007, BOT.h - .001, 0).applyMatrix4(b.matrix), to = V[9].copy(pt);
      to.y += (glass.wine.visible ? glass.height : MUG.y0 + .001) - .001;
      this.stream(from, to, flow, t);
    }
    // руки за столом: правая на ножке бокала, левая на столе или на бутылке. У лебёдки: ближняя к борту крутит ручку, другая держит шкот
    this.gi.copy(g.matrix).invert();
    const none = this.none * (1 - S(0, .3, wk));      // бокал унесли вниз: правая рука лежит на столе, а у лебёдки работает
    this.arm.forEach((a, i) => {
      const A = man ? man.joint(V[10], a.k + 'Arm') : V[10].set(a.s * .160, .392, 0).applyMatrix4(this.torso.matrix), H = V[11], h = a.hand;
      if (a.s < 0) { H.set(0, MUG.hold, 0).applyMatrix4(m.matrix); h.rotation.set(-th, .62 + .64 * lift, 0); }
      else {
        const f = Math.max(take, up), target = V[8].set(0, .116, 0).applyMatrix4(b.matrix);
        H.set(.235, ty + .056, .275).lerp(this.lips(V[2], .088, -.041, .012), drag);
        H.z += .05 * Math.sin(drag * Math.PI); H.lerp(target, f);
        h.rotation.set(lerp(1.35, .35, drag), lerp(-.5, -1.3, drag), 0);
        h.quaternion.slerp(b.quaternion, f);
        if (man) {
          // Ладонь следует оси бутылки с небольшим постоянным наклоном.
          const axis = V[3], rot = man.pose.e;
          h.quaternion.multiply(rot.setFromAxisAngle(axis.set(0, 0, 1), -.14 * take));
          h.quaternion.multiply(rot.setFromAxisAngle(axis.set(0, 1, 0), f * lerp(-.55, palm, tip)));
        }
      }
      if (fa) H.applyMatrix4(st.matrix).applyMatrix4(this.gi);
      a.open = 0;
      if (S(0, .3, wk) > 0 && ln) {
        const T = V[2], cr = a.s === -ln.side, up2 = V[8].set(a.s * .20, .12, .20); H.lerp(up2, S(0, .3, wk));
        if (cr && action > 0) {
          ln.leverTip(T);
          const handover = Math.sin(lever * Math.PI);
          T.lerp(V[9].set(ln.wx + Math.cos(hh) * .205, ln.y0 + .216, ln.wz - Math.sin(hh) * .205), 1 - lever);
          T.y += .143 * handover;
        } else if (cr && (action >= 0 || this.crank > .5)) {
          T.set(ln.wx + Math.cos(hh) * .205, ln.y0 + .216, ln.wz - Math.sin(hh) * .205);
        } else {
          if (ln.tail) ln.tail(T); else T.copy(ln.H);
          if (cr) { T.x += (ln.wx - T.x) * .35; T.z -= .09; T.y += .015 + .10 * (this.over || 0); }
          if (this.heave && ln.pull) {
            // Чётные перехваты делает ближняя к лебёдке рука, нечётные другая.
            // Свободная рука возвращается над верёвкой с раскрытыми пальцами.
            const u = (((ln.ho - (cr ? 0 : 1)) % 2) + 2) % 2, P = V[9];
            if (u < 1) ln.pull(P, S(0, 1, u));
            else {
              const r = u - 1, o = Math.sin(Math.PI * r);
              ln.pull(P, 1 - S(0, 1, r)); P.y += .075 * o; P.x += a.s * -.03 * o; a.open = o * heave;
            }
            T.lerp(P, S(0, 1, this.heave));
          }
        }
        const E = this.hw[i]; const cs = this.hc || (this.hc = [0, 0]); cs[i] += clamp((cr ? 1 : 0) - cs[i], -dt * 4, dt * 4); if (hw <= .02 || !E.lengthSq()) E.copy(T);
        else if (hwT >= grip - .001) {
          // На вращающейся рукоятке даже запаздывание в два кадра заметно.
          const follow = cr && this.crank > .8 || this.heave > .97 ? 1 : 1 - Math.exp(-dt * 30);
          E.lerp(T, Math.min(follow, dt * 3.5 / Math.max(.001, E.distanceTo(T))));
        }
        // У скелета переход от свободной позы к рукоятке
        // применяется ниже, уже после расчёта места запястья.
        H.lerp(T.copy(E).applyMatrix4(this.gi),man ? S(.31,.54,wk) : hw);
        h.rotation.set(lerp(h.rotation.x, lerp(.30, -.15, S(0,1,cs[i])), W), lerp(h.rotation.y, -a.s * .3, W), lerp(h.rotation.z, 0, W));
      }
      if (man) {                          // настоящая рука: запястье стоит так, чтобы пальцы пришлись на предмет
        const P = man.pose, q = P.q.copy(h.quaternion), w = man.w, wn = S(0, .3, wk), hv = mo ? (a.s < 0 ? mo.r : mo.l) : null, hu = hv ? S(.04, .28, hv.y) * fo * (1 - wn) * (1 - brace) : 0; let r = a.s < 0 ? this.cup ? .031 : .005 : BOT.r, gr = 1;
        if (a.s > 0) { const f = Math.max(take, up, wn); q.copy(P.table).slerp(mo ? mo.lq : P.talk[1], mo ? .9 * hu : .6 * life.ge * fo).slerp(P.smoke, drag).slerp(h.quaternion, f); gr = f; }
        this.grip(w, H, q, a.s, lerp(r, .012, wn));
        if (wn > 0) {
          const close = wn * (1 - hw);
          w.lerp(P.g.set(a.s * .172, .173, .169), close);
          if (a.s < 0) w.y += .059 * Math.sin(Math.PI * wn);
          q.slerp(P.e.setFromEuler(h.rotation.set(.16, -a.s * .46, a.s * .32)), close);
        }
        if (a.s > 0 && gr < 1) { const tb = V[8].set(.255, ty + .096, .218), sm = this.lips(V[2], .004, .002, .010).sub(V[3].copy(P.held).applyQuaternion(q)).add(V[3].set(0, 0, PUFF.gap * drag)); if (mo) tb.lerp(P.g.set(.31 + hv.x * .7, .15 + hv.y * .74, .17 + hv.z), hu); else tb.lerp(P.g.set(.36, ty + .20 + .035 * life.gv + .05 * life.e, .27 + .03 * life.gv), life.ge * fo); tb.lerp(P.g.set(.23, ty + .087, .29), brace); tb.lerp(sm, drag); tb.z += .026 * Math.sin(drag * Math.PI); tb.x += .032 * Math.sin(drag * Math.PI); w.lerp(tb, 1 - gr); }
        if (a.s > 0) this.clearBelly(w, q, 1, (1 - gr) * (1 - S(0, .5, drag)) * (1 - su), hu);
        if (a.s < 0 && none > 0) { w.lerp(V[8].set(-.255, ty + .089, .218), none); q.slerp(P.rest || (P.rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(.21, .62, -1.27))), none); }
        if (a.s < 0 && hu > 0) { w.lerp(P.g.set(-.21 + hv.x * .8, .14 + hv.y * .74, .23 + hv.z), hu); { const o = Math.sin(Math.min(1, hu * 1.6) * Math.PI); w.x -= .05 * o; w.y -= .03 * o; w.z -= .03 * o; } q.slerp(mo.rq, .9 * hu); }      // отпускает ножку бокала вбок, чтобы не задеть чашу, и показывает рукой
        // При подъёме кружки локоть выходит в сторону, прежде чем
        // предплечье окажется над углом столешницы.
        const seated = (1 - su) * (1 - (ea?.k || 0)) * (1 - W) * (1 - hz) * (1 - tug.k);
        // Над столом кисть уже поднялась: опускаем локоть, чтобы пить, не задирая плечо.
        const wing = seated * (1 - .8 * S(.62, 1, lift));
        const elbow = a.s > 0 ? .51 + .49 * drag + .35 * take : .60 + .28 * lift + .60 * wing;
        const clasp = a.s < 0 ? (1-S(0,.35,hu)) * (1 - none) : S(.6,1,gr);
        const grip = clasp * Math.max(1-S(0,.38,wn),S(.57,1,hw));
        const pole = V[4].set(a.s * lerp(lerp(elbow, .75, W), .10, slim), -1, lerp(-.36, -.70, slim));
        if (a.s < 0) pole.y += .60 * Math.max(wing, hz * (1 - su));
        // Выводим задний локоть вперёд при повороте между столом и рубкой.
        const passDoor = (1 - S(.50, .79, wk)) * (1 - S(.04, .20, gl?.down || 0)) * su;
        pole.lerp(V[3].set(a.s * .2, -.70, .29), passDoor);
        if (a.s > 0 && drag > 0 && !take) pole.lerp(V[3].set(...PUFF.elbow), drag * (1 - W));
        if (wk > 0 && ln && a.s === -ln.side) {
          // Крутит с поднятым локтем: на дальней дуге предплечье идёт над барабаном.
          // Не опускает локоть, пока кисть не вернулась на свою сторону лебёдки.
          this.over = Math.max(this.crank, lever, (this.over || 0) - (this.hw[i].z > ln.wz - .06 ? dt * 3 : 0));
          pole.lerp(V[3].set(a.s * 1.05, .95, -.05), (.6 + .19 * lever) * this.over * hw);
        }
        if (wn > 0) {
          // Вторая рука придерживает ходовой конец над крышей рубки.
          // Сначала поднимаем обе руки, выносим вперёд и лишь затем берёмся.
          const work = S(.22, .62, wk);
          if (a.s !== -ln.side) pole.lerp(V[3].set(a.s * 1.12, .48, -.82), work);
          w.y += .218 * work * (1 - hw);
          const reach = this.overPt || (this.overPt = new THREE.Vector3());
          reach.copy(w).applyMatrix4(this.g.matrix);
          const near = 1 - S(1.02, 1.18, reach.z);
          w.y += near * Math.max(0, 1.452 - reach.y);
          pole.y += .63 * work * (1 - hw);
          this.overWinch(w, q, wn * (a.s === -ln.side ? 1 - lever : 1));
        }
        if (a.s > 0 && take) {
          // Отводим локоть вокруг оси плечо–запястье, сохраняя точку хвата.
          const axis = V[3].copy(w).sub(A).normalize();
          pole.applyAxisAngle(axis, .32 * take + .25 * grab + (raise - .57) * tip);
        }
        const wz = a.s === near ? hz : 0;
        if (wz) {
          // Сидя берётся за ближнюю сторону обода: ладонь снаружи, большой палец вверх.
          const sn = Math.sin(rim.an), cs = Math.cos(rim.an), R = this.rimPt.set(sn * WHEEL.r, WHEEL.y + cs * WHEEL.r, WHEEL.z).applyMatrix4(this.gi);
          const hq = P.e.setFromRotationMatrix(this.rimM.makeBasis(V[3].set(sn, cs, 0).multiplyScalar(a.s), V[8].set(-cs, sn, 0).multiplyScalar(a.s), V[9].set(0, 0, 1)));
          hq.premultiply(this.rimQ.copy(g.quaternion).invert());
          const to = this.grip(P.g, R, hq, a.s, .015);
          to.addScaledVector(V[3].set(sn, cs, -.6).transformDirection(this.gi), .05 * rim.up);
          w.lerp(to, wz); w.y += .10 * Math.sin(wz * Math.PI); q.slerp(hq, wz);
          this.swing(a, A, w, V[4].set(a.s * .62, -1, -.36), q, wz > .5 ? R : H, Math.max(grip * (1 - S(0, .35, wz)), S(.62, 1, wz) * (1 - rim.up)), dt);
          h.position.copy(R);
          const open = [.22, .25, .30, .34, .10];
          if (wz < .5) this.fingers(a.k, a.s > 0 ? [.16, .22, .55, .65, .15] : [1.05, 1.15, 1.25, 1.30, .60], open, S(0, .45, wz));
          else this.fingers(a.k, open, [.92, .98, 1.02, 1.05, .45], S(.6, 1, wz) * (1 - .7 * rim.up));
          if (a.s > 0) this.cigaretteGrip(a, q);
          return;
        }
        const th = tug.on && tug.hand(a, w, q); if (th) { this.swing(a, A, w, pole, q, th.at, th.grip, dt); h.position.copy(w); tug.after(a); return; }
        const eh = gl && (away || gl.hands[a.s > 0 ? 0 : 1].k) && gl.hand(a, w, q, pole) || ea && ea.hand(a, w, q, H, grip, pole);
        this.swing(a, A, w, pole, q, eh ? eh.at : H, eh ? eh.grip : grip, dt); h.position.copy(H);
        const stem = this.cup ? [.72, .76, .80, .82, .45] : [1.05, 1.15, 1.25, 1.30, .60]; if (none) stem.forEach((x, i) => { stem[i] = lerp(x, [.30, .36, .42, .48, .25][i], none); });
        if (a.s < 0) hu > 0 ? this.fingers(a.k, stem, [.18, .24, .32, .38, .10], S(0, .4, hu)) : this.fingers(a.k, stem, [1.05, 1.1, 1.1, 1.1, .5], wn); else { this.fingers(a.k, PUFF.fingers, [.72, .76, .80, .82, .45], gr * (1 - .65 * wn * (1 - hw))); this.cigaretteGrip(a, q); }
        if (wn > .5 && a.open > .01) this.fingers(a.k, [.95, 1.0, 1.05, 1.05, .45], [.28, .30, .36, .42, .12], a.open);
        if (eh) (gl && eh === gl.hands[a.s > 0 ? 0 : 1] ? gl : ea).after(a, w, q, dt);
        return;
      }
      const e = V[9].copy(H); this.reach(a, A, e, V[4].set(a.s * (.75 + .35 * lift + W * .5), -1, -.25)); h.position.copy(wk > 0 ? e : H);
    });
    this.puff(sim, t, dt, this.arm[1].hand, Math.max(S(.82, 1, drag), teeth, S(0, .12, su), 1 - fr) * (this.mix && this.mix.hand ? this.mix.k : 1), inh * fr * smoky, ex, this.lit > .5); if (this.bare && this.cig.visible) this.cig.visible = Math.max(teeth, su, 1 - fr) < .1;
    if (man) {
      const part = Math.max(take,lift);
      let focus = me.hp, weight = life.see ? 1 : 0;
      if (W>0 && ln) {
        focus = V[1].set(ln.wx,ln.y0+.15,ln.wz);
        weight = W*(1-attention);
      } else if (part>0) {
        focus = take>0 ? gaze : V[1].set(0,.15,0).applyMatrix4(m.matrix).applyMatrix4(st.matrix);
        weight = part*(1-.82*sip);
      }
      if (ea?.meal && ea.k && !wk) { focus = V[1].copy(ea.meal.g.position); weight = Math.max(weight * (1 - ea.k), ea.look * ea.k); }
      if (tug.k) { focus = tug.look(V[1]); weight = Math.max(weight * (1 - tug.k), .9 * tug.k); }
      if (away) { focus = gl.focus; weight = gl.see; }
      man.glance(dt,life,g,focus,weight);
    }
    if (man) man.mimic(this.face.step(dt, life, { ...(ea?.on && ea.mimic(this.bites || (this.bites = {}), dt)), sip, drag: Math.max(inh * fr * smoky, .5 * S(.8, 1, drag)), ex, teeth: Math.max(teeth, lit && (su > .1 || fr < .5) ? 1 : 0), work: Math.max(load * .87, watch?.active?.urgent ? .55 : 0, W * (ln && this.dir < 0 ? .35 + .65 * this.crank : .15)) }));
    for (const l of this.leg) {
      const foot = V[11], y = man ? .335 : .295, side = Math.sign(this.k) || 1;
      const front = side * l.s < 0, p = (1 - kk) * .5;
      if (!wk) foot.set(.145 + .03 * l.s, y, 1.70 + .115 * l.s);
      if (wk > 0) {
        foot.set(side * .145 + .03 * l.s, y, 1.70 + .115 * l.s * side);
        // При переносе веса между лебёдками переступаем по очереди.
        // Та же траектория в обратную сторону, если передумали.
        const f = l.s < 0 ? S(-1,0,this.wl) : S(0,1,this.wl);
        const step = 2*f-1;
        const x = .099 * step - .002 - l.s * .084;
        this.stepFoot(foot, wk, front ? .01 : .20, front ? .23 : .47,
          side * (front ? .112 : .18), y, 1.178, .053);
        this.stepFoot(foot, wk, front ? .46 : .68, front ? .71 : .97,
          x, y + .048*4*f*(1-f), 1.37 - l.s * step * .025, .047);
      } else {
        const first = l.s < 0;
        this.stepFoot(foot, p, first ? .003 : .112, first ? .118 : .235, first ? .052 : .166, y, 1.135, .039);
        this.stepFoot(foot, p, first ? .36 : .50, first ? .50 : .64, first ? -.166 : -.052, y, 1.135, .056);
        this.stepFoot(foot, p, first ? .765 : .882, first ? .888 : .997, -.145 + .03 * l.s, y, 1.70 - .115 * l.s, .039);
      }
      if (away) gl.foot(l.s, foot, Crew.pace || (Crew.pace = (...a) => this.stepFoot(...a)));
      const down = away ? gl.down : 0;
      const splay = S(.49, .72, down) * (1 - S(.86, 1, down));
      const rise = su * (1 - S(.28, .54, wk)) * (1 - S(.02, .16, down));
      // Около лебёдки корпус уже повёрнут, а опорная нога
      // разворачивается только со следующим шагом.
      const plant = S(.41, .70, wk) * (1 - S(.77, .97, wk));
      this.plant(l, foot, l.s * (.13 + .32 * splay) + .22 * shift * W,
        lerp(.29, .15, su) + .12 * splay + .65 * rise + .69 * plant);
    }
  }
}

// Модели людей из sailor-model.js (матрос) и player-model.js (рулевой): сетка со скелетом. Движения считают Crew и Skipper, здесь они переносятся на кости.
'use strict';
class Man {
  // Упакованные модели занимают несколько МБ. Декодируем прямо в буфер,
  // без промежуточного массива из миллионов отдельных символов.
  static bytes(data) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data);
    const s = atob(data), a = new Uint8Array(s.length);
    for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  static unpack(q) {
    const src = new Uint16Array(Man.bytes(q.d).buffer), a = new Float32Array(src.length);
    const span = q.hi - q.lo;
    for (let i = 0; i < a.length; i++) a[i] = q.lo + src[i] / 65535 * span;
    return a;
  }
  dispose() {
    // Одежда меняется на ходу. Рукава и кисти используют те же
    // текстуры и скелет, что и фигура целиком.
    const textures = new Set();
    for (const m of [...this.mesh, ...this.fp]) {
      for (const t of [m.material.map, m.material.normalMap, m.material.roughnessMap]) if (t) textures.add(t);
      m.geometry.dispose();
      m.material.dispose();
    }
    textures.forEach(t => t.dispose());
    this.mesh[0].skeleton.dispose();
  }
  static texture(srgb) {
    const t = new THREE.Texture(); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // Заранее раскрывает картинки и отдаёт их видеокарте по одной, чтобы не остановить кадр.
  // createImageBitmap работает в стороне от кадров. Обычная <img> раскрывалась бы ещё раз, уже при отправке.
  static async prepare(D, upload) {
    if (!D || D.tex) return;
    const list = D.parts.flatMap(p => p.map ? [[p.map, true], [p.normal], [p.rough]] : []); D.tex = new Map();
    await Promise.all(list.map(async ([u, srgb]) => {
      let im;
      try { im = await createImageBitmap(await (await fetch(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
      catch (e) { im = new Image(); im.src = u; await im.decode().catch(() => 0); }
      const t = Man.texture(srgb); t.image = im; t.needsUpdate = true; D.tex.set(u, t);
    }));
    for (const t of D.tex.values()) { upload(t); t.image.close?.(); await new Promise(f => setTimeout(f, 0)); }   // раскрытая картинка занимает 16 МБ, видеокарте она уже отдана
  }
  constructor(D) {
    const raw = Man.bytes, deq = Man.unpack;
    const root = this.root = new THREE.Group(), B = this.B = {}, bones = D.bones.map(([n, p, t, q]) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(t); b.quaternion.fromArray(q); B[n] = b; return b; });
    D.bones.forEach(([, p], i) => (p < 0 ? root : bones[p]).add(bones[i]));
    const iv = new Float32Array(raw(D.inv).buffer), sk = new THREE.Skeleton(bones, bones.map((_, i) => new THREE.Matrix4().fromArray(iv, i * 16)));
    const tex = (u, srgb) => { let t = D.tex?.get(u); if (!t) { const im = new Image(); t = Man.texture(srgb); im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = u; } return t; };
    this.mesh = D.parts.map(p => {
      const q = D.z ? Unpack.part(p) : { pos: deq(p.pos), uv: deq(p.uv), nor: new Int8Array(raw(p.nor).buffer), joint: raw(p.joint), weight: new Float32Array(raw(p.weight)), idx: new Uint32Array(raw(p.idx).buffer) };
      const g = new THREE.BufferGeometry(), at = (n, a, w, z) => g.setAttribute(n, new THREE.BufferAttribute(a, w, z)); at('position', q.pos, 3); at('normal', q.nor, 3, true); at('uv', q.uv, 2); at('skinIndex', q.joint, 4); at('skinWeight', q.weight, 4); g.setIndex(new THREE.BufferAttribute(q.idx, 1)); this.skull(D, g);
      const face = this.shapes(g, p.face, s => D.z ? Unpack.face(s) : { ix: new Uint32Array(raw(s.i).buffer), p: Float32Array.from(new Int16Array(raw(s.p).buffer), x => x / 32767), n: new Int8Array(raw(s.n).buffer) });
      const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial(p.map ? { map: tex(p.map, true), normalMap: tex(p.normal), roughnessMap: tex(p.rough), metalness: 0 } : { color: new THREE.Color(...p.color), roughness: p.r, metalness: 0, side: THREE.DoubleSide })); m.userData.face = face; m.name = p.name; if (!p.map) this.inside(p.name, g, m.material, face); m.normalizeSkinWeights(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); m.bind(sk, new THREE.Matrix4()); return m;
    });
    this.rest(D);
    const head = D.parts.findIndex(p=>p.name==='Head');
    if (D.mouth && head>=0) this.eyes(this.mesh[head],D);
  }
  // У этих двух сканов веки и глаз — единая сетка. Границу века берём
  // из исходной позы, направление на радужку — после деформации лица.
  // Все размеры в миллиметрах в локальной системе относительно рта.
  eyes(mesh, data) {
    const crew = data.mouth[0] < 0;
    const V = THREE.Vector3, key = THREE.Vector4;
    const start = new V(...data.mouth);
    const centers = crew
      ? [new key(-38.25,69.12,12.4,3.64), new key(30.38,73.12,12.1,3.10)]
      : [new key(-46.4,73.15,14.05,3.91), new key(26.0,71.7,13.3,3.74)];
    const lids = crew
      ? [new key(1.23,4.69,1.56,2.13), new key(-.33,4.47,-.19,1.63)]
      : [new key(-.67,4.69,-.74,2.89), new key(-.32,4.82,-.26,2.73)];
    const gaze = this.gaze = new V();
    this.eyeCenter = this.mouth.clone().add(new V(crew ? -.004 : -.010,.071,-.021).multiplyScalar(this.S));
    this.eyeDir = new V(); this.eyeRot = new THREE.Quaternion();
    const iris = new THREE.Color(crew ? 0x3f4e50 : 0x4d3021);
    mesh.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {eyeZero:{value:start}, eyeDir:{value:gaze}, eyeColor:{value:iris},
        eyeLeft:{value:centers[0]}, eyeRight:{value:centers[1]}, lidLeft:{value:lids[0]}, lidRight:{value:lids[1]}});
      const decl = 'varying vec3 socket; varying vec2 ocular;\n';
      shader.vertexShader = decl+'uniform vec3 eyeZero;\n'+shader.vertexShader.replace('#include <morphtarget_vertex>', `
        #include <morphtarget_vertex>
        socket = 1000.*(position-eyeZero);
        ocular = 1000.*(transformed.xy-eyeZero.xy);`);
      shader.fragmentShader = decl+`
        uniform vec3 eyeDir, eyeColor;
        uniform vec4 eyeLeft, eyeRight, lidLeft, lidRight;
      `+shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float wet = 0., catchLight = 0.;
        if(socket.z > -46. && abs(socket.y-72.) < 10.) {
          bool leftSide = socket.x < -8.;
          vec4 center = leftSide ? eyeLeft : eyeRight;
          vec4 lid = leftSide ? lidLeft : lidRight;
          vec2 d = socket.xy-center.xy;
          float u = d.x/center.z;
          float high = center.w + u*(lid.x-lid.y*u) - d.y;
          float low = center.w + u*(lid.z-lid.w*u) + d.y;
          wet = smoothstep(-.45,.64,min(high,low))*(1.-smoothstep(.76,1.04,abs(u)));
          if (wet > 0.) {
            // Сферическая поверхность радиусом 12 мм. Ирис движется за
            // веками, которые сохраняют собственный контур при моргании.
            vec2 v = ocular-center.xy;
            vec3 normalEye = normalize(vec3(v,sqrt(max(.05,144.-dot(v,v)))));
            vec3 look = normalize(vec3(eyeDir.xy + vec2(leftSide?eyeDir.z:-eyeDir.z,0.),1.));
            float r = length(cross(normalEye,look))*12.;
            vec2 off = v - 12.*look.xy;
            float a = atan(off.y,off.x+.0001);
            float fibers = .10*sin(a*37.+r*.55)+.09*sin(a*61.-r*.41);
            vec3 iris = mix(eyeColor*(.97+fibers-.28*normalEye.y),eyeColor*.24,smoothstep(4.,5.35,r));
            vec3 pupil = mix(vec3(.006,.006,.007),iris,smoothstep(1.82,2.33,r));
            vec3 whiteEye = vec3(.50,.45,.405)*(1.-.52*abs(u));
            vec3 eye = mix(pupil,whiteEye,smoothstep(5.04,5.63,r));
            diffuseColor.rgb = mix(diffuseColor.rgb,eye*(.36+.62*smoothstep(.04,3.8,high)),wet);
            vec2 h = normalEye.xy-vec2(-.18,.12);
            catchLight = wet*(.22*exp(-280.*dot(h,h))+.025*smoothstep(.02,.31,normalEye.y));
          }
        }`).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor,.24,wet);`).replace('#include <opaque_fragment>', `
        outgoingLight += vec3(catchLight);
        #include <opaque_fragment>`);
    };
  }

  glance(dt, life, actor, target, weight) {
    if (!this.gaze || !dt) return;
    const d = this.eyeDir, q = this.eyeRot;
    let x = 0, y = 0, focus = 0;
    if (target && weight>0) {
      this.tm.copy(actor.matrix).invert();
      d.copy(target).applyMatrix4(this.tm).sub(this.P.Head).applyQuaternion(q.copy(this.D.Head).invert())
        .add(this.p0.Head).sub(this.eyeCenter);
      focus = weight * Math.min(.055,.032/Math.max(.15,d.length()));
      x = weight*Math.atan2(d.x,Math.max(d.z,.02));
      y = weight*Math.atan2(d.y,Math.max(.02,Math.hypot(d.x,d.z)));
    }
    // Глаза переводим раньше головы, при фиксации компенсируем кивок.
    const rest = 1-weight, phase = life.p;
    x += rest*clamp((life.lookYaw||0)-life.yaw,-.26,.26)+.015*Math.sin(phase*3.4);
    y += rest*(clamp(life.pitch-(life.lookPitch||0),-.20,.20)-.036)+.01*Math.sin(phase*2.7);
    const k = 1-Math.exp(-dt*23);
    this.gaze.x += (clamp(x,-.29,.29)-this.gaze.x)*k;
    this.gaze.y += (clamp(y,-.275,.18)-this.gaze.y)*k;
    this.gaze.z += (focus-this.gaze.z)*k;
  }

  shapes(g, F, open) {                     // формы лица: в файле только сдвинутые точки
    const names = Object.keys(F || {}), n = g.attributes.position.count; if (!names.length) return null; const P = [], N = [];
    for (const f of names) { const s = F[f], { ix, p, n: q } = open(s), a = new Float32Array(n * 3), b = new Float32Array(n * 3); ix.forEach((v, i) => { for (let c = 0; c < 3; c++) { a[v * 3 + c] = p[i * 3 + c] * s.k; b[v * 3 + c] = q[i * 3 + c] / 63; } }); P.push(new THREE.BufferAttribute(a, 3)); N.push(new THREE.BufferAttribute(b, 3)); }
    g.morphAttributes.position = P; g.morphAttributes.normal = N; g.morphTargetsRelative = true; return names;
  }
  // В скане губы наполовину держались за шею, а зубы целиком за голову. При
  // повороте головы они расходились на 2 см. Лицо до подбородка ведёт только
  // череп. Правило одно для всех частей, поэтому шов головы и шеи не расходится.
  skull(D, g) {
    if (!D.mouth) return;
    const head = D.bones.findIndex(b => b[0] === 'Head'), neck = D.bones.findIndex(b => b[0] === 'Neck');
    const p = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) - D.mouth[1], z = p.getZ(i) - D.mouth[2];
      const chin = lerp(-.030, -.062, smooth(-.080, -.030, z));
      const f = smooth(-.135, -.075, z) * smooth(chin - .042, chin, y);
      if (f <= 0) continue;
      let h = -1, n = -1;
      for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > 0) { if (J.getComponent(i, k) === head) h = k; if (J.getComponent(i, k) === neck) n = k; }
      if (n < 0) continue;
      if (h < 0) for (let k = 0; k < 4; k++) if (!W.getComponent(i, k)) { h = k; J.setComponent(i, k, head); break; }
      if (h < 0) continue;
      const take = W.getComponent(i, n) * f;
      W.setComponent(i, n, W.getComponent(i, n) - take);
      W.setComponent(i, h, W.getComponent(i, h) + take);
    }
  }
  inside(name, g, mat, face) {                  // рот изнутри чуть уже и глубже, чтобы не выглядывал в углу сомкнутых губ, а когда губы открылись (open), он снова во всю ширину; зубы в тени губ
    mat.envMapIntensity = .35; if (name !== 'Mouth') { mat.color.multiplyScalar(.55); return; } const a = g.attributes.position; let c = 0; for (let i = 0; i < a.count; i++) c += a.getX(i) / a.count; const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { const x = (a.getX(i) - c) * .10; o[i * 3] = x; o[i * 3 + 2] = .0022; a.setXYZ(i, a.getX(i) - x, a.getY(i), a.getZ(i) - .0022); }
    face.push('open'); g.morphAttributes.position.push(new THREE.BufferAttribute(o, 3)); g.morphAttributes.normal.push(new THREE.BufferAttribute(new Float32Array(a.count * 3), 3));
  }
  mimic(w) { const e = this.root.matrixWorld.elements, c = Man.eye, near = !c || Math.hypot(e[12] - c.x, e[13] - c.y, e[14] - c.z) < 8; for (const m of this.mesh) { const f = m.userData.face; if (f) for (let i = 0; i < f.length; i++) { const v = near ? w[f[i]] || 0 : 0; m.morphTargetInfluences[i] = v < .012 ? 0 : v; } } }      // лицо, рот и зубы двигаются вместе; издали мимики не видно, и она не считается
  // Повороты задаются в осях фигуры как отличие от исходной позы: D[кость]. P[кость] — где она оказалась.
  rest(D) {
    const S = this.S = .95, R = this.R = {}, p0 = this.p0 = {}, up = this.up = {}; this.q0 = {}; this.D = {}; this.P = {}; const V3 = THREE.Vector3, Q = THREE.Quaternion;
    this.root.updateMatrixWorld(true); D.bones.forEach(([n, p, , q]) => { const b = this.B[n]; R[n] = b.getWorldQuaternion(new Q()); p0[n] = b.getWorldPosition(new V3()); up[n] = p < 0 ? null : D.bones[p][0]; this.q0[n] = new Q().fromArray(q); this.D[n] = new Q(); this.P[n] = new V3(); });
    const o = p0.Hips.clone(); for (const n in p0) p0[n].sub(o).multiplyScalar(S); this.root.scale.setScalar(S); this.root.position.copy(o).multiplyScalar(-S);
    this.mouth = new V3(...(D.mouth || [-.004, 1.602, .102])).sub(o).multiplyScalar(S); this.t = Array.from({ length: 10 }, () => new V3()); this.tq = Array.from({ length: 4 }, () => new Q()); this.tm = new THREE.Matrix4();
    this.bq = { Left: new Q(), Right: new Q() };   // плечи поднимаются со вдохом
    this.H = {}; for (const [k, s] of [['Left', 1], ['Right', -1]]) {   // оси кисти: z вдоль пальцев, y к большому пальцу, ладонь смотрит в −s·x
      const f = p0[k + 'HandMiddle1'].clone().sub(p0[k + 'Hand']).normalize().add(new V3(0, 1, 0).applyQuaternion(R[k + 'HandMiddle1'])).normalize(), pl = new V3(0, 0, 1).applyQuaternion(R[k + 'HandMiddle1']); pl.addScaledVector(f, -pl.dot(f)).normalize(); const x = pl.multiplyScalar(-s), y = f.clone().cross(x);
      this.H[k] = { s, inv: new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, f)).invert(), arm: this.lim(k + 'Arm', k + 'ForeArm', k + 'Hand', 1), leg: this.lim(k + 'UpLeg', k + 'Leg', k + 'Foot', -1) };
    }
  }
  lim(a, b, c, z) { const p = this.p0, u = p[b].clone().sub(p[a]), f = p[c].clone().sub(p[b]), l = [u.length(), f.length()]; u.normalize(); f.normalize(); const w = new THREE.Vector3(0, 0, z), h = u.clone().cross(w).normalize(), h2 = f.clone().cross(w).normalize(); return { a, b, c, l, qa: this.frame(u, h, new THREE.Quaternion()).invert(), qb: this.frame(f, h2, new THREE.Quaternion()).invert() }; }
  frame(u, h, q) {
    const basis = this.basis || (this.basis = new THREE.Matrix4());
    const axis = this.axis || (this.axis = new THREE.Vector3());
    return q.setFromRotationMatrix(basis.makeBasis(u,h,axis.crossVectors(u,h)));
  }
  put(n, q) {                             // поворот кости n: q в осях фигуры
    const u = this.up[n], t = this.tq; this.D[n].copy(q); if (u) { this.P[n].copy(this.p0[n]).sub(this.p0[u]).applyQuaternion(this.D[u]).add(this.P[u]); t[0].copy(this.D[u]).multiply(this.R[u]).invert(); } else { this.P[n].copy(this.p0[n]); t[0].identity(); }
    this.B[n].quaternion.copy(t[0]).multiply(q).multiply(this.R[n]);
  }
  breathe(b, l = 0, r = 0) { const Z = this.ax || (this.ax = new THREE.Vector3(0, 0, 1)); this.bq.Left.setFromAxisAngle(Z, .030 * b + l); this.bq.Right.setFromAxisAngle(Z, -.030 * b + r); }
  trunk(tq, hq) {                         // корпус гнётся по всей спине, голова поворачивается вместе с шеей
    const I = this.tq[1], q = this.tq[2]; I.identity(); [['Hips', .25], ['Spine', .5], ['Spine1', .75], ['Spine2', 1]].forEach(([n, k]) => this.put(n, q.copy(I).slerp(tq, k))); for (const k of ['Left', 'Right']) this.put(k + 'Shoulder', q.copy(tq).multiply(this.bq[k]));
    const h = this.tq[3].copy(tq).multiply(hq); this.put('Neck', q.copy(tq).slerp(h, .45)); this.put('Head', h);
  }
  lift(k, A, J) {                         // рука поднята высоко: около трети подъёма берёт ключица, иначе плечо проваливается
    const v = this.t[3], u = this.t[4], T = this.D.Spine2, q = this.tq[1]; v.copy(J).sub(A).normalize().applyQuaternion(q.copy(T).invert()); u.copy(this.p0[k + 'ForeArm']).sub(this.p0[k + 'Arm']).normalize(); const a = u.angleTo(v), w = Math.min(.5, .3 * a) * smooth(.65, 1.0, a);
    if (w > 0) this.put(k + 'Shoulder', q.setFromAxisAngle(u.cross(v).normalize(), w).premultiply(T).multiply(this.bq[k])); this.w0 = this.w0 || {}; this.w0[k] = w;
  }
  joint(v, n) { const u = this.up[n]; return v.copy(this.p0[n]).sub(this.p0[u]).applyQuaternion(this.D[u]).add(this.P[u]); }
  face(v, x, y, z) { return v.set(x, y, z).add(this.mouth).sub(this.p0.Head).applyQuaternion(this.D.Head).add(this.P.Head); }   // точка относительно рта
  limb(L, A, J, B) {
    const t = this.t, u = t[0].copy(J).sub(A).normalize(), f = t[1].copy(B).sub(J).normalize(), h = t[2].crossVectors(u, f).normalize(); this.put(L.a, this.frame(u, h, this.tq[1]).multiply(L.qa)); this.put(L.b, this.frame(f, h, this.tq[1]).multiply(L.qb)); return f;
  }
  hand(k, A, J, W, q, dt) {                   // рука: плечо A, локоть J, запястье W, кисть повёрнута на q; половину поворота кисти берёт предплечье
    const H = this.H[k], f = this.limb(H.arm, A, J, W), D = this.tq[1].copy(q).multiply(H.inv), r = this.tq[2].copy(this.D[H.arm.b]).invert().premultiply(D); const d = r.x * f.x + r.y * f.y + r.z * f.z; let a = 2 * Math.atan2(d, r.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI;
    // Углы +π и −π обозначают один разворот кисти, но разные
    // повороты предплечья. Не перебрасываем его за один кадр.
    const twist = clamp(a*.55,-1.47,1.47);
    H.twist = H.twist == null ? twist : H.twist + 4.7*dt*Math.tanh((twist-H.twist)/(.18+4.7*dt));
    this.put(H.arm.b,this.tq[2].setFromAxisAngle(f,H.twist).multiply(this.D[H.arm.b]));
    this.put(k+'Hand',D);
  }
  curl(k, c) {                            // пальцы гнутся только к ладони: указательный, средний, безымянный, мизинец, большой
    const q = this.tq[1], X = this.X || (this.X = new THREE.Vector3(1, 0, 0)); ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].forEach((n, i) => { for (let j = 1; j < 4; j++) { const b = k + 'Hand' + n + j, a = Math.max(0, c[i]) * (i === 4 && j === 1 ? .4 : 1); this.B[b].quaternion.copy(this.q0[b]).multiply(q.setFromAxisAngle(X, a)); } });
  }
  tip(v, k, n) { const b = this.B[k + 'Hand' + n]; b.parent.updateWorldMatrix(true, false); b.updateMatrix(); v.setFromMatrixPosition(b.matrix).applyMatrix4(b.parent.matrixWorld); return v; }
}

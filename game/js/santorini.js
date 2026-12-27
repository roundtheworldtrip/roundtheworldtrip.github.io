// Санторини: белый город на краю кальдеры, синие купола, мельницы, старый причал и лестница к нему.
// Рельеф острова считает world.js (sant), здесь только то, что на нём построено.
'use strict';
class Santorini {
  constructor(land) {
    this.land = land; this.g = new THREE.Group(); land.scene.add(this.g); this.taken = []; this.mills = []; this.boats = [];
    this.mat = this.paint(); this.churches(); this.houses(); this.windmills(); this.stairs(); this.port(); this.green();
  }
  // точка на обрыве: s метров вдоль него, высота y. Возвращает место, где склон достигает этой высоты
  at(s, y) { let a = -1, p; for (let d = 0; d < 64; d += .5) { p = santPos(s, d); if (bed(...p) >= y) { a = d; break; } } return a < 0 ? null : { x: p[0], z: p[1], d: a, ry: this.face(...p) }; }
  face(x, z) { return Math.atan2(SANT.x - x, SANT.z - z); }
  rim(s) { let b = -9, o = null; for (let d = 14; d < 74; d += 1) { const p = santPos(s, d), h = bed(...p); if (h > b) { b = h; o = { x: p[0], z: p[1], d, y: h, ry: this.face(...p) }; } } return o; }
  paint() {                               // стены: 8 клеток, в них окна и двери. Вторая картинка: где окна светятся вечером
    const cells = (c, w, h, lit) => {
      const S = w / 4, r = rng(5); c.fillStyle = lit ? '#000' : '#ece8df'; c.fillRect(0, 0, w, h);
      if (!lit) for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${r() < .5 ? '190,180,160' : '255,255,255'},.10)`; c.fillRect(r() * w, r() * h, 4 + r() * 26, 2 + r() * 8); }
      const win = (n, x, y, W, H, col, arch) => { const X = (n % 4 + x) * S, Y = ((n >> 2) + y) * S, a = W * S, b = H * S, sh = k => { c.beginPath(); if (arch) { c.moveTo(X - k, Y + b); c.lineTo(X - k, Y + a / 2); c.arc(X + a / 2, Y + a / 2, a / 2 + k, Math.PI, 0); c.lineTo(X + a + k, Y + b); } else c.rect(X - k, Y - k, a + 2 * k, b + 2 * k); c.fill(); }; if (lit) { if (r() < .8) { c.fillStyle = '#fff'; sh(0); } return; } c.fillStyle = '#d9d3c6'; sh(5); c.fillStyle = col; sh(0); c.fillStyle = 'rgba(8,16,28,.62)'; if (H < .4) { c.fillRect(X + 4, Y + 4, a / 2 - 6, b - 8); c.fillRect(X + a / 2 + 2, Y + 4, a / 2 - 6, b - 8); } };
      const B = '#1f5da8', T = '#2f7f9e', W = '#6b4a30';
      win(1, .40, .42, .20, .58, B); win(1, .10, .40, .18, .26, B); win(1, .72, .40, .18, .26, B);
      win(2, .36, .30, .28, .70, B, 1); win(2, .10, .46, .14, .22, B); win(2, .76, .46, .14, .22, B);
      win(3, .14, .10, .16, .20, T); win(3, .42, .10, .16, .20, T); win(3, .70, .10, .16, .20, T); win(3, .14, .60, .17, .40, T); win(3, .44, .62, .16, .20, T); win(3, .72, .62, .16, .20, T);
      win(4, .42, .42, .17, .24, B); win(5, .10, .34, .34, .66, W, 1); win(5, .56, .34, .34, .66, W, 1); win(6, .18, .42, .20, .58, W); win(6, .58, .42, .22, .28, B);
    };
    const t = canvasTex(1024, 512, (c, w, h) => cells(c, w, h, false)), e = canvasTex(1024, 512, (c, w, h) => cells(c, w, h, true));
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: e, emissive: 0xff9a3c, emissiveIntensity: 0, vertexColors: true, roughness: .93, envMapIntensity: .85 });
  }
  uv(g, f) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const n = f(i >> 2), x = clamp(u.getX(i), 0, 1) * .94 + .03, y = clamp(u.getY(i), 0, 1); u.setXY(i, (n % 4 + x) / 4, 1 - ((n >> 2) + (1 - y) * .985 + .008) / 2); } return g; }
  col(g, c, lo) { const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position, a = new Float32Array(p.count * 3), q = new THREE.Color(c); o.computeBoundingBox(); const y0 = o.boundingBox.min.y, H = Math.max(.01, o.boundingBox.max.y - y0); for (let i = 0; i < p.count; i++) { const k = lerp(lo == null ? 1 : lo, 1, smooth(0, .7, (p.getY(i) - y0) / H)); a.set([q.r * k, q.g * k, q.b * k], i * 3); } o.setAttribute('color', new THREE.BufferAttribute(a, 3)); return o; }
  box(w, h, d, x, y, z, front, side, lo, c) { return this.col(this.uv(new THREE.BoxGeometry(w, h, d).translate(x, y, z), f => f === 4 ? front || 0 : f < 2 ? side || 0 : 0), c || 0xffffff, lo == null ? .8 : lo); }
  plain(g, c, lo) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, .12, .75); return this.col(g, c, lo); }
  put(geo, list, mat) {
    if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat || this.mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((e, i) => { o.position.set(e.x, e.y, e.z); o.rotation.set(0, e.ry, 0); o.scale.set((e.s || 1) * (e.sx || 1), e.s || 1, e.s || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(e.c || 0xffffff)); }); m.computeBoundingSphere(); this.g.add(m); return m;
  }
  free(x, y, z, r) { return !this.taken.some(t => Math.hypot(t.x - x, (t.y - y) * 1.1, t.z - z) < t.r + r); }
  churches() {
    const B = 0x1d5fb4, gable = () => { const s = new THREE.Shape(); s.moveTo(-2, 0); s.lineTo(2, 0); s.lineTo(2, 2.3); s.lineTo(1.05, 2.5); s.lineTo(1.05, 3.6); s.absarc(0, 3.6, 1.05, 0, Math.PI, false); s.lineTo(-1.05, 2.5); s.lineTo(-2, 2.3); for (const [x, y, r] of [[-.95, .5, .5], [.95, .5, .5], [0, 2.6, .45]]) { const h = new THREE.Path(); h.moveTo(x - r, y); h.lineTo(x - r, y + .8); h.absarc(x, y + .8, r, Math.PI, 0, true); h.lineTo(x + r, y); s.holes.push(h); } return new THREE.ExtrudeGeometry(s, { depth: .7, bevelEnabled: false, curveSegments: 10 }); };
    const cross = (y, z) => [this.plain(new THREE.BoxGeometry(.16, 1.3, .16).translate(0, y, z), 0xffffff), this.plain(new THREE.BoxGeometry(.8, .16, .16).translate(0, y + .22, z), 0xffffff)];
    const bell = (x, y, z) => this.plain(new THREE.CylinderGeometry(.13, .30, .5, 10).translate(x, y, z), 0x7a5a2a);
    const one = THREE.mergeGeometries([this.box(7.6, 7.5, 10, 0, 1.75, -5, 2, 4), this.box(8, .4, 10.4, 0, 5.6, -5), this.box(9.5, 3, 3, 0, -1.5, 1.4), this.plain(new THREE.CylinderGeometry(3.1, 3.2, 2.7, 24).translate(0, 7, -4.2), 0xffffff, .8), this.plain(new THREE.CylinderGeometry(3.4, 3.4, .3, 24).translate(0, 8.4, -4.2), 0xffffff), this.plain(new THREE.SphereGeometry(3.25, 28, 14, 0, 7, 0, 1.571).scale(1, 1.06, 1).translate(0, 8.5, -4.2), B, .62), ...cross(12.6, -4.2), this.plain(gable().translate(5.2, 3.6, -1.2), 0xffffff, .9), this.box(4, 5, 1.6, 5.2, 1.2, -1), bell(4.25, 4.6, -.85), bell(6.15, 4.6, -.85), bell(5.2, 6.7, -.85)]);
    // большой собор: купол выше и колокольня рядом
    const two = THREE.mergeGeometries([this.box(11, 9, 13, 0, 2.5, -6.5, 5, 4), this.box(11.5, .45, 13.5, 0, 7.1, -6.5), this.box(14, 3, 4, 0, -1.5, 1.8), this.plain(new THREE.CylinderGeometry(3.7, 3.8, 2.8, 28).translate(0, 8.6, -7), 0xffffff, .86), this.plain(new THREE.CylinderGeometry(4, 4, .3, 28).translate(0, 10.1, -7), 0xffffff), this.plain(new THREE.SphereGeometry(3.8, 32, 14, 0, 7, 0, 1.571).scale(1, 1.08, 1).translate(0, 10.2, -7), B, .62), ...cross(14.9, -7), this.box(3.2, 12.5, 3.2, 7.2, 4.2, -2.2, 4, 4), this.box(3.7, .35, 3.7, 7.2, 10.5, -2.2), this.box(.6, 2, .6, 6, 11.6, -1), this.box(.6, 2, .6, 8.4, 11.6, -1), this.box(.6, 2, .6, 6, 11.6, -3.4), this.box(.6, 2, .6, 8.4, 11.6, -3.4), this.box(3.5, .3, 3.5, 7.2, 12.7, -2.2), this.plain(new THREE.SphereGeometry(1.55, 18, 9, 0, 7, 0, 1.571).translate(7.2, 12.8, -2.2), B, .7), bell(7.2, 11.6, -2.2)]);
    const A = [], C = []; for (const [s, y, k, big] of [[-6, 73, 1.15, 1], [-104, 72, 1.15], [-76, 62, 1.1], [-52, 78, 1.15], [-34, 58, 1], [30, 66, 1.1], [52, 79, 1.2], [84, 62, 1.05], [104, 76, 1.1], [-126, 79, 1], [16, 80, 1]]) { const p = this.at(s, y); if (!p) continue; (big ? C : A).push({ x: p.x, y: y + .2, z: p.z, ry: p.ry, s: k }); const q = santPos(s, p.d + 5); this.taken.push({ x: q[0], y, z: q[1], r: big ? 7.5 : 4.6 }, { x: p.x, y: y + 2, z: p.z, r: big ? 7 : 4 }); }
    this.put(one, A); this.put(two, C);
  }
  houses() {
    const r = rng(2024), K = [[], [], [], [], []], terr = (w, d) => [this.box(w, 3.4, d, 0, -1.7, d / 2 - .2, 0, 0, .7), this.box(w, .75, .22, 0, .37, d - .3), this.box(.22, .75, d, -w / 2 + .11, .37, d / 2 - .2)];
    const vault = (w, h, d, f) => THREE.mergeGeometries([this.box(w, h + 2.5, d, 0, h / 2 - 1.25, -d / 2, f, 4), this.plain(new THREE.CylinderGeometry(w / 2, w / 2, d, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, .72, 1).translate(0, h, -d / 2), 0xffffff, .92), ...terr(w, 2)]);
    const flat = (w, h, d, f, x) => THREE.mergeGeometries([this.box(w, h + 2.5, d, 0, h / 2 - 1.25, -d / 2, 0, 4), this.box(w - .02, h, .1, 0, h / 2, .03, f, 0, 1), this.box(w + .24, .42, .26, 0, h + .16, 0), this.box(.26, .42, d, -w / 2, h + .16, -d / 2), this.box(.26, .42, d, w / 2, h + .16, -d / 2), ...(x || []), ...terr(w, 2.3)]);
    const G = [flat(6.6, 3.3, 6.5, 1), vault(4.8, 2.5, 7, 2), flat(7.4, 5.9, 7, 3, [this.box(1, 1.1, 1, 2.2, 6.5, -4)]), flat(8.6, 3.4, 6.5, 5, [this.box(3.6, 2.5, 3.4, -1.8, 4.6, -4, 4, 4)]), flat(5.6, 3.1, 6, 6)];
    const W = [6.6, 4.8, 7.4, 8.6, 5.6], tone = [0xffffff, 0xf4f4f6, 0xffffff, 0xf3eee2, 0xe9e6df, 0xffffff, 0xe6e8ec, 0xf2d3b2, 0xffffff, 0xefc4a8];
    for (let y = 81; y > 42; y -= 3.7) for (let s = SANT.v0 - 12 + r() * 6; s < SANT.v1 + 16;) {
      const n = Math.floor(r() * 4.99), w = W[n], S = .92 + r() * .16, v = santVil(s), low = smooth(43, 62, y + 9 * fbm(s * .045, 4, 2)); s += w * S / 2 + .15;
      if (r() < Math.min(v * 1.2, .98) * lerp(.05, .97, low)) { const h = y + (r() - .5) * 1.3, p = this.at(s, h); if (p && this.free(p.x, h + 1, p.z, 2.6) && p.d > 14) K[n].push({ x: p.x, y: h + .1, z: p.z, ry: p.ry + (r() - .5) * .22, s: S, c: tone[Math.floor(r() * tone.length)] }); }
      s += w * S / 2 + .15 + (r() < .12 ? 3 : 0);
    }
    for (let s = SANT.v0 + 16; s < SANT.v1 + 10; s += 7 + r() * 4) for (const b of [2, 13]) { const e = this.rim(s), q = santPos(s, e.d + b), h = bed(...q), n = Math.floor(r() * 4.99); if (r() < .85 && this.free(q[0], h + 1, q[1], 3)) K[n].push({ x: q[0], y: h - .1, z: q[1], ry: this.face(...q) + (r() - .5) * .3, s: 1, c: tone[Math.floor(r() * 6)] }); }
    this.n = K.reduce((a, k) => a + k.length, 0); this.K = K; G.forEach((g, i) => this.put(g, K[i]));
  }
  windmills() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a5138, roughness: .9 }), cloth = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: .9, side: THREE.DoubleSide });
    const body = THREE.mergeGeometries([this.plain(new THREE.CylinderGeometry(2.5, 3.1, 9, 26).translate(0, 3.2, 0), 0xffffff, .8), this.plain(new THREE.ConeGeometry(3.05, 2.9, 26).translate(0, 9.1, 0), 0x8a7452, .6), this.box(1.1, 2.1, .3, 0, 1, 2.85, 0, 0, 1, 0x1f5da8), this.box(.7, .8, .3, 0, 5.4, 2.6, 0, 0, 1, 0x1f5da8)]);
    const pole = [new THREE.CylinderGeometry(.13, .13, 2.6, 8).rotateX(Math.PI / 2)], sail = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pole.push(new THREE.CylinderGeometry(.045, .06, 4.6, 6).translate(0, 2.3, .7).rotateZ(a)); const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.3, .72, 0, 4.4, .72, 1.25, 3.7, .95], 3)); s.computeVertexNormals(); sail.push(s.rotateZ(a)); } pole.push(new THREE.TorusGeometry(4.45, .03, 5, 40).translate(0, 0, .7));
    const pg = THREE.mergeGeometries(pole), sg = THREE.mergeGeometries(sail);
    for (const s of [-137, -151, -164]) { const e = this.rim(s), g = new THREE.Group(); g.position.set(e.x, e.y - .6, e.z); g.rotation.y = e.ry; g.add(new THREE.Mesh(body, this.mat)); const f = new THREE.Group(); f.position.set(0, 7.3, 2.9); f.add(new THREE.Mesh(pg, wood), new THREE.Mesh(sg, cloth)); g.add(f); this.g.add(g); this.mills.push(f); }
  }
  stairs() {                              // зигзаг от причала к городу
    const P = [], N = 8, top = 47, y0 = 1.8; for (let k = 0; k < N; k++) for (let i = 0; i < 14; i++) { const u = i / 13, s = SANT.port + (k % 2 ? 1 : -1) * lerp(-15, 15, u), y = lerp(y0, top, (k + smooth(0, 1, u) * .1 + u * .9) / N), p = this.at(s, y); if (p) P.push([s, p.d, y]); }
    const v = [], c = [], I = [], col = [[.52, .46, .38], [.55, .49, .41], [.88, .86, .81], [.88, .86, .81], [.42, .35, .28], [.25, .20, .16]]; P.forEach(([s, d, y], n) => { [[d + 1.4, y + .3], [d - 1.3, y + .3], [d - 1.3, y + .95], [d - 1.55, y + .95], [d - 1.6, y + .25], [d - 1.8, y - 2.2]].forEach(([a, b], j) => { const q = santPos(s, a); v.push(q[0], b, q[1]); c.push(...col[j]); }); if (n) for (let j = 0; j < 5; j++) { const a = (n - 1) * 6 + j, b = n * 6 + j; I.push(a, b, a + 1, b, b + 1, a + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(I); const flat = g.toNonIndexed(); flat.computeVertexNormals(); this.g.add(new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide })));
  }
  port() {
    const p = santPos(SANT.port, -3.5), g = new THREE.Group(); g.position.set(p[0], 0, p[1]); g.rotation.y = this.face(...p); this.g.add(g); const stone = 0xb9ab92, M = [this.box(46, 5, 13, 0, -.7, 0, 0, 0, .55, stone), this.box(46, .3, .7, 0, 1.9, 6.2, 0, 0, 1, 0xe9e2d2)];
    [[-17, 7, 4.2, 5, 0xfff6e4], [-9.5, 6, 3.4, 5, 0xf0c9a6], [-2.5, 6.4, 5.4, 3, 0xffffff], [5, 7, 3.6, 1, 0xf6e3b5], [13, 7.5, 4.4, 5, 0xffffff]].forEach(([x, w, h, f, c]) => M.push(this.box(w, h, 7, x, 1.8 + h / 2, -4, f, 4, .85, c), this.box(w + .3, .35, 7.3, x, 1.8 + h, -4))); for (const x of [-20, -7, 8, 20]) M.push(this.plain(new THREE.CylinderGeometry(.16, .22, .7, 10).translate(x, 2.2, 5.4), 0x2b2f33));
    g.add(new THREE.Mesh(THREE.mergeGeometries(M), this.mat));
    const hull = c => { const h = new THREE.SphereGeometry(1, 22, 10, 0, 7, 1.571, 1.571), q = h.attributes.position; for (let i = 0; i < q.count; i++) { const z = q.getZ(i), y = q.getY(i); q.setXYZ(i, q.getX(i) * 1.15 * (1 - .25 * z * z), y * .85 + .55 + .45 * z * z * (1 + y), z * 3.4); } h.computeVertexNormals(); return this.plain(h, c); };
    [[-13, 0xffffff, .12], [-3, 0x2a6fb5, -.1], [7, 0xffffff, .05], [17, 0xc23b2a, -.14]].forEach(([x, c, a]) => { const q = santPos(SANT.port - x, -15), b = new THREE.Group(); b.add(new THREE.Mesh(THREE.mergeGeometries([hull(c), this.box(1.9, .12, 5, 0, .62, 0, 0, 0, 1, 0x9a7048), this.box(1.3, 1.3, 1.5, 0, 1.25, -.7, 0, 0, .9), this.box(1.6, .1, 1.9, 0, 1.95, -.7, 0, 0, 1, 0x1f5da8), this.plain(new THREE.CylinderGeometry(.04, .05, 2.6, 6).translate(0, 2, 1.1), 0x8a6a45)]), this.boatMat || (this.boatMat = Object.assign(this.mat.clone(), { side: THREE.DoubleSide })))); b.rotation.y = this.face(...q) + a; this.g.add(b); this.boats.push({ g: b, x: q[0], z: q[1], ry: b.rotation.y }); });
  }
  green() {                               // бугенвиллея у стен и редкие кипарисы
    const r = rng(8), L = [], all = this.K.flat(), bush = this.land.blob(1, .8, 4, 2); for (let i = 0; i < 70; i++) { const h = all[Math.floor(r() * all.length)], x = (r() < .5 ? -1 : 1) * 2.6, z = 1.1; L.push({ x: h.x + Math.cos(h.ry) * x + Math.sin(h.ry) * z, y: h.y + .7, z: h.z - Math.sin(h.ry) * x + Math.cos(h.ry) * z, ry: r() * 6, s: .55 + r() * .6, c: r() < .62 ? 0xd0247c : 0x3f6a2a }); }
    this.put(this.land.tint(bush, 0x8a8a8a, 0xffffff), L, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }));
  }
  evening(v) { this.mat.emissiveIntensity = v; }
  update(t) {
    this.mills.forEach((m, i) => { m.rotation.z = -t * .55 + i; });
    for (const b of this.boats) { const h = waveH(b.x, b.z, t); b.g.position.set(b.x, h - .12, b.z); b.g.rotation.set(.03 * Math.sin(t * 1.1 + b.x), b.ry, .05 * Math.sin(t * 1.5 + b.z)); }
  }
}

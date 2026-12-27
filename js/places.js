// Узнаваемые места: храмы по всему пути и центр Твери (кинотеатр «Звезда», мосты, гранитная набережная, памятник Никитину).
// Строим из простых тел на настоящих местах и по настоящим контурам, вид упрощён.
'use strict';
const srgb = c => c.map(v => { v /= 255; return v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
const ONION = [[.90, 0], [1.10, .22], [1.18, .48], [1.08, .82], [.76, 1.18], [.38, 1.52], [.13, 1.84], [.03, 2.2]];
const TVER = { lon: 35.9066, lat: 56.8635, kx: 111319.49 * Math.cos(56.8635 * Math.PI / 180), ky: 111319.49 };

// Сборщик тел: копит треугольники в одну сетку. g — подсветка вечером (0…1).
class Kit {
  constructor(frame) { this.f = frame; this.P = []; this.N = []; this.C = []; this.G = []; this.base(0, 0, 0); }
  // начало в осях сцены, ax — направление местной оси x
  base(x, z, a, y = 0) { this.o = [x, y, z]; this.c = Math.cos(a); this.s = Math.sin(a); return this; }
  // то же в метрах на восток и юг от «Звезды», a — угол от востока к югу
  tver(e, s, a = 0, y = 0) { const F = this.f, q = (u, v) => F.xz(TVER.lon + u / TVER.kx, TVER.lat - v / TVER.ky), p = q(e, s), d = q(e + Math.cos(a) * 10, s + Math.sin(a) * 10); return this.base(p[0], p[1], Math.atan2(d[1] - p[1], d[0] - p[0]), y); }
  v(x, y, z) { return [this.o[0] + x * this.c - z * this.s, this.o[1] + y, this.o[2] + x * this.s + z * this.c]; }
  n(x, y, z) { return [x * this.c - z * this.s, y, x * this.s + z * this.c]; }
  tri(a, b, c, n, col, g = 0) { for (const p of [a, b, c]) this.P.push(...this.v(...p)); const k = Array.isArray(n[0]) ? n : [n, n, n]; for (const q of k) { this.N.push(...this.n(...q)); this.C.push(...col); } for (const p of [a, b, c]) this.G.push(this.fade ? g * lerp(1.15, .42, smooth(0, this.fade, p[1])) : g); }
  quad(a, b, c, d, n, col, g) { this.tri(a, b, c, n, col, g); this.tri(a, c, d, n, col, g); }
  box(x, y, z, sx, sy, sz, col, g) {       // x, z — середина, y — низ
    const a = x - sx / 2, b = x + sx / 2, c = z - sz / 2, d = z + sz / 2, t = y + sy;
    this.quad([a, y, c], [a, t, c], [b, t, c], [b, y, c], [0, 0, -1], col, g); this.quad([a, y, d], [b, y, d], [b, t, d], [a, t, d], [0, 0, 1], col, g);
    this.quad([a, y, c], [a, y, d], [a, t, d], [a, t, c], [-1, 0, 0], col, g); this.quad([b, y, c], [b, t, c], [b, t, d], [b, y, d], [1, 0, 0], col, g); this.quad([a, t, c], [a, t, d], [b, t, d], [b, t, c], [0, 1, 0], col, g);
  }
  beam(a, b, w, col, g) {                  // брус между двумя точками
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u = d.map(v => v / l), r = Math.abs(u[1]) > .95 ? [1, 0, 0] : [0, 1, 0], x = [u[1] * r[2] - u[2] * r[1], u[2] * r[0] - u[0] * r[2], u[0] * r[1] - u[1] * r[0]], m = Math.hypot(...x), X = x.map(v => v / m), Y = [X[1] * u[2] - X[2] * u[1], X[2] * u[0] - X[0] * u[2], X[0] * u[1] - X[1] * u[0]], h = w / 2;
    const q = (p, i, j) => p.map((v, k) => v + X[k] * h * i + Y[k] * h * j);
    for (const [i, j, e, f, n] of [[1, -1, 1, 1, X], [1, 1, -1, 1, Y], [-1, 1, -1, -1, X.map(v => -v)], [-1, -1, 1, -1, Y.map(v => -v)]]) this.quad(q(a, i, j), q(b, i, j), q(b, e, f), q(a, e, f), n, col, g);
  }
  lathe(x, y, z, prof, n, col, g) {        // тело вращения: [радиус, высота]
    for (let i = 0; i < prof.length - 1; i++) { const [r0, h0] = prof[i], [r1, h1] = prof[i + 1], l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, ny = (r0 - r1) / l; for (let k = 0; k < n; k++) { const a = k / n * 6.28318, b = (k + 1) / n * 6.28318, p = (r, h, t) => [x + Math.cos(t) * r, y + h, z + Math.sin(t) * r], m = t => [Math.cos(t) * nr, ny, Math.sin(t) * nr]; if (r0 > 0) this.tri(p(r0, h0, a), p(r0, h0, b), p(r1, h1, b), [m(a), m(b), m(b)], col, g); if (r1 > 0) this.tri(p(r0, h0, a), p(r1, h1, b), p(r1, h1, a), [m(a), m(b), m(a)], col, g); } }
  }
  walls(q, y0, y1, col, g) { let S = 0; q.forEach((p, i) => { const w = q[(i + 1) % q.length]; S += p[0] * w[1] - w[0] * p[1]; }); const sg = Math.sign(S); q.forEach((p, i) => { const w = q[(i + 1) % q.length], l = Math.hypot(w[0] - p[0], w[1] - p[1]) || 1, n = [(w[1] - p[1]) / l * sg, 0, -(w[0] - p[0]) / l * sg]; this.quad([p[0], y0, p[1]], [w[0], y0, w[1]], [w[0], y1, w[1]], [p[0], y1, p[1]], n, col, g); }); }
  lid(q, y, col, g) { for (const k of THREE.ShapeUtils.triangulateShape(q.map(p => new THREE.Vector2(p[0], p[1])), [])) this.tri(...k.map(i => [q[i][0], y, q[i][1]]), [0, 1, 0], col, g); }
  mesh() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.G, 1));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide, envMapIntensity: .75 }), lit = { value: 0 };
    m.onBeforeCompile = s => { s.uniforms.uLit = lit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit;varying float vGlow;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor*vec3(1.,.86,.66)*vGlow*uLit;'); };
    const o = new THREE.Mesh(g, m); o.userData.lit = lit; o.frustumCulled = false; return o;
  }
}
const COL = Object.fromEntries(Object.entries({ white: [236, 234, 228], cream: [232, 218, 184], red: [168, 40, 34], brick: [150, 78, 62], granite: [148, 138, 132], granite2: [122, 114, 110], steel: [116, 128, 128], iron: [84, 104, 96], dark: [34, 40, 48], pane: [255, 206, 130], glass: [112, 86, 54], gold: [226, 172, 62], green: [58, 104, 82], blue: [52, 78, 128], grey: [150, 154, 158], bronze: [74, 84, 74], wood: [140, 104, 70], asphalt: [96, 98, 102], snow: [226, 232, 240] }).map(([k, v]) => [k, srgb(v)]));

// ---------- храмы ----------
function creed(tags) { const s = tags.subclass || ''; return /christian/.test(s) ? 'cross' : /muslim/.test(s) ? 'moon' : null; }
function temple(K, q, h0, kind, lon, lat, name = '') {
  let S = 0, cx = 0, cz = 0; q.forEach((p, i) => { const w = q[(i + 1) % q.length]; S += p[0] * w[1] - w[0] * p[1]; cx += p[0] / q.length; cz += p[1] / q.length; }); S = Math.abs(S / 2);
  let L = 0, a = 0; q.forEach((p, i) => { const w = q[(i + 1) % q.length], l = Math.hypot(w[0] - p[0], w[1] - p[1]); if (l > L) { L = l; a = Math.atan2(w[1] - p[1], w[0] - p[0]); } });
  K.base(cx, cz, a, h0); const c = Math.cos(a), s = Math.sin(a), r = q.map(p => [(p[0] - cx) * c + (p[1] - cz) * s, -(p[0] - cx) * s + (p[1] - cz) * c]), big = Math.sqrt(S), u = hash2(Math.round(lon * 2e4) % 9973, Math.round(lat * 4e4) % 9967), east = lon > 27 && lon < 62 && lat > 43.4, greek = lon > 19 && lon < 29.5 && lat > 34 && lat < 41.8;
  const H = clamp(big * .42, 5.5, 17), wall = kind === 'moon' ? COL.cream : east ? (u < .72 ? COL.white : u < .86 ? COL.cream : COL.brick) : greek ? COL.white : COL.cream, roof = K.snow ? COL.snow : greek ? COL.white : COL.green, dome = greek ? COL.blue : u * 7 % 1 < .5 ? COL.gold : u * 13 % 1 < .5 ? COL.green : COL.blue, x0 = Math.min(...r.map(p => p[0])), x1 = Math.max(...r.map(p => p[0]));
  if (/олокольн/.test(name)) { tower(K, 0, 0, 0, 7.5, 42, wall, COL.gold); return; }
  K.walls(r, -1, H, wall, .5); K.lid(r, H, roof, .1); K.walls(r.map(p => [p[0] * 1.035, p[1] * 1.035]), H - .5, H + .25, COL.white, .5); K.lid(r.map(p => [p[0] * 1.035, p[1] * 1.035]), H + .25, roof, .1);
  r.forEach((p, i) => { const w = r[(i + 1) % r.length], l = Math.hypot(w[0] - p[0], w[1] - p[1]); if (l < 4) return; const dx = (w[0] - p[0]) / l, dz = (w[1] - p[1]) / l, k = Math.floor(l / 4.2); for (const sg of [-1, 1]) for (let j = 0; j < k; j++) { const t = (j + .5) * l / k, X = p[0] + dx * t + dz * .06 * sg, Z = p[1] + dz * t - dx * .06 * sg; K.quad([X - dx * .5, H * .3, Z - dz * .5], [X + dx * .5, H * .3, Z + dz * .5], [X + dx * .5, H * .72, Z + dz * .5], [X - dx * .5, H * .72, Z - dz * .5], [dz * sg, 0, -dx * sg], COL.dark, 0); } });
  if (kind === 'moon') { const R = clamp(big * .3, 3, 14); K.lathe(0, H, 0, [[R * 1.04, 0], [R, R * .25], ...[.2, .45, .7, .95, 1.2, 1.4, 1.56].map(t => [R * Math.cos(t), R * .25 + R * .9 * Math.sin(t)])], 20, K.snow ? COL.snow : COL.grey, .4); for (const m of big > 26 ? [-1, 1] : [1]) K.lathe(m * (x1 - 1), 0, r[0][1] > 0 ? 2 : -2, [[1.3, 0], [1.15, H + 14], [1.9, H + 15], [1.9, H + 16], [.95, H + 16.2], [.9, H + 21], [1.2, H + 21.2], [.05, H + 27]], 12, wall, .7); return; }
  const cup = (x, z, R, y) => { const d = R * 1.9; K.lathe(x, y, z, [[R, 0], [R, d], [R * 1.08, d + .15]], 14, wall, .6); for (let k = 0; k < 8; k++) { const t = k / 8 * 6.283; K.box(x + Math.cos(t) * R, y + d * .25, z + Math.sin(t) * R, R * .22, d * .55, R * .22, COL.dark, 0); } K.lathe(x, y + d + .15, z, ONION.map(p => [p[0] * R, p[1] * R]), 16, dome, .5); const t = y + d + R * 2.3; K.beam([x, t, z], [x, t + R * 1.1 + .6, z], .16, COL.gold, .6); K.beam([x, t + R * .7 + .3, z - R * .35 - .2], [x, t + R * .7 + .3, z + R * .35 + .2], .14, COL.gold, .6); };
  if (east || greek) { const R = clamp(big * .115, 1.2, 4.2), m = (x0 + x1) / 2 + (x1 - x0) * .08; cup(m, 0, R, H); if (S > 380) for (const i of [-1, 1]) for (const j of [-1, 1]) cup(m + i * big * .26, j * big * .22, R * .58, H); if (S > 170 && !/обор/.test(name)) tower(K, x0 + 3, 0, 0, clamp(big * .24, 3.6, 7), H + clamp(big * .55, 7, 20), wall, dome); }
  else { const w = clamp(big * .24, 4, 8); K.box(x0 + w / 2, 0, 0, w, H + w * 2.2, w, wall, .5); const y = H + w * 2.2, k = w / 2 + .3; for (const [i, j, n] of [[1, 0, [1, .4, 0]], [0, 1, [0, .4, 1]], [-1, 0, [-1, .4, 0]], [0, -1, [0, .4, -1]]]) K.tri([x0 + w / 2 + (i || 1) * k, y, (j || 1) * k], [x0 + w / 2 + (i || -1) * k, y, (j || -1) * k], [x0 + w / 2, y + w * 1.8, 0], n, COL.grey, .3); }
}
function tower(K, x, y, z, w, h, wall, dome) {   // колокольня ярусами
  let b = y; for (const [k, t] of [[1, .42], [.86, .27], [.7, .2]]) { const W = w * k, T = h * t; K.box(x, b, z, W, T, W, wall, .7); K.box(x, b + T - .35, z, W * 1.1, .5, W * 1.1, COL.white, .7); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) K.box(x + i * W * .5, b + T * .3, z + j * W * .5, i ? .1 : W * .34, T * .5, j ? .1 : W * .34, COL.dark, 0); b += T; }
  const R = w * .3; K.lathe(x, b, z, [[R, 0], [R, R]], 12, wall, .7); K.lathe(x, b + R, z, ONION.map(p => [p[0] * R, p[1] * R * 1.15]), 14, dome, .8); K.beam([x, b + R * 3.4, z], [x, b + R * 4.6 + 1, z], .2, COL.gold, .8); K.beam([x, b + R * 4.2, z - R * .5], [x, b + R * 4.2, z + R * .5], .16, COL.gold, .8);
}

// ---------- центр Твери ----------
const TV = {
  near: (F, r = 3200) => { const p = F.xz(TVER.lon, TVER.lat); return Math.hypot(p[0], p[1]) < r; },
  star: [[-33, 178], [-25, 147], [-27, 143], [-26, 138], [-22, 136], [-18, 137], [-14, 142], [5, 148], [9, 145], [13, 146], [16, 150], [14, 156], [10, 157], [2, 188]],
  // точки домов, которые рисуем сами вместо обычных
  own: [[-9, 160]],
  bridges: [{ a: [-444, -44], b: [-402, -299] }, { a: [195, 221], b: [274, -100] }],
  quay: (e, s) => e > -470 && e < 940 && s > -80 + Math.max(0, e) * .12,          // правый берег от Староволжского моста вниз
};
function tverGeo(F, x, z) { const l = F.ll(x, z); return [(l[0] - TVER.lon) * TVER.kx, -(l[1] - TVER.lat) * TVER.ky]; }
function tverCentre(sh, K, lamps) {
  const F = sh.f, at = (e, s) => F.xz(TVER.lon + e / TVER.kx, TVER.lat - s / TVER.ky), h = (e, s) => Math.max(.5, sh.h(...at(e, s)));
  { // «Звезда»: две круглые башни, между ними глубокий вход с колоннами, красное с белым
    const y = h(-6, 143), q = TV.star; K.fade = 20; K.tver(0, 0, 0, y); K.walls(q, -2, 14.6, COL.cream, .55); K.lid(q, 14.6, K.snow ? COL.snow : COL.grey, 0); K.walls(q.map(p => [(p[0] + 9) * 1.02 - 9, (p[1] - 161) * 1.02 + 161]), 13.6, 15.1, COL.white, .8);
    for (const b of [4.4, 9]) K.walls(q.map(p => [(p[0] + 9) * 1.008 - 9, (p[1] - 161) * 1.008 + 161]), b, b + .45, COL.red, .6);
    const a = Math.atan2(151.5 - 142.5, 9.3 + 21); for (const [e, s] of [[-21.3, 142.6], [9.4, 151.6]]) { K.tver(e, s, a, y); K.lathe(0, -2, 0, [[6.5, 0], [6.5, 18.4], [7, 18.4], [7, 19.3], [0, 19.4]], 28, COL.white, 1); for (const b of [3.2, 7.4, 11.6]) for (let k = 0; k < 14; k++) { const u = k / 14 * 6.283, v = (k + 1) / 14 * 6.283, lit = (k * 7 + b * 5 | 0) % 5 < 3, r = 6.56; K.quad([Math.cos(u) * r, b, Math.sin(u) * r], [Math.cos(v) * r, b, Math.sin(v) * r], [Math.cos(v) * r, b + 2.5, Math.sin(v) * r], [Math.cos(u) * r, b + 2.5, Math.sin(u) * r], [Math.cos((u + v) / 2), 0, Math.sin((u + v) / 2)], lit ? COL.glass : COL.dark, lit ? 6 : .3); } for (const b of [2.4, 6.6, 10.8, 15.1]) K.lathe(0, b, 0, [[6.68, 0], [6.68, .6]], 28, COL.red, 1); for (let k = 0; k < 14; k++) { const t = k / 14 * 6.283; K.box(Math.cos(t) * 6.6, 3, Math.sin(t) * 6.6, .45, 11.6, .45, COL.white, 1); } }
    K.tver(-6, 147, a, y); const f = -4.4; K.box(0, 0, f + 1.4, 19, 12.6, .3, COL.red, .9); for (let k = 0; k < 6; k++) { const x = -8 + k * 3.2; K.lathe(x, .9, f - 2.4, [[.62, 0], [.5, .5], [.46, 10.6], [.7, 11.1]], 12, COL.white, 1); if (k < 5) { K.box(x + 1.6, 1, f + 1.2, 1.7, 3, .2, COL.pane, 2.2); K.box(x + 1.6, 5.4, f + 1.2, 1.5, 5.4, .2, COL.pane, 1.5); } }
    K.box(0, 12, f - 1.4, 20, 2.8, 5.4, COL.white, .9); K.box(0, 14.8, f - 1.4, 12, 1.6, 3.4, COL.white, .9); for (let k = 0; k < 6; k++) K.box(0, .75 - k * .15, f - 3.4 - k * .42, 21, .15, .9, COL.granite, .3);
    // вывеска
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '900 132px Golos, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; try { g.letterSpacing = '34px'; } catch (e) { /* старый браузер */ } g.fillText('ЗВЕЗДА', 528, 86); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; const m = new THREE.MeshBasicMaterial({ map: t, color: 0xff2a1c, transparent: true, side: THREE.DoubleSide, depthWrite: false }), o = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.19), m), p = K.v(0, 13.45, f - 4.25), n = K.n(0, 0, -1); o.position.set(...p); o.lookAt(p[0] + n[0], p[1], p[2] + n[2]); sh.group.add(o); sh.sign = m;
    const S = [], cy = 18.6; for (let k = 0; k < 10; k++) { const r = k % 2 ? .75 : 1.9, t = k / 10 * 6.283 + 1.5708; S.push([Math.cos(t) * r, cy + Math.sin(t) * r]); } for (let k = 0; k < 10; k++) for (const d of [-.25, .25]) K.tri([0, cy, f - 1.4 + d * 2.4], [S[k][0], S[k][1], f - 1.4], [S[(k + 1) % 10][0], S[(k + 1) % 10][1], f - 1.4], [0, .2, Math.sign(d)], COL.red, 5);
    K.fade = 0;
    // причал напротив входа
    const nx = Math.sin(a), nz = -Math.cos(a), e = -6 + nx * 55, s = 147 + nz * 55; K.tver(e, s, a, 0); K.box(0, -.6, 0, 26, 1.35, 5.6, COL.steel, .2); K.box(0, .75, 0, 25.6, .1, 5.2, K.snow ? COL.snow : COL.wood, .3); K.box(-6, .85, .6, 9, 2.7, 2.8, COL.white, .8); K.box(-6, 3.55, .6, 10, .25, 3.8, COL.blue, .5); for (const x of [-9, -7, -5, -3]) K.box(x, 1.7, -.85, 1.2, 1, .1, COL.pane, 1.6); for (let x = -12.5; x <= 12.5; x += 2.5) K.box(x, .85, 2.6, .08, 1, .08, COL.white, .4); K.box(0, 1.8, 2.6, 25, .07, .07, COL.white, .4); for (const x of [-12, -4, 4, 12]) K.lathe(x, .7, -2.55, [[.17, 0], [.17, .5], [.26, .55], [.26, .7], [0, .72]], 8, COL.dark, 0); K.beam([7, .9, 2.6], [7, 2.3, 11], 1.7, COL.wood, .3); for (const x of [-11.5, 11.5]) { K.box(x, .8, 1.8, .12, 4.2, .12, COL.dark, 0); lamps.push(...K.v(x, 5.1, 1.8)); }
  }
  { // Афанасий Никитин: ладья с конской головой на носу и путешественник на гранитном постаменте
    const y = h(-129, -243); K.tver(-129, -243, .35, y); K.box(0, -1, 0, 26, 2, 12, COL.granite2, .3); K.box(-1, 1, 0, 13, 1.3, 5, COL.granite, .4); for (let k = 0; k < 9; k++) { const t = k / 8 * 2 - 1, u = (k + 1) / 8 * 2 - 1; if (k === 8) break; const hw = v => 1.7 * Math.sqrt(Math.max(0, 1 - v * v * .96)), sh0 = v => 3 + v * v * 1.8 + (v > .6 ? (v - .6) * 5 : 0); for (const g of [-1, 1]) K.quad([t * 6, 2.2, g * hw(t) * .5], [u * 6, 2.2, g * hw(u) * .5], [u * 6.4, sh0(u), g * hw(u)], [t * 6.4, sh0(t), g * hw(t)], [0, .3, g], COL.bronze, 1.5); }
    K.beam([6.2, 5, 0], [7, 8.4, 0], .9, COL.bronze, 1.5); K.beam([6.9, 8.3, 0], [8.4, 7.7, 0], .8, COL.bronze, 1.5); K.lathe(-.6, 3.2, 0, [[.95, 0], [.8, 1.6], [.62, 3], [.78, 3.8], [.3, 4.3], [.36, 4.6], [.36, 5], [0, 5.3]], 12, COL.bronze, 1.5); K.beam([-.6, 6.6, .6], [.7, 5.3, .9], .28, COL.bronze, 1.5);
  }
  { const y = h(-807, 175); K.tver(-807, 175, 0, y); K.box(0, 0, 0, 16, 2, 16, COL.granite2, .3); K.lathe(0, 2, 0, [[2.6, 0], [1.6, 36], [2.6, 37], [2.2, 39]], 4, COL.white, 1); K.lathe(0, 41, 0, [[1.2, 0], [1.5, 1], [.7, 2.8], [0, 4]], 8, COL.gold, 3); }   // обелиск Победы
  // Староволжский мост: три пролёта, верхний пояс поднимается к опорам
  const line = b => { const l = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), a = Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]); K.tver(b.a[0], b.a[1], a, 0); return l; };
  const walk = (l, w, y) => { K.box(l / 2, y, 0, l + 40, 1.1, w, COL.asphalt, .15); for (const g of [-1, 1]) { K.box(l / 2, y + 1.1, g * (w / 2 - .1), l + 40, .12, .12, COL.dark, .2); K.box(l / 2, y + 2, g * (w / 2 - .1), l + 40, .1, .12, COL.dark, .2); for (let x = -18; x < l + 20; x += 2) K.box(x, y + 1.1, g * (w / 2 - .1), .08, 1, .08, COL.dark, .2); for (let x = 6; x < l; x += 26) { K.box(x, y + 1.1, g * (w / 2 - .5), .16, 5.4, .16, COL.dark, 0); lamps.push(...K.v(x, y + 6.8, g * (w / 2 - .5))); } } };
  { const l = line(TV.bridges[0]), Y = 13.5, w = 13, P = [l * .32, l * .73]; walk(l, w, Y); const top = x => { const pk = 15, k = x < P[0] ? x / P[0] : x > P[1] ? (l - x) / (l - P[1]) : null; if (k != null) return 2.6 + (pk - 2.6) * k ** 1.7; const u = Math.abs(x - l / 2) / (l / 2 - P[0]); return 3.4 + (pk - 3.4) * u ** 1.9; }, n = 36;
    for (const g of [-1, 1]) { const z = g * (w / 2 + .5); K.box(l / 2, Y - .6, z, l, 1.9, .7, COL.steel, 1.76); for (let i = 0; i < n; i++) { const a = i / n * l, b = (i + 1) / n * l, ya = Y + top(a), yb = Y + top(b), m = Math.abs(a - P[0]) < l * .13 || Math.abs(a - P[1]) < l * .13; K.beam([a, ya, z], [b, yb, z], .75, COL.steel, 2.2); K.beam([a, Y, z], [a, ya, z], .36, COL.steel, 1.98); if ((a < P[0]) === (i % 2 < 2)) K.beam([a, Y, z], [b, yb, z], .3, COL.steel, 1.76); else K.beam([a, ya, z], [b, Y, z], .3, COL.steel, 1.76); } }
    for (const x of P) { for (const g of [-1, 1]) { K.box(x, Y, g * (w / 2 + .5), 1.5, 16.6, 1.2, COL.steel, 2.2); K.lathe(x, Y + 16.6, g * (w / 2 + .5), [[.7, 0], [.8, .6], [.1, 2.4]], 8, COL.steel, 2.2); } K.box(x, Y + 11.5, 0, 1, 1.4, w, COL.steel, 2.2); K.box(x, Y + 14.4, 0, .8, .7, w, COL.steel, 2.2); K.box(x, -8, 0, 6, 20.9, w + 5, COL.granite, .6); K.box(x, 10.9, 0, 7, 1.3, w + 6, COL.granite2, .6); }
    for (const x of [-3, l + 3]) K.box(x, -6, 0, 8, 19.4, w + 4, COL.granite, .3); }
  { // Нововолжский мост: чугунные арки под проезжей частью
    const l = line(TV.bridges[1]), Y = 14.5, w = 24; walk(l, w, Y); const wet0 = 87, wet1 = 299;      // берега под мостом
    const n = 5, st = (wet1 - wet0) / n; let off = 0, best = 0; for (const o of [0, 4, -4, 8, -8, 12, -12, 16, -16, 20]) { let m = 16; for (let i = 1; i < n; i++) for (const w2 of [-12, 0, 12]) { const q = K.v(wet0 + st * i + o, 0, w2); m = Math.min(m, sh.gap(q[0], q[2])); } if (m > best + .5) { best = m; off = o; } }      // яхта идёт под серединой пролёта
   
    const X = i => i === 0 ? wet0 : i === n ? wet1 : wet0 + st * i + off; for (let i = 0; i <= n; i++) { K.box(X(i), -8, 0, 5, 22.5, w + 3, COL.granite, .6); K.lathe(X(i), -8, w / 2 + 1.5, [[2.5, 0], [2.5, 12.5], [0, 14]], 10, COL.granite, .6); K.lathe(X(i), -8, -w / 2 - 1.5, [[2.5, 0], [2.5, 12.5], [0, 14]], 10, COL.granite, .6); }
    for (let i = 0; i < n; i++) { const a = X(i) + 2.4, b = X(i + 1) - 2.4, y = t => 5.2 + 8 * (1 - (2 * t - 1) ** 2), m = 16; for (const z of [-w / 2 + .3, -w / 6, w / 6, w / 2 - .3]) for (let k = 0; k < m; k++) { const t = k / m, u = (k + 1) / m, A = a + (b - a) * t, B = a + (b - a) * u; K.beam([A, y(t), z], [B, y(u), z], .8, COL.iron, 2.2); if (Math.abs(z) > w / 3) { K.beam([A, y(t), z], [A, Y, z], .26, COL.iron, 1.98); if (k % 2) K.beam([A, y(t), z], [B, Y, z], .16, COL.iron, 1.76); } } for (const z of [-w / 2 + .2, w / 2 - .2]) K.box((a + b) / 2, Y - .7, z, b - a, .9, .4, COL.iron, 1.98); }
    for (const x of [-10, l + 10]) K.box(x, -6, 0, 24, 20.4, w, COL.granite, .2); }
}
// Гранитная стенка и дорожка вдоль воды по настоящей линии берега.
function graniteQuay(sh, K, T, lamps) {
  const F = sh.f; let left = 12; K.base(0, 0, 0);
  for (const [t, z, x, y] of T) for (const f of t.water || []) for (const ring of f.g) for (let i = 0; i < ring.length - 1; i++) {
    const p = ring[i], q = ring[i + 1], edge = k => (p[k] <= .001 && q[k] <= .001) || (p[k] >= .999 && q[k] >= .999); if (edge(0) || edge(1) || p.some(v => v < -.001 || v > 1.001)) continue;
    const a = F.xz(TILES.x2lon(x + p[0], z), TILES.y2lat(y + p[1], z)), b = F.xz(TILES.x2lon(x + q[0], z), TILES.y2lat(y + q[1], z)), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .5 || l > 400) continue; const ga = tverGeo(F, ...a), gb = tverGeo(F, ...b); if (!TV.quay(...ga) || !TV.quay(...gb)) continue;
    const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], sg = tverGeo(F, m[0] - dz * 6, m[1] + dx * 6)[1] > tverGeo(F, m[0] + dz * 6, m[1] - dx * 6)[1] ? 1 : -1,      // правый берег: суша к югу
      n = [-dz * sg, dx * sg], P = (e, o, h) => [a[0] + dx * e + n[0] * o, h, a[1] + dz * e + n[1] * o], A = -.6, B = l + .6, up = [0, 1, 0], out = [-n[0], 0, -n[1]], G = COL.granite, top = K.snow ? COL.snow : COL.granite2;
    K.quad(P(A, 0, -3), P(B, 0, -3), P(B, .5, 2.1), P(A, .5, 2.1), out, G, .25); K.quad(P(A, .3, 2.1), P(B, .3, 2.1), P(B, .3, 2.95), P(A, .3, 2.95), out, COL.granite2, .3); K.quad(P(A, .3, 2.95), P(B, .3, 2.95), P(B, .8, 2.95), P(A, .8, 2.95), up, top, .2); K.quad(P(A, .8, 2.1), P(B, .8, 2.1), P(B, .8, 2.95), P(A, .8, 2.95), n[0] ? [n[0], 0, n[1]] : [0, 0, n[1]], COL.granite2, .2); K.quad(P(A, .5, 2.12), P(B, .5, 2.12), P(B, 14.5, 2.24), P(A, 14.5, 2.24), up, top, .1);
    for (; left < l; left += 24) { const c = P(left, 1.8, 2.1); K.lathe(c[0], c[1], c[2], [[.22, 0], [.12, .5], [.07, 4]], 6, COL.dark, 0); K.lathe(c[0], c[1] + 4, c[2], [[.05, 0], [.26, .2], [.26, .45], [0, .62]], 8, COL.pane, 5); lamps.push(c[0], c[1] + 4.3, c[2]); } left -= l;
  }
}

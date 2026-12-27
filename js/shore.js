// Берега вокруг яхты: вода, лес, дома и мосты из OpenStreetMap, высоты из плиток рельефа.
// Сцена повёрнута так, чтобы ветер дул с её «севера»: этого ждут вода и паруса из игры.
'use strict';
const SH = { near: SIZE, mid: 9600, far: 72000, M: 640 };
const LAND = { grass: 1, wood: 2, farm: 3, town: 4, sand: 5, rock: 6, ice: 7, road: 8, park: 1 };
const PAINT = {
  summer: { 0: [92, 96, 74], 1: [104, 118, 62], 2: [58, 74, 38], 3: [138, 134, 78], 4: [116, 112, 98], 5: [196, 178, 134], 6: [128, 120, 108], 7: [232, 238, 242], 8: [92, 92, 92] },
  dry:    { 0: [140, 124, 88], 1: [142, 132, 84], 2: [76, 84, 46], 3: [164, 146, 94], 4: [156, 144, 124], 5: [208, 188, 142], 6: [146, 132, 112], 7: [232, 238, 242], 8: [104, 102, 98] },
  bare:   { 0: [112, 104, 82], 1: [122, 114, 78], 2: [74, 72, 52], 3: [120, 104, 80], 4: [116, 110, 100], 5: [178, 164, 132], 6: [124, 118, 108], 7: [232, 238, 242], 8: [86, 86, 88] },
  snow:   { 0: [214, 222, 232], 1: [220, 228, 238], 2: [150, 162, 172], 3: [226, 233, 242], 4: [198, 205, 214], 5: [212, 216, 222], 6: [176, 182, 190], 7: [236, 242, 246], 8: [138, 142, 150] },
};
const pause = () => new Promise(r => setTimeout(r, 0));

// Перевод между широтой и долготой и осями сцены.
class Frame {
  constructor(lon, lat, wind) { this.lon = lon; this.lat = lat; this.c = Math.cos(wind * RAD); this.s = Math.sin(wind * RAD); this.kx = 111319.49 * Math.cos(lat * RAD); this.ky = 111319.49; this.wind = wind; }
  xz(lon, lat) { const e = ((lon - this.lon + 540) % 360 - 180) * this.kx, n = (lat - this.lat) * this.ky; return [e * this.c - n * this.s, -(e * this.s + n * this.c)]; }
  ll(x, z) { const e = x * this.c - z * this.s, n = -x * this.s - z * this.c; return [this.lon + e / this.kx, this.lat + n / this.ky]; }
}

// Растр местности: вода и вид покрова, рисуем плитки обычным холстом.
class Sheet {
  constructor(frame, size, N) { this.f = frame; this.size = size; this.N = N; const mk = () => { const c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.lineJoin = g.lineCap = 'round'; return g; }; this.water = mk(); this.kind = mk(); this.kind.fillStyle = '#000'; this.kind.fillRect(0, 0, N, N); this.water.fillStyle = '#000'; this.water.fillRect(0, 0, N, N); }
  tile(z, x, y) {                          // точка плитки 0…1 → пиксель
    const k = this.N / this.size, F = this.f, a = F.xz(TILES.x2lon(x, z), TILES.y2lat(y, z)), b = F.xz(TILES.x2lon(x + 1, z), TILES.y2lat(y, z)), c = F.xz(TILES.x2lon(x, z), TILES.y2lat(y + 1, z)), h = this.N / 2;
    return (u, v) => [h + k * (a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v), h + k * (a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v)];
  }
  path(g, P, rings) { g.beginPath(); for (const r of rings) { r.forEach((q, i) => { const p = P(q[0], q[1]); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); } }
  draw(t, z, x, y) {
    const P = this.tile(z, x, y), px = this.N / this.size, K = this.kind, W = this.water, col = k => `rgb(${k * 20},0,0)`;
    // плитки режем по их краю, чтобы запас соседних не накладывался
    for (const g of [K, W]) { g.save(); g.beginPath(); for (const q of [[-.002, -.002], [1.002, -.002], [1.002, 1.002], [-.002, 1.002]]) g.lineTo(...P(...q)); g.clip(); }
    for (const f of t.landuse || []) { const c = f.tags.class; if (/residential|suburb|neighbourhood|commercial|industrial|retail|quarter/.test(c)) { K.fillStyle = col(LAND.town); this.path(K, P, f.g); K.fill(); } }
    for (const f of t.landcover || []) { const k = { wood: 2, grass: 1, farmland: 3, sand: 5, rock: 6, ice: 7, wetland: 1 }[f.tags.class]; if (k) { K.fillStyle = col(k); this.path(K, P, f.g); K.fill(); } }
    for (const f of t.transportation || []) { const w = { motorway: 20, trunk: 16, primary: 13, secondary: 11, tertiary: 9, minor: 7, service: 4 }[f.tags.class]; if (!w || f.type !== 2 || f.tags.brunnel === 'tunnel' || f.tags.brunnel === 'bridge' || w * px < .6) continue; K.strokeStyle = col(LAND.road); K.lineWidth = Math.max(1, w * px); this.path(K, P, f.g); K.stroke(); }
    W.fillStyle = '#f00'; for (const f of t.water || []) if (f.tags.brunnel !== 'tunnel' && !f.tags.intermittent) { this.path(W, P, f.g); W.fill('evenodd'); }
    W.strokeStyle = '#f00'; for (const f of t.waterway || []) if (/canal/.test(f.tags.class) && f.tags.brunnel !== 'tunnel') { W.lineWidth = Math.max(1.2, 34 * px); this.path(W, P, f.g); W.stroke(); }
    K.restore(); W.restore();
  }
  channel(pts, width) { const g = this.water, k = this.N / this.size; g.strokeStyle = '#f00'; g.lineWidth = Math.max(1.5, width * k); g.beginPath(); for (const p of pts) g.lineTo(this.N / 2 + p[0] * k, this.N / 2 + p[1] * k); g.stroke(); }
  read() {
    const N = this.N, w = this.water.getImageData(0, 0, N, N).data, k = this.kind.getImageData(0, 0, N, N).data; this.W = new Uint8Array(N * N); this.K = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) { this.W[i] = w[i * 4] > 127 ? 1 : 0; this.K[i] = Math.round(k[i * 4] / 20); }
    // расстояние до берега, метры: минус в воде, плюс на суше
    const run = inv => { const d = new Float32Array(N * N), big = 1e6, a = 1, b = 1.4142; for (let i = 0; i < N * N; i++) d[i] = (this.W[i] === 1) === inv ? big : 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i; let v = d[o]; if (!v) continue; if (i) v = Math.min(v, d[o - 1] + a); if (j) { v = Math.min(v, d[o - N] + a); if (i) v = Math.min(v, d[o - N - 1] + b); if (i < N - 1) v = Math.min(v, d[o - N + 1] + b); } d[o] = v; } for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { const o = j * N + i; let v = d[o]; if (!v) continue; if (i < N - 1) v = Math.min(v, d[o + 1] + a); if (j < N - 1) { v = Math.min(v, d[o + N] + a); if (i < N - 1) v = Math.min(v, d[o + N + 1] + b); if (i) v = Math.min(v, d[o + N - 1] + b); } d[o] = v; } return d; };
    const inn = run(true), out = run(false), m = this.size / N; this.D = new Float32Array(N * N); for (let i = 0; i < N * N; i++) this.D[i] = (this.W[i] ? -inn[i] + .5 : out[i] - .5) * m;
  }
  at(A, x, z) { const N = this.N, u = clamp((x / this.size + .5) * N - .5, 0, N - 1.001), v = clamp((z / this.size + .5) * N - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i; return lerp(lerp(A[o], A[o + 1], a), lerp(A[o + N], A[o + N + 1], a), b); }
  pick(A, x, z) { const N = this.N, i = clamp((x / this.size + .5) * N | 0, 0, N - 1), j = clamp((z / this.size + .5) * N | 0, 0, N - 1); return A[j * N + i]; }
}

// Высоты: мозаика плиток рельефа под нужный квадрат.
class Relief {
  constructor(frame, z) { this.f = frame; this.z = z; this.t = new Map(); }
  async load(size) { await Promise.all(tilesFor(this.f, size, this.z).map(([x, y]) => TILES.height(this.z, x, y).then(h => this.t.set(x + '/' + y, h)).catch(() => 0))); }
  at(x, z) {
    const [lo, la] = this.f.ll(x, z), u = TILES.lon2x(lo, this.z) * 256 - .5, v = TILES.lat2y(la, this.z) * 256 - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const g = (p, q) => { const h = this.t.get((p >> 8) + '/' + (q >> 8)); return h ? h[(q & 255) * 256 + (p & 255)] : 0; };
    return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b);
  }
}
function tilesFor(F, size, z) {
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => F.ll(a * size / 2, b * size / 2)), X = q.map(p => TILES.lon2x(p[0], z)), Y = q.map(p => TILES.lat2y(p[1], z)), out = [];
  for (let y = Math.floor(Math.min(...Y)); y <= Math.max(...Y); y++) for (let x = Math.floor(Math.min(...X)); x <= Math.max(...X); x++) if (y >= 0 && y < 2 ** z) out.push([x, y]);
  return out;
}

// ---------- деревья: по две скрещённые картинки ----------
const TREE = {
  spruce: (g, r) => { for (let y = 0; y < 60; y++) { const w = 5 + y * .82 + r() * 6, Y = 8 + y * 3.9; g.fillStyle = `rgb(${24 + r() * 22},${44 + r() * 26},${30 + r() * 14})`; g.beginPath(); g.moveTo(64, Y - 14); g.lineTo(64 - w, Y + 6 + r() * 6); g.lineTo(64 - w * .4, Y + 1); g.lineTo(64 + w * .4, Y + 1); g.lineTo(64 + w, Y + 6 + r() * 6); g.fill(); } g.fillStyle = '#3a2c20'; g.fillRect(61, 240, 6, 16); },
  pine: (g, r) => { g.fillStyle = '#8a5c3c'; g.fillRect(61, 60, 6, 196); for (let i = 0; i < 170; i++) { const a = r() * 6.28, q = Math.sqrt(r()); g.fillStyle = `rgb(${38 + r() * 34},${62 + r() * 34},${36 + r() * 18})`; g.beginPath(); g.ellipse(64 + Math.cos(a) * q * 46, 66 + Math.sin(a) * q * 50, 10, 5, r() * 3, 0, 7); g.fill(); } },
  bare: (g, r) => { const b = (x, y, a, l, w) => { if (l < 5) return; const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = w > 3 ? '#c9c4bc' : `rgb(${92 + r() * 30},${76 + r() * 24},${70 + r() * 20})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); const n = 2 + (r() * 2 | 0); for (let i = 0; i < n; i++) b(x + (X - x) * (.55 + .45 * r()), y + (Y - y) * (.55 + .45 * r()), a + (r() - .5) * 1.25, l * (.6 + r() * .2), Math.max(1.1, w * .62)); }; b(64, 256, -1.57, 74, 6); b(64, 200, -1.6, 66, 5); },
  leaf: (g, r) => { g.fillStyle = '#cfcabf'; g.fillRect(61, 130, 6, 126); for (let i = 0; i < 460; i++) { const a = r() * 6.28, q = Math.sqrt(r()), y = Math.sin(a) * q; g.fillStyle = `rgb(${58 + r() * 46 - y * 18},${84 + r() * 44 - y * 22},${32 + r() * 22})`; g.beginPath(); g.ellipse(64 + Math.cos(a) * q * 50 * (1 - .25 * y), 104 + y * 92, 7, 5, r() * 3, 0, 7); g.fill(); } },
  cypress: (g, r) => { for (let i = 0; i < 420; i++) { const y = r(), w = 19 * Math.sin(Math.min(1, y * 1.25 + .06) * 2.6); g.fillStyle = `rgb(${26 + r() * 24},${46 + r() * 24},${26 + r() * 14})`; g.beginPath(); g.ellipse(64 + (r() - .5) * 2 * w, 8 + y * 240, 4, 9, 0, 0, 7); g.fill(); } },
  olive: (g, r) => { g.fillStyle = '#6b5a48'; g.fillRect(59, 170, 9, 86); for (let i = 0; i < 380; i++) { const a = r() * 6.28, q = Math.sqrt(r()); g.fillStyle = `rgb(${88 + r() * 40},${102 + r() * 34},${72 + r() * 26})`; g.beginPath(); g.ellipse(64 + Math.cos(a) * q * 56, 128 + Math.sin(a) * q * 62, 7, 4, r() * 3, 0, 7); g.fill(); } },
  palm: (g, r) => { g.strokeStyle = '#8b7458'; g.lineWidth = 7; g.beginPath(); g.moveTo(60, 256); g.quadraticCurveTo(58, 150, 66, 62); g.stroke(); for (let i = 0; i < 15; i++) { const a = -3.5 + i / 14 * 3.9; g.strokeStyle = `rgb(${52 + r() * 40},${92 + r() * 40},${38 + r() * 20})`; g.lineWidth = 6; g.beginPath(); g.moveTo(66, 62); g.quadraticCurveTo(66 + Math.cos(a) * 40, 62 + Math.sin(a) * 40 - 14, 66 + Math.cos(a) * 58, 62 + Math.sin(a) * 34 + 26); g.stroke(); } },
};
function treeTex(name, snow) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); TREE[name](g, rng(name.length * 77));
  if (snow) { g.globalCompositeOperation = 'source-atop'; const r = rng(9), few = name === 'bare' ? 0 : 150; for (let i = 0; i < few; i++) { g.fillStyle = `rgba(226,234,244,${.2 + .35 * r()})`; g.beginPath(); g.ellipse(r() * 128, r() * 230, 8 + r() * 12, 1.5 + r() * 2, 0, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Фасад: сетка окон, часть горит ночью.
let facade = null;
function facades() {
  if (facade) return facade; const N = 512, C = 8, q = N / C, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d'); }, a = mk(), b = mk(), r = rng(31);
  a.fillStyle = '#e9e6e0'; a.fillRect(0, 0, N, N); b.fillStyle = '#000'; b.fillRect(0, 0, N, N);
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i * q + q * .29, y = j * q + q * .24, w = q * .42, h = q * .5; a.fillStyle = '#fbfaf7'; a.fillRect(x - 3, y - 3, w + 6, h + 7); a.fillStyle = `rgb(${50 + r() * 26},${60 + r() * 26},${74 + r() * 24})`; a.fillRect(x, y, w, h); a.fillStyle = '#f4f2ee'; a.fillRect(x + w / 2 - 1, y, 2, h); if (r() < .4) { b.fillStyle = `rgb(255,${176 + r() * 60 | 0},${92 + r() * 90 | 0})`; b.globalAlpha = .35 + .65 * r(); b.fillRect(x, y, w, h); b.globalAlpha = 1; } }
  const t = g => { const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  // старинный дом: штукатурка, высокие окна в белых наличниках
  const c = mk(), d = mk(); c.fillStyle = '#f3f1ec'; c.fillRect(0, 0, N, N); d.fillStyle = '#2c2318'; d.fillRect(0, 0, N, N);      // стены чуть подсвечены фонарями
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i * q + q * .33, y = j * q + q * .22, w = q * .34, h = q * .56; c.fillStyle = '#ffffff'; c.fillRect(x - 5, y - 6, w + 10, h + 11); c.fillStyle = '#d5d0c6'; c.fillRect(x - 7, y - 8, w + 14, 3); c.fillRect(x - 6, y + h + 4, w + 12, 3); c.fillStyle = `rgb(${42 + r() * 24},${52 + r() * 24},${64 + r() * 24})`; c.fillRect(x, y, w, h); c.fillStyle = '#f2f0ea'; c.fillRect(x + w / 2 - 1, y, 2, h); c.fillRect(x, y + h * .3, w, 2); if (r() < .42) { d.fillStyle = `rgb(255,${178 + r() * 50 | 0},${96 + r() * 70 | 0})`; d.globalAlpha = .4 + .6 * r(); d.fillRect(x, y, w, h); d.globalAlpha = 1; } }
  a.fillStyle = 'rgba(70,70,74,.20)'; for (let i = 0; i < C; i++) { a.fillRect(i * q, 0, 1.5, N); a.fillRect(0, i * q, N, 1.5); }
  return facade = { map: t(a), lit: t(b), map2: t(c), lit2: t(d) };
}
let glow = null;
function glowTex() { if (glow) return glow; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(.12, 'rgba(255,240,214,.9)'); k.addColorStop(.22, 'rgba(255,212,150,.34)'); k.addColorStop(.4, 'rgba(255,200,134,.1)'); k.addColorStop(.65, 'rgba(255,194,120,.025)'); k.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); return glow = new THREE.CanvasTexture(c); }

// Название по-русски, без слов «посёлок» и «деревня»; турбазы и школы не населённые пункты.
function townName(t) { const n = (t['name:ru'] || (/[а-яё]/i.test(t.name || '') ? t.name : t['name:latin'] || t['name:en'] || t.name) || '').replace(/^(посёлок|поселок|деревня|село|город)\s+/i, '').replace(/\s*\(.*\)$/, '').trim(); return !n || n.length > 24 || /турбаза|пансионат|школа|интернат|СНТ|лагерь|санаторий|^ЖК|база /i.test(n) ? '' : n; }
const NEARL = ['water', 'waterway', 'landcover', 'landuse', 'transportation', 'building', 'poi', 'place'], MIDL = ['water', 'waterway', 'landcover', 'landuse', 'transportation', 'place'], FARL = ['water', 'landcover', 'landuse'];

// Плитки карты заходят друг на друга, и дом на стыке попадает в обе. Обрезаем по краю плитки, иначе стены совпадают и окна мерцают.
function clip(r) {
  if (r.every(p => p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1)) return r;
  let q = r.slice(0, -1); for (const [k, lim, s] of [[0, 0, 1], [0, 1, -1], [1, 0, 1], [1, 1, -1]]) { const o = []; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], A = (a[k] - lim) * s >= 0, B = (b[k] - lim) * s >= 0, f = (lim - a[k]) / (b[k] - a[k] || 1); if (A) o.push(a); if (A !== B) o.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } q = o; }
  return q.length < 3 ? [] : [...q, q[0]];
}
// Прямоугольник вокруг дома по его длинной стене.
function obb(q) { let L = 0, d = [1, 0]; q.forEach((p, i) => { const w = q[(i + 1) % q.length], l = Math.hypot(w[0] - p[0], w[1] - p[1]); if (l > L) { L = l; d = [(w[0] - p[0]) / l, (w[1] - p[1]) / l]; } }); const e = [-d[1], d[0]]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of q) { const s = p[0] * d[0] + p[1] * d[1], t = p[0] * e[0] + p[1] * e[1]; a0 = Math.min(a0, s); a1 = Math.max(a1, s); b0 = Math.min(b0, t); b1 = Math.max(b1, t); } if (b1 - b0 > a1 - a0) return { c: [d[0] * (a0 + a1) / 2 + e[0] * (b0 + b1) / 2, d[1] * (a0 + a1) / 2 + e[1] * (b0 + b1) / 2], d: e, l: b1 - b0, w: a1 - a0 }; return { c: [d[0] * (a0 + a1) / 2 + e[0] * (b0 + b1) / 2, d[1] * (a0 + a1) / 2 + e[1] * (b0 + b1) / 2], d, l: a1 - a0, w: b1 - b0 }; }
class Shore {
  // look: {temp, snow, lat, month, night}
  constructor(frame, line, look) { this.f = frame; this.line = line; this.look = look; this.group = new THREE.Group(); this.lights = []; }
  async build() {
    const F = this.f, L = this.look, open = this.look.open;
    this.near = new Sheet(F, SH.near, HN); this.mid = new Sheet(F, SH.mid, 1024); this.far = new Sheet(F, SH.far, 512);
    const zf = 8, rn = new Relief(F, 12), rf = new Relief(F, 8), T = [], P = [];
    const get = (sheet, z, want, keep) => tilesFor(F, sheet.size, z).map(([x, y]) => TILES.vector(z, x, y, want).then(t => { sheet.draw(t, z, x, y); keep?.push([t, z, x, y]); }));
    const all = [...get(this.near, 14, NEARL, T), ...get(this.mid, 12, MIDL, P), ...get(this.far, zf, FARL), rn.load(SH.mid), rf.load(SH.far)]; let come = 0;
    await Promise.all(all.map(p => p.then(() => Load.set('shore', ++come / all.length * .7))));
    await pause();
    const pts = this.line;                 // путь яхты всегда по воде, даже если карта сузила русло
    if (!open) { this.near.channel(pts, 46); this.mid.channel(pts, 46); }
    for (const s of [this.near, this.mid, this.far]) { s.read(); await pause(); }
    // уровень воды: медиана высот на воде рядом с лодкой
    const lv = []; for (let i = 0; i < 400; i++) { const a = i * 2.4, r = 30 + i * 2.6, x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.near.at(this.near.D, x, z) < -12) lv.push(rn.at(x, z)); } lv.sort((a, b) => a - b); const level = this.level = open ? 0 : lv.length ? lv[lv.length >> 1] : rn.at(0, 0);
    const tver = this.tver = TV.near(F);
    this.h = (x, z) => {                   // высота суши над водой
      const m = Math.max(Math.abs(x), Math.abs(z)), n = this.near, d = m < SH.near / 2 - 4 ? n.at(n.D, x, z) : m < SH.mid / 2 - 20 ? this.mid.at(this.mid.D, x, z) : this.far.at(this.far.D, x, z);
      const quay = tver && m < SH.near / 2 && d < 90 && d > -20 && TV.quay(...tverGeo(F, x, z));
      if (d < 0) return Math.max(-14, d * .16 - .1 - (quay ? 1.4 : 0));
      let r = (m < SH.mid / 2 - 20 ? rn : rf).at(x, z) - level;
      if (quay) { if (r > 7) r = 7 + (r - 7) * .25; if (d < 14) return 3.7 * smooth(8, 14, d) - 1.5; const e = 2.2 + (d - 14) * .26; r = Math.max(r, Math.min(e, 7)); return lerp(e, Math.max(r, 2.2), smooth(16, 44, d)); }
      if (tver && r > 7) r = 7 + (r - 7) * .25;
      return Math.min(d * .22, .9 + d * .012) + Math.max(0, r - .9) * smooth(0, m < SH.mid / 2 ? 45 : 500, d) + fbm(x * .02, z * .02, 2) * Math.min(d * .02, .6);
    };
    const bedNew = this.bed = new Float32Array(HN * HN);
    for (let j = 0; j < HN; j++) { for (let i = 0; i < HN; i++) bedNew[j * HN + i] = this.h(((i + .5) / HN - .5) * SIZE, ((j + .5) / HN - .5) * SIZE); if (j % 128 === 0) await pause(); }
    for (let i = 0; i < HN; i++) for (const o of [i, (HN - 1) * HN + i, i * HN, i * HN + HN - 1]) bedNew[o] = -12;   // за краем карты глубин вода глубокая
    this.paint = L.snow > .02 ? 'snow' : L.temp < 6 ? 'bare' : Math.abs(L.lat) < 42 && Math.abs(L.lat) > 12 ? 'dry' : 'summer';
    this.ground(this.near, 5, 0, SH.near / 2, 0); await pause();
    this.ground(this.mid, 30, SH.near / 2 - 12, SH.mid / 2, 1); await pause();
    this.ground(this.far, 280, SH.mid / 2 - 150, SH.far / 2, 1); await pause();
    this.towns([...P, ...T]); this.trees(); await pause();
    const K = new Kit(F), lamps = []; K.snow = this.paint === 'snow'; this.lots(T, K);
    this.houses(T, K); await pause();
    if (tver) { tverCentre(this, K, lamps); graniteQuay(this, K, T, lamps); await pause(); }
    if (K.P.length) { const o = K.mesh(); this.lit = o.userData.lit; this.group.add(o); }
    this.roads(T, lamps); Load.set('shore', 1);
    return this;
  }
  ground(sh, st, hole, half, canopy) {
    const n = Math.round(half * 2 / st), w = n + 1, id = new Int32Array(w * w).fill(-1), H = new Float32Array(w * w), P = [], U = [], I = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = -half + i * st, z = -half + j * st, m = Math.max(Math.abs(x), Math.abs(z)); let h = this.h(x, z);
      // вдали лес рисуем пологом: земля приподнята на высоту деревьев
      if (canopy && h > .5 && sh.pick(sh.K, x, z) === LAND.wood) h += 9 + 5 * hash2(i, j);
      if (hole && m < hole + st) h = Math.min(h - 1.2, h); H[j * w + i] = h;
    }
    const V = q => { if (id[q] < 0) { const i = q % w, j = q / w | 0, x = -half + i * st, z = -half + j * st; id[q] = P.length / 3; P.push(x, H[q], z); U.push(i / n, 1 - j / n); } return id[q]; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = j * w + i, c = [q, q + 1, q + w, q + w + 1]; if (Math.max(H[c[0]], H[c[1]], H[c[2]], H[c[3]]) < -1) continue;
      const cx = -half + (i + .5) * st, cz = -half + (j + .5) * st; if (Math.max(Math.abs(cx), Math.abs(cz)) + st / 2 < hole) continue;
      const [A, B, C, E] = c.map(V); I.push(A, C, B, B, C, E);
    }
    if (!I.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const N = sh.N, c = document.createElement('canvas'); c.width = c.height = N; const k = c.getContext('2d'), D = k.createImageData(N, N), pal = PAINT[this.paint];
    for (let o = 0; o < N * N; o++) { const p = pal[sh.K[o]] || pal[0], v = .9 + .2 * hash2(o % N, o / N | 0), b = clamp(1 - sh.D[o] / 9, 0, 1) * (sh === this.near ? .8 : 0), s = this.paint === 'snow' ? [170, 172, 172] : [168, 154, 122]; for (let i = 0; i < 3; i++) D.data[o * 4 + i] = lerp(p[i], s[i], b) * v; D.data[o * 4 + 3] = 255; }
    k.putImageData(D, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 1, envMapIntensity: .7 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vG;float hg(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vg(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hg(i),hg(i+vec2(1,0)),f.x),mix(hg(i+vec2(0,1)),hg(i+vec2(1,1)),f.x),f.y);}`).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=.80+.22*vg(vG.xz*.11)+.14*vg(vG.xz*.63)+.10*vg(vG.xz*2.7);'); };
    const o = new THREE.Mesh(g, m); o.receiveShadow = false; this.group.add(o);
  }
  trees() {
    const r = rng(77), lat = Math.abs(this.look.lat), cold = this.look.temp < 7, sets = lat > 50 ? [['spruce', 15, cold ? .5 : .36], ['pine', 17, cold ? .14 : .2], [cold ? 'bare' : 'leaf', 13, cold ? .36 : .44]] : lat > 43 ? [[cold ? 'bare' : 'leaf', 12, .8], ['pine', 14, .2]] : lat > 25 ? [['cypress', 11, .2], ['olive', 6, .4], ['pine', 12, .4]] : [['palm', 11, .45], ['leaf', 12, .55]];
    const spots = sets.map(() => []), n = this.near, half = SIZE / 2 - 10, st = 8.5;
    for (let z = -half; z < half; z += st) for (let x = -half; x < half; x += st) {
      const X = x + (r() - .5) * st, Z = z + (r() - .5) * st, k = n.pick(n.K, X, Z), d = n.at(n.D, X, Z), u = r(); if (d < 5 || this.signs.some(s => Math.hypot(s.x - X, s.z - Z) < 16 || Math.abs((X - s.x) * s.n[1] - (Z - s.z) * s.n[0]) < 6 + s.W * 1.7 && (X - s.x) * s.n[0] + (Z - s.z) * s.n[1] > 0 && Math.hypot(s.x - X, s.z - Z) < 60)) continue; if (this.tver) { const g = tverGeo(this.f, X, Z); if (Math.hypot(g[0] + 6, g[1] - 158) < 48 || Math.hypot(g[0] + 122, g[1] + 215) < 44 || (d < 46 && TV.quay(...g))) continue; }
      const p = k === LAND.wood ? (d < 160 ? .95 : .5) : k === LAND.town ? .10 : k === LAND.grass ? .06 : k === LAND.farm || k === LAND.road || k === LAND.sand ? 0 : d < 34 ? .13 : .02; if (u > p) continue;
      let q = r(), i = 0; while (i < sets.length - 1 && q > sets[i][2]) { q -= sets[i][2]; i++; } spots[i].push(X, this.h(X, Z), Z, .7 + r() * .6);
    }
    const base = new THREE.PlaneGeometry(.5, 1).translate(0, .5, 0), geo = THREE.mergeGeometries([base, base.clone().rotateY(Math.PI / 2)]); { const a = geo.attributes.normal; for (let i = 0; i < a.count; i++) a.setXYZ(i, 0, 1, 0); }
    sets.forEach(([name, h], i) => {
      const s = spots[i], c = s.length / 4; if (!c) return; const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: treeTex(name, this.paint === 'snow'), alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: .75 }), c), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
      for (let k = 0; k < c; k++) { const z = s[k * 4 + 3] * h; m.compose(new THREE.Vector3(s[k * 4], s[k * 4 + 1] - .3, s[k * 4 + 2]), q.setFromAxisAngle(Y, k * 1.7), new THREE.Vector3(z, z, z)); mesh.setMatrixAt(k, m); }
      mesh.frustumCulled = false; this.group.add(mesh);
    });
    this.treeCount = spots.reduce((a, s) => a + s.length / 4, 0);
  }
  // Таблички с названиями: дорожный знак у воды там, где яхта ближе всего к городу, посёлку или деревне.
  towns(T) {
    const F = this.f, L = this.line, n = this.near, half = SH.near / 2 - 30, all = new Map(), LIM = { city: 4500, town: 3000, village: 1700, hamlet: 1000, suburb: 700 }, order = Object.keys(LIM); this.signs = []; this.names = [];
    for (const [t, z, x, y] of T) for (const f of t.place || []) {
      const c = f.tags.class, name = townName(f.tags); if (!LIM[c] || !name || all.has(name)) continue; const g = Array.isArray(f.g[0][0]) ? f.g[0][0] : f.g[0], p = F.xz(TILES.x2lon(x + g[0], z), TILES.y2lat(y + g[1], z));
      let m = 1e9, at = 0, q = null; for (let i = 0; i < L.length; i++) { const d = Math.hypot(L[i][0] - p[0], L[i][1] - p[1]); if (d < m) { m = d; at = i; q = L[i]; } } if (!q || at < 1 || at > L.length - 2) continue; all.set(name, { name, c, p, m, at, q });
    }
    const list = this.names = [...all.values()].sort((a, b) => order.indexOf(a.c) - order.indexOf(b.c) || a.m - b.m);
    for (const o of list) {
      if (o.m > LIM[o.c] || this.signs.some(s => Math.abs(s.at - o.at) * 25 < 420)) continue; const a = L[o.at - 1], b = L[o.at + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], e = Math.sign((o.p[0] - o.q[0]) * k[0] + (o.p[1] - o.q[1]) * k[1]) || 1;
      let spot = null; for (const s of [e, -e]) { for (let r = 20; r < 900 && !spot; r += 3) { const x = o.q[0] + k[0] * s * r, z = o.q[1] + k[1] * s * r; if (Math.max(Math.abs(x), Math.abs(z)) > half) break; const d = n.at(n.D, x, z), deep = this.tver && d > -20 && TV.quay(...tverGeo(F, x, z)) ? 17 : 6; if (d > deep) spot = { x, z, n: [-k[0] * s, -k[1] * s], at: o.at, name: o.name }; } if (spot || o.c === 'hamlet' || o.c === 'suburb') break; }
      if (spot) { this.signs.push(spot); this.plate(spot); }
    }
  }
  plate(s) {
    const font = '700 176px Golos, sans-serif', c = document.createElement('canvas'), g = c.getContext('2d'); g.font = font; const w = Math.ceil(g.measureText(s.name).width) + 120, h = 256, W = w / h * 1.55; c.width = w; c.height = h;
    g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#15181a'; g.lineWidth = 9; g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 22); g.stroke(); g.fillStyle = '#15181a'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(s.name, w / 2, 190);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
    const o = s.g = new THREE.Group(), face = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0, roughness: .55 }), gray = new THREE.MeshStandardMaterial({ color: 0x8b9196, roughness: .6, metalness: .3 }), put = (G, M, x, y, z) => { const m = new THREE.Mesh(G, M); m.position.set(x, y, z); o.add(m); return m; };
    // Щит цельный: название на его передней грани, столбы кончаются под ним. Слои с зазором в сантиметр издалека спорили бы за глубину и мерцали.
    put(new THREE.BoxGeometry(W, 1.55, .06), [gray, gray, gray, gray, face, gray], 0, 2.55, 0); for (const x of W > 2.6 ? [-W * .32, W * .32] : [0]) put(new THREE.CylinderGeometry(.045, .045, 2.69, 10), gray, x, .435, 0);
    if (this.paint === 'snow') put(new THREE.BoxGeometry(W + .02, .09, .13), new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: .95 }), 0, 3.37, 0);
    s.W = W; s.m = face; s.yaw = Math.atan2(s.n[0], s.n[1]); o.position.set(s.x, this.h(s.x, s.z), s.z); o.rotation.y = s.yaw; this.group.add(o);
  }
  // Табличка повёрнута к яхте, а издалека чуть крупнее, чтобы название читалось.
  look3(p) { for (const s of this.signs || []) { const x = p.x - s.x, z = p.z - s.z, d = Math.hypot(x, z), a = Math.atan2(x, z) - s.yaw; s.g.rotation.y = s.yaw + clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.15, 1.15); s.g.scale.setScalar(clamp(d / 66, 1, 4)); } }
  // Чьи дома строим особо: храмы по отметкам карты, в Твери ещё «Звезда».
  lots(T) {
    this.lot = []; const seen = new Set();
    for (const [t, z, x, y] of T) for (const f of t.poi || []) { if (f.tags.class !== 'place_of_worship') continue; const kind = creed(f.tags), g = Array.isArray(f.g[0][0]) ? f.g[0][0] : f.g[0]; if (!kind || g[0] < 0 || g[0] > 1 || g[1] < 0 || g[1] > 1) continue; const lon = TILES.x2lon(x + g[0], z), lat = TILES.y2lat(y + g[1], z), p = this.f.xz(lon, lat), key = Math.round(p[0] / 14) + '/' + Math.round(p[1] / 14); if (seen.has(key) || /асовня/.test(f.tags['name:ru'] || f.tags.name || '')) continue; seen.add(key); this.lot.push({ p, kind, lon, lat, name: f.tags['name:ru'] || f.tags.name || '' }); }
    if (this.tver) for (const [e, s] of TV.own) this.lot.push({ p: this.f.xz(TVER.lon + e / TVER.kx, TVER.lat - s / TVER.ky), kind: 'own' });
  }
  taken(q) { const inn = p => { let i = false; for (let a = 0, b = q.length - 1; a < q.length; b = a++) if ((q[a][1] > p[1]) !== (q[b][1] > p[1]) && p[0] < (q[b][0] - q[a][0]) * (p[1] - q[a][1]) / (q[b][1] - q[a][1]) + q[a][0]) i = !i; return i; }; return this.lot.find(l => inn(l.p)); }
  houses(T, K) {
    const old = { P: [], N: [], U: [], C: [] }, now = { P: [], N: [], U: [], C: [] }, rp = [], rn = [], rc = [], snow = this.paint === 'snow', far = 2600; let count = 0;
    const plaster = [[232, 204, 138], [238, 224, 190], [228, 186, 164], [204, 216, 194], [196, 210, 224], [240, 238, 232], [216, 172, 124], [234, 214, 160]], walls = [[232, 220, 196], [214, 196, 170], [226, 226, 222], [196, 160, 136], [208, 206, 196], [184, 196, 204], [222, 204, 150], [176, 124, 104]], wood = [[126, 96, 66], [96, 118, 96], [92, 116, 142], [150, 122, 84], [170, 150, 118]], roofs = snow ? [[224, 231, 240], [212, 220, 230]] : [[112, 70, 56], [92, 92, 96], [128, 82, 62], [78, 88, 82]];
    const lin = c => { const v = c / 255; return v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
    const tri = (A, NN, CC, a, b, c, n, col) => { A.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { NN.push(...n); CC.push(...col); } };
    for (const [t, z, x, y] of T) {
      const o = this.f.xz(TILES.x2lon(x, z), TILES.y2lat(y, z)), a = this.f.xz(TILES.x2lon(x + 1, z), TILES.y2lat(y, z)), b = this.f.xz(TILES.x2lon(x, z), TILES.y2lat(y + 1, z)), G = q => [o[0] + (a[0] - o[0]) * q[0] + (b[0] - o[0]) * q[1], o[1] + (a[1] - o[1]) * q[0] + (b[1] - o[1]) * q[1]];
      for (const f of t.building || []) {
        if (f.type !== 3 || f.tags.hide_3d) continue; const outer = []; let hole = false;
        // кольца идут подряд: внешнее, затем его дворы; знак площади различает их
        const area = r => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return s / 2; };
        for (const g of f.g) { const r = clip(g), A = area(r); if (r.length < 4) continue; if (A > 0) outer.push([r]); else if (outer.length) outer[outer.length - 1].push(r); }
        for (const rings of outer) {
          const R = rings.map(r => r.slice(0, -1).map(G)), q = R[0]; if (q.length < 3) continue; const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cz = q.reduce((s, p) => s + p[1], 0) / q.length; if (Math.hypot(cx, cz) > far) continue;
          let S = 0; for (let i = 0; i < q.length; i++) { const p = q[i], w = q[(i + 1) % q.length]; S += p[0] * w[1] - w[0] * p[1]; } S = Math.abs(S / 2); if (S < 14) continue;
          // церковь внутри большого дома: дом как дом
          const spot = this.lot.length ? this.taken(q) : null, lot = spot && spot.kind !== 'own' && S > 1600 && !/обор|athedral/.test(spot.name) ? null : spot; if (lot) { if (lot.kind !== 'own' && S > 40 && S < 7000 && !lot.done) { lot.done = true; lot.S = S; let y = 99; for (const p of q) y = Math.min(y, this.h(p[0], p[1])); temple(K, q, Math.max(.4, y), lot.kind, lot.lon, lot.lat, lot.name); } continue; }
          let g0 = 99; for (const p of q) g0 = Math.min(g0, this.h(p[0], p[1])); if (g0 < .1) g0 = .4;
          const E = this.f.ll(cx, cz), u = hash2(Math.round(E[0] * 2e4) % 9973, Math.round(E[1] * 4e4) % 9967), small = S < 230 && (f.tags.render_height || 5) < 7, H = small ? 3.1 + 1.6 * u : Math.max(3.4, f.tags.render_height || 5), y0 = g0 - .6, y1 = g0 + H, m0 = f.tags.render_min_height > 1 ? g0 + f.tags.render_min_height : y0, aged = !small && H <= 15 && S < 2600, set = small ? wood : aged ? plaster : walls, { P, N, U, C } = aged ? old : now, rows = Math.max(1, Math.round(H / 3.9)) / H / 8, col = set[Math.floor(u * 97) % set.length].map(lin), rf = roofs[Math.floor(u * 53) % roofs.length].map(lin);
          for (const r of R) { let s = Math.floor(u * 8) * 3; const sg = Math.sign(r.reduce((s, p, i) => { const w = r[(i + 1) % r.length]; return s + p[0] * w[1] - w[0] * p[1]; }, 0)) * (r === q ? 1 : -1); for (let i = 0; i < r.length; i++) { const p = r[i], w = r[(i + 1) % r.length], l = Math.hypot(w[0] - p[0], w[1] - p[1]); if (l < .3) continue; const nx = (w[1] - p[1]) / l * sg, nz = -(w[0] - p[0]) / l * sg, k = 1 / 26, v = q => aged ? (q - g0) * rows : (q - g0) / 25; P.push(p[0], m0, p[1], w[0], m0, w[1], w[0], y1, w[1], p[0], m0, p[1], w[0], y1, w[1], p[0], y1, p[1]); for (let j = 0; j < 6; j++) { N.push(nx, 0, nz); C.push(...col); } const a = s * k, b = (s + Math.max(1, Math.round(l / 3.25)) * 3.25) * k; U.push(a, v(m0), b, v(m0), b, v(y1), a, v(m0), b, v(y1), a, v(y1)); s += Math.round(l); } }
          if (aged) for (const [h, t, o] of [[y1 - .55, .6, .35], [g0 + H / Math.max(1, Math.round(H / 3.9)) - .1, .22, .12]]) q.forEach((p, i) => {      // карниз и поясок
            if (o < .2 && H < 6) return; const w = q[(i + 1) % q.length], l = Math.hypot(w[0] - p[0], w[1] - p[1]); if (l < .5) return; const X = (w[0] - p[0]) / l, Z = (w[1] - p[1]) / l; for (const g of [-1, 1]) { const n = [Z * g, 0, -X * g], a = [p[0] - X * o + n[0] * o, p[1] - Z * o + n[2] * o], b = [w[0] + X * o + n[0] * o, w[1] + Z * o + n[2] * o], white = [.82, .81, .77]; tri(rp, rn, rc, [a[0], h, a[1]], [b[0], h, b[1]], [b[0], h + t, b[1]], n, white); tri(rp, rn, rc, [a[0], h, a[1]], [b[0], h + t, b[1]], [a[0], h + t, a[1]], n, white); } });
          const hip = aged && q.length <= 14 ? obb(q) : null;
          if (hip && S > hip.w * hip.l * .74) {      // вальмовая железная крыша старинного дома
            const { c: k0, d, w, l } = hip, e = [-d[1], d[0]], A = l / 2 + .5, B = w / 2 + .5, R = Math.min(w * .26, 4), J = Math.max(0, A - B), W = (s, t, h) => [k0[0] + d[0] * s + e[0] * t, y1 + h, k0[1] + d[1] * s + e[1] * t], s1 = R / Math.hypot(R, B), c1 = B / Math.hypot(R, B);
            for (const g of [-1, 1]) { const n = [e[0] * g * s1, c1, e[1] * g * s1], m = [d[0] * g * s1, c1, d[1] * g * s1]; tri(rp, rn, rc, W(-A, g * B, 0), W(A, g * B, 0), W(J, 0, R), n, rf); tri(rp, rn, rc, W(-A, g * B, 0), W(J, 0, R), W(-J, 0, R), n, rf); tri(rp, rn, rc, W(g * A, -B, 0), W(g * A, B, 0), W(g * J, 0, R), m, rf); }
            for (const s of [-.5, .45]) { const p = W(l * s * .6, w * .12, R * .5), t = R * .5 + 1.3; for (const [i, j] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const a = [i * .4 - j * .4, j * .4 + i * .4], b = [i * .4 + j * .4, j * .4 - i * .4]; tri(rp, rn, rc, [p[0] + a[0], p[1], p[2] + a[1]], [p[0] + b[0], p[1], p[2] + b[1]], [p[0] + b[0], p[1] + t, p[2] + b[1]], [i, 0, j], [.2, .1, .07]); tri(rp, rn, rc, [p[0] + a[0], p[1], p[2] + a[1]], [p[0] + b[0], p[1] + t, p[2] + b[1]], [p[0] + a[0], p[1] + t, p[2] + a[1]], [i, 0, j], [.2, .1, .07]); } }
          } else if (small && q.length <= 8) {      // двускатная крыша по длинной стороне
            let L = 0, d = [1, 0]; q.forEach((p, i) => { const w = q[(i + 1) % q.length], l = Math.hypot(w[0] - p[0], w[1] - p[1]); if (l > L) { L = l; d = [(w[0] - p[0]) / l, (w[1] - p[1]) / l]; } });
            const e = [-d[1], d[0]]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of q) { const s = (p[0] - cx) * d[0] + (p[1] - cz) * d[1], t = (p[0] - cx) * e[0] + (p[1] - cz) * e[1]; a0 = Math.min(a0, s); a1 = Math.max(a1, s); b0 = Math.min(b0, t); b1 = Math.max(b1, t); }
            a0 -= .4; a1 += .4; b0 -= .5; b1 += .5; const bm = (b0 + b1) / 2, rh = (b1 - b0) * .36, W = (s, t, h) => [cx + d[0] * s + e[0] * t, y1 - .12 + h, cz + d[1] * s + e[1] * t], c = Math.cos(.62), sn = Math.sin(.62);
            for (const g of [-1, 1]) { const t = g < 0 ? b0 : b1, n = [e[0] * g * sn, c, e[1] * g * sn]; tri(rp, rn, rc, W(a0, t, 0), W(a1, t, 0), W(a1, bm, rh), n, rf); tri(rp, rn, rc, W(a0, t, 0), W(a1, bm, rh), W(a0, bm, rh), n, rf); const s = g < 0 ? a0 + .4 : a1 - .4; tri(rp, rn, rc, W(s, b0 + .5, 0), W(s, b1 - .5, 0), W(s, bm, rh), [d[0] * g, 0, d[1] * g], col); }
          } else { const V = R.map(r => r.map(p => new THREE.Vector2(p[0], p[1]))), F = THREE.ShapeUtils.triangulateShape(V[0], V.slice(1)), all = V.flat(); for (const k of F) tri(rp, rn, rc, ...k.map(i => [all[i].x, y1, all[i].y]), [0, 1, 0], rf); }
          count++;
        }
      }
    }
    this.houseCount = count; if (!count) return;
    const mk = (p, n, c, u, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); const o = new THREE.Mesh(g, m); this.group.add(o); return o; }, F = facades();
    this.glass = [now, old].map((w, i) => { if (!w.P.length) return null; const mat = new THREE.MeshStandardMaterial({ map: i ? F.map2 : F.map, emissiveMap: i ? F.lit2 : F.lit, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: .9, side: THREE.DoubleSide, envMapIntensity: .7 });
    // Вдали окно меньше точки экрана и мерцает при качке: плавно заменяем рисунок окон ровным тёплым светом стены.
    mat.onBeforeCompile = s => {
      const far = 'float wpx=max(length(dFdx(UV)),length(dFdy(UV)))*8.;float wfar=smoothstep(.38,.95,wpx);';
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `{${far.replaceAll('UV', 'vEmissiveMapUv')}vec3 lit=texture2D(emissiveMap,vEmissiveMapUv,.6).rgb;totalEmissiveRadiance*=mix(min(lit,vec3(.8)),vec3(.060,.041,.023),wfar);}`)
        .replace('#include <map_fragment>', `{${far.replaceAll('UV', 'vMapUv')}diffuseColor.rgb*=mix(texture2D(map,vMapUv,.4).rgb,vec3(.66,.655,.65),wfar);}`);
    };
    mk(w.P, w.N, w.C, w.U, mat); return mat; }).filter(Boolean); mk(rp, rn, rc, null, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: THREE.DoubleSide, envMapIntensity: .7 }));
  }
  roads(T, lamps) {
    const deck = [], di = []; let v = 0;
    for (const [t, z, x, y] of T) {
      const o = this.f.xz(TILES.x2lon(x, z), TILES.y2lat(y, z)), a = this.f.xz(TILES.x2lon(x + 1, z), TILES.y2lat(y, z)), b = this.f.xz(TILES.x2lon(x, z), TILES.y2lat(y + 1, z)), G = q => [o[0] + (a[0] - o[0]) * q[0] + (b[0] - o[0]) * q[1], o[1] + (a[1] - o[1]) * q[0] + (b[1] - o[1]) * q[1]];
      for (const f of t.transportation || []) {
        if (f.type !== 2) continue; const c = f.tags.class, w = { motorway: 22, trunk: 18, primary: 15, secondary: 13, tertiary: 11, minor: 8, rail: 9, path: 0, service: 0 }[c]; if (!w) continue; const bridge = f.tags.brunnel === 'bridge';
        for (const r of f.g) {
          const L = r.map(G); let left = 20;
          for (let i = 0; i < L.length - 1; i++) {
            const p = L[i], q = L[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < .5) continue; const dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l;
            if (c !== 'rail') { for (; left < l; left += 38) { const X = p[0] + dx * left - dz * w * .6, Z = p[1] + dz * left + dx * w * .6, k = this.near.pick(this.near.K, X, Z); if (Math.hypot(X, Z) < SIZE * .9 && (bridge || k === LAND.town || k === LAND.road) && lamps.length < 7200) lamps.push(X, bridge ? 17 + 6 : Math.max(.4, this.h(X, Z)) + 7, Z); } left -= l; }
            if (bridge && this.tver && c !== 'rail' && TV.bridges.some(B => { const g = tverGeo(this.f, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2), u = [B.b[0] - B.a[0], B.b[1] - B.a[1]], t = ((g[0] - B.a[0]) * u[0] + (g[1] - B.a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2); return t > -.2 && t < 1.2 && Math.hypot(g[0] - B.a[0] - u[0] * t, g[1] - B.a[1] - u[1] * t) < 30; })) continue;
            if (bridge) {                     // пролёты над водой, опоры через 60 м
              const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, over = Math.max(...[0, .25, .5, .75, 1].map(k => -this.near.at(this.near.D, p[0] + dx * l * k, p[1] + dz * l * k))); if (over < 12 || Math.hypot(mx, mz) > SIZE) continue;
              const box = (cx, cy, cz, sx, sy, sz) => { const h = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed(), M = new THREE.Matrix4().makeRotationY(-Math.atan2(dz, dx)).setPosition(cx, cy, cz); h.applyMatrix4(M); deck.push(h); };
              box(mx, 16, mz, l + .6, 1.7, w); for (const g of [-1, 1]) box(mx - dz * g * w / 2, 17.4, mz + dx * g * w / 2, l + .6, 1.1, .25);
              const n = Math.max(1, Math.round(l / 62)); for (let k = 0; k <= n; k++) { const X = p[0] + dx * l * k / n, Z = p[1] + dz * l * k / n; if (this.clearOf(X, Z, 17)) box(X, 6, Z, 3.4, 19, w * .82); }
            }
          }
        }
      }
    }
    if (deck.length) this.group.add(new THREE.Mesh(THREE.mergeGeometries(deck), new THREE.MeshStandardMaterial({ color: this.paint === 'snow' ? 0xb4b9be : 0xa5a29a, roughness: .9 })));
    if (lamps.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3)); this.lamps = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), size: 9, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.7, 1.3, .85), fog: true })); this.lamps.visible = false; this.lamps.frustumCulled = false; this.group.add(this.lamps); }
  }
  clearOf(x, z, r) { return this.gap(x, z) > r; }
  gap(x, z) { const L = this.swim?.length > 3 ? this.swim : this.line; let m = 1e9; for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return m; }
  night(k) { for (const s of this.signs || []) s.m.emissiveIntensity = k * .2; for (const m of this.glass || []) m.emissiveIntensity = k * 1.5; if (this.lit) this.lit.value = k * .5; if (this.sign) this.sign.color.setRGB(lerp(.55, 4.2, k), lerp(.02, .28, k), lerp(.015, .14, k)); if (this.lamps) { this.lamps.visible = k > .02; this.lamps.material.opacity = k; } }
  dispose() { this.group.traverse(o => { o.geometry?.dispose(); for (const m of o.material ? [o.material].flat() : []) { for (const n of ['map', 'emissiveMap']) if (m[n] && m[n] !== glow && !(facade && Object.values(facade).includes(m[n]))) m[n].dispose(); m.dispose(); } }); }
  // то, что ждёт от берега сборка из игры
  update() { } evening() { } visibility() { }
}

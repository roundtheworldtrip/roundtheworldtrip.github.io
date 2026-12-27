// Мир: рельеф дна и островов, ветер с порывами, спектр волн.
// Одни и те же функции используют картинка, физика и эхолот, поэтому они не расходятся.
'use strict';
const SIZE = 2400, HN = 1024;            // участок 1,6 × 1,6 км
const KN = 1.9438;                      // м/с -> узлы
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function hash2(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v) * 2 - 1;
}
function fbm(x, y, o) { let s = 0, a = .5; for (let k = 0; k < o; k++) { s += a * vnoise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s; }

// ---------- рельеф ----------
const ISLES = [
  { x: 450, z: 150, r: 185, h: 78 }, { x: 590, z: 10, r: 125, h: 50 }, { x: 345, z: 300, r: 105, h: 40 },
  { x: 262, z: -240, r: 46, h: 17 }, { x: 318, z: -262, r: 22, h: 8 },
  { x: -120, z: 700, r: 210, h: 95 }, { x: 190, z: 720, r: 190, h: 80 },
  { x: -480, z: -420, r: 60, h: 24 },
];
const SHOAL = { x: 120, z: 150, r: 62 };
const GATE = { x: 210, z: 85, dx: .811, dz: -.585 };   // проход в подводной гряде между мелью и островом
// Санторини: полумесяц, внутри которого была кальдера. Обрыв смотрит на восток, к солнцу, у подножия сразу глубоко.
// s: метры вдоль обрыва от середины (минус на север), d: метры от уреза воды в глубь острова.
const SANT = { x: -130, z: 215, r: 165, span: 1.28, h: 86, port: 62, v0: -128, v1: 118 };
const santPos = (s, d) => { const a = Math.PI + -s / SANT.r, r = santRim(s) + d; return [SANT.x + Math.cos(a) * r, SANT.z + Math.sin(a) * r]; };
const santRim = s => SANT.r + 13 * fbm(s * .021 + 7, 3.3, 2) + 5 * fbm(s * .085, 9.1, 2);
const santVil = s => smooth(SANT.v0 - 22, SANT.v0 + 8, s) * (1 - smooth(SANT.v1 - 8, SANT.v1 + 22, s));   // где стоит город, склон положе
[SANT.px, SANT.pz] = santPos(SANT.port, -4);
function sant(x, z) {                    // высота, а также принадлежит ли точка этому острову
  const dx = x - SANT.x, dz = z - SANT.z, R = Math.hypot(dx, dz); if (R < 90 || R > 430 || dx > 40) return null;
  const a = wrapPi(Math.atan2(dz, dx) - Math.PI), k = Math.abs(a) / SANT.span; if (k > 1.3) return null;
  const s = -a * SANT.r, d = R - santRim(s), t = 1 - smooth(.62, 1.02, k), H = SANT.h * t * (1 + .10 * fbm(s * .03 + 20, 1, 2)), v = santVil(s);
  const w = 12 + (lerp(24, 47, v) - 12) * t, D = 36 + 118 * t, u = clamp(d / w, 0, 1);
  let p; if (d < 0) p = d * .95; else if (d < w) { const f = lerp(Math.pow(u, .82), u < .36 ? u / .36 * .54 : .54 + (u - .36) / .64 * .46, v); const gl = 1 - Math.abs(fbm(s * .055 + 3, u * .7, 3)) * 2.6, e = Math.sin(u * Math.PI) * t;   // промоины сверху вниз и уступы
    p = H * f; p += e * ((1 - v * smooth(.42, .56, u) * .93) * (-9 * Math.max(0, gl) ** 3 + 7 * fbm(s * .13, u * 2.6, 3)) + (1 - v * smooth(.42, .56, u)) * 2.6 * Math.sin(p * .42 + 3 * fbm(s * .04, 8, 2))); p = Math.max(p, d * .55); }
  else { const o = (d - w) / D; p = o < 1 ? H * Math.pow(1 - o, 1.25) * (1 + .35 * smooth(0, .4, o) * fbm(x * .022, z * .022, 4)) : -(d - w - D) * .13; }
  if (Math.abs(s - SANT.port) < 24 && d > -9 && d < 4) p = Math.max(p, 1.25);      // причал под городом
  if (k > 1) p -= (k - 1) * SANT.span * SANT.r * .3;
  return { p, in: k < 1.22 && d > -26 && d < w + D + 42, s, d };
}
function bedRaw(x, z) {
  let h = -15 + 6 * fbm(x * .006, z * .006, 3) + 1.2 * fbm(x * .03, z * .03, 2);
  const wob = fbm(x * .011 + 5, z * .011, 4), rough = fbm(x * .035, z * .035 + 40, 4);
  for (const s of ISLES) {
    const d = Math.hypot(x - s.x, z - s.z), e = 1 + .55 * wob - d / s.r;
    const p = e > 0 ? s.h * Math.pow(e, 1.35) * (1 + .9 * rough) + Math.min(e * 14, 1.1) : e * s.r * .115;
    h = Math.max(h, p) + 0; 
  }
  const sa = sant(x, z); if (sa) h = Math.max(h, sa.p);
  const g = Math.exp(-((x - SHOAL.x) ** 2 + (z - SHOAL.z) ** 2) / (SHOAL.r * SHOAL.r * .5));
  h = Math.max(h, lerp(h, -.75 + .25 * rough, Math.min(1, g * 1.25)));
  // гряда: идёт от мели к острову, посередине прорезан проход глубиной около 3,5 м
  const al = (x - GATE.x) * GATE.dx + (z - GATE.z) * GATE.dz, ac = -(x - GATE.x) * GATE.dz + (z - GATE.z) * GATE.dx;
  if (al > -130 && al < 130) { const rg = Math.exp(-ac * ac / 420) * smooth(130, 100, Math.abs(al)); const top = lerp(-3.6, -1.0 + .35 * rough, smooth(11, 24, Math.abs(al))); h = Math.max(h, lerp(h, top, Math.min(1, rg * 1.15))); }
  const edge = smooth(640, 780, Math.max(Math.abs(x), Math.abs(z)));
  return lerp(h, -18, edge);
}
const bedData = new Float32Array(HN * HN);
bedData.fill(-12); if (0) for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) bedData[j * HN + i] = bedRaw(((i + .5) / HN - .5) * SIZE, ((j + .5) / HN - .5) * SIZE);
function bed(x, z) {                    // та же билинейная выборка, что и у видеокарты
  const u = clamp((x / SIZE + .5) * HN - .5, 0, HN - 1.001), v = clamp((z / SIZE + .5) * HN - .5, 0, HN - 1.001);
  const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * HN + i;
  return lerp(lerp(bedData[o], bedData[o + 1], a), lerp(bedData[o + HN], bedData[o + HN + 1], a), b);
}
// За мысом зыбь с пролива постепенно стихает. Тот же коэффициент в water.js.
let corsica = false;
function exposure(x, z) {
  return corsica ? 1 - .85 * smooth(-540, 160, x) * (1 - smooth(-10, 125, z)) : 1;
}
const shoreAtt = d => .12 + .88 * smooth(.2, 5, d);   // у берега волна ниже

// ---------- ветер ----------
// Ветер дует с севера (от −z к +z). Порывы — пятна, которые едут вместе с ветром и видны на воде.
const Wind = { base: 11 / KN, target: 11 / KN, shift: 0, burst: 0 };
function gust(x, z, t) {
  const zz = z - t * 5.2;
  const s = Math.sin(x * .021 + zz * .013 + 1.3) * Math.sin(zz * .017 - x * .008 + .6) + .55 * Math.sin(x * .043 - zz * .031 + 2.1) * Math.sin(zz * .047 + x * .019);
  return 1 + .26 * s;
}
const GUST_GLSL = `float gust(vec2 p,float t){float zz=p.y-t*5.2;float s=sin(p.x*.021+zz*.013+1.3)*sin(zz*.017-p.x*.008+.6)+.55*sin(p.x*.043-zz*.031+2.1)*sin(zz*.047+p.x*.019);return 1.+.26*s;}`;
function windAt(x, z, t) {              // вектор: куда дует
  const v = Wind.base * gust(x, z, t) * (1 + Wind.burst) * (.66 + .34 * exposure(x, z));
  const a = .10 * Math.sin(t * .021) + .05 * Math.sin(t * .067 + 1) + Wind.shift;
  return { x: Math.sin(a) * v, z: Math.cos(a) * v, speed: v, from: Math.PI * 2 - a };
}

// ---------- волны ----------
const NW = 48, G = 9.81;
const CASC = [{ L: 251, a: 5.2, b: 130 }, { L: 41, a: .95, b: 5.2 }, { L: 7.3, a: .11, b: .95 }];
{
  const r = rng(20261224);
  for (const c of CASC) {
    c.w = [];
    const kA = 2 * Math.PI / c.b, kB = 2 * Math.PI / c.a, dk = 2 * Math.PI / c.L, ln = Math.log(kB / kA);
    for (let i = 0; i < NW; i++) {
      const k0 = kA * Math.exp(ln * (i + r()) / NW);
      const spread = lerp(.42, 1.15, smooth(.2, 8, k0));
      const th = (r() + r() + r() - 1.5) * 1.35 * spread + .12;
      let kx = Math.round(Math.sin(th) * k0 / dk), kz = Math.round(Math.cos(th) * k0 / dk);
      if (!kx && !kz) kz = 1;
      kx *= dk; kz *= dk; const k = Math.hypot(kx, kz);
      c.w.push({ kx, kz, k, om: Math.sqrt(G * k), ph: r() * 6.283, amp: 0, ln });
    }
  }
}
function setSea(windMs) {               // высота волны зависит от ветра
  const kn = windMs * KN, lp = clamp(5 + kn * (kn > 20 ? 2.2 : 1.75), 8, 90), kp = 2 * Math.PI / lp;
  for (const c of CASC) for (const w of c.w) {
    const S = .5 * .0081 / (w.k ** 3) * Math.exp(-1.25 * (kp / w.k) ** 2) * (1 + 1.1 * Math.exp(-((w.k / kp - 1) ** 2) / .08));
    w.amp = Math.sqrt(2 * S * w.k * w.ln / NW) * (c === CASC[2] ? clamp(.45 + kn * .045, .6, 1.7) : 1);
  }
  Sea.hs = .0256 * lp;
}
const Sea = { hs: .5 };
setSea(Wind.base);
function displ(x, z, t) {
  let dx = 0, y = 0, dz = 0;
  for (let c = 0; c < 2; c++) for (const w of CASC[c].w) {
    const p = w.kx * x + w.kz * z - w.om * t + w.ph, s = Math.sin(p) * w.amp;
    dx -= w.kx / w.k * s; dz -= w.kz / w.k * s; y += Math.cos(p) * w.amp;
  }
  return [dx, y, dz];
}
function waveH(x, z, t) {
  const at = shoreAtt(-bed(x, z)) * exposure(x, z); let px = x, pz = z, d;
  for (let i = 0; i < 3; i++) { d = displ(px, pz, t); px = x - d[0] * at; pz = z - d[2] * at; }
  return d[1] * at;
}

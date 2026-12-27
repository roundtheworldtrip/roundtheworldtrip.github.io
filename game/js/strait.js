// Южная Корсика. Сценическая карта Бонифачо, сжатая до размеров игровой акватории.
// X на восток, Z на юг. Вход с запада, справа полуостров, слева Мадонетта.
'use strict';
const BON = {
  head: -378, quay: 603,
  entrance: { x: -700, z: 153, psi: 61 * RAD },
  coast: { x: 476, z: 386, psi: 279 * RAD },
  preview: { x: 18, z: 384, psi: 88 * RAD },
  berth: { x: 496, z: -107.5, psi: 102 * RAD },
  route: [[-700, 153], [-496, 40], [-341, -52], [-196, -115], [8, -169],
    [172, -185], [304, -169], [429, -121], [507, -105]],
  marks: [[-452, -51, 'R'], [-397, 59, 'G'], [-99, -202, 'R'], [-67, -88, 'G'],
    [238, -232, 'R'], [238, -109, 'G']],
  // Северная кромка фьорда с боковыми бухтами.
  north: [[-800, -234], [-650, -130], [-579, -44], [-539, -52], [-451, -132],
    [-365, -192], [-268, -224], [-190, -422], [-149, -462], [-106, -327], [-67, -256],
    [3, -246], [72, -467], [107, -414], [151, -313], [205, -294], [291, -277],
    [386, -260], [454, -252], [502, -227], [603, -202], [800, -180]],
  // Сторона цитадели и причалы.
  inner: [[-378, 82], [-355, 47], [-324, 30], [-257, 5], [-162, -21], [-93, -49],
    [4, -78], [110, -93], [195, -83], [242, -76], [308, -67], [409, -45],
    [516, -27], [603, -27], [800, -34]],
  // Известняковая стена со стороны пролива.
  outer: [[-378, 82], [-360, 149], [-315, 185], [-217, 207], [-142, 203], [-68, 238],
    [3, 240], [83, 223], [168, 237], [233, 255], [311, 221], [415, 191],
    [508, 202], [593, 255], [675, 338], [762, 315], [800, 369]],
  rock: { x: 405, z: 248, r: 14 },
  // Прямые линии свайных причалов. Здесь и в сцене используем один список.
  piers: [
    [282, -274, 58, 1], [355, -266, 69, 1], [425, -257, 63, 1], [491, -240, 56, 1],
    [548, -221, 51, 1], [340, -49, 42, -1], [402, -38, 38, -1], [559, -22, 38, -1]
  ]
};

// Длинный путь идёт с востока под утёсами. На западном плече
// есть место разогнаться перед оверштагом и выйти к первой паре буёв.
BON.coastal = [[BON.coast.x,BON.coast.z],[230,345],[-18,320],[-277,270],
  [-487,219],[-653,166],...BON.route.slice(1)];

function coastLine(points, x) {
  let i = 0;
  while (i + 2 < points.length && x > points[i + 1][0]) i++;
  const [a, u] = points[i], [b, v] = points[i + 1];
  return lerp(u, v, clamp((x - a) / (b - a), 0, 1));
}
function bonSection(x) {
  const wild = 1 - smooth(130, 258, x), noise = fbm(x * .042, 3.2, 4);
  return {
    x,
    north: coastLine(BON.north, x) + wild * (11 * noise + 8 * Math.sin(x * .048)),
    inner: coastLine(BON.inner, x) + wild * smooth(-378, -330, x) * fbm(x * .037, 8, 4) * 11,
    outer: coastLine(BON.outer, x) + smooth(-378, -342, x) * (noise * 14 + Math.sin(x * .08) * 2),
    crest: (54 + 4.2 * Math.sin(x * .013) + 2 * noise + 3 * Math.cos(x * .039)) * (.63 + .37 * smooth(-378, -208, x))
  };
}

function bonHeight(p, z) {
  const { x, inner, outer, north, crest } = p;
  const n = north - z, d = Math.min(z - inner, outer - z, x - BON.head);
  const oldTown = smooth(-64, 210, x), port = smooth(180, 260, x);
  const end = Math.min(x - BON.quay, z - north + 2, inner - z + 2);
  if (end > 0) return 1.53 + smooth(30, 230, end) * 26;
  if (n >= 0) {
    const hill = (26 + 51 * smooth(0, 180, n) + 31 * fbm(x * .012, z * .012, 4)) * smooth(0, 53, n);
    return lerp(hill, 1.55 + hill * smooth(34, 188, n), port);
  }
  if (d >= 0) {
    const fromPort = z - inner, ledge = 1.55 + (crest - 1.55) * smooth(29, 100, fromPort);
    const hill = crest * smooth(0, 73, fromPort);
    const h = lerp(hill, ledge, oldTown);
    // Внешнюю стену рисуем объёмной сеткой с нависающей верхней кромкой.
    return h * smooth(0, 12, outer - z) * smooth(BON.head, BON.head + 9, x);
  }
  const stack = BON.rock, dist = Math.hypot((x - stack.x) * .79, z - stack.z) - stack.r;
  const shore = Math.min(-d, -n, dist, z < inner && z > north ? BON.quay - x : Infinity);
  const inside = smooth(-505, -183, x) * (1 - smooth(-12, 127, z));
  const rough = fbm(x * .021, z * .021, 3);
  const basin = lerp(-18 + 4 * rough, -6.8 + 1.6 * rough, inside);
  let h = Math.max(basin, -shore * lerp(.55, 1.5, port * inside));
  if (dist < 0) h = Math.max(h, Math.min(20, -dist * 2.3));
  if (x > 248 && z < 0) {
    for (const [px, pz, len, side] of BON.piers) {
      const along = (z - pz) * side;
      if (along > 0 && along < len && Math.abs(px - x) < 1.6) h = Math.max(h, .45);
    }
  }
  return h;
}

// Положение лодок и размеры причалов совпадают в сцене,
// на планшете и при контакте с кранцами. Оконечности яхт скруглены.
function marinaPlan() {
  const rand = rng(52719);
  return BON.piers.map(([x,z,len,side]) => {
    const boats = [], edge = side === 1 ? 'north' : 'inner';
    for (const dir of [-1,1]) {
      const quay = Math.max(...[0,7,15].map(d => (bonSection(x+d*dir)[edge]-z)*side));
      const first = Math.max(10,quay+4.4);
      for (let i=first; i<len-2.6; i+=5.76) {
        if (rand()<.14) continue;
        const sail = rand()<.73, scale = (sail ? .81 : .72)+rand()*.36;
        const offset = 2.17+4.5*scale;
        boats.push({dir, sail, scale, x:dir*offset, z:side*i, yaw:-dir*Math.PI/2+(rand()-.5)*.084});
      }
    }
    return {x,z,len,side,boats};
  });
}
const MARINA = marinaPlan();

function bonFenders(s) {
  if (s.x<257 || s.x>572 || s.z<-285 || s.z>0 || s.mooring) return;
  const u = Math.sin(s.psi), v = Math.cos(s.psi);
  // Несколько сечений корпуса вместо одного теста глубины под килем.
  // Гасим нормальную составляющую скорости, без остановки скольжения вдоль борта.
  const touch = (dx,dz,r,arm) => {
    const d2 = dx*dx+dz*dz;
    if (d2>=r*r || d2<1e-10) return;
    const d = Math.sqrt(d2), nx = dx/d, nz = dz/d;
    const fore = u*nx-v*nz, side = v*nx+u*nz;
    const speed = fore*s.u+side*(s.v+arm*s.r);
    s.x += (r-d)*nx; s.z += (r-d)*nz;
    if (speed<0) {
      const twist = side*arm;
      const impulse = -1.08*speed/(1+twist*twist/11);
      s.u += fore*impulse;
      s.v += side*impulse;
      s.r += twist*impulse/11;
    }
    s.contact = 2.5;
  };
  for (const p of MARINA) {
    if (Math.abs(s.x-p.x)>20 || Math.abs(s.z-p.z-p.side*p.len*.5)>p.len*.5+6) continue;
    for (const arm of [-2.7,-1.23,.25,1.73,3.2]) {
      const dx = s.x-p.x+arm*u, dz = s.z-p.z-arm*v;
      const beam = arm>3 ? .61 : arm>1 ? .97 : 1.12;
      touch(dx,dz-p.side*clamp(dz*p.side,0,p.len),1.42+beam,arm);
      for (const b of p.boats) {
        const lateral = dz-b.z;
        if (Math.abs(lateral)>3.5) continue;
        const tip = (dx-b.x)*b.dir;
        const along = tip-clamp(tip,-3.1*b.scale,4.27*b.scale);
        touch(b.dir*along,lateral,1.68*b.scale+beam,arm);
      }
    }
  }
}

function bonBed() {
  const data = new Float32Array(HN * HN), dx = SIZE / HN;
  for (let i = 0; i < HN; i++) {
    const section = bonSection((i + .5) * dx - SIZE / 2);
    for (let j = 0; j < HN; j++) data[j * HN + i] = bonHeight(section, (j + .5) * dx - SIZE / 2);
  }
  return data;
}

// Следуем фарватеру с упреждением, используя обычный руль. При отклонении
// от оси пути целимся немного на ветер, компенсируя боковой снос яхты.
class Passage {
  constructor(coastal = false) {
    this.line = coastal ? BON.coastal : BON.route;
    this.tack = coastal ? this.line.length - BON.route.length : -1;
    this.leg = 0; this.arrived = false;
  }
  course(s) {
    const line = this.line, last = line.length - 1;
    let reach = 42 + Math.max(0, s.u) * 5, target;
    for (let i = this.leg; i < last; i++) {
      const [x, z] = line[i], [X, Z] = line[i + 1], dx = X - x, dz = Z - z, len = Math.hypot(dx, dz);
      const f = i === this.leg ? clamp(((s.x - x) * dx + (s.z - z) * dz) / (len * len), 0, 1) : 0;
      if (f >= 1 && i === this.leg && i < last - 1) { this.leg++; continue; }
      const u = Math.min(1, f + reach / len);
      target = Math.atan2(x + dx * u - s.x, s.z - z - dz * u);
      if (u < 1 || i === last - 1 || i + 1 === this.tack) break;
      reach -= len * (1 - f);
    }
    // Последние 45 метров проходим по инерции. До отдачи швартовов
    // запоминается исходное положение стакселя и рифов у игрока.
    const d = Math.hypot(BON.berth.x - s.x, BON.berth.z - s.z);
    s.approach = 1 - smooth(2, 45, d);
    this.arrived = d < 2.7 || s.x >= BON.berth.x && d < 7;
    const drift = clamp(Math.atan2(s.v, Math.max(.8, s.u)), -.17, .17);
    // Выходим немного на ветер заранее, пока руль ещё эффективен.
    const lead = .082 * smooth(9,16,s.tws) * (1-smooth(8,45,d));
    return wrapPi(target - drift - lead);
  }
}

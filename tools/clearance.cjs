// Проверка деформированной сетки в системе координат лодки.
// CLEARANCE=1 node tools/test-motion.cjs --cold
// CLEARANCE=1 node tools/test-interior.cjs --rain --all
// Выборка вершин и простые объёмы предметов дают кадры для просмотра.
// Это диагностика, касание одежды само по себе не означает ошибку.
const { T, c, m, d, g, TBL, TOP, WHEEL, HATCH } = require('./scene.cjs');
const G = d.galley, vec = new T.Vector3(), sampled = new WeakMap(), records = new Map();
const every = Number(process.env.EVERY || 5);
if (!Number.isInteger(every) || every < 1) throw Error('EVERY должно быть целым положительным числом');
let frame = 0, contacts = 0, lastContact = -1;
let label, name, who, time, phase;

function points(man) {
  if (sampled.has(man)) return sampled.get(man);
  const pts = [];
  for (const mesh of man.mesh) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const stride = mesh.name === 'Body' ? 23 : mesh.name === 'Pompom' ? 241 : 113;
    for (let i = 0; i < position.count; i += stride) {
      let j = 0;
      for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, j)) j = k;
      const bone = mesh.skeleton.bones[skinIndex.getComponent(i, j)].name;
      pts.push({ mesh, i, position, part: mesh.name === 'Body' ? bone.replace(/Hand.*/, 'Hand') : mesh.name });
    }
  }
  sampled.set(man, pts);
  return pts;
}
// Внутри обода ожидаемо находятся пальцы, которые его обхватывают.
function hit(key, depth) {
  if (depth <= .001 || (key === 'rim' && name.endsWith('Hand'))) return;
  if (frame !== lastContact) { contacts++; lastContact = frame; }
  const id = [label, who, key, name.replace(/Left|Right/, '')].join(' ');
  let r = records.get(id);
  if (!r) { r = { max: 0, n: 0 }; records.set(id, r); }
  if (r.last !== frame) { r.last = frame; r.n++; }
  if (r.max < depth) Object.assign(r, { max: depth, time, part: name, xyz: vec.toArray(), phase });
}
function scan(p) {
  who = p === c ? 'шкоты' : 'руль';
  for (const pt of points(p.man)) {
    pt.mesh.applyBoneTransform(pt.i, vec.fromBufferAttribute(pt.position, pt.i)).applyMatrix4(pt.mesh.matrixWorld);
    name = pt.part;
    const { x, y, z } = vec, a = Math.abs(x);
    if (a > .32 && a < .62 && z > .90 && z < 3.20 && y > .22 && y < .566) {
      // Бёдра и ягодицы плотно прилегают к сиденью, ткань при этом сминается.
      const seat = /Hips|UpLeg/.test(name) ? .02 : 0;
      hit('bench', Math.min(a - .32, .62 - a, z - .90, 3.20 - z, y - .22, .566 - y - seat));
    }
    if (z > 1.39 && z < 2.01 && a < .199 && y > .24 && y < .89) {
      if (y > .845) hit('table', Math.min(.195 - a, .295 - Math.abs(z - TBL.z), TBL.y - y, y - .846));
      if (a < .04 && Math.abs(z - TBL.z) < .04) hit('leg', .026 - Math.hypot(x, z - TBL.z));
    }
    if (Math.abs(z - WHEEL.z) < .017)
      hit('rim', .0155 - Math.hypot(Math.hypot(x, y - WHEEL.y) - WHEEL.r, z - WHEEL.z));
    if (y > .29 && y < 1.09 && a < .06 && z > 2.14 && z < 2.28)
      hit('pedestal', .045 - Math.hypot(x, z - 2.21));

    if (z > 1.05) continue;
    if (z > .83 && z < .997 && y > .54 && y < 1.27) {
      if (G.open > .98) hit('door', Math.min(y - .54, 1.27 - y, z - .83, .997 - z, a - HATCH.jamb));
      else if (z > .89) hit('wall', Math.min(y - .54, 1.27 - y, z - .89, .997 - z));
    }
    if (z < .93 && y > 1.235 && y < 1.375) {
      const open = G.open > .98;
      hit('roof', Math.min(y - 1.235, 1.375 - y, .93 - z, open ? Math.max(a - HATCH.x, HATCH.z - z) : 1));
    }
    if (y < TOP && z > .28 && z < .855) hit('counter', Math.min(a - .425, TOP - y, .855 - z, z - .28));
    if (z > .8 && z < .955 && y < .535 && y > -.2) hit('sill', Math.min(.535 - y, .955 - z, z - .80));
    if (z > .59 && z < .89 && y < .36 && y > -.06 && a < .207) {
      for (let j = 0; j < 3; j++)
        hit('stair', Math.min(.015 - Math.abs(y + .034 - j * .185), .064 - Math.abs(z - .663 - j * .076)));
    }
    if (y > 1.285 && y < 1.42 && z > .65 && z < .83) {
      for (const l of [g.main, g.jibR])
        hit('drum', Math.min(.060 - Math.hypot(x - l.wx, z - l.wz), 1.42 - y, y - 1.285));
    }
  }
}
function check(action, t) {
  frame++;
  if (frame % every) return;
  label = action;
  time = t;
  phase = [G.sit, G.down, G.turn, c.wk, c.k, m.dn].map(n => n.toFixed(2)).join('/');
  scan(c);
  scan(m);
}
process.on('exit', () => {
  console.log('Кадры с возможным пересечением', contacts, 'из', Math.floor(frame / every));
  console.log('Сцена, роль, предмет, часть тела, мм, кадры, кость, с, xyz, посадка/трап/поворот/лебёдка/борт/рулевой');
  for (const [id, r] of [...records].sort()) {
    console.log(id, Math.round(r.max * 1000), r.n, r.part, r.time.toFixed(2),
      r.xyz.map(n => n.toFixed(3)).join('/'), r.phase);
  }
});
module.exports = check;

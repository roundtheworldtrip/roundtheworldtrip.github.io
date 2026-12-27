// node tools/test-interior.cjs [--standalone] [--cold|--rain] [--all]
// С настоящими скелетами, посудой и клипами. Без WebGL и загрузки текстур.
const assert = require('node:assert/strict');
const clearance = process.env.CLEARANCE && require('./clearance.cjs');
const { b, c, m, d, g, T, BITE, TBL, TOP, coat } = require('./scene.cjs');

const galley = d.galley, vec = new T.Vector3(), other = vec.clone(), rot = new T.Quaternion();
let time = 0, cooks = 0, cuts = 0, climbs = 0;
const clips = new Set();
function frame(dt) {
  time += dt;
  d.step(dt, 'day');
  c.update(g.sim, time, dt);
  m.update(g, time, dt);
  b.g.updateMatrixWorld(true);
  if (clearance) clearance(!galley.on ? d.crew.state : galley.sit > 0 ? 'rise' :
    galley.down === 0 ? 'serve' : galley.down < 1 ? 'stairs' :
      galley.turn < 0 ? 'cook' : galley.turn > 0 ? 'wash' : 'store', time);
  if (galley.blade) {
    vec.set(0, 0, .118).applyQuaternion(galley.knife.quaternion).add(galley.knife.position);
    assert.ok(vec.distanceTo(galley.blade.tip) < .001, 'нож оторвался от линии среза');
    assert.ok(vec.y >= TOP + .084, 'нож прошёл сквозь доску');
    if (vec.y < TOP + .087) cuts++;
  }
  if (galley.use) {
    assert.ok(galley.spoon.position.distanceTo(galley.use.tip) < .001, 'лопатка отклонилась от цели');
    cooks++;
  }
  if (galley.down > .3 && galley.down < .8) {
    assert.ok(!b.boards.visible && b.slider.position.z <= -.49, 'проход не открыт');
    for (const h of galley.hands) for (const {o} of h.items) {
      const {x, y, z} = o.position;
      if (y < 1.28 && z > .83 && z < .97) assert.ok(Math.abs(x) < .157, 'посуда задевает косяк');
    }
    climbs++;
  }
  for (const e of [d.crew, d.me]) {
    const p = e.p, man = p.man;
    for (const {k} of p.arm) {
      const hand = man.P[k + 'Hand'], elbow = man.P[k + 'ForeArm'];
      assert.ok(Number.isFinite(hand.lengthSq() + elbow.lengthSq()), 'неверное положение руки');
      if (e.state !== 'eat' || !e.clip || e.meal.pocket) continue;
      vec.copy(elbow).applyMatrix4(p.g.matrix);
      if (Math.abs(vec.x) < .19 && Math.abs(vec.z - TBL.z) < .29)
        assert.ok(vec.y > TBL.y, 'локоть прошёл сквозь стол');
    }
    if (e.clip === 'stir') clips.add(e.clip);
    const contact = e.clip && BITE[e.clip].m;
    if (!contact || e.ct < contact[0] || e.ct > contact[1]) continue;
    const h = e.hand1(e.meal.F.by === 'fork' ? 1 : -1), k = h.s > 0 ? 'Left' : 'Right';
    rot.copy(man.H[k].inv).invert().premultiply(man.D[k + 'Hand']);
    e.tipIn(h, e.tool(h), vec).applyQuaternion(rot).add(man.P[k + 'Hand']);
    assert.ok(vec.distanceTo(p.lips(other, 0, 0, 0)) < .035, 'еда не у губ');
    clips.add(e.clip);
  }
}
m.sit = m.has = true;
m.level = .6;
for (let n = 0; n < 120; n++) frame(1 / 24);
const menu = [['borsch', 1, 24], ['apple', -1, 30], ['eggs', 1, 30], ['board', -1, 24]];
if (process.argv.includes('--all')) menu.push(['oats', 1, 24], ['syrniki', -1, 24],
  ['penne', 1, 24], ['fish', -1, 24], ['pelmeni', 1, 24], ['sandwich', -1, 24]);
for (const [key, side, fps] of menu) {
  g.sim.awa = -side;
  for (let n = 0; n < 9 * fps && c.k !== side; n++) frame(1 / fps);
  assert.equal(c.k, side);
  assert.equal(d.serve(key), key);
  for (let n = 0; n < 160 * fps && d.active; n++) frame(1 / fps);
  assert.ok(!d.active && !b.cleared && !galley.shelf.children.length, 'посуду не убрали');
  assert.ok(m.has && c.mug.visible && c.bot.visible, 'напитки не вернулись на стол');
}
assert.ok(cooks && cuts && climbs);
assert.deepEqual([...clips].sort(), ['bite1', 'bite2', 'bite3', 'fork1', 'fork2', 'pick1', 'pick2', 'spoon', 'stir']);
console.log('Камбуз, трап и еда проверены', coat, menu.length, 'блюд,', Math.round(time), 'секунд симуляции');

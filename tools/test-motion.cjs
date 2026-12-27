// node tools/test-motion.cjs [--standalone | --cold | --rain]
// Палуба, обе роли, вид от первого лица. Для камбуза и еды см. test-interior.cjs.
const assert = require('node:assert/strict');
const clearance = process.env.CLEARANCE && require('./clearance.cjs');
const { b, c, m, d, g, T, WHEEL, TBL, Acts, Game, Swap, Watch, Onboard, camera, Day, coat } = require('./scene.cjs');
const s = g.sim, dt = 1 / 30;
Object.setPrototypeOf(g, Game.prototype);
Object.assign(g, {
  swap: new Swap(g), onboard: new Onboard(g), eye: new T.Vector3(), cq: new T.Quaternion(),
  cam: new T.PerspectiveCamera(76, .46), fov: 76, snap: true, view: 'crew',
  look: { p: -.22, y: 0, ty: 0, tp: -.22 }, day: { after() {} }, traded() {}, swapped() {}, camera
});
c.watch = new Watch();
s.jib = s.sheet = .6;
const pos = new T.Vector3(), mouth = pos.clone(), finger = pos.clone(), previous = new Map();
let frames = 0, cmd = [0, 0];
const seen = new Set();

function hands(p) {
  const full = p.man.fp.filter(mesh => !mesh.material.transparent);
  // Нельзя принимать за руку пустую выборку из сетки головы.
  const sides = new Set();
  for (const mesh of full) {
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    for (const i of mesh.geometry.index.array) {
      for (let j = 0; j < 4; j++) {
        const name = mesh.skeleton.bones[skinIndex.getComponent(i, j)].name;
        if (skinWeight.getComponent(i, j) > .5 && name.includes('Hand')) sides.add(name.split('Hand')[0]);
      }
    }
  }
  assert.deepEqual([...sides].sort(), ['Left', 'Right'], 'нет обеих непрозрачных кистей');
}

function check(p, action) {
  const man = p.man;
  man.face(mouth, 0, .01, -.072).applyMatrix4(p.g.matrix);
  for (const side of ['Left', 'Right']) {
    for (const joint of ['Hand', 'ForeArm', 'UpLeg', 'Leg', 'Foot']) {
      const bone = side + joint;
      pos.copy(man.P[bone]).applyMatrix4(p.g.matrix);
      const where = action + ' / ' + bone + ' / ' + frames;
      assert.ok(Number.isFinite(pos.lengthSq() + man.D[bone].lengthSq()), where);
      // В момент смены вахты следим за человеком, а не за должностью.
      const last = previous.get(man.B[bone]);
      if (last) assert.ok(last.distanceTo(pos) < 4 * dt, 'скачок ' + where);
      previous.set(man.B[bone], (last || pos.clone()).copy(pos));
      const {x, y, z} = pos;
      if (Math.abs(x) < .197 && Math.abs(z - TBL.z) < .297)
        assert.ok(y > TBL.y + .012 || y < TBL.y - .055, 'столешница ' + where);
      if (joint === 'Foot' && Math.abs(x) > .32 && Math.abs(x) < .62 && z > .9 && z < 3.2)
        assert.ok(y > .566, 'стопа в скамье ' + where);
      if (joint.includes('Leg')) {
        const rim = Math.hypot(Math.hypot(x, y - WHEEL.y) - WHEEL.r, z - WHEEL.z);
        assert.ok(rim > .06, 'колено или бедро на ободе ' + where);
      }
      if (joint === 'Hand') assert.ok(pos.distanceTo(mouth) > .105, 'запястье в лице ' + where);
    }
    for (const name of ['Index3', 'Middle3']) {
      man.tip(finger, side, name);
      assert.ok(finger.distanceTo(mouth) > .070, 'пальцы в лице ' + action + ' / ' + frames);
    }
  }
}

function run(action, seconds, before) {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    before?.(i * dt);
    const time = ++frames * dt;
    g.swap.step(dt); c.sheets(g, dt, cmd);
    g.main.run(dt); g.jibR.run(dt); d.step(dt, 'day');
    g.onboard.face(g.eyes === 'sheets');
    c.update(s, time, dt); m.update(g, time, dt);
    b.g.updateMatrixWorld(true); g.camera(dt);
    if (clearance) clearance(action, i * dt);
    for (const p of [c, m]) check(p, action);
    const viewer = g.eyes === 'sheets' ? c : m;
    assert.ok(g.cam.projectionMatrix.elements.every(Number.isFinite));
    if (viewer.near > .96) {
      assert.ok(g.cam.near < .025, 'камера срезала предмет у губ');
      assert.ok(viewer.man.shown === 2 ? viewer.man.mesh.some(o => o.name === 'Body' && o.material.colorWrite)
        : viewer.man.fp.some(o => o.visible && !o.material.transparent), 'руки скрыты');
      seen.add(g.eyes + (viewer.sipClose || viewer.act === 'sip' ? '-drink' : '-smoke'));
    }
    if (c.tug.works) seen.add('tug');
    if (g.jibR.ang > 1) seen.add('winch');
    if (g.jibR.ease) seen.add('stopper');
    if (c.jet.visible) seen.add(c.forMe ? 'serve' : 'pour');
  }
}

hands(c); hands(m);
run('начало', 1);
m.has = m.smokes = c.smokes = true;
for (const kind of ['tea', 'wine']) {
  for (const who of ['me', 'crew']) d.galley.pour(who, kind);
  m.level = c.level = .84; m.sc = c.clock = 0; m.drink();
  run(kind, 10);
  c.clock = 40; run('долить себе', 9.4);
  c.clock = 40; c.forMe = true; m.level = .1; run('долить рулевому', 9.4);
}
s.awa = 1; run('сменить борт', 7);
m.sit = true; run('сесть', 5); m.drink(); run('пить сидя', 9);
c.clock = 40; c.forMe = true; run('налить через стол', 9);
s.awa = -1; run('переход вдвоём', 7);
m.sit = false; run('встать', 5);
run('шкот с места', 7, t => { cmd = [t < 5 ? -1 : 0, 0]; });
s.load.j = 1;
run('лебёдка', 10, t => { cmd = [0, t < 6 ? -1 : 0]; });
run('стопор', 8, t => { cmd = [0, t < 4 ? 1 : 0]; });
run('крен', 7, t => { c.watch.brace = t < 2 ? .83 : 0; s.phi = .28 * Math.sin(t * Math.PI / 3.5); });
g.helm = 'crew'; run('смена вахты', 20); assert.equal(g.eyes, 'helm');
m.level = .9; m.drink(); run('Сергей у штурвала', 17);
g.helm = 'me'; run('возвращение', 20); assert.equal(g.eyes, 'sheets');
for (const state of ['tug', 'winch', 'stopper', 'serve', 'pour', 'sheets-drink', 'sheets-smoke', 'helm-drink', 'helm-smoke'])
  assert.ok(seen.has(state), 'не дождались действия ' + state);

// Проигрываем каждый разговорный клип на обеих моделях. Фиксируем
// выбор записи и начало реплики, сохраняя обычное смешивание поз.
m.smokes = c.smokes = false;
m.sit = true;
run('к разговору', 6);
c.quiet = true;
c.clock = 0;
for (const name of ['idle1', 'idle2', 'idle3', 'talk1', 'talk2', 'talk3', 'talk4', 'hands1', 'hands2', 'yes', 'laugh']) {
  const mode = name.startsWith('idle') ? 'idle' : name === 'yes' ? 'hear' : name === 'laugh' ? 'laugh' : 'say';
  for (const p of [c, m]) {
    Object.assign(p.life, { say: mode === 'say', hear: mode === 'hear', laugh: mode === 'laugh' });
    p.acts.mode = mode;
    p.acts.go(name, 0);
  }
  run(name, (Acts.clips[name].n - 2) / 20);
  for (const p of [c, m]) assert.equal(p.acts.name, name);
}

// Две ночные вахты подряд, затем утреннее возвращение на палубу.
if (Day) {
  const day = Object.assign(Object.create(Day.prototype), { T: g });
  const awake = c.update;
  g.view = 'orb'; g.talk = { mute() {} };
  for (const hour of [1, 5, 11]) {
    const plan = day.plan(hour);
    day.apply(plan, true);
    assert.equal(day.asleep, plan.sleep);
    c.update(s, frames * dt, dt);
    assert.equal(c.g.visible, !plan.sleep);
  }
  assert.equal(c.update, awake);
}

// Прочитать все записи, включая редкие варианты жестов и смех.
const player = new Acts();
for (const [name, clip] of Object.entries(Acts.clips)) {
  for (let i = 0; i < clip.n; i++) {
    const pose = player.read(name, i / 20, player.now);
    for (const k of ['T', 'H', 'lq', 'rq', 'l', 'r']) assert.ok(pose[k].toArray().every(Number.isFinite), name);
  }
}
console.log('Палуба', coat, frames, 'кадров, клипов', Object.keys(Acts.clips).length);

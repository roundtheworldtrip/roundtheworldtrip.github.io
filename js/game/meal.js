// Еда. Eater — один едок на своём месте (crew у столика, me у штурвала или напротив), Dining — распорядок: завтрак, обед, ужин, перекус.
// Движения взяты из записей актёров (moves.js): корпус, голова, путь кистей. Записи подгоняются по опорным точкам:
// в нужный миг вилка касается еды, потом губ. Всё считается в осях фигуры: x влево от неё, y вверх, z вперёд.
// Другому проекту достаточно: const d = new Dining(boat); каждый кадр до boat.update: d.step(dt, 'morning' | 'day' | 'sunset' | 'night', можно ли есть).
'use strict';
const HELD = {      // где прибор лежит в кисти правой руки (у левой x с обратным знаком): место щепотки, куда смотрит рабочий конец, расстояние до него
  fork: { at: [.056, .032, .094], ax: [.30, .45, .84], len: .104, curl: [.62, .95, 1.15, 1.25, .62] },
  knife: { at: [.056, .032, .094], ax: [.28, .55, .78], len: .118, curl: [.55, .98, 1.15, 1.25, .62] },
  spoon: { at: [.056, .030, .098], ax: [.70, -.40, -.59], len: .090, curl: [.70, .82, 1.10, 1.20, .70] },
  food: { at: [.062, .022, .100], ax: [.55, .44, .71], len: .080, curl: [.52, .58, .66, .74, .62] },
  crumb: { at: [.064, .024, .096], ax: [.55, .30, .55], len: .012, curl: [.78, .86, 1.0, 1.1, .78] }
};
const BITE = {      // опорные моменты записи, с: f — прибор у еды, m — у рта, r — вернулся
  fork1: { f: [.45, 1.2], m: [1.72, 1.98], r: 2.5 }, fork2: { f: [.45, 1.25], m: [1.64, 1.90], r: 2.45 },
  spoon: { f: [.40, .72], m: [1.50, 2.10], r: 3.05 }, stir: { f: [.50, 2.25], r: 2.85 },
  bite1: { m: [.42, .62], r: 1.3 }, bite2: { m: [.62, .92], r: 1.45 }, bite3: { m: [.86, 1.15], r: 1.75 },
  pick1: { f: [1.2, 1.7], m: [2.62, 2.92], r: 3.6 }, pick2: { f: [1.15, 1.9], m: [2.36, 2.66], r: 3.3 }
};
const CLIPS = { fork: ['fork1', 'fork2'], spoon: ['spoon'], bite: ['bite1', 'bite2', 'bite3'], pick: ['pick1', 'pick2'] };
const PLACE = { x: .100, z: .025 };      // середина тарелки на столике относительно его середины, x в сторону едока

class Eater {
  constructor(boat, role) {
    const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
    this.b = boat; this.role = role; this.state = 'off'; this.t = 0; this.k = 0; this.lean = 0; this.leanTo = 0; this.rest = false; this.meal = null; this.clip = null; this.ct = 0; this.wait = 0;
    this.gape = this.chew = this.mouth = this.near = this.look = this.mt = 0; this.focus = V(); this.F = V(); this.v = Array.from({ length: 14 }, V); this.q = Array.from({ length: 7 }, Q); this.M = new THREE.Matrix4(); this.I = Q();
    this.hands = [1, -1].map(s => ({ s, mode: null, tool: null, f: 1, dur: 1, arc: 0, k: 0, on: false, from: { p: V(), q: Q() }, cur: { p: V(), q: Q() }, at: V(), grip: 0, curl: [0, 0, 0, 0, 0], mix: 1, was: { p: V(), q: Q() }, tip: V(), keep: Array.from({ length: 15 }, Q) }));
    this.path = null; this.goal = V(); this.off = V(); this.slide = null;
  }
  get p() { return this.b[this.role]; }
  get on() { return this.state !== 'off'; }
  get busy() { return this.hands.some(h => h.on) || !!this.slide; }      // руки заняты: вставать и тянуть шкоты нельзя
  get side() { return Math.sign(this.p.g.position.x) || 1; }
  hand1(s) { return this.hands[s > 0 ? 0 : 1]; }
  set(h, mode, dur = .6, arc = 0) { if (h.mode === mode && h.f >= 1) return; if (!h.on) { h.on = true; h.fresh = true; } h.mode = mode; h.f = 0; h.dur = dur; h.arc = arc; h.from.p.copy(h.cur.p); h.from.q.copy(h.cur.q); }
  setClip(h) { h.f = 0; h.dur = .38; h.arc = 0; h.from.p.copy(h.cur.p); h.from.q.copy(h.cur.q); }
  to(state) { this.state = state; this.t = 0; this.step1 = 0; }

  // --- начало и конец ---
  begin(key) {                            // за столиком
    if (this.on) return false; this.last = null; this.meal = new Fare(key); this.meal.side = this.side; this.b.g.add(this.meal.g); this.to('clear'); return true;
  }
  snack(key) {                            // стоя у штурвала: из кармана, правой рукой
    if (this.on) return false; this.last = null; const M = this.meal = new Fare(key); M.ware.visible = false; M.pocket = true; this.b.g.add(M.g); this.to('pocket'); return true;
  }
  serve(M) {                              // тарелку принесли и поставили: M уже на столике
    if (this.meal) this.drop(this.meal); this.last = null; this.meal = M; M.side = this.side; this.quiet = 0; this.to('wait');
  }
  gone() { this.meal = this.clip = null; this.to('off'); }      // посуду унесли
  finish() { if (this.on && this.meal) this.meal.over = true; }
  reset() {                               // мгновенно убрать всё
    if (this.meal) this.drop(this.meal); this.meal = this.clip = null; this.state = 'off'; this.slide = null; for (const h of this.hands) { h.mode = h.tool = null; h.on = false; h.k = 0; h.f = 1; } this.k = this.lean = this.leanTo = this.gape = this.chew = this.mouth = this.near = this.look = 0;
  }
  drop(M) { M.g.removeFromParent(); for (const n in M.tools) M.tools[n].removeFromParent(); M.crumb?.removeFromParent(); }

  // --- распорядок одного едока ---
  step(dt) {
    const p = this.p, M = this.meal, L = this.hands[0], R = this.hands[1]; if (!p.man) { if (this.on) this.reset(); return; }
    this.t += dt; for (const h of this.hands) { if (h.on) h.f = Math.min(1, h.f + dt / h.dur); if (h.on && !h.mode && h.f >= 1) h.on = false; h.mix = Math.min(1, h.mix + dt / .3); }
    const calm = !this.rest; this.quiet = calm ? (this.quiet || 0) + dt : 0;
    const eating = this.state === 'eat', idle = this.state === 'off' || this.state === 'wait' || this.state === 'done', want = idle ? 0 : 1; this.k += clamp(want - this.k, -dt / .8, dt / .8); this.lean += (this.leanTo * want - this.lean) * (1 - Math.exp(-dt * 3.2));
    if (M) M.settle(dt);
    if (this.chew > 0) this.chew = Math.max(0, this.chew - dt);
    if (!eating) { this.gape = Math.max(0, this.gape - dt * 4); this.mouth = Math.max(0, this.mouth - dt * 3); this.near = Math.max(0, this.near - dt * 3); this.look += ((idle ? 0 : .8) - this.look) * (1 - Math.exp(-dt * 4)); }
    if (this.slide) this.push(dt);
    Eater.prototype[this.state]?.call(this, dt, p, M, L, R, calm);
  }
  // Стаканы на столике отодвигает рука, которая их держит.
  push(dt) {
    const s = this.slide; s.t = Math.min(1, s.t + dt / s.dur); const k = smooth(0, 1, s.t); s.slip.lerpVectors(s.a, s.b, k); if (s.t >= 1) this.slide = null;
  }
  move(slip, to, dur) { const V = THREE.Vector3; this.slide = { slip, a: slip.clone(), b: to || new V(), t: 0, dur }; }
  spot(what) {                            // куда отодвинуть бокал или бутылку: смещение в осях лодки
    const c = this.b.crew, s = this.side, ty = TBL.y - c.seat.position.y, v = new THREE.Vector3(what === 'mug' ? -.085 : .116, ty, what === 'mug' ? .375 : .385).applyMatrix4(c.seat.matrix);
    const to = what === 'mug' ? [-.115, -s * .235] : [-.115, s * .235];
    return new THREE.Vector3(s * to[0] - v.x, 0, TBL.z + to[1] - v.z);
  }
  clear(dt, p, M, L, R, calm) {
    if (this.role !== 'crew') return this.to('lay'); if (!calm && !this.slide && !L.on) return; this.leanTo = .06;
    if (this.step1 === 0) { if (this.quiet < .5) return; this.move(p.slip.mug, this.spot('mug'), 1.0); this.set(L, 'bottle', .75, .05); this.step1 = 1; }
    else if (this.step1 === 1 && L.f >= 1 && !this.slide) { this.move(p.slip.bot, this.spot('bot'), .8); this.step1 = 2; }
    else if (this.step1 === 2 && !this.slide) { this.to('lay'); }
  }
  // Тарелку берёт сбоку со скамьи и ставит перед собой.
  lay(dt, p, M, L, R) {
    if (this.step1 === 0) { this.leanTo = .02; this.goal.copy(this.hip()); this.set(L, 'dish', .8, .02); this.step1 = 1; }
    else if (this.step1 === 1 && L.f >= 1) { M.g.visible = true; this.carry(this.goal.clone(), null, 1.7); this.leanTo = .12; this.step1 = 2; }
    else if (this.step1 === 2 && !this.path) { this.to(this.rest ? 'wait' : 'take'); if (this.rest) this.set(L, null, .7); }
    this.dishStep(dt);
  }
  hip() { return this.v[13].set(.345, -.015, -.02); }
  plateAt(v) { return v.set(this.side * PLACE.x, TBL.y + .0005, TBL.z + PLACE.z).applyMatrix4(this.p.gi); }
  carry(from, to, dur) { this.path = { t: 0, dur, a: from, b: to }; }
  dishStep(dt) {                          // посуда едет по дуге вокруг края столика; ставится точно на место
    const P = this.path, G = this.meal.g, g = this.p.g, v = this.v;
    if (P) {
      P.t = Math.min(1, P.t + dt / P.dur); const k = smooth(0, 1, P.t), end = P.b || this.plateAt(v[0]), a = P.a, far = P.b ? P.a : end, hip = P.b || P.a;
      // на пути от бедра к столу сначала вверх и вбок от края, потом вперёд над столом
      const u = P.b ? 1 - k : k, c1 = v[1].set(hip.x + .01, far.y + .10, hip.z + .06), c2 = v[2].set(lerp(hip.x, far.x, .55), far.y + .11, lerp(hip.z, far.z, .72)), w = 1 - u;
      this.goal.set(0, 0, 0).addScaledVector(hip, w * w * w).addScaledVector(c1, 3 * w * w * u).addScaledVector(c2, 3 * w * u * u).addScaledVector(far, u * u * u);
      if (P.slide) this.goal.lerpVectors(a, end, k);
      if (P.t >= 1) this.path = null;
    }
    if (this.path || this.step1 === 2 || this.state === 'away' && this.step1 > 0) { G.position.copy(this.goal).applyMatrix4(g.matrix); G.rotation.y += clamp(wrapPi(g.rotation.y - G.rotation.y), -4 * dt, 4 * dt); }      // тарелку с другого борта поворачивает к себе, а не рывком
  }
  // Взять приборы. Одна рука может держать край миски.
  take(dt, p, M, L, R, calm) {
    const by = M.F.by; this.leanTo = .15;
    if (!calm) { this.hands.forEach(h => this.set(h, null, .7, .03)); return this.to('wait'); }
    if (this.step1 === 0) {
      if (by === 'fork') { this.set(L, 'fork', .75, .03); this.set(R, 'knife', .85, .05); }
      else { this.set(R, by === 'spoon' ? 'spoon' : by === 'bite' ? 'food' : 'reach', .85, .05); if (by === 'spoon') this.set(L, 'dish', .5); else this.set(L, null, .7, .03); }
      this.step1 = 1;
    } else if (R.f >= 1 && (by !== 'fork' || L.f >= 1)) {
      if (by === 'fork') this.grab(L, 'fork'), this.grab(R, 'knife'); else if (by !== 'pick') this.grab(R, by === 'spoon' ? 'spoon' : 'food');
      this.wait = .25; this.clip = null; this.to('eat');
      if (by === 'fork') this.set(L, 'clip', .5); this.set(R, 'clip', .5);
    }
  }
  grab(h, name) { const o = this.meal.tools[name]; h.tool = name; h.mix = 0; o.updateWorldMatrix(true, false); this.M.copy(this.p.g.matrixWorld).invert().multiply(o.matrixWorld).decompose(h.was.p, h.was.q, this.v[0]); this.p.g.add(o); o.position.copy(h.was.p); o.quaternion.copy(h.was.q); if (this.meal.crumb && name !== 'knife') { o.add(this.meal.crumb); this.meal.crumb.position.fromArray(self.FOOD[name].tip); } }
  release(h) {                            // прибор остаётся там, где лежал сначала: на тарелке
    const o = this.meal.tools[h.tool]; if (!o) return; const M = this.meal; M.g.updateMatrixWorld(true); o.updateWorldMatrix(true, false); this.M.copy(M.g.matrixWorld).invert().multiply(o.matrixWorld).decompose(o.position, o.quaternion, this.v[0]); M.g.add(o); M.settling = 0; h.tool = null;
  }
  lying(name, pos, dir, M = this.meal) {                 // как прибор лежит на посуде: место щепотки и куда смотрит конец, оси посуды
    const s = name === 'fork' ? 1 : -1, H = HELD[name];
    if (name === 'food') { dir.set(.75, 0, .66); return pos.set(0, .030, 0); }
    if (M.F.dish === 'bowl') { dir.set(.52, -.50, .69).normalize(); return pos.set(.010, .020, .012).addScaledVector(dir, -H.len); }
    dir.set(-s * .42, -.13, .90).normalize(); return pos.set(s * .050, .020, .052).addScaledVector(dir, -H.len);
  }
  // Лежащие приборы: ставим по расчёту, а после еды плавно доводим до него же.
  layTools(dt, M = this.meal) {
    M.settling = Math.min(1, (M.settling ?? 1) + dt / .7);
    for (const n in M.tools) {
      const o = M.tools[n]; if (o.parent && o.parent !== M.g) continue; const at = this.v[3], dir = this.v[4], q = this.q[5];
      if (n === 'food') { at.set(0, .006, 0); q.identity(); if (M.key === 'apple' && M.left < 1) q.setFromAxisAngle(dir.set(1, 0, 0), .5); }
      else { this.lying(n, at, dir, M); this.roll(q, dir, 0); }
      if (!o.parent || M.settling >= 1) { M.g.add(o); o.position.copy(at); o.quaternion.copy(q); } else { const k = 1 - Math.exp(-dt * 8); o.position.lerp(at, k); o.quaternion.slerp(q, k); }
    }
  }
  roll(q, z, tilt) { const y = this.v[11].set(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = this.v[12].crossVectors(y, z); q.setFromRotationMatrix(this.M.makeBasis(x, y, z)); return q; }

  eat(dt, p, M, L, R, calm) {
    const by = M.F.by, A = by === 'fork' ? L : R; this.leanTo = by === 'spoon' ? .115 : by === 'bite' ? .07 : .13; if (M.pocket) this.leanTo = 0;
    const B = this.clip && BITE[this.clip], done = M.left <= .001 || M.over;
    if (!M.pocket && (!calm || done && !this.clip)) {
      // срочное дело или всё съедено: приборы на тарелку
      if (M.crumb) M.crumb.visible = false; this.clip = null; this.to('put'); return this.put(dt, p, M, L, R);
    }
    if (!this.clip) {
      const talk = p.life.say || p.quiet; this.wait -= dt; this.look += ((talk || this.wait > .5 ? .15 : .8) - this.look) * (1 - Math.exp(-dt * 5));
      if (M.pocket && done) { this.to('stow'); return; }
      if (this.wait <= 0 && this.chew < .92 && (!talk || this.wait < -9) && !(M.pocket && !calm)) {
        const list = CLIPS[by], pick = list.filter(n => n !== this.last); this.clip = by === 'spoon' && M.count > 0 && M.count % 4 === 0 && !M.stirred ? 'stir' : pick[Math.random() * pick.length | 0] || list[0]; M.stirred = this.clip === 'stir';
        this.last = this.clip; this.ct = 0; this.bitten = this.scooped = false; this.aimFood(M);
        for (const h of this.hands) if (h.mode === 'clip') this.setClip(h);
      }
    } else {
      this.ct += dt; const t = this.ct, c = Acts.clips[this.clip], m = B.m;
      if (B.f && m && !this.scooped && t > B.f[1] - .12) { this.scooped = true; M.take(); if (M.crumb) { M.crumb.scale.setScalar(.9 + .2 * Math.random()); if (by === 'pick') { p.g.add(M.crumb); R.tool = 'crumb'; R.mix = 1; } } }
      if (m) {
        const open = smooth(m[0] - .34, m[0] - .04, t), shut = by === 'bite' ? smooth(m[0] + .02, m[1] - .02, t) : smooth((m[0] + m[1]) / 2 - .05, m[1], t);
        this.gape = open * (1 - shut); this.mouth = smooth(m[0] - .34, m[0] - .08, t) * (1 - smooth(m[1] + .55, m[1] + .9, t)); this.near = smooth(m[0] - .75, m[0] - .05, t) * (1 - smooth(m[1], m[1] + .7, t)); this.look = lerp(.8, .1, this.near);
        if (!this.bitten && t > (by === 'bite' ? m[0] + .10 : lerp(m[0], m[1], .7))) { this.bitten = true; this.chew = by === 'spoon' ? rnd(1.2, 2) : rnd(2.6, 3.8); this.chewT = 0; if (by === 'bite') { this.nibble(M); M.left = Math.max(0, M.left - 1 / M.F.n); } else if (M.crumb) { M.crumb.visible = false; if (by === 'pick') R.tool = null; } }
      }
      if (t >= Math.min(B.r + .15, (c.n - 1) / 20)) { this.clip = null;
        // Возвращаемся в исходную позу плавно, даже если конец и начало записи отличаются.
        for (const h of this.hands) if (h.mode === 'clip') this.setClip(h);
        this.wait = this.last === 'stir' ? .1 : rnd(.8, by === 'spoon' ? 1.8 : 3); }
    }
  }
  // Точка на еде, куда идёт вилка: край ещё не съеденного. В миске середина.
  aimFood(M) {
    const F = M.F, e = 1 - M.left; if (F.by === 'spoon') return this.F.set(.008, F.top - .024 * e - .006, .002 + .012 * Math.sin(e * 40));
    if (F.by === 'bite') return; const o = M.piece; if (o) return this.F.copy(o.position).setY(o.position.y + .008); const x = F.r * clamp(.92 - 2.0 * e, -.86, .80), z = Math.sqrt(Math.max(0, 1 - (x / F.r) ** 2)) * F.r * .5 * Math.sin(e * 23 + 1); this.F.set(x, F.top * .8, z);
  }
  // Укус: шар в осях самой еды там, где её край у губ. Следующий чуть глубже или рядом.
  nibble(M) {
    const i = M.bites.length, apple = M.key === 'apple', a = this.side0(M, i), d = this.edge(M, a, i) + (apple ? 0 : .004), y = M.F.mid + (apple ? .010 * Math.sin(i * 2) : 0);
    const b = M.u.bite.value[i]; M.bites.push(1); if (b) b.set(Math.sin(a) * d, y, Math.cos(a) * d, apple ? .021 : .029);
  }
  side0(M, i) { return M.key === 'apple' ? .5 + i * .62 : [.35, 1.0, .67][i % 3]; }      // каким краем к губам
  edge(M, a, i) {                         // сколько от середины до края в эту сторону с учётом прежних укусов
    if (M.key === 'apple') return M.F.size / 2 * .97; const [x, z] = M.F.box; return Math.min(x / Math.abs(Math.sin(a)), z / Math.abs(Math.cos(a))) - (i / 3 | 0) * .026;
  }
  put(dt, p, M, L, R) {
    const by = M.F.by; if (this.step1 === 0) { if (R.tool === 'crumb') R.tool = null; if (by === 'fork') this.set(L, 'fork', .6, .02); this.set(R, by === 'fork' ? 'knife' : by === 'spoon' ? 'spoon' : by === 'bite' ? 'food' : null, .6, .02); this.step1 = 1; }
    else if (this.step1 === 1 && R.f >= 1 && L.f >= 1) { this.release(L); this.release(R); this.set(R, null, .75, .04); if (M.brought && (M.left <= .001 || M.over)) { this.set(L, null, .75, .04); this.to('done'); } else if (M.left <= .001 || M.over) { this.set(L, 'dish', .55, .02); this.to('away'); } else { this.set(L, null, .75, .04); this.to('wait'); } }
  }
  // Посуда стоит на столике, руки свободны: шкоты, поворот, крен. Когда всё успокоится, продолжит.
  pull(dt, p, M, L, R) {                  // после поворота тарелка осталась у другого борта: придвигает к себе
    if (this.step1 === 0) { this.goal.copy(M.g.position).applyMatrix4(p.gi); this.leanTo = .45; this.set(L, 'dish', 1.1, .04); this.step1 = 1; }
    else if (this.step1 === 1 && L.f >= 1) { this.carry(this.goal.clone(), this.plateAt(new THREE.Vector3()), 1.2); this.path.slide = true; this.step1 = 2; }
    else if (this.step1 === 2 && !this.path) { M.side = this.side; if (M.brought && (M.over || M.left <= .001)) { this.set(L, null, .7, .03); this.to('done'); } else this.to(M.over || M.left <= .001 ? 'away' : 'take'); return; }
    if (this.step1 === 2) this.dishStep(dt);
  }
  away(dt, p, M, L, R) {
    if (this.step1 === 0) { this.leanTo = .10; this.goal.copy(M.g.position).applyMatrix4(p.gi); if (L.mode !== 'dish') this.set(L, 'dish', .7, .03); if (L.f >= 1) { this.carry(this.goal.clone(), this.hip().clone(), 1.5); this.step1 = 1; } }
    else if (this.step1 === 1 && !this.path) { this.drop(M); this.meal = null; this.set(L, null, .8, .05); this.to('restore'); return; }
    this.dishStep(dt);
  }
  restore(dt, p, M, L, R, calm) {         // бокал и бутылка возвращаются на свои места
    this.leanTo = .04; if (this.role !== 'crew') { if (!this.busy) this.to('off'); return; }
    if (this.step1 === 0) { if (!calm || this.quiet < .3) { if (!p.slip.mug.lengthSq() && !p.slip.bot.lengthSq() && !this.busy) this.to('off'); return; } this.move(p.slip.mug, null, 1.0); this.set(L, 'bottle', .8, .05); this.step1 = 1; }
    else if (this.step1 === 1 && L.f >= 1 && !this.slide) { this.move(p.slip.bot, null, .8); this.step1 = 2; }
    else if (this.step1 === 2 && !this.slide) { this.set(L, null, .7, .04); this.step1 = 3; }
    else if (this.step1 === 3 && !this.busy) this.to('off');
  }
  done() {}
  // --- у штурвала ---
  pocket(dt, p, M, L, R, calm) {
    if (this.step1 === 0) { if (!calm || this.quiet < .6) return; this.set(R, 'hip', .8, .02); this.step1 = 1; }
    else if (R.f >= 1) { M.g.visible = true; p.g.add(M.tools.food); R.tool = 'food'; R.mix = 1; this.clip = null; this.wait = 1; this.to('eat'); this.set(R, 'clip', 1.0, .02); }
  }
  stow(dt, p, M, L, R) {
    if (this.step1 === 0) { this.set(R, 'hip', .9, .02); this.step1 = 1; }
    else if (this.step1 === 1 && R.f >= 1) { this.drop(M); this.meal = null; R.tool = null; this.set(R, null, .8, .02); this.step1 = 2; }
    else if (this.step1 === 2 && !this.busy) this.to('off');
  }

  // --- позы ---
  // Наклон корпуса и головы: запись плюс общий наклон над тарелкой.
  body(q, part, much = 1) {              // much: от первого лица кланяемся тарелке меньше
    const k = smooth(0, 1, this.k) * much, r = this.q[6]; if (!k && Math.abs(this.lean) < 1e-4) return;
    q.multiply(r.setFromAxisAngle(this.v[0].set(1, 0, 0), part === 'T' ? this.lean * much * .82 : this.look * .22 * k - this.lean * .17 * much));
    if (this.clip) { const c = Acts.clips[this.clip], o = this.pose(this.clip, this.ct), e = smooth(0, .35, this.ct) * (1 - smooth((c.n - 1) / 20 - .5, (c.n - 1) / 20, this.ct)) * (this.meal?.pocket ? .4 : this.clip[0] === 'p' ? .45 : part === 'T' ? .68 : .85); q.multiply(r.slerpQuaternions(this.I, o[part], e * k)); }
  }
  pose(name, t) {
    const A = this.p.acts || this.p.acts0 || (this.p.acts0 = new Acts()), P = this.o || (this.o = { T: new THREE.Quaternion(), H: new THREE.Quaternion(), L: 0, R: 0, l: new THREE.Vector3(), lq: new THREE.Quaternion(), r: new THREE.Vector3(), rq: new THREE.Quaternion() });
    if (this.pn === name && this.pt === t) return P; this.pn = name; this.pt = t; return A.read(name, t, P);
  }
  // Где рабочий конец прибора в записи, в осях фигуры.
  raw(h, H, name, t, v, q) {
    const o = this.pose(name, t), O = Acts.clips[name].o, l = h.s > 0; q.copy(l ? o.lq : o.rq);
    return v.copy(l ? o.l : o.r).add(this.v[5].fromArray(O, l ? 0 : 3)).add(this.tipIn(h, H, this.v[6]).applyQuaternion(q));
  }
  axis(h, H, v) { return v.set(-h.s * H.ax[0], H.ax[1], H.ax[2]).normalize(); }
  tipIn(h, H, v) { return this.axis(h, H, v).multiplyScalar(H.len).add(this.v[7].set(-h.s * H.at[0], H.at[1], H.at[2])); }
  tool(h) { const by = this.meal.F.by; return HELD[by === 'fork' ? h.s > 0 ? 'fork' : 'knife' : by === 'spoon' ? 'spoon' : by === 'bite' ? 'food' : 'crumb']; }
  // Опорные точки: еда, рот, место отдыха над тарелкой.
  spotFor(h, H, kind, v) {
    const M = this.meal, by = M.F.by;
    if (kind === 'mouth') return this.p.lips(v, 0, -.002, by === 'bite' ? -.004 : by === 'spoon' ? -.020 : -.010);
    if (M.pocket) return v.set(-.075, .345, .255);
    if (kind === 'food') { v.copy(this.F); if (h.s < 0 && by === 'fork') v.x -= .014; v.y += .002; }
    else if (by === 'fork') v.set(h.s * .026, .058, .014); else if (by === 'spoon') v.set(.004, .075, .012); else if (by === 'bite') return v.set(-.035, .345, .285); else return v.set(-.075, .315, .270);
    return v.applyMatrix4(this.D);
  }
  clipGoal(h, out) {
    const H = this.tool(h), v = this.v, name = this.clip || this.last || CLIPS[this.meal.F.by][0], B = BITE[name], t = this.clip ? this.ct : 0, own = h.s > 0 || this.meal.F.by !== 'fork';
    const keys = [[0, 'rest']]; if (B.f) keys.push([B.f[0], 'food'], [B.f[1], 'food']); if (B.m && own) keys.push([B.m[0], 'mouth'], [B.m[1], 'mouth']); keys.push([B.r, 'rest'], [99, 'rest']);
    let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++; const [a, b] = [keys[i], keys[i + 1]], u = b[0] > 50 ? 0 : smooth(0, 1, (t - a[0]) / (b[0] - a[0])), qa = this.q[0];
    const fix = (k, c) => this.spotFor(h, H, k[1], c).sub(this.raw(h, H, name, Math.min(k[0], 50), v[8], qa));
    const ca = fix(a, v[9]), cb = b[0] > 50 ? ca : fix(b, v[10]), tip = this.raw(h, H, name, t, h.tip, out.q);
    if (b[0] > 50) { tip.copy(this.spotFor(h, H, 'rest', v[8])).add(v[9].copy(this.raw(h, H, name, t, v[4], out.q)).sub(this.raw(h, H, name, B.r, v[10], qa)).multiplyScalar(.5)); this.raw(h, H, name, t, v[4], out.q); }
    else { tip.add(v[8].lerpVectors(ca, cb, u)); }
    // на месте касания запись дрожит на пару сантиметров: у рта держим точно, в тарелке оставляем половину движения
    if (a[1] === b[1] && a[1] !== 'rest') tip.lerp(this.spotFor(h, H, a[1], v[8]), a[1] === 'mouth' ? 1 : .55);
    if (a[1] === 'food' && b[1] === 'food') tip.y = Math.max(tip.y, this.spotFor(h, H, 'food', v[8]).y);
    // Отводим прибор от бортика вверх, прежде чем поднести его ко рту.
    // На самой тарелке и у губ оставляем опорные точки исходного клипа.
    if (!this.meal.pocket && own && B.f && B.m && a[1] !== b[1]) {
      const arc = Math.sin(Math.PI * u);
      if (a[1] === 'food' && b[1] === 'mouth') tip.y += (name === 'spoon' ? .043 : .026) * arc;
      if (a[1] === 'mouth' && b[1] === 'rest') tip.z += .028 * arc;
    }
    this.wrist(h, H, tip, out);
    return tip;
  }
  wrist(h, H, tip, out) { out.p.copy(tip).sub(this.tipIn(h, H, this.v[8]).applyQuaternion(out.q)); }
  // Кисть у лежащего прибора: поворот из записи, довёрнутый так, чтобы прибор в ней совпал с лежащим.
  lyingGoal(h, name, out) {
    const H = HELD[name], v = this.v, at = this.lying(name, v[0], v[1]), clip = CLIPS[this.meal.F.by][0]; at.applyMatrix4(this.D); const dir = v[1].transformDirection(this.D);
    this.raw(h, H, clip, 0, v[2], out.q); const ax = this.axis(h, H, v[2]).applyQuaternion(out.q); out.q.premultiply(this.q[1].setFromUnitVectors(ax, dir));
    out.p.copy(at).sub(v[3].set(-h.s * H.at[0], H.at[1], H.at[2]).applyQuaternion(out.q)); return at;
  }
  goalOf(h, out) {                        // куда идёт кисть: запястье, поворот и точка, которую она держит
    const p = this.p, v = this.v, s = h.s, G = this.meal && this.meal.g;
    if (G) this.D = (this.Dm || (this.Dm = new THREE.Matrix4())).copy(p.gi).multiply(G.matrix);
    if (h.mode === 'clip') return h.at.copy(this.clipGoal(h, out));
    if (h.mode === 'bottle') { out.q.setFromEuler(p.eul || (p.eul = new THREE.Euler())).setFromAxisAngle(v[0].set(0, 1, 0), -s * .45); h.at.set(0, .150, 0).applyMatrix4(p.bot.matrix).applyMatrix4(p.seat.matrix).applyMatrix4(p.gi); return p.grip(out.p, h.at, out.q, s, BOT.r); }
    if (h.mode === 'dish') {
      const F = this.meal.F, bowl = F.dish === 'bowl', r = F.dish === 'board' ? .098 : bowl ? .064 : .080, c = this.path || this.state !== 'eat' && this.state !== 'take' ? v[0].copy(this.goal) : v[0].copy(G.position).applyMatrix4(p.gi); c.x += s * r * (bowl ? 1.10 : .97); c.z -= r * .30; c.y += bowl ? .054 : .042; h.at.copy(c);
      out.q.setFromRotationMatrix(this.M.makeBasis(v[1].set(s * .28, .96, 0).normalize().multiplyScalar(s).clone(), v[2].set(-s * .96, .28, 0).normalize().clone(), v[3].set(0, 0, 1)));
      out.q.premultiply(this.q[1].setFromAxisAngle(v[1].set(0, 1, 0), -s * .75)).multiply(this.q[2].setFromAxisAngle(v[1].set(1, 0, 0), .16));
      return out.p.copy(h.at).sub(v[4].set(-s * .030, .020, .098).applyQuaternion(out.q));
    }
    if (h.mode === 'hip') { out.q.setFromEuler(this.eul || (this.eul = new THREE.Euler(1.15, 0, 0))); h.at.set(s * .235, .030, .045); return out.p.copy(h.at); }
    if (h.mode === 'reach') { this.last = 'pick1'; return h.at.copy(this.clipGoal(h, out)); }
    return h.at.copy(this.lyingGoal(h, h.mode, out));
  }
  // Вызывает фигура перед расчётом руки: w — запястье, q — поворот кисти, H — что держит, grip — насколько крепко.
  hand(a, w, q, H, grip, pole) {
    const h = this.hand1(a.s); if (!h.on) { h.k = 0; h.cur.p.copy(w); h.cur.q.copy(q); return null; }
    if (h.fresh) { h.from.p.copy(w); h.from.q.copy(q); h.fresh = false; }
    const out = h.out || (h.out = { p: new THREE.Vector3(), q: new THREE.Quaternion() }), f = smooth(0, 1, h.f);
    if (h.mode) { this.goalOf(h, out); h.k = Math.max(h.k, f); h.grip = smooth(.6, 1, f); } else { out.p.copy(w); out.q.copy(q); h.at.copy(H); h.k = 1 - f; h.grip = grip * smooth(.6, 1, f); }
    w.lerpVectors(h.from.p, out.p, f); w.y += h.arc * 4 * f * (1 - f); q.slerpQuaternions(h.from.q, out.q, f);
    if (this.meal && !this.meal.pocket) {
      // Сгибаем руку со стороны скамьи и обходим край столешницы.
      // К концу каждого движения пальцы всё ещё попадают в точку хвата.
      const k = smooth(0, 1, h.k);
      const center = this.v[4].copy(w).applyMatrix4(this.p.g.matrix);
      // Ведём локоть над столом у тарелки и опускаем ближе к боку,
      // когда прибор уже поднят. Это работает и для свободной руки.
      if (pole && h.mode !== 'dish') {
        const up = smooth(.98, 1.16, center.y);
        pole.lerp(this.v[3].set(h.s * .95, .07 - .72 * up, -.46), k);
      }
      if (h.mode && (h.mode !== 'dish' || this.state === 'take' || this.state === 'eat')) {
        const fingers = this.v[5].set(0, 0, .125).applyQuaternion(q).applyQuaternion(this.p.g.quaternion);
        const x = Math.min(Math.abs(center.x), Math.abs(center.x + fingers.x));
        const z = Math.min(Math.abs(center.z - TBL.z), Math.abs(center.z + fingers.z - TBL.z));
        const edge = (1 - smooth(.225, .267, x)) * (1 - smooth(.32, .36, z));
        const clearance = Math.max(.062, .046 - fingers.y);
        w.y += edge * Math.max(0, TBL.y + clearance - center.y);
      }
    }
    return h;
  }
  // После расчёта руки: пальцы и то, что в них.
  after(a, w, q, dt) {
    const h = this.hand1(a.s), man = this.p.man; if (!h.k && !h.tool) return;
    // Следующее движение продолжается из фактической позы после решения
    // сустава. Она может заметно отличаться от цели в записи актёра.
    h.cur.p.copy(w); h.cur.q.copy(q);
    const name = h.mode === 'clip' || h.mode === 'reach' ? null : h.mode, C = h.mode === 'dish' ? [.30, .34, .40, .46, .30] : h.mode === 'bottle' ? [.72, .76, .80, .82, .45] : h.mode === 'hip' ? [.5, .55, .6, .65, .4] : (HELD[name] || this.meal && this.tool(h) || HELD.fork).curl;
    if (h.mode) for (let i = 0; i < 5; i++) h.curl[i] += (C[i] - h.curl[i]) * (h.k < .15 ? 1 : 1 - Math.exp(-dt * 11));
    const B = man.B, N = Eater.bones[a.k]; N.forEach((n, i) => h.keep[i].copy(B[n].quaternion)); man.curl(a.k, h.curl); const k = smooth(0, 1, h.k); N.forEach((n, i) => B[n].quaternion.copy(h.keep[i].slerp(B[n].quaternion, k)));
    if (!h.tool || !this.meal) return;
    const H = HELD[h.tool], o = h.tool === 'crumb' ? this.meal.crumb : this.meal.tools[h.tool], v = this.v, dir = this.axis(h, H, v[0]).applyQuaternion(q), pos = v[1].set(-h.s * H.at[0], H.at[1], H.at[2]).applyQuaternion(q).add(w), rq = this.q[3];
    if (h.tool === 'food') {
      // край с укусами смотрит в рот: следующий укус рядом с прежним
      const M = this.meal, i = M.bites.length - (this.bitten && this.clip ? 1 : 0), ang = this.side0(M, i); M.turn = M.turn == null ? ang : M.turn + (ang - M.turn) * (1 - Math.exp(-dt * 6));
      const depth = this.edge(M, ang, i) - .002; this.roll(rq, dir, 0).multiply(this.q[4].setFromAxisAngle(v[2].set(0, 1, 0), -M.turn));
      pos.addScaledVector(dir, H.len - depth).sub(v[3].set(0, M.F.mid, 0).applyQuaternion(rq));
    } else this.roll(rq, dir, 0);
    if (h.mix < 1) { const m = smooth(0, 1, h.mix); o.position.lerpVectors(h.was.p, pos, m); o.quaternion.slerpQuaternions(h.was.q, rq, m); } else { o.position.copy(pos); o.quaternion.copy(rq); }
  }
  // Лицо: s.gape рот открыт навстречу, s.chew жуёт с закрытым ртом.
  mimic(s, dt) { this.chewT = (this.chewT || 0) + dt; const e = Math.min(1, this.chew / .5) * smooth(0, .3, this.chewT); s.gape = this.gape; s.chew = e; s.beat = .5 - .5 * Math.cos(this.chewT * 9.2); return s; }
}
Eater.bones = {}; for (const k of ['Left', 'Right']) Eater.bones[k] = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].flatMap(n => [1, 2, 3].map(j => k + 'Hand' + n + j));

class Dining {
  constructor(boat) { this.b = boat; this.crew = boat.crew.eat = new Eater(boat, 'crew'); this.me = boat.me.eat = new Eater(boat, 'me'); this.auto = true; this.period = null; this.next = null; this.in = 0; this.last = {}; this.k = Math.sign(boat.crew.k) || 1; this.galley = boat.boards && typeof Galley !== 'undefined' ? new Galley(this) : null; this.spare = null; this.say = null; this.since = 0; }
  get active() { return this.crew.on || this.me.on || !!this.galley?.busy; }
  // Готовит всегда Сергей, и только когда он не у штурвала и не спит.
  get cook() { const { crew: c, cast } = this.b; return !!this.galley && !c.off && !!c.man && cast.crew === c; }
  get served() { return !!this.crew.meal && !this.crew.meal.over; }
  choose(kind, who) { if (FARE[kind]) return kind; const all = MEALS[kind] || MEALS.snack, a = all.filter(n => n !== this.last[who]); return this.last[who] = (a.length ? a : all)[Math.random() * (a.length || all.length) | 0]; }
  // Подать сейчас: 'morning', 'day', 'sunset', 'snack' или само блюдо. Возвращает, что подано.
  serve(kind) {
    if (this.active) return null; this.kind = kind; this.next = null;
    if (this.cook) { const key = this.choose(kind, 'crew'); this.meIn = null; this.galley.cook(key, this.choose(kind, 'me'), name => this.say?.(`Сергей: «Александр, у нас ${name}! Присаживайся»`)); return key; }
    const key = this.b.crew.off ? null : this.choose(kind, 'crew'); if (key) this.crew.begin(key); this.meIn = key ? rnd(8, 16) : 0; return key || 'apple'; }
  // Сходить вниз за новой бутылкой или термосом. who: 'crew' Сергей, 'me' Александр. Идёт тот, кто на шкотах,
  // поэтому false значит: он у штурвала или занят. Тогда сначала поменяйте их местами (game.helm).
  fetch(who = null, kind = this.galley?.drink(this.period)) {
    const { crew: c, cast } = this.b; if (!this.galley || this.active || c.off || !c.man || Math.abs(c.k) !== 1 || who && cast[who] !== c) return false; this.asked = false; return this.galley.fetch(kind);
  }
  finish() { this.crew.finish(); this.me.finish(); this.meIn = null; if (this.galley) this.galley.hurry = true; }
  reset() { this.galley?.reset(); if (this.spare) this.crew.drop(this.spare); this.spare = null; this.crew.reset(); this.me.reset(); this.meIn = null; }
  step(dt, period, ready = true) {
    if (!Fare.warm()) return;
    const { crew: c, me: m } = this.b, C = this.crew, M = this.me;
    if (period !== this.period) { this.period = period; if (MEALS[period]) { this.next = period; this.in = rnd(30, 45); } }
    if (!this.active) { this.in -= dt; if (this.auto && ready && this.in <= 0) { let k = this.next || 'snack'; const later = this.next && !this.cook && !this.b.crew.off && this.galley; if (later) k = 'snack'; this.serve(k); if (later) this.next = later && this.period; this.in = rnd(230, 340); this.told?.(k); } }
    // Борт сменился. Оба пересели друг напротив друга: тарелки остались на местах, каждый доедает ту, что перед ним.
    const side = Math.abs(c.k) >= 1 ? Math.sign(c.k) : 0; if (side && side !== this.k) { this.k = side; if (C.state === 'wait' && M.state === 'wait' && C.meal && M.meal) [C.meal, M.meal] = [M.meal, C.meal]; }
    // Рулевой ест за столиком, если сел, а стоя у штурвала грызёт что-нибудь одной рукой.
    if (this.meIn != null && ready) {
      this.meIn -= dt; const seated = m.sit && m.dn === 1 && m.sp === 1 && Math.abs(c.k) === 1 && !(C.meal && C.meal.brought);
      if (!M.on && !m.act && !m.serving) { if (seated && (C.meal || c.off)) { if (C.step1 > 0 || C.state !== 'clear') { M.begin(this.choose(this.kind, 'me')); this.meIn = null; } } else if (!m.sit && m.dn === 0 && m.sp === 0 && this.meIn <= 0) { M.snack(Math.random() < .6 ? 'apple' : 'sandwich'); this.meIn = null; } }
    }
    const G = this.galley;
    if (G) {
      const { cast } = this.b, main = cast.crew === c, idle = !c.wk && !c.want && Math.abs(c.k) === 1 && !c.eat.rest && C.quiet > .5;
      if (this.spare && m.sit && m.dn === 1 && !M.on) { M.serve(this.spare); this.spare = null; }
      // Сергей поел: ждёт немного, пока доест рулевой, и уносит посуду.
      const fed = C.state === 'done' && (M.state === 'off' || M.state === 'done' || M.state === 'wait' && !m.sit);
      if (M.state === 'done' && !m.sit && C.state === 'done') M.quiet = 1;
      if (fed && !G.on) { if ((this.since += dt) > 1.5 && idle && main) { this.since = 0; if (this.spare) this.spare.over = true; G.clear(G.drink(period)); } } else this.since = 0;
      // Вино или чай кончились между трапезами.
      G.dry = !this.active && !c.off && ready && this.auto && G.stock < .06 && !c.forMe;
      if (G.dry && idle && main) { G.dry = false; this.fetch(); }
      // Сергей за штурвалом, на шкотах игрок: сам за ним не ходит, а просит.
      if (G.dry && !main && !this.asked) { this.asked = true; this.say?.(`Сергей: «Александр, ${G.kind.crew === 'tea' ? 'чай' : 'вино'} кончил${G.kind.crew === 'tea' ? 'ся' : 'ось'}. Сходишь вниз?»`); }
      if (C.state === 'eat' && G.want && !G.on) G.want = 1;
      // Рулевой за штурвалом: пока Сергей ест, перекусит и он.
      if (C.state === 'take' && C.meal?.brought && !m.sit && this.meIn == null && !this.bitten) { this.bitten = true; this.meIn = rnd(8, 16); } if (C.state === 'off') this.bitten = false;
      G.step(dt);
    }
    for (const e of [C, M]) this.resume(e);
    // Рулевой ушёл к штурвалу и не вернулся: его тарелку уберёт второй, когда поест сам.
    if (M.state === 'wait' && M.meal && !M.meal.brought && !m.sit && C.state === 'off' && !c.off && C.quiet > 1 && Math.abs(c.k) === 1) { C.meal = M.meal; C.meal.over = true; M.meal = null; M.to('off'); C.to('pull'); }
    C.step(dt); M.step(dt); if (C.meal) C.layTools(dt); if (M.meal) M.layTools(dt);
    this.b.dishes = [C, M].map(e => e.meal && !e.meal.pocket && e.meal.g.visible ? e.meal.g : null);
  }
  resume(e) {
    if (e.state !== 'wait' || !e.meal || e.quiet < .9 || e.busy) return; const same = Math.sign(e.meal.g.position.x) === e.side;
    if (e.meal.brought && (e.meal.over || e.meal.left <= .001)) return e.to('done'); if (e.meal.brought && same) return e.to('take');
    if (!same) e.to('pull'); else if (e.meal.over) e.to('away'); else e.to(e.role === 'crew' && Math.hypot(e.p.slip.mug.x, e.p.slip.mug.z) < .02 ? 'clear2' : 'take');
  }
}
// После поворота бокал снова стоит на своём месте и мешает тарелке: отодвинуть ещё раз.
Eater.prototype.clear2 = function (dt, p, M, L, R, calm) { if (this.step1 === 0) { this.move(p.slip.mug, this.spot('mug'), 1.0); this.set(L, 'bottle', .75, .05); this.step1 = 1; } else if (this.step1 === 1 && L.f >= 1 && !this.slide) { this.move(p.slip.bot, this.spot('bot'), .8); this.step1 = 2; } else if (this.step1 === 2 && !this.slide) { this.set(L, null, .5, .03); this.to(calm ? 'take' : 'wait'); } };

// Шкот с места: сидящий дотягивается до верёвки, которая лежит рядом на скамье, и подбирает или травит её рукой.
// Ближняя к носу рука тянет, вторая держит, пока первая возвращается. Верёвка проходит ровно столько, сколько ладонь.
// К лебёдке встают, только когда тянет слишком сильно или верёвка на другом борту. Одинаково для обоих мужчин.
// Кому какая верёвка достанется, решает Crew.sheets. Всё в осях лодки, поворот кисти в осях фигуры.
'use strict';
const HAUL = .31, GAP = .13;               // ход руки и расстояние между кулаками на верёвке, м
class Tug {
  constructor(person, role) {
    const V = () => new THREE.Vector3(); this.p = person; this.role = role; this.line = null; this.ask = null; this.v = Array.from({ length: 9 }, V); this.q = [new THREE.Quaternion(), new THREE.Quaternion()]; this.m = new THREE.Matrix4();
    this.edge = V(); this.end = V(); this.near = V(); this.far = V(); this.at = V(); this.out = { at: this.at, grip: 0 }; this.reset();
  }
  reset() { if (this.line) this.line.tug = null; this.line = this.ask = null; this.r = this.a = this.vel = this.u = this.dir = this.open = this.linger = this.age = 0; this.tight = true; }
  get on() { return !!this.line; }
  get works() { return this.on && this.a === 1 && !this.leave; }
  get k() { return smooth(0, 1, this.r); }
  // Сидит рядом с этой верёвкой и не собирается вставать.
  can(l) {
    const p = this.p, b = p.b, c = b.crew; if (!p.man || p.mix || l.held || Math.abs(c.k) !== 1) return false;
    if (this.role === 'crew') return c.k === l.side && c.side === c.k && c.wait < 1 && !c.off && !c.steer && !c.relief && !c.hz && c.wk <= 0 && !c.galley?.on;
    return -c.k === l.side && p.sit && p.dn === 1 && p.sp === 1 && !p.act && !p.pendingGlass && !p.serving;
  }
  // Руки ещё заняты: бокал, приборы или сигарета у губ.
  get full() { const p = this.p; return !!p.eat?.busy || (this.role === 'crew' ? p.fr > 0 : (p.dr || 0) > .02 || p.lit > .5); }
  step(dt) {
    const A = this.ask; this.ask = null; if (!this.line) { if (!A) return; this.line = A.line; A.line.tug = this; this.u = .15; this.vel = 0; this.tight = true; this.age = 0; }
    const l = this.line, mine = A && A.line === l; this.age += dt; this.linger = mine ? 1.1 : this.linger - dt; this.dir = mine ? A.dir : 0;
    if (l.held && this.a) { this.a = 0; }
    this.leave = this.linger <= 0 || !this.can(l) || !!A && !mine;
    if (!this.leave) { if (this.r > 0 || !this.full) this.r = Math.min(1, this.r + dt / .62); if (this.r === 1) this.a = Math.min(1, this.a + dt / .5); }
    else { this.a = Math.max(0, this.a - dt / .45); if (!this.a) this.r = Math.max(0, this.r - dt / .62); if (!this.r) { l.tug = null; this.line = null; this.open = 0; return; } }
    if (this.works) this.pull(l, dt);
    this.open += ((this.tight ? 0 : 1) - this.open) * (1 - Math.exp(-dt * 16)); this.place(l);
  }
  pull(l, dt) {
    const d = this.dir, h = l.hand(), way = d > 0 ? -1 : 1, top = way > 0 ? 1 : 0, left = u => Math.abs(u - this.u); let to = 0;
    if (d) {                               // way: куда идёт рука вместе с верёвкой
      if (this.tight ? left(top) < .02 : left(1 - top) < .02) this.tight = !this.tight;
      const goal = this.tight ? top : 1 - top; to = Math.sign(goal - this.u) * (this.tight ? lerp(.7, 1.75, h) : 2.3) * clamp(left(goal) / .22, .12, 1);
    }
    this.vel += clamp(to - this.vel, -dt * 14, dt * 14); const was = this.u; this.u = clamp(this.u + this.vel * dt, 0, 1);
    if (this.tight && this.u !== was) { const want = (was - this.u) * HAUL / 5, got = l.give(want); if (Math.abs(got) < Math.abs(want) * .2) { this.u = was; this.vel = 0; } }
  }
  // Точки на верёвке: перегиб у края рубки, ближняя рука, дальняя рука.
  place(l) {
    const s = l.side, A = smooth(0, 1, this.a); this.edge.set(s * .275, l.y0 + .104, 1.031); this.end.set(s * .262, 1.0, this.role === 'crew' ? 1.49 : 1.58);
    const L = this.end.distanceTo(this.edge), at = (o, t) => o.copy(this.edge).lerp(this.end, t);
    at(this.near, 1 - (GAP + HAUL * (1 - this.u)) / L); this.near.lerp(this.v[0].set(s * .272, 1.125, 1.104), 1 - A); at(this.far, 1); this.far.lerp(this.v[0].set(s * .278, .80, 1.05), 1 - A);
  }
  rope(idle, V) {                         // шесть точек свободного конца для Line.path
    const s = this.line.side, z = this.end.z, A = smooth(0, 1, this.a), P = [[s * .275, this.line.y0 + .040, .90], this.edge, this.near, this.far, [s * .285, .80, lerp(z, 1.1, .35)], [s * .31, .655, 1.12]];
    return idle.map((p, i) => { const o = P[i]; return i === 2 || i === 3 ? o.clone().lerp(p, 1 - A) : Array.isArray(o) ? p.clone().lerp(V.set(...o), A) : p.clone().lerp(o, A); });
  }
  // Кисть. Вызывает фигура перед расчётом руки, как едока в meal.js. w и q в осях фигуры.
  hand(a, w, q) {
    if (!this.r) return null; const p = this.p, s = a.s, bow = s === -this.line.side, [fore, d, n, x, H, A] = [this.v[1], this.v[2], this.v[3], this.v[4], this.at, this.v[5]], k = bow ? this.k : this.k * smooth(.25, 1, this.a);
    if (!k) return null; H.copy(bow ? this.near : this.far).applyMatrix4(p.gi);
    p.man.joint(A, a.k + 'Arm'); fore.copy(H).sub(A.add(x.set(s * .10, -.20, .02))).normalize(); d.copy(this.edge).applyMatrix4(p.gi).sub(this.v[6].copy(this.end).applyMatrix4(p.gi)).normalize();
    // Кулак продолжает предплечье, верёвка входит в него со стороны большого пальца.
    n.copy(fore); n.y += .35; n.z += .25; n.addScaledVector(d, -n.dot(d)).normalize(); const z = fore.addScaledVector(n, .75).normalize(), y = d.addScaledVector(z, -d.dot(z)).normalize(); x.crossVectors(y, z);
    const Q = this.q[0].setFromRotationMatrix(this.m.makeBasis(x, y, z)), W = p.grip(this.v[7], H, Q, s, .009), o = Math.sin(Math.PI * k); w.lerp(W, k); w.y += .05 * o; w.z += .05 * o; q.slerp(Q, k);
    const loose = bow ? this.open : (1 - this.open) * .7 * Math.abs(Math.sign(this.dir)); this.out.loose = loose; this.out.k = k; this.out.grip = smooth(.7, 1, k) * (bow ? 1 : 1 - .3 * loose); return this.out;
  }
  after(a, base) {                        // пальцы: base уже выставлены, поверх них кулак на верёвке
    const o = this.out, C = this.c || (this.c = [0, 0, 0, 0, 0]), F = [1.30, 1.36, 1.42, 1.46, .72], L = [.78, .84, .90, .94, .42], B = base || [.30, .36, .42, .48, .25]; for (let i = 0; i < 5; i++) C[i] = lerp(B[i], lerp(F[i], L[i], o.loose), smooth(.35, 1, o.k)); this.p.man.curl(a.k, C);
  }
  body(q, part, much = 1) {               // наклон и поворот к носу
    const k = this.k * much; if (!k) return; const s = -this.line.side, r = this.q[1], ax = this.v[8], out = lerp(.5, 1 - this.u, smooth(0, 1, this.a));
    if (part === 'T') { q.multiply(r.setFromAxisAngle(ax.set(0, 1, 0), s * (.42 + .16 * out) * k)); q.multiply(r.setFromAxisAngle(ax.set(1, 0, 0), (.10 + (this.role === 'crew' ? .22 : .40) * out) * k)); q.multiply(r.setFromAxisAngle(ax.set(0, 0, 1), -s * .10 * k)); }
    else { const down = 1 - smooth(1.4, 2.4, this.age); q.multiply(r.setFromAxisAngle(ax.set(0, 1, 0), s * .30 * k)); q.multiply(r.setFromAxisAngle(ax.set(1, 0, 0), lerp(-.30, .16, down) * k)); }      // сначала на верёвку, потом на парус
  }
  look(v) { return this.age < 1.9 ? v.copy(this.near) : v.set(this.line.side * .1, 3.2, .6); }
}

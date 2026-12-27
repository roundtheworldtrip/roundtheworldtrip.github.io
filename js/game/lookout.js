// Пока рулевой сидит за столом или спустился в каюту, курс держит яхта, а за водой
// следит Сергей. Если впереди мель или край карты, он ставит бокал, берётся за
// штурвал и уводит лодку, потом возвращается к столу.
'use strict';
class Lookout {
  constructor() { this.reset(); }
  reset() { this.on = false; this.scan = this.age = 0; this.rest = 0; this.want = null; this.goal = null; }
  // Сколько метров чистой воды, если повернуть на этот курс: сначала дуга, потом
  // прямая. Полоса шире лодки, потому что есть снос и рыскание.
  clear(s, psi, far = 420) {
    const limit = clamp(s.depth - .3, s.draft + .55, 3.6), step = 6, bend = step / 18;
    let a = s.psi, px = s.x, pz = s.z;
    const edge = Math.max(690, Math.max(Math.abs(px), Math.abs(pz)) + 40);    // у самого края остаётся место на разворот
    for (let d = step; d <= far; d += step) {
      a += clamp(wrapPi(psi - a), -bend, bend);
      const x = Math.sin(a), z = -Math.cos(a), wide = 4 + d * .035;
      px += x * step; pz += z * step;
      if (Math.max(Math.abs(px), Math.abs(pz)) > edge) { this.seen = 'edge'; return d; }
      for (const e of [0, -wide, wide]) {
        const X = px - z * e, Z = pz + x * e;
        if (-bed(X, Z) < limit || corsica && this.berths(X, Z)) { this.seen = 'shoal'; return d; }
      }
    }
    return far;
  }
  // У причалов Бонифачо стоят лодки, на карте глубин их нет.
  berths(x, z) { return MARINA.some(p => Math.abs(x - p.x) < 13 && (z - p.z) * p.side > -4 && (z - p.z) * p.side < p.len + 6); }
  // Новый курс: чистая вода важнее всего, затем меньше поворот и без смены галса.
  choose(s, from) {
    let best = null;
    for (let i = -17; i <= 17; i++) {
      const psi = wrapPi(from + i * 10 * RAD), turn = wrapPi(psi - s.psi), twa = wrapPi(s.twa - turn);
      if (Math.abs(twa) < 50 * RAD) continue;                      // носом к ветру лодка встанет
      const swap = Math.sign(twa) !== Math.sign(s.twa) || Math.abs(s.twa - turn) > Math.PI;
      const score = Math.min(this.clear(s, psi), 400) - Math.abs(turn) / RAD * .3 - (swap ? 35 : 0);
      if (!best || score > best.score) best = { psi, score };
    }
    return best && best.psi;
  }
  step(s, dt, hold) {                     // hold: курс, который держит лодка. Вернёт новый или null
    if (hold == null) { this.reset(); return null; }
    if (this.want == null) this.want = hold;
    // Игрок сам выбрал другой курс.
    if (this.goal != null && Math.abs(wrapPi(hold - this.goal)) > .001) { this.want = hold; this.goal = null; this.on = false; }
    this.rest -= dt;
    if (this.on) {
      this.age += dt;
      const off = Math.abs(wrapPi(hold - s.psi));
      if (this.age > 4 && off < 7 * RAD && Math.abs(s.r) < .05 || this.age > 26) { this.on = false; this.rest = 6; }
    }
    if ((this.scan -= dt) > 0) return null;
    this.scan = .4;
    if (s.aground) return null;
    const water = this.clear(s, hold), seen = this.seen;
    let next = null, why = seen;
    if (water < 65 + 20 * Math.max(0, s.u)) {
      next = this.choose(s, hold);
      if (next != null && this.clear(s, next) < water + (water > 60 ? 25 : 6)) next = null;
    } else if (!this.on && this.goal != null && this.rest < -24 && this.clear(s, this.want) >= 420
      && Math.abs(wrapPi(s.twa - wrapPi(this.want - s.psi))) > 50 * RAD) { next = this.want; why = 'back'; }    // обошли, возвращаемся на прежний курс
    if (next == null || Math.abs(wrapPi(next - hold)) < 3 * RAD) return null;
    this.goal = next === this.want ? null : next;
    if (this.goal == null) this.want = next;
    this.on = true; this.age = 0; this.why = why;
    return next;
  }
}

// Мимика: моргание, рот под бормотание, улыбка, смех, брови, прищур, затяжка и выдох. Формы лица сдвигает Man.mimic.
// s: gape рот открыт навстречу еде, chew жуёт, sip глоток, drag затяжка, ex выдох дыма, work тянет изо всех сил, teeth сигарета в зубах (всё 0…1)
'use strict';
class Face {
  constructor() { this.w = { blink: 0, squint: 0, jaw: 0, smileL: 0, smileR: 0, frown: 0, pucker: 0, puff: 0, browIn: 0, browL: 0, browR: 0, browDown: 0 }; this.bt = 1 + Math.random() * 3; this.b = 9; this.jaw = 0; this.pk = 0; this.pt = 0; this.low = true; this.mood = .15; this.mt = 3; this.sm = .1; this.br = [0, 0, 0]; this.bo = [0, 0, 0]; this.ba = 0; this.skew = Math.random() < .5 ? -1 : 1; this.te = 0; }
  step(dt, life, s) {
    const w = this.w; if (!(dt > 0)) return w; const R = Math.random, k = r => 1 - Math.exp(-dt * r), to = (x, y, r) => x + (y - x) * k(r), talk = life.say && !life.laugh; s.teeth = this.te = to(this.te, s.teeth, 8); const busy = Math.max(s.sip, s.drag, s.ex);
    // моргает раз в 2–6 секунд, иногда дважды, и часто вместе с быстрым поворотом головы
    const turn = Math.abs(life.vy) > .9; if (turn && !this.turn && R() < .45 && this.b > .5) this.bt = 0; this.turn = turn; if ((this.bt -= dt) <= 0) { this.b = 0; this.bt = R() < .14 ? .28 : rnd(2, 6) * (life.say ? .8 : 1); } this.b += dt;
    const bl = this.b < .07 ? this.b / .07 : this.b < .10 ? 1 : Math.max(0, 1 - (this.b - .10) / .13);
    // рот идёт за громкостью; на новом слоге губы иногда вытягиваются
    const a = life.say ? life.amp : 0; if (a < .22) this.low = true; else if (this.low && a > .34) { this.low = false; this.pt = R() < .38 ? rnd(.25, .6) : 0; if (R() < .16) this.accent(); } if (!life.say) this.pt = 0;
    this.jaw = to(this.jaw, life.laugh ? .30 + .28 * a : talk ? Math.min(.46, .04 + .50 * a) : 0, a > this.jaw * 2 ? 22 : 13); this.pk = to(this.pk, this.pt, 14);
    // настроение: в покое почти спокойное лицо, собеседнику улыбается, на чужой смех тоже
    if ((this.mt -= dt) <= 0) { this.mt = rnd(3, 8); this.mood = R() < (life.hear || life.say ? .6 : .3) ? rnd(.22, .5) : rnd(0, .12); if (life.hear && R() < .4) this.accent(); }
    this.sm = to(this.sm, life.laugh ? .85 : life.fun ? .65 : this.mood * (talk ? .7 : 1), life.laugh || life.fun ? 6 : 2.2); const sm = this.sm * (1 - .8 * Math.max(busy, .5 * s.teeth, s.work));
    if ((this.ba -= dt) <= 0) this.bo.fill(0); for (let i = 0; i < 3; i++) this.br[i] = to(this.br[i], this.bo[i], this.bo[i] ? 12 : 5);
    const open = 1 - Math.max(s.drag, s.ex, s.teeth), sq = clamp(.10 + .50 * sm + .30 * s.drag + .35 * s.teeth + .35 * s.work, 0, .75);
    w.blink = Math.max(bl, .08 + .30 * s.sip); w.squint = sq * (1 - bl); w.jaw = Math.max(this.jaw * (.25 + .75 * open) * (1 - s.sip), .10 * s.sip, .05 * s.teeth); w.smileL = sm * (this.skew > 0 ? 1 : .78); w.smileR = sm * (this.skew > 0 ? .78 : 1);
    w.pucker = clamp(Math.max(this.pk * (1 - this.sm), .30 * s.sip, .60 * s.drag, .55 * s.ex, .22 * s.teeth), 0, 1); w.puff = .30 * s.ex; w.browIn = this.br[0]; w.browL = this.br[1]; w.browR = this.br[2]; w.browDown = clamp(.10 + .25 * s.drag + .55 * s.work - this.br[0], 0, .7); w.frown = .28 * s.work; if (s.gape || s.chew) { const c = (s.chew || 0) * (1 - (s.gape || 0)); w.jaw = Math.max(w.jaw * (1 - .7 * c), .62 * (s.gape || 0), .13 * c * s.beat); w.pucker = Math.max(w.pucker, .20 * c * (1 - s.beat)); w.smileL *= 1 - .5 * c; w.smileR *= 1 - .5 * c; w.puff = Math.max(w.puff, .16 * c); } w.open = clamp((w.jaw - .02) / .10, 0, 1) * (1 - .8 * (s.chew || 0) * (1 - (s.gape || 0))); return w;
  }
  accent() { const R = Math.random, a = rnd(.25, .6), one = R() < .25; this.ba = rnd(.35, .9); this.bo = [one ? 0 : a * .8, one && this.skew < 0 ? 0 : a, one && this.skew > 0 ? 0 : a]; }      // брови: обе или одна
}

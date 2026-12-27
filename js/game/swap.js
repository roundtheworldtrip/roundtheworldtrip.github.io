// Смена мест. boat.me — место у штурвала, boat.crew — место на шкотах. Люди меняются местами,
// а boat.cast помнит, кто где: cast.crew всегда Сергей, cast.me всегда игрок.
// Чтобы сменить рулевого, запишите в game.helm 'crew' или 'me'. Переход показан целиком: сидящий у столика берётся
// за обод, рулевой садится напротив, оба остаются на своих скамьях, и дальше каждый идёт на новое место.
'use strict';
class Swap {
  constructor(game) { this.g = game; game.helm = game.helm || 'me'; this.at = 'me'; this.phase = null; this.t = 0; }
  get busy() { return !!this.phase; }
  // Сразу, без перехода: при входе на борт или когда второй спит.
  now(who) {
    const { boat } = this.g, c = boat.crew, m = boat.me;
    this.g.helm = who; this.stop(); m.recall(this.g, 0);
    this.g.dining?.reset(); c.tug.reset(); m.tug.reset();
    if (this.at === who) return;
    c.k = c.side = Math.sign(c.k) || 1; c.fr = c.wk = c.hz = 0; c.job = null; c.linger = 0; m.act = m.pendingGlass = null;
    this.trade(0); m.sit = false; m.dn = m.sp = 0; m.desk = null; Object.assign(MINE, RAIL); m.mix = c.mix = null;
    c.slip.mug.set(0, 0, 0); c.slip.bot.set(0, 0, 0);
  }
  stop() { const { boat } = this.g; boat.crew.relief = false; if (this.phase) boat.me.sit = false; this.phase = null; }
  step(dt) {
    const g = this.g, c = g.boat.crew, m = g.boat.me;
    if (!this.phase) {
      if (g.helm === this.at || !c.man || !m.man || m.out) return;      // у лебёдки: сначала вернётся
      if (g.dining?.active) { g.dining.finish(); return; }      // сначала убирают со стола
      this.phase = 'relief'; this.t = 0;
    }
    this.t += dt;
    if (this.phase !== 'rise' && g.helm === this.at) { this.stop(); return; }      // передумали
    if (this.phase === 'relief') {                 // доделал своё у лебёдки, поставил бокал, взялся за обод
      c.relief = true;
      if (c.hz >= .97 || this.t > 9) this.phase = 'sit';
    } else if (this.phase === 'sit') {             // рулевой садится напротив, свой бокал ставит на столик
      c.relief = m.sit = true;
      if (m.dn < 1 || m.sp < 1 || m.act || m.serving || m.pendingGlass) return;
      if (!m.has) { m.put(); return; }
      if (c.fr > 0 || c.wk > 0 || c.tug.on || m.tug.on || Math.abs(c.k) < 1) return;
      this.trade(1.05); this.phase = 'rise'; this.t = 0;
    } else {                                       // новый рулевой идёт к штурвалу
      c.relief = false; m.sit = this.t < .8;
      if (!m.sit && m.dn === 0 && m.sp === 0) { this.phase = null; g.swapped?.(this.at); }
    }
  }
  // Люди меняются ролями, а позы, бокалы и бутылка остаются там, где были.
  trade(time) {
    const { boat } = this.g, c = boat.crew, m = boat.me, V = THREE.Vector3;
    boat.g.updateMatrixWorld(true);
    const was = [c.freeze(time), m.freeze(time)], table = p => p.clone().applyMatrix4(c.seat.matrix), held = !!c.smokes;
    c.seat.updateMatrix(); const mug = table(c.mug.position), bottle = table(c.bot.position), glass = m.mug.position.clone(), had = m.has;
    for (const n of ['man', 'life', 'face', 'outfit', 'loading', 'smokes', 'lit', 'quiet']) [c[n], m[n]] = [m[n], c[n]];
    c.g.add(c.man.root); m.g.add(m.man.root);
    c.arm.forEach((a, i) => { const b = m.arm[i]; [a.motion, b.motion] = [b.motion, a.motion]; [a.plane, b.plane] = [b.plane, a.plane]; });
    c.fit(); m.fit(); m.own(); c.man.shown = m.man.shown = null; c.mask(0);
    for (const l of c.lines || []) { l.release(); l.who = 'crew'; }
    [c.level, m.level] = [had ? m.level : 0, c.level]; m.has = true; m.act = m.pendingGlass = null; m.strideDir = null; m.teeth = held && time ? 1 : 0; m.sc = 8.6;
    c.k = c.side = -c.k; c.wait = c.hz = 0; c.forMe = c.next = c.relief = false; c.ask = null; c.job = c.plan = null; c.hang = 0; c.linger = c.q[0] = c.q[1] = 0;
    c.clock = c.level < .3 ? 40 : 0; c.restDir = null;
    // Скамья теперь другая: считаем, насколько посуда стоит в стороне от своих мест на ней.
    c.seat.position.set(Math.sign(c.k) * SIT.x, c.low, SIT.z); c.seat.rotation.y = -c.k * 1.26; c.seat.updateMatrix();
    const ty = TBL.y - c.low; c.slip.mug.copy(glass).sub(table(new V(-.085, ty, .375))); c.slip.bot.copy(bottle).sub(table(new V(.116, ty, .385)));
    if (!had) c.slip.mug.set(0, 0, 0);
    m.desk = mug; m.mug.rotation.y = 0; Object.assign(MINE, mug);
    if (time) { [m.mix, c.mix] = was; c.mix.hand = true; }
    const { cast } = boat; [cast.crew, cast.me] = [cast.me, cast.crew];
    this.at = this.at === 'me' ? 'crew' : 'me';
    this.g.traded?.(this.at, time);
  }
}

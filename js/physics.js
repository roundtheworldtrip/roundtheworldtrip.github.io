// Физика яхты. Паруса и киль считаются как крылья: сила зависит от угла к вымпельному ветру.
// Обозначения: psi — курс (0 = север, по часовой), u — ход вперёд, v — снос вправо,
// phi — крен (+ вправо), boom — угол гика (+ гик справа).
'use strict';
const RAD = Math.PI / 180;
const tab = (T, x) => { for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } return T[T.length - 1][1]; };
const CL = [[0, 0], [4, .28], [8, .78], [12, 1.18], [16, 1.42], [21, 1.5], [27, 1.38], [35, 1.16], [50, .88], [70, .45], [90, 0], [180, 0]];
const CD = [[0, .045], [8, .055], [14, .10], [21, .20], [27, .34], [35, .52], [50, .82], [70, 1.10], [90, 1.22], [120, 1.0], [180, .1]];
class BoatSim {
  constructor() {
    this.m = 1650; this.draft = 1.35;
    this.sheet = .75; this.jib = .75; this.helm = 0; this.helmCmd = 0; this.reef = 0; this.jibSet = 0; this.jibK = 0;
    this.reset(0, 0, 96 * RAD);
  }
  reset(x, z, psi) {
    Object.assign(this, { x, z, psi, mooring: null, contact: 0, approach: 0, mainK: 1, reefK: this.reef, prevGood: null, helm: 0, helmCmd: 0, slope: null, bowRel: 0, choke: 0, u: 0, v: 0, r: 0, phi: 0, p: 0, y: 0, vy: 0, pitch: 0, q: 0, boom: .6, jibA: .6, vb: 0, vj: 0, aground: false, gybe: 0, lastGood: { x, z, psi }, goodT: 0, alphaM: 0, alphaJ: 0, aws: 0, awa: 0, tws: 0, twa: 0, depth: 10, slam: 0, flow: { m: 0, j: 0 }, bub: { m: 0, j: 0 }, load: { m: 0, j: 0 } });
  }
  // reef — выбранная ступень, reefK — сколько ткани уже собрано.
  // Для паруса и для силы тяги берём одно и то же положение.
  reefValue(full, first, second) {
    const k = this.reefK;
    return k <= 1 ? lerp(full, first, k) : lerp(first, second, k - 1);
  }
  sheetMax() { return lerp(5, 84, this.sheet) * RAD; }
  jibMax() { return lerp(11, 72, this.jib) * RAD; }
  // угол паруса, при котором сейчас тяга вперёд максимальна
  best(awa, main) {
    const a = Math.abs(awa); let bestT = -9, bd = 0;
    for (let d = main ? 5 : 11; d <= (main ? 84 : 72); d += 1) { const al = Math.max(0, a / RAD - d); const f = tab(CL, al) * Math.sin(a) - tab(CD, al) * Math.cos(a); const side = Math.abs(tab(CL, al) * Math.cos(a)); const s = f - side * .10; if (s > bestT) { bestT = s; bd = d; } }
    return bd * RAD;
  }
  // какая доля возможной тяги сейчас взята с паруса (игроку показываем только после упражнения)
  eff(main) {
    const a = Math.abs(this.awa), f = d => { const al = Math.max(0, a / RAD - d); return tab(CL, al) * Math.sin(a) - tab(CD, al) * Math.cos(a) - Math.abs(tab(CL, al) * Math.cos(a)) * .10; };
    const m = f(this.best(this.awa, main) / RAD), c = f(Math.min(a / RAD, Math.abs(main ? this.boom : this.jibA) / RAD)); return m > .05 ? clamp(c / m, 0, 1) : 0;
  }
  effAll() { return this.jibK > .5 ? (this.eff(true) + this.eff(false)) / 2 : this.eff(true); }
  over() { const m = Math.abs(this.boom) < this.best(this.awa, true) - 3 * RAD, j = this.jibK > .5 && Math.abs(this.jibA) < this.best(this.awa, false) - 3 * RAD; return m || j; }
  sail(area, ang, W, phi) {             // сила паруса в осях лодки: [вперёд, вправо, угол атаки]
    const s = Math.hypot(W.f, W.s); if (s < .05) return [0, 0, 0];
    const be = Math.atan2(-W.s, -W.f), al = wrapPi(be + ang), a = Math.abs(al) / RAD;
    const cl = tab(CL, a), cd = tab(CD, a) + cl * cl / 16;
    const q = .5 * 1.22 * s * s * area * Math.cos(phi) ** 1.4, sg = Math.sign(al);
    return [q * (cl * sg * Math.sin(be) - cd * Math.cos(be)), q * (-cl * sg * Math.cos(be) - cd * Math.sin(be)), al];
  }
  step(dt, t) {
    const sp = Math.sin(this.psi), cp = Math.cos(this.psi), w = windAt(this.x, this.z, t);
    // румпель идёт плавно, а тяжёлый корпус отзывается с задержкой и по инерции ещё доворачивает
    this.helm += clamp(this.helmCmd - this.helm, -.35 * dt, .35 * dt);
    const vx = sp * this.u + cp * this.v, vz = -cp * this.u + sp * this.v;
    const ax = w.x - vx, az = w.z - vz;
    const W = { f: ax * sp - az * cp, s: ax * cp + az * sp - this.p * 3.5 };
    this.aws = Math.hypot(W.f, W.s); this.awa = Math.atan2(-W.s, -W.f);
    this.tws = w.speed; this.twa = wrapPi(w.from - this.psi);
    // --- гик и стаксель: свободны до предела, который задаёт шкот ---
    const swing = (ang, max, vel, k) => {
      let tgt = -this.awa;
      if (Math.abs(this.awa) > 150 * RAD && Math.sign(tgt) !== Math.sign(ang) && Math.abs(this.awa) > (180 - (Math.abs(ang) > .5 ? 13 : 5)) * RAD) tgt = Math.sign(ang) * max;
      tgt = clamp(tgt, -max, max);
      const s2 = this.aws * this.aws;
      vel += ((tgt - ang) * (k * s2 + .6) - vel * (1.1 + .32 * this.aws)) * dt;
      ang += vel * dt;
      if (Math.abs(ang) > max) { ang = Math.sign(ang) * max; if (Math.abs(vel) > 1.1) this.gybe = Math.min(1, Math.abs(vel) / 3); vel *= -.12; }
      return [ang, vel];
    };
    // К швартовке первым уходит стаксель, затем ложится на гик грот.
    // Доля поднятой ткани одна и для силы тяги, и для видимой формы паруса.
    const stop = this.mooring ? 1 : this.approach;
    const hoist = 1 - smooth(.15, .95, stop);
    this.mainK += clamp(hoist - this.mainK, -dt*.12, dt*.13);
    const boomLimit = lerp(.016, this.sheetMax(), smooth(0, .66, this.mainK));
    [this.boom, this.vb] = swing(this.boom, boomLimit, this.vb, .16);
    [this.jibA, this.vj] = swing(this.jibA, this.jibMax(), this.vj, .30);
    const jib = this.jibSet * (1 - smooth(0, .41, stop));
    this.jibK += clamp(jib - this.jibK, -dt * .5, dt * .5);
    this.reefK += clamp(this.reef - this.reefK, -dt * .42, dt * .54);
    const am = this.reefValue(12.6, 9.4, 6.6) * lerp(1.12, 1, this.jibK);
    const aj = this.reefValue(10.2, 8.4, 5.6) * this.jibK, hc = this.reefValue(4.9, 4.2, 3.5);
    const M = this.sail(am * this.mainK * this.mainK, this.boom, W, this.phi), J = this.sail(aj, this.jibA, W, this.phi);
    // перетянутый стаксель гонит ветер в грот и мешает ему
    const choke = this.jibK * smooth(24 * RAD, 36 * RAD, Math.abs(J[2])); M[0] *= 1 - .22 * choke; this.choke = choke;
    this.alphaM = M[2]; this.alphaJ = J[2];
    const flap = a => 1 - smooth(1.5 * RAD, 7 * RAD, Math.abs(a)), bub = a => 1 - smooth(8 * RAD, 14 * RAD, Math.abs(a)); this.flow.m = flap(M[2]); this.flow.j = flap(J[2]);
    this.bub.m = Math.max(bub(M[2]), choke * .8 * (1 - smooth(14 * RAD, 26 * RAD, Math.abs(M[2])))); this.bub.j = bub(J[2]);
    const taut = (a, m, F) => Math.abs(a) > m - .03 ? Math.min(Math.hypot(F[0], F[1]) / 900, 1.8) : 0; this.load.m += (taut(this.boom, this.sheetMax(), M) - this.load.m) * Math.min(1, dt * 6); this.load.j += (taut(this.jibA, this.jibMax(), J) - this.load.j) * Math.min(1, dt * 6);
    let X = M[0] + J[0], Y = M[1] + J[1];
    // ветер на корпус и рангоут
    const hw = .5 * 1.22 * this.aws; X += hw * W.f * 1.7; Y += hw * W.s * 3.6;
    let N = -M[1] * lerp(.30, .62, this.jibK) + J[1] * 1.45 - (M[0] + J[0]) * hc * Math.sin(this.phi) * .62 - M[0] * Math.sin(this.boom) * 1.1 * .5;
    // у самого ветра стаксель выносят на ветер: он помогает носу перейти линию ветра
    N += Math.sin(this.helm) * this.aws * this.aws * 40 * (1 - smooth(30 * RAD, 50 * RAD, Math.abs(this.awa)));
    const heel = (M[1] + J[1]) * (hc + .55);
    // --- корпус ---
    const u = this.u, v = this.v, au = Math.abs(u), V = Math.hypot(u, v);
    X -= Math.sign(u) * (30 * u * u + 12 * au + 430 * Math.pow(au / 3.15, 8));
    // киль
    const Fk = -(3050 * au * v + 1900 * Math.abs(v) * v); Y += Fk;
    if (V > .3) X -= Math.sign(u) * Math.min(Fk * Fk / (2050 * V * V + 300), 260);
    // руль (корма уходит в сторону, обратную повороту)
    const xr = 2.95, vr = v - this.r * xr;
    const inflow = u * au * Math.sin(this.helm) + au * vr;
    const Fr = -clamp(260 * inflow, -500 * u * u - 25, 500 * u * u + 25);
    Y += Fr; N += -Fr * xr; X -= Math.sign(u) * Math.abs(Math.sin(this.helm)) * 42 * u * u;
    N -= this.r * (1700 * au + 1500 + 26000 * Math.abs(this.r)); N += -420 * u * v * .35;
    // --- глубина и мель ---
    this.depth = -bed(this.x, this.z) + this.y;
    const need = this.draft * Math.cos(this.phi) + .05, over = need - this.depth;
    this.aground = over > 0;
    if (over > 0) { const k = Math.min(over * 26000, 22000); const n = Math.max(V, .04); X -= u / n * Math.min(k, this.m * n / dt * .5); Y -= v / n * Math.min(k, this.m * n / dt * .5); N -= this.r * 30000 * Math.min(over, .5); }
    // В конце захода помощник гасит остаток хода, чтобы не дёрнуть швартовы.
    if (this.approach && !this.mooring) {
      // При сильном боковом ветре теряем ход быстрее из-за сопротивления
      // киля. Оставляем запас для руля, пока можно достать до бочки.
      const reserve = .33 * smooth(9, 17, this.tws);
      const excess = u - lerp(3, .62 + reserve, this.approach);
      X -= Math.min(780, 1120 * Math.max(0, excess));
    }
    // Нос и корма на отдельных концах. Качка и ветровой снос сохраняются.
    if (this.mooring) {
      const dx = this.mooring.x - this.x, dz = this.mooring.z - this.z;
      X += 460 * (sp * dx - cp * dz) - 1820 * u;
      Y += 710 * (cp * dx + sp * dz) - 2400 * v;
      const yaw = wrapPi((this.mooring.psi ?? this.psi) - this.psi);
      N += 7100 * yaw - 20400 * this.r;
    }
    // --- уравнения движения ---
    const mx = this.m * 1.15, my = this.m * 1.65;
    this.u += (X / mx + this.v * this.r * .9) * dt; this.v += (Y / my - this.u * this.r * .62) * dt; this.r += N / 26000 * dt;
    this.u = clamp(this.u, -3, 7); this.v = clamp(this.v, -3, 3); this.r = clamp(this.r, -1.2, 1.2);
    this.psi = wrapPi(this.psi + this.r * dt);
    this.x += (Math.sin(this.psi) * this.u + Math.cos(this.psi) * this.v) * dt;
    this.z += (-Math.cos(this.psi) * this.u + Math.sin(this.psi) * this.v) * dt;
    if (corsica) {
      this.contact = Math.max(0, this.contact - dt);
      bonFenders(this);
    }
    // --- крен, качка ---
    const S = this.slope || { r: 0, p: 0, h: 0 };
    const crew = 2300 * clamp(-heel / 6500, -1, 1) * Math.cos(this.phi);
    let rm = -17500 * Math.sin(this.phi - S.r * .55);
    this.p += ((heel + crew + rm - this.p * 5200) / 5200 + this.r * this.u * .10) * dt;
    this.phi = clamp(this.phi + this.p * dt, -1.1, 1.1);
    this.q += ((S.p * .85 + .012 * -clamp(X, -400, 400) / 400 - this.pitch) * 13 - this.q * 4.2) * dt; this.pitch += this.q * dt;
    const vy0 = this.vy; this.vy += ((S.h - this.y) * 20 - this.vy * 5) * dt; this.y += this.vy * dt;
    if (this.depth > 3.2 && !this.contact) { this.goodT += dt; if (this.goodT > 8) { this.goodT = 0; this.prevGood = this.lastGood; this.lastGood = { x: this.x, z: this.z, psi: this.psi }; } } else this.goodT = 0;
    this.gybe = Math.max(0, this.gybe - dt * 1.2);
  }
  waves(t) {                            // поверхность под корпусом: нос, корма, борта
    const s = Math.sin(this.psi), c = Math.cos(this.psi), at = (f, b) => waveH(this.x + s * f + c * b, this.z - c * f + s * b, t);
    const b = at(2.6, 0), a = at(-2.6, 0), l = at(0, -1), r = at(0, 1), m = at(0, 0);
    this.slope = { h: (b + a + l + r + m) / 5, p: Math.atan((b - a) / 5.2), r: Math.atan((l - r) / 2) };
    this.bowRel = b - (this.y + Math.sin(this.pitch) * 2.6);
  }
  unstick() { const g = this.prevGood || this.lastGood; const sh = this.sheet, j = this.jib; this.reset(g.x, g.z, g.psi + Math.PI); this.sheet = sh; this.jib = j; }
}

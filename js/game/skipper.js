// Рулевой: модель игрока из player-model.js (пока она грузится, простая фигура) и штурвал. Стоит за штурвалом или сидит за столиком напротив матроса,
// ставит бокал на стол, пьёт и курит. Глаза этой модели и есть камера вида с борта.
'use strict';
const WHEEL = { y: 1.06, z: 2.34, r: .34 }, SK = 1.12, SEAT = 1.32;       // SK — рост рулевого против матроса, SEAT — разворот к столику, когда сидит
const HOLD = { c: .82, r: .34, t: .42 };       // хват: угол ладони от верха обода, насколько она уезжает вместе с ним, сколько длится перехват
const STEP = { x: .20, z: 0, yaw: .22, lean: .53 };       // за бокалом в подстаканник: полшага вправо, правым плечом вперёд
const FADE = [[.95, 1.45], [-.45, -.15]];       // где рука от первого лица проявляется (0 плечо, 1 локоть, 2 запястье): когда смотрит вперёд и когда вниз
class Skipper extends Person {
  constructor(boat) {
    super(boat, { beard: false, sailor: false, mat: { shirt: [0x2f6690, .85], sleeve: [0x2f6690, .85], pants: [0xc9b48c, .9], hair: [0x3a2a1c, .9], cap: [0xf2efe6, .8], boot: [0xf2efe6, .6] } });
    this.g.scale.setScalar(SK); this.sit = false; this.dn = 0; this.F = 0; this.eye = new THREE.Vector3(0, 1.85, 2.7); this.gi = new THREE.Matrix4(); this.level = 0; this.sp = 0; this.has = false; this.act = null; this.at = 0; this.smokes = false; this.lit = 0; this.sc = 0; this.hid = null; this.down = 0; this.gaze = 0;
    this.my = this.glass(boat.g); this.mug = this.my.g; this.mug.rotation.order = 'YXZ'; this.mug.visible = false; this.cigarette(); this.wheel();
    this.sleeves(); this.bend = 0; this.rim = [-1, 1].map(s => ({ c: -s * HOLD.c, g: -s * HOLD.c, to: 0, mv: 1, an: -s * HOLD.c, up: 0 })); this.tn = 0; this.still = 0; this.Z = SK;           // Z — во сколько раз фигура крупнее своих осей
    // от первого лица видны только кисти и предплечья, а тень остаётся целой
    this.hm = []; for (const r of [this.torso, this.hips, ...this.arm.flatMap(a => [a.a, a.j]), ...this.leg.flatMap(l => [l.a, l.b, l.j, l.foot])]) r.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); this.hm.push(o.material); } });
    if (self.PLAYER) this.wear('PLAYER');
  }
  wear(id) { super.wear(id); this.own(); }
  own() {                                 // чьё тело сейчас у штурвала: рост и руки берём у него
    const M = this.man; if (!M) return;
    this.Z = 1; this.gap = [-1, -1]; this.g.scale.setScalar(1); this.hid = null; this.hm = M.mesh.map(m => m.material);
  }
  sleeves() {                             // предплечье от первого лица: у локтя растворяется, чтобы не было обрубка
    for (const a of this.arm) { const g = new THREE.CylinderGeometry(.034, .046, 1, 20, 12), p = g.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; c[i * 4 + 3] = smooth(-.46, .02, p.getY(i)); } g.setAttribute('color', new THREE.BufferAttribute(c, 4)); a.b.geometry = g; a.solid = a.b.material; a.soft = a.solid.clone(); a.soft.vertexColors = a.soft.transparent = true; }
  }
  wheel() {
    const b = this.b, M = b.M, { y, z, r } = WHEEL; const ped = this.lathe([[0, 0], [.13, 0], [.13, .02], [.070, .06], [.050, .30], [.042, .74], [.044, .84], [.034, .875], [0, .885]], M.white); ped.position.set(0, .22, z - .13); b.rod([0, y, z - .13], [0, y, z + .03], .022, M.steel, null, 16);
    const w = this.wh = new THREE.Group(); w.position.set(0, y, z); b.g.add(w); this.m(new THREE.TorusGeometry(r, .0155, 14, 72), M.varnish, w); this.m(new THREE.TorusGeometry(r - .021, .006, 10, 72), M.steel, w); this.m(new THREE.CylinderGeometry(.042, .042, .05, 24).rotateX(Math.PI / 2), M.steel, w);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.rod([Math.sin(a) * .03, Math.cos(a) * .03, 0], [Math.sin(a) * (r - .01), Math.cos(a) * (r - .01), 0], .0075, M.steel, w, 10); }
    this.m(new THREE.TorusGeometry(r, .019, 12, 10, .20).rotateZ(Math.PI / 2 - .10), M.ropeR, w);    // метка: когда она наверху, руль прямо
    Deck.wheel(this);
  }
  // Сидя кисть ходит между бедром и лицом. На высоте столешницы она
  // обходит край снаружи: чем ближе к доске, тем дальше от неё в сторону скамьи.
  // К бокалу на столе правая рука идёт поверх доски.
  roundTable(w, q, f) {
    const c = this.edge || (this.edge = new THREE.Vector3()), side = Math.sign(this.g.position.x) || 1;
    c.set(0, 0, .10).applyQuaternion(q).add(w).applyMatrix4(this.g.matrix);
    const level = 1 - smooth(.05, .15, Math.abs(c.y - TBL.y)), along = 1 - smooth(.31, .40, Math.abs(c.z - TBL.z));
    const push = Math.max(0, .312 - c.x * side) * level * along * f;
    if (push) w.add(c.set(side * push, 0, 0).transformDirection(this.gi).multiplyScalar(push));
  }
  // Ладонь держится за одно место обода и едут они вместе. Уехала далеко — рука перехватывает обод с другой стороны, вторая в это время держит.
  // g: место хвата на самом ободе, an: где ладонь сейчас, up: насколько она отошла от обода, away: рука занята другим делом
  hold(turn, dt, away, bow) {
    // Опускаем опорную руку по ободу вместе с наклоном корпуса.
    // Резкая смена допустимого угла посреди перехвата дёргала локоть.
    const R = this.rim, lim = lerp(HOLD.r,.2,bow);
    R.forEach((h,i) => { h.c = (i ? -1 : 1)*lerp(HOLD.c,1.28,bow); });
    const d = turn - this.tn, w = dt > 0 ? d / dt : 0, dir = -Math.sign(w), jump = Math.abs(d) > .5; this.tn = turn; if (!(dt > 0) && !jump) return; this.still = Math.abs(w) < .08 ? this.still + dt : 0;
    R.forEach((h, i) => {
      if (away[i] >= .98 || jump) {
        h.g = h.c + turn;
        h.mv = 1;
      } else if (h.mv < 1) {
        h.mv = Math.min(1,h.mv+dt/HOLD.t);
        // Положение следующего хвата задано на ободе. При остановке
        // руля корректируем промах постепенно, пока кисть в воздухе.
        const center = turn+h.c+clamp(w,-1.6,1.6)*HOLD.t*(1-h.mv);
        const err = center-h.to;
        h.to += (err-clamp(err,-lim,lim))*(1-Math.exp(-dt*12));
        if (h.mv === 1) h.g = h.to;
      }
    });
    const off = h => h.g-turn-h.c;
    const go = (h,a) => {
      h.to = h.c+a+turn+clamp(w,-1.6,1.6)*HOLD.t;
      h.mv = 0;
    };
    const can = R.filter((h,i) => away[i] < .45 && h.mv === 1);
    if (can.length && R.every(h => h.mv >= 1)) {
      const far = bow > .64 && can.find(h => Math.abs(off(h)) > .3); if (far) go(far, 0); else if (Math.abs(w) > .2) { const [a, b] = can.sort((x, y) => (off(y) - off(x)) * dir), e = off(a) * dir; if (e > lim || b && e > .07 && e - off(b) * dir < .25) go(a, -dir * lim); }
      else if (this.still > .5) { const a = can.sort((x, y) => Math.abs(off(y)) - Math.abs(off(x)))[0]; if (Math.abs(off(a)) > .25) go(a, 0); }
    }
    R.forEach((h, i) => {
      // Не сбрасываем угол посреди жеста. Пока рука отходит,
      // плавно переносим её следующую точку опоры к центру хвата.
      const free = smooth(.08,.98,away[i]);
      const along = h.mv < 1 ? lerp(h.g,h.to,smooth(0,1,h.mv)) : h.g;
      // Пока вторая ладонь в воздухе, обод может уйти ниже
      // вытянутой руки. Позволяем ободу скользить в пальцах,
      // чтобы плечо не дёргало за собой весь корпус.
      const side = i ? -1 : 1, angle = side*lerp(along-turn,h.c,free);
      const high = 1+.21*bow;
      h.an = side*(angle > high ? high+.16*Math.tanh((angle-high)/.16)
        : angle < .27 ? .27-.19*Math.tanh((.27-angle)/.19) : angle);
      // И отрыв, и касание начинаются с нулевой радиальной скорости.
      h.up = (1-free) * (4*h.mv*(1-h.mv)) ** 2;
    });
  }
  get busy() { return !!this.act; }
  put() { if (this.b.cleared && this.sit) return; if (!this.has) { this.pendingGlass = 'put'; this.tryGlass(); } }
  drink() {
    if (this.has && !this.act && !this.serving && this.level > .12) {
      this.pendingGlass = 'sip'; this.tryGlass();
    }
  }
  // Нажал B во время перехода между скамьями или сразу после X.
  // Сначала доходим до места. До этого момента обе руки свободны.
  get tug() { return this._tug || (this._tug = new Tug(this, 'me')); }
  tryGlass() {
    const to = this.sit ? 1 : 0;
    if (this.out || this.dn !== to || this.sp !== to || Math.abs(this.b.crew.k) < 1 || this.serving || this.eat?.on || this.tug.on) return;
    this.act = this.pendingGlass; this.pendingGlass = null;
    if (this.act === 'put') {
      this.has = true; this.level = 0; this.at = -.35 - .25 * this.dn;
    } else this.at = -.5 * this.dn;
  }
  // Идёт к своей лебёдке, пока второй сидит напротив (js/mate.js). Возвращает false, если руки или рот ещё заняты.
  lend(G, l) {
    if (this.out || !this.man || this.mix || !this.sit || this.dn !== 1 || this.sp !== 1 || this.act || this.pendingGlass || this.serving || this.tug.on || this.eat?.busy || (this.dr || 0) > .02) return false;
    if (!this.mate) this.mate = new Mate(this.b, this);
    this.mate.start(l, -Math.sign(this.b.crew.k)); this.out = true; if (this.eat) this.eat.rest = true;
    if (G.eyes === 'helm') G.refocus?.(1); return true;
  }
  recall(G, time) {                       // снова на своём месте за столиком
    if (!this.out) return; const c = this.mate; this.mix = time ? c.freeze(time) : null; if (time) this.mix.hand = true; c.mix = c.job = null; c.linger = c.dir = 0; this.out = false;
    this.teeth = this.smokes ? 1 : 0; this.sc = 8.6; this.lit = c.lit; this.strideDir = this.hid = null; this.man.shown = null; if (time && G.eyes === 'helm') G.refocus?.(1);
  }
  away(G, t, dt) {
    const c = this.mate; c.smokes = this.smokes; c.quiet = this.quiet; this.wh.rotation.z = -G.sim.helm * 4.2; this.my.update(this.level, dt); this.dr = this.ey = this.near = 0;
    if (G.eyes !== 'helm') c.mask(0); if (this.eat) this.eat.rest = true;
    c.update(G.sim, t, dt); this.canCall = c.canCall; this.mo = c.mo; if (c.home) this.recall(G, LENT);
  }
  update(G, t, dt) {
    if (this.out) return this.away(G, t, dt);
    const V = this.v, S = smooth, sim = G.sim, g = this.g, own = G.eyes === undefined ? G.view === 'fp' : G.eyes === 'helm';      // own: камера в глазах того, кто у штурвала
    const cw = this.b.crew, to = this.sit ? 1 : 0;
    const pour = this.serving = cw.forMe && cw.clock % 10 < 6.9;
    const tug = this.tug; tug.step(dt);
    if (this.pendingGlass) this.tryGlass();
    // Во время глотка и подачи не меняем опорную ногу. Запрос сесть
    // или встать остаётся в sit и выполнится, когда руки освободятся.
    const ea = this.eat; if (ea) ea.rest = !!(this.act || pour || tug.on) || Math.abs(cw.k) < 1 || this.sit !== (ea.meal && !ea.meal.pocket) && !!ea.meal || !this.sit && Math.abs(sim.helm) > .32;
    const wait = this.act || pour || Math.abs(cw.k)<1 || !!ea?.busy || tug.on;
    // Если X нажали повторно на полушаге, сначала гасим скорость.
    // Корпус и бокал используют одно направление движения.
    const dir = this.sit ? 1 : -1;
    const rest = (this.dn === 0 || this.dn === 1) && (!this.has || this.sp === this.dn);
    if (rest || this.strideDir == null) this.strideDir = dir;
    else if (!wait) this.strideDir += clamp(dir-this.strideDir,-dt*8,dt*8);
    const step = this.strideDir*dt;
    // Одна шкала в обе стороны. Сначала достаём бокал, затем
    // переносим его вместе с корпусом, потом отпускаем. Две
    // независимые шкалы давали разный путь при посадке и вставании.
    const was = this.sp;
    if (!this.has) {
      this.sp = to;
      if (!wait) this.dn = clamp(this.dn+step/2.08,0,1);
    } else if (!wait) {
      this.sp = clamp(this.sp+step/3.84,0,1);
      this.dn = clamp((this.sp-.23)/.54,0,1);
    }
    // При смене галса путь на другую скамью проходит за штурвалом.
    // Время переноса ноги идёт равномерно, сглаживаем только сами шаги.
    // Двойная интерполяция ускоряла ступню в середине прохода.
    const sk = Math.min(this.dn, Math.abs(cw.k)), k = S(0, 1, sk);
    const bench = -Math.sign(cw.k) || 1, wn = lerp(G.side, bench, k);
    const cross = 1 - S(.36, 1, sk);
    // бокал: поставить на стол, взять, выпить, вернуть
    let reach = 0, carry = 0, tilt = 0, bring = 1; const c = this.at += dt;
    if (this.act === 'put') { reach = S(.1, 1.0, c) * (1 - S(1.35, 2.1, c)); bring = S(.1, 1.0, c); if (c > 2.2 + .4 * k) { this.act = null; this.b.crew.serve(); } }
    if (this.act === 'sip') {
      carry = S(.87,1.74,c)*(1-S(3.54,4.37,c));
      reach = Math.max(S(0,.8,c)*(1-S(1,1.8,c)),S(3.54,4.29,c)*(1-S(4.47,5.24,c)));
      tilt = S(1.74,2.28,c)*(1-S(3,3.54,c));
      if (tilt > .85) this.level = Math.max(.03,this.level-dt*.24);
      if (c > 5.24+.36*k) {
        this.act = null;
        if (this.level < .13) { this.level = 0; this.b.crew.serve(); }
      }
    }
    // сел или встал: бокал переносит с собой, sp: 0 — подстаканник, 1 — столик
    const sp = this.sp, mv = S(0,.23,sp)*(1-S(.77,1,sp));
    if (sp < .5) this.desk = null;      // desk: где на столике стоял бокал, когда поменялись местами
    if (sp !== was || !this.has) Object.assign(MINE,sp < .5 ? RAIL : this.desk || DESK);
    if (mv > 0) {
      bring = 1-S(.23,.41,sp)*(1-S(.59,.77,sp));
      reach = Math.max(S(0,.23,sp)*(1-S(.23,.39,sp)),S(.61,.77,sp)*(1-S(.77,1,sp)));
    }
    const arm = mv > 0 ? mv : this.act ? this.act === 'put' ? S(-.35 - .25 * k, .15, c) * (1 - S(1.35, 2.1 + .4 * k, c)) : S(-.5 * k, .8, c) * (1 - S(4.47, 5.24 + .36 * k, c)) : 0;
    const SD = STEP, side = this.man ? (1 - k) * reach : 0, lean = reach * lerp(lerp(1.0, SD.lean, side / Math.max(reach * (1 - k), 1e-6)), .42, k);
    // место: за штурвалом или на скамье напротив матроса
    this.F = S(.47,.96,sk)*bench*SEAT;
    const man = this.man, Z = this.Z, nz = man ? .18 : 0;
    if (this.gap) {
      // Помогаем руке наклоном корпуса. Затухание зависит от времени,
      // а не от количества кадров за время посадки.
      const leanRate = clamp(Math.max(...this.gap)+.02,-.06,.2)*14;
      this.bend = clamp(this.bend+leanRate*Math.min(dt,.05),0,.45)*Math.exp(-4.2*k*dt);
    }
    const around = S(0, .35, sk), lower = S(.59, .98, sk);
    const trail = S(.30, .94, sk), stride = S(.15, .46, sk) * (1 - S(.53, .84, sk));
    g.position.set(lerp(G.side * (man ? .02 : .13), bench * (.47 + .144 * stride), around) + SD.x * side,
      lerp(man ? 1.12 : 1.10, man ? SIT.hip : .70, lower) + .088 * stride,
      lerp(2.84 - nz - (man ? .12 * k : .12) * reach, 1.84, trail) + SD.z * side);
    g.rotation.set(0, this.F + Math.PI + SD.yaw * side, 0);
    if (!this.acts && man && Acts.load()) { this.acts = new Acts(); this.life.real = true; this.gu = [{ g: 0, up: false }, { g: 0, up: false }]; }
    // При смене камеры не сбрасываем направление взгляда и жест
    // за один кадр. Переводим их в позу нового вида вместе.
    const goal = own ? 0 : 1;
    this.poseMix = this.poseMix == null ? goal : this.poseMix + clamp(goal-this.poseMix,-dt/.5,dt/.5);
    const life = this.life, tp = S(0,1,this.poseMix), fo = tp * (1-reach) * (1-carry) * (1-(this.dr || 0)), sway = man ? .034 * life.sw * (1 - k) * fo : 0, wag = this.gu ? S(0, 1, this.gu[0].g) * tp : life.ge * tp, wagL = this.gu ? S(0, 1, this.gu[1].g) * tp : 0, drag0 = this.dr || 0; if (drag0 > .985 || !this.smokes) this.teeth = 0; const teeth = this.teeth || 0; this.mo = Math.max(teeth, carry, this.act === 'sip' && c < 4.3 ? 1 : 0, this.dr || 0, this.ey || 0, ea?.mouth || 0); life.free = !tug.on && !this.act && !ea?.busy && (k > .5 || this.still > .4 && Math.abs(sim.helm) < .5) && (k < .02 || k > .98);
    g.position.x += sway; g.position.y -= Math.abs(sway) * .25; this.shiftBody(dt); g.updateMatrix(); this.gi.copy(g.matrix).invert();
    const ph = clamp(sim.phi, -.6, .6) * (man ? lerp(.36, .55, k) : .55), cy = Math.cos(g.rotation.y), sy = Math.sin(g.rotation.y); this.torso.rotation.set(-sim.pitch * .5 * cy - ph * sy + .04 + lean + .20 * stride + .16 * Math.sin(lower * Math.PI) + this.bend - tilt * .10 + lerp(.010 * Math.sin(t * 1.5),life.tx,tp), fo * life.yaw * .10, ph * cy + fo * life.sw * lerp(.030, .020, k));
    life.step(dt, this.aim(this.b.crew.hp), 0, 1 - k); const pl = this.acts && this.acts.step(dt, life), _q = this._mq || (this._mq = new THREE.Quaternion()), I = this._iq || (this._iq = new THREE.Quaternion());
    if (pl) this.torso.quaternion.multiply(_q.slerpQuaternions(I, pl.T, fo * lerp(.75, 1, k))); if (ea?.k) ea.body(this.torso.quaternion, 'T', lerp(.45, 1, tp)); tug.body(this.torso.quaternion, 'T'); this.torso.updateMatrix();
    // жест: рука поднимается, когда её поднял актёр; за штурвалом только правая и только пока руль спокоен
    if (pl) this.gu.forEach((h, i) => { const y = (i ? pl.l : pl.r).y, can = fo > .95 && life.free && (k > .98 || !i && k < .02) && (i ? this.lit < .5 || drag0 < .01 : !this.act); h.up = can && y > (h.up ? .035 : .085); h.g = clamp(h.g + (h.up ? dt : -dt) / lerp(.8, 1.15, k), 0, 1); });
    const hd = this.head; hd.rotation.set(-lean * .55 - tilt * .22 + fo * (life.pitch + life.nx), fo * life.yaw + (1-tp) * clamp(G.look.y, -1.2, 1.2) * .8, fo * life.roll); if (pl) hd.quaternion.multiply(_q.slerpQuaternions(I, pl.H, fo * lerp(.5, .85, k))); if (ea?.k) ea.body(hd.quaternion, 'H', lerp(.3, 1, tp)); tug.body(hd.quaternion, 'H', tp); this.shiftTrunk(); hd.updateMatrix(); this.seen(); if (man) man.breathe(life.br, pl ? pl.L * fo : 0, pl ? pl.R * fo * lerp(S(0, 1, this.gu[0].g), 1, k) : 0); this.eye.set(0, .135, .05).applyMatrix4(hd.matrix).applyMatrix4(this.torso.matrix).multiplyScalar(SK / Z).applyMatrix4(g.matrix); if (man) man.trunk(this.torso.quaternion, hd.quaternion); { const b = (1 - k) * reach; const table = ea?.meal && !ea.meal.pocket, lp = Math.max(Math.min(G.look.p, -1.1), G.look.p - (table ? smooth(0, 1, ea.k) * lerp(.60, .34, ea.near) : 0)), gz = this.gaze = lerp(lp, Math.max(lp, -.24), Math.max(carry, this.dr || 0, table ? 0 : ea?.near || 0)); this.tilt = tilt; this.near = own ? this.act === 'sip' ? Math.max(S(.3, 1.9, c) * (1 - S(3.3, 4.7, c)), this.dr || 0) : Math.max(this.dr || 0, ea?.near || 0) : 0; this.down = own ? smooth(.26, .70, -gz) : 0; if (man) { const c = smooth(.24, .5, -gz) * (1 - b * (1 - this.down)); man.cut.value.set(lerp(FADE[0][0], FADE[1][0], c), lerp(FADE[0][1], FADE[1][1], c)); } const fr = (1 - this.down) * (1 - this.near); this.eye.y += .20 * b * (1 - .3 * this.down) * (1 - this.near); this.eye.z += .40 * b * (1 - .42 * this.down) * (1 - this.near) + nz * (1 - k) * fr; if (man) this.eye.x += wn * .11 * (1 - k) * (1 - Math.max(this.down, own ? smooth(.2, .8, Math.abs(G.look.y)) : 0)) * (1 - this.near); }   // камера наклоняется меньше, чем тело; down: смотрит вниз, тогда камера придвигается к настоящим глазам, чтобы руки уходили за край кадра; gaze и near: пьёт или затягивается, взгляд поднимается, а камера становится прямо в глаза, чтобы бокал и сигарета были у лица
    this.lids.forEach(l => { l.position.y = .151; l.scale.set(1.02, .55, .70); });
    const hide = own; if (hide !== this.hid) { this.hid = hide; for (const m of this.hm) { m.colorWrite = m.depthWrite = !hide; } for (const a of this.arm) a.b.material = hide ? a.soft : a.solid; if (man) { man.shown = null; this.mask(hide ? 1 : 0); } }
    // штурвал поворачивается вместе с рулём
    const turn = -sim.helm * 4.2; this.wh.rotation.z = turn;
    // бокал в осях лодки
    const m = this.mug, th = this.sipAngle(this.level, tilt, carry); m.visible = this.has && (this.act !== 'put' || c > .12);
    const mo = this.lips(V[2], 0, 0, .002); mo.y -= (MUG.h * Math.cos(th) - MUG.r * Math.sin(th)) / Z; mo.z += (MUG.h * Math.sin(th) + MUG.r * Math.cos(th)) / Z; mo.applyMatrix4(g.matrix); const mine = V[3].copy(MINE);
    const pocket = V[4].set(lerp(-.195,-.32,k),.135,lerp(.402,.244,k)).applyMatrix4(g.matrix);
    const pos = V[5].copy(mine).lerp(pocket,1-bring).lerp(mo,carry);
    pos.y += (this.act==='put' ? .07+.13*k : .07)*Math.sin((this.act==='put' ? bring : carry)*Math.PI);
    // Над ободом сначала поднимаем бокал, затем проносим его к скамье.
    // Высота плавно снимается, когда ножка уже перед колонкой.
    if (mv>0) {
      pos.z = Math.min(pos.z,WHEEL.z-.112);
      const lift = S(.23,.39,sp)*(1-S(.53,.71,sp));
      pos.y = lerp(pos.y,Math.max(pos.y,WHEEL.y+WHEEL.r+.027),lift);
    } else if (this.act==='sip' && k<1) {
      const lift = S(.01,.44,carry)*(1-S(.60,.97,carry))*(1-k);
      pos.y = lerp(pos.y,Math.max(pos.y,WHEEL.y+WHEEL.r+.069),lift);
    }
    m.position.copy(pos);
    // Вращение бокала вокруг ножки начинается до отрыва донышка.
    // Бокал осесимметричен. На столе не догоняет разворот
    // корпуса, а в руке поворачивается вместе с ним.
    if (!m.visible) m.rotation.y = g.rotation.y;
    else {
      const follow = Math.max(carry,mv,this.act === 'put' ? 1-bring : 0);
      m.rotation.y += wrapPi(g.rotation.y-m.rotation.y)*(1-Math.exp(-dt*9*follow));
    }
    m.rotation.x = -th; m.updateMatrix(); this.my.update(this.level, dt);
    // сигарета: левая рука
    this.lit = clamp(this.lit + (this.smokes && !ea?.on && !tug.on ? dt : -dt) / .5, 0, 1);
    // Во время шага держим сигарету в стороне, вдали от лица и обода.
    // Длительность паузы не зависит от того, какой борт выбрал матрос.
    const free = this.smokes && !ea?.on && !tug.on && !this.act && this.dn === to && this.sp === to && Math.abs(cw.k) === 1;
    if (free && !(this.quiet && (this.sc % 10 > 9.2 || this.sc % 10 < .5))) this.sc += dt;
    this.smokeWeight = clamp((this.smokeWeight || 0) + (free ? dt : -dt) / .81, 0, 1);
    const smoke = S(0, 1, Math.min(this.lit, this.smokeWeight)), q = this.sc % 10;
    const drag = smoke * S(.31, 1.66, q) * (1 - S(2.81, 4.19, q));
    const inh = S(1.67, 1.94, q) * (1 - S(2.5, 2.8, q)), ex = S(3.92, 4.19, q) * (1 - S(4.8, 5.4, q)) * smoke;
    this.dr = drag; this.ey = ex; this.canCall = Math.max(tilt, drag, ex) < .25;
    { const pull = l => l.who === 'me' && own ? l.a || 0 : 0, lap = S(.02, .32, sk); this.hold(turn, dt, [Math.max(arm, pull(G.main), lap, wag, ea?.hands[1].k || 0), Math.max(drag, pull(G.jibR), lap)], (1-k)*S(0,.84,reach)); }
    for (const a of this.arm) {
      const s = a.s, h = a.hand, rim = this.rim[s < 0 ? 0 : 1], A = man ? man.joint(V[10], a.k + 'Arm') : V[10].set(s * .160, .392, 0).applyMatrix4(this.torso.matrix), H = V[11];
      const an = rim.an; H.set(Math.sin(an) * WHEEL.r, WHEEL.y + Math.cos(an) * WHEEL.r, WHEEL.z + .012).applyMatrix4(this.gi);
      H.lerp(V[6].set(s * .13, .10, .33), S(.02, .32, sk)); let rx = lerp(-.2, 1.1, k), ry = -s * .3, rz = lerp(an * .5, 0, k);
      if (s < 0) { const w = V[7].set(0, MUG.hold, 0).applyMatrix4(m.matrix).applyMatrix4(this.gi); H.lerp(w, arm); rx = lerp(rx, -th, arm); ry = lerp(ry, -.2, arm); rz *= 1 - arm; }
      else if (drag > 0) { H.lerp(V[7].set(.088, .012, .128).applyMatrix4(hd.matrix).applyMatrix4(this.torso.matrix), drag); H.z += .05 * Math.sin(drag * Math.PI); rx = lerp(rx, .35, drag); ry = lerp(ry, -1.3, drag); rz *= 1 - drag; }
      // шкот, который игрок сам тянет мышью
      const ln = s < 0 ? G.main : G.jibR, on = ln.who === 'me' && own ? ln.a || 0 : 0; if (on > .01) { H.lerp(V[7].copy(ln.H).applyMatrix4(this.gi), on * (1 - arm)); }
      if (man) {                          // настоящая рука: сначала поворот кисти, потом запястье, чтобы предмет лёг в ладонь
        const P = man.pose, q = P.q, w = man.w, pull = on * (1 - arm), lap = S(.02, .32, sk), hold = s < 0 ? arm : drag, x = V[4], y = V[6], z = V[7];
        x.set(-Math.sin(an), Math.cos(an), 0).multiplyScalar(s); y.set(Math.cos(an), Math.sin(an), 0).multiplyScalar(-s); z.set(0, 0, 1); q.setFromRotationMatrix(P.m.makeBasis(x, y, z)).multiply(P.e.setFromAxisAngle(y.set(0, 1, 0), -s * .45));
        const R = V[8].set(Math.sin(an)*WHEEL.r,WHEEL.y+Math.cos(an)*WHEEL.r,WHEEL.z).applyMatrix4(this.gi);
        R.addScaledVector(x, s * .05 * rim.up); R.z -= .031 * rim.up;
        q.slerp(P.lap[s < 0 ? 0 : 1],lap);
        this.grip(w,R,q,s,.015);
        w.lerp(y.set(s * .222, .068, .045), lap); w.lerp(y.set(s * .185, .156, .142), lap * cross);   // встаёт и садится: руки прижаты, чтобы не зацепить столик
       
        let f = (1 - lap) * (1 - .75 * rim.up);
        if (pull > 0) { q.slerp(P.e.setFromEuler(h.rotation.set(-.1, -s * .3, 0)), pull); this.grip(y, z.copy(ln.H).applyMatrix4(this.gi), q, s, .012); w.lerp(y, pull); f = Math.max(f, pull); }
        // рука занята бокалом, сигаретой или жестом; сидя она выходит из-под столика вокруг его края и так же возвращается
        const gs = (s < 0 ? wag : wagL) * (1 - pull), up = 1 - (1 - gs) * (1 - hold); if (up > 0) {
          const Q = P.u, U = P.g, of = hold / (hold + gs * (1 - hold)), via = 4*up*(1-up)*k, hv = pl && (s < 0 ? pl.r : pl.l);
          if (pl) { Q.slerpQuaternions(q, s < 0 ? pl.rq : pl.lq, .9); U.set(s * lerp(.25, .27, k) + hv.x * .75, Math.max(lerp(.20, .31, k), lerp(.16, .19, k) + hv.y * .74), lerp(.30, .22, k) + hv.z); } else { Q.copy(P.talk[0]); U.set(s * .27, .29 + .035 * k + .035 * life.gv + .05 * life.e, .34); }
          if (hold > 0) { const E = P.e; if (s < 0) { E.setFromEuler(h.rotation.set(-th, .43 + .82 * carry, 0)); this.grip(y, z.set(0, MUG.hold, 0).applyMatrix4(m.matrix).applyMatrix4(this.gi), E, s, this.cup ? .031 : .005); } else { E.copy(P.smoke); this.lips(y, .004, .002, .010).sub(z.copy(P.held).applyQuaternion(E)); y.z += PUFF.gap; } Q.slerp(E, of); U.lerp(y, of); }
          // Единая дуга вокруг края стола. Кисть не останавливается
          // в промежуточной позе и не разгоняется повторно к бокалу.
          q.slerp(Q,up);
          w.lerp(U,up);
          if (via) {
            q.slerp(s < 0 ? P.talk[2] : P.talk[3],.48*via);
            w.x += s*.155*via;
            w.y += (.046+.062*(2*up-1))*via;
            w.z -= .185*via;
          }
          if (s > 0) w.z += (.05+.088*k) * Math.sin(drag * Math.PI);
          f = lerp(f, s < 0 ? of : 0, up);
        }
        if (k > .5) this.roundTable(w, q, s > 0 ? 1 : 1 - S(.1, .5, arm));
        if (lap > 0) this.clearBelly(w, q, s, lap * (1 - S(0, .4, s < 0 ? arm : drag)) * (1 - pull), S(0, .6, gs));
        const glass = s < 0 && hold > .72;
        const contact = glass ? V[9].set(0, MUG.hold, 0).applyMatrix4(m.matrix).applyMatrix4(this.gi) : R;
        const grip = glass ? S(.72,1,hold) : 1-S(0,.56,Math.max(up,lap,pull));
        const pole = V[4].set(s * lerp(.75, .47, lap), -1, -.36); if (s > 0 && drag > 0) pole.lerp(V[3].set(...PUFF.elbow), drag);
        if (s < 0 && arm > 0) {
          // Кружка у противоположного края стола. Поднимаем локоть
          // до того, как запястье пройдёт над столешницей.
          const out = k * S(0, .60, arm) * (1 - .8 * carry);      // у губ локоть снова опускается
          pole.x -= 1.15 * out; pole.y += 1.49 * out;
        }
        const tg = tug.on && tug.hand(a, w, q); if (tg) { this.swing(a, A, w, pole, q, tg.at, tg.grip, dt); this.gap[s < 0 ? 0 : 1] = a.gap - .06; h.position.copy(w); h.quaternion.copy(q); tug.after(a); continue; }
        const eh = ea && ea.hand(a, w, q, contact, grip, pole);
        this.swing(a, A, w, pole, q, eh ? eh.at : contact, eh ? eh.grip : grip, dt); this.gap[s < 0 ? 0 : 1] = a.gap; h.position.copy(w); h.quaternion.copy(q);
        const cig = s > 0 && this.lit > .5 && !teeth; this.fingers(a.k, cig || s > 0 && drag > 0 ? PUFF.fingers : [.22, .25, .30, .34, .10], cig ? [.62, .70, 1.0, 1.05, .45] : glass && this.cup ? [.72, .76, .80, .82, .45] : [.92, .98, 1.02, 1.05, .45], f);
        if (cig) this.cigaretteGrip(a, q);
        if (eh) ea.after(a, w, q, dt);
        continue;
      }
      h.rotation.set(rx, ry, rz); const e = V[9].copy(H); this.reach(a, A, e, V[8].set(s * .75, -1, -.25)); h.position.copy(e);
    }
    if (man && tp) {
      const busy = 1-(1-reach)*(1-carry), dine = ea?.meal && !ea.meal.pocket ? ea.look * ea.k : 0;
      const focus = dine > .2 ? V[1].copy(ea.meal.g.position) : busy>0 ? V[1].copy(m.position).add(V[2].set(0,.15,0)) : cw.hp;
      if (tug.k > .3) man.glance(dt,life,g,tug.look(V[1]),.9*tug.k);
      else man.glance(dt,life,g,focus,dine > .2 ? dine : busy>0 ? busy*(1-.88*tilt) : life.see ? 1 : 0);
    }
    this.puff(sim, t, dt, this.arm[1].hand, Math.max(teeth, S(.8, 1, drag)), inh * smoke, ex, this.lit > .5); if (man && tp) man.mimic(this.face.step(dt, life, { ...(ea?.on && ea.mimic(this.bites || (this.bites = {}), dt)), sip: tilt, drag: Math.max(inh * smoke, .5 * S(.8, 1, drag)), ex, teeth, work: 0 }));
    // Обод почти во всю ширину прохода. Перешагивает по скамье,
    // сначала переносит на неё вес, затем ставит вторую ногу перед штурвалом.
    for (const l of this.leg) {
      const outer = l.s === -bench, y = man ? .322 : .30;
      const F = V[11].set(-l.s * .116 + side * .106, y, 2.64 + l.s * .035);
      if (outer) {
        // Поднимаем ботинок до переноса через кромку. Ступаем на
        // скамью за ободом, переставляем ногу и спускаемся в проход.
        this.stepFoot(F, sk, .01, .145, bench * .205, y + .37, 2.815, .047);
        this.stepFoot(F, sk, .11, .26, bench * .472, y + .36, 2.674, .036);
        this.stepFoot(F, sk, .31, .48, bench * .475, y + .36, 2.138, .042);
        this.stepFoot(F, sk, .55, .69, bench * .185, y + .372, 2.084, .047);
        this.stepFoot(F, sk, .67, .81, bench * .201, y, 2.076, .025);
        this.stepFoot(F, sk, .81, .985, bench * .197, y, 1.68, .022);
      } else {
        this.stepFoot(F, sk, .32, .48, bench * .108, y, 2.48, .052);
        this.stepFoot(F, sk, .48, .68, bench * .143, y, 2.048, .049);
        this.stepFoot(F, sk, .83, 1, bench * .204, y, 1.95, .03);
      }
      // Внутреннее колено обходит обод, наружное смотрит в корму,
      // пока ступня не опустится ниже края столешницы.
      const bend = outer
        ? 1.23 * S(.005, .102, sk) * (1 - S(.24, .38, sk)) - 2.5 * S(.53, .68, sk) * (1 - S(.78, .97, sk))
        : .45 * S(.32, .43, sk) * (1 - S(.50, .62, sk));
      this.plant(l, F, l.s * .13, .14 + bend);
    }
  }
}

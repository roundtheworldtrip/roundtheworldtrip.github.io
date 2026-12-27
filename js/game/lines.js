// Проводка шкотов: верёвка от паруса идёт по крыше рубки через стопор на лебёдку, с неё к рулевому.
// Стопор держит верёвку сам, но пускает её на себя, поэтому выбирают всегда при закрытом стопоре. Открывают его, только чтобы
// потравить: один раз, сразу на сколько нужно, и потом закрывают. Чем сильнее тянет парус, тем быстрее уходит шкот.
// Слабую верёвку выбирают руками, перехватывая по очереди. За ручку лебёдки берутся, когда руками уже не вытянуть.
// Гика-шкот идёт через тали и рукой тянется дольше, стаксель-шкот приходит на лебёдку напрямую.
// Отдавая, верёвку придерживают ладонью на витках: она уходит порциями, а не рывком.
'use strict';
const PULL = .15, TURN = .04, REACH = .325, STAY = 1.1, SHUT = .06;            // какую часть шкота выбирает один перехват и один оборот лебёдки; STAY: сколько секунд рука ждёт на рычаге следующей команды, SHUT: стопор закрыт
class Line {
  constructor(game, side, col) {
    this.g = game; this.side = side; this.k = side > 0 ? 'm' : 'j'; this.prop = side > 0 ? 'sheet' : 'jib'; this.name = side > 0 ? 'гика-шкот' : 'стаксель-шкот';
    this.s = 0; this.back = false; this.pay = 0; this.open = false; this.ease = false; this.ang = .9; this.drum = 0; this.lev = 0; this.act = 0; this.held = null; this.who = 'me'; this.H = new THREE.Vector3(0, 1.3, 1); this.busy = 0;
    this.soft = side > 0 ? [.62, 1.15] : [.38, .85];      // при какой тяге рука начинает уступать и при какой уже не справляется
    this.grind = false; this.dwell = 0; this.ho = 0; this.hk = 0; this.surge = 0; this.releaseTime = this.stay = 0;
    this.cx = side * .373; this.wx = side > 0 ? .47 : -.55; this.wz = .74; this.y0 = 1.285;
    const G = this.grp = new THREE.Group(), M = game.boat.M; game.boat.g.add(G);
    const add = (geo, mat, x, y, z, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (p || G).add(m); return m; };
    const paint = new THREE.MeshStandardMaterial({ color: col[0], roughness: .45 }), steel = new THREE.MeshStandardMaterial({ color: 0xc3c8cc, roughness: .26, metalness: 1 });
    // стопор: корпус, щёки, рычаг
    this.cz = .554; add(new THREE.BoxGeometry(.056, .066, .19), M.black, this.cx, this.y0 + .036, this.cz); for (const s of [-1, 1]) add(new THREE.BoxGeometry(.004, .080, .20), steel, this.cx + s * .031, this.y0 + .040, this.cz);
    this.lever = new THREE.Group(); this.lever.position.set(this.cx, this.y0 + .078, this.cz - .080); G.add(this.lever); add(new THREE.BoxGeometry(.046, .020, .175), paint, 0, .010, .086, this.lever); const tip = add(new THREE.CylinderGeometry(.015, .015, .056, 16), paint, 0, .014, .176, this.lever); tip.rotation.z = Math.PI / 2;
    // направляющий блок на крыше
    const blk = add(new THREE.CylinderGeometry(.040, .040, .030, 22), M.black, this.cx - side * .035, 1.325, -.255); blk.rotation.y = 0; add(new THREE.CylinderGeometry(.012, .012, .040, 12), steel, this.cx - side * .035, 1.325, -.255);
    // лебёдка
    this.win = new THREE.Group(); this.win.position.set(this.wx, this.y0, this.wz); G.add(this.win); add(new THREE.CylinderGeometry(.084, .090, .018, 30), M.black, 0, .009, 0, this.win);
    const prof = [[.078, .018], [.076, .030], [.056, .044], [.052, .070], [.056, .100], [.074, .114], [.076, .126], [.060, .134], [0, .134]].map(p => new THREE.Vector2(...p)); this.dr = add(new THREE.LatheGeometry(prof, 40), steel, 0, 0, 0, this.win);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(new THREE.BoxGeometry(.006, .052, .006), M.steel, Math.cos(a) * .0535, .072, Math.sin(a) * .0535, this.dr); add(new THREE.BoxGeometry(.010, .003, .010), M.black, Math.cos(a) * .050, .1345, Math.sin(a) * .050, this.dr); }
    // ручка лебёдки
    this.han = new THREE.Group(); this.han.position.y = .150; this.win.add(this.han); add(new THREE.CylinderGeometry(.022, .026, .030, 18), M.steel, 0, 0, 0, this.han); add(new THREE.BoxGeometry(.215, .015, .026), M.steel, .105, .005, 0, this.han);
    add(new THREE.CylinderGeometry(.0165, .0185, .105, 18), M.black, .205, .066, 0, this.han); add(new THREE.SphereGeometry(.0205, 18, 12), paint, .205, .122, 0, this.han).scale.y = .7;
    // верёвка
    this.SEG = 190; this.RAD = 8; const n = (this.SEG + 1) * (this.RAD + 1), geo = this.geo = new THREE.BufferGeometry(); for (const [k, c] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * c), c));
    const I = []; for (let i = 0; i < this.SEG; i++) for (let j = 0; j < this.RAD; j++) { const a = i * (this.RAD + 1) + j, b = a + this.RAD + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } geo.setIndex(I);
    this.tex = canvasTex(64, 512, (c, w, h) => { c.fillStyle = col[1]; c.fillRect(0, 0, w, h); c.lineWidth = 7; for (let i = -8; i < 40; i++) { c.strokeStyle = i % 4 === 0 ? '#f4f6f8' : i % 2 ? 'rgba(0,0,0,.20)' : 'rgba(255,255,255,.22)'; c.beginPath(); c.moveTo(0, i * 16); c.lineTo(w, i * 16 + 64); c.stroke(); } c.fillStyle = '#f2ead2'; c.fillRect(0, 236, w, 40); }, true);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.tex, roughness: .92, side: THREE.DoubleSide })); G.add(this.mesh);
    // Бухта на банке. Радиус и высота меняются непрерывно.
    const coil = [];
    for (let i=0;i<=108;i++) {
      const t=i/108, a=t*12*Math.PI-.72;
      const r=.117-.013*t+.004*Math.sin(2*a+.5);
      coil.push(new THREE.Vector3(side*(.47-r*Math.cos(a)),.575+.099*(1-t),1.205+.94*r*Math.sin(a)));
    }
    this.end = coil[0];
    const geoCoil = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil),198,.0077,8);
    const uv = geoCoil.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i),8.6*uv.getX(i));
    add(geoCoil,this.mesh.material,0,0,0);
    Deck.batch(this.dr);
    G.traverse(o => { o.layers.set(1); o.frustumCulled = false; if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  }
  get val() { return this.g.sim[this.prop]; }
  get load() { return this.g.sim.load[this.k]; }
  get free() { return this.open || this.ease; }
  hand() { return 1 - .94 * smooth(...this.soft, this.load); }      // сколько от усилия руки доходит до верёвки
  // Рукой или лебёдкой. На порыве не бросает ручку и не хватается за неё на каждой волне.
  choose(dt) {
    this.dwell -= dt;
    if (this.dwell <= 0 && (this.grind ? this.hand() > .66 : this.hand() < .42)) { this.grind = !this.grind; this.dwell = 1.3; }
    return this.grind;
  }
  give(d) { const S = this.g.sim, o = S[this.prop]; S[this.prop] = clamp(o + d, 0, 1); const r = S[this.prop] - o; this.pay += r * 5; if (r < 0) this.drum -= r * 26; return r; }
  haul(v) { const k = v * this.hand(), m = Math.min(k, 1 - this.s); this.s += m; this.act = 1; this.give(-m * PULL); }
  crank(a) { this.ang += a; this.act = Math.max(this.act, .01); this.busy = .25; this.give(-a / 6.283 * TURN); }
  toggle() { this.who = 'me'; this.open = !this.open; }
  keys(dir, dt) {                         // −1 выбирать, +1 травить через открытый стопор
    this.ease = dir > 0;
    if (dir) { this.open = false; this.stay = dir > 0 ? STAY : 0; }
    if (dir < 0) {
      if (this.lev > SHUT) return;        // сначала закрывают стопор, потом выбирают
      if (this.choose(dt)) { this.crank(dt * 5.65 / (1 + .20 * this.load)); return; }
      // Перехват за перехватом: одна рука тянет, вторая возвращается к барабану.
      // Верёвка проходит ровно столько, сколько прошла ладонь. Тугая идёт медленнее.
      const was = this.stroke();
      this.ho += dt * lerp(.85, 1.95, this.hand()); this.act = 1; this.s = 0;
      this.give((was - this.stroke()) * REACH / 5);
    }
  }
  stroke() { const n = Math.floor(this.ho); return n + smooth(0, 1, this.ho - n); }
  // Где на натянутой верёвке ладонь: u = 0 у барабана, u = 1 у груди. Верёвка идёт над краем рубки.
  pull(out, u) {
    const k = lerp(.35, 1, u);
    out.set(this.wx - this.side * .40, 1.477, 1.071).lerp(this.D0 || (this.D0 = new THREE.Vector3(this.wx, this.y0 + .09, this.wz)), 1 - k);
    out.y -= .05 * (1 - Math.min(1, this.load * 2)) * Math.sin(k * 3.1); return out;
  }
  grab(w) { this.held = w; this.who = 'me'; this.ease = false; this.va = null; if (w === 'tail') { this.s = clamp(this.s, 0, .1); this.act = 1; } }
  drag(dx, dy, x, y) {
    if (this.held === 'winch') { const c = this.scr.winch, r = Math.hypot(x - c[0], y - c[1]); if (r < 12) { this.va = null; return; } const a = Math.atan2(y - c[1], x - c[0]); if (this.va != null) this.crank(Math.min(Math.abs(wrapPi(a - this.va)), .9)); this.va = a; return; }
    const v = dy / 240; if (v > 0) this.haul(v); else { this.s = Math.max(0, this.s + v); if (this.free) this.give(-v * PULL * 1.6); }
  }
  release() { this.held = null; }
  leverTip(out) {
    // Конец рычага в осях лодки. Ту же точку используют рука и попадание мышью.
    const a = -1.42 * this.lev, sn = Math.sin(a), cs = Math.cos(a);
    return out.set(this.cx,
        this.lever.position.y + .014 * cs - .176 * sn, this.lever.position.z + .014 * sn + .176 * cs);
  }
  run(dt) {                               // стопор открыт: шкот уходит сам
    const crew = this.who === 'crew' && !this.tug;
    // Рычаг двигает рука: пока она несёт его вверх, верёвка ещё стоит. После команды рычаг
    // не бросают сразу, чтобы короткие нажатия подряд не хлопали стопором.
    const up = this.free || this.stay > 0; this.stay = Math.max(0, this.stay - dt);
    this.releaseTime = crew && up && !this.open ? Math.min(.95, this.releaseTime + dt) : 0;
    const goal = up ? (crew && !this.open ? smooth(.31, .75, this.releaseTime) : 1) : 0;
    this.lev += (goal - this.lev) * -Math.expm1(-(crew ? 12 : 18) * dt);
    this.busy -= dt; if (this.free && this.held !== 'tail' && this.busy <= 0 && (this.act < .9 || this.who === 'crew')) {
      this.surge += dt * 6.6; const slip = this.who === 'crew' ? .35 + 2.05 * Math.max(0, Math.sin(this.surge)) : 1;
      this.give(dt * slip * (.07 + .27 * Math.min(this.load, 1.2)) * (crew ? smooth(.35, .85, this.lev) : 1));
    }
    if (!this.held) { this.act = Math.max(0, this.act - dt * 1.6); if (!this.act) { this.s = 0; this.back = false; } }
  }
  // Точка хвата в осях яхты общая для проводки и скелета.
  tail(out) {
    const e = this.s * this.s * (3 - 2 * this.s);
    return out.set(this.wx - this.side * .267, lerp(1.475, 1.449, e), lerp(.945, 1.03, e));
  }
  path(on) {
    const P = [], g = this.g, sd = this.side, y0 = this.y0, V = (x, y, z) => P.push(new THREE.Vector3(x, y, z)), rr = .0605, cx = this.wx, cz = this.wz;
    if (sd > 0) { V(.02, 1.355, -.02); V(this.cx - .04, 1.330, -.30); } else { V(-.09, 1.340, -.62); V(this.cx + .02, 1.330, -.30); }
    V(this.cx - sd * .004, 1.328, -.215); V(this.cx, y0 + .040, this.cz - .10); V(this.cx, y0 + .042, this.cz + .10);
    const q = P[P.length - 1], base = Math.atan2(q.z - cz, q.x - cx), f0 = base + Math.acos(rr / Math.hypot(q.z - cz, q.x - cx));
    // ходовой конец: лежит через край рубки или натянут к рулевому
    const a = this.a, idle = [[sd * .275, y0 + .040, .90], [sd * .272, y0 + .022, .965], [sd * .272, 1.06, .985], [sd * .278, .74, 1.0], [sd * .31, .637, 1.034], [sd * .32, .642, 1.06]].map(p => new THREE.Vector3(...p)); let T = idle;
    if (this.tug) T = this.tug.rope(idle, new THREE.Vector3());
    else if (a > .001) { const C = g.cam, e = this.s * this.s * (3 - 2 * this.s), H = this.H, E = new THREE.Vector3(); if (this.who === 'crew') { this.tail(H); H.lerp(this.pull(E, 1), this.hk); E.set(cx - sd * lerp(.22, .36, this.hk), lerp(1.02, 1.0, this.hk), lerp(.985, 1.015, this.hk)); } else { H.set(sd * .10, lerp(-.30, -.52, e), lerp(-.78, -.50, e)).applyMatrix4(C.matrixWorld); E.set(sd * .13, -.95, -.30).applyMatrix4(C.matrixWorld); g.boat.g.worldToLocal(H); g.boat.g.worldToLocal(E); } const D = new THREE.Vector3(cx, y0 + .09, cz), sag = .05 * (1 - Math.min(1, this.load * 2)); T = idle.map((p, i) => { const k = [.18, .38, .62, .84, 1, 1][i], w = i < 5 ? D.clone().lerp(H, k) : E; if (i < 4) w.y -= sag * Math.sin(k * 3.1); return p.clone().lerp(w, a); }); }
    // За рукой остаётся ненатянутый участок, соединённый с бухтой.
    // Держим его снаружи кромки стола, даже если рука поднимается выше.
    const last = T[T.length-1];
    T.push(new THREE.Vector3(lerp(last.x,sd*.325,.68),lerp(last.y,.662,.69),lerp(last.z,1.085,.66)));
    T.push(this.end);
    const f1b = Math.atan2(T[0].z - cz, T[0].x - cx) - Math.acos(Math.min(1, rr / Math.hypot(T[0].z - cz, T[0].x - cx))); let f1 = f1b; while (f1 < f0 + 6.283 * 2.55) f1 += 6.2832;
    for (let i = 0; i <= 84; i++) { const k = i / 84, f = lerp(f0, f1, k); V(cx + Math.cos(f) * rr, y0 + lerp(.046, .092, k), cz + Math.sin(f) * rr); }
    const cv = new THREE.CatmullRomCurve3([P[P.length - 1].clone(), ...T], false, 'centripetal').getPoints(40); for (let i = 1; i < cv.length; i++) P.push(cv[i]); return P;
  }
  update(dt, fp) {
    const g = this.g, sim = g.sim, C = g.cam, on = this.side > 0 || sim.jibK > .04; this.mesh.visible = on;
    const tug = this.tug; this.lever.rotation.x = -1.42 * this.lev; this.dr.rotation.y = -this.drum; this.han.rotation.y = -this.ang;
    this.a = (this.a || 0) + (((fp && g.eyes !== 'sheets' || this.who === 'crew') && this.act > .25 ? 1 : 0) - (this.a || 0)) * Math.min(1, dt * 9);
    if (tug) this.a = 0;
    const raw = this.path(), N = this.SEG, R = this.RAD, L = [0]; for (let i = 1; i < raw.length; i++) L.push(L[i - 1] + raw[i].distanceTo(raw[i - 1]));
    // равномерный шаг не нужен: точек больше там, где верёвка обвивает барабан
    const m = raw.length, pts = [], len = []; for (let i = 0; i <= N; i++) { const q = i / N * (m - 1), k = Math.min(m - 2, Math.floor(q)), f = q - k; pts.push(raw[k].clone().lerp(raw[k + 1], f)); len.push(lerp(L[k], L[k + 1], f)); }
    const p = this.geo.attributes.position, nm = this.geo.attributes.normal, uv = this.geo.attributes.uv, up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), a = new THREE.Vector3(1, 0, 0), b = new THREE.Vector3(), r = .0078; let q = 0;
    for (let i = 0; i <= N; i++) { t.copy(pts[Math.min(N, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); if (Math.abs(t.y) < .97) a.crossVectors(t, up).normalize(); else a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(a, t); for (let j = 0; j <= R; j++) { const w = j / R * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; p.setXYZ(q, pts[i].x + nx * r, pts[i].y + ny * r, pts[i].z + nz * r); nm.setXYZ(q, nx, ny, nz); uv.setXY(q, j / R, len[i] * 2.2 + this.pay * .8); q++; } }
    p.needsUpdate = nm.needsUpdate = uv.needsUpdate = true;
    const sc = v => { const k = v.applyMatrix4(g.boat.g.matrixWorld).project(C); return k.z < 1 ? [(k.x * .5 + .5) * innerWidth, (.5 - k.y * .5) * innerHeight] : [-9e3, -9e3]; };
    const h = this.han.rotation.y; this.scr = { on: fp && on, lever: sc(this.leverTip(new THREE.Vector3())), winch: sc(new THREE.Vector3(this.wx, this.y0 + .10, this.wz)), grip: sc(new THREE.Vector3(this.wx + Math.cos(h) * .205, this.y0 + .22, this.wz - Math.sin(h) * .205)), tail: pts.filter((_, i) => i > N * .70 && i % 4 === 0).map(v => sc(v.clone())) };
  }
  hit(x, y) {
    const s = this.scr; if (!s || !s.on) return null; const d = p => Math.hypot(x - p[0], y - p[1]), k = matchMedia('(pointer:coarse)').matches ? 1.4 : 1;
    if (d(s.lever) < 24 * k) return 'lever'; if (d(s.grip) < 30 * k || d(s.winch) < 44 * k) return 'winch';
    for (let i = 1; i < s.tail.length; i++) { const p = s.tail[i - 1], q = s.tail[i], dx = q[0] - p[0], dy = q[1] - p[1], t = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy + 1), 0, 1); if (Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t) < 24 * k) return 'tail'; } return null;
  }
}

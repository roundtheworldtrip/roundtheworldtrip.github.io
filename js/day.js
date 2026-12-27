// Жизнь на борту по местному времени: днём горячее из термоса, вечером вино, ночью один спит в каюте, другой стоит на вахте.
// Людей и яхту ведёт игра, здесь только распорядок: кто у штурвала, когда садятся есть, что пьют, кто спит и как он лежит.
'use strict';
const TABLE = [[7.08, 7.75, 'morning'], [13.08, 13.75, 'day'], [19.08, 19.75, 'sunset']];      // когда садятся за стол: с какого часа, по какой, что подают
const PARITY = Math.floor(Date.UTC(2026, 11, 27) / 864e5) % 2;      // с 27 декабря через день ходит Александр
class Day {
  constructor(T) {
    const D = this, G = T.dining.galley; this.T = T; this.key = null; this.wait = rnd(150, 300); this.steam();
    G.drink = () => D.hot ? 'tea' : 'wine';                          // термос или вино, решает час, а не время суток игры
    T.dining.say = () => { if (G.on) { D.called = true; T.chat.sign('meal', 'crew'); } };      // без подписей: зовёт к столу значком
  }
  // За вечерней бутылкой ходят по очереди: сегодня Сергей в семь, завтра Александр в шесть, каждый в час, когда он на шкотах.
  get mine() { return Math.floor((Date.now() / 36e5 + (this.T.offset ?? 0) / 3600) / 24) % 2 === PARITY; }
  get hot() { const h = this.hour(); return h < (this.mine ? 18 : 19) || h >= 23; }
  hour() { return Day.fake ?? ((Date.now() / 36e5 + (this.T.offset ?? Math.round((this.T.pos?.[0] || 0) / 15) * 3600) / 3600) % 24 + 24) % 24; }
  // Днём меняются у штурвала каждый час, ночью вахту стоит тот, кто не спит.
  plan(h) { const s = h >= 23 || h < 3 ? 'me' : h < 7 ? 'crew' : null; return { helm: s ? (s === 'me' ? 'crew' : 'me') : Math.floor(h - 7) % 2 ? 'crew' : 'me', sleep: s }; }
  // Смена распорядка. Если кто-то смотрит, прячем её за короткой темнотой.
  tick(first) {
    const T = this.T, P = this.plan(this.hour()), key = P.sleep || 'day'; if (this.turning || !T.boat.crew.man || !T.me.man) return;      // без моделей меняться некому
    if (key === this.key) { if (P.helm !== T.helm) { if (first) T.swap.now(P.helm); else if (!T.dining.active || T.swap.busy) T.helm = P.helm; } return; } const go = () => { const f = first || !this.key; this.key = key; this.apply(P, f); };
    if (first || !this.key) return go(); const v = document.getElementById('veil'); this.turning = true; v.classList.add('on'); setTimeout(() => { go(); this.turning = false; v.classList.remove('on'); }, 420);
  }
  apply(P, first) {
    const T = this.T, G = T.dining.galley; if (P.sleep !== this.asleep) { if (this.asleep) this.rise(); if (P.sleep) this.lay(P.sleep, P.helm); }
    if (!this.asleep && first) T.swap.now(P.helm); for (const w of ['crew', 'me']) G.pour(w, G.drink()); T.wxT = 99;
  }
  // Еда по бортовому времени. Готовит Сергей внизу, когда он не у штурвала; рулевой садится, когда позовут.
  // Возвращает true, пока рулевому надо сидеть за столиком.
  table(dt) {
    const T = this.T, d = T.dining, G = d.galley, c = T.boat.crew, m = T.me, h = this.hour(); d.next = null; d.in = 1e9;      // своё расписание игры не нужно
    if (d.active) { this.fetching = 0; if (m.eat.on && !m.eat.meal?.pocket || G.taken?.mine || d.spare) this.called = true; return !!this.called && !T.swap.busy; }
    this.called = false; if (T.swap.busy || T.helm !== T.swap.at || this.turning || !c.man || !m.man || (T.wx?.ws ?? 0) > 13) { this.fetching = 0; return false; }
    const idle = !c.wk && !c.want && Math.abs(c.k) === 1 && !c.eat.rest;
    // Пора менять термос на вино или бутылка кончилась. Идёт тот, кто на шкотах; рулевой присаживается, чтобы отдать кружку.
    if (!c.off && (G.kind.crew !== G.drink() || G.stock < .06)) { this.fetching = (this.fetching || 0) + dt; G.stock = 0; if (idle && (m.sit && m.dn === 1 && m.sp === 1 && !m.act || this.fetching > 40)) d.fetch(d.cook ? 'crew' : 'me', G.drink()); return true; }
    const w = TABLE.find(q => h >= q[0] && h < q[1]); this.wait -= dt;
    if (w && d.cook && this.ate !== w[2]) { this.soon = (this.soon ?? 15) - dt; if (this.soon < 0 && idle) { this.ate = w[2]; this.soon = null; this.wait = rnd(1500, 2400); d.serve(w[2]); } }
    else if (this.wait < 0 && (this.asleep || idle)) { this.wait = rnd(1500, 2400); d.serve('snack'); }
    if (!w) this.ate = null; return false;
  }
  // Спит всегда тот, кто на шкотах: вахтенный становится к штурвалу и сам понемногу подбирает паруса.
  lay(k, helm) {
    const T = this.T, c = T.boat.crew, m = T.me; if (T.view === (k === 'me' ? 'fp' : 'crew')) T.setView('cabin'); T.dining.reset(); this.called = false; this.asleep = k; this.laid = 0; T.swap.now(helm); c.bot.visible = c.mug.visible = false;
    Object.assign(m, { act: null, pendingGlass: null, sit: false, dn: 0, sp: 0, desk: null, has: true, level: .8 }); Object.assign(MINE, RAIL);
    Object.assign(c, { off: true, next: false, forMe: false, job: null, wk: 0, hz: 0, fr: 0, linger: 0, mix: null, k: Math.sign(c.k) || 1 }); c.q[0] = c.q[1] = 0; c.lines?.forEach(l => { if (l.who === 'crew') l.keys(0, .01); }); c.jet.visible = false; c.watch.active = null;
    c.update = () => this.pose(c); T.talk.mute(.1); T.talk.who = null; T.talk.left = 0;
  }
  rise() {
    const T = this.T, c = T.boat.crew;
    // На ночь lay подменил метод только у этого экземпляра.
    // Снова используем Crew.prototype.update при выходе на вахту.
    delete c.update;
    c.off = false; this.asleep = null; c.bot.visible = c.mug.visible = true; c.g.rotation.set(0, 0, 0); c.g.visible = c.seat.visible = c.smoke.visible = true; for (const a of c.arm) a.plane = a.motion = null; T.me.has = false; T.me.level = 0; T.talk.wait = 8; if (this.cover) this.cover.visible = false;
    if (T.view === 'cabin') T.setView('orb'); T.onview?.();
  }
  // Спит на левом диване каюты на боку, лицом к столу, колени согнуты, до груди укрыт пледом.
  pose(p) {
    const T = this.T, M = p.man, g = p.g, t = T.t, on = T.view === 'cabin'; g.visible = on; if (this.cover) this.cover.visible = on; p.seat.visible = false; p.cig.visible = false; p.smoke.visible = false; if (!on || !M) return;
    const E = this.e || (this.e = new THREE.Euler()), q = this.q || (this.q = [0, 1, 2].map(() => new THREE.Quaternion())), V = this.v || (this.v = Array.from({ length: 5 }, () => new THREE.Vector3())), br = Math.sin(t * 1.15);
    g.matrixAutoUpdate = true; g.quaternion.setFromRotationMatrix(this.m || (this.m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)))); g.position.set(-.775, .385, -.225); g.updateMatrix();
    M.breathe(br * 1.2); M.trunk(q[0].setFromEuler(E.set(.16 + .012 * br, 0, .04)), q[1].setFromEuler(E.set(.22, 0, .05)));
    for (const l of p.leg) { const A = M.joint(V[0], l.k + 'UpLeg'), F = V[1].set(l.s * .07, -.40 + (l.s > 0 ? .03 : 0), -.10); p.reach(l, A, F, V[2].set(l.s * .1, .25, 1)); M.limb(M.H[l.k].leg, A, p.v[1], F); M.put(l.k + 'Foot', q[2].setFromEuler(E.set(.5, 0, 0))); }
    for (const a of p.arm) { a.plane = null; const A = M.joint(V[0], a.k + 'Arm'), W = a.s > 0 ? V[1].set(.10, .50, .27) : V[1].set(-.03, .30, .30); p.reach(a, A, W, V[2].set(a.s * .5, -1, .1)); M.hand(a.k, A, p.v[1], W, q[2].setFromEuler(a.s > 0 ? E.set(-1.0, -.5, -.6) : E.set(-.5, .75, .5)), 1); M.curl(a.k, [.35, .4, .45, .5, .2]); }
    M.gaze?.set(0, -.2, 0); M.mimic({ blink: 1, jaw: .02 + .02 * br, smileL: .1, smileR: .1 }); this.laid = (this.laid || 0) + 1; if (this.laid === 3 || this.whose !== M) { this.whose = M; this.plaid(p); } this.cover.position.y = .004 * br;
  }
  // Плед ложится по телу: берём высоту фигуры над диваном по клеткам и натягиваем ткань сверху, спереди она свисает с колен.
  plaid(p) {
    const R = this.T.onboard.room, nx = 40, nz = 64, x0 = -.935, x1 = -.30, z0 = -.70, z1 = .30, bed0 = .225, edge = -.565, H = new Float32Array((nx + 1) * (nz + 1)).fill(-1), v = new THREE.Vector3(), g = p.g; g.updateMatrixWorld(true); const inv = this.T.boat.g.matrixWorld.clone().invert();
    for (const m of p.man.mesh) { const n = m.geometry.attributes.position.count; m.skeleton.update(); for (let i = 0; i < n; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv); const a = Math.round((v.x - x0) / (x1 - x0) * nx), b = Math.round((v.z - z0) / (z1 - z0) * nz); if (a < 0 || b < 0 || a > nx || b > nz) continue; for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) { const A = a + c, B = b + d; if (A >= 0 && B >= 0 && A <= nx && B <= nz) H[B * (nx + 1) + A] = Math.max(H[B * (nx + 1) + A], v.y); } } }
    // ряд поперёк тела: верхняя огибающая, чуть провисшая между опорами
    const rows = [], X = a => x0 + (x1 - x0) * a / nx;
    for (let b = 0; b <= nz; b++) {
      const h = Array.from({ length: nx + 1 }, (_, a) => Math.max(H[b * (nx + 1) + a] + .016, X(a) < edge ? bed0 : -1)); let f = 0; for (let a = 0; a <= nx; a++) if (h[a] > 0) f = a; const hull = []; for (let a = 0; a <= f; a++) { if (h[a] < 0) continue; while (hull.length > 1) { const [p, q] = hull.slice(-2); if ((q[1] - p[1]) * (a - p[0]) <= (h[a] - p[1]) * (q[0] - p[0])) hull.pop(); else break; } hull.push([a, h[a]]); }
      const y = h.map((q, a) => { if (a > f) return null; let k = 1; while (k < hull.length - 1 && hull[k][0] < a) k++; const [A, B] = [hull[k - 1], hull[k] || hull[k - 1]], u = B[0] === A[0] ? A[1] : lerp(A[1], B[1], (a - A[0]) / (B[0] - A[0])); return lerp(Math.max(q, bed0), u, .72); }); rows.push({ y, f: X(f) });
    }
    const soft = (get, b, w) => { let s = 0, n = 0; for (let d = -w; d <= w; d++) { const q = rows[clamp(b + d, 0, nz)], k = w + 1 - Math.abs(d), v = get(q); if (v != null) { s += v * k; n += k; } } return s / n; };
    const top = (q, x) => { const t = clamp((x - x0) / (x1 - x0) * nx, 0, nx), i = Math.min(nx - 1, Math.floor(t)), a = q.y[i], b = q.y[i + 1]; return a == null ? null : b == null ? a : lerp(a, b, t - i); }, nv = 46, nu = nz, P = [], U = [], I = [];
    for (let i = 0; i <= nu; i++) { const z = lerp(z0, z1, i / nu), F = Math.max(soft(q => q.f, i, 3), edge + .02) + .012; for (let j = 0; j <= nv; j++) {
      const w = j / 34; let x, y; if (w <= 1) { x = lerp(x0 + .01, F, w); y = soft(q => top(q, Math.min(x, q.f)), i, 2) + .004; const e = clamp((w - .86) / .14, 0, 1); y -= .03 * e * e; } else { const d = (j - 34) / 12; x = F + .012 * Math.sin(z * 26) * d + .008; y = soft(q => top(q, q.f), i, 2) - .03 - d * .30 - .012 * Math.sin(z * 13 + 1); }
      y += .0045 * Math.sin(z * 31 + x * 13) * Math.sin(x * 37 - z * 9); P.push(x, y, z + (w > 1 ? .01 * Math.sin(x * 40) : 0)); U.push(w * .62, i / nu * 1.1); } }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I); G.computeVertexNormals(); if (this.cover) { this.cover.userData.m.geometry.dispose(); this.cover.userData.m.geometry = G; return; }
    const map = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#7d2b22'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const p = i * 128; c.fillStyle = 'rgba(20,34,52,.62)'; c.fillRect(p, 0, 46, h); c.fillRect(0, p, w, 46); c.fillStyle = 'rgba(240,214,160,.5)'; c.fillRect(p + 78, 0, 6, h); c.fillRect(0, p + 78, w, 6); } const r = rng(77); for (let i = 0; i < 26000; i++) { c.fillStyle = r() > .5 ? 'rgba(255,240,220,.07)' : 'rgba(0,0,0,.09)'; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1); } }, true);
    const c = this.cover = new THREE.Group(), m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map, roughness: .96, side: THREE.DoubleSide, envMapIntensity: .4 })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; c.add(m); c.userData.m = m; const pl = R.padded(.34, .13, .30, -.79, .262, -.905, .055, R.m.ivory); pl.rotation.z = -.06; c.add(pl); c.traverse(o => o.layers.set(1)); this.T.boat.g.add(c);
  }
  // Пар над кружками
  steam() {
    const x = document.createElement('canvas'); x.width = x.height = 64; const g = x.getContext('2d'), k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,.55)'); k.addColorStop(.5, 'rgba(255,255,255,.18)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); const map = new THREE.CanvasTexture(x);
    this.top = new THREE.Vector3(); this.st = [0, 1].map(() => Array.from({ length: 6 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })); s.layers.set(1); s.renderOrder = 951; s.visible = false; this.T.boat.g.add(s); return s; }));
  }
  // после расчёта поз
  after(dt) {
    const T = this.T, c = T.boat.crew, m = T.me, K = T.dining.galley.kind, u = this.top, cold = (T.wx?.temp ?? 10) < 17, l = clamp(lerp(.75, .12, T.dark || 0), .1, 1);
    this.st.forEach((S, i) => {
      const p = i ? m : c, show = cold && K[i ? 'me' : 'crew'] === 'tea' && p.mug.visible && p.level > .1 && !(this.asleep && !i); if (show) { u.set(0, .205, 0).applyMatrix4(p.mug.matrix); if (p.mug.parent !== T.boat.g) u.applyMatrix4(p.mug.parent.matrix); }
      S.forEach((s, j) => { s.visible = show; if (!show) return; const a = (T.t * .42 + j / 6) % 1; s.position.copy(u); s.position.x += .018 * Math.sin(T.t * 1.3 + j * 2) * a; s.position.z += .035 * a * a; s.position.y += .16 * a; s.scale.setScalar(.018 + .05 * a); s.material.opacity = .28 * Math.min(1, a * 5) * (1 - a) ** 1.4; s.material.color.setScalar(l); });
    });
    if (this.asleep) { T.talk.wait = 30; T.talk.left = 0; const R = T.onboard.room; if (R) { R.lights[0].intensity = .16; R.lights[1].intensity = .10; R.lights[2].intensity = .62; } } if (this.asleep && m.level < .2 && !m.act) m.level = .8;
  }
}

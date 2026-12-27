// Жизнь на борту по местному времени: утром кофе, днём чай, вечером вино, ночью один спит в каюте, другой стоит на вахте.
// Людей и яхту ведёт игра, здесь только распорядок: что в кружках, кто спит, как он лежит.
'use strict';
const WINE = { ...MUG }, CUP = { h: .098, r: .080, y0: .012, hold: .052 };       // у кружки держат ручку, она в оси бокала, а край у губ дальше
// Кружка вместо бокала: та же группа, те же руки. Стекло прячем, рядом с осью ставим эмалированную кружку ручкой к ладони.
class Cup {
  constructor(p, W) {
    this.p = p; this.W = W; this.g = W.g; this.glass = this.g.children.filter(o => o !== W.wine); const c = this.cup = new THREE.Group(); this.g.add(c);
    const en = new THREE.MeshPhysicalMaterial({ color: p.look.sailor === false ? 0xf4efe2 : 0x2f5f8c, roughness: .32, clearcoat: .8, clearcoatRoughness: .2, side: THREE.DoubleSide }), rim = new THREE.MeshStandardMaterial({ color: p.look.sailor === false ? 0x24507e : 0xf2efe6, roughness: .4 }), x = .047, R = .0365;
    const b = p.lathe([[0, .001], [R - .004, .001], [R, .005], [R, .095], [R - .002, .0955], [R - .0025, .094], [R - .0025, .006], [0, .005]], en, c); b.position.x = x;
    const r = p.m(new THREE.TorusGeometry(R - .0008, .0022, 8, 40).rotateX(Math.PI / 2), rim, c, x, .095, 0); r.castShadow = false;
    const h = p.b.tube([[x - R + .002, .078, 0], [.004, .080, 0], [-.004, .066, 0], [-.004, .036, 0], [.004, .024, 0], [x - R + .002, .026, 0]], .0045, en, c); h.castShadow = true;
    this.tea = p.m(new THREE.CircleGeometry(R - .003, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: .12, envMapIntensity: .8 }), c, x, .08, 0); c.traverse(o => { o.layers.set(1); o.frustumCulled = false; if (o.isMesh) o.receiveShadow = true; }); c.visible = false; this.top = new THREE.Vector3();
  }
  set(on) { this.on = on; this.cup.visible = on; for (const o of this.glass) o.visible = !on; this.W.wine.geometry.setDrawRange(0, on ? 0 : Infinity); }
  update(carry) {
    if (!this.on) return; this.cup.rotation.y = this.p.b.crew === this.p ? .62 + .64 * carry : .43 + .82 * carry; const l = clamp(this.p.level, 0, .85); this.tea.visible = l > .04; this.tea.position.y = lerp(.012, .084, l / .85); this.tea.scale.setScalar(1);
    this.cup.updateMatrix(); this.top.set(.047, .10, 0).applyMatrix4(this.cup.matrix); this.g.updateMatrix(); this.top.applyMatrix4(this.g.matrix); if (this.g.parent !== this.p.b.g) this.top.applyMatrix4(this.g.parent.matrix);
  }
}
class Day {
  constructor(T) {
    const D = this; this.T = T; this.key = ''; const b = T.boat, c = b.crew, m = T.me; this.cups = [new Cup(c, c.my), new Cup(m, m.my)];
    // термос на месте бутылки, той же высоты
    const f = this.flask = new THREE.Group(); this.wineBot = [...c.bot.children]; c.bot.add(f); const st = new THREE.MeshPhysicalMaterial({ color: 0xc4cbcd, roughness: .3, metalness: .75 }), k = new THREE.MeshStandardMaterial({ color: 0xc23a24, roughness: .45 }); c.lathe([[0, .001], [.034, .001], [.037, .004], [.037, .205], [.033, .222], [.022, .234]], st, f); c.lathe([[.0225, .232], [.0225, .240], [.0195, .243], [.0195, .296], [.016, .3], [0, .3]], k, f);
    c.lathe([[.0375, .012], [.0375, .020]], k, f); c.lathe([[.0375, .190], [.0375, .198]], k, f); f.traverse(o => { o.layers.set(1); o.frustumCulled = false; if (o.isMesh) o.castShadow = o.receiveShadow = true; }); f.visible = false;
    this.tint = { c: c.M.wine.color.clone(), e: c.M.wine.emissive.clone() }; this.steam(); this.wake = {};
    for (const p of [c, m]) { p.run = p.update; const tip = p.sipAngle; p.sipAngle = function (l, tilt, carry) { const a = tip.call(this, l, tilt, carry); return D.hot ? Math.min(a, lerp(.085 * carry, .78, tilt)) : a; }; }      // горячее не опрокидывают
  }
  hour() { return Day.fake ?? ((Date.now() / 36e5 + (this.T.offset ?? Math.round((this.T.pos?.[0] || 0) / 15) * 3600) / 3600) % 24 + 24) % 24; }
  plan(h) { return { sleep: h >= 23 || h < 3 ? 'me' : h < 7 ? 'crew' : null, drink: h >= 18 || h < 3 ? 'wine' : h < 11 ? 'coffee' : 'tea' }; }
  who(k) { return k === 'crew' ? this.T.boat.crew : this.T.me; }
  // Смена распорядка. Если кто-то смотрит, прячем её за короткой темнотой.
  tick(first) {
    const P = this.plan(this.hour()), key = P.sleep + P.drink; if (key === this.key || this.turning) return; const go = () => { this.key = key; this.apply(P); };
    if (first || !this.key) return go(); const v = document.getElementById('veil'); this.turning = true; v.classList.add('on'); setTimeout(() => { go(); this.turning = false; v.classList.remove('on'); }, 420);
  }
  apply(P) {
    const T = this.T, c = T.boat.crew, m = T.me, hot = P.drink !== 'wine' || P.sleep === 'me'; this.p = P; this.hot = hot;
    Object.assign(MUG, WINE, hot ? CUP : null); this.cups.forEach(u => u.set(hot)); for (const o of this.wineBot) o.visible = !hot; this.flask.visible = hot;
    c.M.wine.color.copy(this.tint.c); c.M.wine.emissive.copy(this.tint.e); const tea = P.drink === 'tea'; for (const u of this.cups) u.tea.material.color.setHex(tea ? 0x8a3d10 : 0x2a1408); if (hot) { c.M.wine.color.setHex(tea ? 0x9a4a14 : 0x2a1408); c.M.wine.emissive.setHex(tea ? 0x3a1404 : 0x0a0402); }
    if (P.sleep !== this.asleep) { if (this.asleep) this.rise(this.asleep); if (P.sleep) this.lay(P.sleep); }
    T.wxT = 99;
  }
  lay(k) {
    const T = this.T, c = T.boat.crew, m = T.me, p = this.who(k); this.asleep = k; this.laid = 0; if (T.view === (k === 'me' ? 'fp' : 'crew')) T.setView('cabin');
    const v = T.view; if (k === 'me') { T.view = 'orb'; m.act = null; m.pendingGlass = null; m.has = false; m.smokes = false; m.sit = true; m.dn = m.sp = 1; m.update(T, T.t, .001); T.view = v; c.steer = true; c.next = c.forMe = false; }
    else { m.act = null; m.pendingGlass = null; m.sit = false; m.dn = m.sp = 0; m.has = true; m.level = .8; Object.assign(MINE, RAIL); Object.assign(c, { steer: false, next: false, forMe: false, job: null, wk: 0, hz: 0, fr: 0, linger: 0, k: Math.sign(c.k) || 1 }); c.q[0] = c.q[1] = 0; c.lines?.forEach(l => { if (l.who === 'crew') l.keys(0, .01); }); c.jet.visible = false; c.watch.active = null; }
    p.update = k === 'me' ? () => { m.wh.rotation.z = -T.sim.helm * 4.2; this.pose(p, m); } : () => this.pose(p, c); T.talk.mute(.1); T.talk.who = null; T.talk.left = 0;
  }
  rise(k) {
    const T = this.T, p = this.who(k), c = T.boat.crew; p.update = p.run; this.asleep = null; p.g.rotation.set(0, 0, 0); p.g.visible = true; if (k === 'me') { c.steer = false; p.sit = false; p.sp = p.dn = 0; } else { c.seat.visible = c.smoke.visible = true; T.me.has = false; T.me.level = 0; } for (const a of p.arm) { a.plane = a.motion = null; } p.hold && (p.hid = null); T.talk.wait = 8; if (this.cover) this.cover.visible = false;
    if (T.view === 'cabin') T.setView('orb'); T.onview?.();
  }
  // Спит на левом диване каюты на боку, лицом к столу, колени согнуты, до груди укрыт пледом.
  pose(p) {
    const T = this.T, M = p.man, g = p.g, t = T.t, on = T.view === 'cabin'; g.visible = on; if (this.cover) this.cover.visible = on; if (p === T.boat.crew) { p.seat.visible = p.smoke.visible = false; } else p.mug.visible = false; p.cig.visible = false; p.smoke.visible = false; if (!on || !M) return;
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
    this.st = this.cups.map(() => Array.from({ length: 6 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })); s.layers.set(1); s.renderOrder = 951; s.visible = false; this.T.boat.g.add(s); return s; }));
  }
  // после расчёта поз
  after(dt) {
    const T = this.T, c = T.boat.crew, m = T.me, cr = p => clamp(-p.mug.rotation.x / .085, 0, 1); this.cups[0].update(cr(c)); this.cups[1].update(cr(m)); const cold = this.hot && (T.wx?.temp ?? 10) < 17, l = clamp(lerp(.75, .12, T.dark || 0), .1, 1);
    this.st.forEach((S, i) => { const p = i ? m : c, u = this.cups[i], show = cold && p.mug.visible && p.level > .1 && this.asleep !== (i ? 'me' : 'crew'); S.forEach((s, j) => { s.visible = show; if (!show) return; const a = (T.t * .42 + j / 6) % 1; s.position.copy(u.top); s.position.x += .018 * Math.sin(T.t * 1.3 + j * 2) * a; s.position.z += .035 * a * a; s.position.y += .16 * a; s.scale.setScalar(.022 + .06 * a); s.material.opacity = .34 * Math.min(1, a * 5) * (1 - a) ** 1.4; s.material.color.setScalar(l); }); });
    if (this.asleep) { T.talk.wait = 30; T.talk.left = 0; const R = T.onboard.room; if (R) { R.lights[0].intensity = .16; R.lights[1].intensity = .10; R.lights[2].intensity = .62; } } if (this.asleep === 'crew') { if (m.level < .2 && !m.act) m.level = .8; }
    // спящий не держит стаканов, вахтенный один следит за парусами
  }
  // Второй спит, поэтому шкоты вахтенный подбирает сам: понемногу к лучшему углу.
  trim(dt) {
    const S = this.T.sim, c = this.T.boat.crew, a = Math.abs(S.awa); c.af += (a - c.af) * Math.min(1, dt * .9); if (a < 27 * RAD) return; const af = Math.max(c.af, 32 * RAD), up = clamp((Math.abs(S.phi) / RAD - 22) / 40, 0, .3), m = clamp((S.best(af, true) / RAD - 5) / 79 + up, 0, 1), j = clamp((S.best(af, false) / RAD - 11) / 61, 0, 1), s = dt * .05; S.sheet += clamp(m - S.sheet, -s, s); S.jib += clamp(j - S.jib, -s, s);
  }
}

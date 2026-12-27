// Звуки вокруг: чайки, вороны, лесные птицы, сверчки, сова, собаки в деревне, колокола, дождь, гроза, туманный горн, прибой.
// Все голоса рассчитаны здесь же, записей нет. Что звучит, решают место на карте, погода, температура и местный час.
'use strict';
const VOX = 22050, TAU = Math.PI * 2;
const Vox = {
  buf(sec, f) { const a = new Float32Array(sec * VOX | 0); f(a); let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < a.length; i++) a[i] /= m; return a; },
  // тон с меняющейся высотой: f(t 0…1) в герцах, e(t) громкость, h доли обертонов, n доля хрипа
  tone(a, at, len, f, e, h, n = 0, r = Math.random) { let p = 0, q = 0; const o = at * VOX | 0, L = len * VOX | 0; for (let i = 0; i < L && o + i < a.length; i++) { const t = i / L; p += f(t) / VOX * TAU; let s = 0; for (let k = 0; k < h.length; k++) if (h[k]) s += h[k] * Math.sin(p * (k + 1)); if (n) { q += (r() * 2 - 1 - q) * .35; s = s * (1 - n) + s * q * n * 3 + q * n * .5; } a[o + i] += s * e(t); } },
  gull(v) { const r = rng(40 + v), n = 2 + v % 4; return Vox.buf(.5 + n * .42, a => { let at = 0; for (let i = 0; i < n; i++) { const len = i ? .30 + .06 * r() : .52 + .16 * r(), b = 820 + 130 * r(), pk = 1.55 + .2 * r(); Vox.tone(a, at, len, t => b * (t < .22 ? lerp(1, pk, t / .22) : lerp(pk, .86, ((t - .22) / .78) ** .8)) * (1 + .012 * Math.sin(t * len * 170)), t => Math.min(1, t * 14) * (1 - t) ** .7 * (i ? .85 : 1), [.45, 1, .75, .42, .22, .1], .16, r); at += len + .05 + .06 * r(); } }); },
  crow(v) { const r = rng(90 + v), n = 2 + v % 3; return Vox.buf(n * .48 + .2, a => { for (let i = 0; i < n; i++) { const b = 470 + 60 * r(); Vox.tone(a, i * .46 + .03 * r(), .27 + .05 * r(), t => b * (1 + .12 * Math.sin(t * 3)), t => Math.min(1, t * 12) * (1 - t) ** .5 * (.6 + .4 * Math.sin(t * 95)), [.5, .8, 1, .7, .55, .35, .2], .5, r); } }); },
  bird(v) { const r = rng(130 + v); return Vox.buf(1.7, a => { let at = 0; const m = v % 3; for (let i = 0; i < 9 && at < 1.5; i++) { const b = m === 0 ? 3900 - i * 170 : m === 1 ? (i % 2 ? 4700 : 3300) : 3000 + 1900 * r(), len = m === 0 ? .10 : .07 + .07 * r(); Vox.tone(a, at, len, t => b * (1 + (m === 2 ? .22 : -.12) * t), t => Math.sin(Math.PI * t) ** 1.2, [1, .12]); at += len + .05 + .06 * r(); } }); },
  dog(v) { const r = rng(170 + v), n = 2 + v % 3; return Vox.buf(n * .42 + .2, a => { const b = 330 + 170 * r(); for (let i = 0; i < n; i++) Vox.tone(a, i * (.34 + .07 * r()), .17, t => b * (1.25 - .55 * t), t => Math.min(1, t * 20) * (1 - t) ** 1.4, [1, .9, .75, .5, .4, .22, .15], .42, r); }); },
  owl() { return Vox.buf(3.1, a => { const e = t => Math.sin(Math.PI * Math.min(1, t * 1.05)) ** .8, h = [1, .10, .05]; Vox.tone(a, 0, .62, t => 372 + 26 * Math.sin(Math.PI * t), e, h); Vox.tone(a, 1.35, .16, () => 365, t => e(t) * .6, h); Vox.tone(a, 1.62, 1.2, t => 384 - 34 * t + 9 * Math.sin(t * 46), t => e(t) * (.75 + .25 * Math.sin(t * 46)), h); }); },
  cricket() { return Vox.buf(4, a => { for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) Vox.tone(a, i * .66 + k * .043, .028, () => 4350, t => Math.sin(Math.PI * t), [1, .05]); }); },
  cock() { const r = rng(9); return Vox.buf(2.3, a => { const h = [.5, 1, .9, .5, .3, .15]; Vox.tone(a, 0, .16, t => 560 + 120 * t, t => Math.sin(Math.PI * t), h, .2, r); Vox.tone(a, .24, .16, t => 690 + 90 * t, t => Math.sin(Math.PI * t), h, .2, r); Vox.tone(a, .46, .32, t => 760 + 260 * Math.sin(Math.PI * t * .7), t => Math.min(1, t * 9), h, .18, r); Vox.tone(a, .78, 1.15, t => 940 - 430 * t ** 1.6, t => (1 - t) ** .8, h, .22, r); }); },
  bell(b) { return Vox.buf(7, a => { for (const [k, g, d] of [[.5, .55, 5.5], [1, 1, 4], [1.19, .6, 3], [1.5, .38, 2.4], [2, .55, 2], [2.51, .3, 1.3], [2.98, .24, 1], [4.05, .15, .6], [5.3, .08, .35]]) for (let i = 0; i < a.length; i++) { const t = i / VOX; a[i] += g * Math.exp(-t * 4.6 / d) * Math.sin(TAU * b * k * t) * Math.min(1, i / 60) * (1 + .12 * Math.sin(TAU * (.6 + k * .3) * t)); } }); },
  drops() { const r = rng(21); return Vox.buf(5, a => { for (let i = 0; i < 520; i++) { const o = r() * (a.length - 900) | 0, f = 1100 + 3600 * r() * r(), g = .15 + r() ** 5, d = 260 + 500 * r(); for (let k = 0; k < 900; k++) a[o + k] += g * Math.exp(-k / d * 5) * Math.sin(TAU * f * k / VOX) * (.5 + .5 * r()); } }); },
  thunder(v) { const r = rng(61 + v); return Vox.buf(9, a => { let l = 0, m = 0; const P = Array.from({ length: 9 }, () => [r() ** 1.4 * 4.5, .3 + r(), .25 + r() * .9]); for (let i = 0; i < a.length; i++) { const t = i / VOX, n = r() * 2 - 1; l += (n - l) * .018; m += (n - m) * .12; let e = 0; for (const [at, g, w] of P) if (t > at) e += g * Math.exp(-(t - at) / w) * Math.min(1, (t - at) * 40); a[i] = (l * 5 + m * .5 * Math.exp(-t * 1.6)) * e * Math.min(1, (9 - t) / 2); } }); },
  horn() { return Vox.buf(4, a => Vox.tone(a, 0, 3.9, () => 138, t => Math.min(1, t * 9) * Math.min(1, (1 - t) * 7), [1, .8, .6, .5, .3, .2, .1])); },
  noise() { const r = rng(5); return Vox.buf(6, a => { for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; const n = VOX * .4 | 0; for (let i = 0; i < n; i++) a[a.length - n + i] = a[a.length - n + i] * Math.cos(i / n * 1.57) + a[i] * Math.sin(i / n * 1.57); }); }
};
class Nature {
  constructor(T) { this.T = T; this.t = 0; this.wait = {}; this.b = {}; this.p = new THREE.Vector3(); this.q = {}; this.flock(); }
  clip(k, make) { const A = this.T.ac; if (!this.b[k]) { const a = make(), B = A.createBuffer(1, a.length, VOX); B.getChannelData(0).set(a); this.b[k] = B; } return this.b[k]; }
  // Далёкий звук тише и глуше.
  say(k, make, at, vol, far, rate = 1, delay = 0) {
    const A = this.T.ac, D = this.T.deckSound; if (!A || A.state !== 'running' || !D || !this.on) return; const v = this.p.copy(at), d = v.distanceTo(this.T.cam.position); v.applyMatrix4(this.T.cam.matrixWorldInverse);
    const s = A.createBufferSource(), g = A.createGain(), f = A.createBiquadFilter(), n = A.createStereoPanner?.(); s.buffer = this.clip(k, make); s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = clamp(14000 / (1 + d / far), 500, 12000); g.gain.value = vol / (1 + (d / far) ** 1.5); s.connect(f).connect(g); if (n) { n.pan.value = clamp(v.x / Math.max(1, d), -1, 1) * .8; g.connect(n).connect(D.master); } else g.connect(D.master); s.start(A.currentTime + delay);
  }
  loop(k, make, type, f, q) { const A = this.T.ac, L = this.L || (this.L = {}); if (!L[k]) { const s = A.createBufferSource(), g = A.createGain(), F = A.createBiquadFilter(); s.buffer = this.clip(make.name + k, make); s.loop = true; F.type = type; F.frequency.value = f; F.Q.value = q; g.gain.value = 0; s.connect(F).connect(g).connect(this.T.deckSound.master); s.start(0, Math.random() * 3); L[k] = { g: g.gain, F }; } return L[k]; }
  bed(k, make, type, f, q, vol) { if (!(vol > .0005) && !this.L?.[k]) return; const l = this.loop(k, make, type, f, q); l.g.setTargetAtTime(this.on ? vol : 0, this.T.ac.currentTime, .6); return l; }
  // Раз в секунду смотрим вокруг: далеко ли берег, лес, дома, храм.
  look() {
    const T = this.T, S = T.shore, b = T.sim, n = S.near, o = this.q; o.shore = Math.max(0, -n.at(n.D, b.x, b.z)); if (o.shore > 1e5) o.shore = 1e5; o.wood = o.town = o.bank = null; let dw = 1e9, dt = 1e9, db = 1e9;
    for (let r = 40; r < 900; r *= 1.35) for (let a = 0; a < 6.28; a += .52) { const x = b.x + Math.cos(a + r) * r, z = b.z + Math.sin(a + r) * r; if (Math.abs(x) > SIZE / 2 || Math.abs(z) > SIZE / 2 || n.at(n.D, x, z) < 4) continue; const k = n.pick(n.K, x, z), P = () => new THREE.Vector3(x, S.h(x, z) + 6, z); if (r < db) { db = r; o.bank = P(); } if (k === LAND.wood && r < dw) { dw = r; o.wood = P(); } if (k === LAND.town && r < dt) { dt = r; o.town = P(); } }
    let best = 1e9; o.bell = null; for (const l of S.lot || []) if (l.kind === 'cross' && l.p) { const d = Math.hypot(l.p[0] - b.x, l.p[1] - b.z); if (d < best && d < 1800) { best = d; o.bell = new THREE.Vector3(l.p[0], 25, l.p[1]); } }
    const R = T.voy?.route, room = R ? R.room(T.voy.state.s) : 100; o.open = !T.cur?.go.river; o.gulls = T.dark < .35 && (o.open ? room < 25000 : (T.wx?.temp ?? 10) > 3) && T.fallK !== 1;
  }
  due(k, dt, a, b) { this.wait[k] = (this.wait[k] ?? rnd(a, b) * .4) - dt; if (this.wait[k] > 0) return false; this.wait[k] = rnd(a, b); return true; }
  step(dt) {
    const T = this.T; if (!T.shore) return; if ((this.t -= dt) <= 0) { this.t = 1.5; this.look(); } const q = this.q, wx = T.wx || {}, temp = wx.temp ?? 10, h = T.day.hour(), dark = T.dark || 0, A = T.ac; this.on = T.sound && !T.paused; this.birds(dt); this.storm(dt, wx.code >= 95);
    if (!A || !T.deckSound || !self.VOX_OFF && A.state !== 'running') return;
    const rain = T.fall === 'rain' ? T.fallK : 0, near = 1 / (1 + (T.cam.position.distanceTo(T.boat.g.position) / 14) ** 2), below = T.onboard.depth || 0, some = T.boat.g.position;
    this.bed('rain', Vox.noise, 'bandpass', 5200, .35, rain * .055); this.bed('drops', Vox.drops, 'lowpass', lerp(6000, 1100, below), .5, rain * (.05 + .12 * near) * (1 + below * 1.6));
    const surf = q.bank ? clamp(T.wx?.ws / 9, .1, 1.3) * (q.open ? 1.6 : .5) / (1 + (q.shore / 90) ** 1.4) : 0; this.bed('surf', Vox.noise, 'lowpass', 620, .3, .07 * surf * (.62 + .38 * Math.sin(T.t * .75) * Math.sin(T.t * .31)));
    this.bed('hum', Vox.noise, 'lowpass', 105, .7, q.town ? .05 / (1 + q.town.distanceTo(some) / 260) * (dark > .5 ? .5 : 1) : 0);
    const cric = q.bank && temp > 14 && dark > .5 && !rain; this.bed('cricket', Vox.cricket, 'highpass', 2500, .5, cric ? .035 / (1 + q.shore / 120) : 0);
    if (q.gulls && this.due('gull', dt, 7, 26)) { const g = this.B?.[0]?.g.position || some, v = Math.random() * 6 | 0; this.say('gull' + v, () => Vox.gull(v), g, .13, 40, rnd(.92, 1.1)); }
    if (temp < 12 && dark < .5 && (q.town || q.wood) && !q.open && this.due('crow', dt, 25, 80)) { const v = Math.random() * 4 | 0; this.say('crow' + v, () => Vox.crow(v), q.town || q.wood, .30, 160, rnd(.93, 1.08)); }
    if (temp > 9 && dark < .5 && !rain && q.bank && q.shore < 500 && this.due('bird', dt, 6, 22)) { const v = Math.random() * 6 | 0; this.say('bird' + v, () => Vox.bird(v), q.wood || q.bank, .07, 140, rnd(.85, 1.2)); }
    if (dark > .6 && q.wood && this.due('owl', dt, 50, 150)) this.say('owl', Vox.owl, q.wood, .20, 190, rnd(.9, 1.06));
    if (q.town && this.due('dog', dt, dark > .5 ? 45 : 70, 190)) { const v = Math.random() * 4 | 0; this.say('dog' + v, () => Vox.dog(v), q.town, .30, 170, rnd(.85, 1.15)); }
    if (q.town && h > 4.5 && h < 8 && this.due('cock', dt, 30, 110)) this.say('cock', Vox.cock, q.town, .13, 180, rnd(.94, 1.05));
    if ((wx.code === 45 || wx.code === 48) && this.due('horn', dt, 55, 75)) this.say('horn', Vox.horn, some, .10, 30);
    // храм рядом: каждый час бьёт время, в восемь утра и в пять вечера благовест
    const m = (h % 1) * 60, H = Math.floor(h); if (q.bell && m < 3 && this.rung !== H && h > 7) { this.rung = H; const n = H === 8 || H === 17 ? 16 : (H + 11) % 12 + 1, big = 175 + 40 * (Math.abs(Math.sin(q.bell.x)) || 0); for (let i = 0; i < n; i++) { this.say('bell', () => Vox.bell(big), q.bell, .30, 320, 1, i * 2.3); if (n === 16 && i > 5) this.say('bell2', () => Vox.bell(big * 2.7), q.bell, .10, 320, 1, i * 2.3 + 1.15); } }
    if (T.day.asleep && below > .7 && this.due('breath', dt, 5.4, 5.6)) { const b = T.boat.g.localToWorld(this.v || (this.v = new THREE.Vector3())); this.say('breath', () => Vox.buf(2.2, a => { const r = rng(3); let l = 0, k = 0; for (let i = 0; i < a.length; i++) { const t = i / a.length; l += (r() * 2 - 1 - l) * .22; k += (l - k) * .5; a[i] = k * Math.sin(Math.PI * t) ** 1.6 * (.75 + .25 * Math.sin(t * 190)); } }), b, .05, 4); }
  }
  // Гроза: сполох, потом гром с задержкой по расстоянию.
  storm(dt, on) {
    const r = this.T.r; if (this.fl > 0) { this.fl -= dt; const k = this.fl > .26 || (this.fl < .16 && this.fl > .05) ? 1 : 0; r.toneMappingExposure = this.ex * (1 + 1.5 * k * this.pw); if (this.fl <= 0) r.toneMappingExposure = this.ex; }
    if (on && !(this.fl > 0) && this.due('bolt', dt, 14, 55)) { const d = rnd(500, 4500), a = rnd(0, 6.28), v = Math.random() * 3 | 0; this.ex = r.toneMappingExposure; this.fl = .34; this.pw = clamp(1.3 - d / 4500, .3, 1); this.say('thunder' + v, () => Vox.thunder(v), new THREE.Vector3(this.T.sim.x + Math.cos(a) * d, 300, this.T.sim.z + Math.sin(a) * d), .85, 1500, rnd(.85, 1.1), d / 340); }
  }
  // Несколько чаек кружат у яхты днём, где им есть чем кормиться.
  flock() {
    const M = new THREE.MeshStandardMaterial({ color: 0xf6f7f5, roughness: .85, side: THREE.DoubleSide }), W = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }), Y = new THREE.MeshStandardMaterial({ color: 0xe0a526, roughness: .6 });
    const wing = s => { const g = new THREE.BufferGeometry(), P = [], C = [], I = [], a = [[0, .10, -.10], [.30, .12, -.13], [.62, -.02, -.10], [.72, -.10, -.09]]; for (const [x, f, b] of a) { const t = smooth(.45, .66, x); for (const z of [f, b]) { P.push(s * x, 0, -z); C.push(...(z === b && x < .5 ? [.93, .94, .94] : [lerp(.72, .10, t), lerp(.76, .11, t), lerp(.80, .12, t)])); } } for (let i = 0; i < 3; i++) I.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
    const body = new THREE.SphereGeometry(1, 14, 10).scale(.075, .07, .22), tail = new THREE.ConeGeometry(.07, .18, 4, 1).rotateX(-Math.PI / 2).scale(1, .25, 1).translate(0, 0, .26), bill = new THREE.ConeGeometry(.014, .07, 6).rotateX(-Math.PI / 2).translate(0, .01, -.255), wl = wing(-1), wr = wing(1);
    this.B = Array.from({ length: 5 }, (_, i) => { const g = new THREE.Group(); g.add(new THREE.Mesh(body, M), new THREE.Mesh(tail, M), new THREE.Mesh(bill, Y)); const L = new THREE.Mesh(wl, W), R = new THREE.Mesh(wr, W); g.add(L, R); g.visible = false; g.traverse(o => { o.frustumCulled = false; }); this.T.scene.add(g); return { g, L, R, a: i * 1.9, r: 9 + i * 5, y: 5 + i * 1.7, s: i % 2 ? 1 : -1, p: i * 2, k: 0 }; });
  }
  birds(dt) {
    const T = this.T, t = T.t, show = !!this.q.gulls; for (const [i, b] of this.B.entries()) {
      b.k = clamp(b.k + (show && i < 3 + (this.q.open ? 2 : 0) ? dt : -dt) / 9, 0, 1); b.g.visible = b.k > .001 && T.view !== 'cabin'; if (!b.g.visible) continue; const w = 7.5 / b.r * b.s, far = (1 - b.k) ** 2 * 120; b.a += w * dt; const R = b.r * (1 + .25 * Math.sin(t * .11 + i)) + far, x = T.sim.x + Math.cos(b.a) * R - Math.sin(T.sim.psi) * 2, z = T.sim.z + Math.sin(b.a) * R, y = b.y + 1.3 * Math.sin(t * .37 + i * 2) + far * .35;
      b.g.position.set(x, y, z); b.g.rotation.set(0, -b.a + (b.s > 0 ? Math.PI : 0), 0, 'YXZ'); b.g.rotation.z = b.s * -.38; const f = Math.sin(t * .23 + i * 1.7) > .1 ? 1 : .12, u = f * .62 * Math.sin(t * 9.5 + b.p) + .10; b.L.rotation.z = -u; b.R.rotation.z = u;
    }
  }
}

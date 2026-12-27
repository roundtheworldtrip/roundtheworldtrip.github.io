// Разговор на борту. Life: поза в покое (дыхание, перенос веса, взгляды, кивки, жесты). Talk: кто сейчас говорит, реплики из voices.js,
// громкость и сторона по месту камеры. Слов нет, это бормотание: говорят по очереди и молчат, когда пьют или затягиваются.
'use strict';
const rnd = (a, b) => a + Math.random() * (b - a);
class Life {
  constructor() { Object.assign(this, { say: false, hear: false, amp: 0, laugh: false, fun: false, free: true, p: Math.random() * 6, br: 0, e: 0, lau: 0, on: 0, yaw: 0, pitch: 0, roll: 0, vy: 0, vp: 0, to: 'sea', tt: 1, sy: 0, sp: 0, sw: 0, vs: 0, swTo: .5, st: 4, ge: 0, vg: 0, up: false, gt: 1, gv: 0, nt: 3, nod: 9 }); }
  // at: куда повернуть голову, чтобы видеть собеседника; sea: куда смотрит обычно; keep: насколько занят делом (0…1) и чаще глядит вперёд
  step(dt, at, sea, keep) {
    if (!(dt > 0)) return; const k = r => 1 - Math.exp(-dt * r), spring = (x, v, to, w) => { const n = Math.ceil(dt / .02), h = dt / n; for (let i = 0; i < n; i++) { v += (w * w * (to - x) - 2 * w * v) * h; x += v * h; } return [x, v]; };
    this.p += dt * (this.say ? 1.9 : 1.45); this.br = Math.sin(this.p) + .25 * Math.sin(this.p * 2 + 1); const a = this.say ? this.amp : 0; this.e += (a - this.e) * k(a > this.e ? 26 : 9); this.lau += ((this.laugh ? 1 : 0) - this.lau) * k(7); this.on += ((this.say ? 1 : 0) - this.on) * k(5);
    if (this.focus) { this.to = this.focus; this.tt = .18; this.sy = 0; this.sp = .03; }
    else if ((this.tt -= dt) <= 0) {           // куда смотреть дальше
      const p = (this.say ? .62 : this.hear ? .80 : .22) * (1 - .45 * keep), r = Math.random(); this.to = r < p ? 'man' : r < p + (1 - p) * .16 ? 'sail' : 'sea'; this.tt = this.to === 'man' ? rnd(1.4, this.hear || this.say ? 3.8 : 2.2) : rnd(1.1, this.say || this.hear ? 2.2 : 4.5); this.sy = rnd(-.42, .42) * (1 - .4 * keep); this.sp = rnd(-.06, .10);
    }
    const see = this.to === 'man' && Math.abs(at.yaw) < 1.75, ty = see ? clamp(at.yaw, -1.0, 1.0) : clamp((this.focus ? -sea * 3.1 : sea) + this.sy, -1, 1), tp = see ? clamp(at.pitch, -.34, .34) : this.to === 'sail' ? -.36 : this.sp; [this.yaw, this.vy] = spring(this.yaw, this.vy, ty, 5.5); [this.pitch, this.vp] = spring(this.pitch, this.vp, tp, 5);
    this.lookYaw = ty; this.lookPitch = tp; this.see = see;
    this.roll += ((see && this.hear ? .07 * Math.sign(at.yaw || 1) : 0) + .05 * this.e * Math.sin(this.p * 1.3) - this.roll) * k(3);
    if ((this.nt -= dt) <= 0) { this.nt = this.hear ? rnd(1.8, 4.5) : rnd(6, 14); if (this.hear) this.nod = 0; } this.nod += dt;      // слушает и кивает
    if ((this.st -= dt) <= 0) { this.st = rnd(5, 12); this.swTo = -Math.sign(this.swTo) * rnd(.45, 1); } [this.sw, this.vs] = spring(this.sw, this.vs, this.swTo, 1.9);   // вес с ноги на ногу
    if (!this.say || !this.free || this.real) { this.up = false; this.gt = Math.min(this.gt, .5); } else if ((this.gt -= dt) <= 0) { this.up = !this.up; this.gt = this.up ? rnd(1.1, 2.4) : rnd(.5, 1.8); if (this.up) this.gv = rnd(-1, 1); }
    [this.ge, this.vg] = spring(this.ge, this.vg, this.up ? 1 : 0, 6.5); this.ge = clamp(this.ge, 0, 1);
  }
  get nx() { if (this.real) return this.e * .035; const n = this.nod; return (n < .9 ? .085 * Math.sin(n / .9 * Math.PI * 4 - Math.PI / 2) + .085 : 0) * (n < .9 ? 1 - n / .9 : 0) + this.e * .075 - this.lau * (.13 + .035 * Math.sin(this.p * 16)); }      // кивки, живость речи и смех: наклон головы
  get tx() { if (this.real) return -.010 * this.br; return -.010 * this.br + .018 * this.e - this.lau * (.05 + .016 * Math.sin(this.p * 16)); }      // то же для корпуса
}
class Talk {
  constructor(G) { this.G = G; this.v = {}; this.who = null; this.next = null; this.left = 0; this.wait = 7; this.late = 0; this.at = this.len = 0; this.laugh = false; this.bag = { crew: [[], []], me: [[], []] }; this.src = null; this.p = new THREE.Vector3(); }
  man(w) { return this.G.boat.cast[w]; }
  other(w) { return w === 'crew' ? 'me' : 'crew'; }
  load() {                                // голоса пришли и звук разрешён
    const D = self.VOICES, A = this.G.ac; if (!D || !A) return; self.VOICES = null;
    for (const w in D) { const b = Uint8Array.from(atob(D[w].mp3), c => c.charCodeAt(0)).buffer; A.decodeAudioData(b, B => { const a = B.getChannelData(0), H = B.sampleRate / 50 | 0, e = new Float32Array(Math.ceil(a.length / H)); let m = 0; for (let i = 0; i < e.length; i++) { let s = 0; for (let k = i * H; k < Math.min(a.length, (i + 1) * H); k++) s += a[k] * a[k]; e[i] = Math.sqrt(s / H); m = Math.max(m, e[i]); } for (let i = 0; i < e.length; i++) e[i] = Math.min(1, e[i] / m * 1.6); this.v[w] = { B, e, seg: D[w].seg }; }, () => { }); }
    this.out = A.createGain(); this.lp = A.createBiquadFilter(); this.lp.type = 'lowpass'; this.pan = A.createStereoPanner ? A.createStereoPanner() : null; this.out.gain.value = 0; this.out.connect(this.lp); (this.pan ? this.lp.connect(this.pan) : this.lp).connect(this.G.deckSound.master);
  }
  get ready() { return !!(this.v.crew && this.v.me); }
  away(w) { const p = this.man(w); return p === this.G.boat.crew ? p.wk > 0 || p.want || p.fr < 1 : false; }      // кто-то у лебёдки: разговор ждёт
  // просит не подносить бокал и сигарету ко рту: человек говорит или сейчас ответит
  hold(w) { return this.who === w || !this.who && this.left > 0 && this.next === w && this.wait < 1.2; }
  start(w, lau) {
    const v = this.v[w], bag = this.bag[w][lau ? 1 : 0]; if (!bag.length) { v.seg.forEach((s, i) => { if (!!s[2] === !!lau) bag.push(i); }); bag.sort(() => Math.random() - .5); } const s = v.seg[bag.pop()]; this.who = w; this.from = s[0]; this.len = s[1]; this.at = 0; this.laugh = !!lau; this.late = 0;
  }
  play(v) {
    const A = this.G.ac, s = this.src = A.createBufferSource(), g = this.sg = A.createGain();
    const n = A.currentTime, duration = Math.max(.05, this.len - this.at);
    s.buffer = v.B;
    g.gain.setValueAtTime(0, n);
    g.gain.linearRampToValueAtTime(1, n + .012);
    g.gain.setValueAtTime(1, n + duration - .024);
    g.gain.linearRampToValueAtTime(0, n + duration);
    s.connect(g).connect(this.out);
    s.start(n, this.from + this.at, duration);
    this.t0 = n - this.at;
  }
  mute(f) {
    if (!this.src) return;
    const n = this.G.ac.currentTime, gain = this.sg.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(n);
    else gain.cancelScheduledValues(n);
    gain.setTargetAtTime(0, n, f / 4);
    this.src.stop(n + f);
    this.src = null;
  }
  // Для оклика берём короткую целую реплику матроса из его же записи.
  // Случайный разговор уступает вахте даже когда голоса ещё грузятся.
  call() {
    this.mute(.05);
    this.who = null; this.left = 0; this.wait = 9;
    this.calling = false; this.pending = true;
  }
  answer() {
    const clips = this.v.crew.seg.filter(s => !s[2] && s[1] < 2.85 && s[0] !== this.from);
    this.pending = false;
    if (!clips.length) return;
    [this.from, this.len] = clips[Math.floor(Math.random() * clips.length)];
    this.calling = true; this.at = 0; this.laugh = false;
    this.who = 'crew'; this.left = 1;
  }
  end() { this.calling = false; this.mute(.12); const w = this.who; this.who = null; this.left--; if (this.left <= 0) { const G = this.G; this.wait = G.les === LESSONS.length - 1 ? rnd(9, 24) : rnd(30, 55); return; } const same = Math.random() < .2; this.next = same ? w : this.other(w); this.wait = Math.random() < .12 ? rnd(1.6, 3) : same ? rnd(.35, .9) : rnd(.2, .9); this.joke = !same && !this.laugh && Math.random() < .16; }
  update(dt) {
    const G = this.G, L = { crew: this.man('crew').life, me: this.man('me').life }; this.load(); if (!this.ready) return; const go = G.view !== 'menu' && dt > 0, A = G.ac;
    if (this.pending && (!G.watch.active || G.watch.age > 1)) this.pending = false;
    if (go && this.pending && this.man('crew').canCall) this.answer();
    if (!go) this.mute(.06);
    else if (this.who) {
      const v = this.v[this.who]; if (this.calling ? !this.man('crew').canCall : this.man(this.who).mo > .35 || this.away(this.who) && this.at > .4 && this.man(this.who).wk > .5) this.end();
      else { if (A.state === 'running') { if (!this.src) this.play(v); this.at = A.currentTime - this.t0; } else this.at += dt; if (this.at >= this.len) this.end(); }
    } else if (!G.watch.active && G.watch.brace < .42 && (this.wait -= dt) <= 0) {
      if (this.left <= 0) { this.left = 4 + (Math.random() * 7 | 0); this.next = Math.random() < .5 ? 'crew' : 'me'; this.joke = false; this.late = 0; }
      if (this.away('crew') || this.away('me')) this.wait = .6; else if (this.man(this.next).mo < .02) this.start(this.next, this.joke); else if ((this.late += dt) > 6) { this.late = 0; this.next = this.other(this.next); this.joke = false; }      // собеседник пьёт: продолжает второй
    }
    for (const w in L) { const l = L[w], me = this.who === w; l.say = me; l.hear = !me && (!!this.who || this.left > 0); l.laugh = me && this.laugh; l.fun = !me && !!this.who && this.laugh; l.amp = me ? this.v[w].e[(this.from + this.at) * 50 | 0] || 0 : 0; }
  }
  mix() {                                 // после того как камера встала на место
    if (!this.out || !this.who) return; const G = this.G, A = G.ac, n = A.currentTime, own = (G.view === 'fp' && this.who === 'me') || (G.view === 'crew' && this.who === 'crew'), p = this.p.copy(this.man(this.who).hp).applyMatrix4(G.boat.g.matrixWorld), d = own ? .3 : p.distanceTo(G.cam.position); p.applyMatrix4(G.cam.matrixWorldInverse);
    this.out.gain.setTargetAtTime(G.sound && !G.paused ? (own ? .38 : .62 / (1 + Math.pow(d / 6, 1.7))) : 0, n, .05); this.lp.frequency.setTargetAtTime(clamp(12000 / (1 + d / 14), 900, 11000), n, .1); if (this.pan) this.pan.pan.setTargetAtTime(own ? 0 : clamp(p.x / Math.max(d, 1.2), -1, 1) * .75, n, .06);
  }
}

// Звук следует уже отрисованной позе и механике. Всё работает без сети.
'use strict';
class DeckSound {
  constructor(ac, game) {
    this.ac = ac;
    this.game = game;
    this.p = new THREE.Vector3();
    this.master = ac.createGain();
    this.master.gain.value = 0;
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 6;
    limiter.attack.value = .003;
    limiter.release.value = .16;
    this.hatch = ac.createBiquadFilter();
    this.hatch.type = 'lowpass'; this.hatch.frequency.value = 20000; this.hatch.Q.value = -.5;
    this.master.connect(this.hatch).connect(limiter).connect(ac.destination);
    this.clips = {};
    this.live = new Set();
    this.raised = new Set();
    this.water = [];
    // Общий шум для ветра, парусов и трения каната, со сдвигом по времени.
    const noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), data = noise.getChannelData(0);
    const random = rng(1861);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    const band = (type, f, q, offset) => {
      const filter = ac.createBiquadFilter();
      filter.type = type; filter.frequency.value = f; filter.Q.value = q;
      return this.loop(noise, offset, filter);
    };
    this.wind = band('bandpass', 420, .8, 0);
    this.sea = band('lowpass', 480, .3, 1.3);
    this.hiss = band('bandpass', 2600, .5, 2.4);
    this.flap = band('bandpass', 190, 1.1, 3.2);
    this.lines = [game.main, game.jibR].map((line, i) => ({
      line, rope: band('bandpass', 900, 1.3, .5 + i * 1.7)
    }));
    this.clips.glass = this.contact(data);
    this.ready = Promise.all(Object.entries(FOLEY).map(async ([name, text]) => {
      try {
        const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
        const clip = await ac.decodeAudioData(bytes.buffer);
        if (name === 'water') {
          const waves = this.seamless(clip);
          this.water = [this.loop(waves, 0), this.loop(waves, waves.duration * .43)];
        } else this.clips[name] = clip;
      } catch (e) { console.warn('Не удалось декодировать звук', name); }
    }));
  }
  // Негромкий контакт стекла с деревом. Короткий стук и затухающие обертоны.
  contact(noise) {
    const rate = this.ac.sampleRate, b = this.ac.createBuffer(1, .24 * rate, rate);
    const a = b.getChannelData(0);
    for (let i = 0; i < a.length; i++) {
      const t = i / rate, w = 2 * Math.PI * t;
      a[i] = Math.min(1, i / 30) * (
        (.45 * Math.sin(w * 225) + .25 * noise[i]) * Math.exp(-t * 118) +
        .20 * Math.sin(w * 1350) * Math.exp(-t * 32) + .09 * Math.sin(w * 3180) * Math.exp(-t * 53));
    }
    return b;
  }
  seamless(clip) {
    const overlap = Math.round(clip.sampleRate * .85), len = clip.length - overlap;
    const b = this.ac.createBuffer(1, len, clip.sampleRate);
    const src = clip.getChannelData(0), dst = b.getChannelData(0);
    dst.set(src.subarray(overlap));
    for (let i = 0; i < overlap; i++) {
      const angle = Math.PI / 2 * i / overlap;
      dst[len - overlap + i] = dst[len - overlap + i] * Math.cos(angle) + src[i] * Math.sin(angle);
    }
    return b;
  }
  channel(buffer, filter) {
    const ac = this.ac, source = ac.createBufferSource(), amp = ac.createGain(), pan = ac.createStereoPanner?.();
    source.buffer = buffer;
    (filter ? source.connect(filter) : source).connect(amp);
    (pan ? amp.connect(pan) : amp).connect(this.master);
    return { source, gain: amp.gain, pan: pan?.pan, filter };
  }
  loop(buffer, offset, filter) {
    const c = this.channel(buffer, filter);
    c.gain.value = 0;
    c.source.loop = true;
    c.source.start(this.ac.currentTime, offset);
    return c;
  }
  play(name, volume, rate, pan, delay = 0, offset = 0) {
    const clip = this.clips[name];
    if (!clip || offset >= clip.duration) return;
    const c = this.channel(clip);
    c.source.playbackRate.value = rate;
    c.gain.value = volume;
    if (c.pan) c.pan.value = pan;
    this.live.add(c);
    c.source.onended = () => this.live.delete(c);
    c.source.start(this.ac.currentTime + delay, offset);
    return c;
  }
  stop(c) {
    if (!this.live.delete(c)) return;
    const n = this.ac.currentTime;
    c.gain.setTargetAtTime(0, n, .009);
    c.source.stop(n + .045);
  }
  // Точка уже в осях яхты, поворот камеры меняет и сторону звука.
  locate(x, y, z) {
    const g = this.game;
    const p = this.p.set(x, y, z).applyMatrix4(g.boat.g.matrixWorld).applyMatrix4(g.cam.matrixWorldInverse);
    const d = p.length();
    this.pan = .82 * p.x / Math.max(.7, d);
    this.level = 1 / (1 + (d / 5.2) ** 1.7);
  }
  rig(state, dt) {
    const l = state.line, load = clamp(l.load, 0, 1.2);
    // Порог соответствует середине хода рычага, независимо от способа управления.
    const open = l.lev > .48;
    const phase = (16 * l.drum + 12 * l.ang) / (Math.PI * 2);
    const tooth = Math.floor(phase);
    const speed = this.on ? Math.min(2, Math.abs(l.pay - state.pay) / dt) : 0;
    this.locate(l.cx, l.y0 + .07, l.cz);
    if (this.on && open !== state.open) {
      this.play(open ? 'open' : 'close', this.level * (.55 + .18 * load),
        (open ? 1.03 : .90) + .035 * l.side - .085 * load, this.pan);
    }
    const rub = 1 + .21 * Math.sin(l.pay * 41) + .13 * Math.sin(l.pay * 67);
    this.mix(state.rope, this.level * Math.sqrt(speed) * rub * (.023 + .018 * load),
      this.pan, 380 + 440 * speed + 215 * load);
    // Считаем пройденные зубцы барабана и ручки. После резкого движения
    // мыши распределяем удары во времени, без длинной очереди вдогонку.
    this.locate(l.wx, l.y0 + .10, l.wz);
    const count = this.on ? Math.min(3, tooth - Math.floor(state.phase)) : 0;
    for (let i = 0; i < count; i++) {
      const t = tooth - count + i + 1;
      const delay = Math.min(.045, dt) * (t - state.phase) / (phase - state.phase);
      const rate = 1.06 - .24 * load + .045 * l.side + .10 * (hash2(t, l.side) - .5);
      this.play('pawl' + (1 + t % 4), this.level * (.23 + .13 * load) *
        (1 + .11 * Math.sin(t * 1.6)), rate, this.pan, delay);
    }
    state.phase = phase;
    state.open = open; state.pay = l.pay;
  }
  touch(item, seat, rest, rate, volume) {
    const p = this.p.copy(item.position);
    if (seat) p.applyMatrix4(seat.matrix);
    const down = item.visible && Math.abs(p.y - rest) < .001;
    if (down && this.raised.has(item)) {
      this.locate(p.x, p.y, p.z);
      this.play('glass', this.level * volume, rate, this.pan);
    }
    if (down || !item.visible) this.raised.delete(item);
    else if (Math.abs(p.y - rest) > .015) this.raised.add(item);
  }
  table() {
    const g = this.game, c = g.boat.crew;
    this.touch(c.bot, c.seat, TBL.y, .63, .34);
    this.touch(c.mug, c.seat, TBL.y, 1, .17);
    this.touch(g.me.mug, null, MINE.y, 1.08, .20);
    if (!c.jet.visible) {
      this.stop(this.pour);
      this.pour = null;
      return;
    }
    const p = this.p.set(0, BOT.h, 0).applyMatrix4(c.bot.matrix).applyMatrix4(c.seat.matrix);
    this.locate(p.x, p.y, p.z);
    const clip = this.clips.pour;
    if (!clip) return;
    // После паузы или включения звука продолжаем с текущего места струи.
    const rate = clip.duration / 2.42;
    if (!this.pour) this.pour = this.play('pour', 0, rate, this.pan, 0, c.flowTime * rate);
    if (this.pour) this.mix(this.pour, this.level * .95, this.pan);
  }
  mix(c, volume, pan, frequency) {
    const n = this.ac.currentTime;
    c.gain.setTargetAtTime(volume, n, .055);
    c.pan?.setTargetAtTime(pan, n, .08);
    if (frequency) c.filter.frequency.setTargetAtTime(frequency, n, .1);
  }
  environment(n) {
    const g = this.game, s = g.sim, t = g.t;
    const below = g.onboard?.depth || 0;
    this.hatch.frequency.setTargetAtTime(20000 * Math.pow(.064, below), n, .12);
    const k = clamp(s.aws / 12, 0, 1.3);
    const flap = Math.max(s.flow.m + .3 * s.bub.m, (s.flow.j + .3 * s.bub.j) * s.jibK) * smooth(1, 6, s.aws);
    const beat = Math.max(0, Math.sin(t * 31) * Math.sin(t * 12.3));
    const impact = smooth(.22, 1.25, g.spray.wet) * (.4 + .6 * smooth(.3, 2.6, s.u));
    const load = Math.max(s.load.m, s.load.j * s.jibK);
    const roll = smooth(.08, .45, Math.abs(s.p)) * smooth(.05, .6, Math.abs(s.phi));
    const distance = g.cam.position.distanceTo(g.boat.g.position);
    const near = 1 / (1 + (distance / 15) ** 2);
    const speed = smooth(0, 4.5, s.u);
    const bed = (1 - .53 * below) * (g.talk.src ? .74 : 1) * (g.boat.crew.jet.visible ? .79 : 1);
    const right = g.cam.matrixWorld.elements;
    const windSide = right[0] * Math.sin(s.psi + s.awa) - right[2] * Math.cos(s.psi + s.awa);
    const bowSide = right[0] * Math.sin(s.psi) - right[2] * Math.cos(s.psi);
    const across = right[0] * Math.cos(s.psi) + right[2] * Math.sin(s.psi);
    this.mix(this.wind, bed * (.015 + .098 * k * k), .42 * windSide, 270 + 485 * k);
    this.mix(this.sea, bed * (.047 + near * (.053 * speed + .21 * impact + .06 * roll)),
      0, 320 + 95 * Math.max(0, s.u) + 540 * impact);
    this.mix(this.hiss, bed * near * (.021 * speed + .085 * impact), .48 * bowSide, 2150 + 1300 * impact);
    this.mix(this.flap, near * (.55 * flap * beat + s.gybe * .76 + .08 * roll * load),
      .26 * across * Math.sin(s.boom), 165 + 76 * load);
    this.flap.filter.Q.setTargetAtTime(1.1 + load * roll * 3, n, .08);
    for (let i = 0; i < this.water.length; i++) {
      const side = i ? 1 : -1, wave = this.water[i];
      const volume = (.24 + .16 * speed + .18 * impact) * (1 + side * .24 * Math.sin(t * .81));
      this.mix(wave, bed * near * volume, .71 * across * side + .22 * bowSide);
      wave.source.playbackRate.setTargetAtTime(.90 + side * .057 + .19 * speed + .06 * impact, n, .24);
    }
  }
  update() {
    const g = this.game, n = this.ac.currentTime;
    const on = g.sound && !g.paused && g.view !== 'menu';
    if (on !== this.on) {
      this.master.gain.setTargetAtTime(on ? 1.14 : 0, n, on ? .025 : .009);
      this.raised.clear();
      if (!on) {
        for (const c of this.live) this.stop(c);
        this.pour = null;
        for (const { rope } of this.lines) rope.gain.setTargetAtTime(0, n, .01);
      }
    }
    if (on) {
      this.environment(n);
      const dt = this.on ? clamp(n - this.last, .005, .12) : .016;
      for (const state of this.lines) this.rig(state, dt);
      this.table();
    }
    this.on = on;
    this.last = n;
  }
}

// 3D-вид: яхта и экипаж из игры «Парусник» идут настоящим курсом мимо настоящих берегов.
// Game берём из игры как есть и меняем только то, что связано с миром: место, погоду, свет, берег.
'use strict';
const LESSONS = [0];                      // Talk спрашивает, идёт ли урок. Уроков здесь нет.
SKIES.live = { name: '', az: 0, el: 10, zen: [0, 0, 0], hor: [0, 0, 0], glow: [0, 0, 0], sun: [1, 1, 1], power: 1, cloud: .5, deep: [0, 0, 0], sss: [0, 0, 0], exp: 1 };
const CLOSE = { a: 1.78, e: .33, la: 1.35, le: .16 };      // кокпит вблизи: угол от кормы и подъём, с наветра и под ветром
const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

// Свет по высоте солнца и погоде. Вода отражает то же небо.
function lightFor(sun, az, wx) {
  const e = sun.el, day = smooth(-4, 14, e), high = smooth(8, 40, e), dusk = Math.exp(-(((e - 1) / 6.5) ** 2)), cover = clamp((wx?.cloud ?? 40) / 100, 0, 1), grey = smooth(.55, 1, cover), dark = 1 - smooth(-9, 1, e);
  let zen = mix3([.006, .010, .024], mix3([.085, .20, .48], [.055, .19, .52], high), day), hor = mix3([.018, .025, .046], mix3([.62, .74, .88], [.52, .72, .92], high), day);
  hor = mix3(hor, [.92, .52, .34], dusk * .62 * (1 - grey)); zen = mix3(zen, [.10, .13, .31], dusk * .4);
  const g = .32 + .3 * high; zen = mix3(zen, mix3([.014, .017, .025], [g, g * 1.04, g * 1.10], day), grey * .86); hor = mix3(hor, mix3([.030, .034, .044], [g * 1.5, g * 1.54, g * 1.6], day), grey * .80);
  const glow = mix3(mix3([.05, .06, .09], [.9, .82, .64], day), [1.5, .62, .20], dusk).map(v => v * (1 - .93 * grey));
  // ночью светит луна: невысокая, холодная
  const night = e < -5, S = night ? { el: 34, az: az + 115 } : { el: Math.max(e, .8), az };
  const sunC = night ? [.62, .74, 1] : mix3([1, .52, .22], mix3([1, .84, .62], [1, .95, .86], high), smooth(0, 16, e)), power = night ? .30 * (1 - .75 * grey) : lerp(.35, 6.2, smooth(-3, 24, e)) * (1 - .86 * grey);
  const deep = mix3([.0008, .0024, .0044], [.012, .034, .036], day), sss = mix3([.002, .004, .006], [.05, .15, .12], day);
  return { az: S.az, el: S.el, zen, hor, glow, sun: sunC, power, cloud: lerp(.78, .16, cover), deep, sss, exp: lerp(1.45, .78, day), dark, grey };
}

class Trip extends Game {
  static make(canvas, voyage) {
    const T = Object.create(Trip.prototype); T.init(canvas, voyage); return T;   // без конструктора игры: ему нужен её экран
  }
  init(cv, voyage) {
    this.voy = voyage; const r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(52, 1, .09, 60000); Man.eye = this.cam.position; this.cam.layers.enable(1);
    this.sky = new Sky(r, this.scene); this.sim = new BoatSim(); this.sim.sheet = this.sim.jib = .6; this.sim.jibSet = this.sim.jibK = 1;
    this.sun = new THREE.DirectionalLight(0xffffff, 4); this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(RenderScale.mobile() ? 1024 : 2048); const s = this.sun.shadow.camera; s.left = s.bottom = -7; s.right = s.top = 7; s.near = 1; s.far = 60; this.sun.shadow.normalBias = .02; this.sun.shadow.bias = -.0004; this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.FogExp2(0xffffff, .0001);
    this.boat = new BoatModel(this.scene); this.me = this.boat.me; this.land = { update() { }, scene: new THREE.Group() };
    this.water = new Water(r, this.scene, this.sky); this.spray = new Spray(this.scene);
    this.comp = new THREE.EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: RenderScale.mobile() ? 2 : 4 }));
    this.comp.addPass(new THREE.RenderPass(this.scene, this.cam));
    if (!RenderScale.mobile()) {
      this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .26, .55, 2.4);
      this.comp.addPass(this.bloom);
    }
    this.comp.addPass(new THREE.OutputPass());
    this.t = 40; this.last = 0; this.keys = {}; this.look = { y: 0, p: LOOK, ty: 0, tp: LOOK }; this.auto = true; this.fly = { p: new THREE.Vector3(), v: new THREE.Vector3(), y: 0, q: 0, ty: 0, tq: 0 };
    this.talk = new Talk(this); this.orb = { y: .75, p: .15, d: 15 }; this.view = 'orb'; this.side = -1; this.looked = 0; this.fov = FOV; this.hist = []; this.log = []; this.track = []; this.histT = 0; this.les = 0; this.windK = 2; this.sound = true; this.paused = true; this.snap = true;
    this.main = new Line(this, 1, [0x2a62b8, '#2d62ad']); this.jibR = new Line(this, -1, [0xc0342c, '#b8322c']);
    this.q = RenderScale.start(); this.quality = new RenderScale(RenderScale.limit()); this.helm = 'me'; this.dining = new Dining(this.boat); this.dining.inWay = () => this.onboard.inWay(this.dining.galley.dt); this.swap = new Swap(this); this.onboard = new Onboard(this); this.watch = this.boat.crew.watch = new Watch(); this.lookout = new Lookout();
    this.eye = new THREE.Vector3(); this.cq = new THREE.Quaternion(); this.lockPsi = 0;
    this.lantern = new THREE.PointLight(0xffb669, 0, 7, 1.6); this.lantern.position.set(0, 2.35, 1.35); this.boat.g.add(this.lantern);
    this.dressed = {}; this.marks(); this.stars(); this.flakes(); this.input(cv); this.day = new Day(this); this.nature = new Nature(this); this.chat = new Chat(this);
    this.size(); addEventListener('resize', () => { if (!this.paused) this.size(); });
  }
  // ---------- то, что в игре писало на экран ----------
  label() { } tell() { } say() { } course() { } jibText() { } hud() { } lesson() { } onWatch() { }
  setLock() { } setSit(v) { this.me.sit = v; } setAuto() { this.auto = true; }
  swapped() { }
  // Поменялись местами. Камера остаётся у глаз того же человека.
  traded(at, time) {
    if (time && this.eyes) this.onboard.startTransition(1.1, 0); this.onboard.reset(); this.onboard.yaw = this.onboard.pitch = 0; this.look.ty = this.look.y = 0; this.look.tp = this.look.p = LOOK; this.fov = FOV; this.snap = true; this.rest = 110;
  }
  releaseInput() { this.main.release(); this.jibR.release(); }
  setView(v) {
    if (this.day.asleep && v === (this.day.asleep === 'me' ? 'fp' : 'crew')) v = this.view === 'cabin' && this.onboard.leaving ? 'orb' : 'cabin';      // чьими глазами смотрим, тот спит
    if (v === this.view) return; const was = this.view; this.snap = true; this.lift = 0; this.onboard.mode(v, was); this.view = v; this.close = v === 'deck' ? { side: this.sim.boom > 0 ? -1 : 1, y: 0, p: 0, k: 1, v: {} } : null; this.look.ty = this.look.y = 0; this.look.tp = LOOK; if (v === 'orb') { this.orbPsi = this.sim.psi; this.orb.y = this.face(); } this.onview?.(); }
  // Кокпит вблизи: оба в кадре, сбоку и чуть сверху. Сначала с наветренного борта, повторное нажатие переводит камеру за кормой на другой борт.
  // Под ветром на пути стоят грот и гик, поэтому там камера ниже и ближе к корме.
  across() { this.close.side *= -1; }
  cockpit(dt) {
    const S = this.sim, b = this.boat, C = this.cam, me = b.me.hp, down = this.dining.galley.on && this.dining.galley.down > .3, mate = this.day.asleep || down ? { x: -.4, y: 1.35, z: 1.65 } : b.crew.hp, D = this.close, V = this.cv || (this.cv = [0, 1].map(() => new THREE.Vector3()));
    const lee = smooth(.05, .4, S.boom * D.side), to = { x: (me.x + mate.x) / 2, y0: (me.y + mate.y) / 2 - .42, z: (me.z + mate.z) / 2, w: Math.hypot(me.x - mate.x, me.z - mate.z) / 2 + .8, a: D.side * lerp(CLOSE.a, CLOSE.la, lee), e: lerp(CLOSE.e, CLOSE.le, lee) };      // a: угол от кормы
    for (const k in to) { if (D.v[k] === undefined) { D[k] = to[k]; D.v[k] = 0; continue; } const n = Math.ceil(dt / .02), q = dt / n, w = 2; for (let i = 0; i < n; i++) { D.v[k] += (w * w * (to[k] - D[k]) - 2 * w * D.v[k]) * q; D[k] += D.v[k] * q; } }
    C.fov = lerp(46, 34, smooth(.6, 1.3, C.aspect)); const t = Math.tan(C.fov * RAD / 2), r = Math.max(1.12 / t, D.w / t / C.aspect) * D.k, a = D.a + D.y - this.orbPsi, e = clamp(D.e + D.p, .02, 1.3);
    const T = V[0].set(D.x, D.y0, D.z).applyMatrix4(b.g.matrixWorld), p = V[1].set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(r).add(T);
    p.y = Math.max(p.y, waveH(p.x, p.z, this.t) + .5, bed(p.x, p.z) + 1.2); C.position.copy(p); C.lookAt(T); C.near = .5; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
  }
  // Снаружи смотрим на яхту с кормы, а у «Звезды» так, чтобы кинотеатр был за яхтой.
  face() {
    const F = this.frameF; if (!F || !TV.near(F)) return .75; const p = F.xz(TVER.lon - 6 / TVER.kx, TVER.lat - 150 / TVER.ky), dx = this.sim.x - p[0], dz = this.sim.z - p[1]; return Math.hypot(dx, dz) < 480 ? Math.atan2(dx, dz) + this.sim.psi + .2 : .75;
  }
  input(c) {
    const P = new Map();
    const gap = () => {
      const [a, b] = P.values();
      return Math.max(16, Math.hypot(a.x - b.x, a.y - b.y));
    };
    c.addEventListener('pointerdown', e => {
      P.set(e.pointerId, { x: e.clientX, y: e.clientY, distance: 0 });
      c.setPointerCapture(e.pointerId);
      // После жеста двумя пальцами не нажимаем на предметы в каюте.
      if (P.size > 1) for (const point of P.values()) point.distance = Infinity;
    });
    c.addEventListener('pointermove', e => {
      const d = P.get(e.pointerId); if (!d) return;
      const before = P.size === 2 ? gap() : 0;
      const x = e.clientX - d.x, y = e.clientY - d.y;
      d.x = e.clientX; d.y = e.clientY; d.distance += Math.hypot(x, y);
      if (P.size > 1) { if (before) this.near(before / gap()); return; }
      if (this.eyes === 'helm') { this.look.ty = clamp(this.look.ty - x * .0042, -2.9, 2.9); this.look.tp = clamp(this.look.tp - y * .0036, DOWN, 1.35); } else if (this.eyes || this.view === 'cabin') this.onboard.drag(x, y); else if (this.close) { this.close.y -= x * .005; this.close.p = clamp(this.close.p + y * .004, -.4, 1); } else { this.orb.y -= x * .005; this.orb.p = clamp(this.orb.p + y * .004, .03, 1.2); }
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, e => {
      const d = P.get(e.pointerId); P.delete(e.pointerId);
      if (n === 'pointerup' && d && d.distance < 6 && this.view === 'cabin') this.onboard.hit(e.clientX, e.clientY);
    });
    addEventListener('blur', () => { P.clear(); this.keys = {}; });
    for (const n of ['keydown', 'keyup']) addEventListener(n, e => { if (this.view === 'cabin' || n === 'keyup') this.keys[e.code] = n === 'keydown'; });      // по каюте можно пройтись
    c.addEventListener('wheel', e => { e.preventDefault(); this.near(1 + e.deltaY * .001); }, { passive: false });
  }
  near(k) { if (this.eyes === 'helm') this.fov = clamp(this.fov * k, 24, 86); else if (this.eyes || this.view === 'cabin') this.onboard.zoom = clamp(this.onboard.zoom * k, 36, 90); else if (this.close) this.close.k = clamp(this.close.k * k, .5, 2.5); else this.orb.d = clamp(this.orb.d * k, 6, 70); }

  // ---------- погода и свет ----------
  weather(now) {
    const wx = now.wx, p = this.pos, sun = VOY.sun(Date.now(), p[1], p[0]), L = lightFor(sun, sun.az - this.frameW, wx); this.wx = wx; this.sunEl = sun.el;
    Object.assign(SKIES.live, L); this.sky.set('live'); const u = this.sky.u, moon = lerp(.055, 1, smooth(-7, 2, sun.el)); u.uSunCol.value.multiplyScalar(moon); u.uSunPow.value /= moon;   // облака ночью светит луна, а не солнце
    this.sun.color.setRGB(...L.sun); this.sun.intensity = L.power * .82; this.r.toneMappingExposure = L.exp; this.scene.environmentIntensity = lerp(1.25, .95, 1 - L.dark);
    const code = wx?.code ?? 0, fog = code === 45 || code === 48, wet = code >= 51, heavy = [65, 67, 75, 82, 86].includes(code); this.fogD = fog ? .0016 : heavy ? .00065 : wet ? .00036 : .00006;
    this.scene.fog.density = this.fogD; this.scene.fog.color.setRGB(L.hor[0] * .92, L.hor[1] * .92, L.hor[2] * .95); this.water.u.uFog.value = this.fogD * .9;
    this.dark = L.dark; this.lantern.intensity = 5.5 * L.dark; this.navs.visible = L.dark > .2; this.star.material.opacity = smooth(-6, -14, sun.el) * (1 - L.grey * .95); this.star.visible = this.star.material.opacity > .02;
    this.shore?.night(smooth(-1, -5, sun.el)); this.fallK = heavy ? 1 : [51, 61, 71, 77, 80, 85].includes(code) ? .35 : .65;
    this.dress(wx);
    Wind.target = Wind.base = clamp(wx ? wx.ws : 3, .3, 20); setSea(Wind.base * (now.river ? .58 : 1));   // на реке волне негде разогнаться
    const kn = Wind.base * KN; this.sim.reef = kn > 31 ? 2 : kn > 23 ? 1 : 0;
  }
  dress(wx) {
    const pick = outfitFor(wx, this.cold, this.wet);
    this.cold = pick.cold; this.wet = pick.wet; this.fall = pick.fall;
    // Пока модель едет, люди могли поменяться местами. Ищем их через cast и после загрузки.
    for (const name of ['crew', 'me']) {
      const who = this.boat.cast[name], want = pick[name];
      if (who.outfit === want) { who.loading = null; continue; } // прогноз вернулся к прежнему
      if (who.loading === want) continue;
      who.loading = want;
      const url = WARDROBE[want], pending = loadScript(url);
      this.dressed[name] = pending.then(async () => {
        while (this.boat.cast[name].loading === want && (this.swap.busy || this.dining.active)) await new Promise(r => setTimeout(r, 500));
        if (scripts[url] !== pending) return;
        const person = this.boat.cast[name];
        delete scripts[url];
        if (person.loading !== want) { self[want] = null; return; }
        person.loading = null;
        if (!self[want]) return;
        if (person.man) { person.g.remove(person.man.root); person.man.dispose(); person.man = null; }
        person.wear(want); person.outfit = want; this.water.mats = null;
        if (person === this.me) this.me.hid = null;
      }).catch(e => {
        const person = this.boat.cast[name];
        if (person.loading === want) person.loading = null;
        console.warn(e);
      });
    }
  }
  marks() {
    const g = this.navs = new THREE.Group(), dot = (c, x, y, z, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(s); m.position.set(x, y, z); g.add(m); };
    dot(0xff3020, -.32, 1.42, -3.55, .34); dot(0x20ff70, .32, 1.42, -3.55, .34); dot(0xffffff, 0, 1.45, 3.62, .32); dot(0xffc27a, 0, 2.35, 1.35, .42); g.visible = false; this.boat.g.add(g);
  }
  stars() {
    const r = rng(5), P = [], C = []; for (let i = 0; i < 1500; i++) { const a = r() * 6.283, y = .03 + .97 * r(), q = Math.sqrt(1 - y * y), b = .25 + .9 * r() ** 5; P.push(Math.cos(a) * q * 30000, y * 30000, Math.sin(a) * q * 30000); C.push(b * (.8 + .3 * r()), b * .92, b * (.85 + .3 * r())); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    this.star = new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); this.star.renderOrder = 950; this.star.layers.set(1); this.star.frustumCulled = false; this.scene.add(this.star);
  }
  flakes() {
    const N = this.fallN = RenderScale.mobile() ? 2600 : 5000, r = rng(3), P = new Float32Array(N * 6), A = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const p = [r(), r(), r()]; P.set(p, i * 6); P.set(p, i * 6 + 3); A[i * 2 + 1] = 1; }
    const mk = snow => { const g = new THREE.BufferGeometry(), M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.fallU || (this.fallU = { uT: { value: 0 }, uV: { value: new THREE.Vector3() }, uC: { value: new THREE.Color() }, uPx: { value: 1 } }), vertexShader: `attribute float aE;uniform float uT,uPx;uniform vec3 uV;varying float vA;void main(){vec3 v=uV${snow ? '+vec3(.5*sin(uT*.9+position.x*40.),0.,.5*cos(uT*.7+position.z*40.))' : ''};vec3 B=vec3(46.,26.,46.);vec3 p=mod(position*B+uV*uT-cameraPosition+B*.5,B)-B*.5;${snow ? '' : 'p-=normalize(uV)*aE*.55;'}vec4 q=viewMatrix*vec4(p+cameraPosition,1.);vA=smoothstep(23.,8.,length(p))*smoothstep(.4,2.,-q.z);gl_Position=projectionMatrix*q;gl_PointSize=uPx*clamp(.055/-q.z,.0012,.02);}`, fragmentShader: `uniform vec3 uC;varying float vA;void main(){${snow ? 'float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(uC,vA*smoothstep(.5,.15,d)*.9);' : 'gl_FragColor=vec4(uC,vA*.30);'}}` }); g.setAttribute('position', new THREE.BufferAttribute(snow ? P.filter((_, i) => i % 6 < 3) : P, 3)); if (!snow) g.setAttribute('aE', new THREE.BufferAttribute(A, 1)); const o = snow ? new THREE.Points(g, M) : new THREE.LineSegments(g, M); o.frustumCulled = false; o.visible = false; o.layers.set(1); o.renderOrder = 960; this.scene.add(o); return o; };
    this.snowP = mk(true); this.rainP = mk(false);
  }

  // ---------- место ----------
  // Точка яхты между двумя минутами расчёта.
  track3() {
    const V = this.voy, a = V.state, go = V.now(a), k = clamp((Date.now() - a.t) / 1e3, 0, 180), d = (go.course - go.base) * RAD, v = go.v; return { s: a.s + v * k * Math.cos(d), y: VOY.keep(V.route.room(a.s), a.y + v * k * Math.sin(d)), go };
  }
  // Возврат с карты или из фона. Пока яхта в пределах уже построенного
  // берега, достаточно перенести её в текущее место и обновить погоду.
  reuseShore(c) {
    if (!this.shore || !this.frameF) return false;
    const { wx, river } = c.go, { look } = this.shore;
    const open = !river, snowy = wx?.snow > .02, bare = wx?.temp < 6;
    if (look.open !== open || (look.snow > .02) !== snowy || (look.temp < 6) !== bare) return false;
    const p = this.voy.route.place(c.s, c.y), [x, z] = this.frameF.xz(...p);
    const wind = wx?.wd ?? (c.go.base + 140) % 360;
    if (Math.max(Math.abs(x), Math.abs(z)) > SIZE / 2 - 420 || Math.abs(VOY.wrap(wind - this.frameW)) > 14) return false;
    this.pos = p; this.sim.x = x; this.sim.z = z; this.heading(c); this.weather(c.go);
    this.snap = true; this.orbPsi = this.sim.psi; this.wxT = this.sinceHeading = 0;
    return true;
  }
  async enter() {                          // сел на борт: строим берег вокруг нынешнего места
    // Простые фигуры из игры на сайте не показываем: пока едут настоящие модели, держим заставку. Не доехали за минуту, палуба пока пустая.
    for (const p of [this.boat.crew, this.me]) if (!p.man) for (const o of p.g.children) if (o !== p.cig) o.visible = false;
    if (!this.mapBase) this.chart();
    const c = this.track3(), started = performance.now();
    if (!this.reuseShore(c)) {
      this.dress(c.go.wx);
      await Promise.race([document.fonts.load('700 40px Golos', 'ТверьAa'), new Promise(r => setTimeout(r, 4000))]).catch(() => 0);
      await this.rebuild(c, true);
    }
    // В паузе смена вахты и обед стоят. Если люди уже на борту,
    // даём им закончить движение после входа и только тогда переодеться.
    const missing = ['crew', 'me'].filter(name => !this.boat.cast[name].man);
    if (missing.length) {
      let timer;
      const limit = new Promise(r => { timer = setTimeout(r, Math.max(0, 6e4 - (performance.now() - started))); });
      await Promise.race([Promise.all(missing.map(name => this.dressed[name])), limit]);
      clearTimeout(timer);
    }
    if (!document.body.classList.contains('aboard')) return;
    this.paused = false; this.size(); this.last = 0; this.r.setAnimationLoop(n => this.frame(n));
  }
  leave() { this.paused = true; this.chat.step(); this.r.setAnimationLoop(null); this.hear(); this.ac?.suspend(); }
  async rebuild(c, first) {
    this.busy = true;
    try {
      const R = this.voy.route, p = R.place(c.s, c.y), wind = c.go.wx?.wd ?? (c.go.base + 140) % 360, F = new Frame(p[0], p[1], wind), line = []; for (let d = -SIZE * .72; d <= SIZE * .72; d += 25) { const q = c.s + d; if (q >= 0 && q <= R.length) line.push(F.xz(...R.point(q))); }
      const S = new Shore(F, line, { temp: c.go.wx?.temp ?? 10, snow: c.go.wx?.snow ?? 0, lat: p[1], open: !c.go.river }); S.swim = this.voy.trail(SIZE * .7).map(q => F.xz(...R.place(q[0], q[1]))); await S.build();
      const old = this.shore, was = this.frameF, sim = this.sim, veil = document.getElementById('veil'); if (!first) { veil.classList.add('on'); await new Promise(r => setTimeout(r, 320)); }
      if (old) { this.scene.remove(old.group); old.dispose(); }
      this.shore = S; this.land = S; this.scene.add(S.group); bedData.set(S.bed); this.water.chart(); this.water.mats = null;
      const turn = was ? (was.wind - F.wind) * RAD : 0; this.frameF = F; this.frameW = F.wind; this.pos = p;
      if (first) this.heading(c); else sim.psi = wrapPi(sim.psi + turn);
      const cur = this.track3(), q = F.xz(...R.place(cur.s, cur.y)); sim.x = q[0]; sim.z = q[1]; this.snap = true; this.orbPsi = sim.psi; if (first && !this.hold && this.view === 'orb') this.orb.y = this.face(); this.weather(cur.go); this.wxT = 0; this.sinceHeading = 0; if (!this.hold) veil.classList.remove('on');
    } finally { this.busy = false; }
  }
  heading(c) { const S = this.sim, h = (c.go.course - this.frameW) * RAD; S.reset(S.x, S.z, wrapPi(h)); S.u = c.go.v; S.boom = S.jibA = -Math.sign(wrapPi(-h)) * .5; if (c.go.mode === 'motor' || c.go.mode === 'lock') S.mainK = S.jibK = 0; }
  // Вкладка была в фоне: кадры стояли, а яхта шла. Не догоняем на глазах, а сразу показываем нынешнее место.
  // ready: пока он не готов, расчёт пути ещё не дошёл до нынешней минуты.
  async resume(ready) {
    if (this.hold || this.paused || !this.shore) return; this.hold = true; const v = document.getElementById('veil'); v.style.transition = 'none'; v.classList.add('on');
    try {
      await ready; for (let i = 0; this.busy && i < 100; i++) await new Promise(r => setTimeout(r, 100)); if (this.paused) return;
      const c = this.track3();
      if (!this.reuseShore(c)) await this.rebuild(c, true);
      if (this.dining.active) this.dining.reset(); for (let i = 0; i < 80; i++) { this.control(.05); this.advance(.05); } this.orbPsi = this.sim.psi; this.snap = true;
    } catch (e) { console.warn(e); } finally { this.last = 0; this.hold = false; v.style.transition = ''; v.classList.remove('on'); }
  }
  // Карта на столе в каюте: весь мир и наш путь.
  async chart() {
    const c = this.mapBase = document.createElement('canvas'), g = c.getContext('2d'), N = c.width = c.height = 640, R = this.voy.route; g.fillStyle = '#efdcae'; g.fillRect(0, 0, N, N);
    try { const t = await TILES.vector(0, 0, 0, ['water']); g.fillStyle = '#b9d3d6'; g.strokeStyle = '#6d5a35'; g.lineWidth = .8; for (const f of t.water || []) { g.beginPath(); for (const r of Array.isArray(f.g[0][0]) ? f.g : [f.g]) r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] * N, p[1] * N)); g.fill('evenodd'); g.stroke(); } } catch (e) { console.warn(e); }
    g.strokeStyle = '#b3261c'; g.lineWidth = 2.4; g.setLineDash([7, 5]); g.beginPath(); let last = null; for (let s = 0; s <= R.length; s += 2e4) { const p = R.point(s), x = TILES.lon2x(p[0], 0) * N, y = TILES.lat2y(p[1], 0) * N; last != null && Math.abs(x - last) < N / 2 ? g.lineTo(x, y) : g.moveTo(x, y); last = x; } g.stroke(); g.setLineDash([]);
    const q = R.point(this.voy.state.s); g.fillStyle = '#b3261c'; g.beginPath(); g.arc(TILES.lon2x(q[0], 0) * N, TILES.lat2y(q[1], 0) * N, 7, 0, 7); g.fill();
  }
  // ---------- ход ----------
  // Из каюты видно, как Сергей спускается и готовит: взгляд сам поворачивается к нему, пока гость не посмотрит в другую сторону.
  peek(dt) {
    const O = this.onboard, G = this.dining.galley, below = G.on && G.down > .12;
    // Лампа у трапа висит там, где стоит повар: пока он внизу, она отходит вперёд и вверх, иначе светит изнутри куртки и даёт блик под мышкой.
    const l = O.room?.lights[1]; if (l) { this.lampK = clamp((this.lampK || 0) + (below ? dt : -dt) * 1.5, 0, 1); l.position.set(0, lerp(1.06, 1.5, this.lampK), lerp(.62, .02, this.lampK)); }
    if (this.view !== 'cabin' || O.progress < 1 || O.leaving) { this.gaze = null; return; }
    if (this.gaze == null) { if (!below) return; this.gaze = { turn: O.turn, from: O.turn }; } const Z = this.gaze; if (Math.abs(O.turn - Z.turn) > .01) Z.own = true;
    const sit = O.seated > .5 ? (O.bench || 1) * 1.49 : 0, c = this.boat.crew.g.position, to = below ? Math.atan2(O.eye.x - c.x, O.eye.z - c.z) - sit : Z.from, d = wrapPi(to - O.turn);
    if (!Z.own) { O.turn += clamp(d * dt * 2.2, -dt * 1.3, dt * 1.3); if (below && !O.seat) { O.walk.z += clamp(-.13 - O.walk.z, -dt * .4, 0); O.walk.x += clamp(-O.walk.x, -dt * .4, dt * .4); } } Z.turn = O.turn; if (!below && !G.on && (Z.own || Math.abs(d) < .03)) this.gaze = null;
  }
  control(dt) {
    const S = this.sim, c = this.cur = this.track3(), go = c.go; this.lockPsi = wrapPi((go.course - this.frameW) * RAD);
    S.helmCmd = clamp(wrapPi(this.lockPsi - S.psi) * 1.2 - S.r * 2.4, -.42, .42); this.day.tick(!this.t0 || this.hold); this.t0 = 1; this.swap.step(dt); this.boat.crew.sheets(this, dt, [0, 0]); const busy = this.swap.busy;
    const motor = go.mode === 'motor' || go.mode === 'lock'; S.approach = clamp((S.approach || 0) + (motor ? dt : -dt) / 7, 0, 1); S.jibSet = 1;
    const table = this.day.table(dt); this.dining.step(dt, this.day.asleep ? 'night' : this.day.hour() < 11 ? 'morning' : this.day.hour() < 18 ? 'day' : 'sunset', !busy && this.helm === this.swap.at);
    if (table) { if (!this.me.act && !busy) this.me.sit = true; this.rest = 45; }
    this.peek(dt);
    // раз в несколько минут присаживается к столику, потом возвращается к штурвалу
    this.rest = (this.rest ?? 70) - dt; if (this.rest < 0 && !busy && !this.dining.active && !this.day.asleep && !this.me.act && this.eyes !== 'helm') { this.me.sit = !this.me.sit && go.mode !== 'tack'; this.rest = this.me.sit ? 150 : 110; if (this.me.sit && !this.me.has) setTimeout(() => { if (!this.swap.busy && !this.me.has) this.me.put(); }, 9000); } if (this.eyes === 'helm' && !table && !busy && !this.me.act) this.me.sit = false;
    if (!busy && (this.me.sit || this.day.asleep || this.swap.at === 'crew') && this.me.has && !this.me.act && Math.random() < dt / 24) this.me.drink();
  }
  advance(dt) {
    const S = this.sim, c = this.cur, q = this.frameF.xz(...this.voy.route.place(c.s, c.y)); this.main.run(dt); this.jibR.run(dt); S.waves(this.t);
    const n = Math.max(1, Math.ceil(dt * 120)), x0 = S.x, z0 = S.z; for (let i = 0; i < n; i++) { S.step(dt / n, this.t + dt * i / n); S.aground = false; } this.t += dt;
    // Место и скорость задаёт расчёт пути, игра даёт крен, качку и работу парусов.
    S.u += (c.go.v * Math.max(.2, Math.cos(wrapPi(this.lockPsi - S.psi))) - S.u) * Math.min(1, dt * .8); S.v *= .9; const px = x0 + Math.sin(S.psi) * S.u * dt, pz = z0 - Math.cos(S.psi) * S.u * dt, k = 1 - Math.exp(-dt * .35); S.x = lerp(px, q[0], k); S.z = lerp(pz, q[1], k); if (Math.hypot(S.x - q[0], S.z - q[1]) > 60) { S.x = q[0]; S.z = q[1]; }
    this.pos = this.frameF.ll(S.x, S.z);
    this.histT -= dt; if (this.histT < 0) { this.histT = .4; this.hist.push(S.depth); if (this.hist.length > 120) this.hist.shift(); this.log.push(S.u * KN); if (this.log.length > 150) this.log.shift(); this.boat.drawScreens(S, this.hist, this.log); }
    this.wxT = (this.wxT || 0) + dt; if (this.wxT > 20) { this.wxT = 0; this.weather(c.go); }
    const turned = c.go.wx ? Math.abs(VOY.wrap(c.go.wx.wd - this.frameW)) > 14 : false; if (!this.busy && (Math.max(Math.abs(S.x), Math.abs(S.z)) > SIZE / 2 - 420 || turned)) this.rebuild(c).catch(e => { console.warn(e); this.busy = true; setTimeout(() => { this.busy = false; }, 30000); });
  }
  camera(dt) {
    this.day.after(dt); super.camera(dt); const C = this.cam; if (this.view === 'cabin') { if (this.day.asleep) this.boat.crew.g.visible = true; return; }
    if (this.close) return this.cockpit(dt);
    // Ближняя граница кадра: чем она дальше, тем точнее глубина вдали. При 9 см дома за километр мерцали.
    if (this.view === 'orb') C.near = 1.2;
    else if (this.eyes) {
      const crew = this.eyes === 'sheets', actor = crew ? this.boat.crew : this.me;
      const close = actor.act || actor.tug.on || (crew && this.dining.galley.on)
        ? 1 : smooth(0, .18, actor.near || 0);
      C.near = lerp(.14, C.near, close);
    }
    C.updateProjectionMatrix();
    if (this.eyes === 'helm' && this.me.teeth) this.me.cig.visible = false;      // сигарета в зубах: себе под нос не смотрим
    if (this.view !== 'orb') return;
    const g = bed(C.position.x, C.position.z) + 1.6; if (g > C.position.y) { C.position.y = g; C.lookAt(this.sim.x, this.sim.y + 2.7, this.sim.z); C.updateMatrixWorld(true); }
  }
  render(dt) {
    const p = this.cam.position, u = this.fallU, sn = this.fall === 'snow'; this.star.position.copy(p); this.snowP.visible = sn; this.rainP.visible = this.fall === 'rain'; const w = windAt(this.sim.x, this.sim.z, this.t); u.uT.value = this.t; u.uV.value.set(w.x * .75, sn ? -1.5 : -8.5, w.z * .75); const l = SKIES.live.hor, b = sn ? 1.5 : 1; u.uC.value.setRGB(l[0] * b + .05 * this.dark, l[1] * b + .05 * this.dark, l[2] * b + .06 * this.dark); u.uPx.value = this.r.domElement.height;
    const n = Math.round(this.fallN * (this.fallK || 0)); this.snowP.geometry.setDrawRange(0, n); this.rainP.geometry.setDrawRange(0, n * 2);
    this.shore.look3?.(p); this.nature.step(dt); super.render(dt); this.chat.step();
  }
  frame(now) {
    if (this.paused || this.hold || !this.shore) return; if (this.last && now - this.last > 8000) return this.onlag?.(); const raw = this.last ? (now - this.last) / 1000 : .016; this.last = now; const dt = Math.min(raw, .05); if (this.fit) { this.fit = false; this.size(); }
    this.control(dt); this.advance(dt); this.render(dt); this.hear();
    if (!document.hidden) { const q = this.quality.sample(this.q, raw); if (q !== this.q) { this.q = q; this.fit = true; } }
  }
}
// Модели людей и голоса грузятся отдельно, чтобы вид открылся быстрее.
const scripts = {};
function loadScript(u) { return scripts[u] || (scripts[u] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = u + version; s.onload = ok; s.onerror = () => { delete scripts[u]; no(new Error(u)); }; document.head.append(s); })); }

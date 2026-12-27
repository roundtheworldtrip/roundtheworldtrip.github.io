// Сборка: рендер, камера, управление, приборы, звук, цикл игры.
'use strict';
const LOOK = -.22, FOV = 76, BACK = .20, NEAR = { f: .06, d: .02 }, DOWN = -.85, SIP = { f: [.084, .040, -.010], y: [-.02, -.020, 0] };   // взгляд рулевого: чуть вниз, широкий, камера почти в глазах; SIP: где камера, когда затягивается, подносит бокал и пьёт, чтобы бокал и сигарета были у самого лица
const $ = i => document.getElementById(i), ru = (v, d) => v.toFixed(d).replace('.', ',');
const touch = () => matchMedia('(pointer:coarse)').matches;       // на телефоне клавиш нет, подсказки говорят о кнопках
class Game {
  constructor() {
    const cv = $('c'), r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, .09, 14000); Man.eye = this.cam.position; this.cam.layers.enable(1);
    this.sky = new Sky(r, this.scene); this.sim = new BoatSim(); this.sim.reset(0, 0, 66 * RAD);
    this.sim.sheet = .92; this.sim.jib = .92; this.sim.boom = this.sim.jibA = 1.1;
    this.sun = new THREE.DirectionalLight(0xffffff, 4); this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(RenderScale.mobile() ? 1024 : 2048);
    const s = this.sun.shadow.camera; s.left = s.bottom = -7; s.right = s.top = 7; s.near = 1; s.far = 60; this.sun.shadow.normalBias = .02; this.sun.shadow.bias = -.0004; this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.FogExp2(0xffffff, .00042);
    this.boat = new BoatModel(this.scene); this.islands = new Land(new THREE.Group()); this.land = this.islands;
    this.scene.add(this.land.scene); this.water = new Water(r, this.scene, this.sky); this.spray = new Spray(this.scene);
    this.comp = new THREE.EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: RenderScale.mobile() ? 2 : 4 }));
    this.comp.addPass(new THREE.RenderPass(this.scene, this.cam));
    if (!RenderScale.mobile()) {
      this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), .26, .55, 2.4);
      this.comp.addPass(this.bloom);
    }
    this.comp.addPass(new THREE.OutputPass());
    this.t = 40; this.last = 0; this.keys = {}; this.look = { y: 0, p: LOOK, ty: 0, tp: LOOK }; this.auto = false; this.fly = { p: new THREE.Vector3(), v: new THREE.Vector3(), y: 0, q: 0, ty: 0, tq: 0 }; this.me = this.boat.me; this.talk = new Talk(this); this.orb = { y: 2.5, p: .16, d: 13 }; this.view = 'menu'; this.side = -1; this.looked = 0; this.fov = FOV; this.hist = []; this.log = []; this.main = new Line(this, 1, [0x2a62b8, '#2d62ad']); this.jibR = new Line(this, -1, [0xc0342c, '#b8322c']); this.histT = 0; this.track = [];
    this.les = 0; this.done = false; this.hold = 0; this.windK = 2; this.q = RenderScale.start(); this.quality = new RenderScale(RenderScale.limit()); this.paused = false; this.sound = true;
    this.helm = 'me'; this.dining = new Dining(this.boat); this.dining.say = s => this.say(s); this.dining.inWay = () => this.onboard.inWay(this.dining.galley.dt); this.swap = new Swap(this); this.sipT = 14;
    this.onboard = new Onboard(this);
    this.setSky('morning'); this.setWind(2); this.input(); this.mapBase = this.drawBase(); this.size(); addEventListener('resize', () => this.size());
    this.showLesson(); this.eye = new THREE.Vector3(); this.cq = new THREE.Quaternion();
    this.open();
  }
  // Чьими глазами смотрим: 'helm' у штурвала, 'sheets' на шкотах. Люди меняются местами, а вид остаётся за человеком.
  get eyes() { const me = this.swap.at === 'me'; return this.view === 'fp' ? me ? 'helm' : 'sheets' : this.view === 'crew' ? me ? 'sheets' : 'helm' : null; }
  get steady() { return this.eyes === 'helm' && !this.me.out; }      // камера рулевого; когда он сам ушёл к лебёдке, смотрим как со шкотов
  get sails() { return this.swap.at === 'crew'; }      // игрок на шкотах, Сергей за штурвалом
  size() { this.redraw = true; const w = innerWidth, h = innerHeight;
    this.quality.max = RenderScale.limit();
    this.q = Math.min(this.q, this.quality.max);
    this.r.setPixelRatio(this.q); this.r.setSize(w, h, false); this.comp.setPixelRatio(this.q); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const b = this.r.getDrawingBufferSize(new THREE.Vector2()); this.water.u.uRes.value.copy(b); this.water.refl.setSize(Math.max(2, b.x >> 1), Math.max(2, b.y >> 1)); }
  setSky(k) { this.sky.set(k); const p = this.sky.p; this.sun.color.setRGB(...p.sun); this.sun.intensity = p.power * .82; this.r.toneMappingExposure = p.exp; this.scene.fog.color.setRGB(p.hor[0] * .92, p.hor[1] * .92, p.hor[2] * .95); this.scene.environmentIntensity = .95; this.label('bSky', p.name, k); this.land.evening(k === 'sunset' ? 1.5 : 0, this.r, this.sky.u.uSunDir.value); }
  reef(n) {
    this.sim.reef = n;
    this.label('bReef', 'Рифы: ' + ['нет', 'один', 'два'][n], n);
  }
  setWind(k) {
    if (this.passage && !this.passage.manualReef) this.reef(Math.max(0, k - 3));
    this.windK = k; Wind.target = [0, 7, 11, 17, 26, 36][k] / KN; this.label('bWind', 'Ветер ' + ['', 'слабый', 'средний', 'свежий', 'штормовой', 'экстремальный'][k], k); $('bWind').querySelectorAll('.lv path').forEach((e, i) => e.classList.toggle('y', i < k)); }
  label(id, t, s) { const b = $(id); b.lastElementChild.textContent = t; b.setAttribute('aria-label', t); if (s != null) b.dataset.s = s; }   // подпись всплывает у кнопки, s: состояние для рисунка
  tell(id) { this.say($(id).lastElementChild.textContent); }
  setView(v) {
    const was = this.view;
    if (v === was) return;
    this.scenic = false; this.snap = true; this.lift = 0;
    this.releaseInput();
    if (v === 'orb') { this.orb.y = 0; this.orbPsi = this.sim.psi; }
    this.onboard.mode(v, was);
    this.view = v;
    for (const [id, k] of [['vOrb', 'orb'], ['vFp', 'fp'], ['vCrew','crew'], ['vFree', 'free'], ['vCabin','cabin']]) {
      $(id).classList.toggle('on', v === k);
      $(id).setAttribute('aria-pressed', v === k);
    }
    $('hud').classList.toggle('fly', v === 'free' || v === 'cabin');
    $('hud').classList.toggle('cabin', v === 'cabin');
    if (v === 'free' && was !== 'free') { if (!this.flown) this.flyHome(); this.flown = true; if (this.lockPsi == null) this.setLock(true); this.say(matchMedia('(pointer:coarse)').matches ? 'Кнопки внизу двигают камеру, палец поворачивает. Лодка держит курс' : 'W вперёд, S назад, A и D вбок, E выше, Q ниже, Shift быстрее. Мышь поворачивает'); } else if (was === 'free') $('say').classList.remove('on');
  }
  flyHome() { this.snap = true; const f = this.fly, s = Math.sign(this.side) || 1; f.p.set(s * 2.3, 2.45, 4.1); f.v.set(0, 0, 0); f.y = f.ty = Math.atan2(f.p.x, f.p.z - 1.9); f.q = f.tq = -.42; }   // с наветренной кормы: видны оба, парус не мешает
  rel(o) { return wrapPi(Math.atan2(o.x - this.sim.x, -(o.z - this.sim.z)) - this.sim.psi); }
  area(useCorsica) {
    if (this.view !== 'menu' || corsica === useCorsica) return;
    if (!this.greekBed) this.greekBed = bedData.slice();
    if (useCorsica && !this.frenchBed) this.frenchBed = bonBed();
    corsica = useCorsica;
    Wind.shift = corsica ? .28 : 0;
    bedData.set(corsica ? this.frenchBed : this.greekBed);
    this.water.chart();
    if (corsica && !this.bon) this.bon = new Bonifacio(new THREE.Group());
    this.scene.remove(this.land.scene);
    this.land = corsica ? this.bon : this.islands;
    this.scene.add(this.land.scene);
    this.setSky(this.sky.key);
    this.t = 40; this.menuStart();
    this.mapBase = this.drawBase();
    $('santorini').setAttribute('aria-pressed', String(!corsica));
    $('bonifacio').setAttribute('aria-pressed', String(corsica));
    $('quay').hidden = !corsica;
    $('region').textContent = corsica ? 'Юг Корсики' : 'Эгейское море';
    $('intro').textContent = corsica ? 'В порт под парусами. Напрямую или вдоль белых скал.' : 'Берите штурвал. Сергей настроит паруса.';
    $('go').textContent = corsica ? 'Войти в бухту' : 'Выйти в море';
    $('learn').textContent = corsica ? 'Вдоль скал' : 'Обучение';
  }
  // Сначала лодка и вода, потом люди, потом еда и голоса. Простые фигуры из расчёта не показываем: пока едут модели, палуба пустая.
  async open() {
    const cast = this.boat.cast, late = [...document.querySelectorAll('script[type="late"]')], people = late.filter(e => e.dataset.who), rest = late.filter(e => !e.dataset.who), src = e => e.getAttribute('src').split('?')[0];
    for (const p of [cast.crew, cast.me]) for (const o of p.g.children) if (o !== p.cig && o !== p.man?.root) o.visible = false;
    const come = (who, id) => Load.person(this, () => cast[who], id).catch(console.warn);
    const crew = Promise.all(people.map(e => Load.file(src(e)).then(async () => { while (this.swap.busy) await new Promise(f => setTimeout(f, 300)); return come(e.dataset.who, e.dataset.id); }).catch(console.warn)));
    crew.then(async () => { for (const e of rest) await Load.file(src(e)).catch(console.warn); });
    if (!people.length) for (const [who, id] of [['crew', 'SAILOR'], ['me', 'PLAYER']]) if (self[id]) come(who, id);   // сборка одним файлом
    this.boat.g.updateMatrixWorld(true); await Load.warm(this, this.scene, 'scene').catch(console.warn);
    await Load.near(crew, people.map(src));
    let first = true; this.r.setAnimationLoop(n => { this.frame(n); if (first) { first = false; document.body.classList.add('afloat'); Load.small(); } });
    await crew; Load.end();
  }
  menuStart() {
    const p = corsica ? BON.preview : { x: 0, z: 0, psi: 66 * RAD };
    this.sim.reset(p.x, p.z, p.psi);
    this.track = [];
  }
  frameView(value) {
    this.framed = value;
    $('hud').classList.toggle('framed',value);
    $('bFrame').setAttribute('aria-pressed',String(value));
    if (value) {
      this.releaseInput();
      $('map').hidden = true;
    }
  }
  input() {
    const c = $('c'), P = new Map(), rope = e => { if (!this.framed && this.view === 'fp' && !this.paused && !this.swap.busy) for (const l of [this.main, this.jibR]) { const w = l.hit(e.clientX, e.clientY); if (w) return { l, w }; } return null; };
    const gap = () => {
      const [a, b] = P.values();
      return Math.max(16, Math.hypot(a.x - b.x, a.y - b.y));
    };
    c.addEventListener('pointerdown', e => {
      const r = P.size ? null : rope(e);
      if (r && this.sails) { this.setAuto(false); this.pull = { i: r.l === this.main ? 0 : 1, dir: r.w === 'lever' ? 1 : -1 }; }
      else if (r) { this.setAuto(false); if (r.w === 'lever') r.l.toggle(); else r.l.grab(r.w); }
      P.set(e.pointerId, { x: e.clientX, y: e.clientY, r, distance: 0 });
      c.setPointerCapture(e.pointerId);
      c.classList.add('held');
      if (P.size > 1) for (const point of P.values()) {
        // При масштабировании отпускаем шкот и подавляем нажатия после жеста.
        if (point.r) { point.r.l.release(); this.pull = point.r = null; }
        point.distance = Infinity;
      }
    });
    c.addEventListener('pointermove', e => {
      const d = P.get(e.pointerId);
      if (!d) { c.classList.toggle('rope', !!rope(e)); return; }
      const before = P.size === 2 ? gap() : 0;
      const x = e.clientX - d.x, y = e.clientY - d.y;
      d.distance += Math.hypot(x, y); d.x = e.clientX; d.y = e.clientY;
      if (P.size > 1) {
        if (!before) return;
        const k = before / gap();
        if (this.steady) this.fov = clamp(this.fov * k, 24, 86);
        else if (this.eyes || this.view === 'cabin') this.onboard.zoom = clamp(this.onboard.zoom * k, 36, 90);
        else if (this.view === 'free') this.fly.v.add(this.flyDir(0, 0, clamp(1 - k, -.12, .12) * 3));
        else { this.scenic = false; this.orb.d = clamp(this.orb.d * k, 6, 60); }
        return;
      }
      if (d.r) { if (d.r.w !== 'lever' && !this.sails) d.r.l.drag(x, y, e.clientX, e.clientY); return; } this.looked += (Math.abs(x) + Math.abs(y)) * .004; if (this.steady) { this.look.ty = clamp(this.look.ty - x * .0042, -2.9, 2.9); this.look.tp = clamp(this.look.tp - y * .0036, lerp(DOWN, -.45, smooth(.5, 1.1, Math.abs(this.look.ty))), 1.35); } else if (this.eyes || this.view === 'cabin') this.onboard.drag(x, y); else if (this.view === 'free') { this.fly.ty -= x * .0042; this.fly.tq = clamp(this.fly.tq - y * .0036, -1.5, 1.5); } else { if (x || y) this.scenic = false; this.orb.y -= x * .005; this.orb.p = clamp(this.orb.p + y * .004, .03, 1.2); } });
    const up = e => { const d = P.get(e.pointerId); if (d && d.r) { d.r.l.release(); this.pull = null; }
      if (this.framed && e.type==='pointerup' && d && d.distance<6) this.frameView(false);
      else if (e.type === 'pointerup' && d && !d.r && d.distance < 6) this.onboard.hit(e.clientX, e.clientY);
      P.delete(e.pointerId); c.classList.toggle('held', P.size > 0);
    };
    for (const b of document.querySelectorAll('#pads button,#flypad button')) { const k = b.dataset.k; b.addEventListener('pointerdown', e => { this.keys[k] = 1; b.setPointerCapture(e.pointerId); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { this.keys[k] = 0; }); }
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, up);
    c.addEventListener('wheel', e => { e.preventDefault(); if (this.steady) this.fov = clamp(this.fov + e.deltaY * .03, 24, 86); else if (this.eyes || this.view === 'cabin') this.onboard.zoom = clamp(this.onboard.zoom + e.deltaY * .035, 36, 90); else if (this.view === 'free') this.fly.v.add(this.flyDir(0, 0, -clamp(e.deltaY, -120, 120) * .03)); else { this.scenic = false; this.orb.d = clamp(this.orb.d * (1 + e.deltaY * .001), 6, 60); } }, { passive: false });
    const map = { KeyU: 'vCrew', KeyJ: 'vCabin', KeyO: 'bFrame', KeyY: 'bCall', KeyL: 'bLock', KeyM: 'bMap', KeyT: 'bSky', KeyR: 'bReef', KeyN: 'bSnd', KeyH: 'bHelp', KeyG: 'bJib', KeyB: 'bWine', KeyF: 'bSmoke', KeyX: 'bSit', KeyZ: 'bSwap', KeyK: 'bAuto', KeyI: 'bHide' };
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (this.paused) {
      if (!e.repeat && (['KeyP', 'Escape', 'KeyH'].includes(e.code) || ['Enter', 'Space'].includes(e.code) && document.activeElement.tagName !== 'SUMMARY')) { e.preventDefault(); this.pause(false); }
      return;
    }
    if (this.view === 'menu') { if (e.code === 'Enter' && document.activeElement === document.body) this.begin(); return; }
    if (this.view === 'cabin') {
      if (['KeyX','Escape','KeyJ','KeyV'].includes(e.code)) {
        e.preventDefault();
        if (!e.repeat) e.code === 'KeyX' ? this.onboard.sit() : this.onboard.hatch();
        return;
      }
      if (['KeyL','KeyB','KeyF','KeyZ','KeyK','KeyG','KeyR','KeyI','KeyY'].includes(e.code)) return;
    }
    if (this.framed && (['KeyM','KeyY','KeyI','KeyL','Tab'].includes(e.code) ||
        this.view!=='free' && this.view!=='cabin' && /^(Key[ADWSQE]|Arrow)/.test(e.code))) this.frameView(false);
    if (/^Arrow|Space/.test(e.code)) e.preventDefault(); if (!e.repeat) { if (this.view !== 'free' && this.view !== 'cabin' && /^(Key[AD]|Arrow(Left|Right))$/.test(e.code)) this.setSit(false); if (e.code === 'KeyV') this.setView({ fp: 'crew', crew: 'orb', orb: 'free', free: 'fp' }[this.view]); if (map[e.code]) $(map[e.code]).click(); if (e.code === 'KeyP' || e.code === 'Escape') this.pause(true); if (/^Digit[1-5]$/.test(e.code)) this.setWind(+e.code[5]); if (e.code === 'KeyC' || (e.code === 'Space' && this.view === 'fp')) { this.look.ty = 0; this.look.tp = LOOK; this.fov = FOV; if (this.view === 'free') this.flyHome(); else if (this.eyes === 'sheets' || this.view === 'cabin') this.onboard.reset(); this.scenic = false; this.orb.y = 0; } if (e.code === 'Enter' && this.done && document.activeElement !== $('next')) this.nextLesson(1); } this.keys[e.code] = 1; });
    addEventListener('keyup', e => { this.keys[e.code] = 0; }); this.releaseInput = () => {
      this.keys = {}; this.rudDrag = this.pull = null;
      this.main.release(); this.jibR.release(); P.clear(); c.classList.remove('held');
    };
    addEventListener('blur', this.releaseInput);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.view !== 'menu') this.pause(true);
    });
    const sl = (id, f, end) => { const el = $(id); let on = false; const go = e => { if (this.paused) return; const b = el.getBoundingClientRect(); f(clamp((e.clientX - b.left) / b.width, 0, 1)); }; el.addEventListener('pointerdown', e => { on = true; el.setPointerCapture(e.pointerId); go(e); }); el.addEventListener('pointermove', e => { if (on) go(e); }); const u = () => { if (on) { on = false; end && end(); } }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('lostpointercapture', u); addEventListener('blur', u); };
    sl('sRud', v => { this.rudDrag = (v - .5) * 1.2; }, () => { this.rudDrag = null; });
    const on = (id, f) => { $(id).onclick = () => { f(); $(id).blur(); }; };
    on('bFrame', () => this.frameView(!this.framed));
    on('vCrew', () => { this.setView('crew'); this.tell('vCrew'); });
    on('vCabin', () => this.onboard.hatch());
    on('returnDeck', () => this.onboard.hatch());
    on('sofa', () => this.onboard.sit());
    on('vOrb', () => { this.setView('orb'); this.tell('vOrb'); }); on('vFp', () => { this.setView('fp'); this.tell('vFp'); }); on('vFree', () => this.setView('free')); on('bMap', () => { $('map').hidden = !$('map').hidden; if (!$('map').hidden) this.drawMap(); }); on('bSky', () => { const k = Object.keys(SKIES); this.setSky(k[(k.indexOf(this.sky.key) + 1) % 3]); this.tell('bSky'); }); on('bWind', () => { this.setWind(this.windK % 5 + 1); this.tell('bWind'); });
    on('bLock', () => { this.setLock(this.lockPsi == null); this.say(this.sails ? 'Сергей держит этот курс' : this.lockPsi == null ? 'Руль у вас' : $('bLock').lastElementChild.textContent); }); on('bReef', () => { if (this.passage) this.passage.manualReef = true; this.reef((this.sim.reef + 1) % 3); this.tell('bReef'); }); on('bSnd', () => { this.sound = !this.sound; this.label('bSnd', this.sound ? 'Звук включён' : 'Звук выключен', +this.sound); this.tell('bSnd'); }); on('bHelp', () => this.pause(true)); on('bJib', () => { this.sim.jibSet = this.sim.jibSet ? 0 : 1; this.jibText(); this.tell('bJib'); });
    on('bHide', () => this.setTask(!this.hideTask)); on('bShow', () => this.setTask(false)); on('skip', () => this.done && LESSONS[this.les].race ? this.showLesson() : this.nextLesson(1)); on('next', () => this.nextLesson(1)); on('prev', () => this.nextLesson(-1)); on('ask', () => { $('see').hidden = false; $('see').textContent = this.signs(); }); on('free', () => { this.releaseInput(); this.sim.unstick(); this.shut(); this.setLock(false); this.resetWatch();
      this.hist.length = this.log.length = this.track.length = 0; this.histT = 0;
      this.look.ty = 0; this.snap = true; this.pz = null; $('warn').hidden = true; }); on('go', () => this.begin());
    on('learn', () => this.begin(!corsica, 'coast'));
    on('quay', () => this.begin(false, 'quay'));
    on('santorini', () => this.area(false)); on('bonifacio', () => this.area(true));
    on('bCall', () => { if (!$('bCall').hidden && !this.paused) this.onWatch(0, true); });
    if (touch()) $('frameTip').textContent = 'Коснитесь экрана, чтобы вернуть приборы';
    const more = v => { $('more').hidden = !v; $('bMore').setAttribute('aria-expanded', v); $('bMore').classList.toggle('open', v); };
    on('bMore', () => more($('more').hidden)); addEventListener('pointerdown', e => { if (!e.target.closest?.('#extra')) more(false); });
    on('bAuto', () => { this.setAuto(!this.auto); this.say(this.sails ? this.auto ? 'Паруса настраиваются сами' : this.ropes() : this.auto ? 'Сергей сам следит за парусами' : touch() ? 'Сергей ждёт команд: кнопки шкотов внизу' : 'Сергей ждёт команд: W и S грот, Q и E стаксель'); }); on('bSmoke', () => { const m = this.boat.cast.me; m.smokes = !m.smokes; m.sc = m.idle = 0; });
    on('bSwap', () => this.trade());
    on('bSit', () => this.setSit(!this.me.sit)); on('bWine', () => { const m = this.me; if (this.boat.cleared && (this.sails || m.sit)) return this.say('Сергей сейчас принесёт снизу'); if (this.sails) { if (this.dry) { if (this.dining.fetch('me')) this.say('Вы идёте вниз за ' + (this.dining.galley.drink(this.sky.key) === 'tea' ? 'чаем' : 'вином')); } else if (!this.boat.crew.ask) this.boat.crew.ask = 'sip'; return; } if (!m.has) { m.put(); this.say((m.sit ? 'Бокал на столе' : 'Бокал у штурвала') + (this.boat.crew.hold ? '. Сильно кренит, Сергей нальёт, когда станет спокойнее' : ', Сергей сейчас нальёт')); } else m.drink(); });
  }
  pause(v) {
    if (v && this.framed) this.frameView(false);
    this.paused = v; this.releaseInput(); this.last = 0;
    $('start').classList.toggle('off', !v); $('hud').inert = v; $('start').inert = !v;
    for (const id of ['santorini', 'bonifacio']) { $(id).disabled = true; $(id).hidden = $(id).getAttribute('aria-pressed') !== 'true'; }
    $('go').textContent = 'Продолжить'; $('learn').hidden = $('quay').hidden = true;
    if (v) {
      this.talk.mute(.06); this.hear();
      $('intro').textContent = 'Пауза · ' + (corsica ? 'Бонифачо' : LESSONS[this.les].t);
      $('controls').open = true; $('start').scrollTop = 0;
    }
    else if (this.ac?.state === 'suspended') this.ac.resume().catch(() => {});
  }
  resetWatch() {
    this.watch = this.boat.crew.watch = new Watch(); this.lookout = new Lookout(); this.turnTo = this.duty = null;
    this.talk.pending = false; this.shift('me');
    if (this.talk.calling) this.talk.end();
    this.spray.pb = this.sim.bowRel; this.spray.wet = 0;
    $('reply').hidden = true;
  }
  onWatch(dt, ask = false) {
    const w = this.watch, free = this.les === LESSONS.length - 1;
    if (ask && w.active && w.age < .7) return;
    w.minded = this.lookout.on; w.mate = this.sails;
    let call = w.step(this.sim, dt, free, ask, this.auto);
    if (this.duty) {
      call = w.speak('helm', this.sails ? { back: 'Обошли. Возвращаюсь на прежний курс.', edge: 'Дальше открытое море. Поворачиваю.', shoal: 'Впереди мель. Обхожу, подбери шкоты.' }[this.duty] : this.duty === 'back' ? 'Обошли. Возвращаю прежний курс.' : this.duty === 'edge' ? 'Дальше открытое море. Сиди, я поверну.' : 'Впереди мель. Сиди, я обойду.', 'sea', this.duty === 'shoal');
      this.duty = null;
    }
    if (!call && corsica && !w.active && !w.shallow && !this.sim.aground) {
      const {x,z} = this.sim;
      const place = z > 238 && x > 313 && x < 446 ? ['stack', 'Грен-де-Сабль. Волны отделили эту скалу от берега.'] :
        z > 197 && x > -166 && x < -29 ? ['falaise', 'Над обрывом Верхний город. Видишь лестницу прямо в скале?'] :
        x > 298 && z < 0 ? ['port', 'Мы в марине. Справа набережная, выше на скале цитадель.'] :
        x > -540 && x < -220 && z < 60 ? ['mouth', 'Мадонетта слева. Идём между красными и зелёными буями.'] : null;
      if (place && !this.sights.has(place[0])) { this.sights.add(place[0]); call = w.speak(place[0], place[1], 'sea'); }
    }
    if (!call && !corsica && free && !this.met && !w.active && !w.shallow && !this.sim.aground && Math.hypot(this.sim.x + 275, this.sim.z - 205) < 270) {
      this.met = true;
      call = w.speak('island', 'Вот он, Санторини. Город стоит на краю старого вулкана.', 'sea');
    }
    const el = $('reply');
    if (!w.active) { if (!el.hidden) el.hidden = true; return; }
    if (!call) return;
    this.talk.call(); el.hidden = false; el.classList.toggle('urgent', call.urgent);
    el.lastElementChild.textContent = call.line;
  }
  say(s) { const e = $('say'); e.textContent = s; e.classList.add('on'); clearTimeout(this.sayT); this.sayT = setTimeout(() => e.classList.remove('on'), 3600); }
  get dry() { return this.dining.galley.stock < .3; }      // бутылка почти пустая: на шкотах игрок может сходить за новой
  setAuto(v) { this.auto = v; }
  ropes() { return touch() ? 'Вы на шкотах: кнопки внизу. Руль подскажет Сергею курс' : 'Вы на шкотах: W и S грот, Q и E стаксель. A и D подскажут Сергею курс'; }
  trade() {                               // поменяться местами с Сергеем
    if (this.swap.busy || this.view === 'cabin' || this.les !== LESSONS.length - 1) return;
    if (this.lockPsi == null) this.setLock(true);
    this.helm = this.sails ? 'me' : 'crew'; this.say(this.sails ? 'Вы идёте к штурвалу' : 'Сергей берёт штурвал');
  }
  shift(who) { this.swap.now(who); this.boat.crew.manual = this.sails; this.lessonText(); }      // без перехода
  // Люди обменялись местами на скамьях. Камера остаётся у глаз того же человека.
  traded(at, time) {
    this.boat.crew.manual = this.sails; this.sipT = 12;
    if (this.sails) { this.ownAuto = this.auto; this.setAuto(false); } else this.setAuto(this.ownAuto ?? true);
    this.refocus(time);
  }
  refocus(time) {                         // камера плавно переходит к новой позе того же человека
    if (time && this.eyes) this.onboard.startTransition(1.1, 0);
    this.onboard.reset(); this.onboard.yaw = this.onboard.pitch = 0; this.look.ty = this.look.y = 0; this.look.tp = this.look.p = LOOK; this.fov = FOV; this.snap = true;
  }
  swapped() { this.lessonText(); this.say(this.sails ? this.ropes() : 'Штурвал у вас. Лодка держит курс, пока не повернёте'); }
  setSit(v) { const m = this.me; if (m.sit === v || this.swap.busy || this.sails) return; m.sit = v; this.look.ty = 0; this.look.tp = v ? -.16 : LOOK; if (v) { if (this.lockPsi == null) this.setLock(true); this.say('Вы присели, лодка держит курс. ' + (touch() ? 'Поверните руль, чтобы встать' : 'A или D вернут к штурвалу')); } }
  mates() {                               // подписи на кнопках матроса
    const busy = this.swap.busy, sails = this.sails, m = this.me, w = this.boat.crew, set = (id, t, on, off) => { const e = $(id), s = e.lastElementChild; if (s.textContent !== t) { s.textContent = t; e.setAttribute('aria-label', t); } e.classList.toggle('on', !!on); if (e.disabled !== !!off) e.disabled = !!off; };
    const fill = m.has && (m.act === 'put' || w.next || w.forMe); if (sails && (this.dry || this.dining.galley.on)) set('bWine', this.dining.galley.on ? 'Вы внизу' : this.dining.galley.drink(this.sky.key) === 'tea' ? 'Сходить за чаем' : 'Сходить за вином', true, busy || this.dining.active);
    else if (sails) set('bWine', w.level < .13 || w.clock % 50 >= 40 ? 'Наливаете' : w.ask === 'sip' ? 'Пьёте' : 'Отпить вина', true, busy || w.ask === 'sip' || w.clock % 50 >= 40);
    else set('bWine', busy ? 'После пересадки' : m.pendingGlass ? 'После пересадки' : !m.has ? 'Поставить бокал' : fill ? (w.hold ? 'Ждём спокойной воды' : 'Сергей наливает') : m.act ? 'Пьёте' : 'Отпить вина', m.has, busy || m.pendingGlass || m.has && (fill || m.act || m.level < .13));
    const mine = this.boat.cast.me; set('bSmoke', mine.smokes ? 'Потушить' : 'Закурить', mine.smokes);
    set('bSit', m.sit ? 'Встать к штурвалу' : 'Присесть', m.sit && !busy, busy); if ($('bSit').hidden !== sails) $('bSit').hidden = sails;
    set('bSwap', busy ? 'Меняемся местами' : sails ? 'Взять штурвал' : 'Штурвал Сергею', sails, busy);
    set('bAuto', sails ? this.auto ? 'Шкоты: сами' : 'Шкоты: тяну я' : this.auto ? 'Шкоты: Сергей сам' : 'Шкоты: по команде', this.auto);
  }
  setTask(h, keep) { this.hideTask = h; $('hud').classList.toggle('slim', h); if (!keep) try { localStorage.setItem('parusnik.hints', h ? '0' : '1'); } catch (e) { } }   // окно с подсказками: спрятано или нет, выбор запоминается
  begin(learn = false, entry = 'passage') { if (this.paused) { this.pause(false); return; } this.les = learn ? 0 : LESSONS.length - 1; $('start').inert = true; $('start').classList.add('off'); $('hud').hidden = false; const S = this.sim; this.t = 40; this.track = []; this.hist = []; this.log = []; const start = entry === 'coast' ? BON.coast : entry === 'quay' ? BON.berth : BON.entrance;
    this.place(corsica ? start : learn ? START : FREE);
    this.met = false; this.sights = new Set(); S.sheet = S.jib = .95; S.boom = S.jibA = 1.2; S.u = .3; S.jibSet = S.jibK = 0; if (!learn) { S.sheet = S.jib = .6; S.boom = S.jibA = .8; S.jibSet = S.jibK = 1; S.u = 1.6; } this.looked = 0; let hid = false; try { hid = localStorage.getItem('parusnik.hints') === '0'; } catch (e) { } this.setTask(!learn && hid, true); this.setView('fp'); this.showLesson();
    if (corsica) {
      if (entry === 'quay') {
        this.setView('orb');
        this.orb.p = .21; this.orb.d = 11.6; this.orb.y = -.95;
        S.u = S.mainK = S.jibK = S.boom = 0;
        this.setLock(true); this.moor();
      } else {
        this.setView('orb');
        this.setLock(true);
        this.passage = new Passage(entry === 'coast');
        this.scenic = true;
        this.reef(Math.max(0, this.windK - 3));
        this.mapBase = this.drawBase();
        this.label('bLock', 'Автопилот в гавань');
      }
      this.describeBay();
    }
    this.jibText(); this.looked = 0; this.snap = true; this.audio(); }
  audio() {
    if (this.ac) return;
    try {
      this.ac = new (window.AudioContext || window.webkitAudioContext)();
      this.deckSound = new DeckSound(this.ac, this);
    } catch (e) {
      this.ac?.close();
      this.ac = null;
    }
  }
  hear() { this.deckSound?.update(); }
  place(p) { const S = this.sim, a = S.sheet, b = S.jib; S.reset(p.x, p.z, p.psi); S.sheet = a; S.jib = b; S.boom = S.jibA = Math.min(1, S.sheetMax()); S.u = 1.6; this.shut(); this.setLock(false); this.snap = true; this.look.ty = this.look.y = 0; this.look.tp = LOOK; this.me.sit = false; const f = $('fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 60); }
  shut() { for (const l of [this.main, this.jibR]) { l.open = l.ease = false; l.act = l.s = 0; } }
  clear() { const S = this.sim; if (Math.hypot(S.x, S.z) > 480) return false; for (let d = 0; d < 260; d += 20) if (bed(S.x + Math.sin(S.psi) * d, S.z - Math.cos(S.psi) * d) > -5) return false; for (let a = 0; a < 16; a++) for (const d of [60, 130, 190]) if (bed(S.x + Math.sin(a * .3927) * d, S.z - Math.cos(a * .3927) * d) > -4) return false; return true; }
  moor() {
    this.scenic = false;
    this.passage = null;
    this.sim.mooring = BON.berth;
    this.sim.approach = 1;
    this.describeBay(); this.label('bLock', 'Отдать швартовы');
    this.jibText(); this.resetWatch();
  }
  describeBay() {
    const moored = this.sim.mooring;
    $('dots').hidden = true;
    $('tt').textContent = moored ? 'Марина Бонифачо' : this.passage ? 'Вход в Бонифачо' : 'Южная Корсика';
    $('tx').textContent = moored ? 'Стоим на швартовах. Осмотритесь мышью или смените камеру. Поверните штурвал, чтобы отойти.' :
      this.passage ? 'Автопилот ведёт в порт. ' + (touch() ? 'Поверните руль, и управление снова ваше.' : 'Карта: M, скрыть приборы: O. Штурвал или L вернут управление.') :
      'Вход в бухту с запада, между маяками. На карте' + (touch() ? '' : ' (M)') + ' пунктиром отмечен путь до набережной.';
  }
  setLock(v) {
    if (!v && (this.passage || this.sim.mooring)) {
      this.scenic = false;
      this.passage = null; this.sim.mooring = null; this.sim.approach = 0;
      this.jibText();
      this.describeBay();
    }
    const b = $('bLock'); this.lockPsi = v ? this.sim.psi : null; this.course(); b.classList.toggle('on', !!v); }
  jibText() {
    const stowing = this.sim.approach > 0;
    const raised = this.sim.jibSet && !stowing;
    $('pads').classList.toggle('one', !raised);
    $('bJib').disabled = stowing;
    this.label('bJib', raised ? 'Стаксель стоит' : 'Стаксель убран', raised ? 1 : 0);
  }
  nextLesson(d) { const L = LESSONS[this.les]; if (L.end) L.end(this); this.les = clamp(this.les + d, 0, LESSONS.length - 1); this.showLesson(); }
  lessonText() {
    if (corsica) return;
    const L = LESSONS[this.les], x = L.p && touch() ? L.x.replace(...L.p) : L.x;
    $('tx').textContent = this.sails ? x.replace('Сергей следит за парусами', 'Сергей за штурвалом, паруса на вас') : x;
  }
  showLesson() {
    const L = LESSONS[this.les], last = this.les === LESSONS.length - 1; this.done = false; this.hold = 0; this.effSum = this.effT = 0; this.pz = null; $('task').classList.remove('win'); $('bShow').classList.remove('on');
    this.resetWatch(); $('bCall').hidden = $('bSwap').hidden = !last;
    $('tt').textContent = L.t; this.lessonText(); $('see').hidden = true; $('next').hidden = true; $('ask').hidden = !!L.race || last || !this.les; $('skip').hidden = last; $('skip').textContent = 'Пропустить'; $('prev').hidden = !this.les;
    $('dots').innerHTML = LESSONS.map((_, i) => `<i class="${i < this.les ? 'd' : i === this.les ? 'n' : ''}"></i>`).join('');
    if (this.view === 'menu') return; this.sim.jibSet = last ? this.sim.jibSet : L.jib ? 1 : 0; if (L.race) { this.shut(); this.sim.jibK = this.sim.jibSet; } this.jibText();
    if (corsica) { $('prev').hidden = true; this.describeBay(); }
    if (!corsica && L.pos && this.les && !this.clear()) this.place(L.pos); if (this.les === 1) this.sim.sheet = Math.max(this.sim.sheet, .92); if (L.init) L.init(this); this.setLock(false); this.setSit(false); this.setAuto(last);
  }
  signs() {                              // перевод признаков на слова, без указания, что делать
    const S = this.sim, m = [], a = deg(S.twa), j = S.jibK > .5;
    if (a < 33) m.push('Нос смотрит почти в ветер, парус болтается при любом шкоте, хода нет.');
    else { if (S.flow.m > .5) m.push('Весь грот полощет, как флаг, верёвка вялая: ветер парус почти не держит.'); else if (S.bub.m > .4) m.push('Кромка грота у мачты дрожит, ленточка на вашей стороне пляшет: ветер задувает с обратной стороны.'); else if (deg(S.alphaM) > 26 && a < 125) m.push('Грот гладкий, но ленточка с обратной стороны и ленточки сзади повисли: ветер отрывается от паруса и не тянет вперёд.'); else m.push('Грот гладкий, ленточки летят ровно назад: ветер обтекает парус с двух сторон.');
      if (j) m.push(S.bub.j > .4 ? 'Стаксель дрожит спереди.' : deg(S.alphaJ) > 26 && a < 125 ? 'Стаксель гладкий, но его обратные ленточки повисли' + (S.choke > .3 ? ', и он гонит ветер в грот.' : '.') : 'Стаксель спокоен.'); }
    if (this.main.open || (j && this.jibR.open)) m.push('Стопор открыт, верёвка уходит.'); if (deg(S.phi) > 17) m.push('Лодка сильно лежит на боку.'); const n = this.log.length; if (n > 20) { const d = this.log[n - 1] - this.log[n - 14]; m.push(d > .25 ? 'Ход растёт.' : d < -.25 ? 'Ход падает.' : 'Ход ровный.'); } return m.join(' ');
  }
  lesson(dt) {
    const L = LESSONS[this.les]; if (L.tick && !this.done) L.tick(this, dt);
    if (!this.done) {
      if (L.ok(this, dt)) { this.hold += dt; this.effSum += this.sim.effAll() * dt; this.effT += dt; } else this.hold = Math.max(0, this.hold - dt * 2);
      if (this.hold > (L.hold || 0)) { this.done = true; this.effAvg = this.effSum / Math.max(this.effT, .01); if (L.end) L.end(this); $('task').classList.add('win'); $('bShow').classList.add('on'); $('tt').textContent = L.race ? 'Финиш' : 'Получилось'; $('tx').textContent = typeof L.w === 'function' ? L.w(this) : L.w; $('see').hidden = $('ask').hidden = $('skip').hidden = true; $('next').hidden = false; if (L.race) { $('skip').hidden = false; $('skip').textContent = 'Пройти ещё раз'; } }
    }
    const a = !this.done && L.at && L.at(this), c = $('chip'); c.hidden = !a; if (!a) return;
    const v = new THREE.Vector3(a.x, a.y, a.z).applyMatrix4(this.cam.matrixWorldInverse), bh = v.z > -1; v.applyMatrix4(this.cam.projectionMatrix); const w = innerWidth, h = innerHeight; let x = (v.x * .5 + .5) * w, y = (.5 - v.y * .5) * h; const o = bh || x < 60 || x > w - 130; if (o) { x = (bh ? this.rel(a) - this.fpYaw() > 0 : x > w / 2) ? w - 130 : 60; y = h * .42; }
    c.children[0].textContent = a.n; c.children[1].textContent = Math.round(Math.hypot(a.x - this.sim.x, a.z - this.sim.z)) + ' м' + (o ? (x > w / 2 ? ' →' : ' ←') : ''); c.style.transform = `translate(${x}px,${clamp(y - 16, 60, h - 240)}px) translate(-50%,-100%)`;
  }
  fpYaw() { return -this.look.y - this.me.F; }
  flyDir(x, y, z) { const f = this.fly; return new THREE.Vector3(x, 0, z).applyEuler(new THREE.Euler(f.q, f.y, 0, 'YXZ')).add(new THREE.Vector3(0, y, 0)); }
  flight(dt) {                            // свободная камера летит вместе с лодкой, в её осях, но не кренится
    const f = this.fly, K = this.keys, S = this.sim, n = (a, b) => (K[a] || K[b] ? 1 : 0), e = 1 - Math.exp(-dt * 14); f.y += (f.ty - f.y) * e; f.q += (f.tq - f.q) * e;
    const d = this.flyDir(n('KeyD', 'ArrowRight') - n('KeyA', 'ArrowLeft'), n('KeyE', 'Space') - n('KeyQ'), n('KeyS', 'ArrowDown') - n('KeyW', 'ArrowUp')); if (d.lengthSq() > 1) d.normalize(); f.v.addScaledVector(d, dt * (K.ShiftLeft || K.ShiftRight ? 170 : 42)); f.v.multiplyScalar(Math.exp(-dt * 6)); f.p.addScaledVector(f.v, dt); f.p.clampLength(0, 320);
    const C = this.cam, s = Math.sin(S.psi), c = Math.cos(S.psi);
    const target = f.target || (f.target = new THREE.Vector3());
    target.set(S.x + c*f.p.x - s*f.p.z, S.y + f.p.y, S.z + s*f.p.x + c*f.p.z);
    const sea = waveH(target.x,target.z,this.t)+.3;
    if (target.y<sea) { target.y=sea; if (f.v.y<0) f.v.y=0; }
    if (corsica) {
      // После возврата камеры проверяем путь от яхты, чтобы не
      // пересечь весь город по прямой от старой точки полёта.
      const last = this.snap ? new THREE.Vector3(S.x,S.y+2.7,S.z) : C.position;
      this.land.camera.sweep(last,target,!this.snap);
    }
    C.position.copy(target);
    const dx = target.x-S.x, dz = target.z-S.z;
    f.p.set(c*dx+s*dz, target.y-S.y, -s*dx+c*dz);
    this.snap = false;
    C.quaternion.setFromEuler(new THREE.Euler(f.q, f.y - S.psi, 0, 'YXZ')); C.fov += (58 - C.fov) * .2; this.cq.copy(this.boat.g.quaternion);
  }
  // Рулевой за столом или в каюте, или за штурвалом сам Сергей: он следит за водой и обходит мель.
  mind(dt) {
    const S = this.sim, crew = this.boat.crew, look = this.lookout;
    const away = (this.sails || this.me.sit || this.view === 'cabin') && this.lockPsi != null && !this.passage && !S.mooring;
    if (!away) this.turnTo = null;
    const next = look.step(S, dt, away ? this.turnTo ?? this.lockPsi : null);
    if (next != null) { this.turnTo = next; this.turnWait = 0; this.duty = look.why; }
    const there = this.sails || this.swap.busy;
    crew.steer = look.on && !there;
    // Лодка поворачивает, когда рука уже на ободе.
    if (this.turnTo == null || (this.turnWait += dt) < 3.6 && crew.hz < .97 && !there) return;
    if (this.onboard?.course === this.lockPsi) this.onboard.course = this.turnTo;
    this.lockPsi = this.turnTo; this.turnTo = null; this.course();
  }
  course() { this.label('bLock', this.lockPsi == null ? 'Держать курс' : 'Держит курс ' + String(Math.round(((this.lockPsi / RAD) % 360 + 360) % 360) % 360).padStart(3, '0') + '°'); }
  control(dt) {
    this.dining.step(dt, this.sky.key, this.view !== 'menu' && !this.swap.busy && this.helm === this.swap.at && !this.sim.mooring);
    this.swap.step(dt); const sails = this.sails;
    const K = this.view === 'free' || this.view === 'cabin' ? {} : this.keys, S = this.sim; const st = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0); const steer = st || this.rudDrag != null;
    if (sails || this.swap.busy) {        // за штурвалом Сергей: A и D подсказывают ему курс
      if (steer && (this.passage || S.mooring)) this.setLock(false);
      if (this.lockPsi == null) this.setLock(true);
      if (steer && sails) { const off = wrapPi(this.lockPsi - S.psi) + (st || clamp(this.rudDrag / .6, -1, 1)) * .24 * dt; this.lockPsi = wrapPi(S.psi + clamp(off, -.9, .9)); this.course(); }
    } else if (steer) { if (this.lockPsi != null) this.setLock(false); this.setSit(false); }
    if (this.passage && (S.aground || S.contact)) this.setLock(false);
    if (this.passage) {
      const wasSailing = S.approach === 0;
      this.lockPsi = this.passage.course(S);
      if (wasSailing && S.approach > 0) {
        this.jibText(); this.say('Убираем паруса. Впереди швартовные бочки.');
      }
      if (this.passage.arrived) {
        this.moor(); this.say('Марина Бонифачо. Мы на швартовах.');
      }
    }
    this.mind(dt);
    S.helmCmd = S.mooring ? 0 : this.rudDrag != null ? this.rudDrag : this.lockPsi != null ? clamp(wrapPi(this.lockPsi - S.psi) * 1.4 - S.r * 2.4, -.52, .52) : st * .52;
    const cmd = [(K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0), S.jibSet ? (K.KeyE ? 1 : 0) - (K.KeyQ ? 1 : 0) : 0]; if (this.pull && sails && (!this.pull.i || S.jibSet)) cmd[this.pull.i] = this.pull.dir;
    if (this.auto && (cmd[0] || cmd[1])) { this.setAuto(false); this.say(sails ? this.ropes() : 'Сергей слушает ваши команды. Вернуть его к парусам: кнопка «Шкоты»'); } this.boat.crew.sheets(this, dt, cmd);
    // За штурвалом Сергей сам время от времени пьёт. Пустой бокал наполнит тот, кто сидит у столика.
    if (sails && !this.swap.busy && (this.sipT -= dt) < 0) { this.sipT = 26 + 20 * Math.random(); this.me.drink(); }
  }
  advance(dt) {                         // физика мелкими шагами
    Wind.base += (Wind.target - Wind.base) * Math.min(1, dt * .25); this.seaT = (this.seaT || 0) - dt; if (this.seaT < 0) { this.seaT = .25; setSea(Wind.base); }
    this.main.run(dt); this.jibR.run(dt); this.sim.waves(this.t); const n = Math.max(1, Math.ceil(dt * 120)); for (let i = 0; i < n; i++) this.sim.step(dt / n, this.t + dt * i / n); this.t += dt;
    this.histT -= dt; if (this.histT < 0) { this.histT = .4; this.hist.push(this.sim.depth); if (this.hist.length > 120) this.hist.shift(); this.log.push(Math.max(0, this.sim.u * KN)); if (this.log.length > 150) this.log.shift(); this.track.push([this.sim.x, this.sim.z]); if (this.track.length > 900) this.track.shift(); }
  }
  // Положение камеры зависит от места на пути. При слабом ветре
  // панорама движется медленнее. Мышь, касание или V возвращают ручной вид.
  panorama() {
    const {x} = this.sim, o = this.orb, p = this.passage;
    const portrait = 1 - smooth(.48, 1, this.cam.aspect);
    if (p.leg < p.tack) {
      // С правого борта видны дома над обрывом. До поворота через ветер
      // возвращаемся за корму и переводим взгляд на вход в гавань.
      const abeam = smooth(-545,-304,x);
      const town = smooth(-307,-125,x) * (1-smooth(193,420,x));
      o.y = lerp(.13, -1.41 + .29*smooth(240,468,x), abeam);
      o.p = lerp(.21, .059, abeam) - .028*town;
      o.d = lerp(17.7, 20.5, abeam) + 7*portrait;
      return abeam*(.096 + .14*town);
    }
    const turn = smooth(-302,305,x), quay = smooth(215,465,x);
    o.y = lerp(.13, -.81, turn) - .14*quay;
    o.p = .21 - .123*turn + .123*quay;
    // Подходим ближе к экипажу только после уборки парусов.
    const dock = smooth(463,493,x);
    o.d = 17.7 + 1.1*turn - 1.5*quay - 5.7*dock + 7*portrait;
    return .106*turn*(1-quay) + .038*(1-turn);
  }
  camera(dt, nested = false) {
    const S = this.sim, g = this.boat.g, L = this.look, C = this.cam;
    const eyes = this.eyes;
    if (eyes === 'sheets' || eyes && this.me.out) this.onboard.crew(dt);
    else if (this.view === 'cabin') this.onboard.cabin(this.paused ? 0 : dt);
    else if (eyes === 'helm') {
      const w = Math.abs(S.awa) < 165 * RAD ? Math.sign(S.awa) || -1 : this.side; if (w !== this.sideT) { this.sideW = (this.sideW || 0) + dt; if (this.sideW > .9) { this.sideT = w; this.sideW = 0; } } else this.sideW = 0;
      const k = this.snap ? 1 : 1 - Math.exp(-dt * 2.6); if (this.snap) this.sideT = w; this.side += ((this.sideT || -1) - this.side) * k;
      const M = this.me, F = M.F, nr = M.near || 0, sip = a => M.act ? lerp(a[1], a[2], M.tilt) : a[0], bk = lerp(BACK - (BACK + NEAR.f) * M.down, sip(SIP.f), nr), e = this.eye.set(M.eye.x + Math.sin(F) * bk, M.eye.y + lerp(.08 - (.08 + NEAR.d) * M.down, sip(SIP.y), nr), M.eye.z + Math.cos(F) * bk).applyMatrix4(g.matrixWorld);
      const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -S.psi, 0)), q = g.quaternion.clone().slerp(flat, .55); if (this.snap) this.cq.copy(q); else this.cq.slerp(q, 1 - Math.exp(-dt * 9)); this.snap = false;
      const f = 1 - Math.exp(-dt * 14); L.y += (L.ty - L.y) * f; L.p += (L.tp - L.p) * f;
      C.position.copy(e); C.quaternion.copy(this.cq).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(M.gaze, L.y + F, 0, 'YXZ'))); const fov = this.fov + 13 * smooth(1, .52, C.aspect) * smooth(42, 76, this.fov);
      C.fov += (fov - C.fov) * (1 - Math.exp(-dt * 13)); C.near = lerp(.09, .018, nr);
    } else { C.near = .09; if (this.view === 'free') this.flight(dt); else {
      const o = this.orb; if (this.view === 'menu') { o.y = (corsica ? .99 : -.42) + Math.sin(this.t * .045) * .12; o.p = .1; o.d = lerp(20, corsica ? 14.7 : 13, smooth(.55, 1.25, C.aspect)); }
      const lift = this.scenic && this.passage ? this.panorama() : 0;
      const ease = this.snap ? 1 : 1 - Math.exp(-dt * 2.45);
      this.lift = lerp(this.lift || 0, lift, ease);
      if (this.orbPsi == null || this.snap) this.orbPsi = S.psi;
      else this.orbPsi = wrapPi(this.orbPsi + wrapPi(S.psi - this.orbPsi) * (1 - Math.exp(-dt * 1.1)));
      const y = o.y - (this.view === 'menu' ? S.psi : this.orbPsi);
      const T = new THREE.Vector3(S.x, S.y + (this.view === 'menu' ? 3.6 : 2.7), S.z);
      const p = new THREE.Vector3(Math.sin(y) * Math.cos(o.p), Math.sin(o.p), Math.cos(y) * Math.cos(o.p)).multiplyScalar(o.d).add(T);
      if (this.view === 'menu') p.y = S.y + (corsica ? 1.98 : 2.2);
      p.y = Math.max(p.y, waveH(p.x, p.z, this.t) + .6);
      if (corsica && this.view==='orb') {
        this.land.camera.sweep(T,p);
        const radius = p.distanceTo(T);
        if (this.snap || o.radius==null) o.radius = radius;
        o.radius = Math.min(radius,o.radius + dt*(5+2*(radius-o.radius)));
        if (radius>o.radius) p.lerp(T,1-o.radius/radius);
      }
      C.position.copy(p); C.lookAt(T); C.rotateX(this.lift);
      if (this.view === 'menu') {
        const wide = smooth(.65, 1.25, C.aspect);
        C.rotateY(lerp(.03, .30, wide)); C.rotateX(-.135 * (1 - wide));
      }
      this.snap = false; C.fov = 52; this.cq.copy(g.quaternion);
    } }
    if (!nested) this.onboard.blend(this.paused ? 0 : dt);
    C.updateProjectionMatrix(); C.updateMatrixWorld(true);
  }
  hud(n) {
    const S = this.sim; $('sRud').lastElementChild.style.left = clamp(S.helm / 1.2 + .5, 0, 1) * 100 + '%';
    // Клавиша B вызывает click() на кнопке бокала. Разблокируем её
    // в кадре окончания подачи, даже когда приборы обновятся позже.
    this.mates();
    if (n % 3) return; { const d = $('dial'); drawWind(d.getContext('2d'), d.width, S); } if (n % 6) return;
    $('spd').textContent = ru(Math.max(0, S.u * KN), 1); $('dep').textContent = ru(Math.max(0, S.depth), 1); $('dep').className = S.depth < 2.2 ? 'low' : '';
    const out = Math.max(Math.abs(S.x), Math.abs(S.z)) > 760;
    const off = corsica ? Math.abs(this.rel(BON.berth)) : Math.min(...ISLES.concat({ x:0, z:0 }).map(i => Math.abs(this.rel(i))));
    this.away = out && off > (this.away ? 75 : 100)*RAD;
    const w = $('warn');
    w.hidden = !(S.aground || S.contact || this.away || S.depth < 1.9);
    if (!w.hidden) {
      w.children[0].textContent = S.contact ? 'Касание в марине. Отверните от причала' :
        S.aground ? 'Киль задел дно' : S.depth < 1.9 ? 'Мелко! Отворачивайте на глубину' :
        corsica ? 'Край карты. Поворачивайте к Бонифачо' : 'Дальше открытое море, поворачивайте к островам';
      $('free').hidden = !(S.aground || S.contact);
      $('free').textContent = S.contact ? 'Отойти на глубину' : 'Сойти с мели';
    }
    if (n % 12) return; const c = $('echo'), g = c.getContext('2d'); drawSonar(g, c.width, c.height, S, this.hist, false); this.boat.drawScreens(S, this.hist, this.log); { const q = $('log'), k = q.getContext('2d'); k.clearRect(0, 0, q.width, q.height); drawLog(k, 0, 4, q.width - 4, q.height - 10, this.log); } if (!$('map').hidden) this.drawMap();
  }
  drawBase() {
    const N = 640, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N); const st = [[-1.4, [146, 196, 150]], [-3, [120, 186, 214]], [-6, [160, 210, 230]], [-10, [196, 228, 240]], [-99, [228, 242, 247]]];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = bed((i / N - .5) * SIZE, (j / N - .5) * SIZE); let q; if (h > 0) q = [232 - h * .5, 212 - h * .7, 160 - h * .6]; else q = st.find(s => h > s[0])[1]; const o = (j * N + i) * 4; I.data[o] = q[0]; I.data[o + 1] = q[1]; I.data[o + 2] = q[2]; I.data[o + 3] = 255; }
    g.putImageData(I, 0, 0); g.fillStyle = '#35566a'; g.font = '600 15px Helvetica'; g.textAlign = 'center'; for (let j = 32; j < N; j += 58) for (let i = 32; i < N; i += 58) { const h = bed((i / N - .5) * SIZE, (j / N - .5) * SIZE); if (h < -.6) g.fillText(ru(-h, h > -9.95 ? 1 : 0), i, j); }
    if (corsica) {
      const at = v => (v / SIZE + .5) * N;
      g.save(); g.beginPath();
      for (const [x,z] of this.passage?.line || BON.route) g.lineTo(at(x), at(z));
      g.strokeStyle = '#235889'; g.setLineDash([6,5]); g.lineWidth = 2.6; g.stroke(); g.restore();
      g.fillStyle = '#725e4d';
      for (const p of MARINA) {
        g.fillRect(at(p.x)-.87,at(p.z),1.74,p.side*p.len*N/SIZE);
        for (const b of p.boats) g.fillRect(at(p.x+b.x)-2,at(p.z+b.z)-.65,4,1.3);
      }
      g.beginPath(); g.arc(at(BON.berth.x),at(BON.berth.z),4.4,0,Math.PI*2);
      g.fillStyle = '#f4c578'; g.fill(); g.strokeStyle = '#293f54'; g.stroke();
      g.fillStyle = '#60462f'; g.font = '700 17px Helvetica';
      g.fillText('Бонифачо', at(170), at(108));
      g.fillText('Марина', at(481), at(-338));
      g.font = '600 14px Helvetica'; g.fillText('Мадонетта', at(-523), at(-213));
      return c;
    }
    g.save(); g.translate((SANT.x - SANT.r - 62) / SIZE * N + N / 2, SANT.z / SIZE * N + N / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#5a3d22'; g.font = '700 19px Helvetica'; g.fillText('Санторини', 0, 0); g.restore();
    return c;
  }
  drawMap() {
    const c = $('map'), g = c.getContext('2d'), P = (x, z) => [(x / SIZE + .5) * 640, (z / SIZE + .5) * 640]; g.drawImage(this.mapBase, 0, 0); for (const b of this.land.b) { const p = P(b.x, b.z); g.fillStyle = { race: '#ff6a13', R: '#d32418', G: '#0c8f4f', D: '#111' }[b.kind]; g.beginPath(); g.arc(...p, 7, 0, 7); g.fill(); }
    g.fillStyle = '#b9301f'; const l = P(this.land.light.x, this.land.light.z); g.fillRect(l[0] - 6, l[1] - 6, 12, 12); g.strokeStyle = 'rgba(190,40,30,.7)'; g.lineWidth = 2.5; g.beginPath(); this.track.forEach(p => g.lineTo(...P(...p))); g.stroke();
    g.save(); g.translate(...P(this.sim.x, this.sim.z)); g.rotate(this.sim.psi); g.fillStyle = '#0e2a47'; g.beginPath(); g.moveTo(0, -17); g.quadraticCurveTo(11, 0, 7, 13); g.lineTo(-7, 13); g.quadraticCurveTo(-11, 0, 0, -17); g.fill(); g.restore();
    const w = windAt(this.sim.x, this.sim.z, this.t); g.save(); g.translate(48, 52); g.rotate(w.from); g.fillStyle = '#c47a00'; g.beginPath(); g.moveTo(0, 28); g.lineTo(-13, 2); g.lineTo(-4, 2); g.lineTo(-4, -28); g.lineTo(4, -28); g.lineTo(4, 2); g.lineTo(13, 2); g.fill(); g.restore(); g.fillStyle = '#35566a'; g.fillText('ветер', 48, 100);
  }
  render(dt) {
    const S = this.sim, p = this.sky.u.uSunDir.value; this.sky.update(this.t); this.talk.update(dt); for (const w of ['crew', 'me']) this.boat.cast[w].quiet = this.talk.hold(w); this.onboard.face(this.eyes === 'sheets'); this.boat.update(S, this.t, Math.max(dt, .001)); this.me.update(this, this.t, dt); this.boat.g.updateMatrixWorld(true); this.land.update(this.t, S, this.boat, dt); this.spray.update(this, dt); this.camera(Math.max(dt, .001)); this.cam.updateMatrixWorld(); if (corsica) this.land.visibility(this.cam); this.talk.mix(); { const fp = this.view === 'fp'; this.main.update(dt, fp); this.jibR.update(dt, fp); }
    this.sun.target.position.set(S.x, S.y + 3.5, S.z); this.sun.position.copy(this.sun.target.position).addScaledVector(p, 30); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
    const u = this.water.u; u.uBoatInv.value.copy(this.boat.g.matrixWorld).invert(); u.uBoatPos.value.set(S.x, S.y, S.z); this.r.info.reset(); this.water.simulate(this.t, dt, S); this.water.reflect(this.scene, this.cam); this.comp.render(dt);
  }
  frame(now) {
    // На паузе не перерисовываем море и не меняем позы экипажа.
    if (this.paused && !this.redraw) return;
    this.redraw = false;
    const raw = this.last ? (now - this.last) / 1000 : .016; this.last = now; const dt = this.paused ? 0 : Math.min(raw, .05); this.n = (this.n || 0) + 1; if (this.fit) { this.fit = false; this.size(); }   // размер меняется прямо перед отрисовкой, иначе мелькнёт пустой кадр
    if (dt) { if (this.view !== 'menu') this.control(dt); else { const S = this.sim; S.helmCmd = clamp(wrapPi((corsica ? BON.preview.psi : 66 * RAD) - S.psi) * 2, -.4, .4); S.sheet = .32; S.jib = .32; S.jibSet = S.jibK = 1; } this.advance(dt); if (this.view === 'menu' && this.t > 100) { this.t = 40; this.menuStart(); } }
    if (dt && this.view !== 'menu') this.onWatch(dt);
    this.render(dt); if (this.view !== 'menu') { this.hud(this.n); if (dt) this.lesson(dt); } this.hear();
    if (dt && !document.hidden) {
      const q = this.quality.sample(this.q, raw);
      if (q !== this.q) { this.q = q; this.fit = true; }
    }
  }
}
// Перед долгой сборкой мира даём странице нарисовать кораблик с тем, что уже приехало.
let game; Load.frame().then(() => { try { game = new Game(); } catch (e) { console.error(e); $('err').hidden = false; $('err').textContent = 'Не получилось запустить 3D в этом браузере. Попробуйте открыть в свежем Google Chrome или Safari.'; $('go').disabled = true; } });

// Камбуз. Сергей уносит со столика бутылку и бокалы, спускается в кают-компанию, готовит у плиты, поднимает тарелки,
// после еды относит посуду в мойку и возвращается с вином, а утром и ночью с термосом чая.
// Всё в осях лодки. Ходит тот, кто на шкотах. Готовит только Сергей (boat.cast.crew), за вином или чаем ходит любой.
'use strict';
const SHELF = [.45, .66, .46];              // куда смотрят, когда ставят и берут посуду на тумбе
const TOP = .574;                          // верх тумб в кают-компании
// Термос не задевает кран у мойки, кружки стоят за конфоркой.
const FLASK_AT = [.482, TOP, .664], CUPS_AT = [-.548, TOP, .762];
const RIM_HEIGHT = .053;                    // пальцы обхватывают край посуды сверху
const STOVE = { x: -.555, z: .62 }, BOARD = { x: -.54, z: .62 }, SINK = { x: .674, z: .57 };
const WAY = [[1.142, 1.105], [1.045, 1.14], [.89, 1.171], [.65, 1.113], [.462, .958], [.415, .796], [.419, .665]];      // путь таза по трапу: z, y
const CARRY = { fist: [.15, .10, .28], dish: [.105, .16, .33] };        // что в руках при ходьбе: место низа предмета в осях фигуры, x со знаком руки

class Galley {
  constructor(dining) {
    this.d = dining; const b = this.b = dining.b; b.galley = this; const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
    this.on = false; this.run = null; this.open = this.want = 0; this.sit = 1; this.down = this.turn = this.lean = this.leanTo = this.nod = this.nodTo = this.yaw = this.yawTo = 0; this.see = 0; this.seeTo = 0; this.focus = V(); this.heat = 0; this.t = 0;
    this.v = Array.from({ length: 12 }, V); this.q = Array.from({ length: 5 }, Q); this.M = new THREE.Matrix4(); this.e = new THREE.Euler();
    this.hands = [1, -1].map(s => ({ s, k: 0, f: 1, dur: 1, arc: 0, goal: null, items: [], from: { p: V(), q: Q() }, cur: { p: V(), q: Q() }, at: V(), out: { p: V(), q: Q() }, curl: [.3, .34, .4, .46, .3], hold: 0 }));
    this.kind = { crew: 'wine', me: 'wine' }; this.stock = 1; this.taken = null; this.dirty = [];
    this.cut(); this.well(); this.gear(); this.tea();
  }
  get busy() { return this.on || !!this.taken; }
  get below() { return this.on && this.down > .98; }

  // --- проём ---
  // Рубка и переборка сплошные. Под открытым люком не рисуем то, что его закрывало бы.
  cut() {
    const u = this.hole = { value: 0 };
    for (const o of this.b.shell.children) {
      const g = o.geometry; if (!o.isMesh || o.rotation.x) continue; g.computeBoundingBox(); const B = g.boundingBox, p = o.position;
      const roof = B.max.z + p.z > .85 && B.max.z + p.z < .95; if (!roof) continue;
      const deck = B.max.y - B.min.y < .4; const m = o.material = o.material.clone(), off = { value: p.clone() };
      m.customProgramCacheKey = () => 'galley' + deck;
      m.onBeforeCompile = s => {
        s.uniforms.hole = u; s.uniforms.off = off;
        s.vertexShader = 'uniform vec3 off; varying vec3 holeP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nholeP = position + off;');
        s.fragmentShader = 'uniform float hole; varying vec3 holeP;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' +
          (deck ? 'if (hole > .5 && holeP.z > -.5 && abs(holeP.x) < .62) discard;' : 'if (hole > .5 && holeP.y > .545 && (holeP.y > 1.22 && holeP.z < .925 ? abs(holeP.x) < ' + HATCH.x + ' && holeP.z > ' + HATCH.z + ' : abs(holeP.x) < ' + HATCH.jamb + ' && holeP.z > .45)) discard;'));
      };
    }
  }
  // Что видно с палубы через открытый люк. Вся кают-компания собирается, только когда в неё спускается игрок.
  well() {
    const b = this.b, M = b.M, g = this.inside = new THREE.Group(); b.g.add(g); g.visible = false;
    const box = (w, h, d, x, y, z, m) => b.box(w, h, d, x, y, z, m, g), dark = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: .9, side: THREE.BackSide });
    const wrap = box(1.9, 1.05, 1.8, 0, .285, -.02, dark); wrap.userData.noCast = true;
    const lining = new THREE.MeshStandardMaterial({ color: 0xe4ddd0, roughness: .8, side: THREE.BackSide }), none = new THREE.MeshBasicMaterial({ visible: false });
    const up = new THREE.Mesh(new THREE.BoxGeometry(1.44, .40, 1.40), [lining, lining, none, none, none, lining]); up.position.set(0, .985, .20); up.userData.noCast = true; g.add(up);
    for (let i = -5; i <= 5; i++) box(.092, .02, 1.75, i * .096, -.229, .02, M.varnish);
    for (const s of [-1, 1]) {
      box(.586, .767, .583, s * .718, .155, .572, M.varnish); box(.588, .036, .586, s * .718, TOP - .018, .572, M.white);
      box(.462, .43, 1.2, s * .785, -.01, -.33, M.varnish);
      b.rod([s * .21, -.217, .617], [s * .21, .515, .866], .023, M.varnish, g);
    }
    for (let i = 0; i < 3; i++) box(.409, .03, .128, 0, -.034 + i * .185, .663 + i * .076, M.varnish);
    box(.45, .04, .16, 0, .515, .867, M.varnish); box(.299, .003, .271, SINK.x, TOP + .001, SINK.z, M.steel);
    this.finish(g);
  }
  finish(g) { Deck.batch(g); g.traverse(o => { o.layers.set(1); if (o.isMesh) { o.receiveShadow = true; o.castShadow = !o.userData.noCast; o.frustumCulled = false; } }); }
  // Плита, сковорода, кастрюля, доска. Видны и с палубы, и из кают-компании.
  gear() {
    const b = this.b, M = b.M, root = this.root = new THREE.Group(); b.g.add(root); root.visible = false;
    const st = (c, r, m = 0, o) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }), iron = st(0x1c1d1f, .55, .5, { side: THREE.DoubleSide }), enamel = st(0xb23a2c, .3, .05, { side: THREE.DoubleSide }), wood = st(0xc58d55, .7);
    const at = (x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); root.add(g); return g; }, lathe = (pr, m, g) => b.add(new THREE.LatheGeometry(pr.map(q => new THREE.Vector2(...q)), 40), m, g);
    const s = at(STOVE.x, TOP, STOVE.z);
    b.box(.27, .040, .25, 0, .022, 0, M.steel, s); b.box(.24, .004, .22, 0, .043, 0, iron, s);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; b.rod([Math.cos(a) * .025, .052, Math.sin(a) * .025], [Math.cos(a) * .10, .052, Math.sin(a) * .10], .004, iron, s); }
    for (const z of [-.07, .07]) b.rod([.135, .022, z], [.152, .022, z], .013, iron, s, 18);
    Deck.batch(s);
    this.flame = b.add(new THREE.TorusGeometry(.034, .005, 8, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.25, .75, 2.4), transparent: true, opacity: 0 }), s); this.flame.position.y = .052;
    const handle = (g, y, r) => { b.rod([r - .004, y, 0], [r + .045, y + .008, 0], .006, M.steel, g, 12); b.rod([r + .040, y + .007, 0], [r + .165, y + .020, 0], .011, iron, g, 16); };
    const pan = this.pan = at(STOVE.x, TOP + .056, STOVE.z); lathe([[0, 0], [.088, 0], [.094, .004], [.110, .038], [.112, .040], [.108, .038], [.091, .007], [0, .005]], iron, pan); handle(pan, .030, .110);
    const pot = this.pot = at(STOVE.x, TOP + .056, STOVE.z); lathe([[0, 0], [.092, 0], [.098, .006], [.100, .098], [.103, .101], [.098, .100], [.094, .010], [0, .006]], enamel, pot); handle(pot, .078, .100);
    const cb = this.chop = at(BOARD.x, TOP + .056, BOARD.z); b.add(Deck.board(.21, .27, .018, .02), wood, cb).position.y = .010;
    this.food = new THREE.Group(); root.add(this.food);
    // деревянная лопатка: ось вдоль Y, низ в начале координат
    const sp = this.spoon = new THREE.Group(); root.add(sp); b.add(new THREE.CylinderGeometry(.0055, .0065, .24, 12).translate(0, .15, 0), wood, sp); b.add(new THREE.SphereGeometry(.026, 20, 12).scale(1, 1.35, .28).translate(0, .028, 0), wood, sp);
    this.shelf = new THREE.Group(); root.add(this.shelf);
    const soft = canvasTex(64, 64, c => { const f = c.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,.9)'); f.addColorStop(.5, 'rgba(255,255,255,.35)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(0, 0, 64, 64); });
    this.steam = Array.from({ length: 7 }, (_, i) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, opacity: 0 })); o.renderOrder = 951; o.userData.i = i; root.add(o); return o; });
    this.finish(root); for (const g of [pan, pot, cb, sp]) g.visible = false;
  }
  // Термос и дорожные кружки того же роста, что бутылка и бокал: держать и наливать их можно теми же движениями.
  tea() {
    const { crew: c, me: m } = this.b, T = c.M, red = new THREE.MeshStandardMaterial({ color: 0x1f4f7a, roughness: .34 }), steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c4, roughness: .24, metalness: .85, side: THREE.DoubleSide }), black = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: .5, side: THREE.DoubleSide });
    this.liquor = { wine: T.wine, tea: new THREE.MeshStandardMaterial({ color: 0x7a2f08, roughness: .16, emissive: 0x4a1a02, emissiveIntensity: .35, side: THREE.DoubleSide }) };
    const lathe = (pr, mat, p) => { const o = b.add(new THREE.LatheGeometry(pr.map(q => new THREE.Vector2(...q)), 36), mat, p); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; }, b = this.b;
    const wrap = (parent, keep) => { const wine = new THREE.Group(), tea = new THREE.Group(); wine.add(...parent.children.filter(o => o !== keep)); parent.add(wine, tea); tea.visible = false; return { wine, tea }; };
    const t = this.flask = wrap(c.bot);
    lathe([[0, 0], [.034, 0], [.0365, .004], [.0365, .024]], steel, t.tea); lathe([[.0368, .024], [.0372, .030], [.0372, .218], [.0355, .230]], red, t.tea); lathe([[.0355, .230], [.030, .240], [.0215, .248], [.0205, .292], [.0225, .296], [.0205, .300], [.017, .298], [.0165, .250], [0, .246]], steel, t.tea);
    this.cups = [c, m].map(p => { const u = wrap(p.mug, p.my.wine); lathe([[0, .001], [.026, .001], [.029, .004], [.0315, .060]], steel, u.tea); lathe([[.0317, .060], [.0325, .064], [.0350, .172], [.0350, .176]], red, u.tea); lathe([[.0348, .176], [.0345, .196], [.0330, .200], [.0315, .197], [.0305, .098], [0, .097]], black, u.tea);
      lathe([[.034, .197], [.0334, .200], [.0322, .2005], [.0313, .198]], steel, u.tea);
      return u;
    });
  }
  pour(who, kind) {                       // во что налито: бокал и бутылка или кружка и термос
    const i = who === 'crew' ? 0 : 1, u = this.cups[i], p = i ? this.b.me : this.b.crew; this.kind[who] = kind; u.wine.visible = kind === 'wine'; u.tea.visible = kind !== 'wine'; p.my.wine.material = this.liquor[kind];
    p.cup = kind !== 'wine'; p.my.vessel(p.cup);
    if (!i) { this.flask.wine.visible = kind === 'wine'; this.flask.tea.visible = kind !== 'wine'; this.b.crew.jet.material = this.liquor[kind]; }
  }
  drink(period) { return period === 'morning' || period === 'night' ? 'tea' : 'wine'; }

  // --- распорядок ---
  // Приготовить и подать: key блюдо Сергея, mine блюдо для рулевого, если он сядет за столик.
  cook(key, mine, call) { if (this.on || this.taken) return false; this.on = true; this.hurry = false; this.run = this.meal(key, mine, call); return true; }
  clear(kind) { if (this.on) return false; this.on = true; this.hurry = false; this.run = this.tidy(kind); return true; }
  fetch(kind) { if (this.on || this.taken) return false; this.on = true; this.hurry = false; this.run = this.supply(kind); return true; }
  step(dt) {
    this.t += dt; const b = this.b, c = b.crew, m = b.me; if (!this.set0) { this.set0 = true; const k = this.drink(this.d.period); this.pour('crew', k); this.pour('me', k); }
    if (!m.has && this.kind.me !== this.kind.crew && !this.taken) this.pour('me', this.kind.crew);
    if (c.forMe && this.kind.me === 'wine') m.my.wine.material = this.liquor[this.kind.crew];      // в бокал наливают то, что в термосе
    const soft = (a, to, v) => a + (to - a) * (1 - Math.exp(-dt * v));
    if (this.on && this.run) { this.dt = dt; for (const h of this.hands) if (h.f < 1) h.f = Math.min(1, h.f + dt / h.dur); if (this.run.next().done) { this.on = false; this.run = null; } }
    for (const h of this.hands) h.hold = clamp(h.hold + (h.goal ? dt : -dt) / .5, 0, 1);
    this.lean = soft(this.lean, this.leanTo, 4.5); this.nod = soft(this.nod, this.nodTo, 5); this.yaw = soft(this.yaw, this.yawTo, 4); this.see = soft(this.see, this.seeTo, 5);
    this.open = clamp(this.open + clamp(this.want - this.open, -dt / 1.3, dt / 1.3), 0, 1); const cabin = !b.shell.visible;
    this.hole.value = this.open > 0 && !cabin ? 1 : 0; this.inside.visible = this.open > 0 && !cabin; this.root.visible = this.open > 0 || cabin;
    if (!cabin) Galley.hatch(b, 0);
    if (!this.root.visible) return;
    this.flame.material.opacity = this.heat * (.75 + .2 * Math.sin(this.t * 31));
    this.steam.forEach((o, i) => { const u = (this.t * .42 + i / 7) % 1; o.visible = this.heat > .02; o.position.set(STOVE.x + .04 * Math.sin(i * 2.4 + this.t * .7) + .05 * u, TOP + .13 + .50 * u, STOVE.z + .04 * Math.cos(i * 1.9) - .04 * u); o.scale.setScalar(.07 + .20 * u); o.material.opacity = .26 * this.heat * Math.sin(Math.PI * u); });
  }
  // Щиты и крышка: их сдвигают и Сергей, и камера игрока на пути вниз (t).
  static hatch(b, t) {
    const h = smooth(0, 1, b.galley?.open || 0), low = Math.max(smooth(.095, .39, t), h);
    b.slider.position.z = -HATCH.slide * Math.max(smooth(.09, .43, t), h); b.boards.position.y = -.78 * low; b.boards.visible = low < .999;
  }
  reset() {                               // мгновенно вернуть всё на место
    const { crew: c, me: m } = this.b; this.on = false; this.run = null; this.open = this.want = this.heat = 0; this.sit = 1; this.down = this.turn = this.lean = this.leanTo = this.nod = this.nodTo = this.yaw = this.yawTo = this.see = this.seeTo = 0;
    for (const h of this.hands) { h.goal = null; h.hold = h.k = 0; h.f = 1; for (const i of h.items) i.o.removeFromParent(); h.items = []; }
    this.shelf.clear(); this.food.clear(); for (const M of [...this.dirty, ...(this.fresh || []).map(M => M.g)]) M.removeFromParent(); this.dirty = []; this.fresh = []; this.use = this.blade = null; c.bot.visible = c.mug.visible = true; if (this.taken?.mine) m.has = true; this.taken = null; this.b.cleared = false; this.spoon.visible = this.pan.visible = this.pot.visible = this.chop.visible = false; if (this.b.shell.visible) Galley.hatch(this.b, 0);
  }

  // --- сценарии ---
  *wait(t) { for (let s = 0; s < t; s += this.dt) yield; }
  *turnTo(name, to, t) { const a = this[name]; for (let s = 0; s < t;) { s += this.dt; this[name] = lerp(a, to, smooth(0, 1, s / t)); yield; } this[name] = to; }
  *steps(name, to, t) { const a = this[name]; for (let s = 0; s < t;) { s += this.dt; const u = clamp(s / t, 0, 1); this[name] = lerp(a, to, u - Math.sin(2 * Math.PI * u) / (2 * Math.PI) * .78); yield; } this[name] = to; }
  *clearWay() { for (let s = 0; s < 14 && this.d.inWay?.(); s += this.dt) yield; }
  *descend(t = 4.65) { this.look(null); this.nodTo = .30; this.leanTo = .06; yield* this.clearWay(); yield* this.steps('down', 1, t); this.nodTo = 0; this.leanTo = 0; }
  *climb(t = 4.65) { yield* this.clearWay(); this.look(null); this.nodTo = .10; this.leanTo = .10; yield* this.steps('down', 0, t); this.leanTo = 0; }
  look(p) { if (p) { this.focus.set(...p); this.seeTo = 1; } else this.seeTo = 0; }

  *rise() { this.want = 1; yield; while (this.b.crew.wk > 0 || this.b.crew.tug.on) yield; this.hands.forEach(h => this.set(h, { type: 'free' }, 1.2)); yield* this.turnTo('sit', 0, 1.96); }
  // Со столика: бутылка в левую руку, бокалы в правую. С кем сидит за столом, тот отдаёт и свой.
  *gather(all) {
    const { crew: c, me: m } = this.b, [L, R] = this.hands; yield* this.rise();
    const st = c.seat.matrix, V = THREE.Vector3, ty = TBL.y - c.seat.position.y;
    const at = o => o.position.clone().setY(ty).applyMatrix4(st), bot = at(c.bot), mug = at(c.mug);      // после смены мест посуда может стоять чуть в стороне
    this.leanTo = .52; this.nodTo = .28; this.look([0, TBL.y, TBL.z]);
    this.home = { bot, mug, mine: null }; this.reach(L, 'fist', bot, .95, .05, .150);
    if (all && m.sit && m.dn === 1 && m.sp === 1 && m.has && !m.act) { const p = new V(DESK.x, DESK.y, DESK.z).copy(m.mug.position); this.leanTo = .72; this.reach(R, 'fist', p, 1.05, .05, MUG.hold); yield* this.wait(1.05); this.home.mine = p; this.grab(R, m.mug, 'glass'); m.has = false; m.mug.visible = false; this.lift(R, .5); yield* this.wait(.35); this.leanTo = .52; }
    else yield* this.wait(.95);
    this.grab(L, c.bot, 'bottle'); c.bot.visible = false; c.slip.bot.set(0, 0, 0); this.lift(L, .9);
    if (all) { this.reach(R, 'fist', this.home.mine ? mug.clone().sub(this.v[0].set(.033, 0, .068)) : mug, .8, .04, MUG.hold); yield* this.wait(.8); this.grab(R, c.mug, 'glass'); c.mug.visible = false; c.slip.mug.set(0, 0, 0); }
    this.b.cleared = true; this.taken = { mine: !!this.home.mine, all }; this.leanTo = .05; this.hold(L); if (all) this.hold(R); else this.free(R); yield* this.wait(.75);
  }
  // Внизу лицом к корме: бутылка на правой тумбе, бокалы на левой.
  *stow() {
    const [L, R] = this.hands; this.leanTo = .25; this.nodTo = .35; this.look(SHELF); this.put(L, FLASK_AT, .95); if (R.items.length) this.put(R, CUPS_AT, .95); yield* this.wait(1.0); this.drop(L, this.shelf); this.drop(R, this.shelf); this.free(L); this.free(R); this.leanTo = 0; yield* this.wait(.55); this.look(null);
  }
  *pick(kind) {                           // забрать с тумб бутылку или термос и бокалы
    const [L, R] = this.hands, S = this.shelf.children, bot = S.filter(o => o.name === 'bottle'), cups = S.filter(o => o.name === 'glass'); this.leanTo = .25; this.nodTo = .35; this.look(SHELF);
    this.reach(L, 'fist', new THREE.Vector3(...FLASK_AT), .85, .05, .150); if (cups.length) this.reach(R, 'fist', new THREE.Vector3(...CUPS_AT), .85, .05, MUG.hold); yield* this.wait(.88);
    for (const o of bot) this.grab(L, o, 'bottle', true); for (const o of cups) this.grab(R, o, 'glass', true); this.hold(L); if (cups.length) this.hold(R); this.leanTo = 0; yield* this.wait(.7);
  }
  // Новая бутылка или термос стоят в шкафчике. Пока Сергей на палубе, на тумбе уже ждёт нужное.
  swapDrink(kind) {
    const { crew: c } = this.b, was = this.kind.crew; if (kind !== was || this.stock < .5) { this.stock = 1; this.pour('crew', kind); c.level = Math.max(c.level, .85); }
    if (this.taken?.mine && this.kind.me !== kind) { this.pour('me', kind); this.b.me.level = .85; }
    for (const o of [...this.shelf.children]) { const src = o.userData.src, n = this.copy(src, o.name); n.position.copy(o.position); o.removeFromParent(); this.shelf.add(n); }
  }
  *serveDrinks() {                        // вернуть всё на столик
    const { crew: c, me: m } = this.b, [L, R] = this.hands, H = this.home, mine = R.items.find(i => i.src === m.mug), own = R.items.find(i => i.src === c.mug); this.leanTo = .52; this.nodTo = .28; this.look([0, TBL.y, TBL.z]);
    const st = c.seat.matrix, ty = TBL.y - c.seat.position.y; H.bot.set(.116, ty, .385).applyMatrix4(st); H.mug.set(-.085, ty, .375).applyMatrix4(st);
    this.put(L, H.bot.toArray(), 1.1); if (own) this.put(R, mine ? H.mug.clone().sub(this.v[0].set(.074, 0, .013)).toArray() : H.mug.toArray(), 1.1); yield* this.wait(1.15);
    c.slip.bot.set(0, 0, 0); if (own) c.slip.mug.set(0, 0, 0); this.drop(L, null); c.bot.visible = true; this.free(L); if (own) { this.drop(R, null, own); c.mug.visible = true; }
    if (mine && m.sit && m.sp === 1 && !m.has) { this.leanTo = .72; this.put(R, [DESK.x, DESK.y, DESK.z], .9); yield* this.wait(.95); m.desk = null; Object.assign(MINE, DESK); m.has = true; m.act = null; }
    this.drop(R, null); this.free(R); this.taken = null; this.b.cleared = false; this.leanTo = 0; this.look(null); this.nodTo = 0; yield* this.wait(.45);
  }
  *back() { this.want = this.taken ? 1 : 0; for (const h of this.hands) this.set(h, null, .9); yield* this.turnTo('sit', 1, 1.96); }

  *meal(key, mine, call) {
    const { me: m } = this.b, side = Math.sign(this.b.crew.k) || 1, hot = FARE[key].by !== 'bite' && key !== 'board'; for (const o of this.dirty) o.removeFromParent(); this.dirty = [];
    yield* this.gather(true); yield* this.descend(); yield* this.stow();
    let dishes = [];
    if (!this.hurry) {
      yield* this.turnTo('turn', -1, 1.18);
      const M = new Fare(key), pot = M.F.by === 'spoon' ? this.pot : this.pan, tool = hot ? pot : this.chop; dishes = [M]; this.fresh = [M];
      M.g.visible = true; M.food.visible = false; M.g.position.set(-.71, TOP, .372); for (const n in M.tools) M.tools[n].visible = false; this.show(M.g);
      const extra = mine ? new Fare(mine) : null; if (extra) { this.fresh.push(extra); extra.g.visible = true; extra.food.visible = false; extra.g.position.set(-.525, TOP + .001, .372); for (const n in extra.tools) extra.tools[n].visible = false; this.show(extra.g); }
      this.root.add(M.g); if (extra) this.root.add(extra.g);
      tool.visible = true; this.fill(key, hot); this.spoon.visible = hot;
      yield* hot ? this.stir(tool, hot ? 15 : 0, () => call?.(M.F.name), m) : this.slice(9, () => call?.(M.F.name), m);
      // порции: рулевому накрываем, только если он сел за столик
      const two = extra && m.sit && !this.hurry; if (extra && !two) { extra.g.removeFromParent(); } else if (extra) dishes.push(extra);
      if (this.hurry) { dishes.forEach(D => D.g.removeFromParent()); dishes = []; }
      for (const D of dishes) yield* this.dishUp(D, tool, hot, D === dishes[dishes.length - 1]);
      tool.visible = this.spoon.visible = false; this.food.clear(); this.heat = 0; this.use = this.blade = null; this.leanTo = 0;
      const [L, R] = this.hands, own = side > 0 ? L : R, other = side > 0 ? R : L;
      if (dishes.length) {
        this.leanTo = .46; this.nodTo = .4; this.free(other); this.reach(own, 'dish', dishes[0].g.position, .8, .05); yield* this.wait(.82); this.grab(own, dishes[0].g, 'dish', true, dishes[0]); this.hold(own); yield* this.wait(.45);
        if (dishes[1]) { this.reach(other, 'dish', dishes[1].g.position, .75, .06); yield* this.wait(.78); this.grab(other, dishes[1].g, 'dish', true, dishes[1]); this.hold(other); }
        this.leanTo = 0; yield* this.wait(.35);
      }
      yield* this.turnTo('turn', 0, 1.0);
    }
    if (!dishes.length) { yield* this.pick(); yield* this.climb(); yield* this.serveDrinks(); yield* this.back(); return; }
    yield* this.climb();
    // Накрывает: тарелка Сергея ляжет у его скамьи, вторая напротив.
    const [L, R] = this.hands, E = this.d; this.leanTo = .60; this.nodTo = .32; this.look([0, TBL.y, TBL.z]);
    const where = h => [h.s * PLACE.x, TBL.y + .0005, TBL.z + PLACE.z];
    for (const h of this.hands) if (h.items.length) { this.put(h, where(h), 1.15); const own = h.items[0].fare === dishes[0]; h.items[0].face = own ? -side * 1.26 : m.g.rotation.y; } else this.free(h);
    yield* this.wait(1.2);
    for (const h of this.hands) this.drop(h, this.b.g); this.free(L); this.free(R);
    for (const D of dishes) { D.brought = true; D.side = D === dishes[0] ? side : -side; }
    this.leanTo = 0; this.look(null); this.nodTo = 0; yield* this.wait(.35); this.fresh = []; E.crew.serve(dishes[0]);
    if (dishes[1]) { if (m.sit) E.me.serve(dishes[1]); else E.spare = dishes[1]; }
    yield* this.back();
  }
  *tidy(kind) {                           // после еды: посуда вниз, напитки наверх
    yield* this.rise(); const D = this.d, [L, R] = this.hands, list = [D.crew, D.me].filter(e => e.meal?.brought).map(e => e.meal); if (D.spare) list.push(D.spare); D.spare = null; list.sort((a, b) => b.g.position.x - a.g.position.x);
    if (list.length) {
      this.leanTo = .60; this.nodTo = .32; this.look([0, TBL.y, TBL.z]); const pair = list.length > 1 ? [[L, list[0]], [R, list[1]]] : [[list[0].g.position.x > 0 ? L : R, list[0]]];
      for (const [h, M] of pair) this.reach(h, 'dish', M.g.position, 1.0, .05); yield* this.wait(1.03);
      for (const [h, M] of pair) { for (const e of [D.crew, D.me]) if (e.meal === M) e.gone(); this.grab(h, M.g, 'dish', true, M); this.hold(h); } for (const h of this.hands) if (!h.items.length) this.free(h); this.leanTo = 0; yield* this.wait(.6);
    }
    yield* this.descend(); for (const o of this.dirty) o.removeFromParent(); this.dirty = [];
    if (list.length) { yield* this.turnTo('turn', 1, 1.18); this.leanTo = .42; this.nodTo = .35; this.hands.forEach((h, i) => { if (h.items.length) this.put(h, [SINK.x - .02 + i * .02, TOP + .003 + i * .014, SINK.z + (i ? -.03 : .03)], .9); }); yield* this.wait(.95); for (const h of this.hands) { for (const i of h.items) this.dirty.push(i.o); this.drop(h, this.root); this.free(h); } this.leanTo = 0; yield* this.wait(.3); }
    this.swapDrink(kind); if (list.length) yield* this.turnTo('turn', 0, .95);
    yield* this.pick(); yield* this.climb(); yield* this.serveDrinks(); yield* this.back();
  }
  *supply(kind) { yield* this.gather(kind !== this.kind.crew); yield* this.descend(); yield* this.stow(); this.stock = 0; this.swapDrink(kind); yield* this.wait(.5); yield* this.pick(); yield* this.climb(); yield* this.serveDrinks(); yield* this.back(); }

  // --- у плиты ---
  fill(key, hot) {                        // еда в сковороде, в кастрюле или на доске
    this.food.clear(); const D = self.FOOD[key], F = FARE[key]; let g;
    if (!hot) { g = Fare.group(Fare.get(key === 'apple' ? 'apple.food' : 'board.kinds.bread')); if (key === 'apple') g.position.y = -.0005; g.position.set(BOARD.x - .01, TOP + .076, BOARD.z - .03); this.knife = Fare.ware('knife'); this.knife.position.set(BOARD.x + .05, TOP + .08, BOARD.z - .06); this.food.add(this.knife); }
    else {
      if (D.pieces) { g = new THREE.Group(); D.pieces.forEach((p, i) => { const o = Fare.group(Fare.get(key + '.kinds.' + p.of)); o.position.fromArray(p.pos); o.quaternion.fromArray(p.rot); if (i < 10) g.add(o); }); } else g = Fare.group(Fare.get(key + '.food'));
      const soup = F.by === 'spoon'; g.scale.set(soup ? 1.5 : 1.28, soup ? 1 : .8, soup ? 1.5 : 1.28); g.position.set(STOVE.x, TOP + .056 + (soup ? .030 : .004), STOVE.z);
    }
    this.stuff = g; this.food.add(g); this.show(this.food);
  }
  show(g) { g.traverse(o => { o.layers.set(1); o.frustumCulled = false; }); }
  // Мешает лопаткой, придерживая ручку; иногда встряхивает сковороду и поглядывает наружу.
  *stir(tool, time, call, m) {
    const [L, R] = this.hands, C = new THREE.Vector3(STOVE.x, TOP + .070, STOVE.z), tip = C.clone(), axis = new THREE.Vector3(), base = tool.position.clone(); let called = 0, waited = 0;
    const grip = { p: new THREE.Vector3(), axis }; const aim = () => { axis.set(.52, .82, -.20 + (C.z - tip.z) * 1.2).normalize(); grip.p.copy(tip).addScaledVector(axis, .205); };
    aim(); this.utensil(this.spoon, tip, axis, false); this.leanTo = .27; this.nodTo = .30; this.look([STOVE.x, TOP + .06, STOVE.z]); this.stick(R, grip, .9); this.pull(L, tool, .8); yield* this.wait(.92); this.use = { h: R, tip, axis };
    for (let t = 0; t < time + waited && !this.hurry; t += this.dt) {
      this.heat = Math.min(1, this.heat + this.dt / 2);
      // Чередуем размешивание по кругу и проход вдоль стенки.
      // Перед встряхиванием сковороды лопатка уже поднята.
      const a = t * 2.85 + .48 * Math.sin(1.7 * t), phase = t % 6.3 - 4.6;
      const r = (.042 + .014 * Math.sin(t * .9)) * smooth(0, .5, t);
      const toss = tool === this.pan ? smooth(0, .28, phase) * (1 - smooth(.84, 1.14, phase)) : 0;
      const sh = toss * Math.sin(phase * 11);
      const lift = tool === this.pan ? smooth(-.38, .05, phase) * (1 - smooth(1.09, 1.52, phase)) : 0;
      tool.position.set(base.x + .022 * sh, base.y + .012 * toss, base.z); if (this.stuff) { this.stuff.position.x = STOVE.x + .022 * sh; this.stuff.position.y = base.y + (tool === this.pot ? .030 : .004) + .012 * toss; if (tool === this.pot) this.stuff.rotation.y = -t * .5; else this.stuff.rotation.y = .25 * Math.sin(t * .7); }
      tip.set(C.x + Math.cos(a) * r * (1 - lift),
        C.y + (tool === this.pot ? .012 : 0) + .10 * lift + .006 * (1 - Math.cos(a)),
        C.z + Math.sin(a) * r * (1 - lift) - .05 * lift);
      this.leanTo = .264 + .027 * Math.sin(a) - .04 * lift;
      aim();
      // выглядывает из люка: на рулевого и на воду
      const out = t % 8 > 5.8; this.nodTo = out ? .22 : .30; this.yawTo = out ? .85 : 0; this.seeTo = out ? 0 : 1;
      if (!called && t > time - 3) { called = 1; if (!m.sit) { call?.(); waited = 8; } } if (called && waited && m.sit && m.dn === 1) waited = Math.min(waited, Math.max(0, t - time) + .5);
      yield;
    }
    this.yawTo = 0; this.nodTo = .3; tool.position.copy(base);
  }
  // Режет хлеб, сыр или яблоко на доске, которой закрыта плита.
  *slice(time, call, m) {
    const [L, R] = this.hands, y = TOP + .085;
    const rest = new THREE.Vector3(BOARD.x - .082, y, BOARD.z - .105);
    const tip = rest.clone(), axis = new THREE.Vector3(1, 0, 0), grip = { p: new THREE.Vector3(), axis, flat: true };
    let called = 0, waited = 0;
    const aim = () => { grip.p.copy(tip).addScaledVector(axis, .150); }; aim(); this.utensil(this.knife, tip, axis, true); this.leanTo = .30; this.nodTo = .36; this.look([BOARD.x, y, BOARD.z]);
    this.stick(R, grip, .9); this.press(L, new THREE.Vector3(BOARD.x + .01, y + .035, BOARD.z + .075), .8); yield* this.wait(.92); this.blade = { h: R, tip, axis };
    for (let t = 0; t < time + waited && !this.hurry; t += this.dt) {
      // Смещаем нож к следующему срезу, когда лезвие приподнято.
      const cycle = Math.max(0, t - .4) / 1.05, u = cycle % 1, cut = Math.sin(Math.PI * smooth(0, .8, u));
      const entry = smooth(0, .4, t), slice = Math.floor(cycle) + smooth(.8, 1, u);
      tip.set(BOARD.x - .06 + .032 * Math.sin(2 * Math.PI * u), y + .041 * (1 - cut),
        BOARD.z - .034 - .022 * Math.cos(slice * .92)).lerp(rest, 1 - entry);
      axis.set(1, entry * (.10 + .14 * (1 - cut)), -.08 * entry).normalize(); aim();
      // Во время реза взгляд остаётся на лезвии.
      this.nodTo = .32 + .045 * cut;
      this.leanTo = .283 + .025 * cut;
      if (!called && t > time - 3) { called = 1; if (!m.sit) { call?.(); waited = 6; } } if (called && waited && m.sit && m.dn === 1) waited = Math.min(waited, Math.max(0, t - time) + .5);
      yield;
    }
    this.yawTo = 0;
    const from = tip.clone(), dir = axis.clone();
    for (let t = 0; t < .55;) {
      t += this.dt;
      const u = smooth(0, .55, t);
      tip.lerpVectors(from, rest, u); tip.y += .045 * Math.sin(Math.PI * u);
      axis.set(1, 0, 0).lerp(dir, 1 - u).normalize(); aim(); yield;
    }
    this.blade = null;
  }
  *portion(food, size, duration) {
    const start = food.scale.x;
    for (let t = 0; t < duration;) {
      t += this.dt;
      food.scale.setScalar(lerp(start, size, smooth(0, duration, t)));
      yield;
    }
  }
  *dishUp(D, tool, hot, last) {           // со сковороды на тарелку
    const [L, R] = this.hands, P = D.g.position, F = D.food; F.visible = true; F.scale.setScalar(.01); this.show(D.g); this.look([P.x, P.y, P.z]); this.nodTo = .34; this.leanTo = .35;
    for (let n = 0; n < 2; n++) {
      if (hot && this.use) {
        const { tip, axis } = this.use, a = tip.clone(), b = new THREE.Vector3(P.x, TOP + .075, P.z), c = new THREE.Vector3(STOVE.x, TOP + .08, STOVE.z);
        const g = R.goal.grip, go = function* (from, to, t) { for (let s = 0; s < t; s += this.dt) { const u = smooth(0, 1, s / t); tip.lerpVectors(from, to, u);
          tip.y += (tool === this.pot ? .157 : .084) * Math.sin(Math.PI * u);
          axis.set(.46, .84, .10).normalize(); g.p.copy(tip).addScaledVector(axis, .205); yield; } }.bind(this);
        yield* go(a, c, .3); yield* go(c, b, .55); yield* this.portion(F, n ? 1 : .62, .28); yield* go(b, c, .45); if (this.stuff && last) this.stuff.scale.multiplyScalar(n ? .01 : .7);
      } else { this.press(R, new THREE.Vector3(BOARD.x, TOP + .11, BOARD.z - .03), .45); yield* this.wait(.45); this.press(R, new THREE.Vector3(P.x, TOP + .075, P.z), .5); yield* this.wait(.5); yield* this.portion(F, n ? 1 : .7, .28); }
    }
    for (const k in D.tools) D.tools[k].visible = true; if (last) { this.use = null; this.stuff?.removeFromParent(); this.free(L); }
  }

  // --- руки ---
  set(h, goal, dur, arc = 0) { h.goal = goal; h.f = 0; h.dur = dur; h.arc = arc; h.from.p.copy(h.cur.p); h.from.q.copy(h.cur.q); }
  free(h) { this.set(h, { type: 'free' }, .6, .045); }
  hold(h, dur = .8) { this.set(h, { type: h.items[0]?.type === 'dish' ? 'dish' : 'fist', carry: true, up: h.items[0]?.up || 0 }, dur, .03); }
  lift(h, dur) { this.hold(h, dur); }
  reach(h, type, p, dur, arc = 0, up = 0) { this.set(h, { type, p, up }, dur, arc); }      // p в осях лодки: низ предмета, который берёт
  put(h, p, dur) { const i = h.items[0]; this.set(h, { type: i.type === 'dish' ? 'dish' : 'fist', p: new THREE.Vector3(...p), up: i.up, put: true }, dur, .07); }
  stick(h, grip, dur) { this.set(h, { type: 'stick', grip }, dur, .04); }
  pull(h, tool, dur) { this.set(h, { type: 'handle', tool }, dur, .04); }
  press(h, p, dur) { this.set(h, { type: 'press', p }, dur, .04); }
  copy(src, name) { const o = src.clone(); o.name = name; o.userData = { src }; o.visible = true; this.show(o); return o; }
  // Предмет переходит в руку: на время переноса это отдельная копия, у блюда сама посуда.
  grab(h, src, type, move, fare) {
    const o = move ? src : this.copy(src, type), b = this.b; b.g.updateMatrixWorld(true); if (!move) { src.updateWorldMatrix(true, false); }
    const m = this.M.copy(b.g.matrixWorld).invert().multiply(src.matrixWorld), p = new THREE.Vector3(), q = new THREE.Quaternion(); m.decompose(p, q, this.v[0]); b.g.add(o); o.position.copy(p); o.quaternion.copy(q); if (!move) o.scale.set(1, 1, 1);
    h.items.push({ o, type, fare, src: move ? src.userData.src || src : src, was: p, wq: q, mix: 0, up: type === 'bottle' ? .150 : type === 'glass' ? h.goal?.up || MUG.hold : 0, slot: h.items.length }); if (fare) h.items[0].yaw = 0;
  }
  drop(h, parent, only) {
    for (const i of only ? [only] : [...h.items]) { h.items.splice(h.items.indexOf(i), 1); if (!parent) { i.o.removeFromParent(); continue; } if (h.goal?.p && i.slot === 0) i.o.position.copy(h.goal.p); else if (h.goal?.p) { i.o.position.copy(h.goal.p); i.o.position.z += .013 * i.slot; i.o.position.x += .074 * i.slot; } if (i.type !== 'dish') i.o.quaternion.identity(); parent.add(i.o); }
  }
  goalOf(h, out) {                        // запястье и поворот кисти в осях фигуры
    const G = h.goal, s = h.s, v = this.v, gi = this.b.crew.gi, r = h.items[0]?.type === 'bottle' || G.up > .1 ? BOT.r : this.kind.crew === 'tea' ? .031 : .006;
    if (G.type === 'free') { out.q.setFromEuler(this.e.set(.55, -s * .25, s * .15)); out.p.set(s * lerp(.205, .12, this.slim), .10, .16); return h.at.copy(out.p); }
    if (G.type === 'fist' || G.type === 'dish') {
      const p = v[0]; if (G.carry) { const c = CARRY[G.type]; const n = this.slim, dish = G.type === 'dish'; p.set(s * lerp(c[0], dish ? .02 : .085, n), c[1], c[2] - .05 * Math.max(n, 1.5 * smooth(.6, .85, this.down) * (1 - Math.abs(this.turn)))); if (dish && s > 0) { p.y += .035 + .065 * n; p.z += .035; } p.x += (dish ? .002 : -.015) * n; } else p.copy(G.p).applyMatrix4(gi);
      if (G.type === 'fist') { p.y += G.up; h.at.copy(p); out.q.setFromAxisAngle(v[1].set(0, 1, 0), -s * .45); return this.b.crew.grip(out.p, p, out.q, s, r); }
      return Galley.rim(h, p, out, G.carry ? this.slim : 0);
    }
    if (G.type === 'press') { h.at.copy(G.p).applyMatrix4(gi); out.q.setFromEuler(this.e.set(.5, -s * .4, s * 1.1)); return out.p.copy(h.at).sub(v[1].set(-s * .02, -.02, .13).applyQuaternion(out.q)); }
    // палка в кулаке: лопатка, нож или ручка сковороды. y кисти вдоль неё, к большому пальцу
    const y = v[1], z = v[2], x = v[3], p = v[0];
    if (G.type === 'handle') { p.copy(G.tool.position); p.x += G.tool === this.pan ? .235 : .225; p.y += G.tool === this.pan ? .046 : .094; y.set(-1, -.09, 0); z.set(0, -.86, -.5); }
    else { p.copy(G.grip.p); if (G.grip.flat) { y.copy(G.grip.axis).negate(); z.set(-.35, -.86, .5); } else { y.copy(G.grip.axis); z.set(-.80, -.35, .45); } }
    p.applyMatrix4(gi); h.at.copy(p); y.transformDirection(gi); z.transformDirection(gi); z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z); out.q.setFromRotationMatrix(this.M.makeBasis(x, y, z)); return this.b.crew.grip(out.p, p, out.q, s, .008);
  }
  // Держит посуду за край: c середина посуды в осях фигуры.
  static rim(h, c, out, slim) {
    const s = h.s, r = .080, W = Galley.w || (Galley.w = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion() }); h.at.set(c.x + s * r * .97, c.y + RIM_HEIGHT, c.z - r * .30);
    out.q.setFromRotationMatrix(W.m.makeBasis(W.a.set(s * .28, .96, 0).normalize().multiplyScalar(s), W.b.set(-s * .96, .28, 0).normalize(), W.c.set(0, 0, 1)));
    out.q.premultiply(W.q.setFromAxisAngle(W.a.set(0, 1, 0), -s * lerp(.75, .40, slim))).multiply(W.q.setFromAxisAngle(W.a.set(1, 0, 0), .16)); return out.p.copy(h.at).sub(W.a.set(-s * .030, .020, .098).applyQuaternion(out.q));
  }
  // Вызывает фигура перед расчётом руки, как и едок в meal.js.
  hand(a, w, q, pole) {
    const h = this.hands[a.s > 0 ? 0 : 1]; if (!h.goal && h.f >= 1) { h.cur.p.copy(w); h.cur.q.copy(q); h.k = 0; return null; }
    const f = smooth(0, 1, h.f); if (h.goal) this.goalOf(h, h.out); else { h.out.p.copy(w); h.out.q.copy(q); h.at.copy(w); }
    h.k = h.goal ? 1 : 1 - f; w.lerpVectors(h.from.p, h.out.p, f); w.y += h.arc * 4 * f * (1 - f); q.slerpQuaternions(h.from.q, h.out.q, f);
    // В узком проходе отводим ладонь от стенки, прежде чем разжать
    // пальцы. Над тумбой локоть остаётся на уровне края посуды.
    const low = smooth(.86, 1, this.down), turn = Math.abs(this.turn);
    if (h.goal?.type === 'free' || h.goal?.type === 'fist') w.z -= .085 * low * (1 - turn) * 4 * f * (1 - f);
    if (pole && h.goal?.type === 'dish') {
      const touch = h.goal.carry ? 1 - f : f;
      pole.lerp(this.v[3].set(-h.s * .18, .46, -.85), low * turn * smooth(0, .56, touch));
    }
    if (low > 0) {
      // У шкафа кисть идёт поверх бортика и разворачивается
      // внутрь раньше локтя. Проходим на расстоянии от косяка.
      const pos = this.v[2].copy(w).applyMatrix4(this.b.crew.g.matrix);
      const near = low * smooth(.268, .412, Math.abs(pos.x));
      pos.z -= near * Math.max(0, pos.z - .681);
      pos.y += near * Math.max(0, TOP + .106 - pos.y);
      w.copy(pos).applyMatrix4(this.b.crew.gi);
      if (pole && h.s * this.turn < 0) {
        const back = low * turn;
        pole.lerp(this.v[3].set(-h.s * .27, h.goal?.type === 'dish' ? .11 : -.16, -.8), back);
      }
    }
    if (this.sit > 0) {
      const pos = this.v[2].copy(w).applyMatrix4(this.b.crew.g.matrix);
      const near = (1 - smooth(.23, .33, Math.abs(pos.x))) * smooth(1.25, 1.4, pos.z);
      w.y += near * Math.max(0, TBL.y + .106 - pos.y);
    }
    h.grip = h.goal && h.goal.type !== 'free' ? smooth(.6, 1, f) : 0; return h;
  }
  after(a, w, q, dt) {
    const h = this.hands[a.s > 0 ? 0 : 1], man = this.b.crew.man; if (!h.k) return; const T = h.goal?.type, tea = this.kind.crew === 'tea';
    h.cur.p.copy(w); h.cur.q.copy(q);
    const C = T === 'dish' ? [.30, .34, .40, .46, .30] : T === 'fist' ? h.goal.up > .1 || tea ? [.72, .76, .80, .82, .45] : [1.05, 1.15, 1.25, 1.30, .60] : T === 'stick' || T === 'handle' ? [1.0, 1.08, 1.12, 1.15, .62] : T === 'press' ? [.55, .62, .66, .70, .50] : [.30, .36, .42, .48, .25];
    for (let i = 0; i < 5; i++) h.curl[i] += (C[i] - h.curl[i]) * (1 - Math.exp(-dt * 10)); man.curl(a.k, h.curl);
    const g = this.b.crew.g, v = this.v, wrist = v[4].copy(w), gy = g.rotation.y;
    for (const i of h.items) {
      i.mix = Math.min(1, i.mix + dt / .28); const p = v[5];
      if (i.type === 'dish') { p.set(-h.s * .030, .020, .098).applyQuaternion(q).add(wrist); p.x -= h.s * .0776; p.y -= RIM_HEIGHT; p.z += .024; }
      else { const r = i.type === 'bottle' ? BOT.r : tea ? .031 : .006; p.set(-h.s * (.022 + r), 0, .062 + .075 * i.slot).applyQuaternion(q).add(wrist); p.y -= i.up; }
      p.applyMatrix4(g.matrix); const Y = v[6].set(0, 1, 0), near = h.goal?.put ? smooth(.2, 1, h.f) : 0, yaw = i.type === 'dish' ? i.face != null ? gy + wrapPi(i.face - gy) * near : gy : 0; this.q[2].setFromAxisAngle(Y, yaw);
      const k = smooth(0, 1, i.mix); i.o.position.lerpVectors(i.was, p, k); i.o.quaternion.slerpQuaternions(i.wq, this.q[2], k); if (i.fare) this.d.crew.layTools(dt, i.fare);
      if (near > 0) {
        const to = v[7].copy(h.goal.p);
        if (i.slot) to.add(v[8].set(.074, 0, .013));
        i.o.position.lerp(to, smooth(.7, 1, near));
      }
    }
    const held = this.use || this.blade;
    if (held?.h === h) {
      // После ограничения угла запястья ось ладони слегка поворачивается.
      // Держим прибор между пальцами и точкой контакта на доске или в посуде.
      const axis = v[7].set(-h.s * .030, 0, .062).applyQuaternion(q).add(w)
        .applyMatrix4(g.matrix).sub(held.tip).normalize();
      this.utensil(this.blade ? this.knife : this.spoon, held.tip, axis, !!this.blade);
    }
  }
  utensil(o, tip, axis, knife) {
    const [z, x, y] = this.v;
    if (knife) {
      z.copy(axis).negate(); x.crossVectors(y.set(0, 1, 0), z).normalize(); y.crossVectors(z, x);
      o.quaternion.setFromRotationMatrix(this.M.makeBasis(x, y, z));
      o.position.copy(tip).addScaledVector(axis, .118); // режущий конец в 118 мм от центра рукояти
    } else {
      o.quaternion.setFromUnitVectors(y.set(0, 1, 0), axis);
      o.position.copy(tip);
    }
  }

  // --- тело ---
  // В проёме тесно: плечи разворачивает боком, локти и ношу прижимает к себе. 0 на палубе и внизу, 1 на трапе.
  get slim() { return this.sit > 0 ? 0 : smooth(.10, .32, this.down) * (1 - smooth(.86, 1, this.down)); }
  get twist() { return .72 * this.slim; }
  place(p, r) {                           // таз фигуры: от прохода у столика по трапу вниз
    if (this.sit > 0) {
      p.z += .07 * this.lean;
      return;
    }
    const N = WAY.length - 1, u = clamp(this.down, 0, 1) * N, i = Math.min(N - 1, Math.floor(u)), t = u - i, W = j => WAY[clamp(j, 0, N)], cat = n => { const [a, b, c, d] = [W(i - 1)[n], W(i)[n], W(i + 1)[n], W(i + 2)[n]]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    // Подгибаем колени при наклоне. Внизу переносим вес на ногу у
    // тумбы, чтобы достать до дальней тарелки и пройти под подволоком.
    const tn = this.turn, low = smooth(.85, 1, this.down);
    const reach = smooth(.04, .38, this.lean), turn = Math.abs(tn);
    const bend = low * lerp(.089 * reach, .217, turn) +
      (1 - this.down) * .076 * smooth(.14, .50, this.lean);
    p.set(tn * lerp(-.095, .062, reach), cat(1) - bend, cat(0) + .006 * turn + .021 * this.lean * (1 - this.down));
    r.y = tn * Math.PI / 2;
  }
  foot(s, F, step) {                      // s: 1 левая, −1 правая; F уже стоит там, где стоя у столика
    const d = this.down;
    if (d <= 0) return;
    // Стоим лицом к кокпиту. На спуске сначала отводим пятку
    // от края верхней ступени. При подъёме тот же шаг идёт обратно.
    if (s < 0) {
      step(F, d, .012, .18, -.083, .655, .815, .255);
      step(F, d, .42, .57, -.083, .288, .598, .155);
      step(F, d, .74, .88, -.096, -.104, .363, .057);
    } else {
      step(F, d, .16, .37, .073, .477, .686, .34);
      step(F, d, .58, .731, .084, .11, .511, .093);
      step(F, d, .87, .998, .105, -.104, .355, .036);
    }
    // Приставляем носок на переднюю часть проступи, чтобы он
    // не оказался под следующей ступенью, когда опускается пятка.
    const inset = s < 0 ? smooth(.39, .475, d) * (1 - smooth(.72, .87, d))
      : smooth(.245, .322, d) * (1 - smooth(.72, .93, d));
    F.z -= .096 * inset;
    if (s > 0) {
      F.z -= .051 * smooth(.24, .326, d) * (1 - smooth(.57, .70, d));
      F.z -= .042 * smooth(.84, .915, d) * (1 - smooth(.93, 1, d));
    }
    const t = this.turn;
    if (t) {
      const a = Math.abs(t), k = Math.sign(t);
      if (s * k > 0) step(F, a, .015, .52, k * .035, -.104, .336, .042);
      else step(F, a, .44, .99, k * .018, -.104, .455, .048);
    }
  }
}

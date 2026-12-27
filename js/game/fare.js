// Блюда и приборы. Модели лежат в food.js (self.FOOD, его собирает ветка food-3d-models). Здесь они превращаются
// в предметы на столике, которые убывают по мере еды. Размеры в метрах, Y вверх, начало координат под серединой посуды.
// Прибор держат в начале координат, рабочий конец по +Z. Бутерброд и яблоко в руке целиком.
'use strict';
const FARE = {      // by: чем едят; n: сколько раз; r и top: радиус и высота еды в посуде; inside: цвет на срезе; mid: высота середины куска в руке
  eggs: { name: 'яичница', by: 'fork', dish: 'plate', n: 9, r: .062, top: .018, inside: 0xf6efdc },
  oats: { name: 'овсянка с ягодами', by: 'spoon', dish: 'bowl', n: 9, r: .055, top: .036, inside: 0xe6d6b4 },
  syrniki: { name: 'сырники', by: 'fork', dish: 'plate', n: 8, r: .060, top: .030, inside: 0xf7ecc8 },
  borsch: { name: 'борщ', by: 'spoon', dish: 'bowl', n: 10, r: .058, top: .038, inside: 0x8c1420 },
  penne: { name: 'паста', by: 'fork', dish: 'plate', n: 10, r: .062, top: .030, inside: 0xe9a35a },
  fish: { name: 'рыба с картошкой', by: 'fork', dish: 'plate', n: 9, r: .047, top: .032, inside: 0xf7f0e4 },
  pelmeni: { name: 'пельмени', by: 'fork', dish: 'plate', n: 12, r: .058, top: .028, inside: 0xd9b58c },
  sandwich: { name: 'бутерброд', by: 'bite', dish: 'plate', n: 6, mid: .024, box: [.044, .056], inside: 0xe6cf9f },
  apple: { name: 'яблоко', by: 'bite', dish: 'plate', n: 6, mid: .033, size: .072, inside: 0xf4ecc4 },
  board: { name: 'сыр и колбаса', by: 'pick', dish: 'board', n: 8, r: .070, top: .016, inside: 0xf0cf7a }
};
const MEALS = { morning: ['eggs', 'oats', 'syrniki'], day: ['borsch', 'penne'], sunset: ['fish', 'pelmeni'], snack: ['sandwich', 'apple', 'board'] };

class Fare {
  // Готовит модели заранее, по одной за кадр: картинки должны загрузиться до того, как тарелку принесут.
  static warm() {
    if (!self.FOOD) return false; if (!Fare.todo) { Fare.todo = []; for (const k in self.FOOD) { const D = self.FOOD[k]; Fare.todo.push(k + '.food'); for (const n in D.kinds) Fare.todo.push(`${k}.kinds.${n}`); if (D.bite) Fare.todo.push(...(Array.isArray(D.bite[0]) ? D.bite.map((_, i) => `${k}.bite.${i}`) : [k + '.bite'])); } }
    const next = Fare.todo.pop(); if (next) Fare.get(next); return !next;
  }
  // Часть из food.js: 'eggs.food', 'fork.food', 'board.kinds.cheese'. Разбирается один раз, дальше общая геометрия и картинки.
  static get(path) {
    const C = Fare.cache || (Fare.cache = {}); if (C[path]) return C[path];
    const D = path.split('.').reduce((o, k) => o && o[k], self.FOOD), F = FARE[path.split('.')[0]], up = F?.mid || 0;
    const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), u16 = s => new Uint16Array(raw(s).buffer), deq = q => Float32Array.from(u16(q.d), x => q.lo + x / 65535 * (q.hi - q.lo));
    const tex = (u, srgb) => { const t = new THREE.Texture(), im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = u; t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    return C[path] = D.map(p => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(deq(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw(p.nor).buffer), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(deq(p.uv), 2));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(raw(p.idx).buffer), 1)); if (up) g.translate(0, up, 0);
      const m = new THREE.MeshStandardMaterial({ color: p.color ? new THREE.Color(...p.color) : 0xffffff, roughness: p.r ?? .7, metalness: p.metal ?? 0 });
      if (p.map) m.map = tex(p.map, true); if (p.normal) m.normalMap = tex(p.normal); if (p.rough) { m.roughnessMap = tex(p.rough); m.roughness = 1; }
      return [g, m];
    });
  }
  static group(list) {                    // [геометрия, материал] → группа с тенями
    const g = new THREE.Group();
    for (const [geo, mat] of list) { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); }
    return g;
  }
  static ware(name) { return Fare.group(Fare.get(name + '.food')); }

  constructor(key) {
    const F = this.F = FARE[key], D = self.FOOD[key], G = this.g = new THREE.Group(); this.key = key; this.left = 1; this.bites = [];
    this.ware = Fare.ware(F.dish); G.add(this.ware);
    this.u = { eaten: { value: 0 }, bite: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9, 0, 0)) } };
    this.food = new THREE.Group(); G.add(this.food);
    if (key !== 'board') this.food.add(this.body = Fare.group(Fare.get(key + '.food').map(([g, m]) => [g, D.pieces ? m : this.cut(m.clone())])));
    // Пельмени и нарезка лежат поштучно: каждый взятый кусок исчезает с тарелки.
    this.pieces = (D.pieces || []).map(p => { const o = Fare.group(Fare.get(`${key}.kinds.${p.of}`)); o.position.fromArray(p.pos); o.quaternion.fromArray(p.rot); o.scale.setScalar(p.s); o.name = p.of; this.food.add(o); return o; });
    this.tools = {}; if (F.by === 'fork') this.tools = { fork: Fare.ware('fork'), knife: Fare.ware('knife') }; if (F.by === 'spoon') this.tools = { spoon: Fare.ware('spoon') }; if (F.by === 'bite') this.tools = { food: this.food };
    if (D.bite) { const list = key === 'board' ? ['0', '1'].map(i => Fare.group(Fare.get('board.bite.' + i))) : [Fare.group(Fare.get(key + '.bite'))]; this.crumb = new THREE.Group(); this.crumb.add(...list); this.crumb.visible = false; }
    G.visible = false;
  }
  // Какой кусок берут следующим: верхний пельмень, по очереди сыр и колбаса.
  get piece() {
    const of = this.key === 'board' ? ['cheese', 'salami'][(this.count || 0) % 2] : 'pelmen';
    for (let i = this.pieces.length; i--;) if (this.pieces[i].visible && this.pieces[i].name === of) return this.pieces[i];
    return null;
  }
  take() {
    const p = this.piece; if (p) p.visible = false; this.count = (this.count || 0) + 1; this.left = Math.max(0, this.left - 1 / this.F.n);
    if (this.key === 'pelmeni' && this.count >= 4) this.body.visible = false;      // сметана лежала на верхних
    if (this.key === 'board') this.crumb.children.forEach((o, i) => { o.visible = i === (this.count - 1) % 2; });
    if (this.crumb) this.crumb.visible = true;
  }
  // Съеденное: в тарелке граница сдвигается от левого края, у куска в руке вынуты шары укусов. На срезе цвет середины.
  cut(m) {
    const F = this.F, u = this.u; m.side = THREE.DoubleSide; const inner = { value: new THREE.Color(F.inside) }, size = { value: F.r || 0 }, by = F.by, layers = this.key === 'sandwich';
    m.customProgramCacheKey = () => 'fare-' + by + layers;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { eaten: u.eaten, bite: u.bite, inner, size });
      s.vertexShader = 'varying vec3 fareP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfareP = position;');
      const gone = by === 'bite' ? 'for (int i = 0; i < 6; i++) if (distance(fareP, bite[i].xyz) < bite[i].w * (1. + .05 * sin(fareP.y * 900. + fareP.x * 600.))) discard;'
        : by === 'spoon' ? '' : 'if (eaten > .001 && fareP.x + .006 * sin(fareP.z * 190.) + .004 * sin(fareP.z * 470. + 1.) > size * (1.12 - 2.3 * eaten)) discard;';
      // начинка видна там, где откусили: хлеб, ветчина, сыр, зелень
      const fill = layers ? 'float fy = fareP.y + .0012 * sin(fareP.x * 420. + fareP.z * 300.); if (fy > .013 && fy < .031) diffuseColor.rgb = fy < .018 ? vec3(.18, .34, .05) : fy < .024 ? vec3(.745, .314, .27) : vec3(.888, .565, .10);' : '';
      s.fragmentShader = 'varying vec3 fareP; uniform float eaten, size; uniform vec4 bite[6]; uniform vec3 inner;\n' + s.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + gone)
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) { diffuseColor.rgb = inner; ' + fill + ' }');
    };
    return m;
  }
  // Каша и суп опускаются в миске и сужаются вместе с её стенками.
  settle(dt) {
    const e = 1 - this.left, u = this.u.eaten; u.value += clamp(e - u.value, -9, dt * .6);
    if (this.F.by === 'spoon') { const k = u.value; this.food.position.y = -.024 * k; this.food.scale.set(1 - .42 * k, 1, 1 - .42 * k); this.food.visible = k < .985; }
    else if (this.F.by === 'fork' && !this.pieces.length) this.food.visible = u.value < .985;
  }
}

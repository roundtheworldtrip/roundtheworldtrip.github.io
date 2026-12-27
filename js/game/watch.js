// Вахта Сергея. Время здесь игровое. Свежая опасность может прервать разговор,
// а обычное замечание прозвучит только один раз за манёвр.
'use strict';
class Watch {
  constructor() {
    this.time = this.next = this.age = this.brace = 0;
    this.last = {}; this.active = null; this.timers = {};
    this.tack = 0; this.newTack = -Infinity; this.crossed = false; this.scan = 0;
  }
  held(key, test, dt) {
    this.timers[key] = test ? (this.timers[key] || 0) + dt : 0;
    return this.timers[key];
  }
  // Смотрим по фактическому пути, включая снос киля. Через 12 с при ходе
  // 5 узлов яхта пройдёт около 31 м. Учитываем и узкие гряды между отсчётами.
  ahead(s) {
    if (s.aground || s.u < .45) return false;
    const sn = Math.sin(s.psi), cs = Math.cos(s.psi);
    const x = sn * s.u + cs * s.v, z = -cs * s.u + sn * s.v;
    const limit = s.draft + .6;
    for (let t = 0; t <= 12; t += .5) {
      if (-bed(s.x + x * t, s.z + z * t) < limit) return true;
    }
    return false;
  }
  speak(id, line, look, urgent = false) {
    this.active = { id, line, look, urgent };
    this.age = 0;
    this.last[id] = this.time;
    this.next = this.time + (urgent ? 9 : 14);
    return this.active;
  }
  get gaze() {
    if (!this.active) return null;
    return this.age < 1.65 ? this.active.look : 'man';
  }
  step(s, dt, free, ask = false, auto = false) {
    this.time += dt;
    this.age += dt;
    if (this.age >= 3.6) this.active = null;
    this.scan -= dt;
    if (this.scan <= 0 || ask) { this.shallow = this.ahead(s); this.scan = .2; }

    const heel = Math.abs(s.phi) / RAD, angle = Math.abs(s.twa) / RAD;
    const gusting = s.tws > Wind.base * 1.18 && s.tws * KN > 10;
    const gustTime = this.held('gust', gusting, dt);
    const heelTime = this.held('heel', heel > 27, dt);
    const irons = this.held('irons', angle < 30 && s.u < 1.15 && Math.abs(s.r) < .085, dt);
    const flutter = this.held('flutter', angle > 39 && angle < 122 && s.bub.m > .65, dt);
    const turning = Math.abs(s.r) > .05 && s.r * s.twa < 0;
    const gybing = turning && angle > 155 && Math.abs(s.boom) > .72;
    const strain = Math.max(smooth(16, 36, heel), smooth(.12, .48, Math.abs(s.p)),
      smooth(.09, .3, Math.abs(s.r)) * .64, smooth(.4, 1, s.gybe), gybing ? .65 : 0);
    this.brace += (strain - this.brace) * (1 - Math.exp(-dt * (strain > this.brace ? 7 : 2)));
    // Смена галса засчитывается только через нос. Шум у 0° и переход через ±180° не считаем.
    if (angle < 25 && this.tack) this.crossed = true;
    if (angle > 100) this.crossed = false;
    if (angle > 36 && angle < 105) {
      const side = Math.sign(s.twa);
      if (this.crossed && side !== this.tack) this.newTack = this.time;
      this.tack = side;
      this.crossed = false;
    }
    const tack = this.time - this.newTack < 5 && s.u > 1.05 && s.bub.m < .5;
    const fresh = (id, interval) => ask || this.last[id] == null || this.time - this.last[id] >= interval;
    if (s.mooring) return ask ? this.speak('moored', 'Мы в гавани Бонифачо. Поверни штурвал, и отдадим швартов.', 'man') : null;
    if (s.aground) return ask ? this.speak('ground', 'Киль на дне. Снимемся с мели и вернёмся на глубину.', 'sea', true) : null;
    if (this.shallow && !this.minded && fresh('shoal', 18)) return this.speak('shoal', 'Впереди мель! Уводи на глубину.', 'sea', true);
    if (this.shallow || (!ask && this.active?.urgent)) return null;
    if (gybing && fresh('boom', 18)) return this.speak('boom', 'Александр, берегись гика! Сейчас перебросит.', 'sail', true);
    if (!free || (!ask && (this.time < this.next || this.time < 3))) return null;
    if (heelTime > 1.4 && fresh('heel', 90)) {
      return this.speak('heel', s.reef < 2 && s.tws * KN > 20 ? 'Кренит сильно. Пора брать рифы.' : auto ? 'Ложимся на борт. Держись!' : 'Ложимся на борт. Чуть отпусти грот.', 'sail');
    }
    if (irons > 3 && fresh('irons', 35)) return this.speak('irons', this.mate ? 'Встали носом к ветру. Скажи, куда отвернуть.' : 'Встали носом к ветру. Держи руль, пока парус не наполнится.', 'man');
    if (gustTime > .45 && gustTime < 3 && fresh('gust', 40)) return this.speak('gust', 'Порыв, Александр! Видишь, как потемнела вода?', 'sail');
    if (tack && fresh('tack', 28)) { this.newTack = -Infinity; return this.speak('tack', 'Есть поворот! Парус снова тянет.', 'man'); }
    if (!auto && flutter > 5 && fresh('flutter', 55)) return this.speak('flutter', 'Грот долго полощет. Кромка у мачты вся ходуном.', 'sail');
    if (!ask) return null;
    if (this.time < .05 && !s.tws) return this.speak('start', 'Александр, руль твой! Я на шкотах.', 'man');
    if (angle < 33) return this.speak('head', this.mate ? 'Ветер в нос. Подскажи курс в сторону, поймаем тягу.' : 'Ветер в нос. Отверни немного, поймаем тягу.', 'man');
    if (auto && angle < 120 && (s.bub.m > .5 || s.choke > .4 || s.over() && s.effAll() < .84)) return this.speak('working', 'Александр, я займусь шкотами. Следи за курсом.', 'sail');
    if (s.bub.m > .5) return this.speak('trim', 'Кромка грота дрожит. Можно немного выбрать синий шкот.', 'sail');
    if (s.choke > .4 && angle < 120) return this.speak('jib', 'Стаксель мешает гроту. Немного отпусти красный шкот.', 'sail');
    if (angle < 120 && s.over() && s.effAll() < .84) return this.speak('tight', 'Парус перетянут. Потрави до первой дрожи и чуть подбери.', 'sail');
    if (angle > 155) return this.speak('run', 'Ветер почти с кормы. При повороте следи за гиком.', 'sail');
    const knots = Math.round(s.tws * KN), side = s.twa > 0 ? 'справа' : 'слева';
    const direction = angle > 115 ? 'с кормы ' : angle < 70 ? 'с носа ' : '';
    const unit = knots % 100 >= 11 && knots % 100 <= 14 ? 'узлов' : knots % 10 === 1 ? 'узел' : [2,3,4].includes(knots % 10) ? 'узла' : 'узлов';
    return this.speak('clear', `Ветер ${direction}${side}, ${knots} ${unit}. ` + (s.depth < 3 ? 'Под нами мелко.' : 'Впереди чисто.'), 'sea');
  }
}

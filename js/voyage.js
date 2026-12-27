// Ход яхты по настоящему маршруту. Место лодки не хранится нигде: его каждый раз
// считают заново от момента отхода по часовому ветру вдоль пути. Поэтому все видят одно и то же.
// Файл работает и на странице, и в Node (проверки в tools/).
'use strict';
(root => {
  const R = 6371008.8, D = Math.PI / 180, KN = 1.9438, HOUR = 3600e3, STEP = 60e3;
  const GAP = 80e3;
  const MODE = { sail: 0, tack: 1, motor: 2, lock: 3 };
  const LOCK = 50 * 60e3;                 // сколько в среднем занимает один шлюз
  const wrap = a => ((a % 360) + 540) % 360 - 180;

  function dist(a, b) {
    const p = Math.sin((b[1] - a[1]) * D / 2), q = Math.sin((b[0] - a[0]) * D / 2);
    return 2 * R * Math.asin(Math.sqrt(p * p + Math.cos(a[1] * D) * Math.cos(b[1] * D) * q * q));
  }
  function bearing(a, b) {
    const l = (b[0] - a[0]) * D, y = Math.sin(l) * Math.cos(b[1] * D);
    return (Math.atan2(y, Math.cos(a[1] * D) * Math.sin(b[1] * D) - Math.sin(a[1] * D) * Math.cos(b[1] * D) * Math.cos(l)) / D + 360) % 360;
  }
  const shift = (p, brg, m) => [p[0] + m * Math.sin(brg * D) / (R * D * Math.cos(p[1] * D)), p[1] + m * Math.cos(brg * D) / (R * D)];

  // Маршрут: точки [долгота, широта, сколько свободной воды по каждую сторону в метрах], участки «река» и «море».
  class Route {
    constructor(r) {
      this.p = r.points; this.kind = r.legs; this.ports = r.ports; this.locks = r.locks || [];
      const n = this.p.length; this.s = new Float64Array(n);
      for (let i = 1; i < n; i++) this.s[i] = this.s[i - 1] + dist(this.p[i - 1], this.p[i]);
      this.length = this.s[n - 1];
      for (const o of [...this.ports, ...this.locks]) o.s = o.i != null ? this.s[o.i] : 0;
    }
    find(s) { let a = 0, b = this.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; } return a; }
    point(s) {
      s = Math.min(Math.max(s, 0), this.length);
      const i = this.find(s), a = this.p[i], b = this.p[i + 1], k = (s - this.s[i]) / (this.s[i + 1] - this.s[i] || 1);
      return [a[0] + wrap(b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * k];
    }
    // Направление берём по дуге: на повороте реки яхта разворачивается плавно.
    heading(s, reach = 60) { return bearing(this.point(s - reach), this.point(s + reach)); }
    river(s) { const i = this.find(s); let k = 'sea'; for (const l of this.kind) if (i >= l.from) k = l.kind; return k !== 'sea'; }
    room(s) { return Math.min(30000, this.point(s)[2]); }
    // Ось фарватера. На широкой воде излом линии растягиваем в дугу, чтобы след не ломался.
    axis(s) { return this.heading(s, Math.min(40000, Math.max(50, this.room(s) * 1.3))); }
    // Место с учётом отхода от оси.
    place(s, y = 0) { const p = this.point(s); return y ? shift(p, this.axis(s) + 90, y) : p; }
  }

  const keep = (room, y) => Math.max(-room, Math.min(room, y));       // не дальше чистой воды

  // Скорость небольшой крейсерской яхты (7,6 м), узлы.
  const TWA = [[0, 0], [32, 0], [42, .70], [52, .84], [70, .95], [95, 1], [120, .97], [140, .86], [160, .72], [180, .66]];
  const TWS = [[0, 0], [3, .27], [5, .47], [7, .63], [10, .82], [13, .93], [17, 1], [24, 1.03], [32, .92], [45, .7]];
  const tab = (T, x) => { for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return T[T.length - 1][1]; };
  const polar = (twa, kn) => 6.3 * tab(TWA, Math.abs(twa)) * tab(TWS, kn);
  // Мотора на яхте нет: никто никуда не спешит. В полный штиль её понемногу несёт.
  const DRIFT = .25;

  // Курс на эту минуту. Перебираем все курсы к ветру и берём тот, на котором быстрее
  // приближаемся к цели: против ветра так сами собой получаются галсы, на попутном яхта
  // уваливается туда, где идёт быстрее. Решение зависит только от нынешнего ветра и места,
  // поэтому пройденный путь потом не переписывается.
  // aim: направление на цель, base: ось фарватера, y: отход от неё, room: сколько воды по сторонам,
  // tack: нынешний галс (знак угла к ветру).
  // CLOSE: острее к ветру не идём, иначе в слабый ветер паруса начинают полоскать
  const CLOSE = 48, NARROW = 140, TIGHT = 26, TURN = 1.14;   // уже NARROW не виляем на попутном, уже TIGHT поворачиваем против ветра каждую минуту; TURN: выигрыш, ради которого стоит поворачивать
  function steer(aim, base, y, room, river, wx, tack) {
    const kn = wx.ws * KN, off = wrap(wx.wd - aim), calm = { mode: 'sail', v: DRIFT, course: aim, tack };
    if (room < NARROW && Math.abs(off) >= CLOSE) return { mode: 'sail', v: Math.max(DRIFT, polar(off, kn) / KN), course: aim, tack: Math.sign(off) };
    const flip = room < TIGHT && tack;     // теснина против ветра: каждую минуту новый галс
    let best = null, top = 0;
    for (let a = -180; a < 180; a += 4) {
      if (Math.abs(a) < CLOSE) continue; const v = polar(a, kn);
      const course = wx.wd - a, out = Math.sin((course - base) * D);
      if (Math.abs(y) > room * .92 && out * y > 0) continue;        // край чистой воды: пора поворачивать
      const sg = Math.sign(a) || tack || 1; if (flip && sg === tack) continue;
      const gain = v * Math.cos((course - aim) * D) * (!flip && tack && sg !== tack ? 1 / TURN : 1);
      if (gain > top) { top = gain; best = { v: v / KN, course: (course + 360) % 360, tack: sg, a }; }
    }
    // Дрейфуем только в штиль. Пока паруса тянут, идём галсами, даже если к цели приближаемся медленно:
    // нос в ветер с полощущими парусами ничего не даёт.
    if (!best || best.v < DRIFT) return calm;
    // Цель достижима одним курсом без потери: держим прямо на неё.
    const direct = polar(off, kn); if (direct >= top * .985 && Math.abs(off) >= CLOSE) return { mode: 'sail', v: direct / KN, course: aim, tack: Math.sign(off) || best.tack };
    best.mode = Math.abs(best.a) < 62 && Math.abs(off) < 56 ? 'tack' : 'sail'; return best;
  }

  // Погода вдоль пути: несколько точек по дистанции, в каждой ряд по часам.
  const VARS = ['wind_speed_10m', 'wind_direction_10m', 'temperature_2m', 'weather_code', 'cloud_cover', 'snow_depth', 'precipitation', 'wind_gusts_10m'];
  class Weather {
    constructor() { this.rows = []; }     // {s, t0, h: {имя: []}}
    add(s, h) { const t0 = Date.parse(h.time[0] + 'Z'); this.rows.push({ s, t0, n: h.time.length, h }); }
    at(s, t) {
      let a = null, b = null;
      for (const r of this.rows) {
        if (t < r.t0 || t > r.t0 + (r.n - 1) * HOUR || r.h.wind_speed_10m[Math.floor((t - r.t0) / HOUR)] == null) continue;
        if (r.s <= s && (!a || r.s > a.s)) a = r;
        if (r.s >= s && (!b || r.s < b.s)) b = r;
      }
      a = a || b; b = b || a; if (!a) return null;
      const k = a === b ? 0 : (s - a.s) / (b.s - a.s || 1), A = this.hour(a, t), B = a === b ? A : this.hour(b, t), o = {};
      for (const n in A) o[n] = A[n] + (B[n] - A[n]) * k;
      const near = k < .5 ? a : b, i = Math.round((t - near.t0) / HOUR);
      return { ws: Math.hypot(o.x, o.y), wd: (Math.atan2(o.x, o.y) / D + 360) % 360, temp: o.temp, cloud: o.cloud, snow: o.snow, rain: o.rain, gust: o.gust, code: near.h.weather_code[i] ?? near.h.weather_code[i - 1] ?? 3 };
    }
    hour(r, t) {
      const f = (t - r.t0) / HOUR, i = Math.min(Math.floor(f), r.n - 1), j = Math.min(i + 1, r.n - 1), k = f - i, h = r.h;
      const v = (n, q) => h[n]?.[q] ?? h[n]?.[i] ?? 0, w = q => { const a = v('wind_direction_10m', q) * D, s = v('wind_speed_10m', q); return [s * Math.sin(a), s * Math.cos(a)]; };
      const a = w(i), b = h.wind_speed_10m[j] == null ? a : w(j), m = n => v(n, i) + (v(n, j) - v(n, i)) * k;
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, temp: m('temperature_2m'), cloud: m('cloud_cover'), snow: m('snow_depth'), rain: m('precipitation'), gust: m('wind_gusts_10m') };
    }
  }

  // Лишние точки журнала убираем: остаются повороты и смены хода. Терпимость: 25 м в реке (через сутки галсы в реке сглаживаем), 250 м в море (через десять дней 1,5 км), 20 минут по времени (потом час).
  function thin(L, R) {
    const out = [L[0]]; let i = 0; while (i < L.length - 1) { let j = i + 1; for (let k = i + 2; k < L.length && k - i < 200; k++) { const a = L[i], b = L[k], old = L[L.length - 1][0] - a[0] > 10 * 864e5, eps = R.river(a[1]) ? (L[L.length - 1][0] - a[0] > 864e5 ? 500 : 25) : old ? 1500 : 250; let ok = L[k - 1][3] === a[3]; for (let q = i + 1; ok && q < k; q++) { const f = (L[q][1] - a[1]) / (b[1] - a[1] || 1); ok = Math.abs(a[2] + (b[2] - a[2]) * f - L[q][2]) < eps && Math.abs(a[0] + (b[0] - a[0]) * f - L[q][0]) < (old ? 36e5 : 12e5); } if (!ok) break; j = k; } i = j; out.push(L[i]); }
    return out;
  }

  const START = 46;             // от причала у «Звезды»: первые метры ближе к правому берегу
  class Voyage {
    constructor(route, depart, fetcher) {
      this.route = route; this.depart = depart; this.get = fetcher; this.wx = new Weather();
      this.state = { t: depart, s: 0, y: START, tack: 0, wait: 0 };
      this.log = [[depart, 0, START, 0]];     // время, путь, отход от линии, режим
    }
    // Судовой журнал: сайт раз в несколько часов сам сохраняет пройденное, и новому гостю не нужно считать путь с первого дня.
    save() { return { v: 1, state: this.state, log: thin(this.log, this.route) }; }
    restore(j) { if (j?.v !== 1 || !(j.state.t >= this.depart) || (j.state.t - this.depart) % STEP) return false; this.state = { ...j.state }; this.log = j.log.map(l => l.slice()); return true; }
    // Прогноз на четверо суток вперёд сайт хранит сам (data/weather.json), и гостю не нужно обращаться к сервису погоды.
    stock() { return { v: 1, loaded: this.loaded, rows: this.wx.rows }; }
    supply(j) { if (j?.v !== 1 || !j.rows?.length || !(j.loaded > this.state.t)) return false; this.wx.rows = j.rows; this.loaded = j.loaded; return true; }
    // Один запрос закрывает четверо суток хода вперёд.
    async load(t0, s0, days = 4) {
      // Точки погоды стоят на пути через ровные 80 км, поэтому расчёт не зависит от того, когда открыли сайт.
      const day = t => new Date(t).toISOString().slice(0, 10), t1 = t0 + days * 864e5, far = Math.min(this.route.length, s0 + days * 864e5 / 1e3 * 3.3), S = [];
      for (let i = Math.floor(s0 / GAP); i <= Math.ceil(far / GAP); i++) S.push(i * GAP);
      const got = await this.get(S.map(s => this.route.point(s)), day(t0), day(t1), VARS);
      got.forEach((h, i) => this.wx.add(S[i], h));
      this.loaded = t1;
    }
    // Считаем до момента until. Мемо, чтобы вкладка могла жить сутками.
    async run(until, onward) {
      const st = this.state; until = st.t + Math.floor((until - st.t) / STEP) * STEP;      // только целые минуты
      while (st.t < until && st.s < this.route.length) {
        const s0 = st.s, t1 = Math.min(until, st.t + 4 * 864e5 - STEP);
        if (!(this.loaded >= t1 + 36e5)) await this.load(st.t, s0);
        this.advance(st, t1, this.log);
        onward?.(st);
      }
      return st;
    }
    advance(st, until, log) {
      while (st.t + STEP <= until && st.s < this.route.length) {
        const dt = STEP;
        if (st.wait > 0) { st.wait -= dt; st.t += dt; this.note(log, st, 3); continue; }
        const go = this.now(st), k = dt / 1e3, s0 = st.s, turn = go.tack && st.tack && go.tack !== st.tack, a = (go.course - go.base) * D;
        if (turn) log.push([st.t, Math.round(st.s), Math.round(st.y), MODE[go.mode]]);
        const run = Math.max(0, go.v * k - (turn ? 26 : 0));      // поворот стоит хода
        st.s = Math.max(0, st.s + run * Math.cos(a)); st.y += run * Math.sin(a); st.t += dt; st.tack = go.tack;
        st.y = keep(this.route.room(st.s), st.y);      // берега сошлись: прижимаемся к фарватеру
        const lock = this.route.locks.find(l => l.s > s0 && l.s <= st.s);
        if (lock) { st.wait = LOCK * (lock.n || 1); st.s = lock.s + .5; st.tack = 0; }
        this.note(log, st, MODE[go.mode]);
      }
    }
    note(log, st, mode) { const l = log[log.length - 1]; if (st.t - l[0] >= 20 * 60e3 || mode !== l[3]) log.push([st.t, Math.round(st.s), Math.round(st.y), mode]); }
    // Погода и ход в состоянии st.
    now(st) {
      const R0 = this.route, room = R0.room(st.s), river = R0.river(st.s), base = R0.axis(st.s), wx = this.wx.at(st.s, st.t), aim = (base - Math.atan2(st.y, Math.max(300, room * 5)) / D + 360) % 360;
      const go = wx ? steer(aim, base, st.y, room, river, wx, st.tack) : { mode: 'sail', v: 1.5, course: aim, tack: 0 };
      if (st.wait > 0) { go.mode = 'lock'; go.v = 0; go.course = base; go.tack = 0; }
      return Object.assign(go, { base, wx, river, room, twa: wx ? wrap(wx.wd - go.course) : 180 });
    }
    // Когда дойдём до точек впереди: по прогнозу, дальше по средней скорости.
    ahead() {
      const st = { ...this.state }, log = [[st.t, st.s, st.y, 0]]; this.advance(st, Math.min(this.loaded || st.t, st.t + 3.9 * 864e5), log);
      return s => { if (s <= this.state.s) return null; for (let i = 1; i < log.length; i++) if (log[i][1] >= s) { const a = log[i - 1], b = log[i]; return a[0] + (b[0] - a[0]) * (s - a[1]) / (b[1] - a[1] || 1); } return st.t + (s - st.s) / 2.45 * 1e3; };
    }
    // След яхты в пределах far метров: пройденный и ожидаемый. По нему опоры мостов ставятся в стороне от яхты.
    trail(far) {
      const s0 = this.state.s, st = { ...this.state }, out = this.log.filter(l => l[1] > s0 - far).map(l => [l[1], l[2]]), end = Math.min(this.loaded || st.t, st.t + 4 * 36e5); out.push([st.s, st.y]);
      while (st.t < end && st.s < Math.min(s0 + far, this.route.length)) { this.advance(st, st.t + STEP, [[0, 0, 0, 0]]); out.push([st.s, st.y]); }
      return out;
    }
    passed(s) { const L = this.log; for (let i = 1; i < L.length; i++) if (L[i][1] >= s) { const a = L[i - 1], b = L[i]; return a[0] + (b[0] - a[0]) * (s - a[1]) / (b[1] - a[1] || 1); } return null; }
  }

  // Высота и азимут солнца, градусы.
  function sun(t, lat, lon) {
    const d = t / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * D, q = 280.459 + .98564736 * d, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * D, e = 23.439 * D;
    const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), H = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * D - ra;
    const el = Math.asin(Math.sin(lat * D) * Math.sin(dec) + Math.cos(lat * D) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat * D) - Math.sin(lat * D) * Math.cos(H));
    return { el: el / D, az: (az / D + 360) % 360 };
  }

  // Запросы к Open-Meteo. Свежие дни даёт прогноз, старые архив прогнозов.
  async function openMeteo(points, from, to, vars) {
    const old = Date.now() - Date.parse(from) > 80 * 864e5, last = new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10), end = to > last ? last : to;
    const u = `https://${old ? 'historical-forecast-api' : 'api'}.open-meteo.com/v1/forecast?latitude=${points.map(p => p[1].toFixed(3))}&longitude=${points.map(p => (((p[0] + 540) % 360) - 180).toFixed(3))}&hourly=${vars}&wind_speed_unit=ms&timezone=GMT&start_date=${from}&end_date=${end}`;
    const r = await fetch(u); if (!r.ok) throw new Error('Погода не ответила: ' + r.status);
    const j = await r.json(); return (Array.isArray(j) ? j : [j]).map(x => x.hourly);
  }

  const api = { keep, Route, Voyage, Weather, steer, polar, sun, dist, bearing, shift, wrap, openMeteo, KN, D, DEPART: Date.parse('2026-12-26T18:20:00Z') };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VOY = api;
})(typeof self === 'object' ? self : globalThis);

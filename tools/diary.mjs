// Дневник Сергея: раз в неделю короткая запись о пройденном пути и несколько снимков с яхты.
// Запускается сам на GitHub (.github/workflows/diary.yml). Снимки делает сам сайт в браузере без экрана: ставим часы, место и погоду
// из заметок недели (data/week.json, их пишет судовой журнал) и снимаем с палубы, с воды и из каюты.
//   node tools/diary.mjs --due   пора ли писать (печатает due=true/false)
//   node tools/diary.mjs         написать запись за прошедшую неделю
//   node tools/diary.mjs --probe снять два пробных кадра, ничего не записывая
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), V = require('../js/voyage.js'), T = require('../js/tiles.js'), data = path.join(root, 'data');
const read = (n, d) => { try { return JSON.parse(fs.readFileSync(path.join(data, n), 'utf8')); } catch { return d; } }, WEEK = 7 * 864e5, book = read('diary.json', []), notes = read('week.json', []), route = new V.Route(read('route.json')), log = read('log.json', null);
const last = book.length ? book[book.length - 1].to : V.DEPART, due = () => { let n = 1; while (V.DEPART + n * WEEK <= last) n++; return n; };
const pick = (a, n) => a[((n * 2654435761) >>> 0) % a.length], num = (x, f = 0) => x.toLocaleString('ru-RU', { maximumFractionDigits: f }), deg = t => (Math.round(t) > 0 ? '+' : Math.round(t) < 0 ? '−' : '') + Math.abs(Math.round(t)) + '°';
const word = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c), list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1];
const DAY = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'], local = n => new Date(n.t + (n.offset ?? 10800) * 1e3), clock = n => local(n).toISOString().slice(11, 16);
const el = n => { const p = route.point(n.s); return V.sun(n.t, p[1], p[0]).el; }, wet = n => n.code >= 51 && n.code < 71 || n.code >= 80 && n.code < 85 || n.code >= 95, snowy = n => n.code >= 71 && n.code <= 77 || n.code === 85 || n.code === 86;

// ---------- места по пути ----------
const clean = t => (t['name:ru'] || (/[а-яё]/i.test(t.name || '') ? t.name : '') || '').replace(/^(посёлок|поселок|деревня|село|город)\s+/i, '').replace(/\s*\(.*\)$/, '').trim();
async function places(a, b) {
  const seen = new Map(), step = Math.max(2500, (b - a) / 60); for (let s = a; s <= b; s += step) { const p = route.point(s), z = 11, x = Math.floor(T.lon2x(p[0], z)), y = Math.floor(T.lat2y(p[1], z)); let t; try { t = await T.vector(z, x, y, ['place']); } catch { continue; }
    for (const f of t.place || []) { const name = clean(f.tags), c = f.tags.class; if (!name || !/^(city|town|village|hamlet)$/.test(c) || seen.has(name)) continue; const g = Array.isArray(f.g[0][0]) ? f.g[0][0] : f.g[0], lon = T.x2lon(x + g[0], z), lat = T.y2lat(y + g[1], z); let m = 1e9, at = 0; for (let q = s - 6000; q < s + 6000; q += 250) { const w = route.point(Math.max(0, q)), d = V.dist(w, [lon, lat]); if (d < m) { m = d; at = q; } } if (m < { city: 5000, town: 3500, village: 1600, hamlet: 900 }[c] && at >= a && at <= b) seen.set(name, { name, c, s: at, m }); } }
  return [...seen.values()].sort((p, q) => p.s - q.s);
}
// ---------- слова ----------
function words(n, N, P, from, to) {
  const A = N[0], B = N[N.length - 1], km = (B.s - A.s) / 1e3, big = P.filter(p => p.c === 'city' || p.c === 'town'), small = P.filter(p => p.c === 'village'), ports = route.ports.filter(p => p.s > A.s + 500 && p.s <= B.s).map(p => p.name), next = route.ports.find(p => p.s > B.s), out = [];
  const passed = [...new Set([...ports, ...big.map(p => p.name)])].slice(0, 5), sea = N.filter(q => q.room > 15000).length / N.length;
  out.push(pick([`Ещё ${num(km)} км за кормой, всего уже ${num(B.s / 1e3)}.`, `За неделю прошли ${num(km)} км. С начала пути ${num(B.s / 1e3)}.`, `Неделя вышла на ${num(km)} км, счётчик показывает ${num(B.s / 1e3)}.`], n));
  if (passed.length) out.push(pick([`Мимо проплыли ${list(passed)}.`, `Позади ${list(passed)}.`], n + 3)); else if (sea > .6) out.push(pick(['Берега не видели, вокруг одна вода, и это странно успокаивает.', 'Земли на горизонте не было. Разговариваем с чайками, а когда и их нет, друг с другом.'], n)); else if (small.length) out.push(`По берегам попались ${list(small.slice(0, 4).map(p => p.name))}.`);
  const cold = N.reduce((a, b) => b.temp < a.temp ? b : a), warm = N.reduce((a, b) => b.temp > a.temp ? b : a), wind = N.reduce((a, b) => b.ws > a.ws ? b : a), days = f => new Set(N.filter(f).map(q => local(q).toISOString().slice(0, 10))).size, calm = N.filter(q => q.ws < 1.5).length, tack = N.filter(q => q.mode === 'tack').length;
  out.push(Math.round(cold.temp) === Math.round(warm.temp) ? `Всю неделю держалось ${deg(cold.temp)}.` : `Холоднее всего было ${DAY[local(cold).getUTCDay()]}, ${deg(cold.temp)}, теплее всего ${DAY[local(warm).getUTCDay()]}, ${deg(warm.temp)}.`);
  if (wind.ws > 9) out.push(`${DAY[local(wind).getUTCDay()].replace(/^./, c => c.toUpperCase())} дуло ${num(wind.ws)} м/с, ${pick(['лебёдка пела, кружки ездили по столу.', 'шли с рифами и молчали.', 'Александр крепко держит штурвал и только улыбается.'], n + 1)}`); else if (calm > 20) out.push('Полдня с лишним почти не было ветра. Александр говорит, мы никуда не спешим, и наливает кофе.');
  const rain = days(wet), snow = days(snowy); if (snow > 1) out.push(`Снег шёл ${word(snow, 'день', 'дня', 'дней')} из семи, палубу чистили по очереди.`); else if (rain > 1) out.push(`Дождь шёл ${word(rain, 'день', 'дня', 'дней')} из семи, плащи не успевали высохнуть.`);
  if (tack > 8) out.push(`Против ветра лавировали ${word(tack, 'час', 'часа', 'часов')}, руки помнят каждый поворот.`); if (next && !(sea > .9 && next.s - B.s > 3e6)) out.push(pick([`Впереди ${next.name}.`, `Дальше по карте ${next.name}, ещё ${num((next.s - B.s) / 1e3)} км.`], n + 2)); return out;
}
// ---------- снимки ----------
// Какие моменты недели снимать: светлые часы разных дней, ближе к городам, и одна ночь.
function moments(N, P) {
  const near = q => P.reduce((a, p) => Math.max(a, ({ city: 5, town: 4, village: 2, hamlet: 1 })[p.c] * Math.max(0, 1 - Math.abs(p.s - q.s) / 1200)), 0), used = [], take = (f, sc) => { const L = N.filter(q => f(q) && !used.some(u => Math.abs(u.t - q.t) < 9 * 36e5)); if (!L.length) return null; const b = L.reduce((a, q) => sc(q) > sc(a) ? q : a); used.push(b); return b; };
  const day = q => el(q) > 4, gold = q => el(q) > 1 && el(q) < 12, out = [], add = (kind, q) => q && out.push({ kind, ...q });
  add('yacht', take(day, q => near(q) * 2 - q.cloud / 60)); add('duo', take(q => el(q) > 2, q => (gold(q) ? 3 : 0) + near(q) - (wet(q) ? 0 : .5))); add('helm', take(day, q => q.ws / 4 + near(q))); add('crew', take(day, q => near(q) + (wet(q) || snowy(q) ? 2 : 0))); add('cabin', take(q => { const h = +clock(q).slice(0, 2); return h === 0 || h === 1 || h === 4 || h === 5; }, q => -q.ws)); return out.sort((a, b) => a.t - b.t);
}
async function shoot(list, dir, week) {
  const { chromium } = require('playwright'), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  let now = null; const srv = http.createServer((q, r) => { const u = decodeURI(q.url.split('?')[0]), send = (b, e) => { r.writeHead(200, { 'content-type': type[e] || 'application/octet-stream' }); r.end(b); };
    if (u === '/data/log.json') return send(JSON.stringify({ v: 1, state: { t: now.t, s: now.s, y: now.y, tack: now.tack || 0, wait: 0 }, log: [...(log?.log || [[V.DEPART, 0, 0, 0]]).filter(l => l[0] < now.t), [now.t, Math.round(now.s), Math.round(now.y), 0]] }), '.json');
    if (u === '/data/weather.json') { const t0 = Math.floor(now.t / 36e5) * 36e5 - 72e5, n = 120, f = v => Array(n).fill(v); return send(JSON.stringify({ v: 1, made: now.t, offset: now.offset, loaded: t0 + 118 * 36e5, rows: [{ s: 0, t0, n, h: { wind_speed_10m: f(now.ws), wind_direction_10m: f(now.wd), temperature_2m: f(now.temp), weather_code: f(now.code), cloud_cover: f(now.cloud), snow_depth: f(now.snow), precipitation: f(now.rain), wind_gusts_10m: f(now.ws * 1.4) } }] }), '.json'); }
    fs.readFile(path.join(root, u === '/' ? 'index.html' : u), (e, b) => { if (e) { r.writeHead(404); r.end(); } else send(b, path.extname(u) || '.html'); }); }); await new Promise(r => srv.listen(0, r));
  let browser = null; const start = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), done = []; fs.mkdirSync(dir, { recursive: true });
  for (const m of list) for (let go = 0; go < 2; go++) {      // не вышло с первого раза, пробуем ещё раз в новом браузере
    if (!browser?.isConnected()) browser = await start(); now = m; const page = await browser.newPage({ viewport: m.kind === 'map' ? { width: 1200, height: 760 } : { width: 1440, height: 960 } }); page.setDefaultTimeout(240000); page.on('pageerror', e => console.log('страница:', e.message)); await page.route(/open-meteo/, r => r.abort()); if (process.env.DIARY_ROUTE) await (await import(process.env.DIARY_ROUTE)).default(page);
    await page.addInitScript(n => { const D = Date, d = n - D.now(); self.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + d); } static now() { return D.now() + d; } }; }, m.t + 20e3);
    try {
      if (m.kind === 'map') await page.addInitScript(() => { let v; Object.defineProperty(self, 'VOY', { get: () => v, set: x => { x.sun = () => ({ el: 30, az: 180 }); v = x; } }); });
      await page.goto(`http://localhost:${srv.address().port}/`); await page.waitForSelector('body.ready');
      if (m.kind === 'map') { await page.addStyleTag({ content: 'nav,footer,header,#air,.maplibregl-control-container{display:none!important}' }); await page.evaluate(([a, b]) => new Promise(done => { const r = site.voy.route, B = [180, 90, -180, -90]; for (let i = 0; i <= 200; i++) { const p = r.point(a + (b - a) * i / 200); B[0] = Math.min(B[0], p[0]); B[1] = Math.min(B[1], p[1]); B[2] = Math.max(B[2], p[0]); B[3] = Math.max(B[3], p[1]); } site.map.fitBounds([[B[0], B[1]], [B[2], B[3]]], { padding: 110, maxZoom: 12.5, duration: 0 }); site.map.once('idle', done); setTimeout(done, 60000); }), week); }
      else {
        await page.evaluate(() => site.board()); await page.waitForFunction(() => document.body.classList.contains('aboard') && !document.body.classList.contains('boarding') && ['crew', 'me'].every(n => site.trip.boat.cast[n].man?.root.visible), null, { timeout: 240000 }); await page.addStyleTag({ content: 'nav,footer,header,#think{display:none!important}' });
        [m.seen, m.jpg, m.at] = await page.evaluate(pose, m.kind);
      }
      const name = m.kind + '.jpg', { jpg, ...rest } = m; if (jpg) fs.writeFileSync(path.join(dir, name), Buffer.from(jpg.split(',')[1], 'base64')); else await page.screenshot({ path: path.join(dir, name), type: 'jpeg', quality: 80, timeout: 240000 }); done.push({ ...rest, src: name }); go = 9; console.log('снимок', m.kind, new Date(m.t).toISOString(), m.seen || '');
    } catch (e) { console.log('Снимок не вышел:', m.kind, e.message); } await page.close().catch(() => 0);
  }
  await browser?.close(); srv.close(); return done;
}
// Выполняется на странице: ждёт, пока все займут места, выбирает сторону с самым интересным берегом и ставит камеру.
function pose(kind) {
  const t = site.trip, S = t.shore, b = t.sim, c = t.boat.crew, m = t.me, V3 = (...a) => new THREE.Vector3(...a); let k = 1e5; t.r.setAnimationLoop(null); t.last = 0; const draw = t.comp.render.bind(t.comp), W = t.water, off = () => { }, go = n => { t.comp.render = W.reflect = W.simulate = off; for (let i = 0; i < n; i++) t.frame(k += 50); t.comp.render = draw; delete W.reflect; delete W.simulate; };      // пока все рассаживаются, воду не рисуем
  t.r.setPixelRatio(1); t.dining.auto = false; t.day.table = () => false; t.dining.reset(); t.setView(kind === 'cabin' ? 'cabin' : 'orb'); if (kind !== 'cabin') { t.rest = 1e6; m.sit = m.smokes = false; } go(kind === 'cabin' ? 60 : 40); if (kind === 'crew' || kind === 'duo') { c.sheets = function () { this.job = null; this.linger = 0; }; go(150); }      // шкоты подождут, пока он пересядет
  // что на берегу: «Звезда», храм, табличка, дома, лес
  const L = []; if (S.tver) { const p = S.f.xz(TVER.lon - 6 / TVER.kx, TVER.lat - 158 / TVER.ky); L.push([9, p[0], p[1], 'star']); } for (const l of S.lot || []) if (l.p && l.kind !== 'own') L.push([5, l.p[0], l.p[1], 'temple']); for (const s of S.signs || []) L.push([4.5, s.x, s.z, 'sign:' + s.name]); const q = t.nature.q; if (q.town) L.push([3, q.town.x, q.town.z, 'town']); if (q.wood) L.push([2, q.wood.x, q.wood.z, 'wood']); if (q.bank) L.push([1, q.bank.x, q.bank.z, 'bank']);
  let best = null, top = -1; for (const o of L) { const d = Math.hypot(o[1] - b.x, o[2] - b.z), v = o[0] / (1 + (d / 420) ** 2); if (v > top) { top = v; best = o; } } const at = best ? V3(best[1], 8, best[2]) : V3(b.x + Math.sin(b.psi + 1) * 500, 5, b.z - Math.cos(b.psi + 1) * 500), loc = t.boat.g.worldToLocal(at.clone()), side = Math.sign(loc.x) || 1, seat = Math.sign(c.g.position.x) || 1;      // матрос сидит с наветренной стороны, лицом к другому борту
  let P, Q, f = 45, world = false; if (kind === 'yacht') { const a = Math.atan2(at.x - b.x, at.z - b.z); for (const off of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, 3.1]) { const x = b.x - Math.sin(a + off) * 17, z = b.z - Math.cos(a + off) * 17; if (S.h(x, z) < -.8) { P = V3(x, 2.6, z); break; } } P = P || V3(b.x - 12, 3, b.z); Q = V3(b.x, 4.1, b.z).lerp(V3(at.x, 4.1, at.z), .02); f = 47; world = true; }
  else if (kind === 'duo') { P = V3(-1.7 * seat, 1.78, .5); Q = V3(.16 * seat, 1.22, 2.15); f = 52; } else if (kind === 'helm') { P = V3(-1.05 * side, 1.75, 1.25); Q = V3(.1 * side, 1.5, 2.7); f = 46; } else if (kind === 'crew') { P = V3(-.98 * seat, 1.6, 2.3); Q = V3(.42 * seat, 1.2, 1.55); f = 42; } else { P = V3(.38, .98, .5); Q = V3(-.62, .42, -.5); f = 62; }
  const cam = () => { const p = P.clone(), o = Q.clone(); if (!world) { p.applyMatrix4(t.boat.g.matrixWorld); o.applyMatrix4(t.boat.g.matrixWorld); } return [p, o]; };
  if (kind === 'crew') { c.clock = 11.5; go(22); } if (kind === 'duo') c.clock = 17.2;
  if (kind !== 'cabin' && kind !== 'yacht') { const [p] = cam(); t.chat.gaze = who => kind === 'helm' && t.boat.cast[who] === c ? null : t.boat.g.worldToLocal(p.clone()); for (const w of [c, m]) w.life.fun = true; go(28); }
  t.camera = function () { t.day.after(.05); const [p, o] = cam(), C = this.cam; C.position.copy(p); C.up.set(0, 1, 0); C.lookAt(o); C.fov = f; C.near = world ? 1 : .05; C.updateProjectionMatrix(); C.updateMatrixWorld(true); }; if (kind === 'cabin') { go(2); const R = t.onboard; R.room.root.visible = true; } for (let i = 0; i < 8; i++) t.frame(k += 50);
  return [best ? best[3] : '', t.r.domElement.toDataURL('image/jpeg', .84), t.swap.at];      // снимаем холст сразу после кадра
}
const NAME = { yacht: 'Наша яхта с воды', duo: 'Мы вдвоём', helm: 'Александр у штурвала', crew: 'Это я', helm2: 'Моя очередь у штурвала', crew2: 'Александр на парусах', cabin: 'Подвахтенный спит', map: 'Путь за неделю' };
async function write(n, from, to, title, text, only) {
  const N = notes.filter(q => q.t >= from && q.t <= to + 36e5); if (N.length < 3) { console.log('Заметок за неделю мало:', N.length); return false; } for (const q of N) { q.room = route.room(q.s); q.offset ??= 10800; } const A = N[0], B = N[N.length - 1], P = await places(A.s, B.s), id = String(n).padStart(3, '0'), dir = path.join(data, 'diary', id);
  const M = only ? only(N) : moments(N, P), shots = await shoot([{ kind: 'map', ...B }, ...M], dir, [A.s, B.s]); if (shots.length < (only ? 2 : 3)) return false;
  const spot = q => { const p = P.reduce((a, o) => Math.abs(o.s - q.s) < Math.abs((a?.s ?? 1e12) - q.s) ? o : a, null); return p && Math.abs(p.s - q.s) < 5000 ? p.name : ''; };
  book.push({ n, from, to, title: title || `Неделя ${n}`, km: Math.round((B.s - A.s) / 1e3), total: Math.round(B.s / 1e3), text: text || words(n, N, P, from, to), photos: shots.map(q => ({ src: `data/diary/${id}/${q.src}`, w: q.kind === 'map' ? 1200 : 1440, h: q.kind === 'map' ? 760 : 960, cap: q.cap || (q.kind === 'map' ? NAME.map : [NAME[q.kind + (q.at === 'crew' ? 2 : '')] || NAME[q.kind], q.kind === 'cabin' ? '' : spot(q), local(q).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' }), clock(q)].filter(Boolean).join(', ')) })) });
  fs.writeFileSync(path.join(data, 'diary.json'), JSON.stringify(book, null, 1)); console.log('Записано:', id, book[book.length - 1].text.join(' ')); return true;
}
export { moments, write, notes, book, route, V, el, words, places };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = due(), ready = Date.now() >= V.DEPART + n * WEEK && notes.length && notes[notes.length - 1].t >= V.DEPART + n * WEEK - 8 * 36e5;
  if (process.argv.includes('--probe')) { const q = notes[notes.length - 1] || { t: V.DEPART + 12e5, s: 1000, y: 0, ws: 4, wd: 200, temp: 2, cloud: 40, snow: 0, rain: 0, code: 2, offset: 10800 }, r = await shoot([{ kind: 'map', ...q }, { kind: 'duo', ...q }], '/tmp/probe', [Math.max(0, q.s - 5000), q.s]); console.log('Проба снимков:', r.length, 'из 2'); if (r.length < 2) process.exitCode = 1; }      // проверка без записи
  else if (process.argv.includes('--due')) console.log('due=' + ready); else if (ready) { if (!await write(n, V.DEPART + (n - 1) * WEEK, V.DEPART + n * WEEK)) process.exitCode = 1; } else console.log('Рано: неделя', n, 'ещё идёт.');
}

// Судовой журнал: досчитывает плавание до текущей минуты (data/log.json) и берёт свежий прогноз на четверо суток (data/weather.json).
// Почасовые заметки для дневника пишет в data/week.json. Запускается сам на GitHub каждый час (.github/workflows/log.yml), но работает, только когда прогнозу больше пяти часов: сервис погоды иногда отказывает, и следующая попытка будет через час. Путь считается по тому же прогнозу, который видели гости.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const V = createRequire(import.meta.url)('../js/voyage.js'), data = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data'), read = n => { try { return JSON.parse(fs.readFileSync(path.join(data, n), 'utf8')); } catch { return null; } }, write = (n, o) => fs.writeFileSync(path.join(data, n), JSON.stringify(o));
const route = new V.Route(read('route.json')), voy = new V.Voyage(route, V.DEPART, V.openMeteo), old = read('weather.json'); let bad = false;
if (old?.made > Date.now() - 5 * 36e5) { console.log('Прогноз свежий.'); process.exit(0); }
voy.restore(read('log.json')); voy.supply(old);
// Почасовые заметки для дневника: где были и какая стояла погода. Храним девять дней.
const week = read('week.json') || [], mark = () => { const s = voy.state, g = voy.now(s), w = g.wx, r = (x, k = 10) => Math.round(x * k) / k; if (w && !(week.length && week[week.length - 1].t >= s.t)) week.push({ t: s.t, s: Math.round(s.s), y: Math.round(s.y), tack: s.tack, mode: g.mode, v: r(g.v), ws: r(w.ws), wd: Math.round(w.wd), temp: r(w.temp), cloud: Math.round(w.cloud), rain: r(w.rain), snow: r(w.snow, 100), code: w.code, offset: old?.offset }); };
try { if (!week.length) { await voy.run(voy.state.t + 6e4); mark(); } for (let t = Math.ceil(voy.state.t / 36e5) * 36e5; t < Date.now(); t += 36e5) { await voy.run(t); mark(); } await voy.run(Date.now()); } catch (e) { bad = true; console.log('Погода не ответила: ' + e.message); }
write('week.json', week.filter(q => q.t > Date.now() - 9 * 864e5));
write('log.json', voy.save());
try {
  const next = new V.Voyage(route, V.DEPART, V.openMeteo); next.restore(voy.save()); await next.load(voy.state.t - 36e5, voy.state.s); const w = next.stock(), p = route.point(voy.state.s); w.offset = old?.offset; w.made = Date.now();
  try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p[1].toFixed(2)}&longitude=${(((p[0] + 540) % 360) - 180).toFixed(2)}&current=temperature_2m&timezone=auto`); if (r.ok) w.offset = (await r.json()).utc_offset_seconds; } catch { /* останется прежний часовой пояс */ }
  write('weather.json', w); const now = next.now(next.state); console.log('Прогноз до ' + new Date(w.loaded).toISOString(), 'точек', w.rows.length, 'сейчас', JSON.stringify(now.wx), now.mode);
} catch (e) { bad = true; console.log('Прогноз не обновлён: ' + e.message); }
console.log(new Date(voy.state.t).toISOString(), Math.round(voy.state.s / 1e3) + ' км, записей ' + voy.log.length);
if (bad) process.exitCode = old && old.loaded > Date.now() + 864e5 ? 0 : 1;       // запас прогноза есть: не страшно

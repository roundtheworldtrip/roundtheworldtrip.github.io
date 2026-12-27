// Карта, приборы и переход на борт.
'use strict';
// Погода задаёт один и тот же комплект при загрузке и при смене одежды в пути.
const WARDROBE = { SAILOR: 'js/game/sailor-model.js', PLAYER: 'js/game/player-model.js', SAILOR_COLD: 'js/game/sailor-cold.js', PLAYER_COLD: 'js/game/player-cold.js', SAILOR_RAIN: 'js/game/sailor-rain.js', PLAYER_RAIN: 'js/game/player-rain.js' };
function outfitFor(wx, wasCold = false, wet = 0) {
  const c = wx?.code ?? 0, temp = wx?.temp, cold = temp != null && temp < (wasCold ? 12 : 10);
  const fall = c < 51 ? null : (c >= 71 && c <= 77) || c === 85 || c === 86 || temp < .5 ? 'snow' : 'rain';
  if (fall === 'rain') wet = Date.now(); // дождевики снимают через двадцать минут
  const suffix = Date.now() - wet < 12e5 ? '_RAIN' : cold ? '_COLD' : '';
  return { cold, wet, fall, crew: 'SAILOR' + suffix, me: 'PLAYER' + suffix };
}
{
  const $ = i => document.getElementById(i), { KN } = VOY, ru = (v, d = 0) => v.toFixed(d).replace('.', ',').replace('-', '−');
  const { DEPART } = VOY;
  const DAY = { land: '#e6ebe8', wood: '#c3d3c6', ice: '#f7fbfd', town: '#d9dcda', water: '#2f86a8', river: '#2f86a8', edge: '#24708f', road: '#ffffff', house: '#c9cbc9', line: '#8fa3a5', ink: '#12303c', halo: '#f4f8f7', sea: '#dff1f7', plan: '#0d3a4c', wind: '255,255,255' };
  const NIGHT = { land: '#1b2f38', wood: '#1f3a3c', ice: '#3d5560', town: '#2a3d46', water: '#08202f', river: '#0b293b', edge: '#123a50', road: '#3b5561', house: '#33474f', line: '#4b6a76', ink: '#e2eef2', halo: '#10232c', sea: '#7fb2c6', plan: '#bfe3ee', wind: '170,220,240' };
  const TRACK = '#ff4a36';
  let map, voy, route, trip = null, pal = NIGHT, dark = true, offset = 3 * 3600, zone = false, eta = null, boatEl;

  const style = p => ({
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, plan: { type: 'geojson', data: planLine() }, track: { type: 'geojson', data: trackLine() } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': p.land } },
      { id: 'town', type: 'fill', source: 'osm', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood', 'commercial', 'industrial']]], paint: { 'fill-color': p.town } },
      { id: 'wood', type: 'fill', source: 'osm', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': p.wood } },
      { id: 'ice', type: 'fill', source: 'osm', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': p.ice } },
      { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': p.water, 'fill-outline-color': p.edge } },
      { id: 'rivers', type: 'line', source: 'osm', 'source-layer': 'waterway', filter: ['in', ['get', 'class'], ['literal', ['river', 'canal']]], paint: { 'line-color': p.river, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 3, .6, 8, 1.2, 14, 5] } },
      { id: 'road', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]], paint: { 'line-color': p.road, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], .8, .2], 16, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 12, 6]] } },
      { id: 'house', type: 'fill', source: 'osm', 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': p.house } },
      { id: 'border', type: 'line', source: 'osm', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': p.line, 'line-width': 1, 'line-dasharray': [4, 3] } },
      { id: 'plan', type: 'line', source: 'plan', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': p.plan, 'line-opacity': .75, 'line-width': 2, 'line-dasharray': [.1, 2.6] } },
      { id: 'track0', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark ? '#04131c' : '#ffffff', 'line-opacity': .7, 'line-width': 7 } },
      { id: 'track', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': TRACK, 'line-width': 3.6 } },
      { id: 'seas', type: 'symbol', minzoom: 1.4, source: 'osm', 'source-layer': 'water_name', filter: ['==', ['geometry-type'], 'Point'], layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': ['interpolate', ['linear'], ['zoom'], 2, 12, 8, 17], 'text-max-width': 7 }, paint: { 'text-color': p.sea } },
      { id: 'country', type: 'symbol', minzoom: 1.4, source: 'osm', 'source-layer': 'place', maxzoom: 6.5, filter: ['==', ['get', 'class'], 'country'], layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 2, 12, 6, 18], 'text-max-width': 7 }, paint: { 'text-color': p.ink, 'text-halo-color': p.halo, 'text-halo-width': 1.4, 'text-opacity': .8 } },
      { id: 'city', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 4.5, filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]], layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'symbol-sort-key': ['coalesce', ['get', 'rank'], 20], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'class'], 'city', 13, 11], 12, ['match', ['get', 'class'], 'city', 22, 15]] }, paint: { 'text-color': p.ink, 'text-halo-color': p.halo, 'text-halo-width': 1.4 } },
      { id: 'village', type: 'symbol', source: 'osm', 'source-layer': 'place', minzoom: 10.5, filter: ['in', ['get', 'class'], ['literal', ['village', 'suburb', 'island']]], layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 13 }, paint: { 'text-color': p.ink, 'text-halo-color': p.halo, 'text-halo-width': 1.3, 'text-opacity': .85 } },
    ],
  });
  const name = ['coalesce', ['get', 'name:ru'], ['get', 'name_int'], ['get', 'name']];
  // Долготу ведём без скачка на 180°, чтобы линия не пересекала весь мир.
  const smoothLon = c => { let o = 0; return c.map((p, i) => { if (i) { const d = p[0] + o - prev; if (d > 180) o -= 360; else if (d < -180) o += 360; } const x = p[0] + o; prev = x; return [x, p[1]]; }); }; let prev = 0;
  const line = c => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c.length > 1 ? smoothLon(c) : [c[0], c[0]] } });
  const planLine = () => { const s = voy.state.s, i = route.find(s) + 1; return line([route.point(s), ...route.p.slice(i).map(p => [p[0], p[1]])]); };
  // След рисуем по журналу: галсы видны как есть, изгибы реки берём с фарватера.
  function trackLine() {
    const L = voy.log, c = [route.place(0, 0)]; let k = 1;
    for (let i = 1; i <= L.length; i++) { const a = L[i - 1], b = L[i] || [0, voy.state.s, voy.state.y]; while (k < route.s.length && route.s[k] <= a[1]) k++; for (let j = k; j < route.s.length && route.s[j] < b[1]; j++) { const f = (route.s[j] - a[1]) / (b[1] - a[1] || 1); c.push(route.place(route.s[j], a[2] + (b[2] - a[2]) * f)); } c.push(route.place(b[1], b[2])); }
    return line(c);
  }
  const live = () => { const a = voy.state, go = voy.now(a), k = Math.min(180, Math.max(0, (Date.now() - a.t) / 1e3)), d = (go.course - go.base) * VOY.D; return { s: a.s + go.v * k * Math.cos(d), y: VOY.keep(route.room(a.s), a.y + go.v * k * Math.sin(d)), go }; };

  // ---------- значки ----------
  const ICON = {
    sail: '<path d="M11 3v13M11 3c5 3 7 7 7.500 11H11M9 6c-3 3-4 6-4.500 8H9M3.500 18h17l-2.500 3H6z"/>', lock: '<path d="M4 4v16M20 4v16M4 8h16M4 14c2.700-2 5.300 2 8 0s5.300 2 8 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', moon: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>', cloud: '<path d="M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6.200 9.500 4.300 4.300 0 0 0 7 18z"/>', rain: '<path d="M7 14h10a3.600 3.600 0 0 0 .5-7.200A5.500 5.500 0 0 0 7 6.500 3.800 3.800 0 0 0 7 14zM8 17l-1 3M12.500 17l-1 3M17 17l-1 3"/>', snow: '<path d="M7 14h10a3.600 3.600 0 0 0 .5-7.200A5.500 5.500 0 0 0 7 6.500 3.800 3.800 0 0 0 7 14zM8 18h.01M12 20h.01M16 18h.01"/>', fog: '<path d="M4 8h16M6 12h12M4 16h16"/>', storm: '<path d="M7 13h10a3.600 3.600 0 0 0 .5-7.200A5.500 5.500 0 0 0 7 5.500 3.800 3.800 0 0 0 7 13zM12.500 13l-2.500 4h4l-2 4"/>',
  };
  const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
  const sky = (c, d) => c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 51 ? 'rain' : c === 45 || c === 48 ? 'fog' : c >= 2 ? 'cloud' : d ? 'moon' : 'sun';
  const span = ms => { const h = ms / 36e5; return h < 1 ? Math.max(1, Math.round(h * 60)) + ' мин' : h < 48 ? Math.round(h) + ' ч' : Math.round(h / 24) + ' дн'; };

  function panel() {
    const c = live(), go = c.go, wx = go.wx, p = route.place(c.s, c.y); $('mode').innerHTML = svg(go.mode === 'lock' ? 'lock' : 'sail'); $('mode').setAttribute('aria-label', { lock: 'в шлюзе', tack: 'лавируют', sail: 'под парусом' }[go.mode]);
    $('spd').textContent = ru(go.v * KN, 1) + ' уз'; $('km').textContent = Math.round(c.s / 1e3).toLocaleString('ru-RU') + ' км';
    for (const e of document.querySelectorAll('.wx')) e.hidden = !wx; $('off').hidden = !!wx;
    if (wx) { $('arrow').style.transform = `rotate(${wx.wd + 180 - (trip && !trip.paused ? 0 : (map?.getBearing() || 0))}deg)`; $('wind').textContent = ru(wx.ws) + ' м/с'; $('sky').innerHTML = svg(sky(wx.code, dark)); $('temp').textContent = (wx.temp > .5 ? '+' : '') + ru(Math.round(wx.temp) || 0) + '°'; }
    $('clock').textContent = new Date(Date.now() + offset * 1e3).toISOString().slice(11, 16);
    const n = route.ports.find(o => o.s > c.s + 300); $('next').hidden = !n; if (n) { $('port').textContent = n.name; $('when').textContent = eta ? span(eta(n.s) - Date.now()) : ''; }
    return { c, p };
  }
  function theme(p) {
    const d = VOY.sun(Date.now(), p[1], p[0]).el < -1.5; if (d === dark && pal === (d ? NIGHT : DAY)) return false; dark = d; pal = d ? NIGHT : DAY; document.documentElement.dataset.theme = d ? 'dark' : 'light'; return true;
  }
  function tick() {
    const { c, p } = panel(); if (boatEl) { boatEl.setLngLat(p); boatEl.setRotation(c.go.course); }
    if (theme(p) && map?.isStyleLoaded()) map.setStyle(style(pal));
  }
  let fed = 0;
  async function feed(weather = news('data/weather.json')) {
    fed = Date.now(); try { const j = await weather; voy.supply(j); if (j?.offset != null) { offset = j.offset; zone = true; } } catch (e) { /* прогноза на сайте нет, спросим погоду сами */ }
  }
  async function minute() {
    try { if (Date.now() - fed > 3 * 36e5) await feed(); await voy.run(Date.now()); eta = voy.ahead(); map?.getSource('track')?.setData(trackLine()); map?.getSource('plan')?.setData(planLine()); } catch (e) { console.warn(e); }
  }

  // ---------- ветер на карте ----------
  const field = { cells: new Map(), step: 1 };
  async function gather() {
    if (map.getZoom() < 1.4 || (trip && !trip.paused) || !$('bWind').classList.contains('on')) return; field.own = local(); if (field.own) return; const b = map.getBounds(), w = Math.min(360, b.getEast() - b.getWest()), st = [.1, .25, .5, 1, 2, 4, 8, 15, 30].find(q => w / q <= 9) || 30, pts = [], keys = [];
    if (st !== field.step) { field.cells.clear(); field.step = st; }
    for (let y = Math.floor(b.getSouth() / st); y <= Math.ceil(b.getNorth() / st); y++) for (let x = Math.floor(b.getWest() / st); x <= Math.ceil(b.getEast() / st); x++) { const k = x + '/' + y; if (Math.abs(y * st) < 85 && !field.cells.has(k)) { keys.push(k); pts.push([x * st, y * st]); } }
    for (let i = 0; i < pts.length && i < 80; i += 80) {
      const P = pts.slice(i, i + 80), q = keys.slice(i, i + 80); q.forEach(k => field.cells.set(k, null));
      try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${P.map(p => p[1].toFixed(2))}&longitude=${P.map(p => (((p[0] + 540) % 360 + 360) % 360 - 180).toFixed(2))}&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms`); if (!r.ok) throw new Error(r.status); const j = await r.json(); [].concat(j).forEach((o, n) => { const a = o.current.wind_direction_10m * VOY.D, s = o.current.wind_speed_10m; field.cells.set(q[n], [-s * Math.sin(a), -s * Math.cos(a)]); }); } catch (e) { q.forEach(k => field.cells.delete(k)); break; }
    }
  }
  // Рядом с яхтой ветер уже известен, сервис погоды спрашиваем только для больших карт.
  function local() { const b = map.getBounds(), q = live(), p = route.place(q.s, q.y), c = b.getCenter(), x = Math.abs(VOY.wrap(p[0] - c.lng)), y = Math.abs(p[1] - c.lat), wx = q.go.wx; if (!wx || b.getNorth() - b.getSouth() > 2.5 || Math.hypot(x, y) > 3) return null; const a = wx.wd * VOY.D; return [-wx.ws * Math.sin(a), -wx.ws * Math.cos(a)]; }
  function blow(lon, lat) { if (field.own) return field.own; const s = field.step, x = lon / s, y = lat / s, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, g = (p, q) => field.cells.get(p + '/' + q), A = g(i, j), B = g(i + 1, j), C = g(i, j + 1), D = g(i + 1, j + 1); if (!A || !B || !C || !D) return null; return [0, 1].map(n => (A[n] * (1 - a) + B[n] * a) * (1 - b) + (C[n] * (1 - a) + D[n] * a) * b); }
  function streaks() {
    const c = $('air'), g = c.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let P = [], W = 0, H = 0, last = 0, moving = false;
    const size = () => { const r = Math.min(2, devicePixelRatio); W = innerWidth; H = innerHeight; c.width = W * r; c.height = H * r; g.setTransform(r, 0, 0, r, 0, 0); P = Array.from({ length: Math.min(420, W * H / 2400) }, () => ({ x: Math.random() * W, y: Math.random() * H, n: Math.random() * 90 })); }; size(); addEventListener('resize', size);
    map.on('movestart', () => { moving = true; g.clearRect(0, 0, W, H); }); map.on('moveend', () => { moving = false; clearTimeout(streaks.q); streaks.q = setTimeout(gather, 500); });
    const f = t => {
      requestAnimationFrame(f); if (moving || document.hidden || map.getZoom() < 1.4 || (trip && !trip.paused) || !$('bWind').classList.contains('on') || t - last < 30) return; last = t;
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,.93)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.lineWidth = 1.5; g.lineCap = 'round';
      const b = map.getBounds(), w = b.getEast() - b.getWest(), br = map.getBearing() * VOY.D, X = q => b.getWest() + w * q / W, Y = q => map.unproject([W / 2, q]).lat;
      for (const p of P) { const v = br ? (() => { const l = map.unproject([p.x, p.y]); return blow(l.lng, l.lat); })() : blow(X(p.x), Y(p.y)); if (!v || --p.n < 0) { p.x = Math.random() * W; p.y = Math.random() * H; p.n = 40 + Math.random() * 60; continue; } const m = Math.hypot(...v), k = .22, vx = (v[0] * Math.cos(br) - v[1] * Math.sin(br)) * k, vy = -(v[0] * Math.sin(br) + v[1] * Math.cos(br)) * k; g.strokeStyle = `rgba(${pal.wind},${Math.min(.75, .18 + m * .045)})`; g.beginPath(); g.moveTo(p.x, p.y); p.x += vx; p.y += vy; g.lineTo(p.x, p.y); g.stroke(); }
    };
    if (!calm) requestAnimationFrame(f);
  }

  // ---------- борт ----------
  // Сохраняем удачные загрузки при повторе. Скрипты с глобальными классами
  // нельзя выполнять дважды, а наследникам нужны уже загруженные родители.
  const loaded = new Map(), mapLib = 'lib/maplibre-gl.js', shore = 700, scene = 400; // доли постройки берега и подготовки картинки, в тех же килобайтах
  function put(file, priority = 'auto') {
    if (loaded.has(file)) return loaded.get(file);
    const task = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = Load.url(file); s.fetchPriority = priority;
      s.onload = () => ok(); s.onerror = () => { loaded.delete(file); s.remove(); no(new Error(file)); };
      document.head.append(s);
    });
    loaded.set(file, task); return task;
  }
  const ENGINE = Object.keys(self.FILES || {}).filter(f => !/-(model|cold|rain)\.js$|\/(food|voices|moves)\.js$/.test(f));
  const boardPlan = () => [...ENGINE.map(f => [f, Load.weight(f)]), ['shore', shore], ['scene', scene], ['crew', 2000], ['me', 2000]];
  const dressed = () => { const c = outfitFor(live().go.wx); return [WARDROBE[c.crew], WARDROBE[c.me]]; };
  // Пока гость смотрит на карту, тихо подвозим всё нужное для борта. На мобильной сети и при экономии трафика только скрипты.
  function ahead() {
    const n = navigator.connection; if (n?.saveData || trip || boarding) return;
    loadBoard().then(async () => { if (n?.type !== 'cellular') for (const f of dressed()) { if (boarding) return; await Load.file(f); } }).catch(() => {});
  }
  function loadBoard() {
    const game = n => put('js/game/' + n + '.js');
    const world = game('world'), crew = game('crew'), sky = game('sky'), base = game('game');
    const others = ['three', 'physics', 'water', 'spray', 'talk', 'acts', 'face', 'unpack', 'man', 'deck', 'fare', 'meal', 'galley', 'tug', 'boat', 'lines', 'swap', 'watch', 'lookout', 'quality', 'foley', 'sound', 'onboard', 'saloon'];
    return Promise.all([...others.map(game), put('js/places.js'), put('js/day.js'), put('js/nature.js'), put('js/chat.js'),
      world.then(() => put('js/shore.js')), crew.then(() => Promise.all([game('skipper'), game('mate')])), Promise.all([sky, base]).then(() => put('js/trip.js'))]);
  }
  let boarding = false, seen = null, direct = location.hash === '#bort';
  async function board() {
    if (boarding) return; boarding = true; document.body.classList.add('boarding'); $('fail').hidden = true; $('again').onclick = board;
    let ac = trip?.ac || null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { }
    try {
      if (!trip) {
        const people = dressed(); if (!direct) Load.begin(boardPlan()); direct = false; Load.tie(people[0], 'crew'); Load.tie(people[1], 'me');
        const t0 = performance.now(), ready = loadBoard();
        // Модели идут за движком и плитками берега: лодка и вода нужны первыми. Дольше двух секунд не ждём, а на быстрой сети не ждём совсем.
        ready.then(() => performance.now() - t0 > 700 && Promise.race([Load.until('shore', .7), new Promise(r => setTimeout(r, 2000))])).then(() => { for (const f of people) Load.file(f).catch(() => {}); }).catch(() => {});
        TILES.prepare().catch(() => {}); // адреса плиток пригодятся при постройке берега
        await ready;
        trip = Trip.make($('scene'), voy); trip.onview = seen; Object.defineProperty(trip, 'offset', { get: () => offset });
        if (ac) { trip.ac = ac; trip.deckSound = new DeckSound(ac, trip); }
      } else Load.begin([['shore', shore]]);
      document.body.classList.add('aboard'); trip.onlag = () => trip.resume(minute().then(tick));
      const entering = trip.enter();
      await entering;
      // Еда и голоса понадобятся позже, их везём после людей.
      trip.aboard.then(async () => { Load.end(); for (const n of ['moves', 'food', 'voices']) await Load.file('js/game/' + n + '.js').catch(console.warn); });
      Load.small();
      if (document.body.classList.contains('aboard')) { history.replaceState(null, '', '#bort'); panel(); }
    } catch (e) {
      console.error(e); document.body.classList.remove('aboard'); $('fail').hidden = false;
      if (trip) trip.leave(); else ac?.close();
    } finally { boarding = false; document.body.classList.remove('boarding'); }
  }
  async function ashore() {
    $('fail').hidden = true;
    if (!map) {
      $('again').onclick = ashore; document.body.classList.add('boarding');
      try { await put(mapLib); makeMap(); }
      catch (e) { console.error(e); $('fail').hidden = false; return; }
      finally { document.body.classList.remove('boarding'); }
    }
    trip?.leave(); document.body.classList.remove('aboard'); history.replaceState(null, '', location.pathname + location.search); map.resize(); gather();
  }

  // На детальной карте обычно видны лишь несколько из сотен портов.
  // Только им нужны DOM, обработчики и слежение за движением карты.
  function portsOnMap() {
    const dots = route.ports.map(port => {
      const [lng, lat] = route.point(port.s);
      return { port, lng, lat, marker: null };
    });
    let pending = false;
    function marker(d, at) {
      const o = d.port, b = document.createElement('button');
      b.className = 'port'; b.setAttribute('aria-label', o.name);
      b.onclick = e => {
        e.stopPropagation();
        const past = voy.passed(o.s), t = past ?? eta?.(o.s);
        const info = document.createElement('div');
        info.innerHTML = '<b></b><span></span>';
        info.children[0].textContent = o.name;
        const date = o.s < 1 ? DEPART : t;
        if (date != null) {
          const year = new Date(date).getFullYear() > 2026 && date - Date.now() > 6e9;
          info.children[1].textContent = (o.s < 1 || past != null ? '' : '≈ ') +
            new Date(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
        }
        new maplibregl.Popup({ offset: 12, closeButton: false }).setDOMContent(info).setLngLat(d.marker.getLngLat()).addTo(map);
      };
      return new maplibregl.Marker({ element: b }).setLngLat(at).addTo(map);
    }
    function sift() {
      pending = false;
      $('map').classList.toggle('overview', map.getZoom() < 1.4);
      const bounds = map.getBounds(), center = map.getCenter().lng, visible = [];
      const next = dots.find(d => d.port.s > voy.state.s);
      function show(d) {
        const lng = d.lng + 360 * Math.round((center - d.lng) / 360);
        const at = [lng, d.lat], point = bounds.contains(at) && map.project(at);
        // Ближайший по маршруту порт занимает место первым.
        if (!point || visible.some(p => (p.x - point.x) ** 2 + (p.y - point.y) ** 2 < 900)) {
          d.marker?.remove(); d.marker = null;
          return;
        }
        visible.push(point);
        d.marker ||= marker(d, at);
        d.marker.getElement().classList.toggle('past', d.port.s <= voy.state.s);
      }
      if (next) show(next);
      for (const d of dots) if (d !== next) show(d);
    }
    const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(sift); } };
    map.on('move', schedule); map.on('resize', schedule); sift();
  }

  // Прямая ссылка #bort обходится без второго WebGL-контекста и плиток скрытой карты.
  function makeMap() {
    if (map) return;
    const c = live(), p = route.place(c.s, c.y);
    map = new maplibregl.Map({ container: 'map', style: style(pal), center: [p[0], p[1]], zoom: 11.2, attributionControl: false, dragRotate: false, pitchWithRotate: false, maxZoom: 17 }); map.touchZoomRotate.disableRotation(); map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> · <a href="https://open-meteo.com/" target="_blank">Погода: Open-Meteo</a> (CC BY 4.0) · Рельеф и глубины: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank">Terrain Tiles</a>, ETOPO1 (NOAA)' }), 'top-left');
    // В портретной ориентации стандартный предел MapLibre привязывает
    // масштаб мира к высоте, поэтому «Весь маршрут» обрезает оба океана.
    map.setTransformConstrain((center, zoom) => {
      const t = map.transform, w = innerWidth, h = innerHeight;
      if (w >= h || t.tileSize * 2 ** zoom >= h) return t.defaultConstrain(center, zoom);
      return { center: new maplibregl.LngLat(center.lng, 0), zoom: Math.max(zoom, Math.log2(w / t.tileSize)) };
    });
    map.on('load', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
    const e = document.createElement('button'); e.id = 'boat'; e.setAttribute('aria-label', 'Подняться на борт'); e.innerHTML = '<i></i><svg viewBox="0 0 40 64" aria-hidden="true"><path class="hull" d="M20 2C32 18 34 38 30 60H10C6 38 8 18 20 2z"/><path class="deck" d="M20 9c8 13 10 28 7.500 46h-15C10 37 12 22 20 9z"/><path class="cab" d="M15 27h10l1 13H14z"/><path class="sail" d="M20 21C31 30 32 42 27 53L20 24z"/><circle cx="16.500" cy="47" r="2.600" class="a"/><circle cx="22" cy="51" r="2.600" class="b"/></svg>'; e.onclick = board;
    boatEl = new maplibregl.Marker({ element: e, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(p).addTo(map);
    portsOnMap();
    streaks(); map.once('idle', gather); map.once('idle', () => setTimeout(ahead, 1500));
    $('bBoat').onclick = () => { const q = live(); map.flyTo({ center: route.place(q.s, q.y).slice(0, 2), zoom: Math.max(11.2, map.getZoom()) }); };
    $('bWorld').onclick = () => {
      if (innerWidth < innerHeight) {
        map.flyTo({ center: [0, 0], zoom: Math.log2(innerWidth / map.transform.tileSize) });
        return;
      }
      const L = planLine().geometry.coordinates.concat(trackLine().geometry.coordinates), b = L.reduce((a, q) => a.extend(q), new maplibregl.LngLatBounds(L[0], L[0]));
      map.fitBounds(b, { padding: { top: 70, left: 40, right: 80, bottom: 150 } });
    };
    $('bWind').onclick = () => { const on = $('bWind').classList.toggle('on'); $('bWind').setAttribute('aria-pressed', on); $('air').hidden = !on; if (on) gather(); };
  }

  // ---------- запуск ----------
  async function start() {
    Load.begin([['route', 390], ...(direct ? boardPlan() : [[mapLib, 280]])]);
    // Для #bort запускаем скрипты сразу. board() дождётся их и повторит только неудачные запросы.
    if (direct) loadBoard().catch(() => {});
    const [data] = await Promise.all([voyageData.then(d => { Load.set('route', 1); return d; }), direct ? null : put(mapLib)]);
    voyageData = null;
    const [path, log, weather] = data;
    if (path.status === 'rejected') throw path.reason;
    route = new VOY.Route(path.value); voy = new VOY.Voyage(route, DEPART, VOY.openMeteo);
    try { voy.restore(log.value); } catch (e) { /* журнала ещё нет */ }
    await feed(weather.value ?? null);
    try { await voy.run(Date.now()); eta = voy.ahead(); } catch (e) { console.warn(e); }
    const c = live(), p = route.place(c.s, c.y); pal = null; theme(p);
    if (!direct) makeMap();
    panel(); setInterval(tick, 1000); setInterval(minute, 60e3);
    if (!zone) fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p[1].toFixed(2)}&longitude=${p[0].toFixed(2)}&current=temperature_2m&timezone=auto`).then(r => r.json()).then(j => { offset = j.utc_offset_seconds ?? Math.round(p[0] / 15) * 3600; panel(); }).catch(() => { });
    $('bBoard').onclick = board; $('bMap').onclick = ashore;
    const views = { orb: 'vOut', fp: 'vMe', crew: 'vMate', deck: 'vDeck' };
    const pressed = (id, on) => { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); };
    seen = () => { for (const k in views) pressed(views[k], k === trip.view || trip.view === 'cabin' && k === (trip.day.asleep === 'me' ? 'fp' : 'crew')); };      // в каюту попадаем ночью, глазами того, кто спит
    for (const v in views) $(views[v]).onclick = () => v === 'deck' && trip.view === v ? trip.across() : trip.setView(v);
    $('bSound').onclick = () => { trip.sound = !trip.sound; pressed('bSound', trip.sound); };
    addEventListener('keydown', k => { if (k.key === 'Escape' && document.body.classList.contains('aboard')) ashore(); });
    const back = () => { const m = minute().then(tick); trip?.resume(m); }; let hid = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) hid = Date.now(); else if (Date.now() - hid > 1500) back(); else if (trip) trip.last = 0; });
    document.body.classList.add('ready'); if (direct) board();
    self.site = { get map() { return map; }, get voy() { return voy; }, get trip() { return trip; }, board, ashore, live };
  }
  start().catch(e => { console.error(e); $('again').onclick = () => location.reload(); $('fail').hidden = false; });
}

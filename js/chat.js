// О чём бормочут: тему берём из того, что рядом с яхтой. Кто заговорил, над тем на пару секунд всплывает значок, и оба смотрят в ту сторону.
'use strict';
const SIGNS = {
  meal: '<path d="M3 11h18a9 9 0 0 1-6 8.500V21H9v-1.500A9 9 0 0 1 3 11zM8.500 3c1.500 1.500-1 2.500 0 4.500M12.500 3c1.500 1.500-1 2.500 0 4.500M16.500 3c1.500 1.500-1 2.500 0 4.500"/>',
  church: '<path d="M12 2v5M10 4h4M7 21v-8c0-3 5-3.500 5-6 0 2.500 5 3 5 6v8M4 21h16M12 21v-4"/>', mosque: '<path d="M5 21v-7c0-4 6-4 7-8 1 4 7 4 7 8v7zM12 3v3M20.500 21V8M3.500 21V8M11 21v-3.500h2V21"/>', town: '<path d="M3 21V11l5-4 5 4v10M13 21v-8h8v8M2 21h20M6.500 14h3M6.500 17.500h3M16 16.500h2"/>', house: '<path d="M3 12l9-8 9 8M6 10v11h12V10M10 21v-6h4v6"/>', forest: '<path d="M8 3L3.500 11h2.200L3 16h10l-2.700-5h2.200zM8 16v5M16.500 7L13.500 13h1.600L13.500 17H20l-1.800-4h1.600zM16.700 17v4"/>',
  star: '<path d="M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200-5.600-3.200L6.400 20l1.300-6.200L3 9.500l6.300-.7z"/>', bridge: '<path d="M2 9h20M2 15h20M2 9l5 6 5-6 5 6 5-6M5 15v6M19 15v6"/>', statue: '<path d="M8 21h8M9.500 21v-6h5v6M12 15v-4M9 9c1.500 2 4.500 2 6 0M7 11l3-2.500M17 6l-3 2.500"/><circle cx="12" cy="5" r="2"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2.500 2.500 0 1 1-2.500 2.500"/>', calm: '<path d="M3 14c2.500-2 4-2 6 0s4 2 6 0 3.500-2 6 0M3 19c2.500-2 4-2 6 0s4 2 6 0 3.500-2 6 0"/><circle cx="12" cy="6.500" r="3"/>', rain: '<path d="M7 14h10a4 4 0 0 0 .6-8A6 6 0 0 0 6.200 5.500 4.300 4.300 0 0 0 7 14zM8 17l-1 3.500M12.500 17l-1 3.500M17 17l-1 3.500"/>', snow: '<path d="M12 2v20M3.300 7l17.400 10M3.300 17L20.700 7M9.500 3.500L12 6l2.500-2.500M9.500 20.500L12 18l2.500 2.500"/>', bolt: '<path d="M13 2L5 13.500h6L10 22l9-12h-6z"/>',
  sun: '<circle cx="12" cy="12" r="4.200"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', dawn: '<path d="M2 18h20M6 18a6 6 0 0 1 12 0M12 5v4M4 10l2.500 2M20 10l-2.500 2M7 21.500h10"/>', night: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500zM17 3v4M15 5h4"/>', cold: '<path d="M10 14V5a2 2 0 1 1 4 0v9a4.500 4.500 0 1 1-4 0zM12 17V9M18 5h3M18 9h2"/>',
  cup: '<path d="M4 9h12v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM16 11h2a2.500 2.500 0 0 1 0 5h-2M7.500 2.500c1.500 1.500-1 2 0 3.800M12 2.500c1.500 1.500-1 2 0 3.800"/>', wine: '<path d="M7 3h10l-.5 5a4.500 4.500 0 0 1-9 0zM12 12.500V20M8 21h8M7.300 7h9.400"/>', fish: '<path d="M3 12c4-6 11-6 14 0-3 6-10 6-14 0zM17 12l4.500-4v8z"/><circle cx="7.500" cy="11" r=".8"/>', gull: '<path d="M2 9c4-3 7-1 10 4 3-5 6-7 10-4-4 0-6.500 2-10 8-3.500-6-6-8-10-8z"/>', flag: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>', sail: '<path d="M12 3v12M12 4c4 3 6 6 6.500 10H12M9.500 7C7 9.500 6 12 5.500 14h4M4 18h16l-2.500 3h-11z"/>'
};
class Chat {
  constructor(T) {
    this.T = T; this.past = []; this.told = 0; this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); const e = this.el = document.createElement('div'); e.id = 'think'; e.setAttribute('aria-hidden', 'true'); document.body.append(e);
    const K = T.talk, start = K.start.bind(K), D = this; K.start = function (w, kind) { start(w, kind); if (this.kind === SAY || this.kind === ARGUE) D.phrase(w); };      // смех и короткий отклик темы не меняют
    const end = K.end.bind(K); K.end = function () { end(); if (this.left <= 0) { this.wait = rnd(16, 45); D.topic = null; } };
    for (const p of [T.boat.crew, T.me]) { const aim = p.aim; p.aim = function (o) { const L = this.life, at = D.gaze(T.boat.cast.crew === this ? 'crew' : 'me'); if (at) { L.to = 'man'; L.tt = .35; return aim.call(this, at); } return aim.call(this, o); }; }
  }
  // Всё, о чём сейчас можно поговорить: [значок, вес, где это в мире]
  list() {
    const T = this.T, S = T.shore, b = T.sim, h = T.day.hour(), wx = T.wx || {}, q = T.nature?.q || {}, o = [], put = (k, w, at) => o.push({ k, w, at }), d = (x, z) => Math.hypot(x - b.x, z - b.z), P = (x, z, up = 8) => new THREE.Vector3(x, S.h(x, z) + up, z), ws = wx.ws ?? 4;
    for (const l of S.lot || []) if (l.p && l.kind !== 'own' && d(...l.p) < 1100) put(l.kind === 'moon' ? 'mosque' : 'church', 5, P(...l.p, 22));
    if (S.tver) { const F = S.f, at = (e, s, up) => { const p = F.xz(TVER.lon + e / TVER.kx, TVER.lat - s / TVER.ky); return d(...p) < 900 ? new THREE.Vector3(p[0], up, p[1]) : null; }; let a; if (a = at(-6, 158, 14)) put('star', 9, a); }
    for (const s of S.signs || []) if (d(s.x, s.z) < 700) put('house', 8, P(s.x, s.z, 5)); if (q.town) put('town', 3, q.town); if (q.wood) put('forest', 2, q.wood); if (q.gulls) put('gull', 1.5, T.nature.B[0].g.position);
    const sun = T.sunEl ?? 0, u = T.sky.u.uSunDir.value; if (sun > -4 && sun < 6) put('dawn', 6, new THREE.Vector3(b.x + u.x * 900, 30, b.z + u.z * 900)); else if (sun > 6 && (wx.cloud ?? 50) < 60) put('sun', 2, new THREE.Vector3(b.x + u.x * 900, 160, b.z + u.z * 900)); if (sun < -9 && (wx.cloud ?? 50) < 60) put('night', 4, new THREE.Vector3(b.x + Math.sin(b.psi + .5) * 500, 240, b.z - Math.cos(b.psi + .5) * 500));
    if (wx.code >= 95) put('bolt', 9); else if (T.fall === 'rain') put('rain', 6); else if (T.fall === 'snow') put('snow', 5); if (ws > 9) put('wind', 6); else if (ws < 2.2) put('calm', 3); if ((wx.temp ?? 10) < -4) put('cold', 3);
    put(T.day.hot ? 'cup' : 'wine', h > 6 && h < 10 || !T.day.hot ? 4 : 1.5); put('sail', 2, this.w.set(0, 7, 0).applyMatrix4(T.boat.g.matrixWorld).clone()); put('fish', .8); put('flag', 1.5, new THREE.Vector3(b.x + Math.sin(b.psi) * 800, 8, b.z - Math.cos(b.psi) * 800)); return o;
  }
  pick() { const L = this.list().map(o => { const n = this.past.lastIndexOf(o.k); return { ...o, w: o.w * (n < 0 ? 1 : this.past.length - n < 4 ? .04 : .45) }; }); let r = Math.random() * L.reduce((a, o) => a + o.w, 0); for (const o of L) if ((r -= o.w) <= 0) { this.past.push(o.k); if (this.past.length > 10) this.past.shift(); return o; } return L[0]; }
  phrase(w) {
    const T = this.T; if (T.talk.calling || !T.shore) return; if (!this.topic || this.told > 2 && Math.random() < .5) { this.topic = this.pick(); this.told = 0; this.look = T.t; } else this.told++;
    if (this.told < 2) { this.by = w; this.till = T.t + (this.told ? 2 : 3.2); this.el.innerHTML = '<svg viewBox="0 0 24 24">' + SIGNS[this.topic.k] + '</svg>'; }
  }
  sign(k, w) { this.by = w; this.till = this.T.t + 5; this.el.innerHTML = '<svg viewBox="0 0 24 24">' + SIGNS[k] + '</svg>'; this.topic = null; }
  // Смотрят туда первые секунды темы: заговоривший сразу, другой чуть позже.
  gaze(k) { const o = this.topic, t = this.T.t - (this.look ?? -99) - (k === this.by ? 0 : .7); if (!o?.at || t < 0 || t > 3.6) return null; return this.T.boat.g.worldToLocal((this.g || (this.g = { crew: new THREE.Vector3(), me: new THREE.Vector3() }))[k].copy(o.at)); }
  step() {
    const T = this.T, e = this.el, v = this.v, on = this.by && T.t < this.till && !T.paused && T.view !== 'cabin' && !(this.by === 'me' && T.view === 'fp') && !(this.by === 'crew' && T.view === 'crew') && !T.day.asleep; let show = false;
    if (on) { v.copy(T.talk.man(this.by).hp); v.y += .42; v.applyMatrix4(T.boat.g.matrixWorld); const d = v.distanceTo(T.cam.position); v.project(T.cam); if (v.z < 1 && Math.abs(v.x) < .96 && v.y < .9 && v.y > -.9) { show = true; const s = clamp(9 / d, .62, 1.05); e.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${s.toFixed(3)})`; } }
    if (show !== this.shown) { this.shown = show; e.classList.toggle('on', show); }
  }
}

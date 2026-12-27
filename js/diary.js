// Дневник: записи раз в неделю, новые сверху. Текст и снимки готовит tools/diary.mjs, здесь только показ.
'use strict';
(() => {
  const $ = i => document.getElementById(i), B = [...document.querySelectorAll('.bBook')], day = t => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }), el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
  let L = [], from = null; const seen = () => { try { return +(localStorage.getItem('diary') ?? -1); } catch { return -1; } };
  const dot = () => B.forEach(b => b.classList.toggle('new', L.length > 0 && L[L.length - 1].n > seen()));
  function page(d) {
    const a = el('article'), h = el('div', 'head'), g = el('div', 'shots'); h.append(el('h2', '', d.title), el('p', '', (day(d.from) === day(d.to) ? day(d.to) : day(d.from) + ' – ' + day(d.to)) + ' · ' + d.km.toLocaleString('ru-RU') + ' км')); a.append(h); const t = el('div', 'text'); for (const s of [d.text.join(' ')]) t.append(el('p', '', s)); a.append(t);
    for (const p of d.photos) { const f = el('figure'), l = el('a'), i = el('img'); l.href = HOME + p.src; l.target = '_blank'; l.rel = 'noopener'; i.src = HOME + p.src; i.width = p.w; i.height = p.h; i.loading = 'lazy'; i.alt = p.cap; l.append(i); f.append(l, el('figcaption', '', p.cap)); g.append(f); } a.append(g); return a;
  }
  async function load() { try { L = await news('data/diary.json'); } catch { L = []; } B.forEach(b => { b.hidden = !L.length; }); dot(); }
  async function open(e) { from = e.currentTarget; await load(); $('pages').replaceChildren(...[...L].reverse().map(page)); $('book').hidden = false; $('book').scrollTop = 0; $('shut').focus(); try { localStorage.setItem('diary', L[L.length - 1].n); } catch { } dot(); }
  const close = () => { $('book').hidden = true; from?.focus(); };
  B.forEach(b => { b.hidden = true; b.onclick = open; }); $('shut').onclick = close; $('book').onclick = e => { if (e.target === $('book')) close(); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !$('book').hidden) { e.stopImmediatePropagation(); close(); } }, true); load();
})();

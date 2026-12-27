// Загрузка: кораблик на заставке закрашивается по мере того, как приходят файлы и готовится картинка.
// Файлы с type="late" и всё, что просит Load.file, качаются с учётом каждого пришедшего куска.
// Доли считаются в килобайтах. FILES вписывает сборка: для каждого файла метка версии, размер и размер в пути (КБ).
// Без сборки у всех файлов вес одинаковый.
'use strict';
const Load = {
  parts: new Map(), files: new Map(), got: new Map(), as: new Map(), shown: 0, timer: 0, over: false,
  url: f => self.FILES?.[f] ? f + '?' + self.FILES[f][0] : f,
  weight: f => self.FILES?.[f]?.[2] || 60,
  // Что входит в загрузку, объявляем сразу, чтобы полоса не отступала назад.
  // Всё из списка сборки, кроме того, что едет уже после людей.
  first: must => [...new Set([...must, ...Object.keys(self.FILES || {}).filter(f => !/\/(food|voices|moves)\.js$/.test(f))])].map(f => [f, Load.weight(f)]),
  plan(list) { for (const [k, w] of list) if (!Load.parts.has(k)) Load.parts.set(k, { w, p: Load.got.get(k) || 0 }); Load.draw(); },
  // Новая загрузка с чистого контура. Что уже приехало раньше, засчитано сразу.
  begin(list) { Load.parts.clear(); Load.shown = 0; Load.over = false; document.getElementById('wait')?.classList.remove('small', 'done'); Load.plan(list); },
  // Какая одежда понадобится, видно только по погоде. Файл засчитывается в долю своего человека.
  tie(f, k) { Load.as.set(f, k); if (Load.got.get(f)) Load.set(k, 1); },
  set(k, p) { if (p >= 1) Load.got.set(k, 1); const q = Load.parts.get(Load.as.get(k) || k); if (q && p > q.p) { q.p = Math.min(1, p); Load.draw(); for (const f of q.on || []) f(); } },
  until: (k, p) => new Promise(ok => { const q = Load.parts.get(k); if (!q || q.p >= p) return ok(); (q.on ||= []).push(() => { if (q.p >= p) ok(); }); }),
  value() { let a = 0, b = 0; for (const q of Load.parts.values()) { a += q.w * q.p; b += q.w; } return b ? a / b : 0; },
  // Закраска догоняет настоящую долю за доли секунды и никогда её не обгоняет.
  draw() {
    if (Load.timer) return;
    Load.timer = requestAnimationFrame(now => {
      Load.timer = 0; const to = Load.value(), e = document.getElementById('wait'), dt = Math.min(500, now - (Load.at || now - 16)); Load.at = now;
      Load.shown = to - Load.shown < .004 ? to : Load.shown + (to - Load.shown) * (1 - Math.exp(-dt / 90));
      if (e) { e.style.setProperty('--p', Load.shown.toFixed(4)); e.setAttribute('aria-valuenow', Math.round(Load.shown * 100)); }
      if (Load.shown < to) Load.draw(); else { Load.at = 0; if (Load.over) e?.classList.add('done'); }
    });
  },
  frame: () => new Promise(ok => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 0))); setTimeout(ok, 200); }),
  end() { Load.over = true; for (const q of Load.parts.values()) q.p = 1; Load.draw(); },
  // Вид уже открыт, а люди ещё едут: кораблик становится маленьким и дозакрашивается в углу.
  small() { document.getElementById('wait')?.classList.add('small'); },
  // Скрипт с учётом доли. Если читать по кускам нельзя (файл с диска, запрет страницы), берём обычным тегом.
  file(f) {
    if (Load.files.has(f)) return Load.files.get(f);
    const tag = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error(f)); }; document.head.append(s); });
    const task = (async () => {
      let blob = null;
      try {
        const r = await fetch(Load.url(f)); if (!r.ok || !r.body) throw new Error(f + ' ' + r.status);
        const all = self.FILES?.[f]?.[1] || 0, read = r.body.getReader(), bits = []; let n = 0;
        for (;;) { const { done, value } = await read.read(); if (done) break; bits.push(value); n += value.length; if (all) Load.set(f, Math.min(.98, n / all)); }
        blob = URL.createObjectURL(new Blob(bits, { type: 'text/javascript;charset=utf-8' })); await tag(blob);
      } catch (e) { await tag(Load.url(f)); } finally { if (blob) URL.revokeObjectURL(blob); }
      Load.set(f, 1);
    })();
    Load.files.set(f, task); task.catch(() => Load.files.delete(f)); return task;
  },
  // Лодка готова, а люди вот-вот будут: лучше подождать секунду, чем показать пустую палубу на мгновение.
  near: (people, files) => files.every(f => (Load.parts.get(Load.as.get(f) || f)?.p ?? 1) > .75) ? Promise.race([people, new Promise(f => setTimeout(f, 1200))]) : null,
  // Программы видеокарты собираются в стороне, пока заставка живёт. Без этого первый кадр замирал на секунды.
  // Зеркало воды рисует те же предметы вывернутыми и с отсечением, ему нужны свои программы.
  async warm(G, root = G.scene, key) {
    const r = G.r, W = G.water, none = Load.none || (Load.none = new THREE.Scene()), rt = r.getRenderTarget(), planes = r.clippingPlanes, turned = new Set();
    G.sky.update(G.t);                      // отражение неба входит в программы, оно должно уже быть
    try {
      r.setRenderTarget(G.comp.renderTarget1); r.compile(root, G.cam, G.scene);
      root.traverse(o => { if (o.material) for (const m of [].concat(o.material)) if (m.side === THREE.FrontSide) turned.add(m); });
      r.clippingPlanes = [W.clip]; r.setRenderTarget(W.refl); r.render(none, W.rCam); for (const m of turned) m.side = THREE.BackSide; r.compile(root, W.rCam, G.scene);
    } finally { for (const m of turned) m.side = THREE.FrontSide; r.clippingPlanes = planes; r.setRenderTarget(W.refl); r.render(none, W.rCam); r.setRenderTarget(rt); }
    const all = r.info.programs, t = performance.now();
    for (;;) { const n = all.filter(p => p.isReady()).length; if (key) Load.set(key, n / (all.length || 1)); if (n >= all.length || performance.now() - t > 15000) break; await new Promise(f => setTimeout(f, 16)); }
    if (key) Load.set(key, 1);
  },
  // Человек в настоящей модели. Картинки раскрываем и отдаём видеокарте по одной, показываем его готовым.
  async person(G, find, id) {
    await Man.prepare(self[id], t => G.r.initTexture(t)); const p = find(); if (!p || !self[id]) return null;
    if (p.man) { p.g.remove(p.man.root); p.man.dispose(); p.man = null; }
    p.wear(id); p.man.root.visible = false; if (p === G.me) p.hid = null; G.water.mats = null;
    const M = p.man; await Load.warm(G, M.root); M.root.visible = true; return p;
  },
};
// Обычные скрипты страницы засчитываем, когда они пришли.
document.addEventListener('load', e => { if (e.target.tagName === 'SCRIPT') Load.set(e.target.getAttribute('src')?.split('?')[0], 1); }, true);

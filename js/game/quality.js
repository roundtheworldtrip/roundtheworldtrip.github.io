'use strict';
// Разные пороги вверх и вниз, чтобы размер буфера не менялся туда-сюда.
// Если уменьшение не помогло, возвращаем чёткость и позже проверяем ещё раз.
class RenderScale {
  // У телефона с DPR 3 даже два полноэкранных буфера с MSAA могут
  // занять десятки мегабайт. Ограничиваем только 3D, текст остаётся чётким.
  static mobile() { return matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) <= 1024; }
  static limit() {
    const dpr = devicePixelRatio || 1;
    return RenderScale.mobile()
      ? Math.min(dpr, 2, Math.max(.8, Math.sqrt(1400000 / (innerWidth * innerHeight))))
      : Math.min(dpr, 2);
  }
  // Телефон начинает с экономной чёткости. Если кадры идут легко, sample сам поднимет её до предела.
  static start() { return RenderScale.mobile() ? Math.min(1.5, RenderScale.limit()) : RenderScale.limit(); }
  constructor(max) { this.max = max; this.samples = []; this.cool = 0; this.fast = 0; this.retry = 12; this.need = 4; this.rose = false; }
  sample(q, dt) {
    if (!(dt > 0) || dt > .5) return q;
    if (this.cool > 0) { this.cool -= dt; return q; }
    this.samples.push(dt);
    if (this.samples.length < 45) return q;
    const m = this.samples.sort((a, b) => a - b)[22];
    this.samples.length = 0;
    if (this.probe) {
      const old = this.probe;
      this.probe = null;
      if (m >= old.m * .95) { this.cool = this.retry; this.retry = Math.min(90, this.retry * 2); return old.q; }
    }
    // Подняли чёткость, и кадры сразу просели: эта ступень видеокарте не по силам,
    // следующую попытку делаем заметно позже, иначе картинка мигает каждые несколько секунд.
    if (this.rose) { this.rose = false; if (m > .024) this.need = Math.min(240, this.need * 4); }
    if (m < .019) this.retry = 12;
    if (m > .024 && q > .6) {
      this.probe = { q, m };
      this.fast = 0; this.cool = .65;
      return Math.max(.6, q * .84);
    }
    this.fast = m < .019 && q < this.max ? this.fast + m * 45 : 0;
    if (this.fast >= this.need) {
      this.fast = 0; this.cool = 1.5; this.rose = true;
      return Math.min(this.max, q / .84);
    }
    return q;
  }
}

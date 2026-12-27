// Движения живых актёров из moves.js для Сергея и рулевого: корпус, голова, плечи и пути кистей. Что играть, решает разговор:
// говорит (иногда с жестами обеих рук), слушает, смеётся, просто сидит. Глоток идёт по времени бокала.
'use strict';
class Acts {
  constructor() {
    const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3(), pose = () => ({ T: Q(), H: Q(), L: 0, R: 0, l: V(), lq: Q(), r: V(), rq: Q() });
    this.c = Acts.clips;
    this.o = pose(); this.was = pose(); this.now = pose(); this.d = pose(); this.q = Q(); this.pair = Q(); this.i = Q(); this.f = 1; this.name = 'idle1'; this.t = 0; this.mode = 'idle'; this.rate = 1; this.last = '';
  }
  static load() { const D = self.MOVES; if (D && !Acts.clips) { Acts.clips = {}; for (const k in D) Acts.clips[k] = { n: D[k].n, loop: D[k].loop, o: D[k].o, a: new Int16Array(Uint8Array.from(atob(D[k].d), c => c.charCodeAt(0)).buffer) }; self.MOVES = null; } return !!Acts.clips; }
  quat(q, a, i) { const x = a[i] / 32767, y = a[i + 1] / 32767, z = a[i + 2] / 32767; return q.set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))); }
  read(name, t, o) {
    // Запись идёт в 20 Гц. Кубический B-сплайн по четырём отсчётам
    // убирает изломы между ними. Для вращений смешиваем пары через
    // slerp, чтобы соседние q и -q задавали одну и ту же позу.
    const c = this.c[name], a = c.a, x = clamp(t*20,0,c.n-1);
    const i = Math.min(x | 0,c.n-2), u = x-i, v = 1-u;
    const B = i*20, C = B+20, A = Math.max(0,B-20), D = Math.min((c.n-1)*20,C+20);
    const wa = v*v*v/6, wb = (4-6*u*u+3*u*u*u)/6;
    const wc = (4-6*v*v+3*v*v*v)/6, wd = u*u*u/6;
    const n = j => (wa*a[A+j]+wb*a[B+j]+wc*a[C+j]+wd*a[D+j])/32767;
    const rotate = (out,j) => {
      this.quat(out,a,A+j).slerp(this.quat(this.q,a,B+j),wb/(wa+wb));
      this.quat(this.pair,a,C+j).slerp(this.quat(this.q,a,D+j),wd/(wc+wd));
      out.slerp(this.pair,wc+wd);
    };
    rotate(o.T,0); rotate(o.H,3);
    o.L = 2*Math.asin(clamp(n(6),-1,1)); o.R = 2*Math.asin(clamp(n(7),-1,1));
    o.l.set(n(8),n(9),n(10)); rotate(o.lq,11);
    o.r.set(n(14),n(15),n(16)); rotate(o.rq,17);
    return o;
  }
  mix(o, a, b, k) { for (const n of ['T', 'H', 'lq', 'rq']) o[n].slerpQuaternions(a[n], b[n], k); for (const n of ['l', 'r']) o[n].lerpVectors(a[n], b[n], k); for (const n of ['L', 'R']) o[n] = lerp(a[n], b[n], k); return o; }
  go(name, t, rate) { this.mix(this.was, this.o, this.o, 0); this.f = 0; this.last = this.name; this.name = name; this.t = t; this.rate = rate || 1; }
  pick() {
    const R = Math.random, one = a => { const b = a.filter(n => n !== this.name); return b[R() * b.length | 0]; };
    if (this.mode === 'laugh') return this.go('laugh', 0, 1.25);
    if (this.mode === 'say' && R() < .6) { const n = one(['hands1', 'hands2']); return this.go(n, (n === 'hands1' ? [0, 2.8, 5] : [0, 2.2, 3.6])[R() * 3 | 0]); }
    const n = this.mode === 'say' ? one(['talk1', 'talk2', 'talk3', 'talk4']) : this.mode === 'hear' && R() < .45 ? 'yes' : one(['idle1', 'idle2', 'idle3']); this.go(n, this.mode === 'say' ? R() * 1.5 : 0);
  }
  step(dt, life) {
    const m = life.laugh ? 'laugh' : life.say ? 'say' : life.hear ? 'hear' : 'idle', c = this.c[this.name]; this.t += dt * this.rate; const over = this.t >= (c.n - 1) / 20;
    if (this.mode === 'laugh' && m !== 'laugh' && !over && (this.tail -= dt) > 0) { } else if (m !== this.mode || over) { this.mode = m; this.tail = 1.1; this.pick(); }      // смех доигрывает чуть дольше голоса
    this.f = Math.min(1, this.f + dt / .55); const n = this.read(this.name, this.t, this.now); if (this.name === 'laugh') { n.T.slerp(this.i, .5); n.H.slerp(this.i, .45); n.l.set(0, 0, 0); n.r.set(0, 0, 0); }      // актёр смеялся стоя и сгибался пополам, за столиком сдержаннее
    this.mix(this.o, this.was, n, smooth(0, 1, this.f)); return this.o;
  }
  // глоток: c — время в цикле бокала (поднимает 0,3…1,3, пьёт до 4, ставит к 5), движение растянуто под него
  sip(c) { const K = [[0, .3], [.3, 1], [1.3, 2.1], [2.4, 2.5], [3.5, 2.75], [4, 2.95], [5, 3.75], [5.6, 4.9]]; let i = 0; while (i < K.length - 2 && c > K[i + 1][0]) i++; const [a, b] = [K[i], K[i + 1]]; return this.read('drink', lerp(a[1], b[1], clamp((c - a[0]) / (b[0] - a[0]), 0, 1)), this.d); }
}

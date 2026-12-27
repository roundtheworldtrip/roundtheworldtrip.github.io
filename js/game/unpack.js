// Распаковка моделей людей, сжатых tools/squeeze-model.cjs. Там же описано, как устроена запись.
'use strict';
const Unpack = {
  FIFO: 24, STREAMS: 15,
  zig: d => d < 0 ? -2 * d - 1 : 2 * d,
  // Число 0…89 — один печатный знак, кроме кавычки и обратной черты: их не пришлось бы записывать в два знака.
  code: n => n + (n < 1 ? 32 : n < 58 ? 34 : 35) + (n < 1 ? 1 : 0),
  // Поток чисел. Знаки 45…89 продолжаются следующим знаком.
  read(s) {
    let i = 0; const D = Unpack.digits || (Unpack.digits = (() => { const d = new Uint8Array(128); for (let n = 0; n < 90; n++) d[Unpack.code(n)] = n; return d; })());
    return () => { let d = D[s.charCodeAt(i++)], n = d, k = 1; if (d < 45) return d; n = 0; let m = 1; while (d >= 45) { n += (d - 45) * m; m *= 45; d = D[s.charCodeAt(i++)]; n += m; } return n + d * m; };
  },
  // Угаданная нормаль: у двух точек общего ребра минус третья, приведённая к длине 127.
  N: [0, 0, 0],
  nor(A, a, b, o) {
    const n = Unpack.N; if (a < 0) { n[0] = n[1] = 0; n[2] = 1; return n; }
    if (b < 0) { for (let k = 0; k < 3; k++) n[k] = A[a * 3 + k]; return n; }
    let l = 0; for (let k = 0; k < 3; k++) { n[k] = (A[a * 3 + k] + A[b * 3 + k]) * 3 - A[o * 3 + k] * 2; l += n[k] * n[k]; } l = 127 / Math.sqrt(l || 1); for (let k = 0; k < 3; k++) n[k] = Math.round(n[k] * l); return n;
  },
  up: (x, y, z) => Math.round(Math.sqrt(Math.max(0, 16129 - x * x - y * y))) * (z < 0 ? -1 : 1),
  part(p) {
    const { FIFO, nor, up } = Unpack, R = p.s.map(Unpack.read), sig = r => { const n = r(); return n & 1 ? -(n + 1) / 2 : n / 2; };
    const N = p.n, P = new Int32Array(N * 3), U = new Int32Array(N * 2), M = new Int8Array(N * 3), J = new Uint8Array(N * 4), W = new Float32Array(N * 4), idx = new Uint32Array(p.t * 3), E = new Int32Array(FIFO * 3); let v = 0, e = 0;
    const vert = (a, b, o) => {
      for (let k = 0; k < 3; k++) P[v * 3 + k] = sig(R[2 + k]) + (a < 0 ? 0 : b < 0 ? P[a * 3 + k] : P[a * 3 + k] + P[b * 3 + k] - P[o * 3 + k]);
      for (let k = 0; k < 2; k++) U[v * 2 + k] = sig(R[5 + k]) + (a < 0 ? 0 : b < 0 ? U[a * 2 + k] : U[a * 2 + k] + U[b * 2 + k] - U[o * 2 + k]);
      const n = nor(M, a, b, o), x = M[v * 3] = n[0] + sig(R[7]), y = M[v * 3 + 1] = n[1] + sig(R[8]); M[v * 3 + 2] = up(x, y, n[2]) + sig(R[9]);
      const m = R[10](), r = m === 0 ? a : m === 1 ? b : -1; let s = 255;
      for (let k = 0; k < 4; k++) J[v * 4 + k] = r < 0 ? R[11]() : J[r * 4 + k];
      for (let k = 1; k < 4; k++) s -= W[v * 4 + k] = sig(R[11 + k]) + (r < 0 ? 0 : W[r * 4 + k]);
      W[v * 4] = s; return v++;
    };
    const third = (a, b, o) => { const d = R[1](); return d ? v - d : vert(a, b, o); };
    const edge = (a, b, o) => { const i = e++ % FIFO * 3; E[i] = a; E[i + 1] = b; E[i + 2] = o; };
    for (let t = 0; t < p.t; t++) {
      const f = R[0](); let a, b, c;
      if (f < FIFO) { const i = (e - 1 - f) % FIFO * 3; b = E[i]; a = E[i + 1]; c = third(a, b, E[i + 2]); }
      else { a = third(v - 1, -1, -1); b = third(a, -1, -1); c = third(b, -1, -1); }
      idx[t * 3] = a; idx[t * 3 + 1] = b; idx[t * 3 + 2] = c; edge(a, b, c); edge(b, c, a); edge(c, a, b);
    }
    const flat = (A, i) => Float32Array.from(A, x => p.lo[i] + x / p.q[i] * (p.hi[i] - p.lo[i]));
    return { pos: flat(P, 0), uv: flat(U, 1), nor: M, joint: J, weight: W, idx };
  },
  // Одна форма лица: номера сдвинутых точек, сдвиги и нормали.
  face(s) {
    const [a, b, c] = s.s.map(Unpack.read), ix = new Uint32Array(s.c), p = new Float32Array(s.c * 3), n = new Int8Array(s.c * 3), q = [0, 0, 0], r = [0, 0, 0], sig = f => { const n = f(); return n & 1 ? -(n + 1) / 2 : n / 2; }; let at = -1;
    for (let i = 0; i < s.c; i++) { at = ix[i] = at + 1 + a(); for (let k = 0; k < 3; k++) { p[i * 3 + k] = (q[k] += sig(b)) / 2047; n[i * 3 + k] = r[k] += sig(c); } }
    return { ix, p, n };
  },
};

// Чтение векторных плиток OpenFreeMap (формат MVT) и плиток рельефа. Без сторонних библиотек.
'use strict';
(root => {
  function decode(buf, want) {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), txt = new TextDecoder(), dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = 0;
    const vi = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
    const skip = w => { if (w === 0) vi(); else if (w === 1) p += 8; else if (w === 2) { const n = vi(); p += n; } else if (w === 5) p += 4; };
    const val = end => { let v = null; while (p < end) { const k = vi(), f = k >> 3; if (f === 1) { const n = vi(); v = txt.decode(b.subarray(p, p + n)); p += n; } else if (f === 2) { v = dv.getFloat32(p, true); p += 4; } else if (f === 3) { v = dv.getFloat64(p, true); p += 8; } else if (f === 4 || f === 5) v = vi(); else if (f === 6) { const n = vi(); v = n % 2 ? -(n + 1) / 2 : n / 2; } else if (f === 7) v = !!vi(); else skip(k & 7); } return v; };
    const out = {};
    while (p < b.length) {
      const k = vi(); if (k >> 3 !== 3) { skip(k & 7); continue; }
      const n = vi(), end = p + n; let name = '', ext = 4096; const F = [], K = [], V = [];
      while (p < end) { const q = vi(), f = q >> 3; if (f === 1) { const m = vi(); name = txt.decode(b.subarray(p, p + m)); p += m; if (want && !want.includes(name)) { p = end; break; } } else if (f === 2) { const m = vi(); F.push([p, p + m]); p += m; } else if (f === 3) { const m = vi(); K.push(txt.decode(b.subarray(p, p + m))); p += m; } else if (f === 4) { const m = vi(); V.push(val(p + m)); } else if (f === 5) ext = vi(); else skip(q & 7); }
      if (!F.length) continue;
      const L = out[name] = [];
      for (const [a, z] of F) {
        p = a; let type = 0; const tags = {}, g = [];
        while (p < z) { const q = vi(), f = q >> 3; if (f === 2) { const e = vi() + p; while (p < e) { const i = vi(), j = vi(); tags[K[i]] = V[j]; } } else if (f === 3) type = vi(); else if (f === 4) { const e = vi() + p; let x = 0, y = 0, r = null; const zz = () => { const n = vi(); return n % 2 ? -(n + 1) / 2 : n / 2; }; while (p < e) { const c = vi(), id = c & 7; for (let i = c >> 3; i > 0; i--) { if (id === 7) { if (r) r.push(r[0]); } else { x += zz(); y += zz(); if (id === 1) g.push(r = []); r.push([x / ext, y / ext]); } } } } else skip(q & 7); }
        L.push({ type, tags, g });
      }
      p = end;
    }
    return out;
  }
  const lon2x = (l, z) => (l + 180) / 360 * 2 ** z, lat2y = (l, z) => { const s = Math.sin(l * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
  const x2lon = (x, z) => x / 2 ** z * 360 - 180, y2lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;
  let tpl = null; const memo = new Map();
  const planet = () => tpl || (tpl = fetch('https://tiles.openfreemap.org/planet').then(r => r.json()).then(j => j.tiles[0]).catch(e => { tpl = null; throw e; }));
  async function vector(z, x, y, want) {
    const n = 2 ** z; x = ((x % n) + n) % n; if (y < 0 || y >= n) return {};
    const k = z + '/' + x + '/' + y + want; if (memo.has(k)) return memo.get(k);
    const q = planet().then(t => fetch(t.replace('{z}', z).replace('{x}', x).replace('{y}', y))).then(r => r.ok ? r.arrayBuffer() : new ArrayBuffer(0)).then(b => decode(b, want));
    memo.set(k, q); q.catch(() => memo.delete(k)); if (memo.size > 260) memo.delete(memo.keys().next().value); return q;
  }
  // Высоты в метрах, 256 × 256.
  async function height(z, x, y) {
    const n = 2 ** z; x = ((x % n) + n) % n; const k = 'h' + z + '/' + x + '/' + y; if (memo.has(k)) return memo.get(k);
    const q = fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`).then(r => { if (!r.ok) throw new Error('Рельеф: ' + r.status); return r.blob(); }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(im => { const c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; return h; });
    memo.set(k, q); q.catch(() => memo.delete(k)); return q;
  }
  const api = { decode, vector, height, lon2x, lat2y, x2lon, y2lat };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.TILES = api;
})(typeof self === 'object' ? self : globalThis);

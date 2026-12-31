import { NumberReader, findStrings, readTab, toGray } from './reader.js';
import { Assembler, finish } from './assemble.js';
const net = n => Promise.all([fetch(n + '.json').then(r => r.json()), fetch(n + '.bin').then(r => r.arrayBuffer())]).then(a => new NumberReader(...a)), nr = net('model'), mr = net('marks'), tr = net('times');
import { lineProfile } from './reader.js';
let geo, A, last, same = 0;
const sign = (g, w) => { // where the stems are; ignores the moving cursor and highlight, which are light
  const y = geo.y0 + geo.gap * 6.5, n = Math.round(geo.gap * .9), s = new Uint8Array(w);
  for (let x = 0; x < w; x++) { let c = 0; for (let k = 0; k < n; k++) if (g[Math.round(y + k) * w + x] < 130) c++; s[x] = c > n * .7; }
  return s;
};
const jobs = {
  // the strings stay put for the whole video, so find them once from many frames together
  geometry({ frames, w, h }) {
    const sum = new Float32Array(h); geo = null; A = new Assembler(); last = null;
    for (const f of frames) lineProfile(toGray(new Uint8ClampedArray(f), w, h), w, h).forEach((v, i) => sum[i] += v / frames.length);
    const g = findStrings(sum); if (g.score > 2 && g.y0 + g.gap * 8 < h) geo = g; return geo;
  },
  async frame({ rgba, w, h }) {
    const g = toGray(new Uint8ClampedArray(rgba), w, h), a = Math.max(0, Math.floor(geo.y0 - geo.gap)), b = Math.min(h, Math.ceil(geo.y0 + geo.gap * 6));
    const p = lineProfile(g.subarray(a * w, b * w), w, b - a), at = y => Math.max(p[Math.floor(y - a)], p[Math.ceil(y - a)]);
    const lines = [0, 1, 2, 3, 4, 5].map(i => at(geo.y0 + i * geo.gap)); if (Math.min(...lines) < geo.score * .35) return { read: false };
    const s = sign(g, w); let d = 0; if (last) for (let x = 0; x < w; x++) d += s[x] !== last[x]; same = last && d < 8 ? same + 1 : 1; last = s; if (same > 3) return { read: false };   // three looks at each page, to outvote slips
    const r = readTab(g, w, h, geo, await nr, await mr, await tr); if (r.beats.length > 1) A.add(r, w); return { read: true };
  },
  words() { return A.words.map(t => ({ w: t.w, h: t.h, px: t.px })); },
  result(o) { return finish(A, o); }
};
let q = Promise.resolve();
onmessage = e => { q = q.then(async () => { try { postMessage({ id: e.data.id, ok: await jobs[e.data.job](e.data) }); } catch (x) { postMessage({ id: e.data.id, error: String(x) }); } }); };

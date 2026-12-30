import { NumberReader, findStrings, readTab, toGray } from './reader.js';
import { Assembler, toTex } from './assemble.js';
const nr = Promise.all([fetch('model.json').then(r => r.json()), fetch('model.bin').then(r => r.arrayBuffer())]).then(a => new NumberReader(...a));
import { lineProfile } from './reader.js';
let geo, A, last;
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
    const s = sign(g, w); let d = 0; if (last) for (let x = 0; x < w; x++) d += s[x] !== last[x]; if (last && d < 8) return { read: false };
    last = s; const r = readTab(g, w, h, geo, await nr); if (r.beats.length > 1) A.add(r, w); return { read: true };
  },
  result(o) {
    const bars = A.result(); return { tex: bars.length ? toTex(bars, o) : '', jumps: A.jumps, bars: bars.map(b => ({ n: b.beats.length, length: b.length, full: b.full, unsure: b.beats.some(t => t.notes.some(n => n.sure < .8)) })) };
  }
};
let q = Promise.resolve();
onmessage = e => { q = q.then(async () => { try { postMessage({ id: e.data.id, ok: await jobs[e.data.job](e.data) }); } catch (x) { postMessage({ id: e.data.id, error: String(x) }); } }); };

import { findStaves, toGray, between, playhead } from './reader.js';
import { read } from './pages.js';
import { Film, finish } from './assemble.js';
// Helpers that each read a page at the same time; none where the browser has no spare cores
const idle = globalThis.Worker ? Array.from({ length: Math.max(0, Math.min(6, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Worker('pages.js', { type: 'module', name: 'pages' })) : []; const helpers = idle.length, waiting = [];
async function page(g, w, h, geos, cuts) {
  if (!helpers) return read(g, w, h, geos, cuts); const k = idle.pop() || await new Promise(r => waiting.push(r));
  try { return await new Promise((ok, no) => { k.onmessage = ({ data }) => data.error ? no(Error(data.error)) : ok(data.ok); k.onerror = e => no(Error(e.message)); k.postMessage({ g, w, h, geos, cuts }, [g.buffer]); }); }
  finally { const next = waiting.shift(); if (next) next(k); else idle.push(k); }
}
let chain = Promise.resolve(), ahead = 0;                         // pages are joined in order, whichever is read first
import { lineProfile } from './reader.js';
let geo, geos, cuts, film, last, same = 0, layouts, shown;   // layouts: every way the tab has been laid out so far
const use = l => { ({ geos, cuts } = l); geo = geos[0]; };
const sign = (g, w) => { // where the stems are; ignores the moving cursor and highlight, which are light
  const s = new Uint8Array(w * geos.length);
  geos.forEach((geo, i) => { const y = geo.y0 + geo.gap * 6.5, n = Math.round(geo.gap * .9); for (let x = 0; x < w; x++) { let c = 0; for (let k = 0; k < n; k++) if (g[Math.round(y + k) * w + x] < 130) c++; s[i * w + x] = c > n * .7; } });
  return s;
};
const inkOf = (g, w, h, sum = new Float32Array(h), part = 1) => { for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x += 2) n += g[y * w + x] < 120; sum[y] += n / w * 2 * part; } return sum; };
// Works out a layout from the staffs found. Several staffs are several guitars only when their bar lines stand over each other; otherwise they are lines of one tab
async function layout(found, ink, gray, w, h) {
  found = found.filter(g => g.y0 + g.gap * 7.6 < h); if (!found.length) return null; const tabs = found.length;
  geos = found; cuts = geos.slice(1).map((b, i) => between(ink, geos[i], b)); if (geos.length < 2) return { geos, cuts, tabs };
  let hit = 0, all = 0;
  for (const g of gray) { const b = (await page(g.slice(), w, h, geos, cuts)).map(r => r.bars.filter(x => x > 8 && x < w - 8)); for (let i = 1; i < b.length; i++) for (const [p, q] of [[b[0], b[i]], [b[i], b[0]]]) for (const x of p) { all++; hit += q.some(y => Math.abs(x - y) < 5); } }
  return all < 4 || hit < all * .7 ? { geos: [found.reduce((a, b) => b.score > a.score ? b : a)], cuts: [], tabs } : { geos, cuts, tabs };
}
const fits = ({ geos }, p) => geos.every(geo => Math.min(...[0, 1, 2, 3, 4, 5].map(i => { const y = geo.y0 + i * geo.gap; return Math.max(p[Math.floor(y)], p[Math.ceil(y)]); })) >= geo.score * .12);
const jobs = {
  // the strings mostly stay put, so find them once from many frames together
  async geometry({ frames, w, h }) {
    const sum = new Float32Array(h), ink = new Float32Array(h), gray = frames.map(f => toGray(new Uint8ClampedArray(f), w, h)); last = shown = null; same = 0; chain = Promise.resolve(); ahead = 0; film = new Film();
    for (const g of gray) { lineProfile(g, w, h).forEach((v, i) => sum[i] += v / gray.length); inkOf(g, w, h, ink, 1 / gray.length); }
    const l = await layout(findStaves(sum), ink, gray.filter((_, i) => i % 3 === 1), w, h); if (!l) return null; use(l); layouts = [l]; return { ...geo, guitars: geos.length };
  },
  async frame({ rgba, w, h, t }) {
    const color = new Uint8ClampedArray(rgba), g = toGray(color, w, h), p = lineProfile(g, w, h);
    if (!fits({ geos }, p)) {                                     // the tab is gone, or laid out another way
      let l = layouts.find(l => fits(l, p));
      if (!l) { const was = { geos, cuts }, found = findStaves(p); if (found.length && found[0].score > layouts[0].geos[0].score * .5) l = await layout(found, inkOf(g, w, h), [g], w, h); use(was); if (l) layouts.push(l); }
      if (!l) return { read: false }; use(l); last = null;
    }
    const s = sign(g, w), line = t === undefined ? null : playhead(color, w, h, geo); let d = 0; if (last) for (let x = 0; x < s.length; x++) d += s[x] !== last[x]; same = last && d < 8 ? same + 1 : 1; last = s;
    const now = geos, kind = layouts.find(l => l.geos === geos).tabs, add = f => { chain = chain.then(f); chain.catch(() => {}); };
    if (same > 3) { add(() => { film.now?.tick(t, line); }); return { read: false }; }   // three looks at each page, to outvote slips
    const r = page(g, w, h, geos, cuts); r.catch(() => {}); ahead++;
    add(async () => { try { const v = await r; if (line !== null) for (const q of v) q.beats = q.beats.filter(b => b.notes.length || b.rest || Math.abs(b.x - line) > 4);   /* a stem with no number there is the playback line */ if (v.some(q => q.beats.length > 1)) { if (shown !== now) film.start(now.length, t, kind); shown = now; film.now.add(v, w); film.now.tick(t, line); } } finally { ahead--; } });
    if (ahead > helpers) await chain; return { read: true };      // don't run too far ahead
  },
  async words() { await chain; return film.words.map(t => ({ w: t.w, h: t.h, px: t.px })); },
  async numbers() { await chain; return film.numbers().map(b => ({ w: 44, h: 24, px: b.mark.map((v, _, a) => 244 - 230 * v / Math.max(.05, ...a)) })); },
  async result(o) { await chain; return finish(film, o); }
};
let q = Promise.resolve();
onmessage = e => { q = q.then(async () => { try { postMessage({ id: e.data.id, ok: await jobs[e.data.job](e.data) }); } catch (x) { postMessage({ id: e.data.id, error: String(x) }); } }); };

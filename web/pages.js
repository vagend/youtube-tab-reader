// Reads pages for worker.js. Several of these run at once, one page each
import { loadNets, readTab, partOf } from './reader.js';
export const nets = loadNets(n => Promise.all([fetch(n + '.json').then(r => r.json()), fetch(n + '.bin').then(r => r.arrayBuffer())]));
export const read = async (g, w, h, geos, cuts) => { const N = await nets; return geos.map((q, i) => { const p = partOf(g, w, h, geos, cuts, i); return readTab(p.g, w, h, q, N, p.walls); }); };
if (globalThis.name === 'pages') onmessage = async ({ data: q }) => { try { postMessage({ ok: await read(q.g, q.w, q.h, q.geos, q.cuts) }); } catch (e) { postMessage({ error: String(e) }); } };

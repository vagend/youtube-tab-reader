// Reads the pictures from test/duo.cjs with the extension's own worker and compares both guitars: node test/duo-read.mjs FOLDER
import fs from 'fs'; import { execFileSync } from 'child_process';
const D = process.argv[2], W = new URL('../web/', import.meta.url).pathname, wait = new Map(); let id = 0;
globalThis.fetch = async n => { const b = fs.readFileSync(W + n); return { json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.onmessage = null; globalThis.postMessage = m => { const p = wait.get(m.id); m.error ? p[1](Error(m.error)) : p[0](m.ok); }; await import('../web/worker.js');
const ask = (job, o) => new Promise((a, b) => { wait.set(++id, [a, b]); globalThis.onmessage({ data: { id, job, ...o } }); });
const pics = fs.readdirSync(D).filter(f => f.endsWith('.png')).sort().map(f => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', `${D}/${f}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }), w = 1920, h = pics[0].byteLength / w / 4;
const g = await ask('geometry', { frames: pics.slice(0, 6), w, h }); console.log(g); if (!g) process.exit(1);
for (const rgba of pics) await ask('frame', { rgba, w, h }); const r = await ask('result', { texts: [], title: 'x' });
const parts = t => t.split(/\\track "Guitar \d"/).slice(1).map(p => p.split('|').map(b => [...b.matchAll(/\(?((?:\d+\.\d ?)+)\)?(?:\.(\d+))/g)].map(m => m[1].trim() + '.' + m[2]).join(' ')));
const want = parts(fs.readFileSync(D + '/tab.tex', 'utf8')), got = parts(r.tex); console.log('bars', r.bars.length, 'guitars', r.guitars, 'jumps', r.jumps);
want.forEach((p, i) => { const n = got[i]?.filter((b, j) => b === p[j]).length; console.log(`guitar ${i + 1}: ${n} of ${p.length} bars exactly right`); got[i]?.forEach((b, j) => { if (b !== p[j] && process.env.ALL) console.log(j + 1, '\n ', p[j], '\n ', b); }); });

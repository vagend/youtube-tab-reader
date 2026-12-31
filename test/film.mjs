// Reads a video, or part of it, with the extension's own worker but no browser (so no words over the staff): node test/film.mjs VIDEO START SECONDS [FIRST BAR NUMBERS]
import fs from 'fs'; import { spawn } from 'child_process';
const [, , f, a, len] = process.argv, w = 1920, h = 1080, W = new URL('../web/', import.meta.url).pathname, wait = new Map(); let id = 0;
globalThis.fetch = async n => { const b = fs.readFileSync(W + n); return { json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.onmessage = null; globalThis.postMessage = m => { const p = wait.get(m.id); m.error ? p[1](Error(m.error)) : p[0](m.ok); }; await import('../web/worker.js');
const ask = (job, o) => new Promise((a, b) => { wait.set(++id, [a, b]); globalThis.onmessage({ data: { id, job, ...o } }); });
const p = spawn('ffmpeg', ['-v', 'error', '-ss', a, '-i', f, '-t', len, '-an', '-vf', 'fps=1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']), S = w * h * 4, pics = []; let buf = [], n = 0;
for await (const d of p.stdout) { buf.push(d); n += d.length; if (n >= S) { const b = Buffer.concat(buf); pics.push(b.buffer.slice(b.byteOffset, b.byteOffset + S)); buf = [b.subarray(S)]; n = b.length - S; } }
const g = await ask('geometry', { frames: pics.filter((_, i) => i % Math.ceil(pics.length / 12) === 0), w, h }); console.log(g); if (!g) process.exit(1);
for (let i = 0; i < pics.length; i++) await ask('frame', { rgba: pics[i], w, h, t: +a + i });
const nums = await ask('numbers'); console.log('numbers', nums.length); const r = await ask('result', { texts: [], title: 'x' });
console.log('runs [first, last, guitars]', JSON.stringify(r.runs), 'jumps', r.jumps, 'gaps', r.gaps, 'tempo', JSON.stringify(r.tempo)); if (process.env.ALL) console.log(r.tex);

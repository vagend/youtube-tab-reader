// Reads frames in a folder (PNG, in name order) without a browser and prints the tab: node test/frames.mjs FOLDER [OUT.tex]
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as R from '../web/reader.js'; import { Assembler, finish } from '../web/assemble.js';
const D = process.argv[2] + '/', W = new URL('../web/', import.meta.url).pathname, net = n => { const b = fs.readFileSync(W + n + '.bin'); return new R.NumberReader(JSON.parse(fs.readFileSync(W + n + '.json')), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const nr = net('model'), mr = net('marks'), tr = net('times'), A = new Assembler(), files = fs.readdirSync(D).filter(f => f.endsWith('.png')).sort(); let geo;
for (const f of files) {
  const [w, h] = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', D + f]).toString().trim().split(',').map(Number);
  const g = Float32Array.from(execFileSync('ffmpeg', ['-v', 'error', '-i', D + f, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1e9 }));
  const p = R.lineProfile(g, w, h); if (!geo) { const q = R.findStrings(p); if (q.score > 5) geo = q; }
  if (!geo || Math.min(...[0, 1, 2, 3, 4, 5].map(i => Math.max(...[-1, 0, 1].map(d => p[Math.round(geo.y0 + i * geo.gap) + d])))) < geo.score * .35) { console.log(f, 'no tab'); continue; }
  A.add(R.readTab(g, w, h, geo, nr, mr, tr), w);
}
if (process.env.BARS) console.log('bars', A.bars.map(b => `${Math.round(b.x)}:${b.hits}`).join(' '), '\nwords', A.words.map(t => `${Math.round(t.x)},${Math.round(t.y)},${t.w}`).join(' '));
console.log('words', A.words.length, 'jumps', A.jumps); const r = finish(A, {}); if (process.argv[3]) fs.writeFileSync(process.argv[3], r.tex);
console.log(r.tex.split('\n').slice(4).map((l, i) => `${i + 1} [${r.bars[i]?.length.toFixed(2)}/${r.bars[i]?.need}] ${l}`).join('\n'));

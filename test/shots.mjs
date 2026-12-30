// Scores the reader on real screenshots kept in private/ (not in the repository) against private/answers.json.
import fs from 'fs'; import { execFileSync } from 'child_process';
import * as R from '../web/reader.js';
const D = new URL('../private/', import.meta.url).pathname, M = new URL('../web/', import.meta.url).pathname;
const buf = fs.readFileSync(M + 'model.bin'), nr = new R.NumberReader(JSON.parse(fs.readFileSync(M + 'model.json')), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const ans = JSON.parse(fs.readFileSync(D + 'answers.json')); let sum = [0, 0, 0, 0, 0];
for (const [f, a] of Object.entries(ans)) {
  const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', D + f]).toString().trim().split(',').map(Number);
  const g = Float32Array.from(execFileSync('ffmpeg', ['-v', 'error', '-i', D + f, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1e9 }));
  const t0 = Date.now(), st = R.findStrings(R.lineProfile(g, ...size)), t1 = Date.now(), r = R.readTab(g, ...size, st, nr);
  const got = r.beats.flatMap(b => b.notes.map(n => ({ ...n, used: false }))), bad = []; let ok = 0, n = 0;
  a.frets.forEach((s, i) => s.forEach(([v, x]) => { n++; const c = got.filter(q => !q.used && q.string === i + 1 && Math.abs(q.x - x) < 10)[0];
    if (!c) bad.push(`${v}@${x} missed`); else { c.used = true; String(c.fret) === v ? ok++ : bad.push(`${v}@${x} read ${c.fret}`); } }));
  const extra = got.filter(q => !q.used && q.fret !== 'X').map(q => `${q.string}:${q.fret}@${q.x.toFixed()}`);
  let bo = 0, bn = 0; const bb = []; for (const b of r.beats) { const m = a.beams.find(q => b.x >= q[0] && b.x <= q[1]); if (m) { bn++; b.beams === m[2] ? bo++ : bb.push(`${b.x.toFixed()}:${b.beams}/${m[2]}`); } }
  console.log(`${f}: strings from ${st.y0.toFixed(1)} gap ${st.gap.toFixed(2)}; frets ${ok}/${n}; extra ${extra.length}; beams ${bo}/${bn}; ${t1 - t0}+${Date.now() - t1} ms`);
  console.log('  wrong', bad.join(', '), '| extra', extra.join(' '), '| beams', bb.join(' '), '| X', got.filter(q => q.fret === 'X').map(q => `${q.string}@${q.x.toFixed()}`).join(' '));
  console.log('  bars', r.bars.map(Math.round).join(' '), '| dots', r.beats.filter(b => b.dot).map(b => b.x.toFixed()).join(' '), '| tuplets', r.beats.filter(b => b.tuplet).map(b => b.x.toFixed() + ':' + b.tuplet).join(' '), '| lone', r.beats.filter((b, i) => !b.joined && !(i && r.beats[i - 1].joined)).map(b => `${b.x.toFixed()}:${b.beams}`).join(' '));
  sum = sum.map((v, i) => v + [ok, n, extra.length, bo, bn][i]);
}
console.log(`TOTAL frets ${sum[0]}/${sum[1]}, extra ${sum[2]}, beams ${sum[3]}/${sum[4]}`);

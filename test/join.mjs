// Joins the private screenshots in order and writes private/out.gp; then reads the file back.
import fs from 'fs'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
import * as R from '../web/reader.js'; import { Assembler, toTex } from '../web/assemble.js';
const D = new URL('../private/', import.meta.url).pathname, W = new URL('../web/', import.meta.url).pathname;
const buf = fs.readFileSync(process.env.MODEL || W + 'model.bin'), nr = new R.NumberReader(JSON.parse(fs.readFileSync(W + 'model.json')), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const A = new Assembler();
for (const f of ['shot1', 'shot3', 'shot5']) {
  const g = Float32Array.from(execFileSync('ffmpeg', ['-v', 'error', '-i', D + f + '.webp', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1e9 }));
  A.add(R.readTab(g, 1920, 1080, R.findStrings(R.lineProfile(g, 1920, 1080)), nr), 1920); console.log(f, 'placed at', A.at.toFixed(1), 'new pages', A.jumps);
}
const bars = A.result(); for (const b of bars) console.log(b.full ? 'bar ' : 'part', b.length.toFixed(2), b.beats.map(t => (t.notes.map(n => n.fret + '/' + n.string).join('+') || 'hold') + ':' + t.dur + (t.dot ? '.' : '') + (t.tuplet ? 't' + t.tuplet : '')).join(' '));
const tex = toTex(bars); fs.writeFileSync(D + 'out.tex', tex);
fs.copyFileSync(W + 'vendor/alphatab/alphaTab.min.js', D + 'alphaTab.cjs'); // node needs the .cjs name
const at = createRequire(import.meta.url)(D + 'alphaTab.cjs'), set = new at.Settings();
const count = s => s.tracks[0].staves[0].bars.map(b => b.voices[0].beats.map(t => t.duration + ':' + t.notes.map(n => n.string + '.' + n.fret).sort()).join(' ')).join('|');
const imp = new at.importer.AlphaTexImporter(); imp.initFromString(tex, set); const score = imp.readScore(), gp = new at.exporter.Gp7Exporter().export(score, set);
fs.writeFileSync(D + 'out.gp', gp); console.log('.gp', gp.length, 'bytes, same after reading back:', count(score) === count(at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(gp), set)));

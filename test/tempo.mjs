// Measures the tempo from the moving playback line only, ignoring printed ones: node test/tempo.mjs VIDEO SECONDS [START]
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as R from '../web/reader.js'; import { Score, tempos } from '../web/assemble.js'; import { nets } from './nets.mjs';
const [, , f, len, start = 0] = process.argv, [w, h] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim().split(',').map(Number), S = new Score(); let geo;
for (let t = +start; t < +start + +len; t++) {
  const c = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }), g = R.toGray(new Uint8ClampedArray(c), w, h); geo ??= R.findStrings(R.lineProfile(g, w, h));
  S.add([R.readTab(g, w, h, geo, nets)], w); S.tick(t, R.playhead(c, w, h, geo));
}
const bars = S.parts[0].result(); let need = 4; for (const b of bars) { if (b.time) need = b.time[0] * 4 / b.time[1]; b.need = need; } fs.writeFileSync('private/clock.json', JSON.stringify(S.clock));
console.log(bars.length, 'bars,', S.clock.length, 'points; tempo by bar:', tempos(S.clock, bars).map(([i, v]) => `${i + 1}: ${v}`).join(', '));

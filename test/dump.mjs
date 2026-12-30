// Prints a .gp file as text: node test/dump.mjs FILE
import fs from 'fs'; import { createRequire } from 'module';
fs.mkdirSync('private', { recursive: true }); fs.copyFileSync('web/vendor/alphatab/alphaTab.min.js', 'private/alphaTab.cjs'); const at = createRequire(import.meta.url)('../private/alphaTab.cjs');
const s = at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(fs.readFileSync(process.argv[2])), new at.Settings());
s.tracks[0].staves[0].bars.forEach((b, i) => console.log(i + 1, b.voices[0].beats.map(t => (t.notes.map(n => (n.isDead ? 'X' : n.isTieDestination ? '-' : n.fret) + '/' + (7 - n.string)).join('+') || 'rest') + ':' + t.duration + '.'.repeat(t.dots) + (t.tupletNumerator > 0 ? 't' + t.tupletNumerator : '')).join(' ')));

// Joins what was read from many frames into one long tab, and turns that into alphaTex.
const same = (a, b) => a.length === b.length && a.every((n, i) => n.string === b[i].string && n.fret === b[i].fret);
const NEAR = 5;

export class Assembler {
  constructor() { this.beats = []; this.bars = []; this.at = 0; this.end = 0; this.jumps = 0; }
  // shift: where this frame's left edge sits on the long tab
  place(r, w) {
    if (!this.beats.length) return 0;
    const old = this.beats.map(b => ({ x: b.x, notes: this.vote(b) })), tries = new Map();
    for (const a of old) for (const b of r.beats) if (b.notes.length && same(a.notes, b.notes)) { const k = Math.round(a.x - b.x); tries.set(k, (tries.get(k) || 0) + 1); }
    let best = null;
    for (const k of tries.keys()) {
      if (k < this.at - w * .5) continue;                       // the tab only moves forward (a little slack)
      let hit = 0, seen = 0, off = 0;
      for (const b of r.beats) { const x = b.x + k; if (x > this.end - 20) continue; seen++;
        const m = old.find(a => Math.abs(a.x - x) <= NEAR); if (m && same(m.notes, b.notes)) { hit++; off += m.x - x; } }
      const score = hit - (seen - hit) * 1.5;
      if (hit >= 3 && hit > seen * .6 && (!best || score > best.score)) best = { score, k: k + off / hit };
    }
    return best ? best.k : null;
  }
  add(r, w) {
    let k = this.place(r, w);
    if (k === null) { k = this.end + 40; this.jumps++; }        // nothing in common with what came before: a new page
    this.at = k; const edge = 26;
    for (const b of r.beats) {
      if (b.x < edge || b.x > w - edge) continue;               // may be cut off; another frame shows it whole
      const x = b.x + k, mid = Math.min(b.x, w - b.x);
      let m = this.beats.find(a => Math.abs(a.x - x) <= NEAR);
      if (!m) { m = { x, seen: [], mid: -1 }; this.beats.push(m); }
      m.seen.push(b.notes); if (mid > m.mid) Object.assign(m, { mid, beams: b.beams, joined: b.joined, dot: b.dot, tuplet: b.tuplet, long: b.long });
    }
    for (const q of r.bars) if (q > 4 && q < w - 4 && !this.bars.some(a => Math.abs(a - q - k) <= 12)) this.bars.push(q + k);
    this.beats.sort((a, b) => a.x - b.x); this.bars.sort((a, b) => a - b);
    this.end = Math.max(this.end, k + w);
  }
  vote(b) {
    const out = [];
    for (let s = 1; s <= 6; s++) { const v = new Map(); let any = 0;
      for (const f of b.seen) for (const n of f) if (n.string === s) { v.set(n.fret, (v.get(n.fret) || 0) + n.sure); any++; }
      if (any * 2 > b.seen.length) { const [fret, w] = [...v].sort((a, c) => c[1] - a[1])[0]; out.push({ string: s, fret, sure: w / b.seen.length }); } }
    return out;
  }
  // Bars of {notes, dur, dot, tuplet, tie}; full: bar line on both sides; length in quarter notes.
  result() {
    const cuts = [-Infinity, ...this.bars, Infinity], out = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const beats = this.beats.filter(b => b.x > cuts[i] && b.x <= cuts[i + 1]).map(b => {
        const notes = this.vote(b), dur = b.beams ? 4 << b.beams : b.long ? 4 : 2;
        return { notes, dur, dot: b.dot, tuplet: b.tuplet, x: b.x };
      });
      const inside = i > 0 && i + 2 < cuts.length;
      if (!beats.length) { if (inside && cuts[i + 1] - cuts[i] > 40) out.push({ beats: [], length: 0, full: true }); continue; }   // keep it, so later bars keep their numbers
      const length = beats.reduce((a, b) => a + 4 / b.dur * (b.dot ? 1.5 : 1) * (b.tuplet ? [0, 0, 0, 2 / 3, 0, 4 / 5, 4 / 6, 4 / 7][b.tuplet] : 1), 0);
      out.push({ beats, length, full: i > 0 && i + 2 < cuts.length });
    }
    return out;
  }
}

export function toTex(bars, { title = 'Tab from video', tempo = 120, beatsPerBar = 4 } = {}) {
  let last = [];
  const beat = b => {
    let n; if (b.notes.length) { last = b.notes; n = b.notes.map(n => `${n.fret === 'X' ? 'x' : n.fret}.${n.string}`); }
    else n = last.map(n => `-.${n.string}`);                    // a stem with no number holds the note before it
    const fx = [b.dot && 'd', b.tuplet && `tu ${b.tuplet}`].filter(Boolean).join(' ');
    return `${n.length ? `(${n.join(' ')})` : 'r'}.${b.dur}${fx ? ` {${fx}}` : ''}`;
  };
  return `\\title "${title.replace(/["\\]/g, '')}"\n\\tempo ${tempo}\n.\n\\ts ${beatsPerBar} 4\n` + bars.map(b => b.beats.map(beat).join(' ') || 'r.1').join(' |\n');
}

// Joins what was read from many frames into one long tab, and turns that into alphaTex.
const same = (a, b) => a.length === b.length && a.every((n, i) => n.string === b[i].string && n.fret === b[i].fret);
const NEAR = 5, most = a => a.map((v, i) => [a.filter(q => q === v).length, -i, v]).sort((p, q) => q[0] - p[0] || q[1] - p[1])[0][2];

export class Assembler {
  constructor() { this.beats = []; this.bars = []; this.tuplets = []; this.words = []; this.times = []; this.at = 0; this.end = 0; this.jumps = 0; this.reads = 0; this.looks = []; }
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
    this.at = k; this.reads++; const edge = 26;
    for (const b of r.beats) {
      if (b.x < edge || b.x > w - edge) continue;               // may be cut off; another frame shows it whole
      const x = b.x + k, mid = Math.min(b.x, w - b.x);
      let m = this.beats.find(a => Math.abs(a.x - x) <= NEAR);
      if (!m) { m = { x, seen: [], mid: -1 }; this.beats.push(m); }
      m.seen.push(b.notes); (m.links ??= []).push(b.link || ''); if (mid > m.mid) Object.assign(m, { mid, beams: b.beams, joined: b.joined, whole: b.whole, dot: b.dot, long: b.long });
    }
    for (const q of r.bars) { if (q < 5 || q > w - 5) continue; const o = this.bars.find(a => Math.abs(a.x - q - k) <= 12); if (!o) this.bars.push({ x: q + k, hits: 1, at: this.reads }); else if (o.at !== this.reads) { o.hits++; o.at = this.reads; } }
    this.looks.push([k + edge + 6, k + w - edge - 6]);
    for (const [l, q] of r.tuplets) if (l > 6 && q < w - 6 && !this.tuplets.some(t => Math.abs(t[0] - l - k) < 12)) this.tuplets.push([l + k, q + k]);
    for (const t of r.times || []) if (t.x > edge + 6 && t.x < w - edge - 6) { const o = this.times.find(a => Math.abs(a.x - t.x - k) < 16); if (o) o.seen.push(`${t.n} ${t.d}`); else this.times.push({ x: t.x + k, seen: [`${t.n} ${t.d}`] }); }
    for (const t of r.words) if (t.x > 4 && t.x + t.w < w - 4 && !this.words.some(o => Math.abs(o.x - t.x - k) < 24 && Math.abs(o.y - t.y) < 8)) this.words.push({ ...t, x: t.x + k });
    this.beats.sort((a, b) => a.x - b.x); this.bars.sort((a, b) => a.x - b.x);
    this.end = Math.max(this.end, k + w);
  }
  vote(b) {
    const out = [];
    for (let s = 1; s <= 6; s++) { const v = new Map(); let any = 0;
      for (const f of b.seen) for (const n of f) if (n.string === s) { v.set(n.fret, (v.get(n.fret) || 0) + n.sure); any++; }
      if (any * 2 > b.seen.length) { const [fret, w] = [...v].sort((a, c) => c[1] - a[1])[0]; 
        const bends = b.seen.flatMap(f => f.filter(n => n.string === s && n.bend).map(n => JSON.stringify(n.bend)));
        out.push({ string: s, fret, sure: w / b.seen.length, bend: bends.length * 3 >= b.seen.length ? JSON.parse(most(bends)) : null }); } }
    return out;
  }
  // Bars of {beats, length in quarter notes, words}; full: bar line on both sides.
  result() {
    // what shows up in only a few of the looks at its spot is not part of the tab (the playback line, mostly)
    const real = (n, a, need = 2) => n * need > this.looks.filter(([l, r]) => a.x > l && a.x < r).length, cuts = [-Infinity, ...this.bars.filter(a => real(a.hits, a)).map(a => a.x), Infinity], out = [], all = this.beats.filter(b => real(b.seen.length, b, b.seen.some(n => n.length) ? 3 : 2)).map(b => ({ x: b.x, notes: this.vote(b), dur: b.whole ? 1 : b.beams ? 4 << b.beams : b.long ? 4 : 2, dot: b.dot, link: most(b.links) }));
    // the notes inside a bracket say what kind of tuplet it is: count them in units of the shortest
    for (const [l, r] of this.tuplets) {
      const g = all.filter(b => b.x > l - 8 && b.x < r + 8), top = Math.max(...g.map(b => b.dur)), n = Math.round(g.reduce((a, b) => a + top / b.dur * (b.dot ? 1.5 : 1), 0));
      if (g.length > 1 && [3, 5, 6, 7, 9, 10, 11, 12, 13].includes(n)) for (const b of g) b.tuplet = n;
    }
    const times = this.times.filter(t => real(t.seen.length, t)).map(t => ({ x: t.x, time: most(t.seen).split(' ').map(Number) }));
    for (let i = 0; i + 1 < cuts.length; i++) {
      const beats = all.filter(b => b.x > cuts[i] && b.x <= cuts[i + 1]), full = i > 0 && i + 2 < cuts.length, words = this.words.filter(t => t.x + 20 > cuts[i] && t.x + 20 <= cuts[i + 1]), time = times.find(t => t.x > cuts[i] && t.x <= cuts[i + 1])?.time;
      if (!beats.length) { if (full && cuts[i + 1] - cuts[i] > 40) out.push({ beats, length: 0, full, words, time }); continue; }   // keep it, so later bars keep their numbers
      out.push({ beats, full, words, time, length: beats.reduce((a, b) => a + 4 / b.dur * (b.dot ? 1.5 : 1) * (b.tuplet ? (b.tuplet < 5 ? 2 : b.tuplet < 9 ? 4 : 8) / b.tuplet : 1), 0) });
    }
    return out;
  }
}

export function toTex(bars, { title = 'Tab from video', tempo = 120, beatsPerBar = 4 } = {}) {
  let last = [];
  const beat = b => {
    let n; if (b.notes.length) { last = b.notes; n = b.notes.map(n => {
      const f = [], d = n.bend; if (d) f.push(`b (${d.pre ? d.up : 0} ${d.up}${d.back === null ? '' : ' ' + d.back})`);
      if (b.link) f.push(b.link === 'sl' ? 'sl' : 'h');
      return `${n.fret === 'X' ? 'x' : n.fret}.${n.string}${f.length ? `{${f.join(' ')}}` : ''}`; }); }
    else n = last.map(n => `-.${n.string}`);                    // a stem with no number holds the note before it
    const fx = [b.dot && 'd', b.tuplet && `tu ${b.tuplet}`].filter(Boolean).join(' ');
    return `${n.length ? `(${n.join(' ')})` : 'r'}.${b.dur}${fx ? ` {${fx}}` : ''}`;
  };
  return `\\title "${title.replace(/["\\]/g, '')}"\n\\tempo ${tempo}\n.\n\\ts ${beatsPerBar} 4\n` + bars.map(b => (b.time ? `\\ts ${b.time.join(' ')} ` : '') + (b.section ? `\\section "${b.section}" ` : '') + (b.tempo ? `\\tempo ${b.tempo} ` : '') + (b.beats.map(beat).join(' ') || 'r.1')).join(' |\n');
}

// texts: what the words over the staff say, in the order of A.words
export function finish(A, o) {
  (o.texts || []).forEach((t, i) => { if (A.words[i]) A.words[i].text = t; });
  const bars = A.result(); let count = 0;
  for (const b of bars) for (const t of b.words) {
    const n = /=\s*(\d{2,3})\b/.exec(t.text || '') || /^[^A-Za-z\d]{0,4}(\d{2,3})$/.exec((t.text || '').trim()), name = (t.text || '').replace(/[^\w .,'&()+-]/g, '').trim();
    if (n && +n[1] >= 30 && +n[1] <= 400) { b.tempo = +n[1]; count++; } else if (/[A-Za-z]{3}/.test(name) && !b.section) { b.section = name; count++; }
  }
  let need = o.beatsPerBar || 4; for (const b of bars) { if (b.time) need = b.time[0] * 4 / b.time[1]; b.need = need; }   // a signature counts until the next one
  return { stems: bars.some(b => b.beats.some(t => t.dur > 1)), tex: bars.some(b => b.beats.length) ? toTex(bars, o) : '', jumps: A.jumps, texts: count,
    bars: bars.map(b => ({ n: b.beats.length, length: b.length, full: b.full, need: b.need, time: b.time, section: b.section, tempo: b.tempo, unsure: b.beats.some(t => t.notes.some(n => n.sure < .8)) })) };
}

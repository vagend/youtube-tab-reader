// Joins what was read from many frames into one long tab, and turns that into alphaTex.
const same = (a, b) => a.length === b.length && a.every((n, i) => n.string === b[i].string && n.fret === b[i].fret);
const NEAR = 5, most = a => a.map((v, i) => [a.filter(q => q === v).length, -i, v]).sort((p, q) => q[0] - p[0] || q[1] - p[1])[0][2];

// Do two pictures of a bar number show the same one? 1 maybe, -1 no, 0 can't tell
export const alike = (a, b) => {
  const ink = p => { let n = 0; for (let y = 2; y < 22; y++) for (let x = 3; x < 41; x++) if (p[y * 44 + x] > .2) n++; return n; }; if (!a || !b || ink(a) < 20 || ink(b) < 20) return 0;
  let best = -1; for (let dy = -1; dy < 2; dy++) for (let dx = -3; dx < 4; dx++) { let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; for (let y = 2; y < 22; y++) for (let x = 3; x < 41; x++) { const p = a[y * 44 + x], q = b[(y + dy) * 44 + x + dx]; n++; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; } best = Math.max(best, (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n) + 1e-9)); }
  return best > .9 ? 1 : best < .8 ? -1 : 0;
};
export class Assembler {
  constructor() { this.beats = []; this.bars = []; this.tuplets = []; this.words = []; this.times = []; this.waves = []; this.letters = 0; this.at = 0; this.end = 0; this.jumps = 0; this.reads = 0; this.looks = []; }
  // shift: where this frame's left edge sits on the long tab
  place(r, w) {
    if (!this.beats.length) return 0;
    const old = this.beats.map(b => ({ x: b.x, hidden: b.hidden, notes: this.vote(b) })), tries = new Map();
    for (const a of old) for (const b of r.beats) if (b.notes.length && same(a.notes, b.notes)) { const k = Math.round(a.x - b.x); tries.set(k, (tries.get(k) || 0) + 1); }
    let best = null; const fits = [];
    for (const k of tries.keys()) {
      if (k < this.at - w * .5) continue;                       // the tab only moves forward (a little slack)
      let hit = 0, seen = 0, off = 0;
      for (const b of r.beats) { const x = b.x + k; if (x > this.end - 20 || b.hidden) continue; const m = old.find(a => Math.abs(a.x - x) <= NEAR); if (m?.hidden) continue; seen++;
        if (m && same(m.notes, b.notes)) { hit++; off += m.x - x; } }
      let lines = 0; for (const q of r.bars) { const x = q + k; if (q < 8 || q > w - 8 || x > this.end - 20) continue; const o = this.bars.find(a => Math.abs(a.x - x) <= 12); lines += o ? 1 + Math.min(0, alike(o.mark, r.marks?.[r.bars.indexOf(q)])) * 30 : -3; }
      const score = hit - (seen - hit) * 4 + lines * 2;           // strict: repeated licks look almost alike
      if (hit >= 3 && hit > seen * .6 && (!best || score > best.score || score === best.score && k > best.k)) best = { score, k: k + off / hit };
      if (hit >= 3 && hit === seen && lines >= 0) fits.push({ score, k: k + off / hit });
    }
    // a lick that repeats exactly fits in several places: take the one that makes the bar where the pages meet add up
    fits.sort((p, q) => q.score - p.score); const spots = fits.filter((f, i) => fits.findIndex(g => Math.abs(g.k - f.k) < 12) === i).slice(0, 8);
    if (best && spots.length > 1 && Math.abs(spots[0].k - best.k) < 12) for (const f of spots) { const s = this.seam(r, w, f.k); if (s === null) break; if (s) { best = f; break; } }
    return best ? best.k : null;
  }
  // Would the bar where this page meets the ones before be complete, with the page at k? null: no way to tell
  seam(r, w, k) {
    const a = Object.assign(new Assembler(), structuredClone({ ...this, bars: this.bars.map(b => ({ ...b, mark: null })) })), x = this.end - 20; a.add(r, w, k);
    let need = null; const bars = a.result(), sums = bars.filter(b => b.full && !b.time).map(b => Math.round(b.length * 100) / 100), usual = sums.length ? most(sums) : 4;
    for (const b of bars) { if (b.time) need = b.time[0] * 4 / b.time[1]; if (b.to >= x) return b.full ? Math.abs(b.length - (need ?? usual)) < .02 : null; }
    return null;
  }
  add(r, w, at) {
    let k = at ?? this.place(r, w);
    if (k === null) { k = this.end + 40; this.jumps++; }        // nothing in common with what came before: a new page
    this.at = k; this.reads++; const edge = 26;
    for (const b of r.beats) {
      if (b.x < edge || b.x > w - edge) continue;               // may be cut off; another frame shows it whole
      const x = b.x + k, shown = !b.hidden || b.rest, mid = Math.min(b.x, w - b.x);
      let m = this.beats.find(a => Math.abs(a.x - x) <= NEAR);
      if (!m) { m = { x, seen: [], mid: -1, hits: 0 }; this.beats.push(m); }
      m.hits++; if (m.hidden && shown) Object.assign(m, { seen: [], links: [], drawn: [], rests: [], kinds: [], mid: -1, hidden: false }); else if (!shown && m.seen.length && !m.hidden) continue; if (!shown) m.hidden = true;   // the playback line is on it: another look decides
      if (b.tap) m.taps = (m.taps || 0) + 1; if (b.tremolo) (m.tremolos ??= []).push(b.tremolo);
      m.seen.push(b.notes); (m.links ??= []).push(b.link || ''); (m.drawn ??= []).push(b.slide ? 'sl' : b.slur ? 'h' : ''); (m.rests ??= []).push(b.rest || 0); if (b.link === 'H' || b.link === 'P') this.letters++; (m.kinds ??= []).push([mid, JSON.stringify({ beams: b.beams, joined: b.joined, whole: b.whole, dot: b.dot, long: b.long })]); m.mid = Math.max(m.mid, mid);
      const good = m.kinds.filter(q => q[0] > 60), kinds = (good.length ? good : m.kinds).sort((p, q) => q[0] - p[0]).map(q => q[1]); Object.assign(m, JSON.parse(most(kinds)));   // near the edge a beam may be cut off
    }
    for (const q of r.bars) { if (q < 5 || q > w - 5) continue; const o = this.bars.find(a => Math.abs(a.x - q - k) <= 12); if (!o) this.bars.push({ x: q + k, hits: 1, at: this.reads, mark: r.marks?.[r.bars.indexOf(q)] }); else if (o.at !== this.reads) { o.hits++; o.at = this.reads; o.mark ??= r.marks?.[r.bars.indexOf(q)]; } }
    this.looks.push([k + edge + 6, k + w - edge - 6]);
    for (const [l, q] of r.tuplets) if (l > 6 && q < w - 6 && !this.tuplets.some(t => Math.abs(t[0] - l - k) < 12)) this.tuplets.push([l + k, q + k]);
    for (const t of r.times || []) if (t.x > edge + 6 && t.x < w - edge - 6) { const o = this.times.find(a => Math.abs(a.x - t.x - k) < 16); if (o) o.seen.push(`${t.n} ${t.d}`); else this.times.push({ x: t.x + k, seen: [`${t.n} ${t.d}`] }); }
    for (const t of r.words) if (t.x > 4 && t.x + t.w < w - 4) { const o = this.words.find(o => Math.abs(o.x - t.x - k) < 24 && Math.abs(o.y - t.y) < 8); if (o) o.end = Math.max(o.end, t.end + k); else this.words.push({ ...t, x: t.x + k, end: t.end + k }); }
    for (const [l, q] of r.waves || []) { const o = this.waves.find(o => o[0] < q + k && o[1] > l + k); if (o) { o[0] = Math.min(o[0], l + k); o[1] = Math.max(o[1], q + k); } else this.waves.push([l + k, q + k]); }
    this.beats.sort((a, b) => a.x - b.x); this.bars.sort((a, b) => a.x - b.x);
    this.end = Math.max(this.end, k + w);
  }
  vote(b) {
    const out = [];
    for (let s = 1; s <= 6; s++) { const v = new Map(); let any = 0;
      for (const f of b.seen) for (const n of f) if (n.string === s) { v.set(n.fret, (v.get(n.fret) || 0) + n.sure); any++; }
      if (any * 2 > b.seen.length) { const [fret, w] = [...v].sort((a, c) => c[1] - a[1])[0]; 
        const bends = b.seen.flatMap(f => f.filter(n => n.string === s && n.bend).map(n => JSON.stringify(n.bend)));
        const way = d => most( b.seen.flatMap(f => f.filter(n => n.string === s).map(n => n[d] || 0)));
        out.push({ string: s, fret, paren: !!way('paren'), in: way('in'), out: way('out'), vibrato: this.waves.some(([l, r]) => b.x > l - 10 && b.x < r - 8), sure: w / b.seen.length, bend: bends.length * 3 >= b.seen.length ? JSON.parse(most(bends)) : null }); } }
    return out.some(n => n.sure > .95) ? out.filter(n => n.sure > .7) : out;
  }
  // Bars of {beats, length in quarter notes, words}; full: bar line on both sides.
  result() {
    // what shows up in only a few of the looks at its spot is not part of the tab (the playback line, mostly)
    const letters = this.letters * 15 > this.beats.reduce((a, b) => a + b.seen.length, 0);          // this video writes H, P and sl; otherwise go by the slurs and strokes
    const real = (n, a, need = 2) => n * need > this.looks.filter(([l, r]) => a.x > l && a.x < r).length, cuts = [-Infinity, ...this.bars.filter(a => real(a.hits, a)).map(a => a.x), Infinity], out = [], all = this.beats.filter(b => real(b.hits, b, b.seen.some(n => n.length) ? 3 : 2)).map(b => ({ x: b.x, notes: this.vote(b), rest: most(b.rests), dur: most(b.rests) ? most(b.rests) : b.whole ? 1 : b.beams ? 4 << b.beams : b.long ? 4 : 2, dot: b.dot, tap: b.taps * 3 >= b.hits, tremolo: b.tremolos?.length * 2 > b.hits ? most(b.tremolos) : 0, link: letters ? most(b.links) : most(b.drawn) }));
    // an arrow that reaches its top over a held (7) began on the 7 before it
    all.forEach((b, i) => { for (const n of b.notes) { const p = n.paren && n.bend?.pre && all[i - 1]?.notes.find(o => o.string === n.string && o.fret === n.fret); if (p && !p.bend) p.bend = { up: n.bend.up, pre: false, back: null }; } });
    // the notes inside a bracket say what kind of tuplet it is: count them in units of the shortest
    for (const [l, r] of this.tuplets) {
      const g = all.filter(b => b.x > l - 8 && b.x < r + 8), top = Math.max(...g.map(b => b.dur)), n = Math.round(g.reduce((a, b) => a + top / b.dur * (b.dot ? 1.5 : 1), 0));
      if (g.length > 1 && [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].includes(n)) for (const b of g) b.tuplet = n;
    }
    const times = this.times.filter(t => real(t.seen.length, t)).map(t => ({ x: t.x, time: most(t.seen).split(' ').map(Number) }));
    for (let i = 0; i + 1 < cuts.length; i++) {
      const beats = all.filter(b => b.x > cuts[i] && b.x <= cuts[i + 1]), full = i > 0 && i + 2 < cuts.length, words = this.words.filter(t => t.x + 20 > cuts[i] && t.x + 20 <= cuts[i + 1]), time = times.find(t => t.x > cuts[i] && t.x <= cuts[i + 1])?.time;
      if (!beats.length) { if (full && cuts[i + 1] - cuts[i] > 40) out.push({ beats, length: 0, full, words, time }); continue; }   // keep it, so later bars keep their numbers
      out.push({ beats, full, words, time, to: cuts[i + 1], length: beats.reduce((a, b) => a + 4 / b.dur * (b.dot ? 1.5 : 1) * (b.tuplet ? inSpace(b.tuplet) / b.tuplet : 1), 0) });
    }
    return out;
  }
}

const inSpace = n => n < 5 ? 2 : n < 9 ? 4 : 8;
const TUNING = ['', '\\tuning Eb4 Bb3 Gb3 Db3 Ab2 Eb2\n', '\\tuning D4 A3 F3 C3 G2 D2\n'];
export function toTex(bars, { title = 'Tab from video', tempo = 120, beatsPerBar = 4, tuning = 0 } = {}) {
  let last = [];
  const beat = b => {
    let n; if (b.notes.length) { const was = last; last = b.notes; n = b.notes.map(n => {
      const f = [], d = n.bend, held = n.paren && was.some(o => o.string === n.string && o.fret === n.fret); if (n.paren && !held) f.push('g'); /* (7) right after a 7 is the same note, held */ if (d) f.push(`b (${d.pre ? d.up : 0} ${d.up}${d.back === null ? '' : ' ' + d.back})`);
      if (n.in) f.push(n.in > 0 ? 'sib' : 'sia'); if (n.out && !b.link) f.push(n.out > 0 ? 'sou' : 'sod'); if (n.vibrato) f.push('v'); if (b.mute) f.push('pm');
      if (b.link) f.push(b.link === 'sl' ? 'sl' : 'h');
      return `${held ? '-' : n.fret === 'X' ? 'x' : n.fret}.${n.string}${f.length ? `{${f.join(' ')}}` : ''}`; }); }
    else if (b.rest) n = [];
    else n = last.map(n => `-.${n.string}`);                    // a stem with no number holds the note before it
    const fx = [b.dot && 'd', b.tap && 'tt', b.tremolo && `tp ${b.tremolo}`, b.tuplet && `tu ${b.tuplet} ${inSpace(b.tuplet)}`, b.text && `txt "${b.text}"`].filter(Boolean).join(' ');
    return `${n.length ? `(${n.join(' ')})` : 'r'}.${b.dur}${fx ? ` {${fx}}` : ''}`;
  };
  return `\\title "${title.replace(/["\\]/g, '')}"\n\\tempo ${tempo}\n.\n${TUNING[tuning]}\\ts ${beatsPerBar} 4\n` + bars.map(b => (b.time ? `\\ts ${b.time.join(' ')} ` : '') + (b.section ? `\\section "${b.section}" ` : '') + (b.tempo ? `\\tempo ${b.tempo} ` : '') + (b.beats.map(beat).join(' ') || 'r.1')).join(' |\n');
}

// texts: what the words over the staff say, in the order of A.words
export function finish(A, o) {
  (o.texts || []).forEach((t, i) => { if (A.words[i]) A.words[i].text = t; });
  // chord names close together were read as one text: "A5 G5", where 5 often looks like S
  const chord = /^[A-G][#b]?(S|5|m|maj|min|sus|dim|aug|add|\d)*(\/[A-G][#b]?)?$/;
  A.words = A.words.flatMap(t => { const s = (t.text || '').trim(), p = s.split(/\s+/); if (p.length < 2 || !p.every(q => chord.test(q))) return [t]; let at = 0; return p.map(q => { const i = s.indexOf(q, at); at = i + q.length; return { ...t, text: q, x: t.x + t.w * i / s.length, w: t.w * q.length / s.length }; }); });
  const bars = A.result(); let count = 0;
  let tuning = 0; const all = bars.flatMap(b => b.beats);
  for (const b of bars) for (const t of b.words) {
    const text = (t.text || '').trim(), n = /=\s*(\d{2,3})\b/.exec(text) || /^[^A-Za-z\d]{0,4}(\d{2,3})$/.exec(text), name = text.replace(/[^\w .,'&()+#\/-]/g, '').trim().replace(/^([A-G][#b]?)S(?=$|\/)/, '$15').replace(/^N\W?C\W?$/, 'N.C.');
    const down = /tun|down|step/i.test(name) && /(1\/2|half|full|whole|1)\s*step/i.exec(name);
    if (n && +n[1] >= 30 && +n[1] <= 400) b.tempo = +n[1];
    else if (/^P\W{0,2}M\b/.test(name)) { for (const q of all) if (q.x > t.x - 12 && q.x < t.end + 6) q.mute = true; }
    else if (/^(solo|intro|verse|pre|chorus|bridge|outro|interlude|riff|break|main|theme|part|lick|section|ending|fill|exercise|example)\b/i.test(name)) b.section ||= name;
    else if (/^(N\W?C\W?|[A-G][#b]?(m|maj|min|sus|dim|aug|add|\d|\+|[#b]\d|\(|\)|\/[A-G][#b]?)*)$/.test(name) || /[A-Za-z]{3}/.test(name) && !/^full$/i.test(name)) {
      if (down && /down|flat|lower/i.test(name)) tuning = /1\/2|half/i.test(down[1]) ? 1 : 2;
      const q = b.beats.reduce((p, c) => !p || Math.abs(c.x - t.x - t.w / 2) < Math.abs(p.x - t.x - t.w / 2) ? c : p, null); if (!q) continue; q.text = q.text ? q.text + '  ' + name : name;
    } else continue;
    count++;
  }
  let need = o.beatsPerBar || 4; for (const b of bars) { if (b.time) need = b.time[0] * 4 / b.time[1]; b.need = need; if (b.beats.length === 1 && b.beats[0].rest === 1) b.length = need; }   // a signature counts until the next one
  return { stems: bars.some(b => b.beats.some(t => t.dur > 1)), tex: bars.some(b => b.beats.length) ? toTex(bars, { ...o, tuning }) : '', jumps: A.jumps, texts: count, tuning,
    bars: bars.map(b => ({ n: b.beats.length, length: b.length, full: b.full, need: b.need, time: b.time, section: b.section, tempo: b.tempo, unsure: b.beats.some(t => t.notes.some(n => n.sure < .8)) })) };
}

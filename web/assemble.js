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
  constructor() { this.beats = []; this.bars = []; this.tuplets = []; this.words = []; this.times = []; this.waves = []; this.line = new Map(); this.depths = []; this.clock = []; this.letters = 0; this.at = 0; this.end = 0; this.jumps = 0; this.reads = 0; this.looks = []; }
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
    this.fit = best ? best.score : 0; return best ? best.k : null;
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
    for (const d of r.dives || []) for (const [x, y] of d) { const i = Math.round(x + k), o = this.line.get(i); if (o) { o[0] += y; o[1]++; } else this.line.set(i, [y, 1]); }
    for (const d of r.depths || []) { const o = this.depths.find(o => Math.abs(o.x - d.x - k) < 10); if (o) { if (d.n) o.seen.push(d.n); } else this.depths.push({ ...d, x: d.x + k, seen: d.n ? [d.n] : [] }); }
    for (const [l, q, big] of r.waves || []) { const o = this.waves.find(o => o[0] < q + k && o[1] > l + k); if (o) { o[0] = Math.min(o[0], l + k); o[1] = Math.max(o[1], q + k); } else this.waves.push([l + k, q + k, big]); }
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
        out.push({ string: s, fret, paren: !!way('paren'), in: way('in'), out: way('out'), vibrato: (q => q ? q[2] ? 2 : 1 : 0)(this.waves.find(([l, r]) => b.x > l - 10 && b.x < r - 8)), sure: w / b.seen.length, bend: bends.length * 3 >= b.seen.length ? JSON.parse(most(bends)) : null }); } }
    return out.some(n => n.sure > .95) ? out.filter(n => n.sure > .7) : out;
  }
  // What the whammy bar does during each beat: [start, end] or [start, how far along, lowest, end], in quarter tones
  whammy(all) {
    if (!this.line.size || !this.depths.length) return; const at = x => { for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { const o = this.line.get(Math.round(x) + d); if (o) return o[0] / o[1]; } return null; };
    // the line sits 33.8 + 8.94 ln(steps) under its resting height, 20 being the gap between two strings
    const known = this.depths.filter(d => d.seen.length).map(d => ({ x: d.x, n: most(d.seen), y: at(d.x) })).filter(d => d.y !== null), rest = known.map(d => d.y - 33.8 - 8.94 * Math.log(d.n)).sort((a, b) => a - b);
    const top = [...this.line.values()].map(o => o[0] / o[1]).sort((a, b) => a - b), high = top[Math.floor(top.length * .01)], fit = rest.length ? rest[rest.length >> 1] : high, zero = Math.abs(fit - high) < 4 ? high : fit;   // where the line starts, if it ever does
    const value = x => { const y = at(x); if (y === null) return null; const v = Math.exp((y - zero - 33.8) / 8.94), d = this.depths.reduce((p, c) => Math.abs(c.x - x) < (p ? Math.abs(p.x - x) : 18) ? c : p, null), n = d?.seen.length ? most(d.seen) : null;
      if (n && Math.abs(Math.log(v / n)) < .45) return n; if (v < .2) return 0; if (d?.part) return (Math.floor(v) + Math.min(.75, Math.max(.25, Math.round((v % 1) * 4) / 4))); return v < 4 ? Math.round(v * 4) / 4 : Math.round(v * 2) / 2; };
    all.forEach((b, i) => {
      const e = all[i + 1]?.x ?? b.x + 60, xs = []; for (let x = Math.round(b.x) - 3; x <= e + 3; x++) if (this.line.has(x)) xs.push(x); if (xs.length < Math.min(12, (e - b.x) * .3)) return;
      const l = Math.max(xs[0], Math.round(b.x)), r = Math.min(xs.at(-1), Math.round(e)); if (l > b.x + (e - b.x) * .5 && value(l) > .5) return;
      const v0 = value(l) ?? 0, v1 = value(r) ?? v0; let low = l; for (const x of xs) if (x >= l && x <= r && at(x) > at(low) + .3) low = x; const m = value(low) ?? 0;
      if (!v0 && !v1 && !m) return; const t = -4; b.dive = m > Math.max(v0, v1) + .2 && low - l > 4 && r - low > 4 ? [v0 * t, Math.round((low - b.x) / (e - b.x) * 60), m * t, v1 * t] : [v0 * t, v1 * t];
    });
  }
  // Bars of {beats, length in quarter notes, words}; full: bar line on both sides.
  cuts() { return [-Infinity, ...this.bars.filter(a => a.hits * 2 > this.looks.filter(([l, r]) => a.x > l && a.x < r).length).map(a => a.x), Infinity]; }
  // lines: bar lines shared with another guitar. Then every bar is kept, so both have the same bars
  result(lines) {
    // what shows up in only a few of the looks at its spot is not part of the tab (the playback line, mostly)
    const letters = this.lettered ?? this.letters * 15 > this.beats.reduce((a, b) => a + b.seen.length, 0);          // this video writes H, P and sl; otherwise go by the slurs and strokes
    const real = (n, a, need = 2) => n * need > this.looks.filter(([l, r]) => a.x > l && a.x < r).length, cuts = lines ?? this.cuts(), out = [], all = this.beats.filter(b => real(b.hits, b, b.seen.some(n => n.length) ? 3 : 2)).map(b => ({ x: b.x, notes: this.vote(b), rest: most(b.rests), whole: b.whole, dur: most(b.rests) ? most(b.rests) : b.whole ? 1 : b.beams ? 4 << b.beams : b.long ? 4 : 2, dot: b.dot, tap: b.taps * 3 >= b.hits, tremolo: b.tremolos?.length * 2 > b.hits ? most(b.tremolos) : 0, link: letters ? most(b.links) : most(b.drawn) }));
    // a slide or hammer-on needs another fret on the same string to go to, and nothing slides from an open string
    all.forEach((b, i) => { if (b.link === 'sl' && b.notes.length && b.notes.every(n => n.fret === 0)) b.link = ''; if (b.link && b.notes.length && all[i + 1]?.notes.length && b.notes.some(n => all[i + 1].notes.some(o => o.string === n.string)) && !b.notes.some(n => all[i + 1].notes.some(o => o.string === n.string && o.fret !== n.fret))) b.link = ''; });
    // an arrow that reaches its top over a held (7) began on the 7 before it
    all.forEach((b, i) => { for (const n of b.notes) { const p = n.paren && n.bend?.pre && all[i - 1]?.notes.find(o => o.string === n.string && o.fret === n.fret); if (p && !p.bend) p.bend = { up: n.bend.up, pre: false, back: null }; } });
    // the notes inside a bracket say what kind of tuplet it is: count them in units of the shortest
    for (const [l, r] of this.tuplets) {
      const g = all.filter(b => b.x > l - 8 && b.x < r + 8), top = Math.max(...g.map(b => b.dur)), n = Math.round(g.reduce((a, b) => a + top / b.dur * (b.dot ? 1.5 : 1), 0));
      if (g.length > 1 && [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].includes(n)) for (const b of g) b.tuplet = n;
    }
    this.whammy(all);
    const times = this.times.filter(t => real(t.seen.length, t)).map(t => ({ x: t.x, time: most(t.seen).split(' ').map(Number) }));
    for (let i = 0; i + 1 < cuts.length; i++) {
      const beats = all.filter(b => b.x > cuts[i] && b.x <= cuts[i + 1]), full = i > 0 && i + 2 < cuts.length, words = this.words.filter(t => t.x + 20 > cuts[i] && t.x + 20 <= cuts[i + 1]), time = times.find(t => t.x > cuts[i] && t.x <= cuts[i + 1])?.time;
      if (!beats.length) { if (lines || full && cuts[i + 1] - cuts[i] > 40) out.push({ beats, length: 0, full, words, time, from: cuts[i], to: cuts[i + 1] }); continue; }   // keep it, so later bars keep their numbers
      out.push({ beats, full, words, time, from: cuts[i], to: cuts[i + 1], length: beats.reduce((a, b) => a + 4 / b.dur * (b.dot ? 1.5 : 1) * (b.tuplet ? inSpace(b.tuplet) / b.tuplet : 1), 0) });
    }
    return out;
  }
}

const inSpace = n => n < 5 ? 2 : n < 9 ? 4 : 8;
const TUNING = ['', '\\tuning (Eb4 Bb3 Gb3 Db3 Ab2 Eb2)\n', '\\tuning (D4 A3 F3 C3 G2 D2)\n'];
// Joins the pages of every guitar on the screen: they share each page's place on the long tab
export class Score {
  constructor(n = 1) { this.parts = Array.from({ length: n }, () => new Assembler()); this.clock = []; }
  get jumps() { return this.parts[0].jumps; }
  add(rs, w) {
    if (this.parts.length === 1) return this.parts[0].add(rs[0], w);
    let k = null, fit = -Infinity; if (this.parts.every(p => !p.beats.length)) k = 0;
    else this.parts.forEach((p, i) => { if (!p.beats.length || !rs[i].beats.length) return; const q = p.place(rs[i], w); if (q !== null && p.fit > fit) { fit = p.fit; k = q; } });
    if (k === null) { k = Math.max(...this.parts.map(p => p.end)) + 40; this.parts[0].jumps++; }
    this.parts.forEach((p, i) => p.add(rs[i], w, k)); const end = Math.max(...this.parts.map(p => p.end)); for (const p of this.parts) p.end = end;
  }
  // the playback line was at x on the current page at time t (seconds)
  tick(t, x) { if (x !== null && this.parts[0].reads) this.clock.push([t, x + this.parts[0].at]); }
}
// How fast the playback line moves through the bars: [[bar number from 0, beats per minute]...], one for each change.
// runs: [{ clock, bars, first }], the stretches read apart, each with the place of its first bar in the whole
export function tempos(runs, whole) {
  if (!runs[0]?.clock) runs = [{ clock: runs, bars: whole, first: 0 }];
  const at = [0]; for (const b of whole) at.push(at.at(-1) + (b.full || runs.length > 1 ? b.need || 4 : b.length || b.need || 4));
  const pts = []; for (const { clock, bars, first } of runs) {
    const marks = []; bars.forEach((b, i) => {
      let q = at[first + i]; if (q === undefined) return; const need = whole[first + i]?.need || 4, ok = b.beats.length && Math.abs(b.length - need) < .02;
      if (b.beats.length) for (const t of ok ? b.beats : b.full ? b.beats.slice(0, 1) : []) { marks.push([t.x, q]); q += 4 / t.dur * (t.dot ? 1.5 : 1) * (t.tuplet ? inSpace(t.tuplet) / t.tuplet : 1); }
      else if (isFinite(b.from)) marks.push([b.from + 20, q]);
    }); marks.sort((a, b) => a[0] - b[0]);
    for (const [t, x] of clock) { const i = marks.findIndex((m, i) => x >= m[0] && x < marks[i + 1]?.[0]); if (i < 0) continue; const [a, p] = marks[i], [b, q] = marks[i + 1]; if (q > p) pts.push([t, p + (q - p) * (x - a) / (b - a)]); }
  }
  pts.sort((a, b) => a[0] - b[0]);
  const run = pts.filter((p, i) => (!i || p[1] > pts[i - 1][1] - .3) && (i + 1 === pts.length || p[1] < pts[i + 1][1] + .3)); if (run.length < 5) return [];
  // split into stretches of steady tempo, changing only at a bar line, with as few changes as explain the points
  const n = whole.length, first = at.map(q => { const i = run.findIndex(p => p[1] >= q - .05); return i < 0 ? run.length : i; });
  const S = [[0, 0, 0, 0, 0, 0]]; for (const [t, q] of run) { const s = S.at(-1); S.push([s[0] + 1, s[1] + t, s[2] + q, s[3] + t * t, s[4] + t * q, s[5] + q * q]); }
  const fit = (i, j) => { const [m, t, q, tt, tq, qq] = S[j].map((v, k) => v - S[i][k]); if (m < 4) return null; const vt = tt - t * t / m, c = tq - t * q / m, v = c / vt; return { v, err: Math.max(0, qq - q * q / m - v * c) }; };
  const best = [{ cost: 0 }]; for (let j = 1; j <= n; j++) { best[j] = { cost: Infinity }; for (let i = 0; i < j; i++) { if (best[i].cost === Infinity) continue; const f = fit(first[i], first[j]); if (!f || f.v < .3) continue; const cost = best[i].cost + f.err + .25; if (cost < best[j].cost) best[j] = { cost, i, v: f.v }; } }
  let j = n; while (j > 0 && best[j].cost === Infinity) j--; const out = []; for (; j > 0; j = best[j].i) out.unshift([best[j].i, Math.round(best[j].v * 60)]);
  return out.filter((c, i) => !i || Math.abs(c[1] / out[i - 1][1] - 1) > .03);
}
export function toTex(bars, { more = [], title = 'Tab from video', tempo = 120, beatsPerBar = 4, tuning = 0 } = {}) {
  let last = [];
  const head = more.length ? `\\track "Guitar ${more[0].n}"\n\\staff {tabs}\n` : '';
  const beat = b => {
    let n; if (b.notes.length) { const was = last; last = b.notes; n = b.notes.map(n => {
      const f = [], d = n.bend, held = n.paren && was.some(o => o.string === n.string && o.fret === n.fret); if (n.paren && !held) f.push('g'); /* (7) right after a 7 is the same note, held */ if (d) f.push(`b (${d.pre ? d.up : 0} ${d.up}${d.back === null ? '' : ' ' + d.back})`);
      if (n.in) f.push(n.in > 0 ? 'sib' : 'sia'); if (n.out && !b.link) f.push(n.out > 0 ? 'sou' : 'sod'); if (n.vibrato) f.push(n.vibrato > 1 ? 'vw' : 'v'); if (b.mute) f.push('pm');
      if (b.link) f.push(b.link === 'sl' ? 'sl' : 'h');
      return `${held ? '-' : n.fret === 'X' ? 'x' : n.fret}.${n.string}${f.length ? `{${f.join(' ')}}` : ''}`; }); }
    else if (b.rest) n = [];
    else n = last.map(n => `-.${n.string}`);                    // a stem with no number holds the note before it
    const fx = [b.dot && 'd', b.tap && 'tt', b.dive && (b.dive.length > 2 ? `tbe (0 ${b.dive[0]} ${b.dive[1]} ${b.dive[2]} 60 ${b.dive[3]})` : `tbe (0 ${b.dive.join(' 60 ')})`), b.tremolo && `tp ${b.tremolo}`, b.tuplet && `tu ${b.tuplet} ${inSpace(b.tuplet)}`, b.text && `txt "${b.text}"`].filter(Boolean).join(' ');
    return `${n.length ? `(${n.join(' ')})` : 'r'}.${b.dur}${fx ? ` {${fx}}` : ''}`;
  };
  return `\\title "${title.replace(/["\\]/g, '')}"\n\\tempo ${tempo}\n.\n${head}${TUNING[tuning]}\\ts ${beatsPerBar} 4\n` + bars.map(b => (b.time ? `\\ts ${b.time.join(' ')} ` : '') + (b.section ? `\\section "${b.section}" ` : '') + (b.tempo ? `\\tempo ${b.tempo} ` : '') + (b.beats.map(beat).join(' ') || 'r.1')).join(' |\n')
    + more.slice(1).map(p => { last = []; return `\n\\track "Guitar ${p.n}"\n\\staff {tabs}\n${TUNING[tuning]}` + p.bars.map(b => b.beats.map(beat).join(' ') || 'r.1').join(' |\n'); }).join('');
}

// Puts the words over the staff where they belong. lines: the bar lines, when guitars share them
function label(A, lines) {
  // chord names close together were read as one text: "A5 G5", where 5 often looks like S
  const chord = /^[A-G][#b]?(S|5|m|maj|min|sus|dim|aug|add|\d)*(\/[A-G][#b]?)?$/;
  A.words = A.words.flatMap(t => { const s = (t.text || '').trim(), p = s.split(/\s+/); if (p.length < 2 || !p.every(q => chord.test(q))) return [t]; let at = 0; return p.map(q => { const i = s.indexOf(q, at); at = i + q.length; return { ...t, text: q, x: t.x + t.w * i / s.length, w: t.w * q.length / s.length }; }); });
  const bars = A.result(lines); let count = 0;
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
  return { bars, tuning, count };
}
// Everything read from a video. The picture can change on the way, from one tab to two and back: each stretch is a Score of its own
export class Film {
  constructor() { this.runs = []; }
  start(guitars, t, tabs) { this.runs.push(Object.assign(new Score(guitars), { t, tabs })); }
  get now() { return this.runs.at(-1); }
  get words() { return this.runs.flatMap(r => r.parts.flatMap(p => p.words)); }
  // pictures of the bar numbers near each change of layout, to be read as text
  numbers() { return this.runs.length < 2 ? [] : this.runs.flatMap(r => { const b = r.parts[0].bars.filter(b => b.mark).sort((a, b) => a.x - b.x); return b.length > 10 ? [...b.slice(0, 5), ...b.slice(-5)] : b; }); }
}
// How alike two bars are, 0 to 1
const alike2 = (a, b) => { const n = Math.max(a.beats.length, b.beats.length); return n ? a.beats.filter((t, i) => b.beats[i] && same(t.notes, b.beats[i].notes)).length / n : 1; };
// How many bars at the end of a are also at the start of b: by the printed bar numbers, else by the notes. null: b doesn't belong to a
function overlap(a, b) {
  const agree = v => { let hit = 0, all = 0; for (let j = 0; j < Math.min(v, b.bars.length); j++) { const p = a.bars[a.bars.length - v + j], q = b.bars[j]; if (!p?.full || !q.full || !p.beats.length || !q.beats.length) continue; all++; hit += alike2(p, q); } return [hit, all]; };
  if (a.tail !== null && b.head !== null) { const v = a.bars.length - (b.head - a.tail); if (v < -4 || v > a.bars.length) return null; const [hit, all] = agree(v); return all && hit < all * .5 ? null : v; }
  let best = 0, over = null; for (let v = 1; v <= Math.min(12, a.bars.length); v++) { const [hit, all] = agree(v); if (hit > best && hit >= all * .8) { best = hit; over = v; } } return over;
}
// One stretch: the bars of each guitar, lined up
function stretch(score) {
  const parts = score.parts, lines = parts.length > 1 ? parts.map(A => A.cuts()).reduce((a, b) => b.length > a.length ? b : a) : undefined, read = parts.map(A => label(A, lines));
  if (parts.length > 1) for (const n of [read[0].bars.length - 1, 0]) if (read.every(p => !p.bars[n]?.beats.length)) for (const p of read) p.bars.splice(n, 1);    // nothing before the first bar line or after the last
  const bars = read[0].bars, votes = parts[0].bars.filter(b => b.number).map(b => { const i = bars.findIndex(q => Math.abs(q.from - b.x) < 12); return i < 0 ? null : [i, b.number - i]; }).filter(Boolean).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const sure = v => { const m = v.length ? most(v) : null; return v.filter(q => q === m).length > 1 || v.length === 1 ? m : null; };      // what to add to a bar's place to get its printed number
  return { score, read, bars, first: 0, head: sure(votes.slice(0, 5)), tail: sure(votes.slice(-5)) };
}
// texts: what the words over the staff say, in the order of Film.words; numbers: the same for Film.numbers()
export function finish(film, o) {
  const scores = film.runs || (film.parts ? [film] : [{ parts: [film], jumps: film.jumps }]); let i = 0; for (const r of scores) for (const A of r.parts) for (const t of A.words) t.text = o.texts?.[i++];
  if (o.numbers) film.numbers().forEach((b, i) => { b.number = +/^\D*(\d{1,3})\D*$/.exec(o.numbers[i] || '')?.[1] || 0; });
  const parts = scores.flatMap(r => r.parts), lettered = parts.some(p => p.letters > 5 && p.letters * 15 > p.beats.reduce((a, b) => a + b.seen.length, 0)); for (const p of parts) p.lettered = lettered || undefined;   // one guitar's H and P speak for all
  // start from the longest stretch and take in those around it that belong to it; an ending or an ad can show another song's tab
  const found = scores.filter(r => r.parts.some(p => p.beats.length)).map(stretch), main = found.reduce((a, r, i) => r.bars.length > (found[a]?.bars.length || 0) ? i : a, 0), runs = found.slice(main, main + 1), skipped = [];
  const joins = (a, b, r) => overlap(a, b) !== null || (a.tail === null || b.head === null) && r.read.length === found[main].read.length && r.bars.length > found[main].bars.length / 4;
  for (let i = main + 1; i < found.length; i++) if (joins(runs.at(-1), found[i], found[i])) runs.push(found[i]); else skipped.push(found[i]);
  for (let i = main - 1; i >= 0; i--) if (joins(found[i], runs[0], found[i])) runs.unshift(found[i]); else skipped.unshift(found[i]);
  const guitars = Math.max(1, ...runs.map(r => r.read.length)), all = Array.from({ length: guitars }, () => []); let gaps = 0, seams = 0;
  runs.forEach((r, k) => {
    let over = 0; const was = runs[k - 1], n = all[0].length;
    if (was) { const v = overlap(was, r); if (v === null) seams++; else over = v; }      // how many bars both stretches show
    if (over < 0) { gaps -= over; for (const p of all) for (let j = over; j < 0; j++) p.push({ beats: [], length: 0, full: true, words: [] }); over = 0; }
    over = Math.min(over, n); r.first = all[0].length - over;
    all.forEach((p, g) => { const q = r.read[g]; r.bars.forEach((_, j) => {
      const b = q?.bars[j] || { beats: [], length: 0, full: r.bars[j].full, words: [], absent: true }, at = r.first + j, a = p[at]; if (!a) { p[at] = b; return; }
      // shown twice: keep the whole one, then the one that has this guitar
      const better = b.full !== a.full ? b.full : !b.absent && (a.absent || !a.beats.length && b.beats.length > 0); for (const key of ['time', 'section', 'tempo']) { const v = (better ? b : a)[key] ?? (better ? a : b)[key]; if (v) (better ? b : a)[key] = v; } if (better) p[at] = b;
    }); });
  });
  const bars = all[0], tuning = Math.max(0, ...runs.flatMap(r => r.read.map(p => p.tuning))); let need = o.beatsPerBar || 4;
  bars.forEach((b, i) => { b.time ??= all.map(p => p[i].time).find(Boolean); if (b.time) need = b.time[0] * 4 / b.time[1]; for (const p of all) { const q = p[i]; q.need = need;
    const odd = q.beats.filter(t => t.whole && t.notes.length); if (odd.length && q.length > need + .01 && q.beats.length > odd.length) { q.beats = q.beats.filter(t => !odd.includes(t)); q.length = Math.max(0, q.length - 4 * odd.length); }   // a whole note in a full bar: the TAB sign, or some other lettering
    if (q.beats.length === 1 && q.beats[0].rest === 1) q.length = need; } });   // a signature counts until the next one
  // the tempo: what is typed, else what is printed, else how fast the playback line moves
  const at = bars.findIndex(b => b.tempo), speeds = o.tempo ? [] : tempos(runs.map(r => ({ clock: r.score.clock || [], bars: r.bars, first: r.first })), bars).filter(([i]) => at < 0 || i < at); for (const [i, v] of speeds) if (i) bars[i].tempo = v;
  const tempo = o.tempo || speeds[0]?.[1] || bars[at]?.tempo || 120, from = o.tempo ? 'typed' : speeds.length ? 'line' : at >= 0 ? 'printed' : '', off = b => b.full && b.beats.length > 0 && Math.abs(b.length - b.need) > .01;
  return { skipped: skipped.map(r => r.score.t).filter(t => t !== undefined), tabs: Math.max(1, ...runs.map(r => r.score.tabs || 1)), stems: all.some(p => p.some(b => b.beats.some(t => t.dur > 1))), tex: all.some(p => p.some(b => b.beats.length)) ? toTex(bars, { ...o, tempo, tuning, more: guitars > 1 ? all.map((p, i) => ({ n: i + 1, bars: p })) : [] }) : '',
    jumps: scores.reduce((a, r) => a + r.jumps, 0) + seams, gaps, texts: runs.reduce((a, r) => a + r.read.reduce((a, p) => a + p.count, 0), 0), tuning, guitars, partly: guitars > 1 && runs.some(r => r.read.length < guitars), runs: runs.map(r => [r.first + 1, r.first + r.bars.length, r.read.length]), tempo: { from, all: [tempo, ...bars.slice(1).map(b => b.tempo).filter(Boolean)] },
    bars: bars.map((b, i) => { const q = all.map(p => p[i]), w = q.find(off) || b; return { n: q.reduce((a, q) => a + q.beats.length, 0), length: w.length, full: b.full, need: b.need, time: b.time, section: b.section, tempo: b.tempo, unsure: q.some(q => q.beats.some(t => t.notes.some(n => n.sure < .8))) }; }) };
}

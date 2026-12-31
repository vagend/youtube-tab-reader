// Reads one picture of a tab: string positions, fret numbers, stems, beams, dots, tuplets and bar lines.
// Everything after findStrings works on a copy scaled so that one string gap is G pixels.
export const G = 20;
const TOP = 9 * G, ROWS = 18 * G;             // the copy starts 9 gaps above string 1
const OW = 42, OH = 26, NONE = 26, X = 25;    // the number reader's window and special answers

export function toGray(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = .299 * rgba[j] + .587 * rgba[j + 1] + .114 * rgba[j + 2];
  return g;
}

// Sliding maximum (sign 1) or minimum (sign -1) over 2r+1 samples.
function slide(src, dst, n, o, st, r, sign) {
  for (let i = 0; i < n; i++) {
    let m = -Infinity;
    for (let k = Math.max(0, i - r), e = Math.min(n - 1, i + r); k <= e; k++) { const v = src[o + k * st] * sign; if (v > m) m = v; }
    dst[o + i * st] = m * sign;
  }
}
// How much darker each pixel is than its surroundings (dark marks smaller than the box stand out).
function darkness(g, w, h, rx, ry) {
  let a = Float32Array.from(g), b = new Float32Array(a.length);
  for (const sign of [1, -1]) {
    if (rx) { for (let y = 0; y < h; y++) slide(a, b, w, y * w, 1, rx, sign); [a, b] = [b, a]; }
    if (ry) { for (let x = 0; x < w; x++) slide(a, b, h, x, w, ry, sign); [a, b] = [b, a]; }
  }
  for (let i = 0; i < a.length; i++) a[i] -= g[i];
  return a;
}

// Six evenly spaced horizontal lines with little between them. Returns {y0, gap, score}.
export function lineProfile(g, w, h) {
  const d = darkness(g, w, h, 0, 3), p = new Float32Array(h), row = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = 0; x < w; x++) { const v = d[y * w + x]; row[x] = Math.min(60, v); if (v > 9) c++; }
    row.sort(); p[y] = row[w >> 1] * .5 + c / w * 20;
  }
  return p;
}
export function findStrings(p) {
  const at = y => { const i = Math.floor(y), f = y - i; return p[i] * (1 - f) + (p[i + 1] ?? p[i]) * f; };
  let best = { score: 0 };
  for (let s = 9; s < 45; s += .1) for (let y = 0; y + 5 * s < p.length - 1; y += .5) {
    let lo = Infinity, mid = 0;
    for (let i = 0; i < 6 && lo > best.score; i++) lo = Math.min(lo, at(y + i * s));
    if (lo <= best.score) continue;
    for (let i = 0; i < 5; i++) mid += at(y + (i + .5) * s) / 5;
    if (lo - mid > best.score) best = { score: lo - mid, y0: y, gap: s };
  }
  return best;
}

// Every tab staff in the picture, top to bottom: two guitars can be shown at once. ref: a staff already known
export function findStaves(p, ref) {
  const out = [], q = p.slice(); let first = ref;
  for (let i = 0; i < 4 && out.length < 3; i++) {
    const g = findStrings(q); if (!g.score || first && g.score < first.score * .2) break;
    const fits = !first || Math.abs(g.gap / first.gap - 1) < .12; if (fits && g.score > 2) { out.push(g); first ??= g; }
    for (let y = Math.max(0, Math.floor(g.y0 - g.gap)); y < Math.min(q.length, g.y0 + 6 * g.gap); y++) q[y] = 0;
  }
  return out.sort((a, b) => a.y0 - b.y0);
}
// The emptiest height between two staffs, where one guitar's marks end and the next one's begin. ink: how dark each row is
export function between(ink, a, b) {
  const l = Math.round(a.y0 + 6 * a.gap), r = Math.round(b.y0 - b.gap), low = Math.min(...ink.slice(l, r)); let best = [l, l], from = -1;
  for (let y = l; y <= r; y++) { if (y < r && ink[y] <= low + .002) { if (from < 0) from = y; } else if (from >= 0) { if (y - from > best[1] - best[0]) best = [from, y]; from = -1; } }
  return Math.round((best[0] + best[1]) / 2);
}
// One guitar's part of the picture, with the others painted over; walls: bar lines that run on from staff to staff
export function partOf(g, w, h, geos, cuts, i) {
  if (geos.length < 2) return { g, walls: [] };
  const top = i ? cuts[i - 1] : 0, end = i < cuts.length ? cuts[i] : h, walls = []; let from = -1;
  for (let x = 0; x <= w; x++) { let dark = x < w; for (let j = 0; j + 1 < geos.length && dark; j++) for (let y = Math.round(geos[j].y0 + 5.5 * geos[j].gap); y < geos[j + 1].y0 - geos[j].gap * .5; y += 2) if (g[y * w + x] > 150) { dark = false; break; } if (dark) { if (from < 0) from = x; } else if (from >= 0) { if (x - from < geos[0].gap * .5) walls.push((from + x - 1) / 2); from = -1; } }
  const out = g.slice(), fill = (a, b, src) => { let was = 244; for (let x = 0; x < w; x++) { const v = g[src * w + x]; if (v > 170 && !walls.some(q => Math.abs(q - x) < 4)) was = v; for (let y = a; y < b; y++) out[y * w + x] = was; } };
  if (top) fill(0, top, top); if (end < h) fill(end, h, end); return { g: out, walls };
}
// Where the playback line is: a thin upright line over the staff, of any color, that differs from both sides. null: none
export function playhead(rgba, w, h, { y0, gap }) {
  const rows = []; for (let y = Math.max(0, Math.round(y0 - 5 * gap)); y < y0 - .4 * gap; y += 2) rows.push(y); if (rows.length < 12) return null;
  const s = new Float32Array(w), d = Math.max(4, Math.round(gap * .28)); let best = 0, x0 = 0, next = 0;
  for (let x = d + 1; x < w - d - 1; x++) {
    const v = rows.map(y => { const o = (y * w + x) * 4; let l = 0, r = 0; for (let c = 0; c < 3; c++) { l += Math.abs(rgba[o + c] - rgba[o + c - d * 4]); r += Math.abs(rgba[o + c] - rgba[o + c + d * 4]); } return Math.min(l, r); }).sort((a, b) => a - b);
    s[x] = v[Math.floor(v.length * .3)]; if (s[x] > best) { best = s[x]; x0 = x; }
  }
  for (let x = 0; x < w; x++) if (Math.abs(x - x0) > d + 2) next = Math.max(next, s[x]);
  if (best < 24 || best < next * 2) return null;
  let a = 0, b = 0; for (let x = x0 - 3; x <= x0 + 3; x++) if (s[x] > best * .4) { a += s[x] * x; b += s[x]; } return a / b;
}

export class NumberReader {
  constructor(shapes, buf) { let o = 0; for (const [k, s] of shapes) { const n = s.reduce((a, b) => a * b, 1); this[k] = new Float32Array(buf, o * 4, n); o += n; } }
  conv(x, h, w, ci, W, B, k) {
    const co = B.length, out = new Float32Array(h * w * co), r = k >> 1;
    for (let y = 0; y < h; y++) for (let c = 0; c < w; c++) {
      const o = (y * w + c) * co;
      for (let q = 0; q < co; q++) out[o + q] = B[q];
      for (let i = 0; i < k; i++) { const yy = y + i - r; if (yy < 0 || yy >= h) continue;
        for (let j = 0; j < k; j++) { const xx = c + j - r; if (xx < 0 || xx >= w) continue;
          for (let p = 0; p < ci; p++) { const v = x[(yy * w + xx) * ci + p]; if (!v) continue;
            const wo = ((i * k + j) * ci + p) * co; for (let q = 0; q < co; q++) out[o + q] += v * W[wo + q]; } } }
      for (let q = 0; q < co; q++) if (out[o + q] < 0) out[o + q] = 0;
    }
    return out;
  }
  pool(x, h, w, c) {
    const H = h >> 1, W = w >> 1, out = new Float32Array(H * W * c);
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) for (let q = 0; q < c; q++)
      out[(y * W + i) * c + q] = Math.max(x[(2 * y * w + 2 * i) * c + q], x[(2 * y * w + 2 * i + 1) * c + q], x[((2 * y + 1) * w + 2 * i) * c + q], x[((2 * y + 1) * w + 2 * i + 1) * c + q]);
    return out;
  }
  dense(x, W, B) {
    const n = B.length, out = Float32Array.from(B);
    for (let i = 0; i < x.length; i++) if (x[i]) for (let j = 0; j < n; j++) out[j] += x[i] * W[i * n + j];
    return out;
  }
  // Probabilities for 0-24, X and "no note here".
  read(win) {
    let x = this.pool(this.conv(win, 26, 42, 1, this.c1, this.b1, 5), 26, 42, this.b1.length);
    x = this.pool(this.conv(x, 13, 21, this.b1.length, this.c2, this.b2, 3), 13, 21, this.b2.length);
    x = this.dense(this.conv(x, 6, 10, this.b2.length, this.c3, this.b3, 3), this.d1, this.e1).map(v => Math.max(0, v));
    x = this.dense(x, this.d2, this.e2);
    const m = Math.max(...x); let s = 0; x = x.map(v => Math.exp(v - m)); for (const v of x) s += v;
    return x.map(v => v / s);
  }
}

const AMOUNT = { 4: 4, 5: 1, 6: 2, 7: 3, 8: 5, 9: 6, 10: 8 }; // bend labels, in quarter tones

// All the small networks, by file name. load(name) gives [shapes, weights].
export async function loadNets(load) {
  const names = ['model', 'marks', 'times', 'rests'], all = await Promise.all(names.map(load)); return Object.fromEntries(names.map((n, i) => [n, new NumberReader(...all[i])]));
}
export function readTab(g, w, h, { y0, gap }, { model: nr, marks: mr, times: tr, rests: rr }, walls = []) {
  // cut out the tab, measure darkness, scale to G
  const a = Math.max(0, Math.floor(y0 - 10 * gap)), b = Math.min(h, Math.ceil(y0 + 10 * gap)), r = Math.round(gap * .64);
  const d = darkness(g.subarray(a * w, b * w), w, b - a, r, r), s = G / gap, W = Math.round(w * s), z = new Float32Array(W * ROWS);
  for (let y = 0; y < ROWS; y++) { const fy = y0 + (y - TOP) / s - a, i = Math.floor(fy), v = fy - i; if (i < 0 || i + 1 >= b - a) continue;
    for (let x = 0; x < W; x++) { const fx = Math.min(w - 1.001, x / s), j = Math.floor(fx), u = fx - j, o = i * w + j;
      z[y * W + x] = ((d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + w] * (1 - u) + d[o + w + 1] * u) * v) / 255; } }
  const hi = z.slice((TOP - 2 * G) * W).sort()[Math.floor(11 * G * W * .975)], ink = (x, y) => x >= 0 && x < W && z[y * W + x] > hi * .55;
  const S6 = TOP + 5 * G, col = (x, y1, y2, t = .55) => { let c = 0; for (let y = y1; y < y2; y++) if (z[y * W + x] > hi * t) c++; return c / (y2 - y1); };
  const runs = (x, y1, y2) => { let c = 0, on = false; if (x < 0 || x >= W) return 0; for (let y = y1; y < y2; y++) { const k = ink(x, y); if (k && !on) c++; on = k; } return c; };

  const window_ = (cx, cy) => {
    const win = new Float32Array(OW * OH); let m = .3;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const X_ = Math.round(cx) + x - OW / 2, Y = cy + y - OH / 2, v = X_ < 0 || X_ >= W || Y < 0 || Y >= ROWS ? 0 : Math.max(0, z[Y * W + X_]); win[y * OW + x] = v; if (v > m) m = v; }
    return win.map(v => v / m);
  };
  const look = (cx, cy, dxs, net = nr) => { // best answer near cx
    let best = null;
    for (const dx of dxs) { const p = net.read(window_(cx + dx, cy)), none = p.length - 1; let k = 0; for (let i = 1; i < none; i++) if (p[i] > p[k]) k = i;
      const c = { x: cx + dx, k, sure: p[k], any: 1 - p[none], p }; if (!best || c.sure > best.sure) best = c; }
    return best;
  };

  // The network mixes up 6 and 8 in small pictures. The left side of an 8 pinches in at the middle; a 6's doesn't.
  const sixOrEight = (c, cy) => {
    if (![6, 8, 16, 18].includes(c.k)) return c;
    const at = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, o = b * W + a; return a < 0 || a + 1 >= W ? 0 : (z[o] * (1 - u) + z[o + 1] * u) * (1 - v) + (z[o + W] * (1 - u) + z[o + W + 1] * u) * v; };
    const fill = x => { let q = 0; for (let y = cy - 9; y <= cy + 10; y++) if (Math.abs(y - cy - .5) > 2.5) q += Math.max(0, at(x, y)); return q; };
    const gap_ = (a, b, dir) => { let best = a, m = 1e9; for (let x = a; dir * (b - x) >= 0; x += dir * .5) { const q = fill(x); if (q < m - .05) { m = q; best = x; } } return best; };   // the emptiest column: the edge of the digit, whatever is next to it
    const mid = c.x + (c.k > 10 ? 5 : 0); let l = gap_(mid - 3, mid - 8, -1), r = gap_(mid + 3, mid + 8, 1);
    const bare = Math.max(fill(l), fill(r)) + .15; while (r - l > 7 && fill(l) <= bare) l += .5; while (r - l > 7 && fill(r) <= bare) r -= .5;
    const row = y => { let m = 0; for (let x = l; x <= r; x += .5) m = Math.max(m, at(x, y)); return m > hi * .35; };
    let t = cy, b = cy + 1; while (t > cy - 11 && row(t - .5)) t -= .5; while (b < cy + 12 && row(b + .5)) b += .5; if (b - t < 10) return c;
    const side = (y1, y2) => { let q = 0, n = 0; for (let y = y1; y < y2; y += .02) for (let x = 0; x < .25; x += .05) { q += at(l + x * (r - l), t + y * (b - t)); n++; } return q / n; };
    const pinch = side(.37, .57) / side(.17, .83); if (Math.abs(pinch - .97) < .06) return c;
    const k = (c.k > 10 ? 16 : 6) + (pinch < .97 ? 2 : 0); return { ...c, k, sure: k === c.k ? c.sure : Math.max(.85, 1 - c.sure) };
  };

  // Quick look before the slow one: a stem running straight through, or bare string, is not a number.
  const blank = (x, cy) => {
    let through = true, c = 0, rows = 0; x = Math.round(x);
    for (let y = cy - 9; y <= cy + 9 && through; y++) through = Math.max(z[y * W + x] || 0, z[y * W + x - 1] || 0, z[y * W + x + 1] || 0) > hi * .4;
    if (through) return true;
    for (let y = cy - 7; y <= cy + 6; y++) if (Math.abs(y - cy) > 2) {
      let n = 0; for (let q = Math.max(0, x - 11); q < Math.min(W, x + 10); q++) if (z[y * W + q] > hi * .25) n++;
      c += n; rows += n > 0;
    }
    return c < 12 || rows < 6;      // the edge of a circled note one string away covers only a few rows
  };

  // stems (they always reach the area under string 6)
  const beats = [];
  // the moving playback line runs far above and below the staff; it is not part of the tab
  const cursor = x => [-2, -1, 0, 1, 2].some(d => x + d >= 0 && x + d < W && col(x + d, TOP - 60, TOP - 22, .1) > .85 && col(x + d, S6 + 58, S6 + 84, .1) > .85);
  const wall = x => walls.some(q => Math.abs(q * s - x) < 5);                          // a line running on to another staff
  const thin = test => { for (let x = 0; x < W; x++) if (test(x)) { let e = x; while (e < W && test(e)) e++;
    const m = (x + e - 1) / 2; if (e - x < G * .4 && !cursor(Math.round(m)) && !wall(m) && !beats.some(b => Math.abs(b.x - m) < 5)) beats.push({ x: m }); x = e; } };
  thin(x => col(x, S6 + 7, S6 + 22, .35) > .95 && col(x, S6 + 30, S6 + 47, .35) > .8);   // most stems; looks above the beams
  thin(x => col(x, S6 + 30, S6 + 47) > .8);                                             // short ones, for held notes
  const sure = new Set(beats); thin(x => col(x, S6 + 32, S6 + 46, .3) > .85);           // faint short ones, kept only under a clear number
  const ends = x => [-1, 0, 1].every(d => col(x + d, S6 + 10, S6 + 24, .2) < .3 && col(x + d, S6 + 53, S6 + 64, .2) < .2) && [-4, 4].every(d => x + d >= 0 && x + d < W && col(x + d, S6 + 30, S6 + 47, .3) < .35);   // a short stem stops above and below; the playback line runs on
  const held = new Set(beats.filter(b => !sure.has(b) && ends(Math.round(b.x))));
  const lines = []; for (let x = 0; x < W; x++) if (cursor(x) && !(lines.at(-1) > x - 6)) lines.push(x);
  // tremolo picking: thick strokes across the stem. How many, and where they start
  const strokes = x => {
    const thick = q => { const out = []; for (let y = TOP + 6; y < S6; y++) if (ink(q, y)) { let e = y; while (e < S6 && ink(q, e)) e++; if (e - y >= 3 && e - y <= 9) out.push((y + e) / 2); y = e; } return out; };
    const l = thick(x - 4), r = thick(x + 4), m = l.filter(y => r.some(q => y - q > .4 && y - q < 7) && [-2, 2].every(d => { let n = 0; for (let k = -4; k <= 4; k++) if (ink(x + d, Math.round(y) + k)) n++; return n >= 3; }));
    let best = []; for (let i = 0; i < m.length; i++) { const g = [m[i]]; for (let j = i + 1; j < m.length && m[j] - g.at(-1) < 14; j++) if (m[j] - g.at(-1) > 8.5) g.push(m[j]); if (g.length > best.length) best = g; }
    return best.length > 1 && best.length < 4 && best.at(-1) - best[0] < 13 * (best.length - 1) ? { n: best.length, y: best[0] } : null;
  };
  beats.sort((a, b) => a.x - b.x);
  for (const t of beats) {
    const x = Math.round(t.x); t.long = col(x, S6 + 19, S6 + 27, .4) > .7;
    // the number sits just above the top of the stem; other strings are only chord notes
    t.notes = []; t.hidden = lines.some(l => Math.abs(l - t.x) < 15); const tr = strokes(x); if (tr) t.tremolo = tr.n;
    for (let i = 0; i < 6; i++) { if (tr && TOP + i * G > tr.y - 8 && TOP + i * G < tr.y + 11 * tr.n) continue; if (blank(t.x, TOP + i * G)) continue; let c = look(t.x - 1.5, TOP + i * G - 1, [0]); if (c.any < .0005) c = look(t.x - 1.5, TOP + i * G - 1, [-2.5, 2.5]); if (c.any < .0005) continue; c = sixOrEight(look(t.x - 1.5, TOP + i * G - 1, [-3, -1.5, 0, 1.5, 3]), TOP + i * G - 1); if (c.sure > .5 || c.sure > .15 && c.k !== X && broken(t.x / s, i)) t.notes.push({ string: i + 1, fret: c.k === X ? 'X' : c.k, x: c.x / s, sure: c.sure, paren: paren(c, TOP + i * G) }); }
  }
  for (let i = beats.length; i--;) if (!sure.has(beats[i]) && !(beats[i].notes.length ? beats[i].notes.every(n => n.sure > .95) : held.has(beats[i]))) beats.splice(i, 1);
  // beams join neighboring stems; a lone stem can have flags or a dot
  const bot = S6 + 47;
  for (let i = 0; i < beats.length; i++) {
    const t = beats[i], n = beats[i + 1], x = Math.round(t.x); t.beams = Math.max(t.beams || 0, 0); t.joined = false;
    if (n) { const x2 = Math.round(n.x); let best = 0;
      for (let y = bot - 6; y < bot + 8; y++) { let c = 0; for (let q = x; q <= x2; q++) if (ink(q, y)) c++; best = Math.max(best, c / (x2 - x + 1)); }
      if (best > .92) t.joined = true; }
    const prev = i > 0 && beats[i - 1].joined, cnt = q => { let c = 0, n = 0; for (let y = S6 + 23; y <= S6 + 56; y++) if (y < S6 + 56 && ink(q, y)) n++; else { if (n > 2 || n && !t.joined && !(i > 0 && beats[i - 1].joined)) c++; n = 0; } return c; };
    const cnt4 = q => { const c = cnt(q); let n = 0, m = 0; for (let y = S6 + 11; y < S6 + 24; y++) m = Math.max(m, n = ink(q, y) ? n + 1 : 0); return c === 3 && m > 3 ? 4 : c; };   // a fourth beam sits higher
    if (t.joined || prev) t.beams = Math.max(t.joined ? cnt4(x + 4) : 0, prev ? cnt4(x - 4) : 0);
    else t.beams = cnt(x + 6) && !blob(x) ? Math.min(3, Math.max(cnt(x + 6), cnt(x + 4) > 2 && cnt(x + 5) > 2 || cnt(x + 7) > 2 && cnt(x + 8) > 2 ? 3 : 0)) : 0;
    t.dot = blob(x); if (t.dot && !t.beams && !t.joined && !prev && !(n && n.x - t.x < 21) && tail(x)) t.beams = 1;   // a flag with its dot underneath
  }
  function paren(c, y) { // (12): ink beside all four corners of the number, but not a circle
    const d = c.k > 9 && c.k !== X ? 9 : 4, at = (dir, ys) => { let q = 0, n = 0; for (const k of ys) for (let i = 2; i < 11; i++) if (z[(y + k) * W + Math.round(c.x) + dir * (d + i)] > hi * .4) { q += i; n++; break; } return n > ys.length / 2 ? q / n : null; };
    if (c.x < 24 || c.x > W - 24) return false;
    return [-1, 1].every(dir => [[-8, -7], [7, 8]].every(ys => { const e = at(dir, ys); return e !== null && e > 2.4 && e < 8.6; })) && ![-11, -12, -13, -14, -15].some(k => { let n = 0; for (let i = -4; i <= 4; i++) if (z[(y + k) * W + Math.round(c.x) + i] > hi * .3) n++; return n > 6; });
  }
  function broken(x, i) { // the string's line stops on both sides of a number
    const y = Math.round(y0 + i * gap), up = Math.max(2, Math.round(gap * .3)), dark = q => { const l = Math.min(g[(y - 1) * w + q], g[y * w + q], g[(y + 1) * w + q]); return (g[(y - up) * w + q] + g[(y + up) * w + q]) / 2 - l; };
    const at = (a, b) => { let v = 0, n = 0; for (let q = Math.round(a); q <= b; q++) if (q >= 0 && q < w) { v += dark(q); n++; } return n ? v / n : 1e9; }, k = gap / 20, all = Array.from({ length: 60 }, (_, j) => dark(Math.floor((j + .5) * w / 60))).sort((a, b) => a - b), line = all[36];
    return line > 12 && at(x - 8 * k, x - 6 * k) < line * .4 && at(x + 5 * k, x + 7 * k) < line * .4;
  }
  function tail(x) { let c = 0; for (let y = S6 + 9; y < S6 + 21; y++) for (let q = x + 8; q < x + 18; q++) if (ink(q, y)) { c++; break; } return c > 9; }   // the curved end of a flag
  function blob(x) { // a small round spot to the right of the stem
    for (let q = x + 4; q < x + 12; q++) for (let y = S6 + 24; y < S6 + 54; y++) if (ink(q, y)) {
      let l = q, r = q, u = y, v = y, grew = true;
      while (grew && r - l < 9 && v - u < 9) { grew = false;
        for (let k = u - 1; k <= v + 1; k++) { if (ink(l - 1, k)) { l--; grew = true; } if (ink(r + 1, k)) { r++; grew = true; } }
        for (let k = l - 1; k <= r + 1; k++) { if (ink(k, u - 1)) { u--; grew = true; } if (ink(k, v + 1)) { v++; grew = true; } } }
      if (r - l < 7 && v - u < 7 && l > x + 1) return true;
    }
    return false;
  }
  // tuplet brackets: a line under the notes with a gap for the number, starting and ending at a stem
  const tuplets = [], near = (x, r) => beats.some(b => Math.abs(b.x - x) <= r);
  for (let x = 0, start = -1, lastInk = -99, total = 0; x <= W + 12; x++) {
    let on = false; if (x < W) for (let y = S6 + 60; y < S6 + 86 && !on; y++) on = z[y * W + x] > hi * .3;
    if (on) { if (start < 0) { start = x; total = 0; } lastInk = x; total++; }
    else if (start >= 0 && x - lastInk > 9) {
      if (lastInk - start > 14 && total > (lastInk - start) * .5 && near(start + 1, 6) && near(lastInk - 1, 6)) tuplets.push([start / s, lastInk / s]);
      start = -1;
    }
  }
  // bar lines run from string 1 to string 6 and stop there
  const bars = [];
  for (let x = 0; x < W; x++) if (col(x, TOP + 3, S6 - 3, .3) > .97 && col(x, S6 + 8, S6 + 20, .3) < .2 && !cursor(x)) { if (!bars.length || x - bars.at(-1) > 8) bars.push(x); else bars[bars.length - 1] = x; }
  for (const q of walls) if (!bars.some(b => Math.abs(b - q * s) < 9)) bars.push(Math.round(q * s)); bars.sort((a, b) => a - b);
  // what is printed over each bar line: the bar number, kept as a picture to tell bars apart
  const marks = bars.map(q => { const p = new Float32Array(44 * 24); if (q < 20 || q > W - 32 || lines.some(l => l > q - 18 && l < q + 30)) return null; for (let y = 0; y < 24; y++) for (let x = 0; x < 44; x++) p[y * 44 + x] = Math.max(0, z[(TOP - 28 + y) * W + q - 16 + x]) / hi; return p; });
  const times = tr ? signatures() : [];
  // a bar with no stems at all can still hold a whole note
  for (let i = 0; i + 1 < bars.length; i++) if (bars[i + 1] - bars[i] > 2 * G && !beats.some(b => b.x > bars[i] && b.x < bars[i + 1])) {
    const found = [];
    for (let k = 0; k < 6; k++) for (let x = bars[i] + 14; x < bars[i + 1] - 10; x += 4) if (!times.some(t => x > t.l - 10 && x < t.r + 10) && !blank(x, TOP + k * G)) {
      const c = look(x, TOP + k * G - 1, [-2, 0, 2]); if (c.sure < .9) continue;
      const o = found.find(f => f.string === k + 1 && Math.abs(f.at - c.x) < 24), n = { string: k + 1, fret: c.k === X ? 'X' : c.k, at: c.x, x: c.x / s, sure: c.sure, paren: paren(c, TOP + k * G) }; if (!o) found.push(n); else if (n.sure > o.sure) Object.assign(o, n);
    }
    for (const n of found) { const b = beats.find(b => b.whole && Math.abs(b.x - n.at) < 8); if (b) b.notes.push(n); else beats.push({ x: n.at, notes: [n], whole: true, beams: 0, joined: false, dot: false, long: false }); }
  }
  if (rr) rests();
  beats.sort((p, q) => p.x - q.x);
  joins();
  const waves = [], dives = [], depths = [], words = mr ? above() : [];
  return { beats: beats.map(t => ({ ...t, x: t.x / s })), W: W / s, bars: bars.map(x => x / s), marks, tuplets, words, waves, dives, depths, times: times.map(t => ({ ...t, x: t.x / s })) };

  // Rests: marks in the middle of the staff that belong to no stem.
  function rests() {
    const mid = TOP + 2.5 * G, k = 2, found = [], spot = x => { let n = 0; for (let y = Math.round(mid - 1.3 * G); y < mid + 1.3 * G; y++) if (Math.abs((y - TOP + G / 2) % G - G / 2) > 2 && z[y * W + x] > hi * .5) n++; return n; };
    for (let x = 12; x < W - 12; x++) {
      if (spot(x) < 2) continue; let r = x; while (r + 1 < W && r - x < 60 && (spot(r + 1) > 1 || spot(r + 2) > 1)) r++;
      const cx = (x + r) / 2, l = x; x = r; if (r - l < 4 || r - l > 26 || beats.some(b => Math.abs(b.x - cx) < 14) || bars.some(b => Math.abs(b - cx) < 10) || times.some(t => t.r > l - 6 && t.l < r + 6)) continue;
      const win = new Float32Array(OW * OH); let m = .3;
      for (let i = 0; i < OH; i++) for (let j = 0; j < OW; j++) { let v = 0; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const X_ = Math.round(cx) + (j - OW / 2) * k + b, Y = Math.round(mid) + (i - OH / 2) * k + a; if (X_ >= 0 && X_ < W) v += Math.max(0, z[Y * W + X_]) / k / k; } win[i * OW + j] = v; m = Math.max(m, v); }
      const p = rr.read(win.map(v => v / m)); let n = 0; for (let i = 1; i < p.length; i++) if (p[i] > p[n]) n = i;
      if (n < 6 && p[n] > .9) found.push({ x: cx, notes: [], rest: 2 ** n, beams: 0, joined: false, dot: spotted(Math.round(cx)), long: true });
    }
    beats.push(...found);
    function spotted(c) { // the dot of a dotted rest: small and round, between the second and third strings
      const Y = Math.round(TOP + 1.5 * G), on = (x, y) => x < W && z[y * W + x] > hi * .4, full = (x0, x1, y0, y1) => { let n = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) n += on(x, y); return n / (x1 - x0 + 1) / (y1 - y0 + 1); };
      for (let x = c + 8; x < c + 22; x++) for (let y = Y - 3; y <= Y + 3; y++) if (full(x - 1, x + 1, y - 1, y + 1) === 1 && full(x - 5, x - 4, y - 4, y + 4) < .1 && full(x + 4, x + 5, y - 4, y + 4) < .1 && full(x - 3, x + 3, y - 5, y - 4) < .2 && full(x - 3, x + 3, y + 4, y + 5) < .2) return true;
      return false;
    }
  }

  // Slurs and slide strokes drawn between two notes, or beside one.
  function joins() {
    const near = y => Math.abs((y - TOP + 40 * G + G / 2) % G - G / 2) <= 2, dark = (x, y) => x >= 0 && x < W && z[y * W + x] > hi * .3;
    // a short straight stroke across the string: 1 rises, -1 falls. Ties and bends curve, or stay on one side.
    const stroke = (x1, x2, y) => {
      x1 = Math.round(x1); x2 = Math.round(x2); const p = [];
      for (const d of [-5, -4, -3, 3, 4, 5]) { let l = 0, r = 0, runs = 0, n = 0; for (let x = x1; x <= x2; x++) if (dark(x, y + d)) { if (!n) { l = x; runs++; } r = x; n = 1; } else n = 0; if (runs !== 1 || r - l > 7) return 0; p.push([d, (l + r) / 2]); }
      for (let x = x1; x <= x2; x++) if (dark(x, y - 11) || dark(x, y + 11)) return 0;
      const m = p.reduce((a, q) => a + q[1], 0) / 6, k = p.reduce((a, q) => a + q[0] * (q[1] - m), 0) / 100;       // 100 = sum of d squared
      return Math.abs(k) > .5 && Math.abs(k) < 3 && p.every(q => Math.abs(q[1] - m - k * q[0]) < 1.3) ? -Math.sign(k) : 0;
    };
    const half = n => n.fret > 9 ? 13 : 8;
    beats.forEach((b, i) => { for (const n of b.notes) {
      const y = TOP + (n.string - 1) * G, next = beats[i + 1], m = next?.notes.find(m => m.string === n.string), x1 = b.x + half(n), before = beats[i - 1]?.notes.some(m => m.string === n.string) && b.x - beats[i - 1].x < 3.2 * G ? beats[i - 1] : null;
      if (m) {
        if (m.fret === n.fret || n.fret === 'X' || m.fret === 'X') continue;
        const x2 = next.x - half(m); if (x2 - x1 > 8 && x2 - x1 < 6 * G && stroke(x1, x2, y) === Math.sign(m.fret - n.fret)) { b.slide = true; continue; }
        let on = 0, all = 0, drawn = 0, last = null;                                                     // follow a thin curve above the string
        for (let x = Math.round(b.x + 5); x <= next.x - 5; x++) { let best = null;
          for (let q = y - Math.round(1.9 * G); q < y - 8; q++) if (!near(q) && dark(x, q) && (last === null || Math.abs(q - last) <= 4)) { let r = q; while (dark(x, r + 1)) r++; if (r - q < 6) { best = q; break; } }
          all++; if (best !== null) { on++; last = best; if (x > x1 && x < x2) drawn++; } else if (last !== null && near(last + 3) | near(last - 3) | near(last)) on++; else last = null; }
        if (all && on > all * .6 && drawn >= Math.min(3, x2 - x1) && drawn > (x2 - x1) * .25) b.slur = true;
      }
      if (!m) { const o = stroke(x1, x1 + 18, y); if (o) n.out = o; }
      if (!before) { const o = stroke(b.x - half(n) - 18, b.x - half(n), y); if (o) n.in = o; }
    } });
  }

  // Time signatures: two numbers stacked around the middle of the staff, with no stem.
  function signatures() {
    const out = []; for (const reach of [2.5, 1.55]) {                                 // the second time closer in, where slurs don't get in the way
    const rows = []; for (let y = TOP + 2; y < S6 - 2; y++) if (Math.abs((y - TOP + G / 2) % G - G / 2) > 2 && Math.abs(y - TOP - 2.5 * G) <= reach * G) rows.push(y);   // between the strings
    const span = x => { let t = 0, b = 0, n = 0; for (const y of rows) if (z[y * W + x] > hi * .45) { t ||= y; b = y; n++; } return n > 2 ? { t, b } : null; };
    for (let x = 0; x < W; x++) {
      let q = span(x); if (!q) continue; const l = x; let r = x, t = q.t, b = q.b;
      for (let e = x + 1; e < W && e - r < 5; e++) if (q = span(e)) { r = e; t = Math.min(t, q.t); b = Math.max(b, q.b); }
      x = r; if (r - l < G * .4 || r - l > G * 3.6 || b - t < G * 1.8 || Math.abs((t + b) / 2 - (TOP + 2.5 * G)) > G * .5) continue;
      if (out.some(o => o.r > l - 4 && o.l < r + 4) || beats.some(q => q.x > l - 6 && q.x < r + 6) || bars.some(q => q > l - 3 && q < r + 3)) continue;
      const mid = TOP + 2.5 * G, cx = (l + r) / 2, read = up => {                       // the best of a few sizes
        let best = { sure: 0 };
        for (const half of [Math.max(mid - t, b - mid), (b - t) / 2 + 1, (b - t) / 2 + 3]) {
          const c = (t + b) / 2, k = half / OH, win = new Float32Array(OW * OH); let m = .3;
          for (let i = 0; i < OH; i++) for (let j = 0; j < OW; j++) { const X_ = cx + (j + .5 - OW / 2) * k - .5, Y = (up ? c - half : c) + (i + .5) * k - .5, a = Math.floor(X_), d = Math.floor(Y), u = X_ - a, v = Y - d;
            if (a < 0 || a + 1 >= W) continue; const o = d * W + a, p = Math.max(0, (z[o] * (1 - u) + z[o + 1] * u) * (1 - v) + (z[o + W] * (1 - u) + z[o + W + 1] * u) * v); win[i * OW + j] = p; m = Math.max(m, p); }
          const p = tr.read(win.map(v => v / m)); let n = 0; for (let i = 1; i < p.length; i++) if (p[i] > p[n]) n = i; if (n < p.length - 1 && p[n] > best.sure) best = { n: n + 1, sure: p[n] };
        }
        return best;
      };
      const n = read(true), d = read(false); if (n.sure > .8 && d.sure > .8 && [2, 4, 8, 16].includes(d.n)) out.push({ x: cx, l, r, n: n.n, d: d.n, sure: n.sure * d.sure });
    } }
    return out;
  }

  // Everything over the staff: bends, slides, hammer-ons, pull-offs and words.
  function above() {
    // the tab strip ends where the background changes (often to the player's picture)
    const level = y => { const r = g.slice(y * w, y * w + w).sort(); return r[Math.floor(w * .7)]; }, bg = level(Math.max(0, Math.round(y0 - gap * .5)));
    let sky = Math.round(y0 - gap * .35); while (sky > a && Math.abs(level(sky - 1) - bg) < 25) sky--;
    const y1 = Math.max(0, Math.ceil(TOP - (y0 - sky) * s) + 3), y2 = TOP - 3, dark = (x, y) => x >= 0 && x < W && y >= y1 && y < ROWS && z[y * W + x] > hi * .3;
    const seen = new Uint16Array(W * y2), boxes = [];
    for (let y = y1; y < y2; y++) for (let x = 0; x < W; x++) if (!seen[y * W + x] && dark(x, y)) {
      const b = { l: x, r: x, t: y, b: y }, todo = [[x, y]], id = b.id = boxes.length + 1; seen[y * W + x] = id;
      while (todo.length) { const [p, q] = todo.pop(); b.l = Math.min(b.l, p); b.r = Math.max(b.r, p); b.t = Math.min(b.t, q); b.b = Math.max(b.b, q);
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const u = p + i, v = q + j; if (u >= 0 && u < W && v >= y1 && v < y2 && !seen[v * W + u] && dark(u, v)) { seen[v * W + u] = id; todo.push([u, v]); } } }
      boxes.push(b);
    }
    const tipOf = (x, b) => { for (let y = b + 1; y < Math.min(b + 14, TOP - 4); y++) for (const dx of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 8, -8, 10, -10]) if (dark(Math.round(x) + dx, y)) return { x: Math.round(x) + dx, y }; return null; };   // the arrow under an amount
    // vibrato: a long, low wave
    for (const b of boxes) if (b.r - b.l > 1.5 * G && b.b - b.t > 2 && b.b - b.t < 12) {
      let turns = 0, dir = 0, ext = null; for (let x = b.l; x <= b.r; x++) { let y = b.t, n = 0, c = 0; for (; y <= b.b; y++) if (dark(x, y)) { c += y; n++; } if (!n) continue; c /= n; if (ext === null) ext = c; if (dir >= 0 && c < ext - 1.5) { if (dir) turns++; dir = -1; ext = c; } else if (dir <= 0 && c > ext + 1.5) { if (dir) turns++; dir = 1; ext = c; } else ext = dir > 0 ? Math.max(ext, c) : dir < 0 ? Math.min(ext, c) : ext; }
      if (turns > 3 && turns > (b.r - b.l) / 20) { waves.push([b.l / s, b.r / s, b.b - b.t > 10.5]); b.wave = true; }   // tall waves: wide vibrato
    }
    const letterT = t => { // alone, a bar on top and one leg in the middle
      const wd = t.r - t.l, ht = t.b - t.t; if (wd < 6 || wd > 14 || ht < 7 || ht > 15 || tokens.some(o => o !== t && o.t < t.b && o.b > t.t && (o.l > t.l ? o.l - t.r : t.l - o.r) < 10)) return false;
      const wide = y => { let l = -1, r = -1; for (let x = t.l; x <= t.r; x++) if (dark(x, y)) { if (l < 0) l = x; r = x; } return [r - l + 1, (l + r) / 2]; };
      if (Math.max(wide(t.t)[0], wide(t.t + 1)[0]) < wd * .8) return false; for (let y = t.t + 4; y < t.b - 1; y++) { const [n, m] = wide(y); if (n > 5 || n < 1 || Math.abs(m - (t.l + t.r) / 2) > 2) return false; } return true;
    };
    const tokens = [];
    for (const b of boxes.filter(b => b.b - b.t >= 5 && b.b - b.t < 22 && b.r - b.l < 40).sort((p, q) => p.l - q.l)) {
      const t = tokens.find(t => b.l - t.r <= 5 && b.t < t.b && b.b > t.t); if (t) { t.r = Math.max(t.r, b.r); t.t = Math.min(t.t, b.t); t.b = Math.max(t.b, b.b); } else tokens.push({ ...b });
    }
    // the whammy bar: a thin line of straight pieces high over the staff, deeper for a bigger dive. Given as [x, depth] all along it
    const whammy = () => { for (const b of boxes) {
      if (b.wave || b.r - b.l < 14 || b.b > TOP - 2 * G || !depths.some(d => d.x > b.l - 16 && d.x < b.r + 16 && b.b > d.y - 22 && b.t < d.y + 14)) continue;
      const line = []; let ok = true; for (let x = b.l; x <= b.r && ok; x++) { let t = -1, e = -1, n = 0; for (let y = b.t; y <= b.b; y++) if (seen[y * W + x] === b.id) { if (t < 0) t = y; e = y; n++; } if (n && (e - t > 9 || n < (e - t + 1) * .7)) ok = false; if (n) { let q = 0, m = 0; for (let y = t; y <= e; y++) { const v = z[y * W + x]; q += v * y; m += v; } line.push([x, q / m]); } }
      if (!ok || line.length < 10) continue;
      for (const dir of [-1, 1]) for (let grew = true; grew;) { grew = false; const [x, y] = dir > 0 ? line.at(-1) : line[0];   // dashes hold it where it is
        const o = boxes.find(o => o !== b && o.b - o.t < 4 && o.r - o.l > 2 && o.r - o.l < 16 && Math.abs((o.t + o.b) / 2 - y) < 2.5 && (dir > 0 ? o.l - x : x - o.r) > 0 && (dir > 0 ? o.l - x : x - o.r) < 10);
        if (o) { if (dir > 0) for (let q = x + 1; q <= o.r; q++) line.push([q, y]); else for (let q = x - 1; q >= o.l; q--) line.unshift([q, y]); grew = true; } }
      dives.push(line.map(([x, y]) => [x / s, y]));
    } };
    const amounts = [], words = [], used = [], minus = t => boxes.some(b => b.b - b.t < 4 && b.r - b.l > 1 && b.r - b.l < 10 && t.l - b.r > -1 && t.l - b.r < 6 && b.t > t.t + 1 && b.b < t.b - 1);   // -2: the whammy bar, not a bend
    for (const t of tokens) {
      if (t.b > TOP - 14 && bars.some(x => Math.abs(x - (t.l + t.r) / 2) < 14)) continue;   // a bar number
      if (letterT(t)) { const q = beats.reduce((p, c) => !p || Math.abs(c.x - (t.l + t.r) / 2) < Math.abs(p.x - (t.l + t.r) / 2) ? c : p, null); if (q && Math.abs(q.x - (t.l + t.r) / 2) < 7) { q.tap = true; used.push(t); continue; } }
      if (minus(t)) { used.push(t); const c = t.r - t.l < 13 ? look((t.l + t.r) / 2, Math.round((t.t + t.b) / 2), [-2, 0, 2]) : null; depths.push({ x: (t.l + t.r) / 2, y: t.b, n: c && c.sure > .9 && c.k > 0 && c.k < 13 ? c.k : null, part: t.r - t.l > 14 }); continue; }
      const beside = tokens.some(o => o !== t && o.t < t.b && o.b > t.t && (o.l > t.l ? o.l - t.r : t.l - o.r) < 10), wide = t.r - t.l, cy = Math.round((t.t + t.b) / 2), spots = wide <= 42 ? [(t.l + t.r) / 2] : wide <= 60 ? [t.l + 15, t.r - 15] : []; let got = false;
      const seen = spots.map(cx => look(cx, cy, [-2, 0, 2], mr));
      if (seen.length > 1 && !seen.every(c => c.sure > .9 && AMOUNT[c.k])) continue;   // two amounts side by side, or a word
      for (const [i, cx] of spots.entries()) { const c = seen[i]; if (c.sure < .6) continue;
        if (c.k < 3) { if (beside || wide > 24) continue; got = true; // H, P and slide marks sit between the two notes they join
          const i = beats.findIndex(b => b.x > c.x); if (i > 0 && beats[i - 1].notes.some(n => beats[i].notes.some(m => m.string === n.string))) beats[i - 1].link = ['H', 'P', 'sl'][c.k]; }
        else if (AMOUNT[c.k] && tipOf(cx, t.b)) { got = true; amounts.push({ x: cx, b: t.b, n: AMOUNT[c.k] }); } }
      if (got) used.push(t);
    }
    whammy(); for (const d of depths) d.x /= s;
    // what is left over in a row makes words: section names, tempo
    const rows = [], inside = (b, t) => b.l >= t.l - 1 && b.r <= t.r + 1 && b.t >= t.t - 1 && b.b <= t.b + 1;
    for (const b of boxes.filter(b => b.b - b.t >= 7 && b.b - b.t < 32 && (b.r - b.l < 40 || b.r - b.l < 160 && b.b < TOP - 2 * G) &&   // letters can touch
      !used.some(t => inside(b, t)) && !(b.b > TOP - 14 && bars.some(x => Math.abs(x - (b.l + b.r) / 2) < 14))).sort((p, q) => p.l - q.l)) {
      const t = rows.find(t => b.l - t.r <= 42 && Math.abs(b.b - t.b) < 7); if (t) { t.r = Math.max(t.r, b.r); t.t = Math.min(t.t, b.t); t.b = Math.max(t.b, b.b); t.n++; } else rows.push({ ...b, n: 1 });
    }
    for (const t of rows) if (t.n > 1 && t.r - t.l > 30) {
      const p = 6, X1 = Math.max(0, (t.l - p) / s), Y1 = Math.max(0, y0 + (t.t - p - TOP) / s), X2 = Math.min(w, (t.r + p) / s), Y2 = Math.min(h, y0 + (t.b + p - TOP) / s);
      const cw = Math.floor(X2 - X1), ch = Math.floor(Y2 - Y1), px = new Uint8Array(cw * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) px[y * cw + x] = g[(Math.floor(Y1) + y) * w + Math.floor(X1) + x];
      let end = t.r; const y = [t.t, t.b]; for (let x = t.r + 1; x < W && x - end < 14; x++) for (let q = y[0]; q <= y[1]; q++) if (dark(x, q)) { end = x; break; }   // dashes after "P.M." show how long it lasts
      words.push({ x: X1, y: Y1, w: cw, h: ch, px, end: end / s });
    }
    // a bend: follow the arrow under the amount back down to its note, and forward to a release
    const land = [];
    for (const m of amounts) {
      const tip = tipOf(m.x, m.b);
      if (!tip) continue; m.tip = tip;
      const step = (p, moves) => { for (const [i, j] of moves) if (dark(p.x + i, p.y + j)) return { x: p.x + i, y: p.y + j }; return null; };
      const down = [[0, 1], [-1, 1], [1, 1], [-1, 0], [0, 2], [-1, 2], [-2, 1], [-2, 0], [0, 3], [-3, 0], [-3, 1]];
      let p = { ...tip }, deep = tip.y, n = 0; m.path = [p]; while (n++ < 260) { const q = step(p, down); if (!q) break; p = q; m.path.push(p); deep = Math.max(deep, p.y); }
      if (deep - tip.y < G * .8) { land.push(m); continue; }                       // the arrow ends here: a release to this amount
      m.from = p;
      const right = [[1, 0], [1, 1], [0, 1], [1, 2], [2, 0], [2, 1], [1, -1], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0]];
      let q = null; for (let y = tip.y - 3; y < tip.y + 7 && !q; y++) for (let x = tip.x + 6; x < tip.x + 10 && !q; x++) if (dark(x, y)) q = { x, y };
      const y3 = q?.y; for (n = 0; q && n < 400; n++) { const r = step(q, q.y - y3 > 5 ? [[0, 1], [1, 1], [0, 2], [1, 2], [1, 0], [2, 1]] : right); if (!r) break; q = r;   // once it turns down, no long hops: another arrow may be close by
        if (q.y - y3 > G * .6) m.release = true; }
      m.low = q?.y;
      m.end = q?.x;
    }
    for (const m of amounts) if (m.from) {
      let note = null, close = 27;                                                  // the note the arrow comes nearest to
      for (const b of beats) if (Math.abs(b.x - m.x) < 8 * G) for (const n of b.notes) { const y = TOP + (n.string - 1) * G; for (const q of m.path.slice(-Math.ceil(m.path.length * .4))) { const d = Math.hypot(q.x - b.x, q.y - y); if (d < close) { close = d; note = n; note.at = b.x; } } }
      if (!note) continue;
      // the arrow can pass close to the next note: a curve that climbs to it from a lower string says whose it is
      const bi = beats.findIndex(b => b.notes.includes(note)), from = beats[bi - 1];
      if (from && Math.abs(note.at - m.tip.x) < 14 && from.x > m.tip.x - 6 * G) for (const n of from.notes) if (n.string > note.string) {
        const y = TOP + (n.string - 1) * G, ys = []; for (let x = Math.round(from.x + (n.fret > 9 ? 13 : 8)); x <= m.tip.x + 1; x++) for (let q = y - 3; q > y - 13; q--) if (dark(x, q)) { ys.push([x, q]); break; }
        if (ys.length > 5 && ys.at(-1)[0] > m.tip.x - 9 && ys.at(-1)[1] < ys[0][1] - 3) { note = n; note.at = from.x; break; }
      }
      let to = land.find(l => m.end && l.x > m.x && l.x < m.end + 14);
      if (to && to.n >= m.n) {                                                      // no release goes up: this amount belongs to the next note's own arrow
        const t = beats.find(b => Math.abs(b.x - to.x) <= 8)?.notes[0]; if (t && !t.bend) t.bend = { up: to.n, pre: true, back: null }; to = null;
      }
      note.bend = { up: m.n, pre: Math.abs(note.at - m.tip.x) <= 6, back: to ? to.n : !m.release ? null : TOP + (note.string - 1) * G - m.low > 1.2 * G && m.low < TOP - 1.2 * G ? Math.floor(m.n / 2) : 0 };
    }
    // an arrowhead touching a single digit looks like a 1 in front of it, but one without a foot
    for (const m of amounts) if (m.release && m.end) for (const b of beats) if (b.x - m.end > 1 && b.x - m.end < 16) for (const n of b.notes) { const y = TOP + (n.string - 1) * G;
      let foot = false; for (let q = y + 3; q < y + 7; q++) for (let x = Math.round(b.x) - 11; x < b.x - 3; x++) foot ||= dark(x, q); if (n.fret > 9 && n.fret < 20 && !foot && m.low > y - 16 && m.low < y + 6) n.fret -= 10; }
    return words;
  }
}

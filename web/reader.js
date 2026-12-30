// Reads one picture of a tab: string positions, fret numbers, stems, beams, dots, tuplets and bar lines.
// Everything after findStrings works on a copy scaled so that one string gap is G pixels.
export const G = 20;
const TOP = 2 * G, ROWS = 11 * G;             // the copy starts 2 gaps above string 1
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

export function readTab(g, w, h, { y0, gap }, nr) {
  // cut out the tab, measure darkness, scale to G
  const a = Math.max(0, Math.floor(y0 - 3 * gap)), b = Math.min(h, Math.ceil(y0 + 10 * gap)), r = Math.round(gap * .64);
  const d = darkness(g.subarray(a * w, b * w), w, b - a, r, r), s = G / gap, W = Math.round(w * s), z = new Float32Array(W * ROWS);
  for (let y = 0; y < ROWS; y++) { const fy = y0 + (y - TOP) / s - a, i = Math.floor(fy), v = fy - i; if (i < 0 || i + 1 >= b - a) continue;
    for (let x = 0; x < W; x++) { const fx = Math.min(w - 1.001, x / s), j = Math.floor(fx), u = fx - j, o = i * w + j;
      z[y * W + x] = ((d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + w] * (1 - u) + d[o + w + 1] * u) * v) / 255; } }
  const hi = Float32Array.from(z).sort()[Math.floor(z.length * .975)], ink = (x, y) => x >= 0 && x < W && z[y * W + x] > hi * .55;
  const S6 = TOP + 5 * G, col = (x, y1, y2, t = .55) => { let c = 0; for (let y = y1; y < y2; y++) if (z[y * W + x] > hi * t) c++; return c / (y2 - y1); };
  const runs = (x, y1, y2) => { let c = 0, on = false; if (x < 0 || x >= W) return 0; for (let y = y1; y < y2; y++) { const k = ink(x, y); if (k && !on) c++; on = k; } return c; };

  const window_ = (cx, cy) => {
    const win = new Float32Array(OW * OH); let m = .3;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const X_ = Math.round(cx) + x - OW / 2, Y = cy + y - OH / 2, v = X_ < 0 || X_ >= W ? 0 : Math.max(0, z[Y * W + X_]); win[y * OW + x] = v; if (v > m) m = v; }
    return win.map(v => v / m);
  };
  const look = (cx, cy, dxs) => { // best answer near cx
    let best = null;
    for (const dx of dxs) { const p = nr.read(window_(cx + dx, cy)); let k = 0; for (let i = 1; i < NONE; i++) if (p[i] > p[k]) k = i;
      const c = { x: cx + dx, k, sure: p[k], any: 1 - p[NONE], p }; if (!best || c.sure > best.sure) best = c; }
    return best;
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
  for (let x = 0; x < W; x++) if (col(x, S6 + 30, S6 + 47) > .8) { let e = x; while (e < W && col(e, S6 + 30, S6 + 47) > .8) e++;
    if (e - x < G * .4) beats.push({ x: (x + e - 1) / 2 }); x = e; }
  for (const t of beats) {
    const x = Math.round(t.x); t.long = col(x, S6 + 19, S6 + 27, .4) > .7;
    // the number sits just above the top of the stem; other strings are only chord notes
    t.notes = [];
    for (let i = 0; i < 6; i++) { if (blank(t.x, TOP + i * G)) continue; let c = look(t.x - 1.5, TOP + i * G - 1, [0]); if (c.any < .0005) continue; c = look(t.x - 1.5, TOP + i * G - 1, [-3, -1.5, 0, 1.5, 3]); if (c.sure > .5) t.notes.push({ string: i + 1, fret: c.k === X ? 'X' : c.k, x: c.x / s, sure: c.sure }); }
  }
  // beams join neighboring stems; a lone stem can have flags or a dot
  const bot = S6 + 47;
  for (let i = 0; i < beats.length; i++) {
    const t = beats[i], n = beats[i + 1], x = Math.round(t.x); t.beams = Math.max(t.beams || 0, 0); t.joined = false;
    if (n) { const x2 = Math.round(n.x); let best = 0;
      for (let y = bot - 6; y < bot + 8; y++) { let c = 0; for (let q = x; q <= x2; q++) if (ink(q, y)) c++; best = Math.max(best, c / (x2 - x + 1)); }
      if (best > .92) t.joined = true; }
    const prev = i > 0 && beats[i - 1].joined, cnt = q => runs(q, S6 + 23, S6 + 56);
    if (t.joined || prev) t.beams = Math.max(t.joined ? cnt(x + 4) : 0, prev ? cnt(x - 4) : 0);
    else t.beams = cnt(x + 6) && !blob(x) ? Math.min(3, cnt(x + 6)) : 0;
    t.dot = blob(x);
  }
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
  // a mark centered under a beamed group makes it a tuplet; the group's size says which
  for (let i = 0; i < beats.length; i++) if (beats[i].joined && !(i && beats[i - 1].joined)) {
    let e = i; while (beats[e].joined) e++;
    const n = e - i + 1, m = Math.round((beats[i].x + beats[e].x) / 2), k = { 2: 3, 3: 3, 5: 5, 6: 6, 7: 7 }[n];
    let top = Infinity, low = 0, c = 0;
    for (let y = S6 + 60; y < S6 + 84; y++) for (let x = m - 9; x < m + 9; x++) if (z[y * W + x] > hi * .3) { c++; top = Math.min(top, y); low = Math.max(low, y); }
    if (k && c > 15 && low - top > 8) for (let q = i; q <= e; q++) beats[q].tuplet = k;
  }
  // bar lines run from string 1 to string 6 and stop there
  const bars = [];
  for (let x = 0; x < W; x++) if (col(x, TOP + 3, S6 - 3, .3) > .97 && col(x, S6 + 8, S6 + 20, .3) < .2 && col(x, TOP - 14, TOP - 5, .3) < .3) { if (!bars.length || x - bars.at(-1) > 8) bars.push(x); else bars[bars.length - 1] = x; }
  return { beats: beats.map(t => ({ ...t, x: t.x / s })), bars: bars.map(x => x / s) };
}

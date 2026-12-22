// art.js — 絵づくりの道具箱（5作品で共通。各作品に同じものを置く）
// 画面の座標は 480×270 のまま、内部の canvas は SS 倍の細かさで描く
export const SS = 3;
export const snap = v => Math.round(v * SS) / SS;
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export function h2(x, y, k = 0) { let h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// 論理サイズ w×h の canvas を ss 倍の細かさで作る。{ c, g, w, h }。貼るときは put()
export function mk(w, h, ss = SS) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w * ss); c.height = Math.ceil(h * ss);
  const g = c.getContext('2d'); g.scale(ss, ss); g.imageSmoothingEnabled = true;
  return { c, g, w, h, ss };
}
export function put(g, m, x, y, w = m.w, h = m.h) { g.drawImage(m.c, x, y, w, h); }

// ---------- 色 ----------
const colMemo = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = colMemo.get(c); if (v) return v;
  if (c[0] === '#') { const s = c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7); const n = parseInt(s, 16); v = [n >> 16, (n >> 8) & 255, n & 255]; }
  else { const m = c.match(/[\d.]+/g) || [0, 0, 0]; v = [+m[0], +m[1], +m[2]]; }
  colMemo.set(c, v); return v;
}
export const css = (c, a = 1) => { const v = rgb(c); return a >= 1 ? `rgb(${v[0] | 0},${v[1] | 0},${v[2] | 0})` : `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${a < 0 ? 0 : Math.round(a * 1000) / 1000})`; };
export const mix = (a, b, k) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
export const lite = (c, k) => css(mix(c, [255, 250, 235], k));
export const dark = (c, k) => css(mix(c, [12, 8, 22], k));

// ---------- つなぎ目のないノイズ（n×n、値 0〜1） ----------
const noiseMemo = new Map();
export function noise(n, cells, seed = 0, oct = 4) {
  const key = [n, cells, seed, oct].join(); if (noiseMemo.has(key)) return noiseMemo.get(key);
  const out = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const m = cells << o, lat = new Float32Array(m * m); for (let i = 0; i < m * m; i++) lat[i] = h2(i % m, (i / m) | 0, seed + o * 17);
    for (let y = 0; y < n; y++) {
      const v = y / n * m, y0 = v | 0, fy = v - y0, sy = fy * fy * (3 - 2 * fy), r0 = (y0 % m) * m, r1 = ((y0 + 1) % m) * m;
      for (let x = 0; x < n; x++) {
        const u = x / n * m, x0 = u | 0, fx = u - x0, sx = fx * fx * (3 - 2 * fx), a = x0 % m, b = (x0 + 1) % m;
        const p = lat[r0 + a] + (lat[r0 + b] - lat[r0 + a]) * sx, q = lat[r1 + a] + (lat[r1 + b] - lat[r1 + a]) * sx;
        out[y * n + x] += (p + (q - p) * sy) * amp;
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  noiseMemo.set(key, out); return out;
}
// 石の割れかた（いちばん近い点・二番目に近い点・どの石か）。sx で横長の石にできる
const cellMemo = new Map();
export function cells(n, cx, cy, seed = 0, jit = 0.9) {
  const key = [n, cx, cy, seed, jit].join(); if (cellMemo.has(key)) return cellMemo.get(key);
  const gap = new Float32Array(n * n), id = new Float32Array(n * n), near = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * cx, v = y / n * cy, ux = u | 0, vy = v | 0; let f1 = 9, f2 = 9, who = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = ux + i, b = vy + j, wa = (a + cx) % cx, wb = (b + cy) % cy;
      const dx = a + 0.5 + (h2(wa, wb, seed) - 0.5) * jit - u, dy = b + 0.5 + (h2(wa, wb, seed + 1) - 0.5) * jit - v, d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; who = wb * cx + wa; } else if (d < f2) f2 = d;
    }
    const i = y * n + x; gap[i] = f2 - f1; near[i] = f1; id[i] = h2(who, 7, seed + 2);
  }
  const r = { gap, id, near }; cellMemo.set(key, r); return r;
}
// 高さの面（n×n）を、左上からの光で陰影つきの色にする。col(i, 高さ, 明るさ) → [r,g,b]。タイルとして並べられる
export function relief(n, height, col, { depth = 6, lx = -0.55, ly = -0.75, amb = 0.42 } = {}) {
  const out = new Float32Array(n * n * 3), lz = 0.75, ll = Math.hypot(lx, ly, lz);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, dx = (height[y * n + (x + 1) % n] - height[y * n + (x + n - 1) % n]) * depth, dy = (height[((y + 1) % n) * n + x] - height[((y + n - 1) % n) * n + x]) * depth;
    const nl = Math.hypot(dx, dy, 1), l = Math.max(0, (-dx * lx - dy * ly + lz) / nl / ll), c = col(i, height[i], amb + l * (1 - amb) * 1.25);
    out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2];
  }
  return out;
}
// relief の結果を canvas に（論理サイズ n/ss）
export function toTile(px, n, ss = SS) {
  const c = document.createElement('canvas'); c.width = n; c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data;
  for (let i = 0; i < n * n; i++) { d[i * 4] = px[i * 3]; d[i * 4 + 1] = px[i * 3 + 1]; d[i * 4 + 2] = px[i * 3 + 2]; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return { c, g, w: n / ss, h: n / ss, ss };
}
export function tileFill(g, m, x, y, w, h) { // 敷きつめる（模様は x,y=0 が起点）
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let b = Math.floor(y / m.h) * m.h; b < y + h; b += m.h) for (let a = Math.floor(x / m.w) * m.w; a < x + w; a += m.w) g.drawImage(m.c, a, b, m.w + 0.02, m.h + 0.02);
  g.restore();
}

// ---------- 光・もや ----------
const glowMemo = new Map();
export function glowImg(c) {
  const key = css(c); let m = glowMemo.get(key); if (m) return m;
  m = document.createElement('canvas'); m.width = m.height = 128; const g = m.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of [[0, 1], [0.12, 0.72], [0.3, 0.36], [0.55, 0.12], [0.8, 0.03], [1, 0]]) gr.addColorStop(p, css(c, a));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glowMemo.set(key, m); return m;
}
export function glow(g, x, y, r, c, a = 1, ry = r) { if (a <= 0.003 || r <= 0) return; const o = g.globalAlpha; g.globalAlpha = o * Math.min(1, a); g.drawImage(glowImg(c), x - r, y - ry, r * 2, ry * 2); g.globalAlpha = o; }
const puffMemo = new Map();
export function puffImg(c, v = 0) { // ふわっとした煙・雲ひとつ
  const key = css(c) + v; let m = puffMemo.get(key); if (m) return m;
  m = document.createElement('canvas'); m.width = m.height = 96; const g = m.getContext('2d'), im = g.createImageData(96, 96), d = im.data, nz = noise(96, 4, 31 + v, 4), col = rgb(c);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const r = Math.hypot(x - 48, y - 48) / 48, i = y * 96 + x, a = clamp01((1 - r) * 1.5) * smooth(0.28 + r * 0.25, 0.7, nz[i]), l = 0.86 + 0.14 * (1 - y / 96) + (nz[i] - 0.5) * 0.25; d[i * 4] = col[0] * l; d[i * 4 + 1] = col[1] * l; d[i * 4 + 2] = col[2] * l; d[i * 4 + 3] = a * 255; }
  g.putImageData(im, 0, 0); puffMemo.set(key, m); return m;
}
export function puff(g, x, y, r, c, a = 1, v = 0, ry = r) { if (a <= 0.003) return; const o = g.globalAlpha; g.globalAlpha = o * Math.min(1, a); g.drawImage(puffImg(c, v), x - r, y - ry, r * 2, ry * 2); g.globalAlpha = o; }
export function shadow(g, x, y, rx, ry, a = 0.35) { glow(g, x, y, rx * 1.35, '#000', a * 1.9, ry * 1.35); }

// ---------- 形 ----------
// なめらかな閉じた線。pts = [x, y, x, y, ...]
export function blob(g, pts, close = true) {
  const n = pts.length / 2, X = i => pts[((i + n) % n) * 2], Y = i => pts[((i + n) % n) * 2 + 1];
  g.beginPath(); g.moveTo((X(0) + X(1)) / 2, (Y(0) + Y(1)) / 2);
  for (let i = 1; i <= (close ? n : n - 2); i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
  if (close) g.closePath();
}
export function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }
export function rr(g, x, y, w, h, r = 1) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
export function oval(g, x, y, rx, ry = rx, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, 6.2832); }
// いまの道を塗る: 上から光・下に影の濃淡と、濃いふちどり
export function body(g, c, y0, y1, { hi = 0.28, lo = 0.34, line = 0.72, lw = 0.7 } = {}) {
  const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, lite(c, hi)); gr.addColorStop(0.42, css(c)); gr.addColorStop(1, dark(c, lo));
  g.fillStyle = gr; g.fill(); if (lw) { g.strokeStyle = dark(c, line); g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
}
// 球のように塗る（左上に光）
export function ball(g, x, y, r, c, { hi = 0.55, lo = 0.45, line = 0.72, lw = 0.7, ry = r } = {}) {
  const gr = g.createRadialGradient(x - r * 0.38, y - ry * 0.45, r * 0.08, x, y, r * 1.12); gr.addColorStop(0, lite(c, hi)); gr.addColorStop(0.45, css(c)); gr.addColorStop(1, dark(c, lo));
  oval(g, x, y, r, ry); g.fillStyle = gr; g.fill(); if (lw) { g.strokeStyle = dark(c, line); g.lineWidth = lw; g.stroke(); }
}
export function eye(g, x, y, r, c = '#17131f', shine = true) { g.fillStyle = c; oval(g, x, y, r * 0.8, r); g.fill(); if (shine) { g.fillStyle = 'rgba(255,255,255,0.9)'; oval(g, x + r * 0.22, y - r * 0.38, r * 0.3); g.fill(); } }
export function stroke(g, c, lw = 1, cap = 'round') { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = cap; g.lineJoin = 'round'; g.stroke(); }
// ほのお: 下のまん中 (x,y)、幅 w、高さ h
export function flame(g, x, y, w, h, t, cols = ['#ff6a1e', '#ffb03a', '#fff3b8']) {
  for (let k = 0; k < 3; k++) {
    const q = 1 - k * 0.3, ww = w * q * 0.5, hh = h * q, sw = Math.sin(t * 0.23 + k) * w * 0.12, tip = Math.sin(t * 0.31 + k * 2) * w * 0.18;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - ww * 1.5, y - hh * 0.05, x - ww * 1.1 + sw, y - hh * 0.55, x + tip, y - hh); g.bezierCurveTo(x + ww * 0.9 + sw, y - hh * 0.6, x + ww * 1.5, y - hh * 0.05, x, y); g.fillStyle = cols[k]; g.fill();
  }
}
// 画面のふちを落とす（一度だけ作って貼る）
export function vignette(w, h, c = '#000', a = 0.5) { const m = mk(w, h, 0.5), gr = m.g.createRadialGradient(w / 2, h * 0.48, h * 0.42, w / 2, h * 0.5, w * 0.62); gr.addColorStop(0, css(c, 0)); gr.addColorStop(0.6, css(c, a * 0.35)); gr.addColorStop(1, css(c, a)); m.g.fillStyle = gr; m.g.fillRect(0, 0, w, h); return m; }

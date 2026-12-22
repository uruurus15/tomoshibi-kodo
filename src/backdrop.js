// backdrop.js — 坑道の奥の景色。遠い岩ほどかすんで明るく、あいだを光の筋ともやが流れる
import { VW, VH } from './core.js';
import { mk, put, noise, h2, smooth, clamp01, rgb, css, mix, lite, dark, glow, puff, poly, oval, blob, rr, body } from './art.js';
import { crystals } from './terrain.js';

const LW = 960, LH = VH + 40, S = 1.5, N = 512;
// 空の上下・もやの色・光の色・層の岩の色（遠い→近い）
const BD = {
  moss: { sky: ['#24382f', '#6f8f63', '#28402f'], haze: '#a8c888', light: '#eaffc0', cols: ['#4f7058', '#30503f', '#1a3029'], rim: ['#a4c48c', '#78a068', '#4c7048'], src: [0.62, -0.1] },
  crystal: { sky: ['#0d1440', '#2c4c98', '#142458'], haze: '#6c9ae8', light: '#bfe6ff', cols: ['#30509a', '#1e3470', '#111d48'], rim: ['#7cb4f0', '#5488d0', '#345ca0'], src: [0.4, 0.55] },
  forge: { sky: ['#2a0e10', '#8a3018', '#e06a20'], haze: '#ff8a40', light: '#ffc070', cols: ['#7c2e1c', '#4c1c16', '#2a1010'], rim: ['#ff9850', '#d86430', '#8a3a20'], src: [0.55, 1.0] },
  dawn: { sky: ['#2c2350', '#8a5070', '#f0a070'], haze: '#ffc090', light: '#ffe6b8', cols: ['#a06a80', '#6c4464', '#3c2844'], rim: ['#ffd0a0', '#e09880', '#a06470'], src: [0.72, 0.6] },
  abyss: { sky: ['#0a0818', '#241c50', '#123844'], haze: '#4a6ab0', light: '#8affea', cols: ['#2c2860', '#1c1a44', '#100e2a'], rim: ['#6a74c8', '#4458a0', '#2c4474'], src: [0.5, 0.7] },
};
const wave = (nz, x, row) => { const u = ((x / LW) % 1 + 1) % 1 * N, a = u | 0, f = u - a; return nz[row * N + a] * (1 - f) + nz[row * N + (a + 1) % N] * f; };

function rockLayer(name, li) {
  const B = BD[name], m = mk(LW, LH, S), w = m.c.width, hh = m.c.height, im = m.g.createImageData(w, hh), d = im.data;
  const n1 = noise(N, 8, 100 + li, 5), n2 = noise(N, 32, 120 + li, 4), base = rgb(B.cols[li]), rim = rgb(B.rim[li]), haze = rgb(B.haze), open = name === 'dawn';
  const top = new Float32Array(w), bot = new Float32Array(w), amp = [70, 66, 58][li];
  for (let x = 0; x < w; x++) {
    const X = x / S, a = wave(n1, X, 40), b = wave(n1, X, 200), c = wave(n1, X, 330);
    top[x] = open ? -20 : [58, 44, 26][li] + (a - 0.5) * amp * 3 + Math.max(0, c - 0.6) * [900, 700, 520][li] * (li < 2 ? 1 : 0.6); // ときどき柱になって床までとどく
    bot[x] = LH - (open ? [120, 88, 54] : [64, 52, 34])[li] - (b - 0.5) * amp * (open ? 2.2 : 3) - Math.max(0, c - 0.6) * [500, 420, 260][li] * (open ? 0.4 : 1);
  }
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const ly = y / S, i = (y % N) * N + (x * 512 / w * 2 | 0) % N, r = (n2[i] - 0.5) * 26, e = Math.max(top[x] + r - ly, ly - bot[x] + r); if (e < 0) continue;
    // 斜面の向きで光を変える
    const g2 = n1[i] - n1[((y + 5) % N) * N + ((x * 1024 / w | 0) + 4) % N], l = 0.86 + g2 * 3.4 + (n2[i] - 0.5) * 0.5, q = Math.exp(-e / 7) * 0.62;
    const fog = clamp01((ly / LH - 0.42) * 1.15) * [0.5, 0.36, 0.2][li], o = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) { let v = base[k] * l; v += (rim[k] - v) * q; v += (haze[k] - v) * fog; d[o + k] = v; }
    d[o + 3] = clamp01(e * 1.2) * 255;
  }
  m.g.putImageData(im, 0, 0);
  const g = m.g, col = B.cols[li], rimc = B.rim[li], R = (i, k) => h2(i, li * 31 + k, 777), n = [9, 9, 8][li];
  const wrap = (x, w0, f) => { for (const dx of [0, x < w0 ? LW : x > LW - w0 ? -LW : null]) if (dx !== null) { g.save(); g.translate(x + dx, 0); f(); g.restore(); } };
  const floorY = x => bot[Math.floor(((x % LW) + LW) % LW * S)], ceilY = x => top[Math.floor(((x % LW) + LW) % LW * S)];
  if (name === 'crystal') for (let i = 0; i < n * 2; i++) { const x = R(i, 1) * LW, up = R(i, 2) > 0.35, y = up ? floorY(x) + 6 : ceilY(x) - 6, h = (16 + R(i, 3) * 40) * [0.9, 1, 1.1][li]; wrap(x, 60, () => { glow(g, 0, y + (up ? -h * 0.4 : h * 0.4), h * 1.3, '#5ab0ff', 0.32); g.save(); g.translate(0, y); if (!up) g.scale(1, -1); crystals(g, 0, 0, 3 + Math.floor(R(i, 4) * 4), h, i * 7 + li, css(mix('#3f8ae0', col, 0.35 - li * 0.08)), css(mix('#c8f0ff', B.haze, 0.35)), 0.9); g.restore(); }); }
  if (name === 'moss') {
    for (let i = 0; i < n * 3; i++) { const x = R(i, 1) * LW, y = ceilY(x) - 4, h = 26 + R(i, 2) * 90; wrap(x, 20, () => { g.strokeStyle = css(mix(col, '#0c1c14', 0.35)); g.lineWidth = 0.8 + li * 0.3; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo((R(i, 3) - 0.5) * 24, y + h * 0.5, (R(i, 4) - 0.5) * 14, y + h); g.stroke(); for (let k = 0.2; k < 1; k += 0.11) { const xx = (R(i, 3) - 0.5) * 24 * 2 * k * (1 - k) + (R(i, 4) - 0.5) * 14 * k * k; g.fillStyle = css(mix(rimc, col, 0.25 + R(i, k * 100 | 0) * 0.5)); oval(g, xx + (k * 100 % 2 < 1 ? 1.6 : -1.6), y + h * k, 1.9 + li * 0.4, 1, 0.5); g.fill(); } }); }
    for (let i = 0; i < n; i++) { const x = R(i, 11) * LW, y = floorY(x) + 5, h = 12 + R(i, 12) * 26; wrap(x, 30, () => { rr(g, -1.6, y - h, 3.2, h, 1.4); g.fillStyle = css(mix(rimc, col, 0.4)); g.fill(); g.beginPath(); g.ellipse(0, y - h + 1, 8 + h * 0.22, 5 + h * 0.12, 0, Math.PI, 0); g.closePath(); const gr = g.createLinearGradient(0, y - h - 8, 0, y - h + 1); gr.addColorStop(0, css(mix(rimc, '#ffe8b0', 0.4))); gr.addColorStop(1, css(col)); g.fillStyle = gr; g.fill(); glow(g, 0, y - h, 18, B.light, 0.22); }); }
  }
  if (name === 'forge') {
    for (let i = 0; i < n; i++) { const x = R(i, 1) * LW, y = ceilY(x) - 8; if (li > 1 || i >= [4, 2][li] || floorY(x) - y < 60) continue; const w = [2.4, 5][li] + R(i, 2) * [3, 5][li], y2 = floorY(x) + 8; wrap(x, 60, () => { glow(g, 0, (y + y2) / 2, 46, '#ff7a28', 0.45, (y2 - y) * 0.75); const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, '#d84a14'); gr.addColorStop(0.5, '#fff0a0'); gr.addColorStop(1, '#d84a14'); g.beginPath(); g.moveTo(-w * 0.6, y); for (let q = 0; q <= 1.001; q += 0.1) g.lineTo(-w * (0.55 + q * 0.6 + Math.sin(q * 17 + i) * 0.13), y + (y2 - y) * q); for (let q = 1; q >= -0.001; q -= 0.1) g.lineTo(w * (0.55 + q * 0.6 + Math.sin(q * 13 + i * 2) * 0.13), y + (y2 - y) * q); g.fillStyle = gr; g.globalAlpha = 0.85 - li * 0.15; g.fill(); g.globalAlpha = 1; glow(g, 0, y2, 36, '#ffb050', 0.8, 14); }); }
    for (let i = 0; i < 5; i++) { const x = (i + 0.3 + R(i, 7) * 0.5) / 5 * LW, y = LH, h = LH - floorY(x) + 46 + R(i, 8) * 40, w = 17 + R(i, 9) * 14; if (floorY(x) < LH * 0.45) continue; wrap(x, 50, () => { poly(g, [-w, y, -w * 0.72, y - h, w * 0.72, y - h, w, y]); const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, css(mix(col, rimc, 0.35))); gr.addColorStop(0.3, css(col)); gr.addColorStop(1, dark(col, 0.45)); g.fillStyle = gr; g.fill(); rr(g, -w * 0.84, y - h - 3, w * 1.68, 6, 1); g.fillStyle = css(mix(col, rimc, 0.22)); g.fill(); for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, y - h * (0.24 + k * 0.25), 3.4, Math.PI, 0); g.lineTo(3.4, y - h * (0.24 + k * 0.25) + 5); g.lineTo(-3.4, y - h * (0.24 + k * 0.25) + 5); g.closePath(); g.fillStyle = '#ffc860'; g.fill(); glow(g, 0, y - h * (0.24 + k * 0.25) + 1, 15, '#ff8a30', 0.6); } }); }
  }
  if (name === 'abyss') {
    for (let i = 0; i < 6; i++) { const x = (i + R(i, 1) * 0.6) / 6 * LW, y = floorY(x) + 10, h = 70 + R(i, 2) * 70, w = 7 + R(i, 3) * 5; wrap(x, 70, () => { const pil = dx => { const gr = g.createLinearGradient(dx - w, 0, dx + w, 0); gr.addColorStop(0, css(mix(col, rimc, 0.6))); gr.addColorStop(0.35, css(mix(col, rimc, 0.12))); gr.addColorStop(1, dark(col, 0.4)); g.fillStyle = gr; g.fillRect(dx - w * 0.7, y - h, w * 1.4, LH - y + h); rr(g, dx - w, y - h - 5, w * 2, 6, 1); g.fill(); rr(g, dx - w, y - 8, w * 2, 8, 1); g.fill(); }; pil(-26); if (R(i, 4) > 0.35) { pil(26); g.beginPath(); g.moveTo(-34, y - h - 4); g.quadraticCurveTo(0, y - h - 44, 34, y - h - 4); g.lineTo(24, y - h - 4); g.quadraticCurveTo(0, y - h - 28, -24, y - h - 4); g.closePath(); g.fillStyle = css(mix(col, rimc, 0.26)); g.fill(); } for (let k = 0; k < 4; k++) { const yy = y - 18 - k * h * 0.2; glow(g, -26, yy, 9, '#6affe0', 0.55); g.fillStyle = 'rgba(160,255,236,0.8)'; g.fillRect(-27, yy - 2, 0.9, 4); g.fillRect(-26, yy - 0.5, 1.8, 0.9); } }); }
    for (let i = 0; i < n * 3; i++) { const x = R(i, 21) * LW, y = 60 + R(i, 22) * 150; glow(g, x, y, 5 + R(i, 23) * 8, R(i, 24) > 0.5 ? '#6affe0' : '#a080ff', 0.4); }
  }
  if (name === 'dawn') {
    for (let i = 0; i < 34 + li * 8; i++) { const x = (i + R(i, 1)) / (34 + li * 8) * LW, y = floorY(x) + 7, h = (13 + R(i, 2) * 20) * [0.7, 1.1, 1.7][li]; wrap(x, 30, () => { for (let k = 0; k < 4; k++) { const yy = y - h * k * 0.23, w = h * (0.28 - k * 0.055); poly(g, [-w, yy, 0, yy - h * 0.42, w, yy]); const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, css(mix(col, '#1c1430', 0.35))); gr.addColorStop(0.7, css(mix(col, '#1c1430', 0.12))); gr.addColorStop(1, css(mix(col, rimc, 0.55))); g.fillStyle = gr; g.fill(); } }); }
  }
  // 下のほうのもや
  const hz = g.createLinearGradient(0, LH * 0.5, 0, LH); hz.addColorStop(0, css(B.haze, 0)); hz.addColorStop(1, css(B.haze, [0.4, 0.26, 0.12][li])); g.globalCompositeOperation = 'source-atop'; g.fillStyle = hz; g.fillRect(0, 0, LW, LH); g.globalCompositeOperation = 'source-over';
  return m;
}

const memo = {};
export function getBackdrop(name) { return memo[name] || (memo[name] = { name, B: BD[name], layers: [0, 1, 2].map(i => rockLayer(name, i)), sky: skyOf(name) }); }
function skyOf(name) {
  const B = BD[name], m = mk(VW, VH, 1), g = m.g, gr = g.createLinearGradient(0, 0, 0, VH); B.sky.forEach((c, i) => gr.addColorStop(i / 2, c)); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  glow(g, VW * B.src[0], VH * B.src[1], 260, B.light, 0.55); glow(g, VW * B.src[0], VH * B.src[1], 110, B.light, 0.5);
  return m;
}
// k: 夜明けの進み（dawn だけ）。oy0: いちばん下にいるときのカメラの高さ
export function drawBackdrop(g, bd, ox, oy, oy0, f, k = 0) {
  const { B, name } = bd; put(g, bd.sky, 0, 0);
  if (name === 'dawn') {
    const g2 = g.createLinearGradient(0, 0, 0, VH); g2.addColorStop(0, `rgba(110,150,220,${k * 0.6})`); g2.addColorStop(0.55, `rgba(255,176,130,${k * 0.6})`); g2.addColorStop(1, `rgba(255,226,170,${k * 0.85})`); g.fillStyle = g2; g.fillRect(0, 0, VW, VH);
    const sx = VW * 0.72, sy = VH * 0.86 - k * VH * 0.52; for (let i = 0; i < 26; i++) { const a = (0.7 - k) * (0.5 + 0.5 * Math.sin(f * 0.03 + i)); if (a > 0) { g.fillStyle = `rgba(255,250,235,${a})`; oval(g, h2(i, 1, 5) * VW, h2(i, 2, 5) * VH * 0.5, 0.5 + h2(i, 3, 5) * 0.5); g.fill(); } }
    glow(g, sx, sy, 210, '#ffd8a0', 0.45 + k * 0.4); glow(g, sx, sy, 60, '#fff2d0', 0.7); g.fillStyle = `rgba(255,246,222,${0.7 + k * 0.3})`; oval(g, sx, sy, 17); g.fill();
    for (let i = 0; i < 11; i++) { const x = ((h2(i, 7, 5) * 700 - ox * 0.05 + f * (0.03 + h2(i, 8, 5) * 0.04)) % 700 + 700) % 700 - 110, y = 24 + h2(i, 9, 5) * 95, r = 34 + h2(i, 10, 5) * 44; puff(g, x, y, r, mix('#8a6a90', '#fff0e0', 0.25 + k * 0.6), 0.55, i % 3, r * 0.34); puff(g, x + 4, y + 5, r * 0.8, mix('#ffb088', '#ffe2b8', k), 0.4, (i + 1) % 3, r * 0.2); }
  }
  const oyd = oy - oy0;
  for (let li = 0; li < 3; li++) {
    const p = [0.1, 0.22, 0.42][li], off = -((ox * p) % LW), y = -Math.max(-20, Math.min(20, oyd * p * 0.7)) - 20;
    for (let x = off; x < VW; x += LW) put(g, bd.layers[li], x, y);
    if (li < 2) { // 層のあいだ: 流れるもや
      for (let i = 0; i < 7; i++) { const r = 90 + h2(i, li, 61) * 70, W2 = VW + r * 2, x = ((h2(i, li, 62) * W2 + f * (0.07 + li * 0.05) * (i % 2 ? 1 : 0.6) - ox * p * 1.3) % W2 + W2) % W2 - r, yy = VH * (0.45 + h2(i, li, 63) * 0.5); puff(g, x, yy, r, B.haze, 0.13, i % 3, r * 0.42); }
      if (li === 0 && name !== 'forge') shafts(g, bd, ox, f, k);
    }
  }
}
function shafts(g, bd, ox, f, k) { // 上からさす光の筋
  if (bd.name === 'abyss') return; const n = 5; g.save(); g.globalCompositeOperation = 'lighter';
  if (bd.name === 'dawn') { if (k > 0.3) { g.translate(VW * 0.72, VH * 0.86 - k * VH * 0.52); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + Math.sin(f * 0.004 + i) * 0.04; g.fillStyle = `rgba(255,214,156,${(k - 0.3) * 0.11})`; const p = (q, r) => [Math.cos(a + q) * r, Math.sin(a + q) * r]; poly(g, [...p(-0.07, 19), ...p(-0.07, 420), ...p(0.07, 420), ...p(0.07, 19)]); g.fill(); } } g.restore(); return; }
  for (let i = 0; i < n; i++) {
    const W2 = VW + 260, x = ((h2(i, 3, 91) * W2 - ox * 0.16) % W2 + W2) % W2 - 60, w = 14 + h2(i, 4, 91) * 30, a = (0.13 + 0.05 * Math.sin(f * 0.012 + i * 2)) * (bd.name === 'moss' ? 1.25 : 0.7), len = VH * (0.7 + h2(i, 5, 91) * 0.35);
    const gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, css(bd.B.light, a)); gr.addColorStop(1, css(bd.B.light, 0)); g.fillStyle = gr; poly(g, [x, -4, x + w, -4, x + w * 1.9 - len * 0.32, len, x - w * 0.4 - len * 0.32, len]); g.fill(); g.globalAlpha = 0.7; poly(g, [x + w * 0.3, -4, x + w * 0.6, -4, x + w * 0.8 - len * 0.32, len, x + w * 0.2 - len * 0.32, len]); g.fill(); g.globalAlpha = 1;
  }
  g.restore();
}
// いちばん手前: ぼけた影の岩と葉
export function makeFront(name) {
  const B = BD[name], m = mk(1200, VH + 20, 0.75), g = m.g, c = css(mix(B.cols[2], '#04030a', 0.72));
  for (let i = 0; i < 9; i++) { const x = h2(i, 3, 41) * 1200, w = 46 + h2(i, 3, 42) * 80, h = 14 + h2(i, 3, 43) * 30, up = i % 2; g.save(); g.translate(x, up ? 0 : VH + 20); if (!up) g.scale(1, -1); blob(g, [-w, -20, -w * 0.7, h * 0.3, -w * 0.3, h * 0.75, 0, h, w * 0.3, h * 0.55, w * 0.7, h * 0.35, w, -20]); g.fillStyle = c; g.fill();
    if ((name === 'moss' || name === 'dawn') && !up) for (let k = 0; k < 5; k++) { const d = k % 2 ? 1 : -1, L = 26 + h2(i, k, 44) * 22, x0 = d * k * 3, y0 = h * 0.6, ax = x0 + d * L, ay = y0 + L * (0.5 - k * 0.07); g.strokeStyle = c; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + d * L * 0.35, ay + 7, ax, ay); g.stroke(); for (let q = 0.15; q < 1; q += 0.09) { const px = x0 * (1 - q) * (1 - q) + 2 * q * (1 - q) * (x0 + d * L * 0.35) + q * q * ax, py = y0 * (1 - q) * (1 - q) + 2 * q * (1 - q) * (ay + 7) + q * q * ay, z = 7 * (1 - q * 0.8); for (const e of [-1, 1]) { oval(g, px + d * z * 0.25, py + e * z * 0.5, z * 0.2, z * 0.62, -d * e * 0.5); g.fill(); } } }
    if (name === 'crystal') for (let k = 0; k < 3; k++) { g.save(); g.translate((k - 1) * 10, h * 0.4); g.rotate((k - 1) * -0.4); poly(g, [-4, 0, -4, 20, 0, 28 + k * 5, 4, 20, 4, 0]); g.fill(); g.restore(); }
    g.restore(); }
  void rr; void body; void lite; void smooth; return m;
}

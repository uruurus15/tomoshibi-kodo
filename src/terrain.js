// terrain.js — 坑道の岩肌。升目の地形から、ふちが自然に欠けた凹凸のある岩を焼く（当たり判定は升目のまま。床の高さは合わせる）
import { T, TL } from './core.js';
import { SS, mk, noise, cells, relief, h2, smooth, clamp01, rgb, css, lite, dark, mix, glow, blob, poly, body, oval, rr } from './art.js';

const N = 384; // 岩の模様ひとつ（論理 128px）
const ROCK = {
  moss: { a: [34, 37, 48], b: [128, 130, 128], tint: [86, 116, 70], seam: 0.5, cx: 9, cy: 11 },
  crystal: { a: [20, 26, 56], b: [98, 118, 176], tint: [70, 150, 214], seam: 0.55, cx: 8, cy: 8 },
  forge: { a: [30, 17, 17], b: [140, 98, 78], tint: [190, 76, 34], seam: 0.6, cx: 7, cy: 10 },
  dawn: { a: [44, 28, 52], b: [184, 138, 134], tint: [232, 152, 104], seam: 0.5, cx: 9, cy: 12 },
  abyss: { a: [16, 13, 32], b: [92, 82, 134], tint: [54, 158, 150], seam: 0.55, cx: 8, cy: 9 },
};
const texMemo = {};
export function rockTex(name) { // 石のかたまりの凹凸 → 陰影ずみの色
  if (texMemo[name]) return texMemo[name];
  const R = ROCK[name], big = cells(N, R.cx, R.cy, 11, 0.95), small = cells(N, R.cx * 3, R.cy * 3, 23, 1), n1 = noise(N, 6, 3, 5), n2 = noise(N, 24, 9, 3);
  const h = new Float32Array(N * N);
  for (let i = 0; i < h.length; i++) h[i] = smooth(0, 0.34, big.gap[i]) * 1.5 + big.id[i] * 0.7 + smooth(0, 0.3, small.gap[i]) * 0.32 + n1[i] * 1.4 + n2[i] * 0.55;
  const px = relief(N, h, (i, v, l) => {
    const seam = smooth(0.0, 0.2, big.gap[i]), t = clamp01(0.08 + l * 0.62 + (big.id[i] - 0.5) * 0.16 + (n1[i] - 0.5) * 0.3) * (R.seam + (1 - R.seam) * seam);
    let c = mix(R.a, R.b, t * 0.9); const m = smooth(0.56, 0.72, n1[i]) * 0.3; if (m > 0) c = mix(c, R.tint, m * (0.4 + l * 0.6)); return c;
  }, { depth: 1.5 });
  return (texMemo[name] = px);
}

const CW = 64; // 焼くひとかたまりの幅（論理）
export function makeTerrain(s, themeName, th) {
  const W = s.w, H = s.h, chunks = [], tiles = s.L.tiles, tex = rockTex(themeName), R = ROCK[themeName];
  const sol = (x, y) => { if (y < 0) y = 0; if (y >= H) y = H - 1; if (x < 0) x = 0; if (x >= W) x = W - 1; const t = tiles[y * W + x]; return t === TL.SOLID || t === TL.BREAK ? 1 : 0; };
  const solid = new Uint8Array((W + 2) * (H + 2)); for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) solid[(y + 1) * (W + 2) + x + 1] = sol(x, y);
  // 岩の深さ（いちばん近い空きまでの升の数、4まで）→ 奥ほど暗く
  const depth = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!sol(x, y)) continue; let b = 4.5; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (y + j >= 0 && y + j < H && x + i >= 0 && x + i < W && !sol(x + i, y + j)) b = Math.min(b, Math.hypot(Math.max(0, Math.abs(i) - 0.5), Math.max(0, Math.abs(j) - 0.5))); depth[y * W + x] = b; }
  const dp = (x, y) => depth[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
  const edgeN = noise(N, 28, 77, 3), edgeB = noise(N, 9, 78, 2);
  const rim = rgb(th.top2);

  function bakeRock(m, x0) {
    const w = m.c.width, hh = m.c.height, im = m.g.createImageData(w, hh), d = im.data;
    for (let py = 0; py < hh; py++) {
      const ly = (py + 0.5) / SS, ty = Math.floor(ly / T), fy = ly - ty * T;
      for (let px = 0; px < w; px++) {
        const lx = x0 + (px + 0.5) / SS, tx = Math.floor(lx / T), fx = lx - tx * T, k = (ty + 1) * (W + 2) + tx + 1, me = solid[k];
        const l = solid[k - 1], r = solid[k + 1], u = solid[k - W - 2], b = solid[k + W + 2];
        if (!me && !l && !r && !u && !b) continue;
        const ni = ((py % N) * N + ((x0 * SS + px) % N + N) % N), nz = edgeN[ni] - 0.5, nb = edgeB[ni] - 0.5;
        // ふちまでの距離（中が正）。左右と下は石の欠けで出入りさせ、上の面は床の高さにそろえる
        let e = 99, top = 99;
        if (me) {
          if (!l) e = Math.min(e, fx + 0.9 + nz * 3.4 + nb * 2.6); if (!r) e = Math.min(e, T - fx + 0.9 + nz * 3.4 + nb * 2.6);
          if (!b) e = Math.min(e, T - fy + 1.2 + nz * 5 + nb * 4); if (!u) { top = fy + 0.2 + nz * 0.7; e = Math.min(e, top); }
          // 出っぱった角をまるめる
          const R0 = 3.2; for (const [a, c, dx, dy] of [[l, u, fx, fy], [r, u, T - fx, fy], [l, b, fx, T - fy], [r, b, T - fx, T - fy]]) if (!a && !c && dx < R0 && dy < R0) e = Math.min(e, R0 - Math.hypot(R0 - dx, R0 - dy) + 0.5 + nz * 1.6);
          if (e < 0) continue;
        } else {
          // となりの岩から少しはみ出す石
          let o = -9; if (l) o = Math.max(o, 0.9 + nz * 3.4 + nb * 2.6 - fx); if (r) o = Math.max(o, 0.9 + nz * 3.4 + nb * 2.6 - (T - fx)); if (u) o = Math.max(o, 1.2 + nz * 5 + nb * 4 - fy);
          if (o <= 0) continue; e = o;
        }
        // 奥ゆきの暗さ（升の深さをなめらかに）
        const gx = lx / T - 0.5, gy = ly / T - 0.5, ix = Math.floor(gx), iy = Math.floor(gy), qx = gx - ix, qy = gy - iy;
        const dv = (dp(ix, iy) * (1 - qx) + dp(ix + 1, iy) * qx) * (1 - qy) + (dp(ix, iy + 1) * (1 - qx) + dp(ix + 1, iy + 1) * qx) * qy;
        let lum = 1.18 - clamp01((dv - 0.1) / 3.4) * 0.92; if (e < 1.1) lum *= 0.42 + e * 0.5; // 外の線
        if (me && !b && T - fy < 5) lum *= 0.62 + (T - fy) * 0.076;
        const ti = ni * 3; let cr = tex[ti] * lum, cg = tex[ti + 1] * lum, cb = tex[ti + 2] * lum;
        if (top < 8) { const q = (1 - top / 8) * 0.42; cr += (rim[0] - cr) * q * 0.55; cg += (rim[1] - cg) * q * 0.55; cb += (rim[2] - cb) * q * 0.55; } // 上からの照り返し
        const o = (py * w + px) * 4; d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = clamp01(e * 2.4 + 0.15) * 255;
      }
    }
    m.g.putImageData(im, 0, 0);
  }

  // ---- 上の面の飾り（草・水晶・灰・朝の草・光る苔）と、小物 ----
  function capBlock(g, X, Y, tx, ty, lf, rt) {
    const th1 = th.top, th2 = th.top2, r = i => h2(tx, ty, i);
    const x0 = X - (lf ? 0 : 1.2), x1 = X + T + (rt ? 0 : 1.2);
    // 厚みのある面: 下へ垂れるふち
    const drip = (d, lo, hi) => { g.beginPath(); g.moveTo(x0, Y - 0.6); g.lineTo(x1, Y - 0.6); let first = true; for (let x = x1; x >= x0 - 0.01; x -= 1.6) { const v = lo + (hi - lo) * h2(Math.round(x * 5), ty, d); g.lineTo(x, Y + v); first = false; } void first; g.lineTo(x0, Y + lo); g.closePath(); };
    if (themeName === 'moss' || themeName === 'dawn') {
      drip(1, 2.6, 6.5); g.fillStyle = dark(th1, 0.5); g.fill(); drip(2, 1.8, 5); g.fillStyle = css(th1); g.fill(); drip(3, 0.8, 2.4); g.fillStyle = css(th2); g.fill();
      g.lineCap = 'round';
      for (let i = 0; i < 11; i++) { const x = X + 0.6 + r(40 + i) * (T - 1), h = 1.6 + r(60 + i) * 3.4, le = (r(80 + i) - 0.5) * 3; g.strokeStyle = i % 3 === 0 ? lite(th2, 0.25) : i % 3 === 1 ? css(th2) : dark(th1, 0.15); g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, Y + 0.6); g.quadraticCurveTo(x, Y - h * 0.6, x + le, Y - h); g.stroke(); }
      if (r(7) > 0.86) { const x = X + 4 + r(8) * 8, c = themeName === 'moss' ? ['#f2e9c8', '#ffd76a', '#c8b0ff'][Math.floor(r(9) * 3)] : ['#ffd0dc', '#fff0c8', '#ffb09a'][Math.floor(r(9) * 3)]; g.strokeStyle = dark(th1, 0.1); g.lineWidth = 0.5; g.beginPath(); g.moveTo(x, Y); g.lineTo(x + 0.6, Y - 5); g.stroke(); g.fillStyle = c; for (let k = 0; k < 5; k++) { oval(g, x + 0.6 + Math.cos(k * 1.26) * 1.1, Y - 5.4 + Math.sin(k * 1.26) * 1.1, 0.75); g.fill(); } g.fillStyle = '#e8a030'; oval(g, x + 0.6, Y - 5.4, 0.6); g.fill(); }
      if (themeName === 'moss' && r(11) > 0.88) { const x = X + 3 + r(12) * 10; for (const [dx, h, w] of [[0, 4.6, 2.6], [3.2, 3, 1.8]]) { rr(g, x + dx - 0.6, Y - h + 0.6, 1.2, h, 0.5); g.fillStyle = '#e6dcc4'; g.fill(); g.beginPath(); g.ellipse(x + dx, Y - h + 0.9, w, w * 0.8, 0, Math.PI, 0); g.closePath(); body(g, '#b8583e', Y - h - 1.4, Y - h + 1.2, { lw: 0.4 }); g.fillStyle = 'rgba(255,240,220,0.85)'; oval(g, x + dx - w * 0.35, Y - h, 0.4); g.fill(); oval(g, x + dx + w * 0.3, Y - h - 0.3, 0.35); g.fill(); } }
    } else if (themeName === 'crystal') {
      drip(1, 1.6, 4.2); g.fillStyle = 'rgba(34,74,140,0.95)'; g.fill(); drip(2, 0.9, 2.6); g.fillStyle = css(th1, 0.9); g.fill(); drip(3, 0.3, 1.1); g.fillStyle = css(th2); g.fill();
      if (r(5) > 0.5) crystals(g, X + 3 + r(6) * 10, Y + 0.5, 2 + Math.floor(r(7) * 3), 4 + r(8) * 8, tx * 7 + ty, th1, th2);
    } else if (themeName === 'forge') {
      drip(1, 2, 5); g.fillStyle = '#1b1012'; g.fill(); drip(2, 1, 2.6); g.fillStyle = '#5a3a30'; g.fill(); drip(3, 0.2, 0.9); g.fillStyle = '#c87848'; g.fill();
      g.lineCap = 'round'; if (r(5) > 0.45) { let x = X + 2 + r(6) * 10, y = Y + 1.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r(20 + k) - 0.5) * 5; y += 1.5 + r(24 + k) * 2.5; g.lineTo(x, y); } g.strokeStyle = 'rgba(255,90,20,0.35)'; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = '#ff8a30'; g.lineWidth = 0.9; g.stroke(); g.strokeStyle = '#ffe890'; g.lineWidth = 0.35; g.stroke(); }
      for (let i = 0; i < 3; i++) if (r(30 + i) > 0.5) { const x = X + r(33 + i) * T, q = 0.8 + r(36 + i) * 1.3; blob(g, [x - q, Y + 0.4, x - q * 0.6, Y - q, x + q * 0.5, Y - q * 1.1, x + q, Y + 0.3]); body(g, '#4a332e', Y - q, Y + 0.5, { lw: 0.35 }); }
    } else {
      drip(1, 2, 5.6); g.fillStyle = 'rgba(18,60,72,0.95)'; g.fill(); drip(2, 1, 3.4); g.fillStyle = css(th1, 0.85); g.fill(); drip(3, 0.3, 1.2); g.fillStyle = css(th2); g.fill();
      for (let i = 0; i < 3; i++) if (r(50 + i) > 0.55) { const x = X + 1 + r(53 + i) * 14, h = 2.5 + r(56 + i) * 4.5; g.strokeStyle = 'rgba(90,220,205,0.75)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x, Y); g.quadraticCurveTo(x + 0.8, Y - h * 0.6, x + (r(59 + i) - 0.5) * 3, Y - h); g.stroke(); const ex = x + (r(59 + i) - 0.5) * 3; glow(g, ex, Y - h, 3.4, '#7affea', 0.6); g.fillStyle = '#e0fffa'; oval(g, ex, Y - h, 0.7); g.fill(); }
    }
  }
  function hangBlock(g, X, Y, tx, ty) { // 天井の下: 根・つらら石・つた
    const r = i => h2(tx, ty, i + 200);
    if (themeName === 'moss' || themeName === 'dawn') { g.lineCap = 'round'; for (let i = 0; i < 3; i++) if (r(i) > 0.55) { const x = X + r(3 + i) * T, h = 4 + r(6 + i) * 15, sw = (r(9 + i) - 0.5) * 6; const lc = themeName === 'dawn' ? ['#6a7a4a', '#a8a860', '#46502e'] : [css(th.top), css(th.top2), dark(th.top, 0.45)]; g.strokeStyle = lc[2]; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, Y - 1); g.quadraticCurveTo(x + sw, Y + h * 0.5, x + sw * 0.4, Y + h); g.stroke(); for (let k = 0.25; k < 1; k += 0.24) { g.fillStyle = k > 0.6 ? lc[1] : lc[0]; oval(g, x + sw * (k < 0.5 ? k * 1.6 : 1.2 - k * 0.7) + (k * 10 % 2 < 1 ? 1 : -1), Y + h * k, 1.3, 0.7, 0.6); g.fill(); } } }
    else if (r(1) > 0.6) { const x = X + 3 + r(2) * 10, h = 4 + r(4) * 9, w = 1.6 + r(5) * 1.8; poly(g, [x - w, Y - 1.5, x + w, Y - 1.5, x + w * 0.25, Y + h * 0.6, x, Y + h]); body(g, css(mix(R.a, R.b, 0.45)), Y - 2, Y + h, { hi: 0, lo: 0.5, lw: 0.4 }); if (themeName === 'crystal') { poly(g, [x - w * 0.4, Y - 1, x + w * 0.1, Y - 1, x, Y + h * 0.8]); g.fillStyle = 'rgba(160,226,255,0.55)'; g.fill(); } if (themeName === 'forge') { g.fillStyle = 'rgba(255,140,50,0.8)'; oval(g, x, Y + h - 0.6, 0.6, 1); g.fill(); } }
  }
  function deco(m, x0) {
    const g = m.g; g.save(); g.translate(-x0, 0);
    const c0 = Math.floor(x0 / T) - 1, c1 = Math.floor((x0 + CW) / T) + 1;
    for (let ty = 0; ty < H; ty++) for (let tx = Math.max(0, c0); tx <= Math.min(W - 1, c1); tx++) {
      const t = tiles[ty * W + tx], X = tx * T, Y = ty * T;
      if (t === TL.SOLID) {
        const up = ty > 0 ? sol(tx, ty - 1) : 1, dn = ty < H - 1 ? sol(tx, ty + 1) : 1;
        if (!dn && tiles[(ty + 1) * W + tx] === TL.EMPTY) hangBlock(g, X, Y + T, tx, ty);
        if (!up) capBlock(g, X, Y, tx, ty, sol(tx - 1, ty) && !sol(tx - 1, ty - 1), sol(tx + 1, ty) && !sol(tx + 1, ty - 1));
      } else if (t === TL.ONEWAY) {
        if (s.blink && s.blink[ty * W + tx] >= 0) continue;
        const L = tiles[ty * W + tx - 1] === TL.ONEWAY, Rr = tiles[ty * W + tx + 1] === TL.ONEWAY;
        // 板: 木目・釘・はしの切り口、下に支えの腕木
        if (!L || !Rr) { const sx = !L ? X + 2 : X + T - 2, d = !L ? 1 : -1; g.beginPath(); g.moveTo(sx, Y + 10); g.lineTo(sx + d * 7, Y + 3.5); g.strokeStyle = dark(th.plank, 0.62); g.lineWidth = 2; g.stroke(); g.strokeStyle = dark(th.plank, 0.25); g.lineWidth = 1; g.stroke(); }
        rr(g, X - (L ? 0.2 : 0.8), Y, T + (L ? 0.2 : 0.8) + (Rr ? 0.2 : 0.8), 4.6, L && Rr ? 0.01 : 0.9); const gr = g.createLinearGradient(0, Y, 0, Y + 4.6); gr.addColorStop(0, lite(th.plank, 0.45)); gr.addColorStop(0.25, css(th.plank)); gr.addColorStop(1, dark(th.plank, 0.5)); g.fillStyle = gr; g.fill();
        g.strokeStyle = dark(th.plank, 0.55); g.lineWidth = 0.35; for (const yy of [1.7, 3]) { g.beginPath(); g.moveTo(X, Y + yy + h2(tx, ty, 3) * 0.4); g.quadraticCurveTo(X + 8, Y + yy + (h2(tx, ty, 4) - 0.5) * 1.6, X + T, Y + yy + h2(tx + 1, ty, 3) * 0.4); g.stroke(); }
        g.strokeStyle = dark(th.plank, 0.75); g.lineWidth = 0.5; g.beginPath(); g.moveTo(X - (L ? 0 : 0.8), Y + 4.7); g.lineTo(X + T + (Rr ? 0 : 0.8), Y + 4.7); g.stroke();
        if (tx % 2 === 0) { g.beginPath(); g.moveTo(X + 0.2, Y + 0.3); g.lineTo(X + 0.2, Y + 4.4); g.stroke(); } g.fillStyle = 'rgba(0,0,0,0.5)'; oval(g, X + 2.4, Y + 1.5, 0.5); g.fill(); oval(g, X + T - 2, Y + 1.5, 0.5); g.fill();
      } else if (t === TL.SPIKE || t === TL.CSPIKE) {
        const up = t === TL.SPIKE, b = up ? Y + T + 0.5 : Y - 0.5, d = up ? -1 : 1, hgt = up ? 10.5 : 10.5, c = themeName === 'crystal' ? '#8fc4f0' : themeName === 'forge' ? '#8a7470' : themeName === 'abyss' ? '#8a80b8' : themeName === 'dawn' ? '#b8a0a8' : '#a4a8b4';
        for (let i = 0; i < 4; i++) { const x = X + 2 + i * 4, w = 2.1, h = hgt * (i % 2 ? 1 : 0.8), tip = x + (h2(tx, i, 5) - 0.5) * 1.2; poly(g, [x - w, b, tip, b + d * h, x + w, b]); const gr = g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, lite(c, 0.55)); gr.addColorStop(0.42, css(c)); gr.addColorStop(0.5, dark(c, 0.35)); gr.addColorStop(1, dark(c, 0.62)); g.fillStyle = gr; g.fill(); g.strokeStyle = '#14121c'; g.lineWidth = 0.45; g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(x - w * 0.55, b + d * h * 0.35); g.lineTo(tip - 0.1, b + d * h * 0.94); g.stroke(); }
      }
    }
    g.restore();
  }
  function bake(i) { const m = mk(CW, H * T); bakeRock(m, i * CW); deco(m, i * CW); chunks[i] = m; return m; }
  const total = Math.ceil(W * T / CW);
  return {
    draw(g, ox, oy, vw, vh) {
      const a = Math.max(0, Math.floor(ox / CW)), b = Math.min(total - 1, Math.floor((ox + vw) / CW));
      for (let i = a; i <= b; i++) { const m = chunks[i] || bake(i); g.drawImage(m.c, i * CW, 0, CW, H * T); }
      for (let q = 1; q < total; q++) { const i = b + q < total && !chunks[b + q] ? b + q : a - q >= 0 && !chunks[a - q] ? a - q : -1; if (i >= 0) { bake(i); break; } } // 先の分を1フレームにひとつずつ焼いておく
      void oy; void vh;
    },
  };
}
// 水晶のかたまり（面ごとに明るさを変える）
export function crystals(g, x, y, n, h, seed, c1, c2, a = 1) {
  const list = []; for (let i = 0; i < n; i++) list.push([(h2(seed, i, 1) - 0.5) * (1.6 + n), h * (0.5 + h2(seed, i, 2) * 0.6), (h2(seed, i, 3) - 0.5) * 0.9, 1.1 + h2(seed, i, 4) * 1.2 + h * 0.05]);
  list.sort((p, q) => q[1] - p[1]); const o = g.globalAlpha; g.globalAlpha = o * a;
  for (const [dx, hh, ang, w] of list) {
    g.save(); g.translate(x + dx, y); g.rotate(ang * 0.6); const t = hh * 0.78;
    const gr = g.createLinearGradient(0, -hh, 0, 0); gr.addColorStop(0, css(c2)); gr.addColorStop(0.5, css(c1)); gr.addColorStop(1, dark(c1, 0.55));
    poly(g, [-w, 0, -w, -t, 0, -hh, w, -t, w, 0]); g.fillStyle = gr; g.fill(); poly(g, [0.15 * w, 0, 0.15 * w, -t * 0.96, 0, -hh, w, -t, w, 0]); g.fillStyle = 'rgba(8,20,60,0.38)'; g.fill(); poly(g, [-w, -t * 0.2, -w, -t, -w * 0.45, -t * 0.98, -w * 0.45, -t * 0.1]); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill();
    g.restore();
  }
  g.globalAlpha = o;
}

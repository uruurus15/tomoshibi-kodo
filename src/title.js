// title.js — 表紙: 灯の消えた坑道の口に立つ灯守。奥へ下る段に、消えかけの灯が点々と続く
import { VW, VH } from './core.js';
import { mk, h2, css, mix, lite, dark, glow, puff, shadow, blob, poly, rr, oval, body, stroke, tileFill, toTile, flame, vignette } from './art.js';
import { rockTex, crystals } from './terrain.js';
import { drawHero, lampLit } from './actors.js';
import { COSTUMES } from './levels.js';
const CX = 318, CY = 150; let bg = null, fg = null, vig = null; const lamps = [];
// 岩の輪: まわりが全部岩で、まん中がいびつにあいている
function ring(g, tile, rx, ry, sd, c, haze, a) {
  const hole = grow => { const p = []; for (let i = 0; i < 26; i++) { const t = i / 26 * 6.2832, k = 0.86 + h2(i, sd) * 0.26 + Math.sin(t * 3 + sd) * 0.05; p.push(CX + Math.cos(t) * rx * k * grow, CY + Math.sin(t) * ry * k * grow); } return p; };
  const m = mk(VW, VH), q = m.g; tileFill(q, tile, 0, 0, VW, VH); q.fillStyle = css(c, haze); q.fillRect(0, 0, VW, VH);
  // 穴のふちに奥からの光が回りこむ
  for (const [w, k] of [[46, 0.1], [28, 0.14], [15, 0.2], [7, 0.3]]) { blob(q, hole(1)); stroke(q, css(a, k), w); }
  q.globalCompositeOperation = 'destination-out'; blob(q, hole(1)); q.fill(); q.globalCompositeOperation = 'source-over'; 
  g.drawImage(m.c, 0, 0, VW, VH);
}
function bake() {
  bg = mk(VW, VH); const g = bg.g, T0 = toTile(rockTex('crystal'), 384), T1 = toTile(rockTex('abyss'), 384), T2 = toTile(rockTex('moss'), 384);
  { const q = g.createLinearGradient(0, 40, 0, VH); q.addColorStop(0, '#16325c'); q.addColorStop(0.45, '#3c8ca4'); q.addColorStop(0.75, '#2a5a84'); q.addColorStop(1, '#141c40'); g.fillStyle = q; g.fillRect(0, 0, VW, VH); } glow(g, CX, 128, 120, '#c8fff0', 0.75, 90);
  // 奥の遺跡: 段々と柱
  for (const [y, w, c] of [[132, 74, '#5ca4b8'], [146, 98, '#3c7c9c'], [164, 128, '#285a80']]) for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const x = CX + s * (w * 0.42 + i * w * 0.2); rr(g, x - 3 - w * 0.012, y - 46 - w * 0.12, 6 + w * 0.024, 60 + w * 0.2, 1); const q = g.createLinearGradient(0, y - 60, 0, y + 20); q.addColorStop(0, lite(c, 0.2)); q.addColorStop(1, c); g.fillStyle = q; g.fill(); rr(g, x - 5 - w * 0.012, y - 50 - w * 0.12, 10 + w * 0.024, 5, 0.6); g.fillStyle = lite(c, 0.32); g.fill(); if (i < 2) { g.beginPath(); g.arc(x + s * w * 0.1, y - 44 - w * 0.12, w * 0.1, Math.PI, 0); g.strokeStyle = c; g.lineWidth = 4; g.stroke(); } } }
  // 下る段（奥から手前へ広がる）
  for (let i = 0; i < 15; i++) { const k = i / 14, y = 150 + k * k * 84 + k * 10, w = 13 + k * k * 96 + k * 14, x = CX + Math.sin(k * 3.2) * 14 * (1 - k), h = 3 + k * 9, c = mix('#5a9cac', '#241e3c', k); g.fillStyle = dark(c, 0.55); g.fillRect(x - w / 2, y, w, h + 6); const q = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); q.addColorStop(0, css(c)); q.addColorStop(0.5, lite(c, 0.34)); q.addColorStop(1, css(c)); g.fillStyle = q; g.fillRect(x - w / 2, y, w, h * 0.55); g.fillStyle = css('#e8fff8', 0.4 * (1 - k * 0.6)); g.fillRect(x - w / 2, y, w, 0.5); if (i % 2 === 0) for (const s of [-1, 1]) lamps.push([x + s * (w / 2 + 2 + k * 4), y, 0.3 + k * 0.95, i, s]); }
  for (let i = 0; i < 6; i++) puff(g, CX - 90 + i * 36, 176 + (i % 2) * 8, 40, '#8cd0d8', 0.32, i % 4, 13);
  ring(g, T0, 92, 72, 3, '#3c7c96', 0.5, '#b8fff0'); for (let i = 0; i < 5; i++) puff(g, CX - 110 + i * 54, 200, 50, '#5cb0c0', 0.34, i % 4, 15);
  ring(g, T0, 136, 98, 8, '#16305a', 0.62, '#5cb8d0'); crystals(g, 208, 214, 5, 26, 3, '#5cd8f0', '#2868b0', 0.9); crystals(g, 436, 210, 5, 30, 9, '#a88cf8', '#4c34a0', 0.9);
  ring(g, T1, 192, 126, 14, '#0a0a20', 0.66, '#3468a0'); { const q = g.createLinearGradient(0, 0, 0, VH); q.addColorStop(0, 'rgba(6,5,18,0.55)'); q.addColorStop(0.4, 'rgba(6,5,18,0)'); q.addColorStop(1, 'rgba(6,5,18,0.4)'); g.fillStyle = q; g.fillRect(0, 0, VW, VH); }
  // つる・鎖
  for (const [x, l] of [[214, 40], [232, 26], [404, 34], [452, 58], [466, 38]]) { g.beginPath(); g.moveTo(x, -2); g.quadraticCurveTo(x + 4, l * 0.5, x - 1, l); stroke(g, '#10141e', 1.3); for (let y = 6; y < l; y += 5) { oval(g, x + (y % 2 ? 2.4 : -1.6), y, 1.9, 1, y % 2 ? 0.5 : -0.5); g.fillStyle = '#1c3434'; g.fill(); } }
  // 手前の岩棚
  fg = mk(VW, VH); const f = fg.g; const pts = [-10, 226, 40, 223, 96, 224.5, 150, 224, 184, 228, 198, 236, 192, 246, 204, 256, 196, 276, -10, 280]; blob(f, pts); f.save(); f.clip(); tileFill(f, T2, -10, 210, 230, 70); { const q = f.createLinearGradient(0, 222, 0, VH); q.addColorStop(0, 'rgba(255,170,80,0.34)'); q.addColorStop(0.35, 'rgba(60,30,40,0.35)'); q.addColorStop(1, 'rgba(6,4,14,0.86)'); f.fillStyle = q; f.fillRect(-10, 210, 230, 70); } f.restore(); blob(f, pts); stroke(f, '#0c0a16', 1.1);
  f.beginPath(); f.moveTo(-10, 226.6); f.quadraticCurveTo(40, 222.6, 96, 225); f.quadraticCurveTo(150, 223, 184, 228.4); f.quadraticCurveTo(176, 232, 160, 229); f.quadraticCurveTo(90, 232, 40, 228.4); f.quadraticCurveTo(10, 232, -10, 230); f.closePath(); body(f, '#5c9c4c', 222, 232, { hi: 0.4, lw: 0.6 }); for (let i = 0; i < 120; i++) { const x = h2(i, 1) * 186, h = 3 + h2(i, 2) * 5.4, y = 226 + (x > 150 ? (x - 150) * 0.07 : 0); f.beginPath(); f.moveTo(x - 0.8, y + 1); f.quadraticCurveTo(x, y - h * 0.5, x + (h2(i, 3) - 0.4) * 5, y - h); f.quadraticCurveTo(x + 0.7, y - h * 0.4, x + 0.8, y + 1); f.fillStyle = i % 3 ? '#4c8c48' : '#a4d06c'; f.fill(); }
  for (const [x, r] of [[22, 6], [168, 4.6], [176, 3]]) { rr(f, x - r * 0.24, 226 - r * 1.3, r * 0.48, r * 1.4, 0.6); body(f, '#f0e4cc', 218, 227, { lw: 0.5 }); f.beginPath(); f.moveTo(x - r, 226 - r * 1.1); f.quadraticCurveTo(x, 226 - r * 2.8, x + r, 226 - r * 1.1); f.quadraticCurveTo(x, 226 - r * 0.8, x - r, 226 - r * 1.1); f.closePath(); body(f, '#d8543c', 226 - r * 2.6, 226 - r, { hi: 0.45, lw: 0.6 }); }
  // 左手前の坑木
  tileFill(f, T1, 0, 0, 0.01, 0.01); for (const [x, w] of [[-4, 17]]) { rr(f, x, -4, w, 236, 1); body(f, '#5c3c28', -160, 240, { hi: 0.24, lw: 1 }); for (let i = 0; i < 9; i++) { f.beginPath(); f.moveTo(x + 2 + i * 1.7, -4); f.bezierCurveTo(x + 4 + i * 1.6, 60, x + 1 + i * 1.7, 150, x + 3 + i * 1.6, 232); stroke(f, i % 2 ? 'rgba(20,8,8,0.4)' : 'rgba(255,200,130,0.14)', 0.6); } } poly(f, [-6, 14, 176, 4, 178, 15, -6, 27]); body(f, '#68442c', 2, 28, { hi: 0.28, lw: 1 }); for (let i = 0; i < 5; i++) { f.beginPath(); f.moveTo(-4, 17 + i * 2); f.quadraticCurveTo(90, 14 + i * 1.8, 176, 6 + i * 1.9); stroke(f, i % 2 ? 'rgba(20,8,8,0.42)' : 'rgba(255,200,130,0.16)', 0.6); } for (const [x, y] of [[6, 20], [168, 9.4]]) { oval(f, x, y, 1.6); body(f, '#a8a4a8', y - 2, y + 2, { lw: 0.5 }); }
  vig = vignette(VW, VH, '#04030c', 0.8);
}
export function drawTitle(g, t) {
  if (!bg) bake(); const C = COSTUMES[0]; g.drawImage(bg.c, 0, 0, VW, VH);
  g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { g.save(); g.translate(CX - 40 + i * 36, 40); g.rotate(-0.14 + i * 0.1 + Math.sin(t * 0.004 + i) * 0.03); const q = g.createLinearGradient(0, 0, 0, 160); q.addColorStop(0, 'rgba(180,255,240,0)'); q.addColorStop(0.3, 'rgba(180,255,240,0.13)'); q.addColorStop(1, 'rgba(180,255,240,0)'); g.fillStyle = q; g.fillRect(-9, 0, 18, 170); g.restore(); }
  // 段の灯: 奥から順にまたたく
  for (const [x, y, k, i, s] of lamps) glow(g, x, y - 6 * k, 15 * k + 4, '#ff9c40', 0.75 + Math.sin(t * 0.07 + i * 1.7 + s) * 0.2); g.restore();
  for (const [x, y, k, i] of lamps) { rr(g, x - 1.5 * k, y - 3 * k, 3 * k, 5.4 * k, 0.4); g.fillStyle = '#1c1828'; g.fill(); flame(g, x, y - 3 * k, 3.4 * k, 6 * k, t + i * 20, ['#ff8a2c', '#ffd060', '#fffbe0']); }
  // 灯守
  g.save(); g.globalCompositeOperation = 'lighter'; glow(g, 74, 150, 130, '#ff9438', 0.6 + Math.sin(t * 0.05) * 0.04); g.restore(); g.drawImage(fg.c, 0, 0, VW, VH); shadow(g, 100, 226, 40, 6, 0.6);
  g.save(); g.translate(102, 227); g.scale(7, 7); g.translate(-5, -14); drawHero(g, { x: 0, y: 0, face: 1, onGround: true, vx: 0, vy: 0, dashT: 0, landT: 0, atkT: 0, hurtT: 0 }, { costume: C }, t, false); g.restore();
  lampLit(g, 150, 14, 2.6, '#ffb850', t); g.save(); g.globalCompositeOperation = 'lighter'; glow(g, 150, 25, 40, '#ffa040', 0.5); glow(g, 58, 176, 62, '#ffb050', 0.42);
  for (let i = 0; i < 34; i++) { const k = (t * (0.0012 + h2(i, 4) * 0.0014) + h2(i, 5)) % 1, w = i % 3 === 0; glow(g, (w ? h2(i, 6) * 200 : h2(i, 6) * VW) + Math.sin(t * 0.012 + i * 2) * 9, 250 - k * 230, 1.6 + h2(i, 7) * 1.8, w ? '#ffb050' : '#90ffe8', Math.sin(k * 3.14) * 0.9); } g.restore();
  g.drawImage(vig.c, 0, 0, VW, VH);
}

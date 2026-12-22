// render.js — canvas への描画（ドット絵ふう・手続き描画）
import { T, VW, VH, TL, tileAt, cx, cy, clamp, BLINK_P, BLINK_ON, BLINK_WARN } from './core.js';
import { attackBox, CHG_FULL, SPIN_T } from './sim.js';
import { SS, mk, snap, css, lite, dark, mix, glow, puff, shadow, poly, rr, oval, body, ball, stroke, flame, vignette, h2 } from './art.js';
import { makeTerrain, crystals } from './terrain.js';
import { getBackdrop, drawBackdrop, makeFront } from './backdrop.js';
import { drawHero, crescent, drawFoe, drawBossArt, drawShot, drawItemArt, drawBeaconArt, drawSignArt, gem } from './actors.js';

import { drawTitle } from './title.js';
export const THEMES = {
  moss: { sky: ['#10161c', '#1c2826'], rock: '#3a3d45', rock2: '#2c2e36', spot: '#45495a', edge: '#23242b', top: '#5f8f45', top2: '#97c463', liquid: 'rgba(70,140,90,0.82)', liquidTop: '#8fe0a8', far: '#18211f', mid: '#202b28', glow: [255, 220, 150], amb: [150, 200, 130], plank: '#7a5a3a', particle: '#cfe8a0' },
  crystal: { sky: ['#080c1c', '#141d38'], rock: '#283050', rock2: '#1d2340', spot: '#343e66', edge: '#141832', top: '#4fb8f0', top2: '#bff2ff', liquid: 'rgba(50,110,190,0.82)', liquidTop: '#9fe0ff', far: '#0f1630', mid: '#162040', glow: [190, 235, 255], amb: [110, 180, 255], plank: '#5a6a9a', particle: '#bff2ff' },
  forge: { sky: ['#160909', '#2a130e'], rock: '#3a2925', rock2: '#2a1d1a', spot: '#4a3530', edge: '#1a100e', top: '#b8582a', top2: '#ffb050', liquid: 'rgba(255,90,20,0.95)', liquidTop: '#ffe070', far: '#220f0c', mid: '#2e1611', glow: [255, 180, 110], amb: [255, 120, 60], plank: '#6a4a3a', particle: '#ffb050' },
  dawn: { sky: ['#1e1430', '#5a3448'], rock: '#463848', rock2: '#382a3a', spot: '#584658', edge: '#24182a', top: '#e89a60', top2: '#ffd8a0', liquid: 'rgba(90,130,210,0.82)', liquidTop: '#c8e0ff', far: '#2a1c30', mid: '#382438', glow: [255, 215, 170], amb: [255, 170, 140], plank: '#7a5a4a', particle: '#ffd8b0' },
  abyss: { sky: ['#06050b', '#100c1a'], rock: '#221e31', rock2: '#18152a', spot: '#2c2742', edge: '#0d0b16', top: '#3fbfb0', top2: '#9ffff0', liquid: 'rgba(80,50,150,0.85)', liquidTop: '#b49aff', far: '#0c0a16', mid: '#141026', glow: [200, 255, 240], amb: [120, 255, 230], plank: '#4a4566', particle: '#9ffff0' },
};

function hash(x, y, k = 0) { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function rgba(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

export function createRenderer(canvas) {
  canvas.width = VW * SS; canvas.height = VH * SS;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const vig = vignette(VW, VH, '#05030c', 0.6);
  const flashL = []; // ひとときの明かり（金の蛍をつかまえたとき）
  const light = document.createElement('canvas'); light.width = VW / 2; light.height = VH / 2;
  const lctx = light.getContext('2d'); lctx.scale(0.5, 0.5);
  let tileLayer = null, tileFor = null, bg = null, bgFor = null;
  const cam = { x: 0, y: 0, init: false };
  const parts = [];
  const after = [];
  const quakes = []; // 地響きの波
  let theme = THEMES.moss;
  let frame = 0, chainPop = 0, fg = null, fgFor = null, toukaF = 0, toukaAt = null;
  const banners = [];

  function resetLevel(s) {
    theme = THEMES[s.def.theme];
    if (tileFor !== s.L) { tileLayer = makeTerrain(s, s.def.theme, theme); tileFor = s.L; }
    if (bgFor !== s.def.theme) { bg = getBackdrop(s.def.theme); bgFor = s.def.theme; }
    cam.init = false; parts.length = 0; after.length = 0; quakes.length = 0; banners.length = 0; chainPop = 0; toukaF = 0;
  }

  // ---------- 粒 ----------
  function P(o) { parts.push(Object.assign({ vx: 0, vy: 0, g: 0, life: 30, t: 0, size: 2, color: '#fff', fade: true, add: false }, o)); }
  function burst(x, y, n, color, sp = 2, life = 26, g = 0.08, size = 2, add = false) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random()); P({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, g, life: life * (0.6 + Math.random() * 0.6), color, size, add }); }
  }
  const ENEMY_COL = { crawler: '#8a6a4a', hopper: '#7aa04a', bat: '#6a5a8a', spitter: '#b0608a', knight: '#8a90a8', wisp: '#9ffff0', hotaru: '#ffe070', slime: '#a8e060', rock: '#777', jar: '#b07a50', puff: '#c0a0d0' };

  function onFx(s, e) {
    const p = s.p;
    switch (e.t) {
      case 'jumpDust': case 'landDust': for (let i = 0; i < 5; i++) P({ x: cx(p) + (Math.random() - 0.5) * 10, y: p.y + p.h, vx: (Math.random() - 0.5) * 1.2, vy: -Math.random() * 0.6, life: 18, color: 'rgba(210,210,200,0.7)', size: 2 }); break;
      case 'djump': for (let i = 0; i < 8; i++) { const a = Math.PI * (0.2 + i / 10); P({ x: cx(p), y: p.y + p.h, vx: Math.cos(a) * 1.4, vy: Math.sin(a) * 0.6 + 0.4, life: 18, color: rgba(theme.glow, 0.9), size: 2, add: true }); } break;
      case 'wallKick': for (let i = 0; i < 5; i++) P({ x: e.dir > 0 ? p.x + p.w : p.x, y: cy(p), vx: -e.dir * Math.random() * 1.5, vy: (Math.random() - 0.5) * 1.5, life: 16, color: 'rgba(220,220,210,0.7)' }); break;
      case 'draft': P({ x: p.x + Math.random() * p.w, y: p.y + p.h, vy: -1.2, life: 16, color: 'rgba(210,240,255,0.6)' }); break;
      case 'wallDust': P({ x: p.wall > 0 ? p.x + p.w : p.x, y: p.y + 4, vy: 0.4, life: 14, color: 'rgba(210,210,200,0.5)' }); break;
      case 'after': after.push({ x: p.x, y: p.y, face: p.face, t: 12 }); break;
      case 'spring': burst(cx(p), p.y + p.h, 8, rgba(theme.glow, 0.9), 2, 20, 0.05, 2, true); break;
      case 'slash': break;
      case 'chgFull': P({ x: cx(p), y: cy(p), life: 12, ring: true, size: 6, color: rgba(theme.glow, 0.9) }); burst(cx(p), cy(p), 8, '#fff4c8', 1.6, 14, 0, 1.5, true); break;
      case 'spin': {
        P({ x: e.x, y: e.y, life: 16, ring: true, size: 10, color: '#fff4c8' });
        P({ x: e.x, y: e.y, life: 22, ring: true, size: 16, color: rgba(theme.glow, 0.8) });
        for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; P({ x: e.x + Math.cos(a) * 14, y: e.y + Math.sin(a) * 10, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 1.6, life: 18, color: i % 2 ? '#fff4c8' : rgba(theme.glow, 0.9), size: 2, add: true }); }
        break;
      }
      case 'hit': {
        P({ x: e.x, y: e.y, life: 8, ring: true, size: 4, color: '#fff' });
        burst(e.x, e.y, 6, '#fff', 2.4, 14, 0.05, 2);
        break;
      }
      case 'cartGo': for (let i = 0; i < 8; i++) P({ x: e.x + (Math.random() - 0.5) * 30, y: e.y, vx: (Math.random() - 0.5) * 1.4, vy: -Math.random() * 0.8, life: 22, color: 'rgba(190,180,165,0.6)', size: 2 }); break;
      case 'cartRun': if (e.v > 1.5) { burst(e.x, e.y - 1, 2, '#ffc860', 1.6, 12, 0.08, 1, true); if (e.ride && e.v > 2.6) for (let i = 0; i < 2; i++) P({ x: cx(p) + e.dir * (60 + Math.random() * 90), y: p.y - 40 + Math.random() * 70, vx: -e.dir * 5, vy: 0, life: 12, color: 'rgba(255,240,200,0.35)', size: 1.5 }); } break;
      case 'cartHit': burst(e.x, e.y, 14, '#ffe9a0', 3.4, 20, 0.08, 2, true); P({ x: e.x, y: e.y, life: 12, ring: true, size: 6, color: '#fff4c8' }); break;
      case 'cartStop': burst(e.x, e.y, 16, '#ffd070', 3, 20, 0.1, 1, true); break;
      case 'spark': burst(e.x, e.y, 7, '#ffe9a0', 2.6, 14, 0.05, 1, true); break;
      case 'blaze': for (let i = 0; i < 8; i++) { const an = i * 0.785; P({ x: e.x + Math.cos(an) * 14, y: e.y + Math.sin(an) * 14, vx: -Math.cos(an) * 1.9, vy: -Math.sin(an) * 1.9, life: 7, size: 2, color: '#ffb050', add: true }); } break;
      case 'glideOn': P({ x: cx(p), y: cy(p) - 2, life: 14, ring: true, size: 6, color: 'rgba(255,230,170,0.8)' }); break;
      case 'glide': for (const sx of [-1, 1]) P({ x: cx(p) + sx * 7, y: cy(p) - 1, vx: sx * 0.3, vy: 0.5 + Math.random() * 0.3, life: 22, color: rgba(theme.glow, 0.85), size: 1.5, add: true }); break;
      case 'plunge': P({ x: cx(p), y: cy(p), life: 10, ring: true, size: 5, color: '#fff4c8' }); break;
      case 'stomp': burst(e.x, e.y, 12, '#fff4c8', 2.2, 18, 0.05, 2, true); P({ x: e.x, y: e.y, life: 12, ring: true, size: 8, color: rgba(theme.glow, 0.9) }); break;
      case 'quake': {
        quakes.push({ x: e.x, y: e.y, r: e.r, t: 0 });
        for (let i = 0; i < 18; i++) { const d = (i % 2 ? 1 : -1); P({ x: e.x + d * Math.random() * 10, y: e.y - 1, vx: d * (1 + Math.random() * 3.2), vy: -0.6 - Math.random() * 1.6, g: 0.12, life: 26 + Math.random() * 12, color: i % 3 ? 'rgba(215,205,190,0.8)' : theme.rock2, size: i % 3 ? 2 : 3 }); }
        for (let i = 0; i < 10; i++) P({ x: e.x + (Math.random() - 0.5) * 20, y: e.y - 2, vx: (Math.random() - 0.5) * 1.5, vy: -1.5 - Math.random() * 2, g: 0.06, life: 26, color: rgba(theme.glow, 0.9), size: 2, add: true });
        break;
      }
      case 'blazeBoom': burst(e.x, e.y, 22, '#ffa040', 2.8, 26, 0.04, 2, true); burst(e.x, e.y, 8, '#fff2c0', 1.6, 16, 0, 2, true); P({ x: e.x, y: e.y, life: 22, ring: true, size: 6, color: 'rgba(255,170,70,0.9)' }); P({ x: e.x, y: e.y, life: 14, ring: true, size: 16, color: 'rgba(255,230,150,0.8)' }); break;
      case 'slimeSplit': burst(e.x, e.y, 12, '#b8f070', 2, 22, 0.12, 2); break;
      case 'hotaruFlee': burst(e.x, e.y, 8, '#ffe070', 1.6, 22, 0, 1.5, true); break;
      case 'hotaruTrail': P({ x: e.x + (Math.random() - 0.5) * 4, y: e.y + 2, vx: (Math.random() - 0.5) * 0.3, vy: 0.15, life: 30, color: Math.random() < 0.5 ? '#ffe070' : '#fff4c0', size: 1, add: true }); break;
      case 'hotaruGone': burst(e.x, e.y, 12, '#ffe070', 1.2, 26, -0.02, 1, true); break;
      case 'hotaruGot': flashL.push({ x: e.x, y: e.y, t: 60 }); burst(e.x, e.y, 40, '#ffe070', 3.4, 64, 0.03, 2, true); burst(e.x, e.y, 16, '#ffffff', 2.2, 36, 0, 1.5, true); for (let i = 0; i < 16; i++) P({ x: e.x + (Math.random() - 0.5) * 40, y: e.y + (Math.random() - 0.5) * 20, vx: (Math.random() - 0.5) * 0.3, vy: -0.4 - Math.random() * 0.6, life: 70 + Math.random() * 30, color: Math.random() < 0.5 ? '#ffe070' : '#fff4c0', size: 1.5, add: true }); P({ x: e.x, y: e.y, life: 40, ring: true, size: 16, color: 'rgba(255,224,112,0.7)', add: true }); P({ x: e.x, y: e.y, life: 22, ring: true, size: 6, color: 'rgba(255,224,112,0.9)', add: true }); P({ x: e.x, y: e.y, life: 30, ring: true, size: 10, color: 'rgba(255,255,255,0.6)', add: true }); break;
      case 'die': burst(e.x, e.y, 14, ENEMY_COL[e.type] || '#fff', 2.2, 30, 0.1, 2); burst(e.x, e.y, 6, '#fff', 1.4, 18, 0, 1, true); P({ x: e.x, y: e.y, life: 14, ring: true, size: 5, color: rgba(theme.glow, 0.9), add: true }); for (let i = 0; i < 5; i++) P({ x: e.x + (Math.random() - 0.5) * 8, y: e.y, vx: (Math.random() - 0.5) * 0.4, vy: -0.6 - Math.random() * 0.8, life: 40 + Math.random() * 20, color: rgba(theme.glow, 0.8), size: 1, add: true }); break;
      case 'touka': {
        toukaF = 50; toukaAt = { x: e.x, y: e.y };
        for (const [sz, c, l] of [[8, '#fff8e0', 18], [14, 'rgba(255,220,140,0.9)', 26], [22, rgba(theme.glow, 0.8), 34]]) P({ x: e.x, y: e.y, life: l, ring: true, size: sz, color: c });
        for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; for (let k = 0; k < 3; k++) P({ x: e.x + Math.cos(a) * (6 + k * 4), y: e.y + Math.sin(a) * (6 + k * 4), vx: Math.cos(a) * (3.2 - k * 0.7), vy: Math.sin(a) * (3.2 - k * 0.7), g: -0.01, life: 34 + k * 6, color: k ? '#ffd890' : '#fff4c8', size: 3 - k * 0.5, add: true }); }
        for (let i = 0; i < 40; i++) P({ x: cam.x + Math.random() * VW, y: cam.y + VH + 4, vx: (Math.random() - 0.5) * 0.4, vy: -1 - Math.random() * 1.6, g: -0.005, life: 70 + Math.random() * 40, color: i % 3 ? 'rgba(255,214,140,0.9)' : '#fff4c8', size: 2, add: true });
        break;
      }
      case 'toukaHit': {
        const n = 8; for (let i = 1; i <= n; i++) { const k = i / n; P({ x: e.fx + (e.x - e.fx) * k, y: e.fy + (e.y - e.fy) * k, life: 6 + i * 2, color: '#ffe8b0', size: 2, add: true }); }
        burst(e.x, e.y, 12, '#ffd890', 2.6, 22, 0.02, 2, true); P({ x: e.x, y: e.y, life: 16, ring: true, size: 8, color: '#fff4c8' });
        break;
      }
      case 'chain': chainPop = 30; banners.push({ text: `${e.n} 連撃！`, t: 0 }); burst(e.x, e.y, 18, '#ffe08a', 2.4, 26, -0.02, 2, true); break;
      case 'chainEnd': if (!e.broken && e.n >= 5) banners.push({ text: `${e.n} 連撃`, t: 0, small: true }); break;
      case 'hurt': burst(e.x, e.y, 10, '#ff6070', 2.4, 22, 0.08, 2); break;
      case 'respawn': burst(e.x, e.y, 16, rgba(theme.glow, 1), 1.6, 30, -0.02, 2, true); break;
      case 'beacon': burst(e.x, e.y, 24, '#ffd070', 2, 40, -0.03, 2, true); P({ x: e.x, y: e.y, life: 24, ring: true, size: 6, color: '#ffd070' }); break;
      case 'sparkle': burst(e.x, e.y, e.big ? 30 : 10, e.color, e.big ? 2.4 : 1.6, 30, -0.02, 2, true); break;
      case 'mote': break;
      case 'rubble': for (let i = 0; i < 8; i++) P({ x: e.x + (Math.random() - 0.5) * 20, y: e.y - 2, vx: (Math.random() - 0.5) * 3, vy: -1 - Math.random() * 2.5, g: 0.2, life: 30, color: theme.rock2, size: 3 }); break;
      case 'crumbleBreak': case 'breakWall': for (let i = 0; i < 10; i++) P({ x: e.x + (Math.random() - 0.5) * 12, y: e.y + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * 2.5, vy: -Math.random() * 2, g: 0.2, life: 34, color: i % 2 ? theme.rock : theme.spot, size: 3 }); break;
      case 'pop': burst(e.x, e.y, 6, e.kind === 'fire' ? '#ff9a40' : e.kind === 'orb' ? '#b08aff' : e.kind === 'shard' || e.kind === 'icicle' ? '#bff2ff' : '#ccc', 1.6, 14, 0.06, 2); break;
      case 'reflect': burst(e.x, e.y, 14, '#ffe7a0', 2.6, 16, 0, 2, true); burst(e.x, e.y, 6, '#ffffff', 1.4, 10, 0, 2, true); break;
      case 'lightPop': burst(e.x, e.y, 10, '#ffe7a0', 2, 18, 0, 2, true); break;
      case 'charge': for (let i = 0; i < (e.big ? 14 : 6); i++) { const a = Math.random() * Math.PI * 2, r = e.big ? 30 : 16; P({ x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r, vx: -Math.cos(a) * r / 16, vy: -Math.sin(a) * r / 16, life: 16, color: '#fff3c0', size: 1, add: true }); } break;
      case 'puff': burst(e.x, e.y, 14, 'rgba(220,190,255,0.9)', 1.6, 26, 0.0, 2, true); P({ x: e.x, y: e.y, life: 16, ring: true, size: 4, color: 'rgba(220,190,255,0.9)', add: true }); break;
      case 'boom': burst(e.x, e.y, 12, '#ffd9a0', 2.6, 24, 0.02, 3, true); break;
      case 'bigboom': burst(e.x, e.y, 60, '#fff0c0', 4, 50, 0.02, 3, true); P({ x: e.x, y: e.y, life: 30, ring: true, size: 10, color: '#fff' }); break;
    }
  }

  function tick(s) {
    frame++;
    for (const q of parts) { q.t++; q.vy += q.g; q.x += q.vx; q.y += q.vy; }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t >= parts[i].life) parts.splice(i, 1);
    for (const a of after) a.t--;
    for (let i = quakes.length - 1; i >= 0; i--) if (++quakes[i].t > 24) quakes.splice(i, 1);
    for (let i = after.length - 1; i >= 0; i--) if (after[i].t <= 0) after.splice(i, 1);
    // 環境の粒
    if (frame % 6 === 0 && parts.length < 220) {
      const x = cam.x + Math.random() * VW, y = cam.y + Math.random() * VH;
      const nm = s.def.theme;
      if (nm === 'forge') P({ x, y: cam.y + VH + 4, vx: (Math.random() - 0.5) * 0.3, vy: -0.4 - Math.random() * 0.6, life: 200, color: '#ffa040', size: 1, add: true });
      else if (nm === 'moss') P({ x, y, vx: 0.15, vy: 0.1, life: 160, color: 'rgba(200,240,160,0.6)', size: 1, add: true });
      else if (nm === 'crystal') P({ x, y, vx: 0, vy: -0.08, life: 120, color: 'rgba(190,240,255,0.8)', size: 1, add: true, twinkle: true });
      else P({ x, y, vx: (Math.random() - 0.5) * 0.2, vy: -0.15, life: 180, color: 'rgba(150,255,235,0.6)', size: 1, add: true });
    }
  }

  // ---------- カメラ ----------
  function updateCam(s) {
    const p = s.p;
    let tx = cx(p) - VW / 2 + p.face * 28 + p.vx * 8, ty = cy(p) - VH / 2 - 10;
    let minX = 0, maxX = s.w * T - VW;
    if (s.arena) { minX = s.arena.x0; maxX = s.arena.x1 - VW; }
    else if (s.L.gateX !== null && !s.bossDone) maxX = Math.min(maxX, (s.L.gateX + 1) * T - VW + T * 3);
    tx = clamp(tx, minX, Math.max(minX, maxX)); ty = clamp(ty, 0, s.h * T - VH);
    if (!cam.init) { cam.x = tx; cam.y = ty; cam.init = true; }
    cam.x += (tx - cam.x) * (s.arena ? 0.08 : 0.12); cam.y += (ty - cam.y) * 0.1;
    cam.x = clamp(cam.x, minX, Math.max(minX, maxX));
  }

  // 夜明けの進み具合（0〜1）。いちばん右まで行ったところで1。ボス部屋ではいっぱいに
  function dawnK(s) { return s.arena || s.bossDone ? 1 : clamp((s.p.x / (s.w * T) - 0.05) / 0.85, 0, 1); }
  // 床のふちの草（坑道ごとの色）。風でそよいで、主人公が通ると押しのけられる。液体に落ちるとしぶき
  const GRASS = { moss: ['#5f8f4a', '#86b860', '#3f6a38'], crystal: ['#4f8fb8', '#8ad0f0', '#30608a'], forge: ['#7a5a40', '#a07850', '#50382a'], dawn: ['#c89a60', '#f0c890', '#8a6a48'], abyss: ['#3fbf9f', '#7af0d0', '#20806a'] };
  let lastHaz = 0;
  function drawGrass(s, ox, oy) {
    const cols = GRASS[s.def.theme] || GRASS.moss, p = s.p, pcx = p.x + p.w / 2, pfy = p.y + p.h;
    const c0 = Math.max(0, Math.floor(ox / T)), c1 = Math.min(s.w - 1, Math.floor((ox + VW) / T));
    const r0 = Math.max(1, Math.floor(oy / T)), r1 = Math.min(s.h - 1, Math.floor((oy + VH) / T) + 1);
    const wind = frame * 0.03;
    ctx.lineWidth = 0.75; ctx.lineCap = 'round';
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (s.tiles[r * s.w + c] !== TL.SOLID || s.tiles[(r - 1) * s.w + c] !== TL.EMPTY) continue;
      if (hash(c, r, 913) > 0.46) continue;
      const n = 3 + Math.floor(hash(c, r, 914) * 3), y0 = r * T;
      for (let i = 0; i < n; i++) {
        const bx = c * T + 2 + hash(c, r, 920 + i) * 12, h = 2.6 + hash(c, r, 930 + i) * 4.4;
        let lean = Math.sin(wind + bx * 0.11) * 0.8;
        const dx = bx - pcx;
        if (!p.deadT && Math.abs(dx) < 9 && Math.abs(pfy - y0) < 6) lean += (dx > 0 ? 1 : -1) * (9 - Math.abs(dx)) * 0.55;
        ctx.strokeStyle = cols[Math.floor(hash(c, r, 940 + i) * 3)];
        ctx.beginPath(); ctx.moveTo(bx + 0.5, y0); ctx.quadraticCurveTo(bx + 0.5 + lean * 0.4, y0 - h * 0.6, bx + 0.5 + lean, y0 - h); ctx.stroke();
      }
    }
    // 液体に落ちた瞬間のしぶき
    if (p.hazT > 0 && lastHaz === 0) {
      const tx = Math.floor((p.x + p.w / 2) / T), ty = Math.floor((p.y + p.h - 2) / T);
      let liq = false; for (let k = 0; k <= 1; k++) if (tileAt(s, tx, ty + k) === TL.LIQUID) liq = true;
      if (liq) { const wc = theme.liquidTop || '#c8e0ff'; for (let i = 0; i < 22; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8, v = 1.5 + Math.random() * 2.5; P({ x: p.x + p.w / 2, y: p.y + p.h - 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 26 + Math.random() * 14, color: wc, size: 1 + Math.random() * 1.5, g: 0.18 }); } P({ x: p.x + p.w / 2, y: p.y + p.h, life: 22, ring: true, size: 6, color: wc }); }
    }
    lastHaz = p.hazT;
  }
  // ---------- 描画本体 ----------
  function draw(s, hud = true) {
    updateCam(s);
    ctx.setTransform(SS, 0, 0, SS, 0, 0); ctx.globalAlpha = 1;
    let ox = snap(cam.x), oy = snap(cam.y);
    if (s.shake > 0) { ox += snap((Math.random() - 0.5) * s.shake * 0.5); oy += snap((Math.random() - 0.5) * s.shake * 0.5); }
    const th = theme;
    drawBackdrop(ctx, bg, ox, oy, s.h * T - VH, frame, s.def.theme === 'dawn' ? dawnK(s) : 0);
    ctx.save(); ctx.translate(-ox, -oy);
    // 地形
    tileLayer.draw(ctx, ox, oy, VW, VH);
    drawDynTiles(s, ox, oy);
    drawGrass(s, ox, oy);
    // 灯台・立て札
    for (const b of s.beacons) drawBeacon(b, s);
    for (const g of s.signs) drawSign(g, s);
    // 予兆
    for (const w of s.warns) drawWarn(w);
    // 上昇気流（青白い柱と、上っていく筋）
    for (const d of s.drafts || []) {
      const gr = ctx.createLinearGradient(0, d.top, 0, d.bot);
      gr.addColorStop(0, 'rgba(160,220,255,0)'); gr.addColorStop(0.3, 'rgba(160,220,255,0.07)'); gr.addColorStop(1, 'rgba(160,220,255,0.18)');
      ctx.fillStyle = gr; ctx.fillRect(d.x + 3, d.top, d.w - 6, d.bot - d.top);
      const H = d.bot - d.top;
      for (let i = 0; i < 7; i++) {
        const ph = ((frame * (1.6 + (i % 3) * 0.5) + i * 37) % H), y = d.bot - ph, x = d.x + 5 + ((i * 7) % (d.w - 10)) + Math.sin((frame + i * 20) * 0.08) * 2;
        ctx.fillStyle = 'rgba(210,240,255,' + (0.5 * Math.min(1, (H - ph) / 40) * Math.min(1, ph / 20)) + ')'; ctx.fillRect(x, y, 0.7, 9);
      }
      rr(ctx, d.x + 1, d.bot - 3, d.w - 2, 3.4, 1); body(ctx, '#64788c', d.bot - 3, d.bot + 0.4, { lw: 0.5 }); ctx.strokeStyle = '#1c2630'; ctx.lineWidth = 0.8; ctx.beginPath(); for (let x = d.x + 5; x < d.x + d.w - 3; x += 4) { ctx.moveTo(x, d.bot - 2.4); ctx.lineTo(x, d.bot - 0.6); } ctx.stroke();
    }
    // 振り子の鉄球: 鎖と、とげのある鉄球。いちばん下を通るときに少し光る
    for (const q of s.pends || []) {
      const n = Math.max(3, Math.round(q.len / 5.4)), an = Math.atan2(q.by - q.ay, q.bx - q.ax);
      for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, x = q.ax + (q.bx - q.ax) * k, y = q.ay + (q.by - q.ay) * k; oval(ctx, x, y, 3, i % 2 ? 0.7 : 1.7, an); stroke(ctx, '#17141d', 1.6); oval(ctx, x, y, 3, i % 2 ? 0.7 : 1.7, an); stroke(ctx, i % 2 ? '#7c7886' : '#a8a4b2', 0.8); }
      rr(ctx, q.ax - 5, q.ay - 2, 10, 4, 1.2); body(ctx, '#5c5866', q.ay - 2, q.ay + 2);
      const X = q.bx, Y = q.by, low = Math.max(0, 1 - Math.abs(q.ang) / 0.35); if (low > 0) glow(ctx, X, Y, 24, theme.glow, 0.4 * low);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + q.ang; poly(ctx, [X + Math.cos(a - 0.24) * 6, Y + Math.sin(a - 0.24) * 6, X + Math.cos(a) * 10.4, Y + Math.sin(a) * 10.4, X + Math.cos(a + 0.24) * 6, Y + Math.sin(a + 0.24) * 6]); ctx.fillStyle = Math.sin(a) < 0 ? '#d4d0de' : '#7e7a8a'; ctx.fill(); stroke(ctx, '#17141d', 0.45); }
      ball(ctx, X, Y, 7.4, '#65606e', { hi: 0.75, lo: 0.6 });
    }
    // 明滅する水晶の足場（乗れるあいだは光り、消える前はまたたき、消えているあいだは淡い輪郭だけ）
    if (s.blink) for (let ty = Math.max(0, Math.floor(cam.y / T)); ty <= Math.min(s.h - 1, Math.floor((cam.y + VH) / T)); ty++) for (let tx = Math.max(0, Math.floor(cam.x / T)); tx <= Math.min(s.w - 1, Math.floor((cam.x + VW) / T)); tx++) {
      const i = ty * s.w + tx; if (s.blink[i] < 0) continue;
      const ph = (s.f + s.blink[i]) % BLINK_P, X = tx * T, Y = ty * T;
      if (ph >= BLINK_ON) { const k = (ph - BLINK_ON) / (BLINK_P - BLINK_ON); ctx.fillStyle = 'rgba(160,230,255,' + (0.1 + k * 0.18).toFixed(3) + ')'; ctx.fillRect(X + 1, Y, T - 2, 1); ctx.fillRect(X + 1, Y + 4, T - 2, 1); continue; }
      const warn = ph >= BLINK_WARN && ((ph >> 2) & 1), a = warn ? 0.45 : 1;
      ctx.globalAlpha = a; glow(ctx, X + 8, Y + 3, 17, '#7fd8ff', warn ? 0.15 : 0.4, 11);
      rr(ctx, X + 0.2, Y, T - 0.4, 5.6, 1.4); const bg2 = ctx.createLinearGradient(0, Y, 0, Y + 5.6); bg2.addColorStop(0, '#f2fdff'); bg2.addColorStop(0.3, '#93e2ff'); bg2.addColorStop(1, '#2a74a4'); ctx.fillStyle = bg2; ctx.fill(); stroke(ctx, '#174a70', 0.5);
      poly(ctx, [X + 3, Y + 0.6, X + 6.4, Y + 0.6, X + 4, Y + 4.8, X + 2, Y + 4.8]); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill(); poly(ctx, [X + 3.4, Y + 5.4, X + 6, Y + 5.4, X + 4.7, Y + 9]); ctx.fillStyle = 'rgba(120,210,250,0.8)'; ctx.fill(); poly(ctx, [X + 9.4, Y + 5.4, X + 12, Y + 5.4, X + 10.7, Y + 7.6]); ctx.fill(); ctx.globalAlpha = 1;
    }
    // トロッコの線路（まくら木・レール・車止め）と車体
    for (const c of s.carts || []) {
      const Y = Math.round(c.y + c.h), xa = Math.round(c.a) - 4, xb = Math.round(c.b + c.w) + 4;
      if (xb < ox || xa > ox + VW) continue;
      for (let x = xa + 1; x < xb - 4; x += 8) { if (x < ox - 8 || x > ox + VW) continue; rr(ctx, x, Y - 0.2, 5, 2.8, 0.5); body(ctx, '#6a4a30', Y, Y + 2.8, { lw: 0.4 }); }
      ctx.fillStyle = '#23242e'; ctx.fillRect(xa, Y - 1.5, xb - xa, 1.8); ctx.fillStyle = '#a4a8b8'; ctx.fillRect(xa, Y - 1.4, xb - xa, 0.7);
      for (const x of [xa - 1, xb - 2]) { rr(ctx, x, Y - 10, 3.4, 10, 0.6); body(ctx, '#7a5030', Y - 10, Y, { lw: 0.5 }); rr(ctx, x - 0.6, Y - 10.6, 4.6, 2.6, 0.7); body(ctx, '#e0a840', Y - 10.6, Y - 8, { lw: 0.5 }); }
      const run = c.st === 'run', jig = run ? Math.sin(frame * 1.7) * 0.45 : 0, X = snap(c.x), y = c.y + jig; shadow(ctx, X + c.w / 2, Y, c.w * 0.56, 2, 0.4);
      poly(ctx, [X - 0.6, y, X + c.w + 0.6, y, X + c.w - 3.4, y + 10, X + 3.4, y + 10]); body(ctx, '#565c74', y, y + 10, { hi: 0.32, lo: 0.5, lw: 0.8 });
      ctx.strokeStyle = 'rgba(14,14,24,0.5)'; ctx.lineWidth = 0.5; ctx.beginPath(); for (const q of [0.25, 0.5, 0.75]) { ctx.moveTo(X + c.w * q, y + 1.5); ctx.lineTo(X + c.w * (0.5 + (q - 0.5) * 0.82), y + 9.6); } ctx.stroke(); poly(ctx, [X + 0.6, y + 4.6, X + c.w - 0.6, y + 4.6, X + c.w - 1.3, y + 6.6, X + 1.3, y + 6.6]); body(ctx, '#b0703c', y + 4.6, y + 6.6, { lw: 0.35 });
      rr(ctx, X - 1.6, y - 0.9, c.w + 3.2, 2.2, 1); body(ctx, '#a8aec4', y - 0.9, y + 1.3, { hi: 0.5, lw: 0.55 }); for (let i = 3; i < c.w; i += 7) { ctx.fillStyle = '#e4e8f4'; oval(ctx, X + i, y + 2.6, 0.5); ctx.fill(); }
      for (const wx of [X + 8, X + c.w - 8]) { ball(ctx, wx, Y - 3.4, 3.4, '#4a4e60', { hi: 0.4 }); ctx.save(); ctx.translate(wx, Y - 3.4); ctx.rotate(c.x * 0.33); ctx.beginPath(); for (let i = 0; i < 3; i++) { ctx.rotate(1.047); ctx.moveTo(-2.5, 0); ctx.lineTo(2.5, 0); } stroke(ctx, '#b8bccc', 0.55); ctx.restore(); ctx.fillStyle = '#e8d090'; oval(ctx, wx, Y - 3.4, 0.8); ctx.fill(); }
      const right = run ? c.dir > 0 : c.x < (c.a + c.b) / 2, lx = right ? X + c.w - 2 : X - 1;
      glow(ctx, lx + 1.5, y + 3.5, 13, '#ffd070', 0.75); ball(ctx, lx + 1.5, y + 3.5, 1.9, '#fff0b8', { lw: 0.5 });
      if (!run && !c.wait && Math.abs(cx(s.p) - cx(c)) < 90) { const k = Math.floor(frame / 10) % 3; for (let i = 0; i < 3; i++) { ctx.fillStyle = i === k ? '#ffe9a0' : 'rgba(255,220,130,0.3)'; const ax = X + c.w / 2 + (right ? 1 : -1) * (i * 7 - 7); ctx.fillRect(ax, y - 9, 2, 2); ctx.fillRect(ax + (right ? 2 : -2), y - 7, 2, 2); ctx.fillRect(ax, y - 5, 2, 2); } } // 進む向きの矢印
    }
    // 動く足場
    for (const m of s.movers) {
      const X = snap(m.x), Y = snap(m.y);
      if (m.v) for (const x of [X + 5, X + m.w - 5]) for (let i = 0; i < 9; i++) { oval(ctx, x, Y - 3 - i * 4.4, i % 2 ? 0.5 : 1.2, 2.5); ctx.strokeStyle = `rgba(180,170,150,${0.8 - i * 0.08})`; ctx.lineWidth = 0.6; ctx.stroke(); }
      else { ctx.fillStyle = 'rgba(255,214,130,0.16)'; ctx.fillRect(m.x0 - 44 + m.w / 2, m.y0 + 12, 88, 0.7); }
      glow(ctx, X + m.w / 2, Y + 6, m.w * 0.7, '#ffc060', 0.28, 11); rr(ctx, X, Y, m.w, 6.4, 1.6); body(ctx, '#9a6c3c', Y, Y + 6.4, { hi: 0.42, lo: 0.52, lw: 0.7 }); ctx.strokeStyle = 'rgba(50,28,12,0.6)'; ctx.lineWidth = 0.5; ctx.beginPath(); for (let i = 9; i < m.w - 4; i += 9) { ctx.moveTo(X + i, Y + 0.6); ctx.lineTo(X + i, Y + 6); } ctx.stroke();
      for (const x of [X, X + m.w - 4]) { rr(ctx, x, Y - 0.5, 4, 7.4, 0.9); body(ctx, '#8c8498', Y - 0.5, Y + 7, { lw: 0.5 }); glow(ctx, x + 2, Y + 3.2, 6, '#ffc860', 0.8); ctx.fillStyle = '#fff0b0'; oval(ctx, x + 2, Y + 3.2, 0.95); ctx.fill(); }
    }
    // 拾い物
    for (const k of s.picks) drawPick(k);
    // 敵
    for (const e of s.enemies) if (!e.dead) drawEnemy(e, s);
    if (s.boss && (s.arenaT > 40 || s.bossDone)) drawBoss(s.boss, s);
    // 影（いちばん速かった走り）
    if (s.ghost && !s.bossDone) {
      const gi = Math.floor(s.timeF / 4) * 3, pts = s.ghost.pts;
      if (gi + 2 < pts.length) {
        const gx = pts[gi], gy = pts[gi + 1], gf = pts[gi + 2];
        ctx.globalAlpha = 0.38; drawPlayerBody({ x: gx, y: gy, face: gf, ghost: true }, s, true); ctx.globalAlpha = 1;
        if (Math.abs(gx - s.p.x) > 30) { ctx.fillStyle = 'rgba(160,240,255,0.6)'; ctx.font = '7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('影', gx + 5, gy - 4); ctx.textAlign = 'left'; }
      }
    }
    // 残像とプレイヤー
    for (const a of after) { ctx.globalAlpha = a.t / 24; drawPlayerBody({ x: a.x, y: a.y, face: a.face, ghost: true }, s, true); }
    ctx.globalAlpha = 1;
    if (s.p.onGround && !s.p.deadT) shadow(ctx, cx(s.p), s.p.y + s.p.h, 6, 1.6, 0.4);
    drawPlayer(s);
    // 弾
    for (const q of s.projs) drawProj(q, s);
    // 粒（ふつう）
    for (const q of parts) if (!q.add) drawPart(q);
    ctx.restore();
    drawFg(s, ox, oy);

    // 明かり
    drawLight(s, ox, oy);
    // 光る粒（加算）
    ctx.save(); ctx.translate(-ox, -oy); ctx.globalCompositeOperation = 'lighter';
    for (const q of parts) if (q.add) drawPart(q);
    ctx.globalAlpha = 1;
    for (const w of quakes) { // 地を走る波（左右へ広がる光の弧と、地面のひび）
      const k = w.t / 24, d = w.r * (1 - Math.pow(1 - k, 2)), a = 1 - k;
      ctx.fillStyle = rgba(theme.glow, 0.35 * a); ctx.fillRect(w.x - d, w.y - 1, d * 2, 2);
      for (const sx of [-1, 1]) {
        const X = w.x + sx * d;
        ctx.fillStyle = 'rgba(255,240,200,' + (0.85 * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(X, w.y, 4 + 4 * a, 14 * a + 4, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = rgba(theme.glow, 0.5 * a);
        ctx.beginPath(); ctx.ellipse(X - sx * 8, w.y, 5, 9 * a + 3, 0, Math.PI, 0); ctx.fill();
      }
    }
    // 液体・溶岩のにじみ
    ctx.restore();
    drawAmbient(s, ox, oy);
    ctx.drawImage(vig.c, 0, 0, VW, VH);
    // 灯華: 金色の光が画面に満ち、花びらのような光の筋が回る
    if (toukaF > 0) {
      const k = toukaF / 50;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,214,140,${0.45 * k * k})`; ctx.fillRect(0, 0, VW, VH);
      if (toukaAt) { ctx.translate(toukaAt.x - cam.x, toukaAt.y - cam.y); ctx.rotate((50 - toukaF) * 0.02); const R = 60 + (50 - toukaF) * 9;
        for (let i = 0; i < 8; i++) { ctx.rotate(6.28 / 8); ctx.fillStyle = `rgba(255,236,180,${0.28 * k})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(R * 0.5, -R * 0.16, R, 0); ctx.quadraticCurveTo(R * 0.5, R * 0.16, 0, 0); ctx.fill(); } }
      ctx.restore();
      if (toukaF > 8) { const a = Math.min(1, (toukaF - 8) / 12), sc = 1 + Math.max(0, toukaF - 42) * 0.06;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(VW / 2, VH * 0.36); ctx.scale(sc, sc); ctx.font = '600 34px "Hiragino Mincho ProN", "Yu Mincho", serif'; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(40,20,0,0.7)'; ctx.fillText('灯華', 2, 2); ctx.fillStyle = '#fff2c8'; ctx.fillText('灯華', 0, 0); ctx.restore(); }
      toukaF--;
    }
    // ボス退治後の白い光
    if (s.bossDone && s.bossDeadT > 78 && s.bossDeadT < 110) { ctx.fillStyle = `rgba(255,250,235,${(1 - (s.bossDeadT - 78) / 32) * 0.8})`; ctx.fillRect(0, 0, VW, VH); }
    // とどめの一瞬: 光の筋と「鎮めた」
    if (s.bossDone && s.boss) {
      const d = s.bossDeadT, b = s.boss, bx = b.x + b.w / 2 - cam.x, by = b.y + b.h / 2 - cam.y;
      if (d < 40) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(Math.round(bx), Math.round(by)); ctx.rotate(d * 0.015);
        const al = (1 - d / 40) * 0.32;
        for (let i = 0; i < 12; i++) { ctx.rotate(6.28 / 12); ctx.fillStyle = `rgba(255,215,140,${al})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(420, -9); ctx.lineTo(420, 9); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      if (d > 84 && d < 170) {
        const k = Math.min(1, (d - 84) / 10), out = d > 150 ? (d - 150) / 20 : 0;
        ctx.globalAlpha = Math.max(0, 1 - out);
        ctx.fillStyle = 'rgba(8,6,16,0.5)'; ctx.fillRect(0, VH / 2 - 22 * k, VW, 44 * k);
        ctx.font = `600 ${Math.round(28 + (1 - k) * 16)}px "Hiragino Mincho ProN", "Yu Mincho", serif`; ctx.textAlign = 'center';
        ctx.fillStyle = '#000'; ctx.fillText('鎮めた', VW / 2 + 2, VH / 2 + 12);
        ctx.fillStyle = '#ffe0a0'; ctx.fillText('鎮めた', VW / 2, VH / 2 + 10);
        ctx.font = '9px sans-serif'; ctx.fillStyle = '#e8d8b8'; ctx.fillText(b.name || '', VW / 2, VH / 2 - 14);
        ctx.textAlign = 'left'; ctx.globalAlpha = 1;
      }
    }
    // 死亡・トゲからの戻り
    const p = s.p;
    if (p.deadT > 0) { ctx.fillStyle = `rgba(0,0,0,${clamp((90 - p.deadT) / 50, 0, 1) * (p.deadT < 20 ? p.deadT / 20 : 1)})`; ctx.fillRect(0, 0, VW, VH); }
    if (p.hazT > 0) { ctx.fillStyle = `rgba(0,0,0,${p.hazT > 13 ? (26 - p.hazT) / 13 : p.hazT / 13})`; ctx.fillRect(0, 0, VW, VH); }
    if (hud) drawHud(s);
  }

  // 漂う粒: 画面の少し外までを輪にして、カメラより遅く動かす（奥行き）
  const AMB = { moss: { n: 34, col: [170, 230, 120], vy: -0.12, sway: 0.25, size: 1, a: 0.45, par: 0.7 },
    crystal: { n: 40, col: [190, 235, 255], vy: 0.02, sway: 0.08, size: 1, a: 0.6, par: 0.55, twinkle: true },
    forge: { n: 60, col: [255, 150, 60], vy: -0.45, sway: 0.4, size: 1, a: 0.7, par: 0.85 },
    abyss: { n: 30, col: [120, 255, 230], vy: 0.08, sway: 0.15, size: 1, a: 0.35, par: 0.5, twinkle: true },
    dawn: { n: 40, col: [255, 200, 150], vy: -0.18, sway: 0.3, size: 1, a: 0.5, par: 0.65, twinkle: true } };
  let amb = [], ambFor = null;
  function drawAmbient(s, ox, oy) {
    const A = AMB[s.def.theme]; if (!A) return;
    const AW = VW + 60, AH = VH + 60;
    if (ambFor !== s.def.theme) { ambFor = s.def.theme; amb = []; for (let i = 0; i < A.n; i++) amb.push({ x: Math.random() * AW, y: Math.random() * AH, ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 0.8, big: Math.random() < 0.3 }); }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const q of amb) {
      q.y += A.vy * q.sp; q.ph += 0.03 * q.sp; q.x += Math.sin(q.ph) * A.sway * 0.3;
      const sx = (((q.x - ox * A.par) % AW) + AW) % AW - 30, sy = (((q.y - oy * A.par) % AH) + AH) % AH - 30;
      const al = A.a * (A.twinkle ? 0.35 + 0.65 * Math.max(0, Math.sin(q.ph * 2.3)) : 1) * (q.big ? 1 : 0.7);
      glow(ctx, sx, sy, (q.big ? 5 : 2.6) * (A.size + 0.4), A.col, al * 0.8);
    }
    ctx.restore();
  }

  function drawLiquid(s, tx, ty, n, dep) { // 一続きの水面（溶岩）をまとめて描く
    const th = theme, lava = s.def.theme === 'forge', X = tx * T, W2 = n * T, Y = ty * T + 4, B = (ty + dep) * T, c = css(th.liquid), top = th.liquidTop;
    const wy = x => Math.sin(x * 0.13 + frame * 0.06) * 0.9 + Math.sin(x * 0.31 - frame * 0.045) * 0.5;
    ctx.beginPath(); ctx.moveTo(X, B); for (let x = X; x <= X + W2; x += 4) ctx.lineTo(x, Y + wy(x)); ctx.lineTo(X + W2, B); ctx.closePath();
    const gr = ctx.createLinearGradient(0, Y, 0, Math.max(B, Y + 20)); if (lava) { gr.addColorStop(0, '#ffe27a'); gr.addColorStop(0.16, '#ff9a2c'); gr.addColorStop(0.6, '#e2440e'); gr.addColorStop(1, '#8a1c08'); } else { gr.addColorStop(0, lite(c, 0.32)); gr.addColorStop(0.25, c); gr.addColorStop(1, dark(c, 0.62)); }
    ctx.globalAlpha = lava ? 1 : 0.84; ctx.fillStyle = gr; ctx.fill(); ctx.globalAlpha = 1; ctx.save(); ctx.clip();
    if (lava) { for (let i = 0; i < n * 1.6; i++) { const x = X + ((h2(i, tx, 31) * W2 + frame * 0.05 * (1 + h2(i, tx, 32))) % W2), y = Y + 2.5 + h2(i, tx, 33) * (B - Y), q = 3 + h2(i, tx, 34) * 6; oval(ctx, x, y, q, q * 0.28); ctx.fillStyle = 'rgba(110,22,6,0.45)'; ctx.fill(); } for (let i = 0; i < n; i++) { const t2 = (frame * 0.012 + h2(i, tx, 35)) % 1, x = X + h2(i, Math.floor(frame * 0.012 + h2(i, tx, 35)), 36) * W2; if (t2 > 0.6) { oval(ctx, x, Y + 1, (t2 - 0.6) * 7, (t2 - 0.6) * 4.6); ctx.fillStyle = '#fff2a8'; ctx.fill(); } } }
    else for (let i = 0; i < n * 1.4; i++) { const x = X + h2(i, tx, 31) * W2 + Math.sin(frame * 0.02 + i) * 4, y = Y + 4 + h2(i, tx, 33) * (B - Y); ctx.strokeStyle = css(top, 0.2 + 0.12 * Math.sin(frame * 0.04 + i * 2)); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.quadraticCurveTo(x, y - 1.6, x + 5, y); ctx.stroke(); }
    ctx.restore(); ctx.beginPath(); for (let x = X; x <= X + W2; x += 4) ctx[x === X ? 'moveTo' : 'lineTo'](x, Y + wy(x)); stroke(ctx, css(top, 0.95), lava ? 1.2 : 0.8, 'butt'); ctx.beginPath(); for (let x = X; x <= X + W2; x += 4) ctx[x === X ? 'moveTo' : 'lineTo'](x, Y + 1.8 + wy(x + 9)); stroke(ctx, css(top, 0.32), 0.7, 'butt');
    if (lava) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g3 = ctx.createLinearGradient(0, Y - 30, 0, Y); g3.addColorStop(0, 'rgba(255,110,30,0)'); g3.addColorStop(1, 'rgba(255,130,40,0.34)'); ctx.fillStyle = g3; ctx.fillRect(X, Y - 30, W2, 30); ctx.restore(); }
  }
  function drawDynTiles(s, ox, oy) {
    const x0 = Math.max(0, Math.floor(ox / T) - 1), x1 = Math.min(s.w - 1, Math.ceil((ox + VW) / T)), y0 = Math.max(0, Math.floor(oy / T)), y1 = Math.min(s.h - 1, Math.ceil((oy + VH) / T));
    const th = theme, liqTop = (x, y) => tileAt(s, x, y) === TL.LIQUID && tileAt(s, x, y - 1) !== TL.LIQUID;
    for (let ty = 0; ty < s.h; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (!liqTop(tx, ty) || (tx > x0 && liqTop(tx - 1, ty))) continue; let n = 1; while (tx + n <= x1 + 1 && liqTop(tx + n, ty)) n++; let d = 1; while (ty + d < s.h && tileAt(s, tx, ty + d) === TL.LIQUID) d++; drawLiquid(s, tx, ty, n, d);
    }
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const idx = ty * s.w + tx, t = s.tiles[idx], X = tx * T, Y = ty * T;
      if (t === TL.CRUMBLE) {
        if (s.broken[idx] > 0) continue; const cr = s.crumbling[idx] > 0, sh = cr ? Math.sin(frame * 1.6) * 0.8 : 0;
        ctx.save(); ctx.translate(sh, 0); poly(ctx, [X + 0.2, Y, X + 15.8, Y, X + 15, Y + 7, X + 12, Y + 12.4, X + 7.6, Y + 10.6, X + 4, Y + 13.2, X + 1, Y + 8]); body(ctx, mix(th.spot, '#b8a898', 0.3), Y, Y + 13, { hi: 0.4, lo: 0.5, lw: 0.7 }); ctx.beginPath(); ctx.moveTo(X + 5, Y + 1); ctx.lineTo(X + 6.4, Y + 5); ctx.lineTo(X + 4.6, Y + 9); ctx.moveTo(X + 11, Y + 1); ctx.lineTo(X + 9.8, Y + 4.4); ctx.lineTo(X + 12, Y + 8); ctx.moveTo(X + 6.4, Y + 5); ctx.lineTo(X + 9.8, Y + 4.4); stroke(ctx, cr ? '#ffcf80' : dark(th.spot, 0.6), 0.7); ctx.beginPath(); ctx.moveTo(X + 0.4, Y + 0.5); ctx.lineTo(X + 15.6, Y + 0.5); stroke(ctx, css(th.top2), 1.1); ctx.restore();
      } else if (t === TL.BREAK) {
        const c = mix(th.rock, '#a89c90', 0.42); rr(ctx, X + 0.1, Y + 0.1, 15.8, 15.8, 1.6); body(ctx, c, Y, Y + 16, { hi: 0.3, lo: 0.45, lw: 0.8 }); poly(ctx, [X + 1.4, Y + 1.4, X + 7, Y + 1.2, X + 5.6, Y + 6.8, X + 1.4, Y + 8]); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill(); poly(ctx, [X + 9, Y + 9, X + 14.6, Y + 7, X + 14.6, Y + 14.6, X + 8, Y + 14.6]); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(X + 7.4, Y); ctx.lineTo(X + 6, Y + 6.6); ctx.lineTo(X + 9, Y + 9); ctx.lineTo(X + 7.6, Y + 16); ctx.moveTo(X + 6, Y + 6.6); ctx.lineTo(X, Y + 8.4); ctx.moveTo(X + 9, Y + 9); ctx.lineTo(X + 16, Y + 6.6); stroke(ctx, dark(c, 0.72), 0.9);
      } else if (t === TL.SPRING) {
        shadow(ctx, X + 8, Y + 16, 9, 2, 0.4); rr(ctx, X + 0.6, Y + 11.4, 14.8, 4.8, 1.2); body(ctx, '#6c5668', Y + 11, Y + 16, { lw: 0.6 }); ctx.beginPath(); for (let i = 0; i <= 6; i++) ctx[i ? 'lineTo' : 'moveTo'](X + (i % 2 ? 12.4 : 3.6), Y + 11.6 - i * 1.2); stroke(ctx, '#23222c', 1.7); ctx.beginPath(); for (let i = 0; i <= 6; i++) ctx[i ? 'lineTo' : 'moveTo'](X + (i % 2 ? 12.4 : 3.6), Y + 11.6 - i * 1.2); stroke(ctx, '#dce0ea', 0.9); glow(ctx, X + 8, Y + 3, 13, th.glow, 0.5); rr(ctx, X - 0.4, Y + 1.4, 16.8, 3.6, 1.7); body(ctx, th.glow, Y + 1.4, Y + 5, { hi: 0.55, lo: 0.3, lw: 0.6 });
      } else if (t === TL.GATE && s.arena) {
        for (let i = 0; i < 3; i++) { const x = X + 2.8 + i * 5.2; const gr = ctx.createLinearGradient(x - 1.6, 0, x + 1.6, 0); gr.addColorStop(0, '#c4cade'); gr.addColorStop(0.4, '#767e98'); gr.addColorStop(1, '#262a3a'); ctx.fillStyle = gr; ctx.fillRect(x - 1.6, Y, 3.2, T); } ctx.fillStyle = '#30344a'; ctx.fillRect(X, Y + 6, T, 2.6); ctx.fillStyle = '#a8aec6'; ctx.fillRect(X, Y + 6, T, 0.7); for (let i = 0; i < 3; i++) { ctx.fillStyle = '#e0d0a0'; oval(ctx, X + 2.8 + i * 5.2, Y + 7.4, 0.8); ctx.fill(); }
      }
    }
  }
  function drawBeacon(b) { drawBeaconArt(ctx, b, frame); }
  function drawSign(g) { drawSignArt(ctx, g); }
  function drawPick(k) { drawItemArt(ctx, k, frame); }
  function drawWarn(w) {
    const a = 0.3 + 0.4 * (Math.sin(frame * 0.5) * 0.5 + 0.5);
    if (w.kind === 'drop') { const gr = ctx.createLinearGradient(0, w.y, 0, w.y + w.h); gr.addColorStop(0, `rgba(255,214,150,${a * 0.75})`); gr.addColorStop(1, 'rgba(255,214,150,0)'); ctx.fillStyle = gr; ctx.fillRect(w.x, w.y, w.w, w.h); ctx.fillStyle = `rgba(255,232,180,${a})`; ctx.fillRect(w.x, w.y, w.w, 1.6); }
    else if (w.kind === 'floor') { const k = 1 - w.t / w.t0, y = w.y + w.h, hh = 4 + k * 16; const gr = ctx.createLinearGradient(0, y - hh, 0, y); gr.addColorStop(0, 'rgba(255,120,70,0)'); gr.addColorStop(1, `rgba(255,120,70,${a})`); ctx.fillStyle = gr; ctx.fillRect(w.x, y - hh, w.w, hh); ctx.fillStyle = `rgba(255,220,170,${a})`; ctx.fillRect(w.x, y - 1.4, w.w, 1.4); }
    else if (w.kind === 'beam') { const y = w.y + w.h / 2, gr = ctx.createLinearGradient(0, y - 6, 0, y + 6); gr.addColorStop(0, 'rgba(200,150,255,0)'); gr.addColorStop(0.5, `rgba(230,190,255,${a})`); gr.addColorStop(1, 'rgba(200,150,255,0)'); ctx.fillStyle = gr; ctx.fillRect(w.x, y - 6, w.w, 12); }
  }

  // ---------- プレイヤー ----------
  function drawPlayer(s) {
    { const cos = s.costume, p = s.p; if (cos && cos.trail && !p.deadT && (Math.abs(p.vx) > 0.6 || p.dashT > 0 || !p.onGround) && frame % (p.dashT > 0 ? 1 : 3) === 0) P({ x: p.x + Math.random() * p.w, y: p.y + 4 + Math.random() * (p.h - 4), vx: -p.vx * 0.15, vy: -0.25 - Math.random() * 0.3, life: 22 + Math.random() * 10, color: cos.trail, size: Math.random() < 0.3 ? 2 : 1, add: true }); }
    const p = s.p;
    if (p.deadT > 0 && p.deadT < 70) return;
    if (p.hazT > 0 && p.hazT < 14) return;
    if (p.inv > 0 && !(p.mover && p.mover.cart) && Math.floor(p.inv / 3) % 2 === 0 && !p.deadT) return;
    if (p.gliding) { // 灯の羽衣: 背中に光の羽が広がり、ゆっくり羽ばたく
      const X = cx(p), Y = p.y + 6, fl = Math.sin(frame * 0.25) * 2;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(ctx, X, Y, 26, theme.glow, 0.45);
      for (const sx of [-1, 1]) for (const [len, al] of [[21, 0.3], [16, 0.35], [10, 0.5]]) { ctx.fillStyle = rgba(theme.glow, al); ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + sx * len * 0.6, Y - 9 + fl, X + sx * len, Y - 3 + fl); ctx.quadraticCurveTo(X + sx * len * 0.7, Y + 3 + fl * 0.5, X, Y + 3); ctx.fill(); }
      ctx.restore();
    }
    drawPlayerBody(p, s, false);
    // 斬撃
    const hb = attackBox(p);
    // 溜めている間: 灯が体に集まり、溜まると脈打つ
    if (p.chg > 8 && !p.deadT) {
      const full = p.chg >= CHG_FULL, X = cx(p), Y = cy(p);
      if (!full && frame % 3 === 0) { const a = Math.random() * 6.28, r = 18 + Math.random() * 6; P({ x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r, vx: -Math.cos(a) * 1.2, vy: -Math.sin(a) * 1.2, life: 14, color: '#fff4c8', size: 1.5, add: true }); }
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const k = full ? 0.55 + 0.25 * Math.sin(frame * 0.4) : p.chg / CHG_FULL * 0.35;
      glow(ctx, X, Y, full ? 30 : 21, theme.glow, k);
      if (full) { ctx.strokeStyle = `rgba(255,244,200,${k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X, Y, 13 + Math.sin(frame * 0.4) * 2, 0, 6.28); ctx.stroke(); }
      ctx.restore();
    }
    if (p.atkDir === 'spin' && p.atkT > 0) {
      // 一周する斬り: 回る光の輪と、その残り
      const k = 1 - p.atkT / SPIN_T, X = cx(p), Y = cy(p) - 1, a0 = -p.face * k * 7.5;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.translate(X, Y); ctx.scale(1, 0.7); for (let j = 0; j < 3; j++) { const a1 = a0 - j * 0.5; crescent(ctx, 0, 0, 29 - j * 3, a1, a1 + 4.4 * p.face, 11 - j * 2, (0.9 - j * 0.25) * (1 - k * 0.6), j ? theme.glow : '#fffbe6'); }
      ctx.restore();
    } else if (p.atkT > 2) {
      const k = (14 - p.atkT) / 12;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const X = cx(p), Y = cy(p) - 1, sw = 0.35 + 0.65 * Math.min(1, k * 2.2), al = 1 - k * 0.75, d = p.face;
      const arc = (x, y, r, a0, a1, w) => { const e = a0 + (a1 - a0) * sw; crescent(ctx, x, y, r + 2.4, a0, e, w + 3, al * 0.45, theme.glow); crescent(ctx, x, y, r, a0, e, w, al * 0.95, '#fffdf0'); const tx = x + Math.cos(e) * (r - 2), ty = y + Math.sin(e) * (r - 2); glow(ctx, tx, ty, 9, '#fff4c8', al); };
      if (p.atkDir === 's') arc(X + d * 3, Y, 21, d > 0 ? -1.75 : Math.PI + 1.75, d > 0 ? 1.25 : Math.PI - 1.25, 8);
      else if (p.atkDir === 'u') arc(X, Y - 1, 20, Math.PI + 0.05, Math.PI * 2 - 0.05, 8);
      else arc(X, Y + 3, 20, 0.1, Math.PI - 0.1, 8);
      ctx.restore();
    }
    void hb;
  }
  function drawPlayerBody(p, s, ghost) { drawHero(ctx, p, s, frame, ghost); }
  function drawEnemy(e, s) { drawFoe(ctx, e, s, frame, theme); }
  // ---------- ボス ----------
  function drawBoss(b, s) {
    if (b.dead && s.bossDeadT > 80) return;
    const appear = clamp((s.arenaT - 40) / 30, 0, 1);
    ctx.save(); ctx.globalAlpha = appear * (b.alpha === undefined ? 1 : b.alpha);
    if (b.dead) { ctx.globalAlpha = 1; ctx.translate((Math.random() - 0.5) * 3, 0); }
    drawBossArt(ctx, b, s, frame, theme);
    ctx.restore();
  }

  // ---------- 弾 ----------
  function drawProj(q) { drawShot(ctx, q, frame); }
  function drawPart(q) {
    const a = q.fade ? 1 - q.t / q.life : 1;
    if (q.ring) {
      const R0 = q.size + q.t * 1.6; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(q.x, q.y, R0, 0, 6.2832); ctx.strokeStyle = q.color; ctx.lineWidth = 0.6 + 2.6 * a * a; ctx.stroke(); ctx.globalAlpha = a * 0.3; ctx.lineWidth = 2 + 5 * a; ctx.stroke(); ctx.globalAlpha = 1; return;
    }
    const k = q.twinkle ? a * (0.4 + 0.6 * Math.abs(Math.sin(q.t * 0.15))) : a, z = q.size;
    if (q.add) { glow(ctx, q.x, q.y, z * 2.6 + 1, q.color, k); ctx.globalAlpha = k; ctx.fillStyle = '#fffdf2'; oval(ctx, q.x, q.y, z * 0.32); ctx.fill(); }
    else if (z >= 3) { ctx.globalAlpha = Math.min(1, k * 1.6); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.t * 0.16 * (q.vx < 0 ? -1 : 1)); poly(ctx, [-z * 0.6, -z * 0.3, z * 0.1, -z * 0.65, z * 0.6, -z * 0.1, z * 0.3, z * 0.55, -z * 0.4, z * 0.45]); body(ctx, q.color, -z * 0.6, z * 0.6, { lw: 0.4 }); ctx.restore(); }
    else if (q.vy > -0.9 && q.color[0] === 'r') puff(ctx, q.x, q.y, z * 1.5 + q.t * 0.1, q.color, k * 0.8, (q.life | 0) % 3);
    else { ctx.globalAlpha = k; ctx.fillStyle = q.color; oval(ctx, q.x, q.y, z * 0.55 * (0.4 + 0.6 * a)); ctx.fill(); }
    ctx.globalAlpha = 1;
  }

  // ---------- 明かり ----------
  const DARKC = { moss: '#060d12', crystal: '#050a22', forge: '#160507', dawn: '#170c24', abyss: '#05031a' };
  function drawLight(s, ox, oy) {
    const dk = clamp(s.def.dark * 0.56 + (s.darkBoost || 0) - (s.def.theme === 'dawn' ? dawnK(s) * 0.2 : 0), 0, 0.95);
    if (dk <= 0.01) return;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, VW, VH);
    lctx.fillStyle = css(DARKC[s.def.theme] || '#04030a', dk); lctx.fillRect(0, 0, VW, VH);
    lctx.globalCompositeOperation = 'destination-out';
    const L = (x, y, r, a = 1) => {
      x -= ox; y -= oy;
      if (x < -r || y < -r || x > VW + r || y > VH + r) return;
      glow(lctx, x, y, r * 1.16, '#000', a); glow(lctx, x, y, r * 0.86, '#000', a * 0.7);
    };
    const p = s.p;
    const flick = 1 + Math.sin(frame * 0.13) * 0.03 + Math.sin(frame * 0.37) * 0.02;
    if (!(p.deadT > 0 && p.deadT < 70)) L(cx(p), cy(p) - 2, (s.def.dark > 0.6 ? 96 : 120) * flick, 1);
    for (const c of s.carts || []) L(c.x + ((c.st === 'run' ? c.dir > 0 : c.x < (c.a + c.b) / 2) ? c.w + 4 : -4), c.y + 4, c.st === 'run' ? 62 : 34, 0.8);
    for (const b of s.beacons) L(cx(b), b.y + 4, b.lit ? 90 * flick : 26, b.lit ? 1 : 0.4);
    for (const e of s.enemies) {
      if (e.dead) continue;
      if (e.type === 'wisp') L(cx(e), cy(e), 48, 0.9);
      if (e.type === 'hotaru') L(cx(e), cy(e), 40, 0.8);
      else if (e.type === 'jet' && e.phase === 2) L(cx(e), e.y + e.h - 20, 60, 0.9);
      else if (e.type === 'knight') L(cx(e), e.y + 2, 14, 0.5);
    }
    for (const q of s.projs) {
      if (q.kind === 'light') L(q.x + q.w / 2, q.y + q.h / 2, 60, 1);
      else if (q.kind === 'fire' || q.kind === 'pillar') L(q.x + q.w / 2, q.y + q.h / 2, 40, 0.8);
      else if (q.kind === 'orb' || q.kind === 'beam') L(q.x + q.w / 2, q.y + q.h / 2, 30, 0.7);
      else L(q.x + q.w / 2, q.y + q.h / 2, 16, 0.4);
    }
    for (const k of s.picks) if (k.kind === 'shard' || k.kind === 'relic') L(cx(k), cy(k), 20, 0.5);
    for (const f of flashL) { const k = f.t / 60; L(f.x, f.y, 40 + 80 * k, Math.min(1, 1.4 * k)); }
    if (s.boss && !s.boss.dead && s.arenaT > 40) {
      const b = s.boss;
      if (b.type === 'golem') L(cx(b), b.y + 19, 70, 0.8);
      else if (b.type === 'moth') L(cx(b), cy(b), 60, 0.6);
      else if (b.type === 'eater') L(cx(b), cy(b), 72, 0.75 * (b.alpha || 0));
      else if (b.type === 'shade') L(cx(b), cy(b), 46, 0.5);
      else L(cx(b), cy(b), 50, 0.5);
    }
    // 液体（溶岩・水晶の光）
    const x0 = Math.floor(ox / T), x1 = Math.ceil((ox + VW) / T), y0 = Math.floor(oy / T), y1 = Math.ceil((oy + VH) / T);
    const liq = s.def.theme === 'forge' ? 0.9 : 0.35;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx += 2) {
      if (tileAt(s, tx, ty) === TL.LIQUID && tileAt(s, tx, ty - 1) !== TL.LIQUID) L(tx * T + 8, ty * T + 4, s.def.theme === 'forge' ? 48 : 26, liq);
    }
    ctx.drawImage(light, 0, 0, VW, VH);
    // 色つきの光（加算）
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const G = (x, y, r, c, a) => { x -= ox; y -= oy; if (x < -r || y < -r || x > VW + r || y > VH + r) return; glow(ctx, x, y, r * 1.5, c, a); };
    if (!(p.deadT > 0)) G(cx(p) - p.face * 6, p.y + 6, 74, [255, 196, 116], 0.34);
    for (const f of flashL) G(f.x, f.y, 70, [255, 220, 110], 0.4 * f.t / 60);
    for (let i = flashL.length - 1; i >= 0; i--) if (--flashL[i].t <= 0) flashL.splice(i, 1);
    for (const b of s.beacons) if (b.lit) G(cx(b), b.y + 4, 40, [255, 190, 90], 0.25);
    for (const q of s.projs) if (q.kind === 'light') G(q.x + q.w / 2, q.y + q.h / 2, 26, [255, 210, 120], 0.4); else if (q.kind === 'fire' || q.kind === 'pillar') G(q.x + q.w / 2, q.y + q.h / 2, 24, [255, 120, 40], 0.35);
    if (s.def.theme === 'forge') for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx += 3) if (tileAt(s, tx, ty) === TL.LIQUID && tileAt(s, tx, ty - 1) !== TL.LIQUID) G(tx * T + 8, ty * T, 40, [255, 100, 30], 0.18);
    ctx.restore();
  }

  // ---------- 画面上の表示（体力・ゲージ） ----------
  function drawFg(s, ox, oy) {
    if (fgFor !== s.def.theme) { fg = makeFront(s.def.theme); fgFor = s.def.theme; }
    const off = -((ox * 1.35) % 1200), yo = -(oy - (s.h * T - VH)) * 0.15 - 10;
    for (let x = off; x < VW; x += 1200) ctx.drawImage(fg.c, x, yo, 1200, VH + 20);
  }
  const MIN = '"Hiragino Mincho ProN", "Yu Mincho", serif';
  const label = (txt, x, y, font, c, al = 'left') => { ctx.font = font; ctx.textAlign = al; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(10,6,14,0.85)'; ctx.lineWidth = 2.6; ctx.strokeText(txt, x, y); ctx.fillStyle = c; ctx.fillText(txt, x, y); ctx.textAlign = 'left'; };
  let bossK = 1;
  function drawHud(s) {
    const p = s.p;
    // 連撃
    if (s.chain >= 3) {
      const k = Math.min(1, s.chainT / 150), sc = 1 + chainPop / 60;
      ctx.save(); ctx.translate(VW - 46, 48); ctx.scale(sc, sc); label(String(s.chain), -2, 0, `600 24px ${MIN}`, s.chain >= 10 ? '#ffb45a' : '#ffe6a8', 'right'); label('連撃', 1, 0, `600 10px ${MIN}`, '#fff4d8'); ctx.restore();
      rr(ctx, VW - 84, 53, 62, 2.6, 1.3); ctx.fillStyle = 'rgba(8,5,12,0.6)'; ctx.fill(); rr(ctx, VW - 83.6, 53.4, Math.max(2, 61.2 * k), 1.8, 0.9); ctx.fillStyle = '#ffc860'; ctx.fill();
    }
    if (chainPop > 0) chainPop--;
    for (let i = banners.length - 1; i >= 0; i--) {
      const b = banners[i]; b.t++;
      if (b.t > 70) { banners.splice(i, 1); continue; }
      const a = b.t < 8 ? b.t / 8 : b.t > 50 ? (70 - b.t) / 20 : 1;
      ctx.globalAlpha = a; label(b.text, VW / 2, 78 - b.t * 0.2, `600 ${b.small ? 13 : 22}px ${MIN}`, '#fff0bc', 'center');
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < p.maxHp; i++) drawFlame(11 + i * 14, 18, i < p.hp);
    // ゲージ
    const mx = 7, my = 25, full = p.meter >= 99, wv = Math.sin(frame * 0.2);
    rr(ctx, mx - 1, my - 1, 74, 7, 3.4); ctx.fillStyle = 'rgba(10,7,16,0.72)'; ctx.fill(); stroke(ctx, 'rgba(214,176,110,0.75)', 0.6);
    if (p.meter > 0) { const w = Math.max(4, 72 * p.meter / 99); rr(ctx, mx, my, w, 5, 2.4); const gr = ctx.createLinearGradient(0, my, 0, my + 5); const c = full ? '#ffd070' : p.meter >= 33 ? '#ffb84a' : '#a07c44'; gr.addColorStop(0, lite(c, 0.6)); gr.addColorStop(0.4, c); gr.addColorStop(1, dark(c, 0.35)); ctx.fillStyle = gr; ctx.fill(); }
    ctx.fillStyle = 'rgba(10,7,16,0.75)'; ctx.fillRect(mx + 23.7, my, 0.7, 5); ctx.fillRect(mx + 47.7, my, 0.7, 5);
    if (full) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, mx + 36, my + 2.5, 50, '#ffc050', 0.4 + 0.2 * wv, 11); ctx.restore(); label('↓＋灯弾　灯華', mx + 78, my + 5.4, `600 8px ${MIN}`, '#ffe8b0'); }
    // 道のり: 上のまん中に、入口からボスの門までの細い帯。灯台（灯した=金）と、いまいる所の小さな火
    if (s.L && s.L.gateX != null && !s.arena) {
      const x0s = s.L.start.x * T, x1s = s.L.gateX * T, span = x1s - x0s;
      if (span > 400) {
        const W2 = 150, bx = Math.round((VW - W2) / 2), by = 11, k = v => bx + Math.round(clamp((v - x0s) / span, 0, 1) * W2);
        rr(ctx, bx - 5, by - 2, W2 + 10, 4, 2); ctx.fillStyle = 'rgba(10,7,16,0.6)'; ctx.fill(); stroke(ctx, 'rgba(214,176,110,0.45)', 0.45);
        rr(ctx, bx - 4, by - 0.8, k(cx(s.p)) - bx + 4, 1.6, 0.8); ctx.fillStyle = 'rgba(255,196,96,0.85)'; ctx.fill();
        for (const bc of s.beacons) { const X = k(cx(bc)); if (bc.lit) glow(ctx, X, by, 7, '#ffc050', 0.7); oval(ctx, X, by, 2.1); ctx.fillStyle = bc.lit ? '#ffd880' : '#4c4654'; ctx.fill(); stroke(ctx, '#140e18', 0.5); }
        const gx = bx + W2; ctx.beginPath(); ctx.moveTo(gx - 3, by + 3); ctx.lineTo(gx - 3, by - 1); ctx.quadraticCurveTo(gx, by - 6, gx + 3, by - 1); ctx.lineTo(gx + 3, by + 3); ctx.closePath(); body(ctx, '#c84838', by - 5, by + 3, { lw: 0.6 });
        const px = k(cx(s.p)); glow(ctx, px, by - 1, 8, '#ffb040', 0.8); flame(ctx, px, by + 2.4, 5, 8, frame);
      }
    }
    // ボスの体力
    const b = s.boss;
    if (b && !b.dead && s.arenaT > 70) {
      const w = 230, x = (VW - w) / 2, y = VH - 15, k = b.hp / b.maxHp, hot = k <= 0.5, c = hot ? '#e8543a' : '#d8a63c'; bossK += (k - bossK) * 0.06; if (bossK < k) bossK = k;
      rr(ctx, x - 2, y - 2, w + 4, 9, 3); ctx.fillStyle = 'rgba(10,6,14,0.8)'; ctx.fill(); stroke(ctx, 'rgba(222,184,116,0.85)', 0.7); rr(ctx, x, y, Math.max(3, w * bossK), 5, 1.8); ctx.fillStyle = 'rgba(255,240,220,0.7)'; ctx.fill(); if (k > 0) { rr(ctx, x, y, Math.max(3, w * k), 5, 1.8); const gr = ctx.createLinearGradient(0, y, 0, y + 5); gr.addColorStop(0, lite(c, 0.5)); gr.addColorStop(0.45, c); gr.addColorStop(1, dark(c, 0.4)); ctx.fillStyle = gr; ctx.fill(); }
      for (const sx of [x - 5, x + w + 5]) { poly(ctx, [sx, y - 3, sx + 4, y + 2.5, sx, y + 8, sx - 4, y + 2.5]); body(ctx, '#c89a50', y - 3, y + 8, { lw: 0.6 }); }
    }
  }
  function drawFlame(X, Y, on) { // 灯ひとつ分の体力: 皿の上の火
    if (on) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, X, Y - 5, 12, '#ff9a30', 0.55); ctx.restore(); flame(ctx, X, Y, 9.4, 13.4 + Math.sin(frame * 0.2 + X) * 0.6, frame + X * 7); } else { ctx.globalAlpha = 0.5; puff(ctx, X, Y - 5, 5, '#8a8494', 0.5, X % 3); ctx.globalAlpha = 1; }
    ctx.beginPath(); ctx.moveTo(X - 5.4, Y - 0.8); ctx.quadraticCurveTo(X, Y + 5, X + 5.4, Y - 0.8); ctx.closePath(); body(ctx, on ? '#b07c40' : '#565060', Y - 1, Y + 3, { hi: 0.5, lw: 0.6 });
  }

  // 札に貼る景色と、衣装の絵
  const pics = {};
  function thumb(name) {
    if (pics[name]) return pics[name];
    const m = mk(300, 66, 2), g = m.g; g.translate(0, -118); drawBackdrop(g, getBackdrop(name), { moss: 260, crystal: 130, forge: 60, abyss: 420, dawn: 40 }[name] || 0, 0, 0, 400, 0.8);
    const gr = g.createLinearGradient(0, 0, 300, 0); gr.addColorStop(0, 'rgba(8,6,14,0.82)'); gr.addColorStop(0.5, 'rgba(8,6,14,0.35)'); gr.addColorStop(1, 'rgba(8,6,14,0)'); g.fillStyle = gr; g.fillRect(0, 118, 300, 66);
    return (pics[name] = m.c.toDataURL ? m.c.toDataURL('image/jpeg', 0.9) : '');
  }
  function heroPic(costume) { const m = mk(22, 22, 4); drawHero(m.g, { x: 7, y: 7, w: 10, h: 14, face: 1, vx: 0, vy: 0, onGround: true }, { costume }, 20, false); return m.c.toDataURL ? m.c.toDataURL() : ''; }

  return { title: t => { ctx.setTransform(SS, 0, 0, SS, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; drawTitle(ctx, t); }, draw, tick, onFx, resetLevel, cam, thumb, heroPic };
}

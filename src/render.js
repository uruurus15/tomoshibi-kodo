// render.js — canvas への描画（ドット絵ふう・手続き描画）
import { T, VW, VH, TL, tileAt, cx, cy, clamp, BLINK_P, BLINK_ON, BLINK_WARN } from './core.js';
import { attackBox, CHG_FULL, SPIN_T } from './sim.js';
import { COSTUMES } from './levels.js';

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
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const flashL = []; // ひとときの明かり（金の蛍をつかまえたとき）
  const light = document.createElement('canvas'); light.width = VW; light.height = VH;
  const lctx = light.getContext('2d');
  let tileLayer = null, tileFor = null, bg = null, bgFor = null;
  const cam = { x: 0, y: 0, init: false };
  const parts = [];
  const after = [];
  const quakes = []; // 地響きの波
  let theme = THEMES.moss;
  let frame = 0, chainPop = 0, fg = null, fgFor = null, toukaF = 0, toukaAt = null;
  const banners = [];

  // ---------- 背景 ----------
  function makeBg(name) {
    const th = THEMES[name];
    const layers = [];
    for (let li = 0; li < 2; li++) {
      const c = document.createElement('canvas'); c.width = 960; c.height = VH;
      const g = c.getContext('2d');
      const col = li === 0 ? th.far : th.mid;
      g.fillStyle = col;
      // 上から垂れる岩
      for (let i = 0; i < 18; i++) {
        const x = hash(i, li, 1) * 960, w = 20 + hash(i, li, 2) * (li ? 60 : 90), h = 30 + hash(i, li, 3) * (li ? 70 : 110);
        g.beginPath(); g.moveTo(x - w / 2, 0); g.lineTo(x + w / 2, 0); g.lineTo(x + w * 0.1, h); g.lineTo(x - w * 0.15, h * 0.7); g.closePath(); g.fill();
      }
      // 下からの岩
      for (let i = 0; i < 16; i++) {
        const x = hash(i, li, 4) * 960, w = 40 + hash(i, li, 5) * (li ? 90 : 140), h = 40 + hash(i, li, 6) * (li ? 80 : 130);
        g.beginPath(); g.moveTo(x - w / 2, VH); g.lineTo(x - w * 0.2, VH - h); g.lineTo(x + w * 0.15, VH - h * 0.85); g.lineTo(x + w / 2, VH); g.closePath(); g.fill();
      }
      // 柱
      if (li === 0) for (let i = 0; i < 4; i++) { const x = hash(i, 9, 7) * 960; g.fillRect(x, 0, 14 + hash(i, 9, 8) * 16, VH); }
      // テーマの飾り
      for (let i = 0; i < 26; i++) {
        const x = hash(i, li, 10) * 960, y = VH * 0.35 + hash(i, li, 11) * VH * 0.6;
        if (name === 'crystal') {
          g.fillStyle = li ? 'rgba(120,210,255,0.35)' : 'rgba(90,160,230,0.25)';
          const h = 8 + hash(i, li, 12) * 22;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y - h); g.lineTo(x + 8, y); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(x + 5, y); g.lineTo(x + 10, y - h * 0.6); g.lineTo(x + 13, y); g.closePath(); g.fill();
        } else if (name === 'forge') {
          g.fillStyle = li ? 'rgba(255,120,40,0.18)' : 'rgba(255,90,30,0.12)';
          g.fillRect(x, y, 2, 30 + hash(i, li, 13) * 60);
        } else if (name === 'moss') {
          g.fillStyle = li ? 'rgba(120,170,90,0.25)' : 'rgba(90,130,80,0.18)';
          g.fillRect(x, 0, 1, 20 + hash(i, li, 14) * 70);
        } else {
          g.fillStyle = li ? 'rgba(80,240,220,0.22)' : 'rgba(150,100,255,0.15)';
          g.fillRect(x, y, 2, 2);
        }
        g.fillStyle = col;
      }
      layers.push(c);
    }
    return layers;
  }

  // ---------- 地形（動かないタイル） ----------
  function makeTiles(s) {
    const c = document.createElement('canvas'); c.width = s.w * T; c.height = s.h * T;
    const g = c.getContext('2d');
    const th = theme;
    const solidLike = (x, y) => { const t = tileAt(s, x, y); return t === TL.SOLID || t === TL.BREAK; };
    for (let ty = 0; ty < s.h; ty++) for (let tx = 0; tx < s.w; tx++) {
      const t = s.L.tiles[ty * s.w + tx];
      const X = tx * T, Y = ty * T;
      if (t === TL.SOLID) {
        g.fillStyle = th.rock; g.fillRect(X, Y, T, T);
        // まだら
        for (let i = 0; i < 3; i++) { const h = hash(tx, ty, i); g.fillStyle = h > 0.5 ? th.spot : th.rock2; g.fillRect(X + Math.floor(hash(tx, ty, i + 5) * 13), Y + Math.floor(hash(tx, ty, i + 9) * 13), 2 + Math.floor(h * 3), 2); }
        const up = solidLike(tx, ty - 1), dn = solidLike(tx, ty + 1), lf = solidLike(tx - 1, ty), rt = solidLike(tx + 1, ty);
        g.fillStyle = th.edge;
        if (!lf) g.fillRect(X, Y, 1, T);
        if (!rt) g.fillRect(X + T - 1, Y, 1, T);
        if (!dn) g.fillRect(X, Y + T - 2, T, 2);
        if (!up) {
          g.fillStyle = th.top; g.fillRect(X, Y, T, 3);
          g.fillStyle = th.top2; g.fillRect(X, Y, T, 1);
          // 飾り（草・水晶・火の粉・光る苔）
          for (let i = 0; i < 3; i++) {
            const h = hash(tx, ty, 20 + i);
            if (h < 0.55) continue;
            const x = X + Math.floor(hash(tx, ty, 30 + i) * 14);
            if (s.def.theme === 'moss') { g.fillStyle = th.top2; g.fillRect(x, Y - 2, 1, 2); g.fillRect(x + 2, Y - 3, 1, 3); }
            else if (s.def.theme === 'crystal') { g.fillStyle = h > 0.8 ? th.top2 : th.top; g.beginPath(); g.moveTo(x, Y); g.lineTo(x + 2, Y - 5 - h * 4); g.lineTo(x + 4, Y); g.fill(); }
            else if (s.def.theme === 'forge') { g.fillStyle = '#ff9a40'; g.fillRect(x, Y + 1, 2, 1); }
            else { g.fillStyle = th.top2; g.fillRect(x, Y - 1, 1, 1); }
          }
        }
      } else if (t === TL.ONEWAY) {
        if (s.blink && s.blink[ty * s.w + tx] >= 0) continue;
        g.fillStyle = th.plank; g.fillRect(X, Y, T, 4);
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(X, Y, T, 1);
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(X, Y + 4, T, 1);
        if (tx % 2 === 0) { g.fillStyle = th.plank; g.fillRect(X + 3, Y + 4, 2, 4); }
      } else if (t === TL.SPIKE) {
        for (let i = 0; i < 3; i++) {
          const x = X + 1 + i * 5;
          g.fillStyle = '#8b8f9e'; g.beginPath(); g.moveTo(x, Y + T); g.lineTo(x + 2.5, Y + 6); g.lineTo(x + 5, Y + T); g.fill();
          g.fillStyle = '#d6d9e4'; g.fillRect(x + 2, Y + 7, 1, 5);
        }
      } else if (t === TL.CSPIKE) {
        for (let i = 0; i < 3; i++) {
          const x = X + 1 + i * 5;
          g.fillStyle = '#8b8f9e'; g.beginPath(); g.moveTo(x, Y); g.lineTo(x + 2.5, Y + 10); g.lineTo(x + 5, Y); g.fill();
        }
      }
    }
    return c;
  }

  function resetLevel(s) {
    theme = THEMES[s.def.theme];
    if (tileFor !== s.L) { tileLayer = makeTiles(s); tileFor = s.L; }
    if (bgFor !== s.def.theme) { bg = makeBg(s.def.theme); bgFor = s.def.theme; }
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
    ctx.lineWidth = 1;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (s.tiles[r * s.w + c] !== TL.SOLID || s.tiles[(r - 1) * s.w + c] !== TL.EMPTY) continue;
      if (hash(c, r, 913) > 0.46) continue;
      const n = 3 + Math.floor(hash(c, r, 914) * 3), y0 = r * T;
      for (let i = 0; i < n; i++) {
        const bx = c * T + 2 + Math.floor(hash(c, r, 920 + i) * 12), h = 3 + Math.floor(hash(c, r, 930 + i) * 4);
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
    let ox = Math.round(cam.x), oy = Math.round(cam.y);
    if (s.shake > 0) { ox += Math.round((Math.random() - 0.5) * s.shake * 0.5); oy += Math.round((Math.random() - 0.5) * s.shake * 0.5); }
    const th = theme;
    // 空
    const gr = ctx.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, th.sky[0]); gr.addColorStop(1, th.sky[1]);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH);
    // 夜明けの帰り道: 進むほど空が白んで、山の向こうから日がのぼる
    if (s.def.theme === 'dawn') {
      const k = dawnK(s);
      const g2 = ctx.createLinearGradient(0, 0, 0, VH);
      g2.addColorStop(0, `rgba(120,150,210,${k * 0.55})`); g2.addColorStop(0.55, `rgba(255,170,120,${k * 0.6})`); g2.addColorStop(1, `rgba(255,220,160,${k * 0.85})`);
      ctx.fillStyle = g2; ctx.fillRect(0, 0, VW, VH);
      const sy = VH * 0.95 - k * VH * 0.55, sx = VW * 0.72;
      const g3 = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
      g3.addColorStop(0, `rgba(255,240,200,${0.25 + k * 0.6})`); g3.addColorStop(0.15, `rgba(255,200,130,${0.2 + k * 0.4})`); g3.addColorStop(1, 'rgba(255,160,100,0)');
      ctx.fillStyle = g3; ctx.fillRect(0, 0, VW, VH);
      ctx.fillStyle = `rgba(255,236,190,${0.35 + k * 0.6})`; ctx.beginPath(); ctx.arc(sx, sy, 18, 0, 6.28); ctx.fill();
      // 光の筋
      if (k > 0.35) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(sx, sy);
        for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.36 + Math.sin(frame * 0.004 + i) * 0.03; ctx.rotate(0); ctx.fillStyle = `rgba(255,210,150,${(k - 0.35) * 0.09})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - 0.05) * 400, Math.sin(a - 0.05) * 400); ctx.lineTo(Math.cos(a + 0.05) * 400, Math.sin(a + 0.05) * 400); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
    }
    // 背景の重なり
    for (let li = 0; li < 2; li++) {
      const f = li ? 0.45 : 0.2, off = -((ox * f) % 960), yo = -Math.round((oy - (s.h * T - VH)) * f * 0.5);
      ctx.drawImage(bg[li], Math.floor(off), yo); ctx.drawImage(bg[li], Math.floor(off) + 960, yo);
      if (off + 1920 < VW) ctx.drawImage(bg[li], Math.floor(off) + 1920, yo);
    }
    ctx.save(); ctx.translate(-ox, -oy);
    // 地形
    ctx.drawImage(tileLayer, ox, oy, VW, VH, ox, oy, VW, VH);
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
        ctx.fillStyle = 'rgba(210,240,255,' + (0.5 * Math.min(1, (H - ph) / 40) * Math.min(1, ph / 20)) + ')'; ctx.fillRect(Math.round(x), Math.round(y), 1, 6);
      }
      ctx.fillStyle = 'rgba(200,235,255,0.35)'; ctx.fillRect(d.x + 2, d.bot - 2, d.w - 4, 2); // 吹き出し口
      ctx.fillStyle = '#5a6a7a'; ctx.fillRect(d.x + 1, d.bot - 3, 3, 3); ctx.fillRect(d.x + d.w - 4, d.bot - 3, 3, 3);
    }
    // 振り子の鉄球: 鎖と、とげのある鉄球。いちばん下を通るときに少し光る
    for (const q of s.pends || []) {
      ctx.strokeStyle = '#4a4650'; ctx.lineWidth = 1;
      const n = Math.max(3, Math.round(q.len / 6));
      for (let i = 1; i < n; i++) { const k = i / n; const x = q.ax + (q.bx - q.ax) * k, y = q.ay + (q.by - q.ay) * k; ctx.fillStyle = i % 2 ? '#6a6670' : '#504c56'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 3); }
      ctx.fillStyle = '#3a3640'; ctx.fillRect(q.ax - 3, q.ay - 1, 6, 3); // 留め金
      const X = q.bx, Y = q.by, low = Math.max(0, 1 - Math.abs(q.ang) / 0.35);
      if (low > 0) { ctx.fillStyle = rgba(theme.glow, 0.16 * low); ctx.beginPath(); ctx.arc(X, Y, 13, 0, 6.28); ctx.fill(); }
      ctx.fillStyle = '#9a96a2'; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + q.ang; ctx.beginPath(); ctx.moveTo(X + Math.cos(a - 0.25) * 6, Y + Math.sin(a - 0.25) * 6); ctx.lineTo(X + Math.cos(a) * 10, Y + Math.sin(a) * 10); ctx.lineTo(X + Math.cos(a + 0.25) * 6, Y + Math.sin(a + 0.25) * 6); ctx.fill(); }
      ctx.fillStyle = '#55515c'; ctx.beginPath(); ctx.arc(X, Y, 7, 0, 6.28); ctx.fill();
      ctx.fillStyle = '#7a7682'; ctx.beginPath(); ctx.arc(X - 1.5, Y - 1.5, 4.5, 0, 6.28); ctx.fill();
      ctx.fillStyle = '#c8c4d0'; ctx.fillRect(Math.round(X) - 3, Math.round(Y) - 4, 2, 2);
    }
    // 明滅する水晶の足場（乗れるあいだは光り、消える前はまたたき、消えているあいだは淡い輪郭だけ）
    if (s.blink) for (let ty = Math.max(0, Math.floor(cam.y / T)); ty <= Math.min(s.h - 1, Math.floor((cam.y + VH) / T)); ty++) for (let tx = Math.max(0, Math.floor(cam.x / T)); tx <= Math.min(s.w - 1, Math.floor((cam.x + VW) / T)); tx++) {
      const i = ty * s.w + tx; if (s.blink[i] < 0) continue;
      const ph = (s.f + s.blink[i]) % BLINK_P, X = tx * T, Y = ty * T;
      if (ph >= BLINK_ON) { const k = (ph - BLINK_ON) / (BLINK_P - BLINK_ON); ctx.fillStyle = 'rgba(160,230,255,' + (0.1 + k * 0.18).toFixed(3) + ')'; ctx.fillRect(X + 1, Y, T - 2, 1); ctx.fillRect(X + 1, Y + 4, T - 2, 1); continue; }
      const warn = ph >= BLINK_WARN && ((ph >> 2) & 1), a = warn ? 0.45 : 1;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#4aa8c8'; ctx.fillRect(X, Y, T, 5);
      ctx.fillStyle = '#a8ecff'; ctx.fillRect(X, Y, T, 2);
      ctx.fillStyle = '#e8fbff'; ctx.fillRect(X + ((tx * 5) % 10) + 2, Y + 1, 3, 1);
      ctx.fillStyle = '#2a6a88'; ctx.fillRect(X, Y + 5, T, 1);
      ctx.globalAlpha = 1;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(120,210,255,' + (warn ? 0.05 : 0.12) + ')'; ctx.fillRect(X - 1, Y - 3, T + 2, 10); ctx.restore();
    }
    // トロッコの線路（まくら木・レール・車止め）と車体
    for (const c of s.carts || []) {
      const Y = Math.round(c.y + c.h), xa = Math.round(c.a) - 4, xb = Math.round(c.b + c.w) + 4;
      if (xb < ox || xa > ox + VW) continue;
      for (let x = Math.max(xa, Math.floor(ox / 8) * 8 - 8 + (xa % 8)); x < xb - 4 && x < ox + VW; x += 8) { ctx.fillStyle = '#4a3422'; ctx.fillRect(x, Y, 5, 3); }
      ctx.fillStyle = '#8a8c98'; ctx.fillRect(xa, Y - 1, xb - xa, 1); ctx.fillStyle = '#4e505c'; ctx.fillRect(xa, Y, xb - xa, 1);
      for (const x of [xa - 1, xb - 2]) { ctx.fillStyle = '#5a3a22'; ctx.fillRect(x, Y - 9, 3, 9); ctx.fillStyle = '#d8a040'; ctx.fillRect(x, Y - 9, 3, 2); }
      const run = c.st === 'run', jig = run && frame % 4 < 2 ? -1 : 0, X = Math.round(c.x), y = Math.round(c.y) + jig;
      ctx.fillStyle = '#3a3c48'; ctx.fillRect(X + 1, y + 1, c.w - 2, 8); ctx.fillRect(X + 3, y + 9, c.w - 6, 1);
      ctx.fillStyle = '#6a6e80'; ctx.fillRect(X, y, c.w, 2); ctx.fillStyle = '#9a9eb0'; ctx.fillRect(X, y, c.w, 1);
      ctx.fillStyle = '#55596a'; ctx.fillRect(X + 2, y + 3, c.w - 4, 1); ctx.fillStyle = '#8a5a34'; ctx.fillRect(X + 8, y + 5, c.w - 16, 3);
      ctx.fillStyle = '#20222a'; for (const wx of [X + 8, X + c.w - 8]) { ctx.beginPath(); ctx.arc(wx, Y - 3, 3, 0, 6.28); ctx.fill(); }
      ctx.strokeStyle = '#a8acbc'; ctx.lineWidth = 1; for (const wx of [X + 8, X + c.w - 8]) { const a = c.x * 0.33; ctx.beginPath(); ctx.moveTo(wx - Math.cos(a) * 2, Y - 3 - Math.sin(a) * 2); ctx.lineTo(wx + Math.cos(a) * 2, Y - 3 + Math.sin(a) * 2); ctx.stroke(); }
      const right = run ? c.dir > 0 : c.x < (c.a + c.b) / 2, lx = right ? X + c.w - 2 : X - 1;
      ctx.fillStyle = '#ffd880'; ctx.fillRect(lx, y + 3, 3, 3); ctx.fillStyle = '#fff6d8'; ctx.fillRect(lx + 1, y + 4, 1, 1);
      if (!run && !c.wait && Math.abs(cx(s.p) - cx(c)) < 90) { const k = Math.floor(frame / 10) % 3; for (let i = 0; i < 3; i++) { ctx.fillStyle = i === k ? '#ffe9a0' : 'rgba(255,220,130,0.3)'; const ax = X + c.w / 2 + (right ? 1 : -1) * (i * 7 - 7); ctx.fillRect(ax, y - 9, 2, 2); ctx.fillRect(ax + (right ? 2 : -2), y - 7, 2, 2); ctx.fillRect(ax, y - 5, 2, 2); } } // 進む向きの矢印
    }
    // 動く足場
    for (const m of s.movers) {
      const X = Math.round(m.x), Y = Math.round(m.y);
      ctx.fillStyle = 'rgba(255,200,120,0.12)'; ctx.fillRect(X + 2, Y + 7, m.w - 4, 3);
      ctx.fillStyle = '#6a4a2a'; ctx.fillRect(X, Y, m.w, 6);
      ctx.fillStyle = '#8a6a3a'; ctx.fillRect(X, Y, m.w, 2);
      ctx.fillStyle = '#3a2818'; for (let i = 8; i < m.w; i += 10) ctx.fillRect(X + i, Y + 2, 1, 4);
      ctx.fillStyle = '#ffcf6a'; ctx.fillRect(X + 2, Y + 3, 2, 2); ctx.fillRect(X + m.w - 4, Y + 3, 2, 2);
      // 吊り鎖（縦に動く足場）／ 横の行き来を示す小さな灯
      if (m.v) { ctx.fillStyle = 'rgba(160,150,130,0.55)'; for (let yy = Y - 4; yy > Y - 40; yy -= 4) { ctx.fillRect(X + 4, yy, 1, 2); ctx.fillRect(X + m.w - 5, yy, 1, 2); } }
      else { ctx.fillStyle = 'rgba(255,207,106,0.25)'; ctx.fillRect(Math.round(m.x0 - 44 + m.w / 2), Math.round(m.y0 + 12), 88, 1); }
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
    // 灯華: 金色の光が画面に満ち、花びらのような光の筋が回る
    if (toukaF > 0) {
      const k = toukaF / 50;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,214,140,${0.45 * k * k})`; ctx.fillRect(0, 0, VW, VH);
      if (toukaAt) { ctx.translate(Math.round(toukaAt.x - cam.x), Math.round(toukaAt.y - cam.y)); ctx.rotate((50 - toukaF) * 0.02); const R = 60 + (50 - toukaF) * 9;
        for (let i = 0; i < 8; i++) { ctx.rotate(6.28 / 8); ctx.fillStyle = `rgba(255,236,180,${0.28 * k})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(R * 0.5, -R * 0.16, R, 0); ctx.quadraticCurveTo(R * 0.5, R * 0.16, 0, 0); ctx.fill(); } }
      ctx.restore();
      if (toukaF > 8) { const a = Math.min(1, (toukaF - 8) / 12), sc = 1 + Math.max(0, toukaF - 42) * 0.06;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(VW / 2, VH * 0.36); ctx.scale(sc, sc); ctx.font = 'bold 30px serif'; ctx.textAlign = 'center';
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
        ctx.font = `bold ${Math.round(28 + (1 - k) * 16)}px serif`; ctx.textAlign = 'center';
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
      const [r, g, b] = A.col, sz = A.size + (q.big ? 1 : 0);
      if (q.big) { ctx.fillStyle = `rgba(${r},${g},${b},${al * 0.25})`; ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 4, 4); }
      ctx.fillStyle = `rgba(${r},${g},${b},${al})`; ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
    }
    ctx.restore();
  }

  function drawDynTiles(s, ox, oy) {
    const x0 = Math.floor(ox / T), x1 = Math.ceil((ox + VW) / T), y0 = Math.floor(oy / T), y1 = Math.ceil((oy + VH) / T);
    const th = theme;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (tx < 0 || tx >= s.w || ty < 0 || ty >= s.h) continue;
      const idx = ty * s.w + tx, t = s.tiles[idx], X = tx * T, Y = ty * T;
      if (t === TL.LIQUID) {
        const top = tileAt(s, tx, ty - 1) !== TL.LIQUID;
        ctx.fillStyle = th.liquid; ctx.fillRect(X, Y + (top ? 4 : 0), T, top ? 12 : T);
        if (top) {
          ctx.fillStyle = th.liquidTop;
          for (let i = 0; i < T; i += 2) { const h = Math.sin((X + i) * 0.25 + frame * 0.08) * 1.2; ctx.fillRect(X + i, Y + 4 + Math.round(h), 2, 1); }
          if (s.def.theme === 'forge' && hash(tx, Math.floor(frame / 40), 3) > 0.92) { ctx.fillStyle = '#ffe070'; ctx.fillRect(X + 6, Y + 2, 2, 2); }
        }
      } else if (t === TL.CRUMBLE) {
        if (s.broken[idx] > 0) continue;
        const sh = s.crumbling[idx] > 0 ? (frame % 4 < 2 ? 1 : -1) : 0;
        ctx.fillStyle = th.spot; ctx.fillRect(X + sh, Y, T, T - 3);
        ctx.fillStyle = th.top; ctx.fillRect(X + sh, Y, T, 2);
        ctx.fillStyle = th.edge; ctx.fillRect(X + 5 + sh, Y + 3, 1, 6); ctx.fillRect(X + 9 + sh, Y + 6, 1, 6); ctx.fillRect(X + sh, Y + T - 4, T, 1);
      } else if (t === TL.BREAK) {
        ctx.fillStyle = th.rock; ctx.fillRect(X, Y, T, T);
        ctx.fillStyle = th.rock2; ctx.fillRect(X + 3, Y + 4, 3, 2); ctx.fillRect(X + 9, Y + 10, 3, 2);
        ctx.fillStyle = th.edge; ctx.fillRect(X + 7, Y + 2, 1, 5); ctx.fillRect(X + 8, Y + 6, 1, 4); ctx.fillRect(X + 6, Y + 9, 1, 3);
        if (tileAt(s, tx, ty - 1) === TL.EMPTY) { ctx.fillStyle = th.top; ctx.fillRect(X, Y, T, 3); }
      } else if (t === TL.SPRING) {
        ctx.fillStyle = '#5a4a3a'; ctx.fillRect(X + 1, Y + 10, 14, 6);
        ctx.fillStyle = '#c0c4cc'; for (let i = 0; i < 3; i++) ctx.fillRect(X + 3, Y + 5 + i * 2, 10, 1);
        ctx.fillStyle = rgba(th.glow, 1); ctx.fillRect(X, Y + 2, T, 3);
        ctx.fillStyle = '#fff'; ctx.fillRect(X + 2, Y + 2, 4, 1);
      } else if (t === TL.GATE && s.arena) {
        ctx.fillStyle = '#4a4f60'; for (let i = 0; i < 3; i++) ctx.fillRect(X + 2 + i * 5, Y, 3, T);
        ctx.fillStyle = '#8890a8'; for (let i = 0; i < 3; i++) ctx.fillRect(X + 2 + i * 5, Y, 1, T);
      }
    }
  }

  function drawBeacon(b, s) {
    const X = Math.round(b.x), Y = Math.round(b.y);
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(X + 5, Y + 8, 2, 14);
    ctx.fillStyle = '#6a5a4a'; ctx.fillRect(X + 2, Y + 20, 8, 2);
    ctx.fillStyle = '#2a2a30'; ctx.fillRect(X + 1, Y, 10, 9);
    ctx.fillStyle = b.lit ? '#ffd070' : '#555a66'; ctx.fillRect(X + 3, Y + 2, 6, 5);
    if (b.lit) { const f = Math.sin(frame * 0.3) > 0 ? 1 : 0; ctx.fillStyle = '#fff4c0'; ctx.fillRect(X + 5, Y + 3 - f, 2, 3); }
    ctx.fillStyle = '#2a2a30'; ctx.fillRect(X + 4, Y - 2, 4, 2);
  }
  function drawSign(g) {
    const X = Math.round(g.x), Y = Math.round(g.y);
    ctx.fillStyle = '#5a4030'; ctx.fillRect(X + 7, Y + 6, 2, 8);
    ctx.fillStyle = '#9a7048'; ctx.fillRect(X + 1, Y, 14, 8);
    ctx.fillStyle = '#c89a68'; ctx.fillRect(X + 1, Y, 14, 1);
    ctx.fillStyle = '#4a3020'; ctx.fillRect(X + 4, Y + 3, 8, 1); ctx.fillRect(X + 4, Y + 5, 6, 1);
  }
  function drawWarn(w) {
    const a = 0.25 + 0.35 * (Math.sin(frame * 0.5) * 0.5 + 0.5);
    if (w.kind === 'drop') {
      ctx.fillStyle = `rgba(255,230,200,${a * 0.5})`;
      for (let y = w.y; y < w.y + w.h; y += 8) ctx.fillRect(w.x + w.w / 2 - 0.5, y, 1, 4);
      ctx.fillStyle = `rgba(255,220,160,${a})`; ctx.fillRect(w.x, w.y, w.w, 3);
    } else if (w.kind === 'floor') {
      const k = 1 - w.t / w.t0;
      ctx.fillStyle = `rgba(255,120,80,${a})`; ctx.fillRect(w.x, w.y + w.h - 3, w.w, 3);
      ctx.fillStyle = `rgba(255,160,120,${a * 0.4})`; ctx.fillRect(w.x + 2, w.y + w.h - 3 - k * 14, w.w - 4, k * 14);
    } else if (w.kind === 'beam') {
      ctx.fillStyle = `rgba(220,180,255,${a})`; ctx.fillRect(w.x, w.y + w.h / 2 - 1, w.w, 2);
    }
  }
  function drawPick(k) {
    const X = Math.round(k.x), Y = Math.round(k.y + (k.kind === 'shard' || k.kind === 'relic' ? Math.sin((k.t + frame) * 0.08) * 2 : 0));
    if (k.kind === 'shard') {
      ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.moveTo(X + 4, Y); ctx.lineTo(X + 8, Y + 4); ctx.lineTo(X + 4, Y + 8); ctx.lineTo(X, Y + 4); ctx.fill();
      ctx.fillStyle = '#fff6c8'; ctx.fillRect(X + 3, Y + 2, 2, 2);
    } else if (k.kind === 'relic') {
      ctx.fillStyle = '#3a3a44'; ctx.fillRect(X + 3, Y, 6, 2); ctx.fillRect(X + 1, Y + 2, 10, 10);
      ctx.fillStyle = '#9ffcff'; ctx.fillRect(X + 3, Y + 4, 6, 6);
      ctx.fillStyle = '#fff'; ctx.fillRect(X + 5, Y + 5, 2, 3);
    } else if (k.kind === 'heart') drawHeart(X, Y, '#ff6070');
    else if (k.kind === 'mote') { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(X + 1, Y + 1, 4, 4); ctx.fillStyle = '#fff'; ctx.fillRect(X + 2, Y + 2, 2, 2); }
  }
  function drawHeart(X, Y, c) {
    ctx.fillStyle = c; ctx.fillRect(X + 1, Y + 1, 3, 3); ctx.fillRect(X + 6, Y + 1, 3, 3); ctx.fillRect(X, Y + 2, 10, 3); ctx.fillRect(X + 1, Y + 5, 8, 2); ctx.fillRect(X + 3, Y + 7, 4, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(X + 2, Y + 2, 1, 1);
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
      for (const sx of [-1, 1]) for (const [len, al] of [[16, 0.22], [11, 0.38]]) { ctx.fillStyle = rgba(theme.glow, al); ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + sx * len * 0.6, Y - 9 + fl, X + sx * len, Y - 3 + fl); ctx.quadraticCurveTo(X + sx * len * 0.7, Y + 3 + fl * 0.5, X, Y + 3); ctx.fill(); }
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
      ctx.fillStyle = rgba(theme.glow, k * 0.5); ctx.beginPath(); ctx.arc(X, Y, full ? 15 : 11, 0, 6.28); ctx.fill();
      if (full) { ctx.strokeStyle = `rgba(255,244,200,${k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X, Y, 13 + Math.sin(frame * 0.4) * 2, 0, 6.28); ctx.stroke(); }
      ctx.restore();
    }
    if (p.atkDir === 'spin' && p.atkT > 0) {
      // 一周する斬り: 回る光の輪と、その残り
      const k = 1 - p.atkT / SPIN_T, X = cx(p), Y = cy(p) - 1, a0 = -p.face * k * 7.5;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let j = 0; j < 3; j++) {
        ctx.strokeStyle = j === 0 ? `rgba(255,250,230,${0.95 - k * 0.5})` : rgba(theme.glow, (0.6 - j * 0.15) * (1 - k * 0.6)); ctx.lineWidth = j === 0 ? 3 : 2;
        ctx.beginPath(); ctx.ellipse(X, Y, 26 - j * 3, 18 - j * 2, 0, a0 - j * 0.5, a0 - j * 0.5 + 3.6 * p.face, p.face < 0); ctx.stroke();
      }
      ctx.restore();
    } else if (p.atkT > 2) {
      const k = (14 - p.atkT) / 12;
      ctx.save();
      ctx.strokeStyle = `rgba(255,250,230,${0.9 - k * 0.6})`; ctx.lineWidth = 3;
      const X = cx(p), Y = cy(p) - 1;
      ctx.beginPath();
      if (p.atkDir === 's') { const d = p.face; ctx.arc(X + d * 6, Y, 16, d > 0 ? -1.2 + k * 0.4 : Math.PI + 1.2 - k * 0.4, d > 0 ? 1.0 : Math.PI - 1.0, d < 0); }
      else if (p.atkDir === 'u') ctx.arc(X, Y - 4, 15, Math.PI + 0.3, -0.3);
      else ctx.arc(X, Y + 6, 15, 0.3, Math.PI - 0.3);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,220,150,${0.5 - k * 0.4})`; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
    void hb;
  }
  function drawPlayerBody(p, s, ghost) {
    const X = Math.round(p.x), Y = Math.round(p.y), f = p.face;
    const run = !ghost && p.onGround && Math.abs(p.vx) > 0.4;
    const bob = run ? (Math.floor(frame / 5) % 2) : 0;
    const air = !ghost && !p.onGround;
    const squash = !ghost && p.landT > 0 ? 1 : 0;
    const cos = s.costume || COSTUMES[0];
    const col = ghost ? 'rgba(160,240,255,0.7)' : cos.coat;
    // 足
    if (!ghost) {
      ctx.fillStyle = '#1d2230';
      if (air) { ctx.fillRect(X + 2, Y + 11, 2, 3); ctx.fillRect(X + 6, Y + 10, 2, 3); }
      else if (run) { const a = Math.floor(frame / 5) % 2; ctx.fillRect(X + 2 + a, Y + 12, 2, 2); ctx.fillRect(X + 6 - a, Y + 12, 2, 2); }
      else { ctx.fillRect(X + 2, Y + 12, 2, 2); ctx.fillRect(X + 6, Y + 12, 2, 2); }
    }
    // 外套
    ctx.fillStyle = col;
    const top = Y + 5 + bob + squash;
    ctx.beginPath(); ctx.moveTo(X + 2, top); ctx.lineTo(X + 8, top); ctx.lineTo(X + 10, Y + 12 + (air ? -1 : 0)); ctx.lineTo(X, Y + 12 + (air ? -1 : 0)); ctx.closePath(); ctx.fill();
    if (!ghost) { ctx.fillStyle = cos.shade; ctx.fillRect(X + (f > 0 ? 1 : 7), top + 2, 2, 5); }
    // 頭（ずきん）
    ctx.fillStyle = ghost ? 'rgba(160,240,255,0.7)' : cos.hood;
    ctx.fillRect(X + 1, Y - 1 + bob + squash, 8, 7);
    ctx.fillRect(X + 2, Y - 2 + bob + squash, 6, 1);
    if (!ghost) {
      // 顔
      ctx.fillStyle = '#efe6d2'; ctx.fillRect(X + (f > 0 ? 3 : 2), Y + 1 + bob + squash, 5, 4);
      ctx.fillStyle = '#1a1a24'; ctx.fillRect(X + (f > 0 ? 5 : 3), Y + 2 + bob + squash, 1, 2); ctx.fillRect(X + (f > 0 ? 7 : 5), Y + 2 + bob + squash, 1, 2);
      // 背中のランタン
      const lx = f > 0 ? X - 3 : X + 10;
      ctx.fillStyle = '#2a2a30'; ctx.fillRect(lx, top - 1, 4, 5);
      ctx.fillStyle = cos.lamp; ctx.fillRect(lx + 1, top, 2, 3);
      // 刀
      if (p.atkT === 0 || p.atkT === undefined) { ctx.fillStyle = '#c8ccd8'; ctx.fillRect(f > 0 ? X + 8 : X, top + 3, 3, 1); }
      // 壁はりつき
      if (p.wall) { ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(p.wall > 0 ? X + 9 : X, Y + 3, 1, 8); }
    }
  }

  // ---------- 敵 ----------
  function drawEnemy(e, s) {
    const X = Math.round(e.x + (e.shakeX || 0)), Y = Math.round(e.y), f = e.face || 1;
    const white = e.flash > 0 && e.flash % 4 < 2;
    const C = c => (white ? '#ffffff' : c);
    switch (e.type) {
      case 'crawler': {
        const leg = Math.floor((frame + e.sx * 7) / 6) % 2;
        ctx.fillStyle = C('#2a2020'); ctx.fillRect(X + 2 + leg, Y + 8, 2, 2); ctx.fillRect(X + 9 - leg, Y + 8, 2, 2);
        ctx.fillStyle = C(s.def.theme === 'forge' ? '#9a4a2a' : s.def.theme === 'crystal' ? '#4a6aa0' : '#7a6040');
        ctx.beginPath(); ctx.ellipse(X + 7, Y + 7, 7, 6, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(X, Y + 6, 14, 3);
        ctx.fillStyle = C('rgba(255,255,255,0.25)'); ctx.fillRect(X + 4, Y + 2, 4, 1);
        ctx.fillStyle = C('#ffe0a0'); ctx.fillRect(f > 0 ? X + 11 : X + 1, Y + 5, 2, 2);
        break;
      }
      case 'drop': { // 天井ぐも
        if (e.state === 0) { ctx.strokeStyle = 'rgba(220,220,235,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X + 6.5, Math.floor(e.anchorY / 16) * 16 - 16); ctx.lineTo(X + 6.5, Y + 2); ctx.stroke(); }
        const leg = e.state === 2 ? Math.floor((frame + e.sx * 5) / 5) % 2 : 0;
        ctx.strokeStyle = C('#2a1a2a'); ctx.lineWidth = 1; ctx.beginPath();
        for (const d of [-1, 1]) for (let k = 0; k < 3; k++) { const lx = X + 6 + d * 3, ly = Y + 4 + k * 2; ctx.moveTo(lx, ly); ctx.lineTo(lx + d * 3, ly - 2 + (k + leg) % 2 * 2); ctx.lineTo(lx + d * 5, ly + 2 + k); }
        ctx.stroke();
        ctx.fillStyle = C(s.def.theme === 'crystal' ? '#3a3a6a' : s.def.theme === 'forge' ? '#5a2a2a' : '#4a3048');
        ctx.beginPath(); ctx.ellipse(X + 6, Y + 5, 4.5, 4, 0, 0, 6.28); ctx.fill();
        ctx.fillStyle = C('rgba(255,255,255,0.2)'); ctx.fillRect(X + 4, Y + 2, 2, 1);
        ctx.fillStyle = C('#ff5040'); ctx.fillRect(X + 4, Y + 6, 1, 1); ctx.fillRect(X + 7, Y + 6, 1, 1);
        break;
      }
      case 'puff': {
        const sw = e.state === 1 ? 1 + 0.45 * (1 - e.t / 42) + 0.06 * Math.sin(frame * 0.9) : 1 + 0.04 * Math.sin(frame * 0.08 + e.sx);
        const r = 5.5 * sw, ccx = X + 6, ccy = Y + 12 - r;
        ctx.fillStyle = C('#6a4a7a'); ctx.fillRect(X + 4, Y + 10, 4, 2);
        ctx.fillStyle = C(e.state === 1 && frame % 6 < 3 ? '#f0d0ff' : '#b088c8'); ctx.beginPath(); ctx.arc(ccx, ccy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C('#e8d0f8'); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; ctx.fillRect(Math.round(ccx + Math.cos(a) * r * 0.6), Math.round(ccy + Math.sin(a) * r * 0.6), 1, 1); }
        ctx.fillStyle = C('#2a1a30'); ctx.fillRect(Math.round(ccx) - 2, Math.round(ccy) - 1, 1, 2); ctx.fillRect(Math.round(ccx) + 1, Math.round(ccy) - 1, 1, 2);
        break;
      }
      case 'slime': { // ぬめり玉: 半透明の黄緑のぷるぷる。着地でつぶれ、跳ぶと縦にのびる
        const k = (e.squash || 0) / 8, st = e.onGround ? 1 + k * 0.35 + 0.04 * Math.sin(frame * 0.2 + e.sx) : 0.85, sh = 1 / st;
        const w = e.w * st, h = e.h * sh * (e.onGround ? 1 : 1.2), bx = X + e.w / 2, by = Y + e.h;
        ctx.fillStyle = C('rgba(150,210,90,0.85)'); ctx.beginPath(); ctx.ellipse(bx, by - h / 2, w / 2, h / 2, 0, 0, 6.28); ctx.fill();
        ctx.fillStyle = C('rgba(210,250,150,0.9)'); ctx.beginPath(); ctx.ellipse(bx - w * 0.18, by - h * 0.68, w * 0.16, h * 0.14, -0.4, 0, 6.28); ctx.fill();
        ctx.fillStyle = C('rgba(90,150,50,0.9)'); ctx.fillRect(Math.round(bx - w / 2 + 1), Math.round(by - 1), Math.round(w - 2), 1);
        const ex = Math.round(bx + (f > 0 ? 1 : -2)), ey = Math.round(by - h * 0.55);
        ctx.fillStyle = C('#1a2a10'); ctx.fillRect(ex - 2, ey, 1, e.mini ? 1 : 2); ctx.fillRect(ex + 2, ey, 1, e.mini ? 1 : 2);
        break;
      }
      case 'hopper': {
        const sq = e.onGround ? 1 : -1;
        ctx.fillStyle = C('#5a8a3a'); ctx.fillRect(X + 1, Y + 2 + sq, 10, 9 - sq);
        ctx.fillRect(X + 2, Y + 1 + sq, 8, 1);
        ctx.fillStyle = C('#2a3a20'); ctx.fillRect(X + 1, Y + 10, 3, 2); ctx.fillRect(X + 8, Y + 10, 3, 2);
        ctx.fillStyle = C('#fff'); ctx.fillRect(X + (f > 0 ? 6 : 2), Y + 3 + sq, 4, 4);
        ctx.fillStyle = C('#111'); ctx.fillRect(X + (f > 0 ? 8 : 3), Y + 4 + sq, 2, 2);
        break;
      }
      case 'bat': {
        const w = e.state === 0 ? 0 : Math.floor(frame / 4) % 2;
        ctx.fillStyle = C('#4a3a6a');
        ctx.fillRect(X + 4, Y + 2, 4, 6);
        if (e.state === 0) { ctx.fillRect(X + 2, Y + 1, 2, 6); ctx.fillRect(X + 8, Y + 1, 2, 6); }
        else if (w) { ctx.beginPath(); ctx.moveTo(X + 4, Y + 3); ctx.lineTo(X - 3, Y - 2); ctx.lineTo(X, Y + 6); ctx.fill(); ctx.beginPath(); ctx.moveTo(X + 8, Y + 3); ctx.lineTo(X + 15, Y - 2); ctx.lineTo(X + 12, Y + 6); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(X + 4, Y + 3); ctx.lineTo(X - 3, Y + 8); ctx.lineTo(X + 1, Y + 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(X + 8, Y + 3); ctx.lineTo(X + 15, Y + 8); ctx.lineTo(X + 11, Y + 7); ctx.fill(); }
        ctx.fillStyle = C('#ff5a6a'); ctx.fillRect(X + 4, Y + 3, 1, 1); ctx.fillRect(X + 7, Y + 3, 1, 1);
        break;
      }
      case 'spitter': {
        const puff = e.t < 18 ? 1 : 0;
        ctx.fillStyle = C('#e8d8c0'); ctx.fillRect(X + 4, Y + 8, 6, 6);
        ctx.fillStyle = C(s.def.theme === 'crystal' ? '#5a7ad0' : '#b0507a');
        ctx.beginPath(); ctx.ellipse(X + 7, Y + 8 - puff, 7 + puff, 6 + puff, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = C('rgba(255,255,255,0.5)'); ctx.fillRect(X + 3, Y + 4, 2, 2); ctx.fillRect(X + 9, Y + 3, 2, 2);
        ctx.fillStyle = C('#3a1a2a'); ctx.fillRect(f > 0 ? X + 8 : X + 4, Y + 10, 2, 2);
        break;
      }
      case 'knight': {
        const st = e.state;
        ctx.fillStyle = C('#3a3f50'); ctx.fillRect(X + 2, Y + 12, 3, 4); ctx.fillRect(X + 7, Y + 12, 3, 4);
        ctx.fillStyle = C('#7a8098'); ctx.fillRect(X + 1, Y + 4, 10, 9);
        ctx.fillStyle = C('#9aa0b8'); ctx.fillRect(X + 2, Y, 8, 6);
        ctx.fillStyle = C(st === 1 || st === 3 ? '#ff6040' : '#ffd070'); ctx.fillRect(X + (f > 0 ? 5 : 3), Y + 2, 4, 1);
        // 盾
        if (st !== 2) {
          ctx.fillStyle = C('#5a5f78'); ctx.fillRect(f > 0 ? X + 10 : X - 3, Y + 2, 5, 12);
          ctx.fillStyle = C('#b0b6cc'); ctx.fillRect(f > 0 ? X + 11 : X - 2, Y + 3, 1, 10);
        } else { ctx.fillStyle = C('#5a5f78'); ctx.fillRect(f > 0 ? X + 9 : X - 1, Y + 10, 4, 6); }
        break;
      }
      case 'hotaru': { // 金の蛍: 金色に光るお尻と小さな羽。逃げているあいだは羽ばたきが速い
        const fl = e.state === 1, wf = Math.sin(frame * (fl ? 1.2 : 0.5)) * 3;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gl = 0.45 + Math.sin(frame * 0.15) * 0.2; ctx.fillStyle = `rgba(255,210,80,${gl})`; ctx.beginPath(); ctx.arc(X + 5, Y + 6, 7, 0, 6.28); ctx.fill();
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,230,0.75)'; ctx.beginPath(); ctx.ellipse(X + 2, Y + 2 - wf * 0.3, 3, 1.6 + Math.abs(wf) * 0.3, -0.5, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.ellipse(X + 8, Y + 2 - wf * 0.3, 3, 1.6 + Math.abs(wf) * 0.3, 0.5, 0, 6.28); ctx.fill();
        ctx.fillStyle = C('#3a2a18'); ctx.fillRect(X + 3, Y + 2, 4, 4);
        ctx.fillStyle = '#ffe070'; ctx.beginPath(); ctx.arc(X + 5, Y + 7, 3, 0, 6.28); ctx.fill();
        ctx.fillStyle = '#fff8d0'; ctx.fillRect(X + 4, Y + 6, 2, 2);
        break;
      }
      case 'wisp': {
        const r = 4 + Math.sin(frame * 0.2 + e.sx) * 0.6;
        ctx.fillStyle = C(e.state === 1 ? '#ffffff' : s.def.theme === 'forge' ? '#ffb050' : '#9ffff0');
        ctx.beginPath(); ctx.arc(X + 5, Y + 5, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(X + 3, Y + 3, 2, 2);
        ctx.fillStyle = C(s.def.theme === 'forge' ? 'rgba(255,120,40,0.6)' : 'rgba(100,230,220,0.6)');
        ctx.beginPath(); ctx.moveTo(X + 1, Y + 5); ctx.lineTo(X + 5 - (e.vx || 0) * 4, Y + 14 + Math.sin(frame * 0.3) * 2); ctx.lineTo(X + 9, Y + 5); ctx.fill();
        break;
      }
      case 'rock': {
        ctx.fillStyle = C('#6a6a74'); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + 10, Y); ctx.lineTo(X + 5, Y + 14); ctx.fill();
        ctx.fillStyle = C('#8a8a96'); ctx.fillRect(X + 2, Y + 1, 2, 5);
        break;
      }
      case 'jet': {
        const by = Y + e.h;
        ctx.fillStyle = '#3a3a40'; ctx.fillRect(X - 1, by - 4, 14, 4);
        ctx.fillStyle = '#1a1a1e'; ctx.fillRect(X + 2, by - 3, 8, 2);
        if (e.phase === 1) { for (let i = 0; i < 2; i++) { ctx.fillStyle = 'rgba(160,140,130,0.5)'; ctx.fillRect(X + 3 + Math.random() * 6, by - 8 - Math.random() * 10, 2, 2); } ctx.fillStyle = 'rgba(255,120,40,0.7)'; ctx.fillRect(X + 2, by - 5, 8, 1); }
        if (e.phase === 2) {
          for (let i = 0; i < 6; i++) {
            const yy = by - 4 - i * 7, w = 10 - i;
            ctx.fillStyle = i < 2 ? '#fff2a0' : i < 4 ? '#ffb040' : '#ff6020';
            ctx.fillRect(X + 6 - w / 2 + Math.sin(frame * 0.6 + i) * 1.5, yy - 7, w, 8);
          }
        }
        break;
      }
      case 'jar': {
        ctx.fillStyle = C('#9a6a40'); ctx.fillRect(X + 1, Y + 3, 10, 9); ctx.fillRect(X + 3, Y, 6, 3);
        ctx.fillStyle = C('#c08a58'); ctx.fillRect(X + 2, Y + 4, 2, 6);
        ctx.fillStyle = C('#5a3a20'); ctx.fillRect(X + 1, Y + 7, 10, 1);
        break;
      }
    }
  }

  // ---------- ボス ----------
  function drawBoss(b, s) {
    if (b.dead && s.bossDeadT > 80) return;
    const X = Math.round(b.x), Y = Math.round(b.y), f = b.face || 1;
    const white = b.flash > 0 && b.flash % 4 < 2;
    const C = c => (white ? '#ffffff' : c);
    const appear = clamp((s.arenaT - 40) / 30, 0, 1);
    ctx.save(); ctx.globalAlpha = appear * (b.alpha === undefined ? 1 : b.alpha);
    if (b.dead) { ctx.globalAlpha = 1; ctx.translate((Math.random() - 0.5) * 3, 0); }
    switch (b.type) {
      case 'beetle': {
        const rolling = b.state === 'roll';
        if (rolling) {
          const a = frame * 0.5 * f;
          ctx.fillStyle = C('#5a4030'); ctx.beginPath(); ctx.arc(X + 20, Y + 14, 15, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = C('#8a6a48'); ctx.lineWidth = 2;
          for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(X + 20, Y + 14, 11, a + i * 2.1, a + i * 2.1 + 1); ctx.stroke(); }
        } else {
          const sq = b.squash ? 3 : 0, wob = b.wobble || 0;
          ctx.fillStyle = C('#2a2018');
          for (let i = 0; i < 3; i++) { const l = Math.floor(frame / 6 + i) % 2; ctx.fillRect(X + 8 + i * 10 + l, Y + 24, 3, 4); }
          ctx.fillStyle = C('#6a4a30'); ctx.beginPath(); ctx.ellipse(X + 20 + wob, Y + 16 + sq, 20, 14 - sq, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(X + wob, Y + 15 + sq, 40, 9 - sq);
          ctx.fillStyle = C('#8a6640'); ctx.fillRect(X + 18 + wob, Y + 3 + sq, 2, 20 - sq);
          ctx.fillStyle = C('rgba(255,255,255,0.18)'); ctx.fillRect(X + 8 + wob, Y + 6 + sq, 8, 2);
          // 頭と角
          const hx = f > 0 ? X + 36 : X - 6;
          ctx.fillStyle = C('#3a2a1c'); ctx.fillRect(hx, Y + 12 + sq, 10, 11);
          ctx.fillStyle = C('#c0a070'); ctx.beginPath(); ctx.moveTo(hx + (f > 0 ? 8 : 2), Y + 13 + sq); ctx.lineTo(hx + (f > 0 ? 16 : -6), Y + 4 + sq); ctx.lineTo(hx + (f > 0 ? 10 : 0), Y + 16 + sq); ctx.fill();
          ctx.fillStyle = C(b.state === 'dizzy' ? '#88aaff' : '#ffcc40'); ctx.fillRect(hx + (f > 0 ? 6 : 2), Y + 15 + sq, 2, 2);
          if (b.state === 'dizzy') { for (let i = 0; i < 3; i++) { const a = frame * 0.15 + i * 2.1; ctx.fillStyle = '#ffe070'; ctx.fillRect(X + 20 + Math.cos(a) * 12, Y - 4 + Math.sin(a) * 3, 2, 2); } }
        }
        break;
      }
      case 'moth': {
        const fl = Math.sin((b.flap || 0) * 0.35);
        const wing = (dx, dy, sx, sy) => { ctx.beginPath(); ctx.moveTo(X + 17, Y + 12); ctx.lineTo(X + 17 + dx * sx, Y + 12 + dy * sy); ctx.lineTo(X + 17 + dx * sx * 0.6, Y + 12 + dy * sy * 1.3 + 6); ctx.closePath(); ctx.fill(); };
        ctx.fillStyle = C('rgba(120,210,255,0.55)');
        wing(-1, -1, 24, 14 + fl * 8); wing(1, -1, 24, 14 + fl * 8);
        ctx.fillStyle = C('rgba(180,240,255,0.6)');
        wing(-1, 0.6, 18, 10 - fl * 4); wing(1, 0.6, 18, 10 - fl * 4);
        ctx.fillStyle = C('#3a3a5a'); ctx.beginPath(); ctx.ellipse(X + 17, Y + 13, 6, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C('#d0e8ff'); ctx.fillRect(X + 14, Y + 6, 2, 2); ctx.fillRect(X + 18, Y + 6, 2, 2);
        ctx.strokeStyle = C('#9ab'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X + 15, Y + 3); ctx.lineTo(X + 11, Y - 4); ctx.moveTo(X + 19, Y + 3); ctx.lineTo(X + 23, Y - 4); ctx.stroke();
        if (b.state === 'fanPrep') { ctx.fillStyle = 'rgba(200,245,255,0.8)'; ctx.beginPath(); ctx.arc(X + 17, Y + 13, 4 + (30 - b.t) / 5, 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      case 'golem': {
        const arm = b.arm || 0;
        ctx.fillStyle = C('#2a2220'); ctx.fillRect(X + 6, Y + 36, 10, 8); ctx.fillRect(X + 24, Y + 36, 10, 8);
        ctx.fillStyle = C('#4a3a34'); ctx.fillRect(X + 2, Y + 10, 36, 28);
        ctx.fillStyle = C('#5a4840'); ctx.fillRect(X + 8, Y, 24, 14);
        ctx.fillStyle = C('#3a2c28'); ctx.fillRect(X + 2, Y + 24, 36, 2);
        // 炉の核
        const glow = b.state === 'breathPrep' || b.state === 'breath' ? '#fff0a0' : '#ff8a30';
        ctx.fillStyle = C(glow); ctx.fillRect(X + 15, Y + 15, 10, 8);
        ctx.fillStyle = C('#ffd060'); ctx.fillRect(X + (f > 0 ? 22 : 12), Y + 5, 6, 2);
        // 腕
        const ax = f > 0 ? X + 36 : X - 10;
        const ay = Y + 12 - arm * 22;
        ctx.fillStyle = C('#5a4840'); ctx.fillRect(ax, ay, 12, 22);
        ctx.fillStyle = C('#3a2c28'); ctx.fillRect(ax, ay + 18, 12, 6);
        const bx = f > 0 ? X - 6 : X + 34;
        ctx.fillStyle = C('#4a3a34'); ctx.fillRect(bx, Y + 14, 10, 18);
        if (b.tired) { ctx.fillStyle = 'rgba(200,200,200,0.5)'; ctx.fillRect(X + 18 + Math.sin(frame * 0.2) * 4, Y - 6 - (frame % 20) / 3, 3, 3); }
        break;
      }
      case 'shade': { // 灯守の影: 灯守と同じ形の黒い影。目と灯だけ赤い
        const dash = b.state === 'dash';
        const ga = ctx.globalAlpha;
        if (dash) for (let i = 1; i <= 4; i++) { ctx.globalAlpha = ga * 0.18 * (5 - i) / 4; ctx.fillStyle = '#20102a'; ctx.fillRect(X - b.vx * i * 2, Y + 4, b.w, b.h - 4); }
        ctx.globalAlpha = ga;
        const bob = Math.round(Math.sin(frame * 0.08) * 2);
        ctx.fillStyle = C('#1a1020'); ctx.fillRect(X + 2, Y + 8 + bob, b.w - 4, b.h - 8);
        ctx.fillStyle = C('#241830'); ctx.beginPath(); ctx.arc(X + b.w / 2, Y + 7 + bob, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C('#100818'); ctx.fillRect(X + 1, Y + 1 + bob, b.w - 2, 4); ctx.fillRect(X + b.w / 2 - 2, Y - 2 + bob, 4, 3);
        for (let i = 0; i < 3; i++) { const fl = Math.sin(frame * 0.3 + i * 2) * 1.5; ctx.fillStyle = C('rgba(40,20,50,0.7)'); ctx.fillRect(X + 3 + i * 4, Y + b.h - 2 + bob + fl, 3, 4); }
        ctx.fillStyle = b.flash > 0 ? '#fff' : '#ff4050'; ctx.fillRect(X + b.w / 2 + (f > 0 ? 1 : -4), Y + 6 + bob, 2, 2); ctx.fillRect(X + b.w / 2 + (f > 0 ? 4 : -1), Y + 6 + bob, 2, 2);
        const lx = f > 0 ? X + b.w + 1 : X - 7, ly = Y + 12 + bob;
        ctx.fillStyle = '#3a2a3a'; ctx.fillRect(lx + 2, ly - 3, 2, 3);
        ctx.fillStyle = b.hp <= b.maxHp / 2 ? '#ff5040' : '#c04070'; ctx.fillRect(lx, ly, 6, 7);
        ctx.fillStyle = '#ffd0c0'; ctx.fillRect(lx + 2, ly + 2, 2, 3);
        break;
      }
      case 'eater': {
        const t = frame;
        const halo = ctx.createRadialGradient(X + 18, Y + 18, 10, X + 18, Y + 18, 34);
        halo.addColorStop(0, 'rgba(140,80,255,0.45)'); halo.addColorStop(1, 'rgba(140,80,255,0)');
        ctx.fillStyle = halo; ctx.fillRect(X - 16, Y - 16, 68, 68);
        ctx.fillStyle = C('#140f22');
        ctx.beginPath(); ctx.arc(X + 18, Y + 18, 18, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = C('rgba(170,120,255,0.7)'); ctx.lineWidth = 1; ctx.stroke();
        // 触手
        ctx.strokeStyle = C('#2a1f48'); ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + Math.sin(t * 0.03) * 0.3;
          ctx.beginPath(); ctx.moveTo(X + 18 + Math.cos(a) * 14, Y + 18 + Math.sin(a) * 14);
          ctx.quadraticCurveTo(X + 18 + Math.cos(a + 0.4) * 26, Y + 18 + Math.sin(a + 0.4) * 26 + Math.sin(t * 0.1 + i) * 4, X + 18 + Math.cos(a) * 32, Y + 18 + Math.sin(a) * 32);
          ctx.stroke();
        }
        // 目
        const ex = clamp((cx(s.p) - (X + 18)) / 30, -1, 1) * 4, ey = clamp((cy(s.p) - (Y + 18)) / 30, -1, 1) * 3;
        ctx.fillStyle = C('#e8e0ff'); ctx.beginPath(); ctx.ellipse(X + 18, Y + 18, 9, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C(b.state === 'beamPrep' ? '#ff4a8a' : '#7a3aff'); ctx.beginPath(); ctx.arc(X + 18 + ex, Y + 18 + ey, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#000'; ctx.fillRect(X + 17 + ex, Y + 16 + ey, 2, 4);
        break;
      }
    }
    ctx.restore();
  }

  // ---------- 弾 ----------
  function drawProj(q) {
    const X = Math.round(q.x), Y = Math.round(q.y), w = q.w, h = q.h;
    if (q.refl) { // 跳ね返した弾: 金の光と尾
      ctx.fillStyle = 'rgba(255,220,120,0.35)'; ctx.beginPath(); ctx.arc(X + w / 2, Y + h / 2, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,150,0.5)'; ctx.fillRect(Math.round(X + w / 2 - Math.sign(q.vx) * 10), Y + h / 2 - 1, 8, 2);
      ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(X + w / 2, Y + h / 2, 3, 0, Math.PI * 2); ctx.fill();
      return;
    }
    switch (q.kind) {
      case 'spore': { const k = 0.6 + 0.4 * Math.sin(frame * 0.4 + X); ctx.fillStyle = `rgba(220,190,255,${k})`; ctx.beginPath(); ctx.arc(X + w / 2, Y + h / 2, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(X + w / 2 - 1, Y + h / 2 - 1, 1, 1); break; }
      case 'spit': ctx.fillStyle = '#c070a0'; ctx.beginPath(); ctx.arc(X + w / 2, Y + h / 2, 4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#f0b0d0'; ctx.fillRect(X + 2, Y + 2, 2, 2); break;
      case 'pebble': ctx.fillStyle = '#7a6a5a'; ctx.fillRect(X, Y + 1, w, h - 2); ctx.fillRect(X + 1, Y, w - 2, h); ctx.fillStyle = '#9a8a78'; ctx.fillRect(X + 2, Y + 2, 3, 2); break;
      case 'wave': ctx.fillStyle = 'rgba(220,200,170,0.85)'; for (let i = 0; i < 3; i++) ctx.fillRect(X + i * 4 + (frame % 2), Y + h - 3 - i * 3, 5, 3 + i * 3); break;
      case 'shard': case 'icicle': ctx.fillStyle = '#bff2ff'; ctx.beginPath(); if (q.kind === 'icicle') { ctx.moveTo(X, Y); ctx.lineTo(X + w, Y); ctx.lineTo(X + w / 2, Y + h); } else { ctx.moveTo(X + w / 2, Y); ctx.lineTo(X + w, Y + h / 2); ctx.lineTo(X + w / 2, Y + h); ctx.lineTo(X, Y + h / 2); } ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(X + w / 2 - 1, Y + 2, 1, 3); break;
      case 'fire': ctx.fillStyle = '#ff7020'; ctx.beginPath(); ctx.arc(X + 5, Y + 5, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffe070'; ctx.fillRect(X + 3, Y + 3, 4, 4); break;
      case 'pillar': for (let i = 0; i < 9; i++) { const yy = Y + h - (i + 1) * 8, ww = w - (i > 5 ? i - 4 : 0) * 2; ctx.fillStyle = i < 3 ? '#fff0a0' : i < 6 ? '#ffa040' : '#ff5020'; ctx.fillRect(X + (w - ww) / 2 + Math.sin(frame * 0.7 + i) * 1.5, yy, ww, 9); } break;
      case 'orb': ctx.fillStyle = '#5a2aa0'; ctx.beginPath(); ctx.arc(X + 5, Y + 5, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#d0b0ff'; ctx.beginPath(); ctx.arc(X + 5, Y + 5, 3, 0, Math.PI * 2); ctx.fill(); break;
      case 'tendril': { const k = Math.min(1, q.t / 6); ctx.fillStyle = '#1a1230'; ctx.beginPath(); ctx.moveTo(X, Y + h); ctx.lineTo(X + w / 2 + Math.sin(frame * 0.4) * 2, Y + h - h * k); ctx.lineTo(X + w, Y + h); ctx.fill(); ctx.fillStyle = '#7a3aff'; ctx.fillRect(X + w / 2 - 1, Y + h - h * k + 6, 2, h * k - 8); break; }
      case 'beam': ctx.fillStyle = 'rgba(230,200,255,0.95)'; ctx.fillRect(X, Y + 2, w, h - 4); ctx.fillStyle = '#fff'; ctx.fillRect(X, Y + h / 2 - 1, w, 2); ctx.fillStyle = 'rgba(160,100,255,0.5)'; ctx.fillRect(X, Y - 2, w, h + 4); break;
      case 'light': ctx.fillStyle = '#ffd070'; ctx.fillRect(X, Y + 1, w, h - 2); ctx.fillStyle = '#fff6d0'; ctx.fillRect(X + 2, Y + 3, w - 4, 2); ctx.fillStyle = 'rgba(255,200,100,0.5)'; ctx.fillRect(X - (q.vx > 0 ? 6 : -w), Y + 3, 6, 2); break;
      default: ctx.fillStyle = '#fff'; ctx.fillRect(X, Y, w, h);
    }
  }

  function drawPart(q) {
    const a = q.fade ? 1 - q.t / q.life : 1;
    if (q.ring) {
      ctx.strokeStyle = q.color; ctx.globalAlpha = a; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size + q.t * 1.6, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; return;
    }
    ctx.globalAlpha = q.twinkle ? a * (0.4 + 0.6 * Math.abs(Math.sin(q.t * 0.15))) : a;
    ctx.fillStyle = q.color; ctx.fillRect(Math.round(q.x), Math.round(q.y), q.size, q.size);
    ctx.globalAlpha = 1;
  }

  // ---------- 明かり ----------
  function drawLight(s, ox, oy) {
    const dark = clamp(s.def.dark + (s.darkBoost || 0) - (s.def.theme === 'dawn' ? dawnK(s) * 0.2 : 0), 0, 0.95);
    if (dark <= 0.01) return;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, VW, VH);
    lctx.fillStyle = `rgba(4,3,10,${dark})`; lctx.fillRect(0, 0, VW, VH);
    lctx.globalCompositeOperation = 'destination-out';
    const L = (x, y, r, a = 1) => {
      x -= ox; y -= oy;
      if (x < -r || y < -r || x > VW + r || y > VH + r) return;
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g; lctx.fillRect(x - r, y - r, r * 2, r * 2);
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
    ctx.drawImage(light, 0, 0);
    // 色つきの光（加算）
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const G = (x, y, r, c, a) => { x -= ox; y -= oy; if (x < -r || y < -r || x > VW + r || y > VH + r) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    if (!(p.deadT > 0)) G(cx(p) - p.face * 6, p.y + 6, 40, [255, 200, 120], 0.12);
    for (const f of flashL) G(f.x, f.y, 70, [255, 220, 110], 0.4 * f.t / 60);
    for (let i = flashL.length - 1; i >= 0; i--) if (--flashL[i].t <= 0) flashL.splice(i, 1);
    for (const b of s.beacons) if (b.lit) G(cx(b), b.y + 4, 40, [255, 190, 90], 0.25);
    for (const q of s.projs) if (q.kind === 'light') G(q.x + q.w / 2, q.y + q.h / 2, 26, [255, 210, 120], 0.4); else if (q.kind === 'fire' || q.kind === 'pillar') G(q.x + q.w / 2, q.y + q.h / 2, 24, [255, 120, 40], 0.35);
    if (s.def.theme === 'forge') for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx += 3) if (tileAt(s, tx, ty) === TL.LIQUID && tileAt(s, tx, ty - 1) !== TL.LIQUID) G(tx * T + 8, ty * T, 40, [255, 100, 30], 0.18);
    ctx.restore();
  }

  // ---------- 画面上の表示（体力・ゲージ） ----------
  function makeFg(name) {
    const c = document.createElement('canvas'); c.width = 1200; c.height = VH;
    const g = c.getContext('2d');
    g.fillStyle = THEMES[name].fgc || 'rgba(6,6,10,0.85)';
    for (let i = 0; i < 7; i++) { // 上から垂れる近い岩
      const x = hash(i, 3, 41) * 1200, w = 26 + hash(i, 3, 42) * 40, h = 16 + hash(i, 3, 43) * 34;
      g.beginPath(); g.moveTo(x - w / 2, -2); g.lineTo(x + w / 2, -2); g.lineTo(x + w * 0.05, h); g.lineTo(x - w * 0.2, h * 0.6); g.closePath(); g.fill();
    }
    for (let i = 0; i < 6; i++) { // 下の近い岩
      const x = hash(i, 4, 44) * 1200, w = 50 + hash(i, 4, 45) * 70, h = 12 + hash(i, 4, 46) * 26;
      g.beginPath(); g.moveTo(x - w / 2, VH + 2); g.lineTo(x - w * 0.15, VH - h); g.lineTo(x + w * 0.2, VH - h * 0.7); g.lineTo(x + w / 2, VH + 2); g.closePath(); g.fill();
    }
    return c;
  }
  function drawFg(s, ox, oy) {
    if (fgFor !== s.def.theme) { fg = makeFg(s.def.theme); fgFor = s.def.theme; }
    const off = -((ox * 1.35) % 1200), yo = Math.round(-(oy - (s.h * T - VH)) * 0.15);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(fg, Math.floor(off), yo); ctx.drawImage(fg, Math.floor(off) + 1200, yo);
    ctx.globalAlpha = 1;
  }
  function drawHud(s) {
    const p = s.p;
    // 連撃
    if (s.chain >= 3) {
      const k = Math.min(1, s.chainT / 150), sc = 1 + chainPop / 60;
      ctx.save(); ctx.translate(VW - 52, 44); ctx.scale(sc, sc);
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(s.chain + ' 連撃', 1, 1);
      ctx.fillStyle = s.chain >= 10 ? '#ffb050' : '#ffe08a'; ctx.fillText(s.chain + ' 連撃', 0, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(VW - 80, 50, 56, 3);
      ctx.fillStyle = '#ffd070'; ctx.fillRect(VW - 80, 50, Math.round(56 * k), 3);
    }
    if (chainPop > 0) chainPop--;
    for (let i = banners.length - 1; i >= 0; i--) {
      const b = banners[i]; b.t++;
      if (b.t > 70) { banners.splice(i, 1); continue; }
      const a = b.t < 8 ? b.t / 8 : b.t > 50 ? (70 - b.t) / 20 : 1;
      ctx.globalAlpha = a; ctx.font = (b.small ? 'bold 11px' : 'bold 18px') + ' sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(b.text, VW / 2 + 1, 74 - b.t * 0.2 + 1);
      ctx.fillStyle = '#fff0b0'; ctx.fillText(b.text, VW / 2, 74 - b.t * 0.2);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < p.maxHp; i++) {
      const X = 8 + i * 13, Y = 8;
      if (i < p.hp) drawFlame(X, Y, true); else drawFlame(X, Y, false);
    }
    // ゲージ
    const mx = 8, my = 23;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(mx - 1, my - 1, 62, 6);
    ctx.fillStyle = '#6a5a3a'; ctx.fillRect(mx, my, 60, 4);
    ctx.fillStyle = p.meter >= 99 ? `rgb(255,${210 + Math.round(Math.sin(frame * 0.2) * 30)},${140 + Math.round(Math.sin(frame * 0.2) * 60)})` : p.meter >= 33 ? '#ffd070' : '#b89048'; ctx.fillRect(mx, my, Math.round(60 * p.meter / 99), 4);
    if (p.meter >= 99) { ctx.fillStyle = `rgba(255,230,160,${0.25 + 0.2 * Math.sin(frame * 0.2)})`; ctx.fillRect(mx - 2, my - 2, 64, 8); ctx.font = '8px sans-serif'; ctx.fillStyle = '#000'; ctx.fillText('↓+灯弾 灯華', mx + 66, my + 6); ctx.fillStyle = '#ffe8b0'; ctx.fillText('↓+灯弾 灯華', mx + 65, my + 5); }
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(mx + 20, my, 1, 4); ctx.fillRect(mx + 40, my, 1, 4);
    // 道のり: 上のまん中に、入口からボスの門までの細い帯。灯台（灯した=金）と、いまいる所の小さな火
    if (s.L && s.L.gateX != null && !s.arena) {
      const x0s = s.L.start.x * T, x1s = s.L.gateX * T, span = x1s - x0s;
      if (span > 400) {
        const W2 = 150, bx = Math.round((VW - W2) / 2), by = 11, k = v => bx + Math.round(clamp((v - x0s) / span, 0, 1) * W2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx - 3, by - 3, W2 + 6, 7);
        ctx.fillStyle = 'rgba(255,240,200,0.22)'; ctx.fillRect(bx, by, W2, 1);
        ctx.fillStyle = 'rgba(255,208,112,0.55)'; ctx.fillRect(bx, by, k(cx(s.p)) - bx, 1);
        for (const bc of s.beacons) { const X = k(cx(bc)); ctx.fillStyle = bc.lit ? '#ffd070' : '#6a6458'; ctx.fillRect(X - 1, by - 2, 3, 3); }
        ctx.fillStyle = '#c84030'; ctx.fillRect(bx + W2 - 1, by - 3, 3, 1); ctx.fillRect(bx + W2, by - 2, 1, 4); ctx.fillRect(bx + W2 - 2, by - 2, 1, 4); // 門
        const px = k(cx(s.p)), fl = (s.f >> 3) & 1;
        ctx.fillStyle = '#fff4c0'; ctx.fillRect(px - 1, by - 2, 2, 3); ctx.fillStyle = '#ff9a40'; ctx.fillRect(px - 1, by - 3 - fl, 2, 1);
      }
    }
    // ボスの体力
    const b = s.boss;
    if (b && !b.dead && s.arenaT > 70) {
      const w = 200, x = (VW - w) / 2, y = VH - 14;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 2, y - 2, w + 4, 8);
      ctx.fillStyle = '#4a1a1a'; ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = b.hp <= b.maxHp / 2 ? '#ff7050' : '#e0c060'; ctx.fillRect(x, y, Math.round(w * b.hp / b.maxHp), 4);
    }
  }
  function drawFlame(X, Y, on) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 1, Y - 1, 12, 13);
    if (on) {
      const fl = Math.sin(frame * 0.2 + X) > 0 ? 1 : 0;
      ctx.fillStyle = '#ff8a30'; ctx.fillRect(X + 2, Y + 3, 6, 7); ctx.fillRect(X + 3, Y + 1 - fl, 4, 3);
      ctx.fillStyle = '#ffe070'; ctx.fillRect(X + 3, Y + 5, 4, 4); ctx.fillRect(X + 4, Y + 3 - fl, 2, 2);
      ctx.fillStyle = '#fff'; ctx.fillRect(X + 4, Y + 7, 2, 2);
    } else {
      ctx.fillStyle = '#3a3a44'; ctx.fillRect(X + 2, Y + 3, 6, 7); ctx.fillRect(X + 3, Y + 1, 4, 3);
    }
  }

  return { draw, tick, onFx, resetLevel, cam };
}

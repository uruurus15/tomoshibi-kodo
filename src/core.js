// core.js — 定数・タイル・当たり判定・共通の小道具（DOM 非依存）
export const T = 16;            // タイルの大きさ(px)
export const VW = 480, VH = 270; // 画面(内部解像度)
export const K = { L: 1, R: 2, U: 4, D: 8, J: 16, A: 32, S: 64, F: 128 };

export const PHYS = {
  g: 0.3, gFall: 0.42, maxFall: 6.5,
  run: 1.9, acc: 0.35, dec: 0.5, air: 0.24,
  jump: -5.2, cut: -1.6, djump: -4.7,
  dashV: 4.3, dashT: 10, dashCd: 18,
  coyote: 6, buf: 7,
  wallSlide: 1.1, wallJx: 2.6, wallJy: -4.9, wallLock: 9,
  spring: -8.6, pogo: -4.9,
};

// タイルの種類
export const TL = { EMPTY: 0, SOLID: 1, ONEWAY: 2, SPIKE: 3, LIQUID: 4, CRUMBLE: 5, SPRING: 6, BREAK: 7, GATE: 8, CSPIKE: 9 };
export const CH = { '#': 1, '=': 2, '^': 3, '~': 4, 'C': 5, 'S': 6, 'B': 7, '|': 8, 'v': 9 };

export function tileAt(s, tx, ty) {
  if (tx < 0 || tx >= s.w) return TL.SOLID;
  if (ty < 0) return TL.SOLID;
  if (ty >= s.h) return TL.EMPTY;
  return s.tiles[ty * s.w + tx];
}

// 明滅する水晶の足場: s.blink[i] = 位相（-1 はふつうの足場）。BLINK_P フレームのうち BLINK_ON までが乗れる
export const BLINK_P = 200, BLINK_ON = 160, BLINK_WARN = 120;
export function blinkPhase(s, i) { return s.blink && s.blink[i] >= 0 ? (s.f + s.blink[i]) % BLINK_P : -1; }
export function oneway(s, tx, ty) {
  if (tileAt(s, tx, ty) !== TL.ONEWAY) return false;
  if (!s.blink || tx < 0 || tx >= s.w || ty < 0 || ty >= s.h) return true;
  const ph = blinkPhase(s, ty * s.w + tx);
  return ph < 0 || ph < BLINK_ON;
}

// 横・上方向にふさがるか
export function isSolid(s, tx, ty) {
  const c = tileAt(s, tx, ty);
  if (c === TL.SOLID || c === TL.SPRING || c === TL.BREAK) return true;
  if (c === TL.CRUMBLE) return !(s.broken[ty * s.w + tx] > 0);
  if (c === TL.GATE) return !!s.arena;
  return false;
}

export function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function boxSolid(s, x, y, w, h) {
  const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 0.001) / T);
  const y0 = Math.floor(y / T), y1 = Math.floor((y + h - 0.001) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isSolid(s, tx, ty)) return true;
  return false;
}

// 横移動（壁で止まる）。止まったら -1/1 を返す
export function moveX(s, e) {
  e.hitWall = 0;
  if (!e.vx) return 0;
  let nx = e.x + e.vx;
  const y0 = Math.floor(e.y / T), y1 = Math.floor((e.y + e.h - 0.001) / T);
  if (e.vx > 0) {
    const tx = Math.floor((nx + e.w - 0.001) / T);
    for (let ty = y0; ty <= y1; ty++) if (isSolid(s, tx, ty)) { nx = tx * T - e.w; e.hitWall = 1; break; }
  } else {
    const tx = Math.floor(nx / T);
    for (let ty = y0; ty <= y1; ty++) if (isSolid(s, tx, ty)) { nx = (tx + 1) * T; e.hitWall = -1; break; }
  }
  e.x = nx;
  if (e.hitWall) e.vx = 0;
  return e.hitWall;
}

// 縦移動。着地したら e.onGround = true、足元のタイルを e.groundTiles に入れる
export function moveY(s, e, dropping) {
  e.onGround = false; e.bonk = false;
  e.groundCode = 0;
  if (!e.vy) return;
  let ny = e.y + e.vy;
  const x0 = Math.floor(e.x / T), x1 = Math.floor((e.x + e.w - 0.001) / T);
  if (e.vy > 0) {
    const oldB = e.y + e.h, newB = ny + e.h;
    // 上端が (oldB, newB] にある行だけを見る（足が上端ちょうどの行も含む）
    const ty0 = Math.ceil((oldB - 0.01) / T), ty1 = Math.floor(newB / T);
    outer: for (let ty = ty0; ty <= ty1; ty++) {
      const top = ty * T;
      let landed = false, code = 0;
      for (let tx = x0; tx <= x1; tx++) {
        const c = tileAt(s, tx, ty);
        if (isSolid(s, tx, ty)) { landed = true; if (!code || c === TL.SPRING) code = c; }
        else if (c === TL.ONEWAY && oneway(s, tx, ty) && !dropping && oldB <= top + 0.5) { landed = true; if (!code) code = c; }
      }
      if (landed) {
        ny = top - e.h; e.vy = 0; e.onGround = true; e.groundCode = code; e.groundRow = ty;
        break outer;
      }
    }
  } else {
    const ty = Math.floor(ny / T);
    for (let tx = x0; tx <= x1; tx++) if (isSolid(s, tx, ty)) { ny = (ty + 1) * T; e.vy = 0; e.bonk = true; break; }
  }
  e.y = ny;
  if (Math.abs(e.vy) < 0.001) e.vy = 0;
}

export function onGroundCheck(s, e) {
  const x0 = Math.floor(e.x / T), x1 = Math.floor((e.x + e.w - 0.001) / T);
  const ty = Math.floor((e.y + e.h + 0.5) / T);
  for (let tx = x0; tx <= x1; tx++) {
    if (isSolid(s, tx, ty)) return true;
    if (oneway(s, tx, ty) && Math.abs(e.y + e.h - ty * T) < 0.6) return true;
  }
  return false;
}

// 足元の先に床があるか（歩く敵の折り返し用）
export function floorAhead(s, e, dir) {
  const fx = dir > 0 ? e.x + e.w + 1 : e.x - 1;
  const tx = Math.floor(fx / T), ty = Math.floor((e.y + e.h + 1) / T);
  const c = tileAt(s, tx, ty);
  return isSolid(s, tx, ty) || (c === TL.ONEWAY && oneway(s, tx, ty));
}
export function wallAhead(s, e, dir) {
  const fx = dir > 0 ? e.x + e.w + 1 : e.x - 1;
  return boxSolid(s, fx, e.y + 1, 1, e.h - 2);
}
export function hazardAhead(s, e, dir) {
  const fx = dir > 0 ? e.x + e.w + 1 : e.x - 1;
  const tx = Math.floor(fx / T), ty = Math.floor((e.y + e.h + 1) / T);
  const c = tileAt(s, tx, ty);
  return c === TL.SPIKE || c === TL.LIQUID;
}

// トゲ・液体に触れているか（判定は少し小さめ）
export function touchesHazard(s, b) {
  const x0 = Math.floor(b.x / T), x1 = Math.floor((b.x + b.w - 0.001) / T);
  const y0 = Math.floor(b.y / T), y1 = Math.floor((b.y + b.h - 0.001) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const c = tileAt(s, tx, ty);
    if (c === TL.SPIKE) { if (b.y + b.h > ty * T + 9) return true; }
    else if (c === TL.CSPIKE) { if (b.y < ty * T + 7) return true; }
    else if (c === TL.LIQUID) { if (b.y + b.h > ty * T + 5) return true; }
  }
  return false;
}

// 乱数（決定的）
export function rnd(s) {
  let t = (s.seed += 0x6D2B79F5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function fx(s, t, o = {}) { o.t = t; s.fx.push(o); }
export function snd(s, n, v) { s.fx.push({ t: 'snd', n, v }); }

export function cx(e) { return e.x + e.w / 2; }
export function cy(e) { return e.y + e.h / 2; }
export function approach(v, target, d) { return v < target ? Math.min(v + d, target) : Math.max(v - d, target); }
export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// 弾を出す
export function shoot(s, o) {
  const p = Object.assign({ w: 8, h: 8, vx: 0, vy: 0, grav: 0, life: 180, dmg: 1, from: 'enemy', kind: 'spit', solid: true, t: 0 }, o);
  p.x -= p.w / 2; p.y -= p.h / 2;
  s.projs.push(p);
  return p;
}

// 地面の高さ（ある列で y より下の最初の床の上端）
export function groundBelow(s, x, y) {
  const tx = Math.floor(x / T);
  for (let ty = Math.max(0, Math.floor(y / T)); ty < s.h; ty++) {
    if (isSolid(s, tx, ty) || oneway(s, tx, ty)) return ty * T;
  }
  return s.h * T;
}

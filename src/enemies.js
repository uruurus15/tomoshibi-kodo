// enemies.js — 雑魚敵のふるまい（DOM 非依存）
import { T, moveX, moveY, floorAhead, wallAhead, hazardAhead, cx, cy, approach, clamp, shoot, snd, fx, rnd, groundBelow } from './core.js';

const GRAV = 0.35, MAXF = 6;
function fall(e) { e.vy = Math.min(e.vy + GRAV, MAXF); }
function stunned(s, e) {
  if (e.stun > 0) {
    e.stun--; e.vx = approach(e.vx, 0, 0.15); fall(e); moveX(s, e); moveY(s, e); return true;
  }
  return false;
}
function distP(s, e) { const p = s.p; return Math.hypot(cx(p) - cx(e), cy(p) - cy(e)); }
function dxP(s, e) { return cx(s.p) - cx(e); }
export const HOT_NEAR = 96, HOT_V = 1.55, HOT_FLEE = 330, HOT_MOTES = 14, HOT_METER = 40;

export const ENEMY = {
  // 這い虫: 歩いて崖と壁で折り返す
  crawler: {
    hp: 2, w: 14, h: 10, mote: 1,
    init(e) { e.face = -1; },
    update(s, e) {
      if (stunned(s, e)) return;
      e.vx = e.face * 0.55;
      if (e.onGround && (wallAhead(s, e, e.face) || !floorAhead(s, e, e.face) || hazardAhead(s, e, e.face))) { e.face *= -1; e.vx = 0; }
      fall(e); moveX(s, e); moveY(s, e);
    },
  },
  // ぬめり玉: ぷるぷる弾みながら近づく。倒すと小さなぬめり玉2つに分かれる（小さいのは分かれない）
  slime: {
    hp: 2, w: 14, h: 10, mote: 1,
    init(e) { e.t = 40 + (e.sx * 7) % 30; e.face = -1; },
    update(s, e) {
      if (stunned(s, e)) return;
      const wasAir = !e.onGround;
      if (e.onGround) {
        e.vx = approach(e.vx, 0, 0.25);
        if (--e.t <= 0) {
          const near = distP(s, e) < 150;
          if (near) e.face = Math.sign(dxP(s, e)) || e.face;
          else if (wallAhead(s, e, e.face) || !floorAhead(s, e, e.face) || hazardAhead(s, e, e.face)) e.face *= -1;
          e.vx = e.face * (e.mini ? 1.3 : 1.0) * (near ? 1 : 0.6); e.vy = e.mini ? -3.4 : -3; e.t = e.mini ? 38 : 56;
        }
      }
      if (!e.onGround && hazardAhead(s, e, Math.sign(e.vx) || e.face) && e.vy > 0) e.vx *= 0.8;
      fall(e); moveX(s, e); moveY(s, e);
      if (wasAir && e.onGround) { e.squash = 8; }
      if (e.squash > 0) e.squash--;
    },
  },
  // 跳ね虫: 間をおいてプレイヤーへ跳ぶ
  hopper: {
    hp: 2, w: 12, h: 12, mote: 1,
    init(e) { e.t = 30; e.face = -1; },
    update(s, e) {
      if (stunned(s, e)) return;
      if (e.onGround) {
        e.vx = approach(e.vx, 0, 0.3);
        if (--e.t <= 0 && distP(s, e) < 170) {
          e.face = Math.sign(dxP(s, e)) || e.face;
          e.vx = e.face * 1.6; e.vy = -4.8; e.t = 70; snd(s, 'hop');
        } else if (e.t < 0) e.t = 20;
      }
      fall(e); moveX(s, e); moveY(s, e);
    },
  },
  // コウモリ: 近づくと揺れながら追ってくる
  bat: {
    hp: 1, w: 12, h: 10, mote: 1, fly: true,
    init(e) { e.state = 0; e.hx = e.x; e.hy = e.y; },
    update(s, e) {
      e.t++;
      if (e.stun > 0) { e.stun--; e.vx *= 0.9; e.vy *= 0.9; moveX(s, e); moveY(s, e); return; }
      if (e.state === 0) {
        if (distP(s, e) < 115) { e.state = 1; snd(s, 'flap'); }
        e.vx = 0; e.vy = 0; return;
      }
      const tx = cx(s.p) - cx(e), ty = cy(s.p) - 6 - cy(e);
      const d = Math.hypot(tx, ty) || 1;
      e.vx = approach(e.vx, (tx / d) * 1.25, 0.06);
      e.vy = approach(e.vy, (ty / d) * 1.25 + Math.sin(e.t * 0.12) * 0.9, 0.08);
      e.face = Math.sign(e.vx) || 1;
      moveX(s, e); moveY(s, e);
    },
  },
  // 吐き茸: 止まって弧を描く弾を吐く
  spitter: {
    hp: 3, w: 14, h: 14, mote: 2,
    init(e) { e.t = 40; },
    update(s, e) {
      fall(e); moveY(s, e);
      e.face = Math.sign(dxP(s, e)) || 1;
      if (distP(s, e) < 220) {
        if (--e.t === 18) fx(s, 'charge', { x: cx(e), y: e.y });
        if (e.t <= 0) {
          e.t = 115;
          const dx = dxP(s, e);
          shoot(s, { x: cx(e), y: e.y + 2, vx: clamp(dx / 52, -3.2, 3.2), vy: -4.2, grav: 0.16, kind: 'spit', life: 220, hittable: true });
          snd(s, 'spit');
        }
      } else e.t = Math.max(e.t, 30);
    },
  },
  // 盾持ち: 前からの攻撃を盾で防ぐ。ときどき突進
  knight: {
    hp: 4, w: 12, h: 16, mote: 2,
    init(e) { e.face = -1; e.t = 60; e.state = 0; },
    block(s, e, dir, kind) {
      if (kind === 'cart') return false; // トロッコは盾ごとはね飛ばす
      if (e.state === 2) return false; // 突進後のすき
      if (dir === 'd' || dir === 'u') return false;
      const side = Math.sign(cx(s.p) - cx(e));
      if (kind === 'shot') return Math.sign(-s.lastShotVx || 0) === e.face;
      return side === e.face;
    },
    update(s, e) {
      if (stunned(s, e)) return;
      const dx = dxP(s, e), near = Math.abs(dx) < 190 && Math.abs(cy(s.p) - cy(e)) < 60;
      if (e.state === 0) { // 歩く
        if (near) e.face = Math.sign(dx) || e.face;
        e.vx = e.face * (near ? 0.6 : 0.4);
        if (e.onGround && (wallAhead(s, e, e.face) || !floorAhead(s, e, e.face) || hazardAhead(s, e, e.face))) { if (!near) e.face *= -1; e.vx = 0; }
        if (near && --e.t <= 0) { e.state = 1; e.t = 26; fx(s, 'charge', { x: cx(e), y: e.y }); }
      } else if (e.state === 1) { // ためる
        e.vx = 0;
        if (--e.t <= 0) { e.state = 3; e.t = 22; snd(s, 'dash'); }
      } else if (e.state === 3) { // 突進
        e.vx = e.face * 2.9;
        if (e.onGround && (!floorAhead(s, e, e.face) || hazardAhead(s, e, e.face))) e.vx = 0;
        if (--e.t <= 0 || e.hitWall) { e.state = 2; e.t = 40; }
      } else { // すき
        e.vx = approach(e.vx, 0, 0.2);
        if (--e.t <= 0) { e.state = 0; e.t = 110 + Math.floor(rnd(s) * 60); }
      }
      fall(e); moveX(s, e); moveY(s, e);
    },
  },
  // 鬼火: 浮かんで回り、ときどき体当たり。壁を抜ける
  wisp: {
    hp: 2, w: 10, h: 10, mote: 1, fly: true, ghost: true, light: 46,
    init(e) { e.hx = e.x; e.hy = e.y; e.t = Math.floor(e.x) % 120; e.state = 0; },
    update(s, e) {
      e.t++;
      if (e.stun > 0) { e.stun--; e.x += e.vx; e.y += e.vy; e.vx *= 0.9; e.vy *= 0.9; return; }
      if (e.state === 0) {
        const a = e.t * 0.04;
        e.x = approach(e.x, e.hx + Math.cos(a) * 22, 1.2);
        e.y = approach(e.y, e.hy + Math.sin(a * 1.3) * 12, 1.2);
        if (distP(s, e) < 150 && e.t % 130 === 0) { e.state = 1; e.k = 24; fx(s, 'charge', { x: cx(e), y: cy(e) }); }
      } else if (e.state === 1) {
        if (--e.k <= 0) {
          const tx = cx(s.p) - cx(e), ty = cy(s.p) - cy(e), d = Math.hypot(tx, ty) || 1;
          e.vx = tx / d * 2.8; e.vy = ty / d * 2.8; e.state = 2; e.k = 34; snd(s, 'whoosh');
        }
      } else if (e.state === 2) {
        e.x += e.vx; e.y += e.vy;
        if (--e.k <= 0) { e.state = 3; }
      } else {
        e.x = approach(e.x, e.hx, 1.4); e.y = approach(e.y, e.hy, 1.4);
        if (Math.abs(e.x - e.hx) < 2 && Math.abs(e.y - e.hy) < 2) e.state = 0;
      }
    },
  },
  // つらら石: 真下を通ると落ちる
  rock: {
    hp: 1, w: 10, h: 14, mote: 0, fly: true, noKnock: true,
    init(e) { e.y -= 2; e.state = 0; },
    update(s, e) {
      if (e.state === 0) {
        const p = s.p;
        if (Math.abs(cx(p) - cx(e)) < 22 && p.y > e.y && p.y - e.y < 200 && groundBelow(s, cx(e), e.y + e.h) > p.y) { e.state = 1; e.t = 18; snd(s, 'crack'); }
      } else if (e.state === 1) {
        e.shakeX = (e.t % 4 < 2) ? 1 : -1;
        if (--e.t <= 0) { e.state = 2; e.shakeX = 0; }
      } else {
        e.vy = Math.min(e.vy + 0.4, 7); moveY(s, e);
        if (e.onGround) { e.dead = true; e.gone = true; fx(s, 'rubble', { x: cx(e), y: e.y + e.h }); snd(s, 'thud'); }
      }
    },
    onHit(s, e) { if (e.state < 2) { e.state = 2; e.hp = 1; return true; } return false; },
  },
  // 火柱: 床から周期的に炎が噴き出す（倒せない）
  jet: {
    hp: 99, w: 12, h: 44, mote: 0, fly: true, noHit: true,
    init(e) { e.ph = (Math.floor(e.x / 16) * 37) % 200; e.harm = false; },
    update(s, e) {
      const c = (s.f + e.ph) % 200;
      e.phase = c < 80 ? 0 : c < 125 ? 1 : c < 175 ? 2 : 0; // 0=休み 1=予兆 2=噴出
      e.harm = e.phase === 2;
      if (c === 125 && Math.abs(cx(s.p) - cx(e)) < 300) snd(s, 'flame');
    },
  },
  // 胞子玉: 近づくとふくらんで、8方向に胞子をまく
  puff: {
    hp: 2, w: 12, h: 12, mote: 2, noKnock: true,
    init(e) { e.cd = 30; e.state = 0; },
    update(s, e) {
      fall(e); moveY(s, e);
      if (e.state === 0) {
        if (e.cd > 0) e.cd--;
        else if (distP(s, e) < 76) { e.state = 1; e.t = 42; fx(s, 'charge', { x: cx(e), y: e.y }); }
      } else if (--e.t <= 0) {
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; shoot(s, { x: cx(e), y: cy(e) - 1, vx: Math.cos(a) * 1.35, vy: Math.sin(a) * 1.35, kind: 'spore', hittable: true, life: 95, w: 6, h: 6 }); }
        snd(s, 'spit'); fx(s, 'puff', { x: cx(e), y: cy(e) });
        e.state = 0; e.cd = 140;
      }
    },
  },
  // 天井ぐも: 天井からぶら下がり、真下を通ると落ちてきて、そのあとは這って追う
  drop: {
    hp: 2, w: 12, h: 10, mote: 1,
    init(e) { e.y -= T - e.h; e.anchorY = e.y; e.state = 0; e.face = -1; },
    update(s, e) {
      if (e.state === 0) {
        if (e.stun > 0) { e.state = 1; return; }
        e.y = e.anchorY + Math.sin((s.f + e.sx * 13) * 0.05) * 1.5;
        const dx = dxP(s, e), dy = s.p.y - e.y;
        if (Math.abs(dx) < 26 && dy > 0 && dy < 160) { e.state = 1; e.vy = 0.6; snd(s, 'hop'); fx(s, 'charge', { x: cx(e), y: e.y }); }
        return;
      }
      if (stunned(s, e)) return;
      if (e.state === 1) { e.vx = 0; fall(e); moveY(s, e); if (e.onGround) { e.state = 2; e.face = Math.sign(dxP(s, e)) || -1; } return; }
      e.vx = e.face * 0.8;
      if (e.onGround && (wallAhead(s, e, e.face) || !floorAhead(s, e, e.face) || hazardAhead(s, e, e.face))) { e.face *= -1; e.vx = 0; }
      fall(e); moveX(s, e); moveY(s, e);
    },
  },
  // 金の蛍: 坑道にひとつ。近づくと逃げだし、HOT_FLEE フレームで飛び去る。さわっても痛くない。捕まえると灯の粒がたくさん
  hotaru: {
    hp: 3, w: 10, h: 10, mote: 0, fly: true, harmless: true, noKnock: true,
    init(e) { e.hx = e.x; e.hy = e.y; e.state = 0; e.t = 0; },
    update(s, e) {
      e.t++;
      if (e.state === 0) {
        e.x = e.hx + Math.cos(e.t * 0.03) * 10; e.y = e.hy + Math.sin(e.t * 0.05) * 6;
        if (distP(s, e) < HOT_NEAR) { e.state = 1; e.t = 0; e.face = -(Math.sign(dxP(s, e)) || 1); fx(s, 'hotaruFlee', { x: cx(e), y: cy(e) }); snd(s, 'whoosh'); }
        return;
      }
      // 逃げる: 主人公から遠ざかる向きへ、上下に揺れながら。壁に当たると向きを変える。斬られると少しのあいだ遅くなる
      const slow = e.stun > 0 ? 0.35 : 1; if (e.stun > 0) e.stun--;
      if (e.t % 50 === 0 && Math.abs(dxP(s, e)) < 60) e.face = -(Math.sign(dxP(s, e)) || e.face);
      e.vx = e.face * HOT_V * slow;
      e.vy = (Math.sin(e.t * 0.09) * 1.1 + clamp((e.hy - 10 - e.y) * 0.02, -0.6, 0.6)) * slow;
      moveX(s, e); if (e.hitWall) e.face *= -1;
      moveY(s, e);
      if (e.gx != null && e.x > e.gx) { e.x = e.gx; e.face = -1; }
      if (e.t % 3 === 0) fx(s, 'hotaruTrail', { x: cx(e), y: cy(e) });
      if (e.t > HOT_FLEE) { e.dead = true; e.gone = true; s.hotaruFled = true; fx(s, 'hotaruGone', { x: cx(e), y: cy(e) }); s.msg = { text: '金の蛍は飛んでいってしまった', t: 110 }; }
    },
  },
  // 壺: 割ると灯の粒やハートが出る
  jar: {
    hp: 1, w: 12, h: 12, mote: 3, harmless: true, noKnock: true,
    init(e) { },
    update(s, e) { fall(e); moveY(s, e); },
  },
};

export const SPAWN_TYPE = { l: 'slime', c: 'crawler', h: 'hopper', b: 'bat', s: 'spitter', k: 'knight', w: 'wisp', r: 'rock', f: 'jet', j: 'jar', u: 'puff', d: 'drop' };

// 天井ぐもの置き場: 岩の天井の真下で、下に4マス以上の空きと床があるところ。間をあけて n 匹まで
// 振り子の鉄球を吊るせる所: 岩の天井の下が縦に5〜8升あいていて、左右3升も同じだけあき、下は歩ける床
export function pendulumSpots(rows, start, gateX, n, avoid = []) {
  const w = Math.max(...rows.map(r => r.length)), out = [];
  const ch = (x, y) => (rows[y] && rows[y][x]) || '.';
  let last = -999;
  for (let x = start.x + 22; x < (gateX ?? w) - 12; x++) {
    if (x - last < 34 || avoid.some(a => Math.abs(a.x - x) < 8)) continue;
    for (let y = 1; y < rows.length - 7; y++) {
      if (ch(x, y) !== '.' || ch(x, y - 1) !== '#') continue;
      let floor = -1; for (let k = 5; k <= 13; k++) { if ([-1, 0, 1].every(d => ch(x + d, y + k) === '#' || ch(x + d, y + k) === '=')) { floor = k; break; } }
      if (floor < 0) continue;
      let open = true;
      for (let k = 1; k < floor && open; k++) for (let d = -2; d <= 2; d++) { const c = ch(x + d, y + k); if (c !== '.' && !(k === 0 && c === '#')) { open = false; break; } }
      if (!open) continue;
      out.push({ x, y, floor }); last = x; break;
    }
    if (out.length >= n) break;
  }
  return out;
}

// トロッコの線路を敷ける所: 平らな岩の床が CART_MIN 升以上つづき、上3升に岩・足場・トゲ・上昇気流がない。長い順に n 本（振り子の下は避ける）
export const CART_MIN = 14;
export function cartSpots(rows, start, gateX, n, pends = []) {
  const w = Math.max(...rows.map(r => r.length)), ch = (x, y) => (rows[y] && rows[y][x]) || '.', out = [];
  const x1 = (gateX ?? w) - 3;
  for (let y = 4; y < rows.length; y++) {
    let st = -1;
    for (let x = start.x + 10; x <= x1; x++) {
      const ok = x < x1 && ch(x, y) === '#' && [1, 2, 3].every(k => !'#=^v~CSB|UMNi'.includes(ch(x, y - k))) && !pends.some(q => Math.abs(q.x - x) <= 5);
      if (ok) { if (st < 0) st = x; } else if (st >= 0) { if (x - st >= CART_MIN) out.push({ x0: st, x1: x - 1, y, n: x - st }); st = -1; }
    }
  }
  return out.sort((a, b) => b.n - a.n || a.x0 - b.x0).slice(0, n).sort((a, b) => a.x0 - b.x0);
}

export function ceilingSpots(rows, start, gateX, n) {
  const w = Math.max(...rows.map(r => r.length)), out = [];
  const ch = (x, y) => (rows[y] && rows[y][x]) || '.';
  let last = -999;
  for (let x = start.x + 14; x < (gateX ?? w) - 8; x++) {
    if (x - last < 26) continue;
    for (let y = 1; y < rows.length - 6; y++) {
      if (ch(x, y) !== '.' || ch(x, y - 1) !== '#') continue;
      if (![1, 2, 3, 4].every(k => ch(x, y + k) === '.' && ch(x - 1, y + k) !== '^' && ch(x + 1, y + k) !== '^')) continue;
      let floor = -1; for (let k = 5; k <= 10; k++) { const c = ch(x, y + k); if (c === '#' || c === '=') { floor = k; break; } if (c !== '.') break; }
      if (floor < 0) continue;
      out.push({ ch: 'd', x, y }); last = x; break;
    }
    if (out.length >= n) break;
  }
  return out;
}

export function makeEnemy(type, tx, ty) {
  const d = ENEMY[type];
  const e = { type, x: tx * T + (T - d.w) / 2, y: (ty + 1) * T - d.h, w: d.w, h: d.h, vx: 0, vy: 0, hp: d.hp, t: 0, face: -1, stun: 0, flash: 0, hitId: -1, dead: false, state: 0, sx: tx, sy: ty };
  if (d.fly && type === 'rock') e.y = ty * T + 1;
  d.init(e);
  return e;
}

// sim.js — ゲームの進行（60Hz 固定・DOM 非依存）
import { T, VW, K, PHYS, TL, CH, tileAt, isSolid, overlap, moveX, moveY, touchesHazard, boxSolid, rnd, fx, snd, cx, cy, approach, clamp, shoot, groundBelow, BLINK_P } from './core.js';
import { LEVELS, RUSH } from './levels.js';
const DEF = i => (i >= 100 ? RUSH[i - 100] : LEVELS[i]);
import { ENEMY, SPAWN_TYPE, makeEnemy, ceilingSpots, pendulumSpots, cartSpots, HOT_MOTES, HOT_METER } from './enemies.js';
import { BOSS } from './bosses.js';

export { K, T };

export function parseLevel(def) {
  const rows = def.rows, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const tiles = new Uint8Array(w * h);
  const spawns = [];
  let start = null, gateX = null, boss = null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x] || '.';
    const code = CH[ch];
    if (code !== undefined) {
      tiles[y * w + x] = code;
      if (code === TL.GATE && (gateX === null || x < gateX)) gateX = x;
    } else if (ch === 'P') start = { x, y };
    else if (ch === 'K') boss = { x, y };
    else if (ch !== '.' && ch !== ' ') spawns.push({ ch, x, y });
  }
  return { w, h, tiles, spawns, start, gateX, boss };
}

const LCACHE = {};
function level(i) { return LCACHE[i] || (LCACHE[i] = parseLevel(DEF(i))); }

function newPlayer(pt, maxHp) {
  return {
    x: pt.x * T + 3, y: (pt.y + 1) * T - 14, w: 10, h: 14, vx: 0, vy: 0, face: 1,
    onGround: false, coyote: 0, jbuf: 0, airJ: 0, jumpHeld: false, dropT: 0,
    dashT: 0, dashOk: true, dashCd: 0, atkT: 0, atkCd: 0, atkDir: 's', atkId: 0, chg: 0,
    inv: 0, hurtT: 0, deadT: 0, hazT: 0, hp: maxHp, maxHp, meter: 0, fireCd: 0,
    wall: 0, wallLock: 0, lastSafe: { x: pt.x * T + 3, y: (pt.y + 1) * T - 14 }, runT: 0, landT: 0,
  };
}

export function newGame(stage, opts = {}) {
  const def = DEF(stage), L = level(stage);
  const s = {
    stage, def, L, w: L.w, h: L.h, tiles: L.tiles.slice(), broken: {}, crumbling: {},
    seed: 1000 + stage * 77 + (opts.seed || 0), f: 0, timeF: 0, in: 0, prevIn: 0, pressed: 0,
    ab: Object.assign({}, def.ab, opts.ab || {}),
    p: newPlayer(L.start, opts.maxHp || 5),
    enemies: [], projs: [], picks: [], beacons: [], signs: [], movers: [], carts: [], pends: [], drafts: [], warns: [], later: [], fx: [],
    hitstop: 0, shake: 0, arena: null, arenaT: 0, boss: null, bossDone: false, bossDeadT: 0,
    cleared: false, clearT: 0, deaths: 0, shards: 0, shardTotal: 0, relic: false, checkpoint: { x: L.start.x * T + 3, y: (L.start.y + 1) * T - 14 },
    lit: 0, msg: null, darkBoost: 0, god: !!opts.god, hard: !!opts.hard, lastShotVx: 0, hits: 0, chain: 0, chainT: 0, bestChain: 0,
  };
  let si = 0;
  for (const sp of L.spawns) {
    if (sp.ch === '*') { s.picks.push({ kind: 'shard', x: sp.x * T + 4, y: sp.y * T + 4, w: 8, h: 8, t: (sp.x * 7) % 60 }); s.shardTotal++; }
    else if (sp.ch === 'H') s.picks.push({ kind: 'relic', x: sp.x * T + 2, y: sp.y * T + 2, w: 12, h: 12, t: 0 });
    else if (sp.ch === 'o') s.picks.push({ kind: 'heart', x: sp.x * T + 3, y: sp.y * T + 4, w: 10, h: 10, t: 0 });
    else if (sp.ch === 'L') s.beacons.push({ x: sp.x * T + 2, y: (sp.y + 1) * T - 22, w: 12, h: 22, lit: false, tx: sp.x, ty: sp.y });
    else if (sp.ch === 'M' || sp.ch === 'N') { const x = sp.x * T, y = sp.y * T; const m = { v: sp.ch === 'N', x0: x, y0: y, x, y, w: 40, h: 6, dx: 0, dy: 0, ph: (sp.x * 13 + sp.y * 7) % 240 }; moverPos(m, 0); s.movers.push(m); }
    else if (sp.ch === 'U') { // 上昇気流: この升から上へ、岩にぶつかるまで
      let ty = sp.y; while (ty > 0 && !isSolid(s, sp.x, ty - 1)) ty--;
      s.drafts.push({ x: sp.x * T - 4, w: T + 8, top: ty * T, bot: (sp.y + 1) * T });
    }
    else if (sp.ch === 'i') s.signs.push({ x: sp.x * T, y: (sp.y + 1) * T - 14, w: 16, h: 14, text: '' });
  }
  s.signs.sort((a, b) => a.x - b.x).forEach((g, i) => { g.text = def.signs[i] || ''; si++; });
  s.spawnList = L.spawns.filter(sp => SPAWN_TYPE[sp.ch]);
  // ぬめり玉: 1面はいちばん奥の這い虫ひとつ、2面からは這い虫みんなと跳ね虫の半分をぬめり玉に（並びで決める。rnd は使わない）
  if (stage < 100) {
    const ground = s.spawnList.filter(sp => sp.ch === 'c' || sp.ch === 'h').sort((a, b) => a.x - b.x);
    const conv = new Set(stage === 0 ? ground.filter(sp => sp.ch === 'c').slice(-1) : ground.filter((sp, i) => sp.ch === 'c' || i % 2 === 0));
    s.spawnList = s.spawnList.map(sp => conv.has(sp) ? { ch: 'l', x: sp.x, y: sp.y } : sp);
  }
  if (stage >= 1 && stage < 100) { if (!L.dspots) L.dspots = ceilingSpots(def.rows, L.start, L.gateX, 2 + stage); s.spawnList = s.spawnList.concat(L.dspots); }
  // 振り子の鉄球（ステージ3〜5。天井から吊るされて道の上を行き来する）
  if (stage >= 2 && stage < 100) {
    if (!L.pspots) L.pspots = pendulumSpots(def.rows, L.start, L.gateX, stage === 2 ? 2 : 3, L.dspots || []);
    for (const q of L.pspots) { const len = (q.floor - 1.1) * T; s.pends.push({ ax: q.x * T + 8, ay: q.y * T, len, amp: Math.min(PEND_A, Math.asin(Math.min(1, 60 / len))), per: Math.round(PEND_F * Math.sqrt(len / 80)), ph: (q.x * 37) % PEND_F, ang: 0, bx: 0, by: 0, r: 7 }); }
    updatePends(s);
  }
  // トロッコ: 長い平らな床に2本まで
  if (stage < 100 && L.gateX !== null) {
    if (!L.cspots) L.cspots = cartSpots(def.rows, L.start, L.gateX, 2, L.pspots || []);
    for (const q of L.cspots) s.carts.push({ cart: true, a: q.x0 * T + 4, b: (q.x1 + 1) * T - 4 - CART_W, x: q.x0 * T + 4, y: q.y * T - CART_H, w: CART_W, h: CART_H, v: 0, dir: 1, st: 'idle', t: 0, wait: false, hits: new Map(), dx: 0, dy: 0 });
  }
  // 水晶の鉱脈: 足場の列ごとに、ひとつおきに明滅する水晶の足場にする（位相は列の並びで決める。rnd は使わない）
  if (stage === 1) {
    s.blink = new Int16Array(s.w * s.h).fill(-1); let run = 0;
    for (let ty = 0; ty < s.h; ty++) for (let tx = 0; tx < s.w; tx++) {
      if (s.tiles[ty * s.w + tx] !== TL.ONEWAY || (tx > 0 && s.tiles[ty * s.w + tx - 1] === TL.ONEWAY)) continue;
      const ph = run++ % 2 ? BLINK_P / 2 : 0;
      for (let x = tx; x < s.w && s.tiles[ty * s.w + x] === TL.ONEWAY; x++) s.blink[ty * s.w + x] = ph;
    }
    s.blinkRuns = run;
  }
  // 金の蛍: 道のりのまん中あたりの敵の場所の、2升上（空いていれば）。場所は坑道の番号で決まる（rnd は使わない）
  if (stage < 100 && L.gateX !== null) {
    const x0 = L.start.x + 25, x1 = L.gateX - 12;
    const cand = s.spawnList.filter(sp => SPAWN_TYPE[sp.ch] !== 'jar' && sp.x > x0 && sp.x < x1).sort((a, b) => a.x - b.x);
    if (cand.length) {
      const sp = cand[Math.floor(cand.length * (0.4 + ((stage * 7 + 3) % 5) * 0.06))];
      let y = sp.y; for (let k = 0; k < 2 && y > 1 && !isSolid(s, sp.x, y - 1) && !isSolid(s, sp.x, y - 2); k++) y--;
      s.hotaruAt = { x: sp.x, y, gx: L.gateX };
    }
  }
  spawnEnemies(s, true);
  return s;
}
export const PEND_F = 160, PEND_A = 1.05;
function updatePends(s) {
  for (const q of s.pends) { q.ang = q.amp * Math.sin((s.f + q.ph) * Math.PI * 2 / q.per); q.bx = q.ax + Math.sin(q.ang) * q.len; q.by = q.ay + Math.cos(q.ang) * q.len; }
}

function spawnEnemies(s, first) {
  // 壺は一度割れたら戻らない
  const keepJars = first ? null : new Set(s.enemies.filter(e => e.type === 'jar' && !e.dead).map(e => e.sx + ',' + e.sy));
  const broken = s.brokenJars || (s.brokenJars = new Set());
  s.enemies = [];
  for (const sp of s.spawnList) {
    const type = SPAWN_TYPE[sp.ch];
    if (type === 'jar' && broken.has(sp.x + ',' + sp.y)) continue;
    const e = makeEnemy(type, sp.x, sp.y);
    if (s.hard && e.hp > 1) e.hp = Math.ceil(e.hp * 1.5);
    s.enemies.push(e);
  }
  if (s.hotaruAt && !s.hotaruGot && !s.hotaruFled) { const e = makeEnemy('hotaru', s.hotaruAt.x, s.hotaruAt.y); e.gx = (s.hotaruAt.gx - 1) * T; s.enemies.push(e); }
}

export function step(s, input) {
  s.fx = [];
  s.pressed = input & ~s.prevIn; s.prevIn = input; s.in = input;
  if (s.cleared) { s.clearT++; return; }
  if (s.hitstop > 0) { s.hitstop--; return; }
  if (s.chainT > 0 && --s.chainT <= 0) { if (s.chain >= 3) fx(s, 'chainEnd', { n: s.chain }); s.chain = 0; }
  s.f++;
  if (!s.bossDone) s.timeF++;
  if (s.shake > 0) s.shake--;
  if (s.msg && --s.msg.t <= 0) s.msg = null;

  for (let i = s.later.length - 1; i >= 0; i--) { const l = s.later[i]; if (--l.t <= 0) { s.later.splice(i, 1); l.f(); } }
  for (let i = s.warns.length - 1; i >= 0; i--) if (--s.warns[i].t <= 0) s.warns.splice(i, 1);

  updateMovers(s);
  if (s.carts.length) updateCarts(s);
  if (s.pends.length) updatePends(s);
  updatePlayer(s);
  updateTiles(s);
  for (const e of s.enemies) if (!e.dead) { if (e.flash > 0) e.flash--; ENEMY[e.type].update(s, e); }
  const b = s.boss;
  if (b && !b.dead && s.arenaT > 70) { if (b.flash > 0) b.flash--; BOSS[b.type].update(s, b); clampBoss(s, b); }
  updateProjs(s);
  updatePicks(s);
  combat(s);
  checkArena(s);
  if (s.bossDone) {
    s.bossDeadT++;
    if (s.bossDeadT % 8 === 0 && s.bossDeadT < 80) fx(s, 'boom', { x: cx(b) + (rnd(s) - 0.5) * b.w, y: cy(b) + (rnd(s) - 0.5) * b.h });
    if (s.bossDeadT === 80) { fx(s, 'bigboom', { x: cx(b), y: cy(b) }); snd(s, 'bossdie'); s.shake = 20; }
    if (s.bossDeadT >= 170) s.cleared = true;
  }
  for (let i = s.enemies.length - 1; i >= 0; i--) if (s.enemies[i].gone) s.enemies.splice(i, 1);
}

// ---------------- プレイヤー ----------------
function touchingWall(s, p, dir) {
  const x = dir > 0 ? p.x + p.w : p.x - 1;
  return boxSolid(s, x, p.y + 2, 1, p.h - 6);
}

function updatePlayer(s) {
  const p = s.p, I = s.in, P = s.pressed, ab = s.ab;
  if (p.deadT > 0) { if (--p.deadT === 0) { if (s.def.rush) s.rushFail = true; else respawn(s); } return; }
  if (p.hazT > 0) {
    if (--p.hazT === 0) { p.x = p.lastSafe.x; p.y = p.lastSafe.y; p.vx = p.vy = 0; p.inv = Math.max(p.inv, 50); p.dashT = 0; }
    return;
  }
  if (p.inv > 0) p.inv--;
  if (p.hurtT > 0) p.hurtT--;
  if (p.atkCd > 0) p.atkCd--;
  if (p.fireCd > 0) p.fireCd--;
  if (p.dashCd > 0) p.dashCd--;
  if (p.dropT > 0) p.dropT--;
  if (p.landT > 0) p.landT--;
  const dir = ((I & K.R) ? 1 : 0) - ((I & K.L) ? 1 : 0);
  if (P & K.J) p.jbuf = PHYS.buf; else if (p.jbuf > 0) p.jbuf--;

  // 攻撃
  if ((P & K.A) && p.atkCd === 0 && p.hurtT === 0) {
    p.atkT = 14; p.atkCd = 17; p.atkId++;
    p.atkDir = (I & K.U) ? 'u' : ((I & K.D) && !p.onGround) ? 'd' : 's';
    snd(s, 'slash');
    fx(s, 'slash', { dir: p.atkDir });
  }
  if (p.atkT > 0) p.atkT--;
  // 溜め斬り: 攻撃を押し続けて（ふつうの斬りのあと CHG_FULL フレーム）離すと、まわりを一周する斬り（3の傷）
  if ((I & K.A) && p.atkT === 0 && p.dashT === 0 && p.hurtT === 0) {
    if (p.chg < CHG_FULL) { p.chg++; if (p.chg === CHG_FULL) { snd(s, 'chgFull'); fx(s, 'chgFull'); } }
  } else if (!(I & K.A)) {
    if (p.chg >= CHG_FULL && p.hurtT === 0) {
      p.atkT = SPIN_T; p.atkCd = SPIN_T + 4; p.atkId++; p.atkDir = 'spin'; p.dashT = 0;
      if (!p.onGround && p.vy > -1) p.vy = -1.6; // 空中ではふわっと
      s.spins = (s.spins || 0) + 1;
      snd(s, 'spin'); fx(s, 'spin', { x: cx(p), y: cy(p) }); s.hitstop = Math.max(s.hitstop, 2);
    }
    p.chg = 0;
  }
  // 灯華: ゲージ満タンで ↓＋灯弾 → 画面の敵みんなに当て、敵の弾を消す
  if ((P & K.F) && (I & K.D) && p.fireCd === 0 && p.meter >= TOUKA_COST && p.hurtT === 0) touka(s);
  // 灯弾
  else if ((P & K.F) && p.fireCd === 0 && p.meter >= 33 && p.hurtT === 0) {
    p.meter -= 33; p.fireCd = 20;
    shoot(s, { x: cx(p) + p.face * 8, y: cy(p) - 1, w: 10, h: 8, vx: p.face * 5.2, kind: 'light', from: 'player', dmg: 2, life: 60 });
    s.lastShotVx = p.face; snd(s, 'shot');
  }

  const wasGround = p.onGround;
  if (p.dashT > 0) {
    p.dashT--;
    p.vx = p.face * PHYS.dashV; p.vy = 0;
    if (p.dashT === 0) p.vx = p.face * PHYS.run;
    if (p.dashT % 2 === 0) fx(s, 'after', {});
  } else {
    if (ab.dash && (P & K.S) && (I & K.D) && !p.onGround && !p.plunge && p.dashOk && p.hurtT === 0) { // 急降下
      p.plunge = true; p.plungeY = p.y; p.dashOk = false; p.dashCd = PHYS.dashCd; p.atkT = 0; p.wallLock = 0; p.jumpHeld = false; p.boost = false; p.vx = 0; p.vy = PLUNGE_V;
      s.plunges = (s.plunges || 0) + 1; snd(s, 'dash'); fx(s, 'plunge', {});
    }
    if (ab.dash && !p.plunge && (P & K.S) && p.dashOk && p.dashCd === 0 && p.hurtT === 0) {
      if (dir) p.face = dir;
      p.dashT = PHYS.dashT; p.dashOk = false; p.dashCd = PHYS.dashCd; p.atkT = 0; p.wallLock = 0;
      p.vy = 0; p.jumpHeld = false;
      snd(s, 'dash');
    }
    if (p.dashT === 0) {
      // 横の動き
      if (p.hurtT > 0) { p.vx = approach(p.vx, 0, 0.08); }
      else if (p.wallLock > 0) { p.wallLock--; }
      else {
        const acc = p.onGround ? PHYS.acc : PHYS.air;
        if (dir) {
          if (Math.abs(p.vx) <= PHYS.run || Math.sign(p.vx) !== dir) p.vx = clamp(p.vx + dir * acc, -PHYS.run, PHYS.run);
          else p.vx = approach(p.vx, dir * PHYS.run, 0.12);
          if (p.atkT === 0) p.face = dir;
        } else p.vx = approach(p.vx, 0, p.onGround ? PHYS.dec : PHYS.air * 0.7);
      }
      // 重力
      const g = (p.vy < 0 && (((I & K.J) && p.jumpHeld) || p.boost)) ? PHYS.g : PHYS.gFall;
      if (p.vy >= 0) p.boost = false;
      p.vy = Math.min(p.vy + g, PHYS.maxFall);
      // 上昇気流: 柱の中では吹き上げられる（上の端に近いほど弱く、ふわっと浮く）
      p.inDraft = false;
      for (const d of s.drafts) {
        const pc = p.x + p.w / 2;
        if (pc < d.x || pc > d.x + d.w || p.y + p.h < d.top || p.y > d.bot) continue;
        const k = Math.min(1, (p.y - d.top) / 40);
        p.vy = Math.max(p.vy - 0.42 - 0.55 * k, -3.4 * Math.max(0.25, k)); p.inDraft = true; p.dashOk = true;
        if (s.f % 5 === 0) fx(s, 'draft', {});
      }
      // 壁はりつき
      p.wall = 0;
      if (ab.wall && !p.onGround && p.hurtT === 0) {
        if (dir && touchingWall(s, p, dir) && p.vy > 0) { p.wall = dir; if (p.vy > PHYS.wallSlide) p.vy = PHYS.wallSlide; if (s.f % 6 === 0) fx(s, 'wallDust', {}); }
      }
      // ジャンプ
      if (p.jbuf > 0 && p.hurtT === 0) {
        const onOneway = p.onGround && p.groundCode === TL.ONEWAY;
        if (onOneway && (I & K.D)) { p.dropT = 12; p.jbuf = 0; p.onGround = false; p.y += 1; }
        else if (p.onGround || p.coyote > 0) {
          if (p.mover && p.mover.cart && p.mover.st === 'run') p.vx += p.mover.dir * p.mover.v * CART_JUMP; // トロッコの勢い
          p.vy = PHYS.jump; p.jbuf = 0; p.coyote = 0; p.onGround = false; p.jumpHeld = true; snd(s, 'jump'); fx(s, 'jumpDust', {});
        } else if (ab.wall && (p.wall || touchingWall(s, p, 1) || touchingWall(s, p, -1))) {
          const wd = p.wall || (touchingWall(s, p, 1) ? 1 : -1);
          p.vx = -wd * PHYS.wallJx; p.vy = PHYS.wallJy; p.face = -wd; p.wallLock = PHYS.wallLock; p.jbuf = 0; p.jumpHeld = true; p.wall = 0;
          p.dashOk = true; snd(s, 'jump'); fx(s, 'wallKick', { dir: wd });
        } else if (ab.djump && p.airJ > 0) {
          p.vy = PHYS.djump; p.airJ--; p.jbuf = 0; p.jumpHeld = true; snd(s, 'djump'); fx(s, 'djump', {});
        } else if (P & K.J) { p.glideOk = true; p.jbuf = 0; } // 灯の羽衣: 跳べないときに空中でジャンプを押すと滑空の構え
      }
      if (!(I & K.J) && p.jumpHeld) { if (p.vy < PHYS.cut) p.vy = PHYS.cut; p.jumpHeld = false; }
      if (p.vy >= 0) p.jumpHeld = false;
    }
  }

  if (p.plunge) {
    if (p.vy < 0 || p.hurtT > 0 || p.inDraft) p.plunge = false;
    else {
      p.vx = 0; p.vy = PLUNGE_V; p.wall = 0;
      if (s.f % 2 === 0) fx(s, 'after', {});
      // 壊せる岩は突き抜ける
      const ty = Math.floor((p.y + p.h + p.vy) / T), x0 = Math.floor(p.x / T), x1 = Math.floor((p.x + p.w - 0.001) / T);
      for (let tx = x0; tx <= x1; tx++) if (tileAt(s, tx, ty) === TL.BREAK) { s.tiles[ty * s.w + tx] = TL.EMPTY; fx(s, 'breakWall', { x: tx * T + 8, y: ty * T + 8 }); snd(s, 'break'); s.shake = Math.max(s.shake, 3); }
    }
  }
  // 灯の羽衣: 構えてからジャンプを押し続けると、ゲージを使ってゆっくり落ちる
  if (!(I & K.J) || p.onGround) p.glideOk = false;
  const wasGlide = p.gliding;
  p.gliding = !!(p.glideOk && !p.onGround && p.vy > 0 && p.meter > 0 && !p.plunge && p.dashT === 0 && p.hurtT === 0 && !p.wall && !p.inDraft);
  if (p.gliding) {
    p.vy = Math.max(GLIDE_V, p.vy - 0.5); p.meter = Math.max(0, p.meter - GLIDE_COST); s.glideF = (s.glideF || 0) + 1;
    if (!wasGlide) { fx(s, 'glideOn', {}); snd(s, 'glide'); }
    if (s.f % 3 === 0) fx(s, 'glide', {});
  }
  moveX(s, p);
  const oldB = p.y + p.h;
  moveY(s, p, p.dropT > 0);
  landMover(s, p, oldB);
  if (p.bonk && p.dashT === 0) p.jumpHeld = false;
  if (p.onGround) {
    p.coyote = PHYS.coyote; p.airJ = 1; p.dashOk = true;
    if (!wasGround) { p.landT = 6; snd(s, 'land'); fx(s, 'landDust', {}); }
    if (p.plunge) { p.plunge = false; quake(s); }
    const gc = p.groundCode;
    if (gc === TL.SPRING) { p.vy = PHYS.spring; p.onGround = false; p.jumpHeld = false; p.boost = true; p.airJ = 1; snd(s, 'spring'); fx(s, 'spring', {}); }
    // 崩れる床
    const ty = p.groundRow, x0 = Math.floor(p.x / T), x1 = Math.floor((p.x + p.w - 0.001) / T);
    let safe = true;
    for (let tx = x0; tx <= x1; tx++) {
      const c = tileAt(s, tx, ty), idx = ty * s.w + tx;
      if (c === TL.CRUMBLE && !(s.crumbling[idx] > 0) && !(s.broken[idx] > 0)) { s.crumbling[idx] = 26; snd(s, 'crumble'); }
      if (c !== TL.SOLID) safe = false;
    }
    // 安全な場所を覚える（トゲに落ちたときの戻り先）
    if (safe && gc === TL.SOLID && p.hurtT === 0) {
      const lx = Math.floor((p.x - 10) / T), rx = Math.floor((p.x + p.w + 10) / T);
      if (isSolid(s, lx, ty) && isSolid(s, rx, ty) && !touchesHazard(s, { x: p.x - 12, y: p.y, w: p.w + 24, h: p.h + 2 })) p.lastSafe = { x: p.x, y: p.y };
    }
  } else if (p.coyote > 0) p.coyote--;

  // 足元のトゲ・液体・落下
  if (p.y > s.h * T + 20 || touchesHazard(s, { x: p.x + 2, y: p.y + 2, w: p.w - 4, h: p.h - 3 })) hurt(s, 1, cx(p), true);
  // 立て札
  s.nearSign = null;
  for (const g of s.signs) if (Math.abs(cx(g) - cx(p)) < 26 && Math.abs(cy(g) - cy(p)) < 24) s.nearSign = g;
  // 灯台
  for (const bc of s.beacons) if (overlap(p, bc)) {
    if (!bc.lit) {
      bc.lit = true; s.lit++; snd(s, 'beacon'); fx(s, 'beacon', { x: cx(bc), y: bc.y + 4 });
      s.msg = { text: '灯台に火をともした（ここから再開・体力回復）', t: 150 };
    }
    if (s.checkpoint.bx !== bc.x) { s.checkpoint = { x: bc.x + 1, y: bc.y + bc.h - 14, bx: bc.x }; }
    if (p.hp < p.maxHp && s.f % 20 === 0) { p.hp++; snd(s, 'heal'); }
  }
}

export function hurt(s, dmg, srcX, haz) {
  const p = s.p;
  if (p.deadT || p.hazT) return;
  if (s.god && !haz) return;
  if (p.inv > 0 && !haz) return;
  p.plunge = false;
  if (!(p.inv > 0 && haz) && !s.god) p.hp -= dmg;
  s.hitstop = 7; s.shake = 12; snd(s, 'hurt'); fx(s, 'hurt', { x: cx(p), y: cy(p) });
  if (s.chain >= 3) fx(s, 'chainEnd', { n: s.chain, broken: true });
  s.chain = 0; s.chainT = 0;
  p.dashT = 0; p.atkT = 0; p.chg = 0;
  if (p.hp <= 0) { p.hp = 0; p.deadT = 90; s.deaths++; snd(s, 'die'); fx(s, 'die', { x: cx(p), y: cy(p) }); return; }
  if (haz) { p.hazT = 26; p.vx = p.vy = 0; }
  else { p.inv = 75; p.hurtT = 16; p.vx = (cx(p) < srcX ? -1 : 1) * 2.8; p.vy = -3; }
}

// 動く足場: 上からだけ乗れる板。ゆっくり行き来し、乗っている者を運ぶ
function moverPos(m, t) { const k = Math.sin((t + m.ph) * Math.PI * 2 / 240); m.x = m.v ? m.x0 : m.x0 + k * 44; m.y = m.v ? m.y0 + k * 36 : m.y0; }
function updateMovers(s) {
  const p = s.p, t = s.f;
  for (const m of s.movers) { const ox = m.x, oy = m.y; moverPos(m, t); m.dx = m.x - ox; m.dy = m.y - oy; }
  if (p.mover && !p.mover.cart && !p.deadT && !p.hazT) { const m = p.mover; const vx = p.vx; p.vx = m.dx; moveX(s, p); p.vx = vx; p.y = m.y - p.h; }
}
// トロッコ: 乗って CART_WAIT フレームで走りだし、線路の端まで一気に進む。ぶつかった敵をはね飛ばす。走っている間に跳ぶと勢いがのる
export const CART_W = 34, CART_H = 13, CART_V = 3.5, CART_ACC = 0.07, CART_WAIT = 14, CART_DMG = 3, CART_JUMP = 0.75;
function updateCarts(s) {
  const p = s.p;
  for (const c of s.carts) {
    const ride = p.mover === c && !p.deadT && !p.hazT; c.dx = 0;
    if (c.st === 'idle') {
      if (!ride) { c.t = 0; c.wait = false; if (c.x !== c.a && Math.abs(cx(p) - c.x) > 420) c.x = c.a; continue; } // 遠くへ行ったら始めの端にもどる
      if (c.wait || ++c.t < CART_WAIT) { p.y = c.y - p.h; continue; }
      c.st = 'run'; c.v = 0.3; c.dir = c.x < (c.a + c.b) / 2 ? 1 : -1; c.hits = new Map(); s.cartRides = (s.cartRides || 0) + 1;
      snd(s, 'cartGo'); fx(s, 'cartGo', { x: cx(c), y: c.y + c.h });
    }
    c.v = Math.min(CART_V, c.v + CART_ACC);
    const x0 = c.x; c.x = clamp(c.x + c.dir * c.v, c.a, c.b); c.dx = c.x - x0;
    if (ride) { const vx = p.vx; p.vx = c.dx; moveX(s, p); p.vx = vx; p.y = c.y - p.h; }
    if (s.f % 9 === 0) snd(s, 'cartRoll');
    if (s.f % 3 === 0) fx(s, 'cartRun', { x: c.dir > 0 ? c.x + 4 : c.x + c.w - 4, y: c.y + c.h, dir: c.dir, v: c.v, ride });
    if (c.v > 1.2) for (const e of [...s.enemies]) {
      if (e.dead || s.f - (c.hits.get(e) ?? -99) < 14 || e.hittable === false || e.type === 'hotaru' || (ENEMY[e.type] || {}).noHit) continue;
      if (e.x + e.w < c.x - 3 || e.x > c.x + c.w + 3 || e.y + e.h < c.y - 4 || e.y > c.y + c.h) continue;
      c.hits.set(e, s.f); s.cartHits = (s.cartHits || 0) + 1;
      if (ride) p.inv = Math.max(p.inv, 24);
      hitEnemy(s, e, CART_DMG, 'b', 'cart');
      if (!e.dead) { e.vx = c.dir * 4; e.vy = -3; } fx(s, 'cartHit', { x: cx(e), y: cy(e), dir: c.dir }); s.shake = Math.max(s.shake, 5);
    }
    if ((c.dir > 0 && c.x >= c.b) || (c.dir < 0 && c.x <= c.a)) {
      c.st = 'idle'; c.t = 0; c.wait = true; c.v = 0; s.shake = Math.max(s.shake, 5); snd(s, 'cartStop'); fx(s, 'cartStop', { x: c.dir > 0 ? c.x + c.w : c.x, y: c.y + 6 });
    }
  }
}
function landMover(s, p, oldB) {
  p.mover = null;
  if (p.onGround || p.vy < 0 || p.dropT > 0) return;
  for (const m of s.carts.length ? s.movers.concat(s.carts) : s.movers) {
    if (p.x + p.w <= m.x + 1 || p.x >= m.x + m.w - 1) continue;
    const top = m.y;
    if (oldB <= top + 1.5 + Math.max(0, -m.dy) && p.y + p.h >= top - 0.01) {
      p.y = top - p.h; p.vy = 0; p.onGround = true; p.groundCode = TL.ONEWAY; p.groundRow = -99; p.mover = m;
      return;
    }
  }
}
function respawn(s) {
  const p = s.p, c = s.checkpoint;
  const np = newPlayer({ x: 0, y: 0 }, p.maxHp);
  Object.assign(p, np, { x: c.x, y: c.y, lastSafe: { x: c.x, y: c.y }, meter: p.meter, face: 1, inv: 40 });
  s.projs = []; s.warns = []; s.later = [];
  if (s.arena && !s.bossDone) { s.arena = null; s.boss = null; s.arenaT = 0; s.darkBoost = 0; }
  spawnEnemies(s, false);
  s.broken = {}; s.crumbling = {};
  for (const c of s.carts) { c.x = c.a; c.st = 'idle'; c.v = 0; c.t = 0; c.wait = false; }
  fx(s, 'respawn', { x: cx(p), y: cy(p) });
}

// ---------------- タイル ----------------
function updateTiles(s) {
  for (const k in s.crumbling) {
    if (--s.crumbling[k] <= 0) { delete s.crumbling[k]; s.broken[k] = 200; const i = +k; fx(s, 'crumbleBreak', { x: (i % s.w) * T + 8, y: Math.floor(i / s.w) * T + 8 }); }
  }
  for (const k in s.broken) {
    if (--s.broken[k] <= 0) {
      const i = +k, tx = i % s.w, ty = Math.floor(i / s.w);
      if (overlap(s.p, { x: tx * T, y: ty * T, w: T, h: T })) s.broken[k] = 20;
      else delete s.broken[k];
    }
  }
}

// ---------------- 弾 ----------------
function updateProjs(s) {
  const p = s.p;
  for (const q of s.projs) {
    q.t++;
    if (q.home) {
      const tx = cx(p) - (q.x + q.w / 2), ty = cy(p) - (q.y + q.h / 2), d = Math.hypot(tx, ty) || 1;
      q.vx += tx / d * q.home; q.vy += ty / d * q.home;
      const sp = Math.hypot(q.vx, q.vy); if (sp > 1.6) { q.vx *= 1.6 / sp; q.vy *= 1.6 / sp; }
    }
    q.vy += q.grav;
    q.x += q.vx; q.y += q.vy;
    if (--q.life <= 0) q.dead = true;
    if (q.kind === 'wave') {
      // 地面を這う衝撃波
      const gy = groundBelow(s, q.x + q.w / 2, q.y);
      if (gy - (q.y + q.h) > 4) q.dead = true;
    }
    if (q.solid && boxSolid(s, q.x, q.y, q.w, q.h)) {
      q.dead = true;
      fx(s, q.from === 'player' ? 'lightPop' : 'pop', { x: q.x + q.w / 2, y: q.y + q.h / 2, kind: q.kind });
      // 灯弾で壊せる壁を壊す
      if (q.from === 'player') breakAt(s, q.x + (q.vx > 0 ? q.w + 2 : -2), q.y + q.h / 2);
    }
  }
  s.projs = s.projs.filter(q => !q.dead);
}

function breakAt(s, x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tileAt(s, tx, ty) === TL.BREAK) {
    s.tiles[ty * s.w + tx] = TL.EMPTY; fx(s, 'breakWall', { x: tx * T + 8, y: ty * T + 8 }); snd(s, 'break'); return true;
  }
  return false;
}

// ---------------- 拾い物 ----------------
function updatePicks(s) {
  const p = s.p;
  for (const k of s.picks) {
    k.t++;
    if (k.kind === 'mote') {
      k.vy = Math.min((k.vy || 0) + 0.15, 3); k.vx = (k.vx || 0) * 0.96;
      const d = Math.hypot(cx(p) - cx(k), cy(p) - cy(k));
      if (k.t > 20 && d < 60) { k.vx += (cx(p) - cx(k)) / d * 0.5; k.vy += (cy(p) - cy(k)) / d * 0.5; }
      k.x += k.vx; k.y += k.vy;
      if (boxSolid(s, k.x, k.y, k.w, k.h)) { k.y -= k.vy; k.vy = 0; k.vx *= 0.7; }
      if (k.t > 400) k.gone = true;
    }
    if (k.kind === 'heart' && k.loose) {
      k.vy = Math.min((k.vy || 0) + 0.2, 3); k.y += k.vy;
      if (boxSolid(s, k.x, k.y, k.w, k.h)) { k.y -= k.vy; k.vy = 0; }
    }
    if (p.deadT || p.hazT) continue;
    if (overlap(p, k)) {
      k.gone = true;
      if (k.kind === 'shard') { s.shards++; snd(s, 'shard'); fx(s, 'sparkle', { x: cx(k), y: cy(k), color: '#ffd76a' }); }
      else if (k.kind === 'relic') { s.relic = true; p.maxHp++; p.hp = p.maxHp; snd(s, 'relic'); fx(s, 'sparkle', { x: cx(k), y: cy(k), color: '#9ff', big: true }); s.msg = { text: '古いランタンを見つけた！（最大体力 +1）', t: 180 }; }
      else if (k.kind === 'heart') { if (p.hp < p.maxHp) p.hp++; snd(s, 'heal'); fx(s, 'sparkle', { x: cx(k), y: cy(k), color: '#ff7a8a' }); }
      else if (k.kind === 'mote') { p.meter = Math.min(99, p.meter + 6); snd(s, 'mote'); }
    }
  }
  s.picks = s.picks.filter(k => !k.gone);
}

function dropMotes(s, e, n) {
  for (let i = 0; i < n; i++) s.picks.push({ kind: 'mote', x: cx(e) - 3, y: cy(e) - 3, w: 6, h: 6, vx: (rnd(s) - 0.5) * 3, vy: -1.5 - rnd(s) * 2, t: 0 });
}

// ---------------- 戦い ----------------
export const CHG_FULL = 40, SPIN_T = 18;
export function attackBox(p) {
  if (p.atkDir === 'spin') return p.atkT >= 3 && p.atkT <= 15 ? { x: p.x - 26, y: p.y - 16, w: p.w + 52, h: p.h + 24 } : null;
  if (p.atkT < 4 || p.atkT > 12) return null;
  if (p.atkDir === 'u') return { x: p.x - 6, y: p.y - 20, w: p.w + 12, h: 22 };
  if (p.atkDir === 'd') return { x: p.x - 6, y: p.y + p.h - 4, w: p.w + 12, h: 22 };
  return p.face > 0 ? { x: p.x + p.w - 2, y: p.y - 4, w: 22, h: 20 } : { x: p.x - 20, y: p.y - 4, w: 22, h: 20 };
}

function pogo(s) {
  const p = s.p;
  p.vy = PHYS.pogo; p.airJ = 1; p.dashOk = true; p.jumpHeld = false; p.dashT = 0; p.boost = true;
}

function combat(s) {
  const p = s.p;
  if (p.deadT || p.hazT) return;
  const hb = attackBox(p);
  if (hb && p.atkHitTiles !== p.atkId) {
    // 壊せる壁・下突きでトゲを踏む
    let tileHit = false;
    const x0 = Math.floor(hb.x / T), x1 = Math.floor((hb.x + hb.w - 0.001) / T), y0 = Math.floor(hb.y / T), y1 = Math.floor((hb.y + hb.h - 0.001) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const c = tileAt(s, tx, ty);
      if (c === TL.BREAK) { s.tiles[ty * s.w + tx] = TL.EMPTY; fx(s, 'breakWall', { x: tx * T + 8, y: ty * T + 8 }); snd(s, 'break'); tileHit = true; }
      if (p.atkDir === 'd' && (c === TL.SPIKE || c === TL.LIQUID) && ty * T + 8 < hb.y + hb.h) { pogo(s); fx(s, 'spark', { x: cx(p), y: p.y + p.h + 6 }); snd(s, 'clang'); p.atkHitTiles = p.atkId; tileHit = true; }
    }
    if (tileHit) p.atkHitTiles = p.atkId;
  }
  for (const q of s.pends) {
    const bb = { x: q.bx - q.r, y: q.by - q.r, w: q.r * 2, h: q.r * 2 };
    if (hb && p.atkDir === 'd' && p.atkHitTiles !== p.atkId && overlap(hb, bb)) { pogo(s); p.atkHitTiles = p.atkId; fx(s, 'spark', { x: q.bx, y: q.by - q.r }); snd(s, 'clang'); continue; }
    if (overlap({ x: p.x + 2, y: p.y + 2, w: p.w - 4, h: p.h - 3 }, bb)) hurt(s, 1, q.bx);
  }
  const targets = s.enemies.slice();
  const b = s.boss;
  if (b && !b.dead && s.arenaT > 70) targets.push(b);
  for (const e of targets) {
    if (e.dead) continue;
    const def = e.isBoss ? BOSS[e.type] : ENEMY[e.type];
    if (hb && e.hitId !== p.atkId && !def.noHit && e.hittable !== false && overlap(hb, e)) {
      e.hitId = p.atkId;
      hitEnemy(s, e, p.atkDir === 'spin' ? 3 : 1, p.atkDir, 'slash');
    }
    if (p.plunge && !def.noHit && e.hittable !== false && overlap({ x: p.x - 2, y: p.y + p.h - 6, w: p.w + 4, h: 10 }, e)) {
      p.plunge = false; s.stomps = (s.stomps || 0) + 1;
      hitEnemy(s, e, e.isBoss ? 1 : 2, 'q', 'stomp'); pogo(s); p.inv = Math.max(p.inv, 12);
      fx(s, 'stomp', { x: cx(p), y: p.y + p.h }); snd(s, 'quake'); s.shake = Math.max(s.shake, 4);
      continue;
    }
    const harm = e.harm !== undefined ? e.harm : !def.harmless;
    if (harm && overlap({ x: p.x + 1, y: p.y + 2, w: p.w - 2, h: p.h - 2 }, e)) hurt(s, 1, cx(e));
    if (e.boxes) for (const bx of e.boxes) if (overlap(p, bx)) hurt(s, 1, cx(e));
  }
  // 弾
  for (const q of s.projs) {
    if (q.dead) continue;
    if (q.from === 'player') {
      for (const e of targets) {
        if (e.dead) continue;
        const def = e.isBoss ? BOSS[e.type] : ENEMY[e.type];
        if (def.noHit || e.hittable === false) continue;
        if (overlap(q, e)) { q.dead = true; fx(s, 'lightPop', { x: q.x + q.w / 2, y: q.y + q.h / 2 }); hitEnemy(s, e, q.dmg, 's', 'shot'); break; }
      }
      for (const o of s.projs) if (o.hittable && !o.dead && overlap(q, o)) { o.dead = true; q.dead = true; fx(s, 'pop', { x: o.x + o.w / 2, y: o.y + o.h / 2, kind: o.kind }); }
    } else {
      if (hb && q.hittable && overlap(hb, q) && (p.atkDir === 's' || p.atkDir === 'spin')) { // 灯返し: 横に斬ると弾が灯をまとって跳ね返る
        const sp = Math.max(2.6, Math.hypot(q.vx, q.vy)) * 1.35;
        q.from = 'player'; q.vx = p.face * sp; q.vy = Math.max(-1, Math.min(1, q.vy * 0.2)); q.grav = 0; q.home = 0; q.life = 90; q.dmg = 2; q.solid = true; q.hittable = false; q.refl = true; q.t = 0;
        s.reflects = (s.reflects || 0) + 1; s.hitstop = Math.max(s.hitstop, 4);
        snd(s, 'clang'); fx(s, 'reflect', { x: q.x + q.w / 2, y: q.y + q.h / 2 }); continue;
      }
      if (hb && q.hittable && overlap(hb, q)) { q.dead = true; fx(s, 'pop', { x: q.x + q.w / 2, y: q.y + q.h / 2, kind: q.kind }); snd(s, 'hit'); if (p.atkDir === 'd') pogo(s); continue; }
      if (q.t > 2 && overlap({ x: p.x + 2, y: p.y + 2, w: p.w - 4, h: p.h - 3 }, q)) {
        hurt(s, q.dmg, q.x + q.w / 2);
        if (!q.noHit) q.dead = true;
      }
    }
  }
}

function hitEnemy(s, e, dmg, dir, kind) {
  const p = s.p, def = e.isBoss ? BOSS[e.type] : ENEMY[e.type];
  if (def.block && def.block(s, e, dir, kind)) {
    fx(s, 'spark', { x: cx(e) + Math.sign(cx(p) - cx(e)) * 8, y: cy(e) }); snd(s, 'clang');
    if (kind === 'slash') { p.vx = -p.face * 2.4; }
    return false;
  }
  if (def.onHit && def.onHit(s, e)) { snd(s, 'hit'); if (dir === 'd' && kind === 'slash') pogo(s); return true; }
  e.hp -= dmg; e.flash = 8; s.hits++;
  // 連撃: 傷を受けずに続けて当てるほど灯がたまる
  s.chain++; s.chainT = 150; s.bestChain = Math.max(s.bestChain, s.chain);
  if (s.chain >= 3) { p.meter = Math.min(99, p.meter + Math.min(6, s.chain - 2)); if (s.chain % 5 === 0) { fx(s, 'chain', { n: s.chain, x: cx(p), y: p.y }); snd(s, 'chain'); } }
  s.hitstop = Math.max(s.hitstop, e.isBoss ? 4 : 3);
  fx(s, 'hit', { x: cx(e), y: cy(e), dir });
  snd(s, e.isBoss ? 'bosshit' : 'hit');
  if (kind === 'slash') p.meter = Math.min(99, p.meter + (e.isBoss ? 8 : 11));
  if (!e.isBoss && !def.noKnock) {
    const d = dir === 's' ? p.face : Math.sign(cx(e) - cx(p)) || 1;
    e.vx = d * 2.4; if (!def.fly) e.vy = -1.5; else e.vy = dir === 'u' ? -2 : dir === 'd' ? 2 : -0.5;
    e.stun = 14;
  }
  if (kind === 'slash') {
    if (dir === 'd') pogo(s);
    else if (dir === 's') p.vx -= p.face * 1.3;
  }
  if (e.hp <= 0) kill(s, e);
  return true;
}

// 急降下の地響き: 空中で ↓＋ダッシュ → PLUNGE_V でまっすぐ落ち、着地で左右 QUAKE_R の地上の敵に2（ボスは1）。敵の上に落ちると踏みつけて跳ねる
export const PLUNGE_V = 7.6, QUAKE_R = 72;
// 灯の羽衣: 滑空の落ちる速さとゲージの減り（1フレームあたり）
export const GLIDE_V = 0.9, GLIDE_COST = 0.3;
function quake(s) {
  const p = s.p, x = cx(p), y = p.y + p.h, fall = y - (p.plungeY + p.h);
  const r = QUAKE_R + Math.min(24, Math.max(0, fall - 32) * 0.25);
  s.quakes = (s.quakes || 0) + 1; s.shake = Math.max(s.shake, 6); s.hitstop = Math.max(s.hitstop, 3); p.landT = 10;
  fx(s, 'quake', { x, y, r }); snd(s, 'quake');
  const targets = s.enemies.slice();
  if (s.boss && !s.boss.dead && s.arenaT > 70) targets.push(s.boss);
  for (const e of targets) {
    if (e.dead || e.hittable === false) continue;
    const def = e.isBoss ? BOSS[e.type] : ENEMY[e.type];
    if (!def || def.noHit) continue;
    const dx = Math.abs(cx(e) - x) - e.w / 2, dy = Math.abs(e.y + e.h - y);
    if (dx > r || dy > (def.fly ? 10 : 22)) continue;
    s.quakeHits = (s.quakeHits || 0) + 1;
    if (hitEnemy(s, e, e.isBoss ? 1 : 2, 'q', 'quake') && !e.dead && !e.isBoss && !def.noKnock && !def.fly) e.vy = -3;
  }
}

// 灯華: ゲージ 99 をぜんぶ使い、プレイヤーから画面の広さ（TOUKA_W×TOUKA_H の半分）にいる敵に TOUKA_DMG（ボス TOUKA_BOSS）、敵の弾を消す。少しのあいだ無敵
export const TOUKA_COST = 99, TOUKA_DMG = 3, TOUKA_BOSS = 4, TOUKA_W = 520, TOUKA_H = 300, TOUKA_INV = 45;
function touka(s) {
  const p = s.p, x = cx(p), y = cy(p);
  p.meter = 0; p.fireCd = 30; p.inv = Math.max(p.inv, TOUKA_INV); p.chg = 0;
  s.toukas = (s.toukas || 0) + 1; s.hitstop = Math.max(s.hitstop, 8); s.shake = Math.max(s.shake, 10);
  fx(s, 'touka', { x, y }); snd(s, 'touka');
  const inView = (ox, oy) => Math.abs(ox - x) < TOUKA_W / 2 && Math.abs(oy - y) < TOUKA_H / 2;
  for (const q of s.projs) if (q.from !== 'player' && !q.dead && inView(q.x + q.w / 2, q.y + q.h / 2)) { q.dead = true; s.toukaPops = (s.toukaPops || 0) + 1; fx(s, 'pop', { x: q.x + q.w / 2, y: q.y + q.h / 2, kind: q.kind }); }
  s.projs = s.projs.filter(q => !q.dead);
  const targets = s.enemies.slice();
  if (s.boss && !s.boss.dead && s.arenaT > 70) targets.push(s.boss);
  for (const e of targets) {
    if (e.dead || e.hittable === false) continue;
    const def = e.isBoss ? BOSS[e.type] : ENEMY[e.type];
    if (!def || def.noHit || !inView(cx(e), cy(e))) continue;
    s.toukaHits = (s.toukaHits || 0) + 1; fx(s, 'toukaHit', { x: cx(e), y: cy(e), fx: x, fy: y });
    hitEnemy(s, e, e.isBoss ? TOUKA_BOSS : TOUKA_DMG, 'b', 'touka');
  }
}

// 灯の誘爆: 連撃が BLAZE_CHAIN 以上のあいだに倒した敵は、少しおいて灯が弾け、半径 BLAZE_R の敵に1当たる（壺とボスは別）。誘爆で倒れた敵もまた弾ける
export const BLAZE_CHAIN = 10, BLAZE_R = 56, BLAZE_DELAY = 7;
function blaze(s, e) {
  const x = cx(e), y = cy(e);
  s.blazes = (s.blazes || 0) + 1; fx(s, 'blaze', { x, y });
  s.later.push({ t: BLAZE_DELAY, f: () => {
    fx(s, 'blazeBoom', { x, y }); snd(s, 'blaze'); s.shake = Math.max(s.shake, 3);
    for (const o of s.enemies) {
      if (o.dead || o.isBoss || o.type === 'jar' || o.hittable === false) continue;
      const def = ENEMY[o.type]; if (!def || def.noHit) continue;
      if (Math.hypot(cx(o) - x, cy(o) - y) < BLAZE_R + o.w / 2) { s.blazeHits = (s.blazeHits || 0) + 1; hitEnemy(s, o, 1, 'b', 'blaze'); }
    }
  } });
}
function kill(s, e) {
  e.dead = true;
  if (e.isBoss) {
    s.bossDone = true; s.bossDeadT = 0; s.projs = []; s.warns = []; s.later = [];
    s.hitstop = 20; s.shake = 24; snd(s, 'bosshit');
    return;
  }
  e.gone = true;
  const def = ENEMY[e.type];
  fx(s, 'die', { x: cx(e), y: cy(e), type: e.type, chain: s.chain });
  if (s.chain >= BLAZE_CHAIN && e.type !== 'jar') blaze(s, e);
  snd(s, e.type === 'jar' ? 'jar' : 'kill');
  if (e.type === 'hotaru') {
    s.hotaruGot = true; s.p.meter = Math.min(99, s.p.meter + HOT_METER); dropMotes(s, e, HOT_MOTES);
    fx(s, 'hotaruGot', { x: cx(e), y: cy(e) }); snd(s, 'relic'); s.hitstop = Math.max(s.hitstop || 0, 6); s.shake = Math.max(s.shake || 0, 5);
    s.msg = { text: '金の蛍をつかまえた！（灯の粒がこぼれる）', t: 130 };
    return;
  }
  if (e.type === 'slime' && !e.mini) { // ふたつに分かれる
    for (const d of [-1, 1]) {
      const k = makeEnemy('slime', Math.floor(cx(e) / T), Math.floor((e.y + e.h - 1) / T));
      k.mini = true; k.w = 9; k.h = 7; k.hp = 1; k.x = cx(e) - 4.5 + d * 3; k.y = e.y + e.h - 7 - 2; k.vx = d * 1.6; k.vy = -2.6; k.t = 30 + (d > 0 ? 8 : 0); k.face = d; k.hitId = s.p.atkId; k.stun = 0;
      if (s.hard) k.hp = 1;
      s.enemies.push(k);
    }
    fx(s, 'slimeSplit', { x: cx(e), y: cy(e) });
  }
  if (e.type === 'jar') {
    s.brokenJars.add(e.sx + ',' + e.sy);
    if (rnd(s) < (s.hard ? 0.18 : 0.4)) s.picks.push({ kind: 'heart', loose: true, x: cx(e) - 5, y: e.y, w: 10, h: 10, t: 0, vy: -2 });
    else dropMotes(s, e, def.mote);
  } else dropMotes(s, e, def.mote + (s.chain >= 4 ? Math.min(3, Math.floor(s.chain / 4)) : 0));
}

// ---------------- ボス部屋 ----------------
function checkArena(s) {
  const L = s.L;
  if (!s.arena && !s.bossDone && L.gateX !== null && s.p.x > (L.gateX + 1.5) * T && !s.p.deadT) {
    const x0 = L.gateX * T, x1 = L.w * T;
    let fy = L.boss.y; while (fy < s.h && !isSolid(s, L.boss.x, fy)) fy++;
    const floor = fy * T;
    s.arena = { x0, x1, top: 2 * T, floor };
    s.arenaT = 0;
    // 門がプレイヤーに重なっていたら押し出す
    if (s.p.x < x0 + T) s.p.x = x0 + T + 1;
    const def = BOSS[s.def.boss];
    const b = { type: s.def.boss, isBoss: true, name: def.name, hp: Math.round(def.hp * (s.hard ? 1.4 : 1)), maxHp: Math.round(def.hp * (s.hard ? 1.4 : 1)), w: def.w, h: def.h, x: (L.boss.x + 0.5) * T - def.w / 2, y: (L.boss.y + 1) * T - def.h, vx: 0, vy: 0, face: -1, t: 0, flash: 0, hitId: -1, dead: false, harm: false };
    if (def.fly) b.y = (L.boss.y + 0.5) * T - def.h / 2;
    def.init(s, b);
    s.boss = b;
    snd(s, 'gate'); s.shake = 10;
  }
  if (s.arena) s.arenaT++;
  if (s.arenaT === 60 && s.boss) snd(s, 'roar');
}

function clampBoss(s, b) {
  const A = s.arena;
  if (b.x < A.x0 + T) b.x = A.x0 + T;
  if (b.x + b.w > A.x1 - T) b.x = A.x1 - T - b.w;
  if (b.y < A.top) b.y = A.top;
  if (b.y + b.h > A.floor) b.y = A.floor - b.h;
}

// ---------------- 結果 ----------------
export function result(s) {
  const t = s.timeF / 60, par = s.def.par;
  let score = 0;
  score += t <= par ? 3 : t <= par * 1.5 ? 2 : t <= par * 2.2 ? 1 : 0;
  score += s.deaths === 0 ? 3 : s.deaths <= 2 ? 2 : s.deaths <= 5 ? 1 : 0;
  score += s.shards >= s.shardTotal ? 2 : s.shards >= s.shardTotal * 0.6 ? 1 : 0;
  score += s.relic ? 1 : 0;
  const rank = score >= 8 ? 'S' : score >= 6 ? 'A' : score >= 4 ? 'B' : 'C';
  return { bestChain: s.bestChain, time: t, deaths: s.deaths, shards: s.shards, shardTotal: s.shardTotal, relic: s.relic, rank };
}

export { LEVELS, hitEnemy };

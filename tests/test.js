// node tests/test.js — 地形・到達性・ランダム入力・ボス撃破の検査
import { newGame, step, K, T, LEVELS } from '../src/sim.js';
import { CHUNKS, RUSH } from '../src/levels.js';
import { boxSolid, cx, cy } from '../src/core.js';
import { reach } from './reach.mjs';

let ng = 0;
const NG = (...a) => { ng++; console.log('NG', ...a); };

// 1. チャンクの行の長さ
for (const [sn, st] of Object.entries(CHUNKS)) for (const [cn, ch] of Object.entries(st)) {
  if (ch.length !== 18) NG(sn, cn, 'rows', ch.length);
  const w = ch[0].length;
  ch.forEach((r, i) => { if (r.length !== w) NG(sn, cn, 'row', i, 'len', r.length, '!=', w); });
}

// 2. 到達性
for (let i = 0; i < LEVELS.length; i++) {
  const r = reach(i);
  if (!r.goal) NG('stage', i + 1, 'ボス部屋に届かない', JSON.stringify(r));
  if (r.missing.length) NG('stage', i + 1, '届かない拾い物', r.missing.join(' '));
  console.log(`reach stage ${i + 1}: goal=${r.goal} nodes=${r.nodes} ${r.ms}ms`);
}

// 3. ランダム入力
function rngf(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
for (let i = 0; i < LEVELS.length; i++) for (let seed = 1; seed <= 3; seed++) {
  const s = newGame(i), R = rngf(seed * 99 + i);
  let inp = 0, embedded = 0;
  try {
    for (let f = 0; f < 12000; f++) {
      if (f % 8 === 0) { inp = 0; for (const k of [K.L, K.R, K.U, K.D, K.J, K.A, K.S, K.F]) if (R() < (k === K.R ? 0.6 : 0.25)) inp |= k; }
      step(s, inp);
      const p = s.p;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { NG('NaN', i, seed, f); break; }
      if (!p.deadT && !p.hazT && boxSolid(s, p.x, p.y, p.w, p.h)) embedded++;
      if (s.cleared) break;
    }
  } catch (e) { NG('exception stage', i + 1, seed, e.stack); }
  if (embedded > 3) NG('壁にめりこむ', i + 1, seed, embedded);
}
console.log('fuzz ok');

// 4. ボス戦をボットで（体力を多めにして、受けたダメージを数える）
function bossBot(s, f, m) {
  const p = s.p, b = s.boss;
  if (!b || b.dead || s.arenaT < 75) return f % 20 < 10 ? K.R : 0;
  const dx = cx(b) - cx(p), dy = cy(b) - cy(p);
  let inp = 0;
  if (Math.abs(dx) > 22) inp |= dx > 0 ? K.R : K.L;
  else if (Math.abs(dx) < 8 && !b.fly) inp |= dx > 0 ? K.L : K.R;
  const above = dy < -20 && Math.abs(dx) < 50 && b.hittable !== false;
  if (above) {
    inp |= K.U;
    // 地上 → 跳ぶ、頂点 → 二段ジャンプ
    if (p.onGround) { m.j = 0; inp |= K.J; m.hold = 1; }
    else if (m.hold) { if (p.vy > -0.6) { m.hold = 0; m.gap = 2; } else inp |= K.J; }
    else if (m.gap > 0) m.gap--;
    else if (p.airJ > 0 && p.vy > -0.6) { inp |= K.J; m.hold = 1; }
  }
  if (f % 9 === 0) inp |= K.A;
  if (p.meter >= 33 && f % 40 === 0 && Math.abs(dy) < 20) inp |= K.F;
  for (const q of s.projs) if (q.from !== 'player' && Math.abs(q.x - p.x) < 40 && Math.abs(q.y - p.y) < 30 && p.onGround && f % 3 === 0) inp |= K.J;
  return inp;
}
for (let i = 0; i < LEVELS.length; i++) {
  let total = 0, wins = 0, frames = 0;
  for (let seed = 0; seed < 6; seed++) {
    const s = newGame(i, { seed, maxHp: 999 });
    const L = s.L;
    s.p.x = (L.gateX + 3) * T; s.p.y = (L.boss.y + 1) * T - 14 - 2;
    s.enemies = [];
    let f = 0;
    const m = {};
    for (; f < 60 * 240 && !s.cleared; f++) step(s, bossBot(s, f, m));
    if (s.cleared) wins++;
    total += 999 - s.p.hp + s.deaths * 999; frames += f;
    if (!s.cleared) NG('boss', i + 1, 'seed', seed, '倒せない', s.boss && s.boss.hp, '/', s.boss && s.boss.maxHp, 'state', s.boss && s.boss.state);
  }
  console.log(`boss ${i + 1} (${LEVELS[i].boss}): ボット勝利 ${wins}/6, 平均被ダメージ ${(total / 6).toFixed(1)}, 平均 ${(frames / 6 / 60).toFixed(0)}秒`);
}
// 5. ボスラッシュ: 控えの間から歩いて入り、主を倒せる
{
  let ok = 0, dmg = 0;
  for (let k = 0; k < RUSH.length; k++) {
    const s = newGame(100 + k, { maxHp: 999 }), m = {};
    let f = 0;
    for (; f < 60 * 240 && !s.cleared && !s.rushFail; f++) step(s, bossBot(s, f, m));
    if (s.cleared) ok++; else NG('rush', k + 1, '倒せない', s.boss && s.boss.hp);
    dmg += 999 - s.p.hp;
  }
  console.log(`ボスラッシュ: ${ok}/${RUSH.length} 体、ボットの被ダメージ計 ${dmg}`);
}

console.log(ng ? `\n${ng} NG` : '\nall OK');
await import('./spin.mjs'); // 溜め斬り
await import('./pend.mjs'); // 振り子
await import('./blink.mjs'); // 明滅する水晶の足場
await import('./blaze.mjs'); // 灯の誘爆
await import('./plunge.mjs'); // 急降下の地響き
await import('./touka.mjs'); // 灯華
await import('./glide.mjs'); // 灯の羽衣
await import('./hotaru.mjs'); // 金の蛍
await import('./slime.mjs'); // ぬめり玉
await import('./cart.mjs'); // トロッコ
await import('./render-smoke.mjs'); // 描画が止まらないか（偽の canvas）
process.exit(ng || process.exitCode ? 1 : 0);

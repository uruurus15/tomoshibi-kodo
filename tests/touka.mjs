// touka.mjs — 灯華: ゲージ満タンで ↓＋灯弾 → 画面の敵みんなに3、遠い敵には当たらない、敵の弾が消える、ゲージは0。満タンでなければふつうの灯弾
import { newGame, step, TOUKA_DMG, TOUKA_W } from '../src/sim.js';
import { makeEnemy } from '../src/enemies.js';
import { K } from '../src/core.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
function setup() { const s = newGame(0); s.spawnList = []; s.enemies = []; for (let i = 0; i < 30; i++) step(s, 0); return s; }
{
  const s = setup(), p = s.p;
  const tx = Math.floor((p.x + p.w / 2) / 16), ty = Math.floor((p.y + p.h) / 16) - 1;
  const a = makeEnemy('crawler', tx + 6, ty), b = makeEnemy('crawler', tx - 8, ty), far = makeEnemy('crawler', tx + Math.ceil(TOUKA_W / 32) + 4, ty);
  for (const e of [a, b, far]) { e.hp = 9; e.update = null; s.enemies.push(e); }
  s.projs.push({ x: p.x + 60, y: p.y, w: 6, h: 6, vx: -1, vy: 0, grav: 0, life: 200, kind: 'spit', from: 'enemy', dmg: 1, hittable: true, t: 0 });
  p.meter = 99;
  step(s, K.D); step(s, K.D | K.F);
  if (!s.toukas) NG('灯華が出ない');
  if (a.hp !== 9 - TOUKA_DMG || b.hp !== 9 - TOUKA_DMG) NG(`近い敵の体力 ${a.hp} / ${b.hp}`);
  if (far.hp !== 9) NG('遠い敵に当たった ' + far.hp);
  if (s.projs.some(q => q.from !== 'player')) NG('敵の弾が残った');
  if (p.meter !== 0) NG('ゲージ ' + p.meter);
  if (!(p.inv > 30)) NG('無敵がない ' + p.inv);
}
{ // 満タンでないと ↓＋灯弾 はふつうの灯弾
  const s = setup(), p = s.p; p.meter = 98;
  step(s, K.D); step(s, K.D | K.F);
  if (s.toukas) NG('98 で灯華が出た');
  if (p.meter !== 65 || !s.projs.some(q => q.from === 'player')) NG('ふつうの灯弾が出ない ' + p.meter);
}
{ // ↓なしなら満タンでもふつうの灯弾
  const s = setup(), p = s.p; p.meter = 99;
  step(s, 0); step(s, K.F);
  if (s.toukas || p.meter !== 66) NG('↓なしで灯華になった');
}
console.log(bad ? `touka ${bad} NG` : `touka OK（画面の敵に ${TOUKA_DMG}・弾を消す）`);
if (bad) process.exitCode = 1;

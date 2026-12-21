// spin.mjs — 溜め斬り: 押し続けて離すと一周の斬り（3の傷）、早く離すと出ない、後ろの敵にも当たる
import { newGame, step, K, CHG_FULL, SPIN_T } from '../src/sim.js';
import { makeEnemy } from '../src/enemies.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
function setup() {
  const s = newGame(0);
  for (let i = 0; i < 30; i++) step(s, 0); // 着地を待つ
  s.enemies = [];
  return s;
}
function addBehind(s) {
  const p = s.p, e = makeEnemy('crawler', 0, 0); // 這い虫
  e.hp = 5; e.y = p.y + p.h - e.h; e.vx = 0;
  e.x = p.face > 0 ? p.x - e.w - 8 : p.x + p.w + 8; // 背中側 8px
  s.enemies.push(e); return e;
}
// 1. 押し続けて離す → 一周の斬り、背中の敵に3の傷
{
  const s = setup(), p = s.p;
  let n = 0; while (n < 14 + CHG_FULL + 4) { step(s, K.A); n++; }
  if (p.chg < CHG_FULL) NG('溜まらない ' + p.chg);
  const e = addBehind(s); const hp0 = e.hp; p.inv = 999;
  step(s, 0);
  if (p.atkDir !== 'spin') NG('離しても一周の斬りが出ない');
  for (let i = 0; i < SPIN_T; i++) step(s, 0);
  if (hp0 - e.hp !== 3) NG('背中の敵への傷が3でない ' + (hp0 - e.hp));
}
// 2. 早く離すと出ない
{
  const s = setup(), p = s.p;
  for (let i = 0; i < 14 + 10; i++) step(s, K.A);
  step(s, 0);
  if (p.atkDir === 'spin') NG('溜まる前に離しても出た');
  if (p.chg !== 0) NG('離したのに溜めが残る');
}
// 3. 傷を受けたら溜めは切れる（hurtT のあいだは溜まらない）
{
  const s = setup(), p = s.p;
  for (let i = 0; i < 30; i++) step(s, K.A);
  const c0 = p.chg; p.hurtT = 10; step(s, K.A);
  if (p.chg !== c0) NG('傷を受けている間も溜まる');
}
console.log(bad ? `spin ${bad} NG` : 'spin OK');
if (bad) process.exitCode = 1;

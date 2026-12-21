// plunge.mjs — 急降下: 空中で ↓＋ダッシュでまっすぐ落ち、着地で左右の地上の敵に2（地響き）。敵の上に落ちると踏みつけて跳ねる。遠い敵・ダッシュがまだの面では起きない
import { newGame, step, PLUNGE_V, QUAKE_R } from '../src/sim.js';
import { makeEnemy } from '../src/enemies.js';
import { K } from '../src/core.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
function setup(dash = true) {
  const s = newGame(0, dash ? { ab: { dash: true } } : {}); s.spawnList = []; s.enemies = [];
  for (let i = 0; i < 30; i++) step(s, 0); // 足が着くまで
  return s;
}
function jumpPlunge(s, keys = K.D | K.S) {
  for (let i = 0; i < 14; i++) step(s, K.J); // 上がる
  step(s, K.D); step(s, keys);
  let f = 0; while (!s.p.onGround && f < 120) { step(s, K.D); f++; }
  return f;
}
{ // 地響き: 近い敵に2、遠い敵には当たらない
  const s = setup(), p = s.p;
  const tx = Math.floor((p.x + p.w / 2) / 16), ty = Math.floor((p.y + p.h) / 16) - 1;
  const near = makeEnemy('crawler', tx + 3, ty), far = makeEnemy('crawler', tx + 9, ty);
  near.hp = far.hp = 5; s.enemies.push(near, far);
  near.update = far.update = null;
  jumpPlunge(s);
  if (!s.plunges) NG('急降下が始まらない');
  if (!s.quakes) NG('着地で地響きが起きない');
  if (near.hp !== 3) NG('近い敵の体力 ' + near.hp + '（3のはず）');
  if (far.hp !== 5) NG('遠い敵に当たった ' + far.hp);
}
{ // 落ちる速さ
  const s = setup(), p = s.p;
  for (let i = 0; i < 14; i++) step(s, K.J);
  step(s, K.D); step(s, K.D | K.S); step(s, K.D);
  if (!p.plunge || Math.abs(p.vy) > 0.01 && p.vy !== PLUNGE_V && !p.onGround) NG('落ちる速さ ' + p.vy);
}
{ // 踏みつけ: 真下の敵に当たって跳ねる
  const s = setup(), p = s.p;
  const tx = Math.floor((p.x + p.w / 2) / 16), ty = Math.floor((p.y + p.h) / 16) - 1;
  for (let i = 0; i < 14; i++) step(s, K.J);
  const e = makeEnemy('crawler', tx, ty); e.hp = 5; e.x = p.x + p.w / 2 - e.w / 2; e.stun = 999; s.enemies.push(e); // 跳んでから真下に置く
  step(s, K.D); step(s, K.D | K.S);
  let bounced = false;
  for (let i = 0; i < 60 && !bounced; i++) { step(s, K.D); if (p.vy < -2) bounced = true; }
  if (!s.stomps) NG('踏みつけにならない');
  if (!bounced) NG('踏みつけで跳ねない');
  if (e.hp !== 3) NG('踏まれた敵の体力 ' + e.hp);
  if (p.hp !== p.maxHp) NG('踏みつけで傷を受けた ' + p.hp);
}
{ // ダッシュがまだの面では起きない
  const s = setup(false);
  jumpPlunge(s);
  if (s.plunges || s.quakes) NG('ダッシュがないのに急降下した');
}
console.log(bad ? `plunge ${bad} NG` : `plunge OK（落ちる速さ ${PLUNGE_V}・地響き ${QUAKE_R}px）`);
if (bad) process.exitCode = 1;

// blaze.mjs — 灯の誘爆: 連撃 BLAZE_CHAIN 以上で倒すと少しおいて弾け、近くの敵に当たる。誘爆で倒れた敵もまた弾ける。連撃が足りなければ弾けない
import { newGame, step, hitEnemy, BLAZE_CHAIN, BLAZE_R, BLAZE_DELAY } from '../src/sim.js';
import { makeEnemy } from '../src/enemies.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
function setup(chain) {
  const s = newGame(0); s.spawnList = []; s.enemies = [];
  const tx = Math.floor(s.p.x / 16) + 8, ty = Math.floor((s.p.y + s.p.h) / 16) - 1;
  const es = [0, 3, 6, 11].map(dx => { const e = makeEnemy('crawler', tx + dx, ty); e.hp = 1; s.enemies.push(e); return e; }); // 0→48px→96px、176px は届かない
  s.chain = chain; s.chainT = 150;
  return { s, es };
}
{
  const { s, es } = setup(BLAZE_CHAIN);
  hitEnemy(s, es[0], 9, 's', 'shot');
  for (let i = 0; i < BLAZE_DELAY * 3 + 3; i++) step(s, 0);
  if (!es[1].dead) NG('となりが誘爆しない');
  if (!es[2].dead) NG('誘爆が続かない');
  if (es[3].dead) NG('遠すぎる敵まで倒れた');
  if (!(s.blazes >= 3)) NG('弾けた数 ' + s.blazes);
}
{
  const { s, es } = setup(BLAZE_CHAIN - 2);
  hitEnemy(s, es[0], 9, 's', 'shot');
  for (let i = 0; i < BLAZE_DELAY * 3; i++) step(s, 0);
  if (es[1].dead && es[1].hp === 1) NG('連撃が足りないのに誘爆した');
  if (s.blazes) NG('連撃が足りないのに弾けた');
}
console.log(bad ? `blaze ${bad} NG` : `blaze OK（連撃${BLAZE_CHAIN}から・半径${BLAZE_R}）`);
if (bad) process.exitCode = 1;

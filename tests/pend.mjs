// pend.mjs — 振り子の鉄球: ステージ3〜5だけ、振れ幅は60px前後、ふれると傷、上から下突きなら跳ねる
import { newGame, step, K } from '../src/sim.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
for (let i = 0; i < 5; i++) {
  const s = newGame(i);
  if (i < 2 && s.pends.length) NG(`ステージ${i + 1} に振り子がある`);
  if (i >= 2 && s.pends.length < 2) NG(`ステージ${i + 1} の振り子が少ない ${s.pends.length}`);
  for (const q of s.pends) if (Math.sin(q.amp) * q.len > 64) NG(`ステージ${i + 1} 振れ幅が大きすぎる`);
}
// ふれると傷
{
  const s = newGame(2), q = s.pends[0], p = s.p;
  for (let i = 0; i < 5; i++) step(s, 0);
  p.inv = 0; const hp0 = p.hp;
  p.x = q.bx - p.w / 2; p.y = q.by - p.h / 2; p.vx = p.vy = 0;
  step(s, 0);
  if (!(p.hp < hp0)) NG('鉄球にふれても傷を受けない');
}
// 真上から下突き: 跳ねて、傷は受けない
{
  const s = newGame(2), q = s.pends[0], p = s.p;
  for (let i = 0; i < 5; i++) step(s, 0);
  p.inv = 0; const hp0 = p.hp;
  p.onGround = false; p.x = q.bx - p.w / 2; p.y = q.by - q.r - p.h - 8; p.vx = 0; p.vy = 0.5;
  let bounced = false;
  for (let i = 0; i < 8 && !bounced; i++) { step(s, i === 0 ? (K.A | K.D) : K.D); if (p.vy < -2) bounced = true; }
  if (!bounced) NG('下突きで跳ねない');
  if (p.hp < hp0) NG('下突きなのに傷を受けた');
}
console.log(bad ? `pend ${bad} NG` : 'pend OK');
if (bad) process.exitCode = 1;

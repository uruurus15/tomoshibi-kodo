// hotaru.mjs — 金の蛍: 坑道にひとつ。近づくと逃げ、HOT_FLEE で飛び去って戻らない。さわっても傷を受けない。捕まえると灯の粒 HOT_MOTES・ゲージ +HOT_METER
import { newGame, step, hitEnemy } from '../src/sim.js';
import { HOT_NEAR, HOT_FLEE, HOT_MOTES, HOT_METER } from '../src/enemies.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
for (let st = 0; st < 5; st++) {
  const s = newGame(st); const h = s.enemies.find(e => e.type === 'hotaru');
  if (!h) { NG('蛍がいない ' + st); continue; }
  if (h.x > s.L.gateX * 16) NG('蛍が門の先 ' + st);
}
{ // 近づくと逃げ、時間がたつと飛び去る。主人公が死んでも戻らない
  const s = newGame(0); s.enemies = s.enemies.filter(e => e.type === 'hotaru'); const h = s.enemies[0], p = s.p;
  p.x = h.x - HOT_NEAR + 20; p.y = h.y; const hp = p.hp;
  step(s, 0);
  if (h.state !== 1) NG('近づいても逃げない');
  const x0 = h.x;
  for (let i = 0; i < 40; i++) { p.x = h.x - 60; p.y = h.y; p.vy = 0; step(s, 0); }
  if (!(h.x > x0 + 10) && !h.dead) NG('逃げる向きがおかしい ' + (h.x - x0));
  p.x = h.x; p.y = h.y; step(s, 0);
  if (p.hp !== hp) NG('さわって傷を受けた');
  for (let i = 0; i < HOT_FLEE + 10; i++) step(s, 0);
  if (s.enemies.includes(h) || !s.hotaruFled) NG('飛び去らない');
  p.hp = 0; for (let i = 0; i < 200; i++) step(s, 0);
  if (s.enemies.some(e => e.type === 'hotaru')) NG('飛び去ったのに戻った');
}
{ // 捕まえる
  const s = newGame(1); const h = s.enemies.find(e => e.type === 'hotaru'), p = s.p; p.meter = 0;
  const m0 = s.picks.filter(k => k.kind === 'mote').length;
  for (let i = 0; i < 3 && !h.dead; i++) hitEnemy(s, h, 1, 'q');
  if (!h.dead || !s.hotaruGot) NG('捕まえられない');
  if (p.meter < HOT_METER || p.meter > HOT_METER + 6) NG('ゲージ ' + p.meter);
  if (s.picks.filter(k => k.kind === 'mote').length - m0 !== HOT_MOTES) NG('粒の数');
  p.hp = 0; for (let i = 0; i < 200; i++) step(s, 0);
  if (s.enemies.some(e => e.type === 'hotaru')) NG('捕まえたのに戻った');
}
console.log(bad ? `hotaru ${bad} NG` : `hotaru OK（5つの坑道にひとつずつ・逃げる・飛び去る・捕まえると粒 ${HOT_MOTES}）`);
if (bad) process.exitCode = 1;

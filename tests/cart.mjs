// cart.mjs — トロッコ: 各坑道に1〜2台、乗ると端まで走る・盾持ちもはね飛ばす・乗り手は傷を受けない・跳ぶと勢いがのる・倒れると元の場所
import { newGame, step, K, T, CART_V, CART_DMG } from '../src/sim.js';
import { makeEnemy } from '../src/enemies.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); }, info = [];
const board = (s, c) => { s.enemies = []; for (let i = 0; i < 3; i++) step(s, 0); const p = s.p; p.x = c.x + 10; p.y = c.y - p.h - 6; p.vx = p.vy = 0; p.inv = 0; for (let i = 0; i < 12 && p.mover !== c; i++) step(s, 0); return p.mover === c; };
for (let i = 0; i < 5; i++) {
  const s = newGame(i); if (!s.carts.length) { NG(`ステージ${i + 1} にトロッコがない`); continue; }
  for (const c of s.carts) {
    if (!board(s, c)) { NG(`ステージ${i + 1} 乗れない`); continue; }
    const hp = s.p.hp; let f = 0, top = 0;
    while (f++ < 900 && !(c.st === 'idle' && c.wait)) { step(s, 0); top = Math.max(top, c.v); }
    if (c.x !== c.b) NG(`ステージ${i + 1} 端まで走らない ${c.x} / ${c.b}`);
    if (s.p.mover !== c) NG(`ステージ${i + 1} 途中で落ちた x=${s.p.x}`);
    if (s.p.hp < hp) NG(`ステージ${i + 1} 乗っていて傷`);
    for (let k = 0; k < 40; k++) step(s, 0); if (c.x !== c.b) NG('降りないのに走りだした');
    info.push(`${i + 1}面 ${Math.round((c.b - c.a) / T)}マス${(f / 60).toFixed(1)}秒`);
  }
}
{ // 盾持ち（前から）を2台ぶん、乗り手は無傷
  const s = newGame(0), c = s.carts[0]; if (!board(s, c)) NG('乗れない');
  const e = makeEnemy('knight', Math.floor((c.a + 170) / T), Math.floor((c.y + c.h - 1) / T)); e.face = -1; s.enemies.push(e);
  const hp0 = e.hp, ph = s.p.hp; for (let i = 0; i < 300 && !(c.st === 'idle' && c.wait); i++) step(s, 0);
  if (!(hp0 - e.hp >= CART_DMG)) NG('盾持ちに当たらない ' + e.hp); if (s.p.hp < ph) NG('はね飛ばして傷を受けた');
}
{ // 勢いをのせた跳び
  const far = go => { const s = newGame(1), c = s.carts[s.carts.length - 1], p = s.p; board(s, c); if (go) for (let i = 0; i < 90; i++) step(s, 0); else c.wait = true; const x = p.x; for (let i = 0; i < 24; i++) step(s, K.J | K.R); return p.x - x; };
  const a = far(false), b = far(true); if (!(b > a * 1.25)) NG(`勢いがのらない ${a.toFixed(0)} → ${b.toFixed(0)}`); info.push(`跳び ${a.toFixed(0)}→${b.toFixed(0)}px`);
}
{ // 倒れてやり直すと元の場所
  const s = newGame(0), c = s.carts[0]; board(s, c); for (let i = 0; i < 60; i++) step(s, 0); s.p.hp = 0; s.p.deadT = 2; for (let i = 0; i < 4; i++) step(s, 0);
  if (c.x !== c.a || c.st !== 'idle') NG('やり直しで元にもどらない');
}
console.log(bad ? `cart ${bad} NG` : `cart OK（${info.join('・')}）`);
if (bad) process.exitCode = 1;

// blink.mjs — 水晶の鉱脈の明滅する足場: 乗れるあいだは立てて、消えると落ちる。ほかのステージにはない
import { newGame, step } from '../src/sim.js';
import { T, BLINK_P, BLINK_ON } from '../src/core.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
if (newGame(0).blink || newGame(2).blink) NG('水晶の鉱脈のほかにも明滅する足場がある');
const s = newGame(1);
if (!(s.blinkRuns >= 3)) NG('明滅する足場が少ない ' + s.blinkRuns);
const i = s.blink.findIndex(v => v >= 0), tx = i % s.w, ty = (i / s.w) | 0, p = s.p;
s.enemies = []; s.spawnList = [];
// 乗れる位相のはじめに、足場の上に立たせる
s.f = (BLINK_P - s.blink[i]) % BLINK_P;
p.x = tx * T + T / 2 - p.w / 2; p.y = ty * T - p.h; p.vx = p.vy = 0;
let stood = 0, fell = false;
for (let k = 0; k < BLINK_P; k++) {
  step(s, 0);
  if (p.onGround && Math.abs(p.y + p.h - ty * T) < 1) stood++;
  if (p.y + p.h > ty * T + 4) { fell = true; break; }
}
if (stood < BLINK_ON - 20) NG('乗れるあいだに立っていられない ' + stood);
if (!fell) NG('足場が消えても落ちない');
console.log(bad ? `blink ${bad} NG` : `blink OK（列 ${s.blinkRuns}・立てた ${stood} フレーム）`);
if (bad) process.exitCode = 1;

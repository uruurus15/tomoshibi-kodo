// glide.mjs — 灯の羽衣: もう跳べない空中でジャンプを押し、押し続けると GLIDE_V でゆっくり落ちてゲージが減る。押さなければふつうに落ちる。最初のジャンプを押しっぱなしでは滑空しない
import { newGame, step, GLIDE_V, GLIDE_COST } from '../src/sim.js';
import { K } from '../src/core.js';
let bad = 0; const NG = m => { bad++; console.log('NG ' + m); };
function fall(glide, hold = false) {
  const s = newGame(0); s.spawnList = []; s.enemies = []; for (let i = 0; i < 30; i++) step(s, 0);
  const p = s.p; p.meter = 99;
  p.y -= 120; p.onGround = false; p.vy = 0; p.coyote = 0; // 宙に持ち上げる
  step(s, hold ? K.J : 0);
  if (glide) { step(s, 0); step(s, K.J); }
  let maxVy = 0, f = 0; while (!p.onGround && f < 300) { step(s, glide || hold ? K.J : 0); maxVy = Math.max(maxVy, p.vy); f++; }
  return { f, maxVy, meter: p.meter, s };
}
const n = fall(false), g = fall(true);
const h = (() => { const s = newGame(0); s.spawnList = []; s.enemies = []; for (let i = 0; i < 30; i++) step(s, 0); s.p.meter = 99; for (let i = 0; i < 120; i++) step(s, K.J); return { s }; })();
if (!(g.maxVy <= GLIDE_V + 0.5)) NG('滑空でも速く落ちる ' + g.maxVy.toFixed(2));
if (!(g.f > n.f * 2)) NG(`滑空で長く浮かない ${n.f} → ${g.f}`);
if (!(g.meter < 99 - GLIDE_COST * 20)) NG('ゲージが減らない ' + g.meter);
if (n.meter !== 99) NG('ふつうに落ちてもゲージが減った');
if (h.s.glideF) NG('押しっぱなしだけで滑空した');
{ // ゲージがないと滑空しない
  const s = newGame(0); for (let i = 0; i < 30; i++) step(s, 0); const p = s.p; p.meter = 0; p.y -= 120; p.onGround = false; p.vy = 0; p.coyote = 0;
  step(s, 0); step(s, K.J); for (let i = 0; i < 30; i++) step(s, K.J);
  if (s.glideF) NG('ゲージ0で滑空した');
}
console.log(bad ? `glide ${bad} NG` : `glide OK（落ちる ${n.f} → ${g.f} フレーム・速さ ${GLIDE_V}）`);
if (bad) process.exitCode = 1;

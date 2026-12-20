// 描画の煙テスト: 各ステージをでたらめな操作で、ボスラッシュの各部屋も少し動かして、偽の canvas に描いて止まらないかを見る
import { installDom, fakeCanvas } from './fakecanvas.mjs';
installDom();
const { createRenderer } = await import('../src/render.js');
const { newGame, step, K } = await import('../src/sim.js');
const { LEVELS, RUSH } = await import('../src/levels.js');
function rngf(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
let ng = 0;
const ids = LEVELS.map((_, i) => i).concat((RUSH || []).map((_, k) => 100 + k));
for (const i of ids) {
  const R = createRenderer(fakeCanvas());
  let s; try { s = newGame(i, { god: true }); } catch (e) { s = newGame(i); }
  const rnd = rngf(i * 31 + 7); let inp = 0;
  R.resetLevel(s);
  try {
    for (let f = 0; f < 6000; f++) {
      if (f % 8 === 0) { inp = 0; for (const k of [K.L, K.R, K.U, K.D, K.J, K.A, K.S, K.F]) if (k !== undefined && rnd() < (k === K.R ? 0.6 : 0.25)) inp |= k; }
      step(s, inp);
      for (const e of s.fx) if (e.t !== 'snd') R.onFx(s, e);
      R.tick(s);
      if (f % 6 === 0) R.draw(s, true);
      if (s.cleared && s.clearT > 60) break;
    }
    R.draw(s, false);
  } catch (e) { ng++; console.log('NG render stage', i, e.stack.split('\n').slice(0, 3).join(' / ')); }
}
console.log(ng ? `${ng} NG` : 'render OK');
if (ng) process.exitCode = 1;

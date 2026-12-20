// input.js — キーボード・ゲームパッド・タッチをビット列にまとめる
import { K } from './core.js';

const KEYMAP = {
  ArrowLeft: K.L, ArrowRight: K.R, ArrowUp: K.U, ArrowDown: K.D,
  KeyA: K.L, KeyD: K.R, KeyW: K.U, KeyS: K.D,
  KeyZ: K.J, Space: K.J, KeyJ: K.J,
  KeyX: K.A, KeyK: K.A,
  KeyC: K.S, ShiftLeft: K.S, ShiftRight: K.S, KeyL: K.S,
  KeyV: K.F, KeyI: K.F,
};
const held = new Set();
let touchBits = 0;
let padBits = 0, padPrev = 0;
const listeners = [];

export function onKey(fn) { listeners.push(fn); }

window.addEventListener('keydown', e => {
  if (e.repeat) { if (KEYMAP[e.code] !== undefined || e.code === 'Escape') e.preventDefault(); return; }
  held.add(e.code);
  for (const fn of listeners) fn(e.code, e);
  if (KEYMAP[e.code] !== undefined || e.code === 'Escape' || e.code === 'Enter') e.preventDefault();
});
window.addEventListener('keyup', e => { held.delete(e.code); });
window.addEventListener('blur', () => { held.clear(); touchBits = 0; });

export function readInput() {
  let b = 0;
  for (const c of held) if (KEYMAP[c] !== undefined) b |= KEYMAP[c];
  return b | touchBits | pollPad();
}

// ゲームパッド: A=ジャンプ X=攻撃 B/RB=ダッシュ Y=灯弾 START=ポーズ
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let b = 0;
  for (const p of pads) {
    if (!p || p.mapping !== 'standard') continue; // マイク付きスピーカーなどがパッドとして見えることがある
    const bt = i => p.buttons[i] && p.buttons[i].pressed;
    const ax = p.axes || [];
    if (bt(14) || ax[0] < -0.4) b |= K.L;
    if (bt(15) || ax[0] > 0.4) b |= K.R;
    if (bt(12) || ax[1] < -0.5) b |= K.U;
    if (bt(13) || ax[1] > 0.5) b |= K.D;
    if (bt(0)) b |= K.J;
    if (bt(2)) b |= K.A;
    if (bt(1) || bt(5) || bt(7)) b |= K.S;
    if (bt(3) || bt(4) || bt(6)) b |= K.F;
    if (bt(9) && !(padPrev & 0x100)) { for (const fn of listeners) fn('Pause', null); }
    b |= bt(9) ? 0x100 : 0;
  }
  // メニュー操作用（押した瞬間だけ）
  const pressed = b & ~padPrev;
  if (pressed & K.U) for (const fn of listeners) fn('PadUp', null);
  if (pressed & K.D) for (const fn of listeners) fn('PadDown', null);
  if (pressed & K.L) for (const fn of listeners) fn('PadLeft', null);
  if (pressed & K.R) for (const fn of listeners) fn('PadRight', null);
  if (pressed & K.J) for (const fn of listeners) fn('PadOk', null);
  if (pressed & K.S) for (const fn of listeners) fn('PadBack', null);
  padPrev = b;
  padBits = b & 0xff;
  return padBits;
}

// タッチ操作のボタン
export function setupTouch(root) {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (!isTouch) return false;
  root.classList.add('touch');
  const btns = root.querySelectorAll('[data-k]');
  const update = () => {
    let b = 0;
    for (const el of btns) if (el._down) b |= +el.dataset.k;
    touchBits = b;
  };
  for (const el of btns) {
    const down = e => { e.preventDefault(); el._down = true; el.classList.add('on'); update(); };
    const up = e => { e.preventDefault(); el._down = false; el.classList.remove('on'); update(); };
    el.addEventListener('touchstart', down, { passive: false });
    el.addEventListener('touchend', up, { passive: false });
    el.addEventListener('touchcancel', up, { passive: false });
  }
  return true;
}

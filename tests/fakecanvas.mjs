// 偽の canvas（描画の煙テスト用）: どんな描画命令も黙って受け取る。参照エラー・undefined の読み出しで止まるかだけを見る
const noop = () => {};
const grad = { addColorStop: noop };
export function fakeCtx() {
  const store = { canvas: { width: 480, height: 270 } };
  return new Proxy(store, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' || k === 'createConicGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'getImageData' || k === 'createImageData') return () => ({ data: new Uint8ClampedArray(4 * 64 * 64), width: 64, height: 64 });
      if (k === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
export const fakeCanvas = () => ({ width: 480, height: 270, getContext: () => fakeCtx(), style: {}, addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }) });
export function installDom() {
  globalThis.document = { createElement: () => fakeCanvas(), fonts: { ready: Promise.resolve() } };
  if (!globalThis.performance) globalThis.performance = { now: () => Date.now() };
  globalThis.Image = class { constructor() { this.complete = true; this.width = 16; this.height = 16; } };
}

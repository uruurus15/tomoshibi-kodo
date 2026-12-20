// ach.js — 実績（save.ach に、取った時刻を残す）
const bests = sv => Object.values(sv.best || {});
export const ACH = [
  { id: 'first', name: 'はじめの灯', desc: '苔むす入口を踏破する', test: sv => !!(sv.best || {})[1] },
  { id: 'nodeath', name: '無傷の灯守', desc: '一度も倒れずにステージを踏破する', test: (sv, c) => !!(c.r && c.r.deaths === 0) },
  { id: 'shards', name: '欠片ひろい', desc: 'ひとつのステージで灯の欠片をすべて集める', test: (sv, c) => !!(c.r && c.r.shards >= c.r.shardTotal && c.r.shardTotal > 0) },
  { id: 'chain', name: '連撃の名手', desc: '連撃を 20 つなげる', test: (sv, c) => !!(c.r && (c.r.bestChain || 0) >= 20) },
  { id: 'rankS', name: 'Sの灯', desc: 'どこかのステージで S をとる', test: sv => bests(sv).some(b => b.rank === 'S') },
  { id: 'relic', name: '古いランタン集め', desc: '古いランタンを 3 つ見つける', test: sv => bests(sv).filter(b => b.relic).length >= 3 },
  { id: 'clear', name: '夜明け', desc: '5 つのステージをすべて踏破する', test: sv => !!sv.cleared },
  { id: 'relic5', name: '灯台守の宝', desc: '古いランタンを 5 つ全部見つける', test: sv => bests(sv).filter(b => b.relic).length >= 5 },
  { id: 'allS', name: 'すべてに S', desc: '5 つのステージすべてで S をとる', test: sv => bests(sv).filter(b => b.rank === 'S').length >= 5 },
  { id: 'hard', name: 'きびしい坑道', desc: 'きびしい坑道でステージを踏破する', test: sv => Object.keys(sv.hardBest || {}).length > 0 },
  { id: 'hardAll', name: '本物の灯守', desc: 'きびしい坑道を 5 つすべて踏破する', test: sv => Object.keys(sv.hardBest || {}).length >= 5 },
  { id: 'rush', name: '主たちの夜', desc: 'ボスラッシュを踏破する', test: sv => (sv.rushWins || 0) > 0 },
];
export function checkAch(sv, ctx = {}) {
  sv.ach = sv.ach || {};
  const got = [];
  for (const a of ACH) if (!sv.ach[a.id] && a.test(sv, ctx)) { sv.ach[a.id] = Date.now(); got.push(a); }
  return got;
}

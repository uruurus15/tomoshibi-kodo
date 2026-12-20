// 到達性検査: 実際の物理で「立てる場所」から操作の型を試し、ボス部屋・欠片・ランタンに届くかを調べる
import { newGame, step, K, T } from '../src/sim.js';
import { boxSolid } from '../src/core.js';

function macros(ab, drafts) {
  const M = [];
  const D = d => (d > 0 ? K.R : d < 0 ? K.L : 0);
  // 上昇気流: 入って上まで運ばれ、しばらくしてから横へ抜ける
  if (drafts) for (const d of [-1, 1]) for (const n of [6, 16, 40]) for (const d2 of [-1, 1]) M.push(f => (f < n ? D(d) : f < 160 ? 0 : D(d2)));
  for (const d of [-1, 1]) for (const n of [6, 16, 40]) M.push(f => (f < n ? D(d) : 0));
  M.push(f => (f < 2 ? K.D | K.J : 0)); // 足場から降りる
  for (const d of [-1, 0, 1]) for (const h of [3, 8, 22]) for (const m of [0, 10, 24, 60]) {
    if (d === 0 && m) continue;
    M.push(f => (f < h ? K.J : 0) | (f < m ? D(d) : 0));
  }
  // 走ってからジャンプ
  for (const d of [-1, 1]) M.push(f => D(d) | (f >= 10 && f < 32 ? K.J : 0));
  if (ab.dash) {
    for (const d of [-1, 1]) {
      M.push(f => D(d) | (f < 2 ? K.S : 0));
      for (const h of [8, 22]) for (const t of [6, 14, 22]) M.push(f => D(d) | (f < h ? K.J : 0) | (f === t ? K.S : 0));
      M.push(f => D(d) | (f >= 10 && f < 32 ? K.J : 0) | (f === 28 ? K.S : 0));
    }
  }
  if (ab.djump) {
    for (const d of [-1, 0, 1]) for (const d2 of [-1, 0, 1]) for (const t of [8, 14, 20, 26]) {
      if (d === 0 && d2 !== 0 && t !== 14) continue;
      M.push(f => (f < t ? D(d) : D(d2)) | (f < t - 2 ? K.J : 0) | (f >= t && f < t + 20 ? K.J : 0));
    }
    if (ab.dash) for (const d of [-1, 1]) {
      M.push(f => D(d) | (f < 14 ? K.J : 0) | (f >= 16 && f < 36 ? K.J : 0) | (f === 30 ? K.S : 0));
      M.push(f => D(d) | (f < 12 ? K.J : 0) | (f === 12 ? K.S : 0) | (f >= 24 && f < 44 ? K.J : 0));
    }
  }
  if (ab.wall) {
    // 壁キックで登る（向きを入れ替えながら k フレームごとに跳ぶ）
    for (const d of [-1, 1]) for (const k of [12, 16, 20, 26]) {
      M.push(f => {
        const n = Math.floor(f / k);
        if (n > 10) return 0;
        const dir = n % 2 === 0 ? d : -d;
        const jump = (f % k) < 6 ? K.J : 0;
        return D(dir) | jump;
      });
      // 片側の壁を登る（離れてから戻る）
      M.push(f => {
        const n = Math.floor(f / k);
        if (n > 10) return 0;
        const ph = f % k;
        return (ph < 6 ? K.J : 0) | (ph < 4 ? D(-d) : D(d));
      });
    }
    // 登りきってから横へ
    for (const d of [-1, 1]) for (const k of [14, 20]) M.push(f => {
      const n = Math.floor(f / k);
      if (n > 9) return D(d) | (f % k < 6 && n === 10 ? K.J : 0);
      const dir = n % 2 === 0 ? d : -d;
      return D(dir) | ((f % k) < 6 ? K.J : 0);
    });
  }
  return M;
}

export function reach(stage, opts = {}) {
  const s = newGame(stage, { god: false });
  s.L = Object.assign({}, s.L, { gateX: null });
  const gateX = newGame(stage).L.gateX;
  const goalX = (gateX + 2) * T;
  s.enemies = []; s.spawnList = [];
  for (let i = 0; i < s.tiles.length; i++) if (s.tiles[i] === 7) s.tiles[i] = 0; // 壊せる壁は壊した前提
  const picks = s.picks.filter(k => k.kind === 'shard' || k.kind === 'relic').map(k => ({ ...k, got: false }));
  s.picks = []; s.beacons = [];
  const p = s.p;
  const M = macros(s.ab, s.drafts && s.drafts.length > 0);
  const seen = new Set();
  const queue = [{ x: p.x, y: p.y }];
  const key = (x, y) => Math.round(x / 6) + ',' + Math.round(y);
  seen.add(key(p.x, p.y));
  let goal = false, sims = 0, maxX = 0;
  const t0 = Date.now();
  while (queue.length) {
    const n = queue.shift();
    for (const mac of M) {
      // 初期化
      Object.assign(p, { x: n.x, y: n.y, vx: 0, vy: 0, dashT: 0, dashOk: true, dashCd: 0, airJ: 1, coyote: 0, jbuf: 0, jumpHeld: false, wallLock: 0, hurtT: 0, hazT: 0, deadT: 0, inv: 0, atkT: 0, onGround: true, dropT: 0, hp: 99 });
      s.crumbling = {}; s.broken = {}; s.prevIn = 0; s.projs = []; s.hitstop = 0;
      sims++;
      let ok = false, groundCount = 0, air = false;
      const touched = [];
      for (let f = 0; f < 300; f++) {
        const inp = mac(f);
        step(s, inp);
        s.hitstop = 0;
        if (p.hazT > 0 || p.deadT > 0) { ok = false; break; }
        for (const k of picks) if (!k.got && p.x < k.x + k.w && p.x + p.w > k.x && p.y < k.y + k.h && p.y + p.h > k.y) touched.push(k);
        if (!p.onGround) air = true;
        if (air && p.onGround && f > 2) { ok = true; break; }
        if (f > 2 && p.onGround && !inp) { if (++groundCount >= 2) { ok = true; break; } } else groundCount = 0;
        if (f > 2 && p.onGround && inp && f > 120) { ok = true; break; }
      }
      if (!ok) continue;
      for (const k of touched) k.got = true;
      if (p.x > maxX) maxX = p.x;
      if (p.x > goalX) { goal = true; continue; }
      const kk = key(p.x, p.y);
      if (!seen.has(kk)) { seen.add(kk); queue.push({ x: p.x, y: p.y }); }
    }
  }
  if (opts.dump) return [...seen];
  return { goal, nodes: seen.size, sims, ms: Date.now() - t0, maxX, maxCol: Math.floor(maxX / T), missing: picks.filter(k => !k.got).map(k => `${k.kind}@${Math.floor(k.x / T)},${Math.floor(k.y / T)}`) };
}

if (process.argv[1] && process.argv[1].endsWith('reach.mjs')) {
  const st = process.argv[2] ? [+process.argv[2]] : [0, 1, 2, 3];
  for (const i of st) console.log('stage', i + 1, JSON.stringify(reach(i)));
}

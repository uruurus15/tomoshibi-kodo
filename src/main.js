// main.js — 画面の切り替え・ループ・入出力
import { newGame, step, result, LEVELS } from './sim.js';
import { VW, VH, K } from './core.js';
import { createRenderer } from './render.js';
import { readInput, onKey, setupTouch } from './input.js';
import * as audio from './audio.js';
import { VERSION } from './version.js';
import { REWARD_TEXT, COSTUMES, RUSH } from './levels.js';
import { ACH, checkAch } from './ach.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const R = createRenderer(canvas);
const wrap = $('wrap');

let titleT = 0;
let s = null, mode = 'title', acc = 0, lastT = 0, demo = true;
let save = loadSave();
let shownBoss = false;

function loadSave() { try { return Object.assign({ unlocked: 1, best: {}, hardBest: {} }, JSON.parse(localStorage.getItem('tomoshibi.save') || '{}')); } catch (e) { return { unlocked: 1, best: {} }; } }
// ステージが増えたとき: もう全部抜けた人には新しいステージも開ける
if (save.cleared) save.unlocked = Math.max(save.unlocked, LEVELS.length);
function writeSave() { try { localStorage.setItem('tomoshibi.save', JSON.stringify(save)); } catch (e) { /* 無視 */ } }

// ---------- 画面の大きさ ----------
function fit() {
  const sc = Math.min(window.innerWidth / VW, window.innerHeight / VH);
  const k = sc >= 2 ? Math.floor(sc * 4) / 4 : sc;
  wrap.style.width = Math.floor(VW * k) + 'px'; wrap.style.height = Math.floor(VH * k) + 'px';
  wrap.style.setProperty('--k', k);
}
window.addEventListener('resize', fit); fit();

// ---------- 画面の切り替え ----------
const screens = ['title', 'select', 'howto', 'pause', 'result', 'ending', 'ach'];
function show(name) {
  mode = name;
  for (const n of screens) $('scr-' + n).classList.toggle('on', n === name);
  $('hud').classList.toggle('on', name === 'play' || name === 'pause');
  const first = name !== 'play' && $('scr-' + name).querySelector('button:not([disabled])');
  if (first) first.focus();
}

function fmtTime(t) { const m = Math.floor(t / 60), sec = Math.floor(t % 60), cs = Math.floor((t * 100) % 100); return `${m}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`; }

function startDemo() {
  demo = true;
  s = newGame(Math.min(save.unlocked, LEVELS.length) - 1, { god: true });
  s.costume = curCostume();
  R.resetLevel(s);
}

// 影: 4フレームごとの位置 [x, y, 向き]。いちばん速い時間の記録だけを残す
const GHOST_EVERY = 4;
let rec = [];
function loadGhost(id) { try { const o = JSON.parse(localStorage.getItem('tomoshibi.ghost.' + id) || 'null'); return o && o.pts ? o : null; } catch (e) { return null; } }
function saveGhost(id, time) {
  const old = loadGhost(id);
  if (old && old.time <= time) return false;
  try { localStorage.setItem('tomoshibi.ghost.' + id, JSON.stringify({ time, pts: rec })); } catch (e) { return false; }
  return true;
}
function startStage(i) {
  rush = null;
  audio.unlock();
  demo = false; shownBoss = false;
  s = newGame(i, { maxHp: hardMode ? 3 : 5, hard: hardMode });
  s.costume = curCostume();
  rec = [];
  s.ghost = hardMode ? null : loadGhost(LEVELS[i].id);
  R.resetLevel(s);
  show('play');
  banner(hardMode ? `きびしい坑道 ${i + 1}` : `ステージ ${i + 1}`, LEVELS[i].name);
  acc = 0;
}

// ---------- ボスラッシュ ----------
let rush = null; // { k, time }
const RUSH_HP = 6, RUSH_HEAL = 2;
function startRush() { rush = { k: 0, time: 0, deaths: 0 }; startRushStage(0, RUSH_HP); }
function startRushStage(k, hp) {
  audio.unlock();
  demo = false; shownBoss = false;
  rush.k = k;
  s = newGame(100 + k, { maxHp: RUSH_HP });
  s.p.hp = Math.min(s.p.maxHp, hp);
  s.costume = curCostume();
  rec = []; s.ghost = null;
  R.resetLevel(s);
  show('play');
  banner(`ボスラッシュ ${k + 1} / ${RUSH.length}`, RUSH[k].name + 'の主');
  acc = 0;
}
function rushStep() {
  if (s.cleared && s.clearT === 30) {
    rush.time += s.timeF;
    if (rush.k < RUSH.length - 1) { const hp = Math.min(s.p.maxHp, s.p.hp + RUSH_HEAL); startRushStage(rush.k + 1, hp); }
    else showRushResult(true);
  } else if (s.rushFail && !rush.done) { rush.time += s.timeF; showRushResult(false); }
}
function showRushResult(won) {
  rush.done = true;
  const t = rush.time / 60;
  let rec = false;
  if (won) { save.rushWins = (save.rushWins || 0) + 1; if (!save.slow && (!save.rushBest || t < save.rushBest)) { save.rushBest = t; rec = true; } }
  else save.rushReach = Math.max(save.rushReach || 0, rush.k + 1);
  writeSave();
  achieve({});
  $('res-body').innerHTML = `
    <div class="rtitle">${won ? 'ボスラッシュ 踏破' : 'ボスラッシュ ' + (rush.k + 1) + '体目で力尽きた'}</div>
    ${won ? '<div class="rank rS">★</div>' : ''}
    <table>
      <tr><th>倒した主</th><td>${won ? RUSH.length : rush.k} / ${RUSH.length}</td></tr>
      <tr><th>時間</th><td>${fmtTime(t)}</td></tr>
      <tr><th>いちばん速い踏破</th><td>${save.rushBest ? fmtTime(save.rushBest) : 'まだ'}</td></tr>
    </table>
    ${rec ? '<div class="newrec">最速記録！</div>' : ''}`;
  $('res-next').style.display = 'none'; $('res-end').style.display = 'none';
  show('result');
  audio.play(won ? 'relic' : 'click');
}

// 実績
let achQ = [], achBusy = false;
function achieve(ctx) {
  const got = checkAch(save, ctx);
  if (!got.length) return;
  writeSave();
  achQ.push(...got); if (!achBusy) popAch();
}
function popAch() {
  const a = achQ.shift(); if (!a) { achBusy = false; return; }
  achBusy = true;
  const el = $('achpop'); el.innerHTML = `<small>実績</small><b>${a.name}</b><i>${a.desc}</i>`;
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  audio.play('relic');
  setTimeout(popAch, 2600);
}
function buildAch() {
  const box = $('ach-list'); box.innerHTML = '';
  const have = save.ach || {};
  for (const a of ACH) {
    const d = document.createElement('div'); d.className = 'achrow' + (have[a.id] ? ' got' : '');
    d.innerHTML = `<b>${have[a.id] ? '★' : '☆'} ${a.name}</b><span>${a.desc}</span>`;
    box.appendChild(d);
  }
  $('ach-count').textContent = `${Object.keys(have).filter(k => ACH.some(a => a.id === k)).length} / ${ACH.length}`;
}

function banner(small, big) {
  const b = $('banner');
  b.innerHTML = `<small>${small}</small><b>${big}</b>`;
  b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
}

// 衣装
const shardSum = () => Object.values(save.best).reduce((a, b) => a + (b.shards || 0), 0);
const relicSum = () => Object.values(save.best).filter(b => b.relic).length;
const SHARD_ALL = LEVELS.reduce((a, L) => a + L.rows.join('').split('*').length - 1, 0);
const costumeOpen = c => c.cond === 'shards' ? shardSum() >= SHARD_ALL : c.cond === 'rush' ? (save.rushWins || 0) > 0 : c.cond === 'hard' ? Object.keys(save.hardBest || {}).length >= LEVELS.length : c.relics ? relicSum() >= c.relics : shardSum() >= c.need;
const costumeLock = c => c.cond === 'shards' ? `欠片 ${SHARD_ALL} ぜんぶ` : c.cond === 'rush' ? 'ボスラッシュ踏破' : c.cond === 'hard' ? 'むずかしいで全面' : c.relics ? '古いランタン ' + c.relics + 'つ' : '欠片 ' + c.need;
function curCostume() { const c = COSTUMES.find(x => x.id === save.costume); return c && costumeOpen(c) ? c : COSTUMES[0]; }
function buildCostumes() {
  const box = $('costumes'); box.innerHTML = '';
  const cur = curCostume();
  for (const c of COSTUMES) {
    const ok = costumeOpen(c);
    const b = document.createElement('button'); b.className = 'cos' + (c === cur ? ' on' : '') + (ok ? '' : ' locked'); b.disabled = !ok;
    b.innerHTML = `<img src="${R.heroPic(c)}" alt=""><span>${ok ? c.name : costumeLock(c)}</span>`;
    b.onclick = () => { audio.play('click'); save.costume = c.id; writeSave(); if (s) s.costume = c; buildCostumes(); };
    box.appendChild(b);
  }
  $('cos-info').textContent = `集めた灯の欠片 ${shardSum()}・古いランタン ${relicSum()}`;
}
let hardMode = false;
function buildSelect() {
  buildCostumes();
  const box = $('stages'); box.innerHTML = '';
  const hb = $('b-hard');
  hb.style.display = save.cleared ? '' : 'none';
  $('b-slow').textContent = save.slow ? 'ゆっくり：入' : 'ゆっくり：切'; $('b-slow').classList.toggle('on', !!save.slow);
  $('b-rush').style.display = save.cleared ? '' : 'none';
  $('b-rush').textContent = 'ボスラッシュ' + (save.rushBest ? '（最速 ' + fmtTime(save.rushBest) + '）' : '');
  hb.textContent = hardMode ? 'きびしい坑道：入る' : 'きびしい坑道：入らない';
  hb.classList.toggle('on', hardMode);
  $('scr-select').classList.toggle('hard', hardMode);
  if (!save.cleared) hardMode = false;
  LEVELS.forEach((L, i) => {
    const best = hardMode ? save.hardBest[L.id] : save.best[L.id];
    const locked = i + 1 > save.unlocked;
    const btn = document.createElement('button');
    btn.className = 'stage ' + L.theme + (locked ? ' locked' : '');
    btn.disabled = locked; btn.style.backgroundImage = `url(${R.thumb(L.theme)})`;
    btn.innerHTML = `<span class="no">${i + 1}</span><span class="nm">${locked ? '？？？' : L.name}</span>` +
      (best ? `<span class="best"><em class="rank r${best.rank}">${best.rank}</em> ${fmtTime(best.time)}　欠片 ${best.shards}/${best.shardTotal}${best.relic ? '　🏮' : ''}</span>` : `<span class="best">${locked ? '前のステージをクリアすると開く' : 'まだクリアしていない'}</span>`);
    btn.onclick = () => { audio.play('ok'); startStage(i); };
    box.appendChild(btn);
  });
}

let resTimers = [];
function showResult() {
  const r = result(s), L = s.def;
  const ghostNew = s.hard || save.slow ? false : saveGhost(L.id, r.time);
  const book = s.hard ? save.hardBest : save.best;
  const prev = book[L.id];
  const better = !save.slow && (!prev || 'SABC'.indexOf(r.rank) < 'SABC'.indexOf(prev.rank) || ('SABC'.indexOf(r.rank) === 'SABC'.indexOf(prev.rank) && r.time < prev.time));
  if (better) book[L.id] = r;
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, s.stage + 2));
  if (s.stage === LEVELS.length - 1) save.cleared = true;
  writeSave();
  achieve({ r });
  const rw = L.reward ? REWARD_TEXT[L.reward] : null;
  $('res-body').innerHTML = `
    <div class="rtitle">${s.hard ? 'きびしい坑道・' : ''}${L.name} 踏破</div>${save.slow ? '<div class="slownote">ゆっくりモード（記録と影は残りません）</div>' : ''}
    <div class="rank r${r.rank}">${r.rank}</div>
    <table>
      <tr><th>時間</th><td>${fmtTime(r.time)} <small>(目安 ${fmtTime(L.par)})</small></td></tr>
      <tr><th>倒れた回数</th><td>${r.deaths}</td></tr>
      <tr><th>灯の欠片</th><td>${r.shards} / ${r.shardTotal}</td></tr>
      <tr><th>古いランタン</th><td>${r.relic ? '見つけた' : '見つけていない'}</td></tr>
      <tr><th>いちばん長い連撃</th><td>${r.bestChain || 0}</td></tr>
    </table>
    ${better && prev ? '<div class="newrec">自己ベスト更新！</div>' : ''}
    ${ghostNew ? '<div class="newrec ghostrec">いちばん速い走りを「影」として残した。次から影がいっしょに走る</div>' : ''}
    ${rw ? `<div class="reward">新しい力 <b>「${rw.name}」</b><br><small>${rw.how}（次のステージから使える）</small></div>` : ''}`;
  const next = $('res-next');
  next.style.display = s.stage < LEVELS.length - 1 ? '' : 'none';
  $('res-end').style.display = s.stage === LEVELS.length - 1 ? '' : 'none';
  show('result');
  // 順に出す演出（行ごとに小さな音、印が押されたら揺れて灯籠が浮かぶ）
  const body = $('res-body'), scr = $('scr-result');
  body.classList.remove('reveal'); void body.offsetWidth; body.classList.add('reveal');
  for (const el of scr.querySelectorAll('.lant')) el.remove();
  resTimers.forEach(clearTimeout); resTimers = [];
  for (let i = 0; i < 5; i++) resTimers.push(setTimeout(() => audio.play('click'), 250 + i * 200));
  resTimers.push(setTimeout(() => {
    audio.play(r.rank === 'S' ? 'relic' : 'chime'); scr.classList.remove('shake'); void scr.offsetWidth; scr.classList.add('shake');
    const n = r.rank === 'S' ? 14 : r.rank === 'A' ? 9 : 5;
    for (let i = 0; i < n; i++) { const l = document.createElement('div'); l.className = 'lant'; l.style.left = (6 + Math.random() * 88) + '%'; l.style.setProperty('--dx', ((Math.random() - 0.5) * 80) + 'px'); l.style.animationDuration = (5 + Math.random() * 4) + 's'; l.style.animationDelay = (Math.random() * 1.6) + 's'; scr.appendChild(l); }
  }, 1500));
}

// ---------- ボタン ----------
$('b-start').onclick = () => { audio.unlock(); audio.play('ok'); buildSelect(); show('select'); };
// 前からの記録で取れている実績は、黙って記しておく
if (checkAch(save).length) writeSave();
$('b-ach').onclick = () => { audio.unlock(); audio.play('click'); buildAch(); show('ach'); };
$('b-ach-back').onclick = () => { audio.play('click'); show('title'); };
$('b-howto').onclick = () => { audio.unlock(); audio.play('click'); show('howto'); };
$('b-sound').onclick = () => { audio.unlock(); audio.setOn(!audio.isOn()); updSound(); audio.play('click'); };
$('b-slow').onclick = () => { audio.play('click'); save.slow = !save.slow; writeSave(); buildSelect(); };
$('b-hard').onclick = () => { audio.play('click'); hardMode = !hardMode; buildSelect(); };
$('b-sel-back').onclick = () => { audio.play('click'); show('title'); };
$('b-how-back').onclick = () => { audio.play('click'); show('title'); };
$('b-resume').onclick = () => { audio.play('click'); show('play'); };
$('b-retry').onclick = () => { audio.play('click'); if (rush) startRush(); else startStage(s.stage); };
$('b-rush').onclick = () => { audio.play('ok'); startRush(); };
$('b-quit').onclick = () => { audio.play('click'); startDemo(); buildSelect(); show('select'); };
$('res-next').onclick = () => { audio.play('ok'); startStage(s.stage + 1); };
$('res-retry').onclick = () => { audio.play('click'); if (rush) startRush(); else startStage(s.stage); };
$('res-sel').onclick = () => { audio.play('click'); startDemo(); buildSelect(); show('select'); };
$('res-end').onclick = () => { audio.play('ok'); show('ending'); };
$('b-end-title').onclick = () => { audio.play('click'); startDemo(); show('title'); };
$('b-pause').onclick = () => { if (mode === 'play') { show('pause'); } };
function updSound() { $('b-sound').textContent = audio.isOn() ? '音：あり' : '音：なし'; }
updSound();
$('ver').textContent = 'ver ' + VERSION;

// メニューのキー操作
onKey((code) => {
  audio.unlock();
  if (mode === 'play') {
    if (code === 'Escape' || code === 'Enter' || code === 'KeyP' || code === 'Pause') show('pause');
    return;
  }
  const scr = $('scr-' + mode); if (!scr) return;
  const btns = [...scr.querySelectorAll('button:not([disabled])')].filter(b => b.offsetParent !== null);
  if (!btns.length) return;
  let i = btns.indexOf(document.activeElement);
  if (code === 'ArrowDown' || code === 'ArrowRight' || code === 'PadDown' || code === 'PadRight' || code === 'KeyS' || code === 'KeyD') { i = (i + 1) % btns.length; btns[i].focus(); audio.play('click', 0.5); }
  else if (code === 'ArrowUp' || code === 'ArrowLeft' || code === 'PadUp' || code === 'PadLeft' || code === 'KeyW' || code === 'KeyA') { i = (i - 1 + btns.length) % btns.length; btns[i].focus(); audio.play('click', 0.5); }
  else if (code === 'KeyZ' || code === 'Enter' || code === 'Space' || code === 'PadOk' || code === 'KeyJ') { (btns[i] || btns[0]).click(); }
  else if (code === 'KeyX' || code === 'Escape' || code === 'PadBack' || code === 'Pause') {
    const back = scr.querySelector('[data-back]'); if (back) back.click();
  }
});

// ---------- ループ ----------
const DT = 1000 / 60, SLOW_K = 0.7; // ゆっくりモードは 7割の速さ
function frame(t) {
  requestAnimationFrame(frame);
  if (!lastT) lastT = t;
  // ボスにとどめを刺した直後はゆっくり（bossDeadT 0〜24 は 0.25倍、そこから 50 までにだんだん元へ）
  const bd = s && s.bossDone && !demo ? s.bossDeadT : 999, fin = bd < 24 ? 0.25 : bd < 50 ? 0.25 + (bd - 24) / 26 * 0.75 : 1;
  acc += Math.min(100, t - lastT) * (save.slow && !demo ? SLOW_K : 1) * fin; lastT = t;
  let n = 0;
  while (acc >= DT && n < 5) {
    acc -= DT; n++;
    if (mode === 'play' || demo) tickGame();
  }
  if (mode === 'title') R.title(titleT = t * 0.06); else if (s) { R.draw(s, !demo); updHud(); }
}
function tickGame() {
  const inp = demo ? 0 : readInput();
  step(s, inp);
  if (!demo && !s.bossDone && s.timeF % GHOST_EVERY === 0) rec.push(Math.round(s.p.x), Math.round(s.p.y), s.p.face);
  for (const e of s.fx) { if (e.t === 'snd') { if (!demo) audio.play(e.n, e.v); } else R.onFx(s, e); }
  R.tick(s);
  if (!demo) {
    if (s.arena && s.arenaT === 62 && !shownBoss) { shownBoss = true; banner(s.boss.sub || '', s.boss.name); }
    if (rush) rushStep();
    else if (s.cleared && s.clearT === 30) showResult();
  }
}

function updHud() {
  if (demo) return;
  $('hud-shard').textContent = `${s.shards} / ${s.shardTotal}`;
  $('hud-time').textContent = fmtTime(s.timeF / 60);
  $('hud-relic').style.display = s.relic ? '' : 'none';
  const sg = $('sign');
  if (s.nearSign && s.nearSign.text) { if (sg.textContent !== s.nearSign.text) sg.textContent = s.nearSign.text; sg.classList.add('on'); }
  else sg.classList.remove('on');
  const m = $('msg');
  if (s.msg) { if (m.textContent !== s.msg.text) m.textContent = s.msg.text; m.classList.add('on'); } else m.classList.remove('on');
  const bn = $('bossname');
  if (s.boss && !s.boss.dead && s.arenaT > 70) { bn.textContent = s.boss.name; bn.classList.add('on'); } else bn.classList.remove('on');
}

setupTouch(document.body);
startDemo();
show('title');
requestAnimationFrame(frame);

// 検証用
window.__tm = { get s() { return s; }, startStage, show, step, newGame, K, setDemo: v => (demo = v), R, showResult };

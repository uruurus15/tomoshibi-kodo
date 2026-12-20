# NOTES (開発メモ)

- 公開: https://uruurus15.github.io/tomoshibi-kodo/ （リポジトリ uruurus15/tomoshibi-kodo、Pages は main / 直下）
- 構成: src/core.js（定数・タイル・当たり判定）, sim.js（60Hz 固定の進行、DOM なし）, enemies.js, bosses.js, levels.js（32x18 のチャンクを横に join、ボス部屋は 30 幅）, render.js（canvas 手続き描画・明かり）, audio.js（合成 SFX、BGM なし）, input.js, main.js（画面・ループ）
- 検証: `node tests/test.js`（行長・到達性 reach.mjs・ランダム入力・ボスボット）。`node tests/reach.mjs <stage0>` で単独。
- ブラウザ: .claude/launch.json "tomoshibi"（8781）。`__tm.startStage(i)`、`__tm.s` が状態。音は localStorage tomoshibi.audio={on:false}。
- 公開前に `node tools/bump.mjs <版>`。
- 地形の注意: 単ジャンプ 45px(2.8タイル)・二段 +37px・ダッシュ 43px。B（壊せる壁）は到達性検査では空き扱い。

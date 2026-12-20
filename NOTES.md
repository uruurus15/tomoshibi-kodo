# NOTES (開発メモ)

- 公開: https://uruurus15.github.io/tomoshibi-kodo/ （リポジトリ uruurus15/tomoshibi-kodo、Pages は main / 直下）
- 構成: src/core.js（定数・タイル・当たり判定）, sim.js（60Hz 固定の進行、DOM なし）, enemies.js, bosses.js, levels.js（32x18 のチャンクを横に join、ボス部屋は 30 幅）, render.js（canvas 手続き描画・明かり）, audio.js（合成 SFX、BGM なし）, input.js, main.js（画面・ループ）
- 検証: `node tests/test.js`（行長・到達性 reach.mjs・ランダム入力・ボスボット）。`node tests/reach.mjs <stage0>` で単独。
- ブラウザ: .claude/launch.json "tomoshibi"（8781）。`__tm.startStage(i)`、`__tm.s` が状態。音は localStorage tomoshibi.audio={on:false}。
- 公開前に `node tools/bump.mjs <版>`。
- 地形の注意: 単ジャンプ 45px(2.8タイル)・二段 +37px・ダッシュ 43px。B（壊せる壁）は到達性検査では空き扱い。
- 2026.12.20c: 連撃（傷を受けずに当て続ける、150 フレームで切れる。3 から当てるたびゲージ +1〜6、4 連撃ごとに落とす灯の粒 +1、最大 +3、5 の倍数で知らせ）。前景の近い岩（視差 1.35）、撃破の光の輪と立ちのぼる灯、結果に最長連撃。
- 2026.12.20d: 坑道ごとに漂う粒（drawAmbient、明かりのあと加算で描く）。苔=のぼる胞子、水晶=またたき、炉=火の粉、深淵=淡い光。カメラより遅く動いて奥行きが出る。
- 2026.12.20e: 新しい敵「胞子玉」(puff, 文字 u)。76px 以内に入ると42フレームふくらんで8方向に胞子（spore 弾、1.35px/f、95フレーム）、140フレーム休む。2面の跳ね虫1、3面の跳ね虫1と盾持ち1、4面の吐き茸1を置き換え。テスト all OK（到達・ランダム入力・ボス 6/6）。
- 2026.12.20f: 影（いちばん速かった走り）。main.js で4フレームごとに [x,y,向き] を rec に積み、クリア時に記録より速ければ localStorage tomoshibi.ghost.<id> へ。startStage で s.ghost に読み、render が s.timeF/4 の位置に半透明の灯守を描く（30px 以上離れると「影」の字）。
- 2026.12.20g: きびしい坑道（save.cleared で選択画面にボタン。体力3・体力2以上の敵×1.5・ボス×1.4・敵の回復ドロップ 40%→18%。記録は save.hardBest、影は残さない）。

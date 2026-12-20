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
- 2026.12.20h: ステージ5「夜明けの帰り道」（theme dawn、dark 0.28。歩く筋は S3/S4 の形を借りた: A=S3.A, B=S4.B（S3.B だと C の高い壁を登れず reach NG）, C=S4.C, D=S3.D（H あり）, E=S4.E, F=S4.F, G=S3.G。敵と欠片は入れかえ。一方通行の足場の真下の欠片は届かない）。主「灯守の影」shade（hp34、横一文字の突進・火の扇・二段目は突進中に火を落とす＋火の雨）。全部抜けた人は unlocked を LEVELS.length に（main.js）。エンディング文と「古いランタン 5つ」。
- 2026.12.20i: 衣装（COSTUMES in levels.js: 外套/藍染め8/桜色16/炉の赤24＝ベストの欠片の合計、金の灯守＝古いランタン5つ。save.costume、s.costume を render の drawPlayerBody が使う。選ぶのはステージ選択の下の列）。
- 2026.12.21a: ボスラッシュ（全クリア後、ステージ選択の b-rush。RUSH in levels.js = 控えの間(12幅、lead())+各 ARENA、段のある床の門の下は # にする。stage 100+k、DEF(i)。倒れると s.rushFail（復活なし）。体力6、次の主の前に+2。save.rushBest/rushWins/rushReach。テスト 5. で各主をボットが倒せるか）。
- 2026.12.21b: ゆっくりモード（ステージ選びの b-slow、save.slow。main の acc に SLOW_K=0.7 をかける＝実時間だけ遅い。ベスト・影・ボスラッシュ最速は記録しない）。
- 2026.12.21c: 実績12個（src/ach.js、save.ach。踏破・ラッシュの後に checkAch、右上に #achpop。読み込み時に前の記録で取れる分は黙って記す）。タイトルに「実績」ボタン、scr-ach。
- 2026.12.21d: 敵「天井ぐも」drop（hp2、岩の天井からぶら下がり、真下 26px 以内を通ると落ちて、着地後は這って追う）。ステージ2〜5（index 1〜4）に enemies.js の ceilingSpots で 3〜6 匹を自動配置（L.dspots にキャッシュ、ボスラッシュには出ない）。
- 2026.12.21e: 動く足場 s.movers（M 横 ±44px / N 縦 ±36px、240フレーム周期の sin、幅40）。上からだけ乗れる（landMover: moveY のあと、oldB<=上端+1.5）。乗っている間は moverPos の差分で運ぶ（moveX で壁に当たる）。ステージ1F・3B・4F に1つずつ＋その上に欠片1つずつ。

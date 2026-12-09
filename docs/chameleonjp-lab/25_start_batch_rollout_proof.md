# 開始回数まとめ送信：対象別の確認台帳

> 2026-12-07 02:23 JSTの確認時点。PR検査、マージ、配備、本番バッチ・実機確認を区別する。**この表に載っていても、新方式の本番有効化やiPhone実機合格を意味しない。**

実験場の公開画面は02:00前の確認で47カード、集計欄は取得不可。既存DB台帳の読取は接続タイムアウト。過去の53作品／GitHubフォールバック48カード・54集計スラッグとの差異は未確定。違いを理由に対象外にしない。

| ゲーム・モード | PR／確認SHA | PR検査 | マージ後Actions |
|---|---|---|---|
| 実験場共通 | [#120](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/120) `62710a6d` マージ済み | [47672915381](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47672915381) 合格、[47672915314](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47672915314) 合格 | [47673587364](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47673587364) 取消 |
|  | [#121](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/121) `0fd6e2b4` マージ済み | [47673201167](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47673201167) 合格 | [47673627841](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47673627841) 合格 |
|  | [#122](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/122) `d0d6d93c` マージ済み | [47674209684](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47674209684) 合格、[47674209672](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47674209672) 合格 | [47674571142](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47674571142) 取消 |
|  | [#124](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/124) `4c2f528d` マージ済み | [47676186806](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47676186806) 合格、[47676186861](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47676186861) 合格 | [47676456242](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47676456242) 合格 |
|  | [#125](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/125) `760df1f8` マージ済み | [47676920339](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47676920339) 合格 | [47677810600](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47677810600) 合格 |
|  | [#126](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/126) `c5d95881` マージ済み | [47678166146](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47678166146) 合格 | [47678620410](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47678620410) 実行中 |
| リキッドリバーシ：CPU・端末内2Pを先行、オンラインは既存開始ID | [#14](https://github.com/chameleonjp-lab/liquid_reversi/pull/14) `fc462e17` マージ済み | [47672221960](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/47672221960) 合格 | [47673549628](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/47673549628) 実行中 |
|  | [#16](https://github.com/chameleonjp-lab/liquid_reversi/pull/16) `574ce7cd` マージ済み | [47674459363](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/47674459363) 合格 | [47676167210](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/47676167210) 合格 |
| お年玉チンチロ：専用開始と同じID、後から名前を入れる場合も維持 | [#11](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/11) `f599894f` マージ済み | [47672782117](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/47672782117) 合格 | [47673597634](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/47673597634) 合格 |
| 派遣のサンタクロース：既存機体・条件・同じ開始/結果。全体JST出力の旧件数突合は残る | [#37](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/37) `54bc4eed` マージ済み | [47673352297](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/47673352297) 合格 | 未確認 |
|  | [#38](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/38) `46157b12` マージ済み | [47675194942](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/47675194942) 合格 | 未確認 |
| ツナワタル：匿名をバッチ化、名前付き即時時間証明は従来 | [#26](https://github.com/chameleonjp-lab/tsunawataru/pull/26) `154f76e5` マージ済み | [47672810484](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/47672810484) 合格 | [47673616820](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/47673616820) 実行中 |
| エレベータージャンプ：通常・ハード。練習0、既存結果と同じ開始ID | [#34](https://github.com/chameleonjp-lab/elevator_jump/pull/34) `f8c7398d` マージ済み | [47673336740](https://github.com/chameleonjp-lab/elevator_jump/actions/runs/47673336740) 合格 | 未確認 |
| 文字数魔法：名前付き結果IDを維持。専用受付・日別の検証が残る | [#12](https://github.com/chameleonjp-lab/mojisu_mahou/pull/12) `23971a58` マージ済み | [47674105320](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/47674105320) 合格 | 未確認 |
| 尊厳3オンライン：既存試合・席の同じイベント、Worker設定変更なし | [#44](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/44) `e415a100` マージ済み | [47674657973](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/47674657973) 合格 | 未確認 |
| メジェド神は守ってる：1モード・旧キュー保全。専用SQL/日別未接続 | [#23](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/23) `e11ee162` マージ済み | [47674365918](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/47674365918) 合格 | 未確認 |
| ジャングルジム鬼ごっこ：通常・ハード・鬼ハード、専用開始の時刻を維持しJST日を別保存 | [#15](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/15) `f32a3c10` マージ済み | [47675306604](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/47675306604) 合格 | 未確認 |
| イカゲット：釣り・解体・調理、総計は釣りのみ。専用SQL連携残り | [#19](https://github.com/chameleonjp-lab/ikagetto/pull/19) `38413b6a` マージ済み | [47674929285](https://github.com/chameleonjp-lab/ikagetto/actions/runs/47674929285) 合格 | 未確認 |
| イヌボー：競技匿名の旧100件の切捨防止。専用DB隔離合格、全体日別と新接続未完 | [#50](https://github.com/chameleonjp-lab/inubo/pull/50) `cb2e026d` マージ済み | [47675369290](https://github.com/chameleonjp-lab/inubo/actions/runs/47675369290) 合格 | 未確認 |
| トマトオク：公式匿名だけ新バッチ。記名のトークンは従来、日別・通算の突合残り | [#46](https://github.com/chameleonjp-lab/tomatooku/pull/46) `c48956a8` マージ済み | [47677015997](https://github.com/chameleonjp-lab/tomatooku/actions/runs/47677015997) 合格 | [47677824576](https://github.com/chameleonjp-lab/tomatooku/actions/runs/47677824576) 合格 |
| ゴリラ豪雨：復帰を開始と数えない。マージ後CI成功・Pagesは「旧公開方式」設定で停止 | [#22](https://github.com/chameleonjp-lab/goriragouu/pull/22) `e26cf6a3` マージ済み | [47677385798](https://github.com/chameleonjp-lab/goriragouu/actions/runs/47677385798) 合格 | [47677833455](https://github.com/chameleonjp-lab/goriragouu/actions/runs/47677833455) 失敗、[47677833474](https://github.com/chameleonjp-lab/goriragouu/actions/runs/47677833474) 合格 |
| 尊厳を賭けようか2：待機では数えず最初の操作可能時に一度 | [#25](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/25) `40bf281b` マージ済み | [47677413316](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/47677413316) 合格 | [47678582256](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/47678582256) 実行中 |
| コロシャイン：操作開始一度。初回読み込み失敗でも端末保全 | [#26](https://github.com/chameleonjp-lab/koroshine/pull/26) `9f6c139e` マージ済み | [47677506570](https://github.com/chameleonjp-lab/koroshine/actions/runs/47677506570) 合格 | [47678591490](https://github.com/chameleonjp-lab/koroshine/actions/runs/47678591490) 合格 |
| ビンカラビン：中止を数えず開始・結果の既存証明を維持 | [#21](https://github.com/chameleonjp-lab/binkarabin/pull/21) `c99cf7e6` マージ済み | [47678436608](https://github.com/chameleonjp-lab/binkarabin/actions/runs/47678436608) 合格 | [47678757293](https://github.com/chameleonjp-lab/binkarabin/actions/runs/47678757293) 実行中 |
| うちかえる：武器選択後の第1波で一度 | [#41](https://github.com/chameleonjp-lab/uchikaeru/pull/41) `13eb4a10` マージ済み | [47677867149](https://github.com/chameleonjp-lab/uchikaeru/actions/runs/47677867149) 合格 | [47678603088](https://github.com/chameleonjp-lab/uchikaeru/actions/runs/47678603088) 実行中 |
| トレメシ：最初の回答可能な問題だけ。CI再確認中 | [#22](https://github.com/chameleonjp-lab/toremeshi/pull/22) `d2c98685` 未マージ | [47678410337](https://github.com/chameleonjp-lab/toremeshi/actions/runs/47678410337) 実行中 | 未確認 |
| カニジャン：実開始・再戦を区別し読み込み失敗でも保全 | [#16](https://github.com/chameleonjp-lab/kanijan/pull/16) `d3aa4cde` マージ済み | [47678212301](https://github.com/chameleonjp-lab/kanijan/actions/runs/47678212301) 合格 | [47678767202](https://github.com/chameleonjp-lab/kanijan/actions/runs/47678767202) 実行中 |
| 3度一致：実開始だけ、同じUUIDと元の時刻 | [#9](https://github.com/chameleonjp-lab/sandoicchi/pull/9) `ec8e0e03` 未マージ | [47678315477](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/47678315477) 合格 | 未確認 |
| ジョーバ：走行可能になった時だけ。Pages公開枝へのPR | [#10](https://github.com/chameleonjp-lab/johba/pull/10) `540fc927` 未マージ | [47678599889](https://github.com/chameleonjp-lab/johba/actions/runs/47678599889) 実行中 | 未確認 |
| 熊のFP探し：実ダンジョン開始のみ。旧公開枝へのPR | [#13](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/13) `abef5866` 未マージ | [47678650769](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/actions/runs/47678650769) 実行中 | 未確認 |

## 追加の対象と保留条件

- ギャラクシーシャーク・パリパリ：既存共通コードのまま隔離Chromiumで確認済み。2回開始を1送信、待機や結果再送では追加なし。個別PR不要。実験場の受理設定確認までは既定OFF。
- サイノメ：Lab #126で新しい開始UUIDと結果の対応・JST日の隔離SQL合格。ゲームの旧保存が新保存を消さないよう、端末上の保存場所の分離を検証中。
- カメレオる（通常・タイムアタック）、サバサバ（通常・エンドレス）：専用の開始証明を確定したまま切替が必要。既定OFFの候補と局所試験まで、ゲーム・DB連携は未完。通常からTAへ流用して加算しない。
- イロナラベ：匿名の一プレイが旧共通と専用の両経路へ別IDで送られることを隔離再現。本番で二重に数えているかは未確認。旧匿名と名前付きの経路の整理が先。
- ファイトフライト、タッケウ、ハナビン、サイスピ、マス目ん、カコマレ：今回の公開47カードだけでは確認できず。以前確認した台帳と現在の登録を照合する。公開変更なし。
- 間違いみっけ以下の公開ゲームは順次対象。未検証ゲームは開始条件、登録スラッグ、名前付き結果の照合が完了するまで新経路を有効にしない。

## 数値の根拠

[隔離PostgreSQLの実測](./24_batch_play_starts_postgres_benchmark.md)は100開始/試行で、旧100→新20呼び出し、本文9,000→3,900バイト、3試行のSQL時間18.298→8.382ms。全試行で過不足なし。合成モデルの36,384→5,480とは別で、実環境の月間使用量・iPhone・無料枠内の継続運用は未確認。

## 02:51 JST 追記（02:23 時点の表は当時の記録として保持）

| ゲーム・対象 | PR・確認SHA | PRの検査（公開完了ではない） |
|---|---|---|
| サイノメ | [#91](https://github.com/chameleonjp-lab/sainome/pull/91) `7dba5ee4` | [47679522488](https://github.com/chameleonjp-lab/sainome/actions/runs/47679522488) 合格、[47679514404](https://github.com/chameleonjp-lab/sainome/actions/runs/47679514404) 合格 |
| ヒトを許すな！ | [#11](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/11) `7a539018` | [47680026658](https://github.com/chameleonjp-lab/hito_wo_yurusuna/actions/runs/47680026658) 合格 |
| 尊厳を賭けようか（無印） | [#16](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/16) `48d47597` | [47680570319](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/actions/runs/47680570319) 合格 |
| ベク取る | [#8](https://github.com/chameleonjp-lab/bekutoru/pull/8) `c1803a69` | [47680061311](https://github.com/chameleonjp-lab/bekutoru/actions/runs/47680061311) 合格 |
| あなたの1秒って | [#10](https://github.com/chameleonjp-lab/anatano_1byou/pull/10) `4bd0e780` | [47680080592](https://github.com/chameleonjp-lab/anatano_1byou/actions/runs/47680080592) 合格 |
| 負けたらお前のせいだから | [#9](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/9) `5f33e961` | [47680057283](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/actions/runs/47680057283) 合格 |
| 充電ｶﾞｯ | [#10](https://github.com/chameleonjp-lab/juuden_ga/pull/10) `062cad0c` | [47680087563](https://github.com/chameleonjp-lab/juuden_ga/actions/runs/47680087563) 合格 |
| 上手に描けるかな？ | [#7](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/7) `0c4609d9` | [47680148285](https://github.com/chameleonjp-lab/jouzunikakerukana/actions/runs/47680148285) 合格 |
| 夢を見たんだけどさ | [#7](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/7) `e87fdd43` | [47680222940](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/47680222940) 合格 |
| 水滴キャッチ | [#13](https://github.com/chameleonjp-lab/suitekicatch/pull/13) `2aa4404a` | [47680301821](https://github.com/chameleonjp-lab/suitekicatch/actions/runs/47680301821) 合格 |
| 暇つぶし | [#7](https://github.com/chameleonjp-lab/himatubushi/pull/7) `99964b25` | [47680404055](https://github.com/chameleonjp-lab/himatubushi/actions/runs/47680404055) 合格 |
| 虎に優しく | [#12](https://github.com/chameleonjp-lab/toraniyasashiku/pull/12) `173aedcf` | [47680403264](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/47680403264) 合格 |
| 実験場（専用DB） | [#128](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/128) `1e0da148` | [47680466001](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47680466001) 合格 |
| サバサバ（通常・無限の匿名候補） | [#69](https://github.com/chameleonjp-lab/sabasaba/pull/69) `c796cf33` | [47681519759](https://github.com/chameleonjp-lab/sabasaba/actions/runs/47681519759) 進行中、[47681519744](https://github.com/chameleonjp-lab/sabasaba/actions/runs/47681519744) 進行中 |
| 実験場（専用DB） | [#129](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/129) `cc66b86c` | [47680979877](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47680979877) 合格 |

- 文字数魔法 #128は旧・新受付のUUID・時刻と名前あり結果の隔離SQL検査合格。#129はイヌボー・イカゲット（釣りのみ）・メジェド・サンタの統合日別検査合格。適用・有効化は別。
- カメレオるは通常・タイムアタック専用の試験で既存証明と同一UUIDを確認。実操作の開始点、Edge経路、旧版同士の競合確認が残る。トマトオクは旧履歴と専用受付を隔離照合、実測の旧経路が不明で本番切替なし。イロアテとイロナラベは匿名の二経路を隔離再現したが、本番の二重計上は未確認。
- タッケウ・ハナビン・サイスピ・マス目ん・カコマレ・ファイトフライトは[静的一覧の固定版](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/e585f1011b134a176620a47fc17d5baab1a1cfb4/games.html)に掲載。現在のDB有効登録を静的一覧で代替しない。
- 本番を書き換えず、隔離ブラウザ／隔離DB／PR CIとiPhone実機を区別する。新方式の本番有効化はまだ行っていない。

## 04:26 JST 追記：5モード・500開始の隔離比較（2026-12-07）

実験用の5種別（CPU、2人、オンライン、通常、ハード）それぞれ100開始。各モードで20ブラウザ相当が1分枠内に5回ずつ開始する同一条件を、旧方式・一括方式でそれぞれ3回比較した。通信異常なし、または各モード1件ずつDB確定後の応答を失う条件を合わせて、計12試行の最終値はすべて各モード100回・合計500回だった。実作品5件の動作実績ではない。

| 条件・指標 | 旧方式 | 一括方式 |
|---|---:|---:|
| 通常：呼び出し | 500 | 100 |
| 通常：要求のJSON本文 | 40,600 B | 12,320 B |
| 通常：応答のJSON本文 | 2,000 B | 6,700 B |
| 通常：送受信のJSON本文合計 | 42,600 B | 19,020 B |
| 通常：全呼び出し待ち時間の合計（3試行の中央値） | 296.854 ms | 90.297 ms |
| 通常：1呼び出し待ち時間 p95（3試行の中央値） | 0.879 ms | 1.645 ms |
| 応答消失5件：再送込み呼び出し | 505 | 105 |
| 応答消失5件：要求＋生成済み応答のJSON本文 | 43,026 B | 19,971 B |
| 応答消失5件：再送後の重複・欠落／SQLエラー | 0／0 | 0／0 |

計測はメモリ内の隔離PostgreSQL（PGlite 0.3.15）を1接続で直列実行。時間はJSからSQL結果が返るまでで、DB内部の処理時間ではない。JSONは未圧縮本文のみ。HTTPヘッダーやネットワーク、実際のタイムアウト待ち、同時接続のロック競合、Safari実機は測っていない。失われた5応答は返答断を模擬した件数であり、DB側のタイムアウトは発生させていない。1呼び出しあたりのp95は通常条件で増えており、送信総数減と混同しない。

測定したSQLのSHA-256：旧受付 `cd1683b205c9772e48695dfb9a2cde2a9bf610003ede5d498936a3bb23144065`、累計受付 `0296be8d98dc3be98591b5bfee79765e4a207cb6b3b5ae8ef17541e03c9dd44a`。同時実行・DB側時間切れは[別の隔離PostgreSQL試験](./24_batch_play_starts_postgres_benchmark.md)と区別する。36,384→5,480件の試算、本番負荷、無料枠の保証とは別。有効登録を照合できていない6作品はまだ対象判定保留、先行候補の有効化も行っていない。

### GitHub固定版で再実行（同日）

検証コミット [`689c225`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/689c22547a5375a22aebdabcef432ca15595ed4b) から旧・新受付SQL、月次・全体集計の土台、既存CI用fixtureをGit blob照合して取得し、一切書き換えず、同じ12試行を実行した。全試行で500開始・各モード100、再送後の誤差0、呼び出し数・JSON本文は上表と同じ。通常時の全呼び出し待ち中央値291.981→72.461 ms、1呼び出しp95 0.864→0.943 ms。受付済み応答5件消失時の全呼び出し待ち中央値433.715→73.625 ms。時間は別セッションの実測であり、初回からの性能改善とは扱わない。固定版の旧受付SQL SHA-256は `ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e`、新受付は上表と同一。いずれも本番・iPhone実機・無料枠は未検証。

### 切替判定の追加条件：1分に少数の開始が多い場合（同日、固定版）

上の固定版で、端末×モード100組を変えず、各1分枠1／2／3／5開始にばらして照合した。どの条件も集計値は入力どおり。

| 1枠の開始 | 呼び出し（旧→新） | 送受信JSON合計（旧→新） | 応答JSONのみ（旧→新） |
|---:|---:|---:|---:|
| 1 | 100→100 | 8,520→19,020 B | 400→6,700 B |
| 2 | 200→100 | 17,040→19,020 B | 800→6,700 B |
| 3 | 300→100 | 25,560→19,020 B | 1,200→6,700 B |
| 5 | 500→100 | 42,600→19,020 B | 2,000→6,700 B |

疎な1～2開始の条件では転送本文の合計は増え、応答だけの合計はどの条件でも増えた。試験のJSON本文は、圧縮・通信ヘッダーや、[Supabaseの組織単位の転送量](https://supabase.com/docs/guides/platform/manage-your-usage/egress)とは別の数値。切替判断には本番へテストを送らず、既存観測の1分枠の開始頻度、Database Egress（応答）、組織全体の残量、DB時間切れ、正規記録の未送信滞留を別々に使う。取れない指標は未確認にする。開始が少ないことを理由に既に新方式が預かった記録を旧経路へ付け替えない。既存データ・受付上限・有効化設定は変えない。

## 05:40 JSTの追記：ホーム再訪だけで保留分を再送する修正（30作品）

対象は、共通側にだけ残る開始記録について、ホームではゲーム独自の控えが空だと再送処理が起動しない28作品と、既存の先行2作品。実験場配備版 `e221df226469074a984e0044c4345fb42320f2a0` に固定し、実ブラウザのIndexedDBで原本と修正版を比較。空のホームは0、再訪で既存1件だけ、共通JS初回503後も同じJST日へ再送、新規開始ゼロ。目押しを制すは通常・ハードをそれぞれ確認し、両処理が同じ画面で起動する場合も二重送信しない。先行2作品は隔離PostgreSQLまで確認、その他は模擬受理。ゲーム本編すべてをプレイした証拠ではなく、iPhone実機、本番DBの有効登録と受理、公開後の反映は別。

| ゲームのリポジトリ | 再訪修正のPR | 確認SHA |
|---|---|---|
| galaxy_shark | [#17](https://github.com/chameleonjp-lab/galaxy_shark/pull/17) | `9e103743` |
| paripari | [#27](https://github.com/chameleonjp-lab/paripari/pull/27) | `08d4211c` |
| kanijan | [#17](https://github.com/chameleonjp-lab/kanijan/pull/17) | `3d6fa108` |
| goriragouu | [#23](https://github.com/chameleonjp-lab/goriragouu/pull/23) | `d5b7671d` |
| toremeshi | [#23](https://github.com/chameleonjp-lab/toremeshi/pull/23) | `78916a6a` |
| matigaimikke | [#9](https://github.com/chameleonjp-lab/matigaimikke/pull/9) | `e96bd867` |
| shiwakezaru | [#9](https://github.com/chameleonjp-lab/shiwakezaru/pull/9) | `f21a50d8` |
| binkarabin | [#22](https://github.com/chameleonjp-lab/binkarabin/pull/22) | `e84857fa` |
| sandoicchi | [#10](https://github.com/chameleonjp-lab/sandoicchi/pull/10) | `aadb55a5` |
| koroshine | [#27](https://github.com/chameleonjp-lab/koroshine/pull/27) | `cb56eb66` |
| songen_wo_kakeyouka2 | [#26](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/26) | `57447297` |
| emojihiroi | [#11](https://github.com/chameleonjp-lab/emojihiroi/pull/11) | `52689dd4` |
| uchikaeru | [#42](https://github.com/chameleonjp-lab/uchikaeru/pull/42) | `46678764` |
| torebaiinoyo | [#11](https://github.com/chameleonjp-lab/torebaiinoyo/pull/11) | `1c7b21f1` |
| kuma_no_fpsagashi | [#14](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/14) | `cc8f7703` |
| johba | [#11](https://github.com/chameleonjp-lab/johba/pull/11) | `3fd1bb72` |
| songen_wo_kakeyouka | [#17](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/17) | `123f911c` |
| kodomodemo_toketyau | [#12](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/12) | `2bb843a8` |
| bekutoru | [#9](https://github.com/chameleonjp-lab/bekutoru/pull/9) | `1c9f2214` |
| meoshi_wo_seisu | [#12](https://github.com/chameleonjp-lab/meoshi_wo_seisu/pull/12) | `7e8b9ecc` |
| maron_hikou | [#15](https://github.com/chameleonjp-lab/maron_hikou/pull/15) | `3957c892` |
| yume_wo_mitandakedosa | [#8](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/8) | `d5510e18` |
| suitekicatch | [#14](https://github.com/chameleonjp-lab/suitekicatch/pull/14) | `f343f72e` |
| juuden_ga | [#11](https://github.com/chameleonjp-lab/juuden_ga/pull/11) | `265ec441` |
| himatubushi | [#8](https://github.com/chameleonjp-lab/himatubushi/pull/8) | `84a2e3a2` |
| hito_wo_yurusuna | [#12](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/12) | `ad9a229e` |
| jouzunikakerukana | [#8](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/8) | `c9127945` |
| anatano_1byou | [#11](https://github.com/chameleonjp-lab/anatano_1byou/pull/11) | `51aed36d` |
| toraniyasashiku | [#13](https://github.com/chameleonjp-lab/toraniyasashiku/pull/13) | `97def535` |
| maketara_omaenoseidakara | [#10](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/10) | `106e0c67` |


元の開始判定・日時・ランキング、配信設定は変更しない。公開版へ反映するには本人のマージと配備後の読み取りを要する。開始がまだ未送信なら共有側の同じIDを保持し、旧方式に別IDで付け替えない。配備検査用の固定SHAを持つ2作品では、実ファイル照合後にマニフェストとテスト内の固定値だけを同PRで一致させ、検査は残した。

### 専用受付のマージ後ソースでの追加再検証

以下は実験場の共通ホーム修正を横展開せず、本人マージ後の固定ソースをGit blob照合して、それぞれの専用の再送処理を隔離で再実行した結果。本番DBへの適用、実機、公開バイトの照合とは別。

| 対象 | 固定コミット | 隔離確認 |
|---|---|---|
| エレベータージャンプ | [`2a6e117`](https://github.com/chameleonjp-lab/elevator_jump/commit/2a6e117966c253a5a092c5f43409453a07c619bf) | Chromium。通常・ハード、練習除外、同一ID、JST、長期保留、旧方式と名あり結果の証明、および終了時の送信上限。 |
| ツナワタル | [`888149e`](https://github.com/chameleonjp-lab/tsunawataru/commit/888149ed8fdf6742397199e068e2137ce09a5289) | Chromium。匿名の再訪、複数タブ、部分受理、元JST、旧経路、名前付き開始は既存順位証明と同一。 |
| お年玉チンチロ | [`5e1d87f`](https://github.com/chameleonjp-lab/otoshidama_chinchiro/commit/5e1d87f82801d976ad2d6a7913db9768f2526fec) | Chromium。複数タブで同一記録の取り合い、JST日付境界、部分受理、遅れて開いたときの再送。 |
| メジェド神は守ってる | [`424632d`](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/commit/424632de088957f45f4a05cc498162a78d782178) | Chromium。匿名と記名、順位証明の不正ACK拒否、旧100件の段階再送、フラグ停止後も長期保留を回復、空の間は送信0。 |
| イカゲット | [`2ddfb50`](https://github.com/chameleonjp-lab/ikagetto/commit/2ddfb503619fdaa7fcd0ffd480a210fbcfd0f0fc) | Chromium。釣り・捌き・料理の3モードを混ぜず、部分拒否の後ろの有効記録を保全。釣りのランキング証明と記録は維持。 |
| ジャングルジム鬼ごっこ | [`2ed4c92`](https://github.com/chameleonjp-lab/junglegym_onigokko/commit/2ed4c929df5334b167cd86ec9e7cad7080d57c1e) | Chromium。3モード、JST日付、閉じ直し、複数タブ、部分ACK、結果ID。 |
| イヌボー | [`d94055f`](https://github.com/chameleonjp-lab/inubo/commit/d94055fa3db62bde7c13836e7b00a4051332dc60) | Node＋模擬永続化。106件を期限・件数で削らず、旧と新を区別、参加区分、再訪、待機時間と終端拒否。 |

またイロアテ [#14](https://github.com/chameleonjp-lab/iroate/pull/14) とイロナラベ [#37](https://github.com/chameleonjp-lab/ironarabe/pull/37) は、既に共通側が持つ記録のホーム再訪だけを修正。専用匿名受付を始める・止める変更はしていない。専用匿名と旧共通のうちどちらが本番の集計正本かは現物の読取待ち。過去の別UUIDは日付・名前で推定結合しない。

### 専用集計の混在と、特定モードに集中したときの受付

Lab本人マージ済み [`37c0307`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/37c0307f5e77afffcd3c2385676ed909f013e6d7) のSQL・fixtureをGit blob照合し、隔離PostgreSQLの統合試験5件が合格。サンタの既存と新規のどちらを通算へ加えるか、サバサバの期間・通算の二重加算除外、トマトオクの既定OFFと試験ONの通算／今日／7日／30日、カメレオるの通常とタイムアタック（月間人気は通常のみ、全体の期間・通算では両方）を確認。トマトオクは試験ONで名前付き2＋匿名3＝通算5、今日3／7日4／30日4。過去・既存の順位証明を別の開始として数えない。これは試験データの値。

共通方式の別の隔離試験では、1モードに4端末から35回＋別の1回、別モードに1回。最初の時間枠は集中モード120件まで、残る21件は後送、別モードは1件受理。累計30の再送は加算0。試験DBの受付時計だけを次の枠に進め、再送後は集中モード141件・別モード1件と入力に一致。CPU等の実作品でなく合成slug。受付は**モード毎に毎分120件、1呼出し30件**の設定。そのため通信件数が減っても、特定モードで120件/分を超えるペースが続けば保留が増える。実際のゲーム別分布と滞留の長さを、既存観測で確認するまで無料枠内・即時反映を保証しない。本番受理設定は変更しない。

### 受付の復旧と開始日の照合

- 回復判定には、実際の記録送信（POST）とその受理結果を使う。前置きの通信（OPTIONS）がHTTP 200でも、開始の受理とは数えない。送信が時間切れでもサーバー側で受理している場合がある。旧受付は同じ開始ID、新受付は同じ送信元・ゲーム・日付の累計を再送する。受理確認前に端末控えを消さない。
- 旧共通のPOSTは開始IDとゲームだけを送る。元時刻は端末に保つが、既存の集計日は書き換えない。新方式では元のJST開始日を送る。順位に開始IDが必要な方式は既存の証明・時刻と集計日を別に扱う。
- 現行コード `37c0307` の隔離ChromiumとPostgreSQLでは、旧受付の受理後の応答喪失2回・画面の閉じ直し・再送後も2開始が2件のまま。回帰試験は [#133](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/133)。一つのブラウザ内で複数タブを確認した結果であり、復旧時に全端末の再送が集中しない保証ではない。
- 受付・台帳・日別読取の現物を照合できてから試験済みの1ゲーム・1モードで開始する。既存ログで回復・混雑・滞留を観察し、手動の試験記録は本番に送らない。異常時は新規の新方式への割当だけ止め、旧受付と既に割当済みの記録の排出、既存の読取を維持する。

## 2026-12-08 19:00 JST追記：旧保留の配備と直近の修正を分離

上の表は記載当時の状態。以下4件はそれぞれのPRのマージ先・固定コミットで、コード検査に加えて公開ジョブも成功したことをGitHub Actionsで確認した。本番DBでの記録受理を確認したという意味ではない。

| 対象 | マージ先・固定コミット | マージ後検査とPages |
| --- | --- | --- |
| トレメシ [#22](https://github.com/chameleonjp-lab/toremeshi/pull/22) | `main`, `6d09a77bb053ae833644235067eed8e026378ebd` | [47695992836](https://github.com/chameleonjp-lab/toremeshi/actions/runs/47695992836) 検査・配備とも成功 |
| 3度一致 [#9](https://github.com/chameleonjp-lab/sandoicchi/pull/9) | `main`, `1003ea0ecde4a00ef8679ca099d1733b45ffd860` | [47678783826](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/47678783826) 検査・配備とも成功 |
| ジョーバ [#10](https://github.com/chameleonjp-lab/johba/pull/10) | `claude/eager-wozniak-1oe5zz`, `c4b90eec8ad057942feb1d350d57ce51c8763725` | [47695982588](https://github.com/chameleonjp-lab/johba/actions/runs/47695982588) 検査・配備とも成功 |
| 熊のFP探し [#13](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/13) | `claude/beautiful-allen-ub85cz`, `173222f45aa0dc05b83d8ce7580a6f674fa2726e` | [47696002683](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/actions/runs/47696002683) 検査・配備とも成功 |

- お年玉チンチロ [#14](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/14) は、未送信開始を別のIndexedDBで保全して元ID・開始日時を維持する修正。最新 `609a3f2` の[通常テスト・公平性・ビルド](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48030733223) 成功。新方式はOFFのまま。PRは未マージの確認時点であり、旧日付データの集計・iPhone実機・本番は別途確認。
- ファイトフライト [#37](https://github.com/chameleonjp-lab/faitofuraito/pull/37) は、#36マージ後の実弾描画検査の修正。最新 `abaa845` は [48032193719](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48032193719) でChromium 2組・WebKit 1組成功。PRは未マージの確認時点であり、PR時の配備スキップは予定どおり。ゲームの一時停止ガードと集計コードは不変。
- 本番Supabaseは復旧確認待ち。上記の検査成功では本番受理済み・無料枠内の運用・公開時の描画実機を判定しない。

### 19:20 JST確認：上記2件のマージ後の状態

- お年玉チンチロ #14：`38916d5f0c4283bfa1da4d849f7032eb80949de6` の [48034853589](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48034853589) で検査・Pages配備とも成功。未送信記録の保全改善のみ。
- ファイトフライト #37：`913fca2d23e4c78a114e3b2802ba3aea797c6de5` の [48034846132](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48034846132) はChromium 2組・WebKit 1組・Pagesの全ジョブ成功。#36の失敗した配備手順はこの固定版で解消。
- いずれも新方式の既定OFF・本番DB設定は不変。配備成功と、実ユーザーの開始記録の本番受理やiPhone実機検証を区別する。

## 2026-12-08 23:45 JST：開始回数のマージ後確認

| 対象 | 確認したコミット | 検査と配備 |
|---|---|---|
| ツナワタル受付の拒否位置 [#160](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/160) | `e3638c5c604924936f5a63b919e30ab2d005fa53`（mainへマージ） | [48065814541](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48065814541)：検査・Pages成功。SQLは未適用。 |
| メジェド受付の拒否位置 [#161](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/161) | `a29c3b1d605ee82039c32c7f1516c8088d461b32`（mainへマージ） | [48076240910](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48076240910)：検査・Pages成功。SQLは未適用。 |
| ジャングルジム鬼ごっこ受付の拒否位置 [#162](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/162) | `59712a05bb369b00e0c7ff27c2e6a6fcd011677c`（mainへマージ） | [48082555288](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48082555288)：検査・Pages成功。SQLは未適用。 |
| ツナワタル：旧記録保留と後続送信 [#28](https://github.com/chameleonjp-lab/tsunawataru/pull/28) | `5ee0fb328adbb554e4438d7c03cab895453d11fe`（mainへマージ） | [48065806584](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/48065806584)：検査・Pages・公開版動作合格。 |
| メジェド：旧記録保留と送信間隔維持 [#26](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/26) | `0a3e2abd45819f7f3f55cb67db2b468860e27a3f`（mainへマージ） | [48076247978](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48076247978)：検査・Pages成功。 |
| イカゲット：釣り・解体・調理、別タブ受理後に結果を再開 [#22](https://github.com/chameleonjp-lab/ikagetto/pull/22) | `7401b505b6499121697611ee7f5c9d4f4b7129a7`（gh-pagesへマージ） | [48070921950](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48070921950)：検査合格、公開フラグが空でPagesはスキップ。 |
| ジャングルジム鬼ごっこ：通常・ハード・鬼ハード、期間外と明示された開始の結果は送信せず記録を保持 [#18](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/18) | `430b5162ed15f5889693113d1a277c36ac8395e5`（gh-pagesへマージ） | [48082567585](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48082567585)：検査合格、公開フラグが空でPagesはスキップ。 |
| リキッドリバーシ：CPU・端末内2人戦の保留発見 [#37](https://github.com/chameleonjp-lab/liquid_reversi/pull/37) | `2205ad2234e4579951d12565706196d71510ae2d`（未マージ） | [48084030642](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48084030642)：最新PRの検査中。隔離Chromiumでは端末保存制限、部品503、元JST日での再送を確認済み。オンラインは旧経路のまま。 |
| お年玉チンチロ：別タブの競合を含む旧開始記録 [#15](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/15) | `6f57eb08737eae84faece4fc6e87b06978886c66`（mainへマージ） | [48050756542](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48050756542)：検査・Pages成功。 |

- 本番Supabase、開始回数の表示、名前付きスコアの実受理、iPhone実機は未検証。現在の新方式は有効化しない。
- 配備スキップを成功または配備失敗と扱わない。イカゲット・ジャングルジムは既存の公開判定を維持。公開設定の有効化は別判断。既存運用とリポジトリ変数を本人が照合し、認められた公開フローで同じコミットの公開ジョブが成功して初めて配備済みとする。
- メジェド・ツナワタル・ジャングルジムの開始回数の切替では、先に診断付き専用受付の適用済み定義と停止を照合し、端末側の有効化は別変更で行う。期間外の記録、識別子衝突、受理済み記録を別々に扱う。

## 2026-12-09 02:20 JST：開始回数の配備証拠を再照合

以前の時点表は履歴として残す。ここではPRの最新差分、マージ版の検査、実際の配備を分ける。

| 対象 | マージ版またはPRの固定版 | 確認内容 |
|---|---|---|
| 3度一致 [#9](https://github.com/chameleonjp-lab/sandoicchi/pull/9) | `1003ea0ecde4a00ef8679ca099d1733b45ffd860` | [固定版のCI・Pages](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/47678783826)成功。 |
| トレメシ [#22](https://github.com/chameleonjp-lab/toremeshi/pull/22) | `6d09a77bb053ae833644235067eed8e026378ebd` | [固定版のCI・Pages](https://github.com/chameleonjp-lab/toremeshi/actions/runs/47695992836)成功。 |
| ジョーバ [#10](https://github.com/chameleonjp-lab/johba/pull/10) | `c4b90eec8ad057942feb1d350d57ce51c8763725` | [固定版のCI・Pages](https://github.com/chameleonjp-lab/johba/actions/runs/47695982588)成功。 |
| 熊のFP探し [#13](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/13) | `173222f45aa0dc05b83d8ce7580a6f674fa2726e` | [固定版のCI・Pages](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/actions/runs/47696002683)成功。 |
| サイノメ [#93](https://github.com/chameleonjp-lab/sainome/pull/93) | `6c13d74bcf9a5db173cf8fbbecbd0bc503b6478d` | [検査](https://github.com/chameleonjp-lab/sainome/actions/runs/48099890396)・[配備](https://github.com/chameleonjp-lab/sainome/actions/runs/48099890255)成功。送信済みの範囲だけ確認。 |
| 実験場 [#164](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/164) | `37db59ad4dc6b808009788db45af7605ae4688d1` | [マージ後CI・Pages](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48113411274)成功。診断付きSQLの本番適用は行っていない。 |
| サイノメ [#94](https://github.com/chameleonjp-lab/sainome/pull/94) | `c7a0dfc66db0b229629c91dfabce3a5384324467` | [指定の配備](https://github.com/chameleonjp-lab/sainome/actions/runs/48113423788)はテスト成功後、GitHubの成果物照会で失敗。[別の自動配備](https://github.com/chameleonjp-lab/sainome/actions/runs/48113419526)の成功と区別し、指定配備の確認は残す。 |
| ファイトフライト [#38](https://github.com/chameleonjp-lab/faitofuraito/pull/38)・[修正 #39](https://github.com/chameleonjp-lab/faitofuraito/pull/39) | `b7b9475909e47e101a5cd2c895ff91bb67152c9a`・`5accf9400e8c84077eb997f3e6e683559536c827` | [#38のマージ後検査](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48099876810)はChromiumの時間切れで未配備。[#39のPR検査](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48111135283)はChromium両シャードとWebKit成功。マージ後は別途確認。 |
| サバサバ [#69](https://github.com/chameleonjp-lab/sabasaba/pull/69)・[#70](https://github.com/chameleonjp-lab/sabasaba/pull/70)・[#71](https://github.com/chameleonjp-lab/sabasaba/pull/71) | `df975be6006c7f8dbc5f5bbd1adb89f2239418bb` | [マージ後ビルド・Pages](https://github.com/chameleonjp-lab/sabasaba/actions/runs/47940920252)成功。通常・エンドレスの保留分と送信間隔をモードごとに維持する変更。新方式はOFF。 |

この表は本番Supabase受理や実機の証明ではない。現行台帳で対象を確認できない候補も引き続き保留。開始ID・日別集計・本番SQL・有効化フラグ・公開設定は、この記録追記では変更しない。

## 2026-12-09 08:20 JST：前回の失敗と後続版の検査・配備を再照合

前の表の失敗は発生時の記録。後続版のGitHub Actionsを以下に固定し、公開済み・検査だけ成功・未マージを分ける。

| 対象 | 確認版 | 検査と配備 |
|---|---|---|
| ファイトフライト [#40](https://github.com/chameleonjp-lab/faitofuraito/pull/40) | `34735e74f666e4d9bacf30c1e38d26ed18cf0b61` | [48131265583](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48131265583) Chromium両分割、WebKit、Pages成功。#38と#39のマージ後の失敗とは別の後続版。 |
| サイノメ [#95](https://github.com/chameleonjp-lab/sainome/pull/95) | `f314beb5c48675e40ecb0b7eaf4b041bd32e6f96` | [48131255208](https://github.com/chameleonjp-lab/sainome/actions/runs/48131255208) 同名配布物の衝突対策後、マージ版の検査・Pages成功。 |
| メジェド [#26](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/26) | `0a3e2abd45819f7f3f55cb67db2b468860e27a3f` | [48076247978](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48076247978) 検査・Pages成功。新集計は無効。 |
| 実験場 [#161](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/161) | `a29c3b1d605ee82039c32c7f1516c8088d461b32` | [48076240910](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48076240910) 検査・Pages成功。診断用SQLの本番適用を示すものではない。 |
| イカゲット [#22](https://github.com/chameleonjp-lab/ikagetto/pull/22) | `7401b505b6499121697611ee7f5c9d4f4b7129a7` | [48070921950](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48070921950) ゲーム・ランキング・モバイル検査は成功。Pagesはスキップ、公開版の更新は未確認。 |
| リキッドリバーシ [#38](https://github.com/chameleonjp-lab/liquid_reversi/pull/38) | `0a46c13c70dcd437633007ad4d5eb48bd99a6420` | [48178129719](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48178129719) PRのビルドと対戦テスト成功。未マージ、Pages未反映。オンラインの開始ID経路は従来どおり。 |

Pagesジョブの成功は本番Supabaseでの受理を意味しない。新方式を有効にせず、復旧後に本番の受付定義・登録・既存集計を照合する。iPhone実機は未確認。

## 2026-12-09 10:45 JST：終了時の送信試行と通信量の試算

- 実験場 [#168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) の固定版 `0b9f5a22dd6b8c8e52c6ce4420668c438807905f` は [検査・ビルドに成功](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48200697321)。定期確認中と、端末内で開始記録を移送中という別々の区間で、重なった終了通知を受けた後の送信試行を確認。最新回帰検査は模擬環境。ブラウザの戻る操作で同じページが実際に復元されるケース、iPhone実機、本番の受理は未確認。
- お年玉チンチロは開始受付の実験場 [#166](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/166) と端末側 [#16](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/16) がそれぞれ [CI](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48167348199)・[CI](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48169591974) に合格。期間外の位置が明示される場合と旧式の曖昧な応答は区別する。本番SQL未適用、新方式はOFF。
- 試算条件：リキッドリバーシの通常の開始を例に、旧1件のJSON本文83 B、新1まとめのJSON本文126 B（累計2桁の固定例）。36,384 × 83 = 3,019,872 B、5,480 × 126 = 690,480 Bで約77.14%減。5,480件に一律5%の再送（274件）を足した場合は725,004 Bで約75.99%減。5,480は提供された試算の件数、5%は感度確認用の仮定であり測定ではない。応答、HTTPヘッダー、圧縮、全ゲーム・モードでの実際の分布、本番DB時間とタイムアウト、無料枠での持続性は含まない。

## 2026-12-09 12:25 JST：対象数とリキッドリバーシの後続検査

- 実験場の固定版 `22ff5f3ddc9cc8cc2cfd4d30561800e2fa15aaeb` の[GitHub台帳](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/22ff5f3ddc9cc8cc2cfd4d30561800e2fa15aaeb/catalog/games.json) は有効表示の 54 行、URL 48 件。モードが同じURLにまとまるのは、目押しを制す（2）、間違いみっけ（3）、サバサバ（2）、ファイトフライト（2）、エレベータージャンプ（2）。台帳の分類は `shared` 39 行・`verified` 15 行。これは掲載スナップショットの分類で、まとめ送信で共通受付を使うか、実稼働中かを保証しない。
- 同固定版の[静的作品一覧](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/22ff5f3ddc9cc8cc2cfd4d30561800e2fa15aaeb/games.html) は 53 件の作品リンク。作品リンクを集計モード数の代わりに使わない。別名・旧URL・専用開始を突合するまでは、一致しない行を対象外にしない。
- リキッドリバーシ [#38](https://github.com/chameleonjp-lab/liquid_reversi/pull/38) の固定版 `95bd2605f0905e2ac2da93b92ed427fe4cef4f6d` は [CI 48216260701](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48216260701) 成功。終了中に端末記録が移るケースも標準検査で実行、36 件成功。模擬では新方式OFF時にCPU・同端末2P・オンラインの新しい開始が旧受付のまま、既に保全された新方式側の開始は元JST日・ID・モードを維持した。未マージ。iPhone実機、本番集計の受理・照合は未確認。

## 2026-12-09 12:35 JST：公開一覧と固定集計台帳の差分5作品

| 対象 | GitHubソースで確認した経路 | 未確認・切り替え時の条件 |
|---|---|---|
| [カコマレ](https://github.com/chameleonjp-lab/kakomare/blob/898094f71fa34e8223259199d32342e84e972872/src/app/AppController.ts) | 共通開始記録と、名前付きランキングの開始受付が別。 | ランキング開始IDを維持し、どちらが表示集計の正本か確認。 |
| [マスメン](https://github.com/chameleonjp-lab/masumen/blob/974221386e5577d8fa8dc1c05d9b3af169eaa0e1/client/src/components/GameCanvas.tsx) | battle状態で共通開始を送る。ランキング用プレイセッションは別。 | 実戦遷移の一回性と既存の名前付き開始ID・結果送信を維持。 |
| [ハナビン](https://github.com/chameleonjp-lab/hanabin/blob/076e11589e37283d22f4527194c98ebf4c712656/src/game/controller.js) | 共通開始記録と、名前付き結果に必要な開始ID・再送経路が別。 | 共通開始とランキングの再登録が同じプレイを二重計上しないことを確認。 |
| [サイスピ](https://github.com/chameleonjp-lab/saisupi/blob/2ef7f6226808c80fbf973aad9ae3be917b79064e/js/main.js) | 共通開始記録と、名前付きの `startPlay` が別。 | 名前付き受付が集計へ影響するか確認し、別経路を同時加算しない。 |
| [タッケウ](https://github.com/chameleonjp-lab/takkeu/blob/6268e58632536d5c467ab62bcef30d8c98761b7e/ranking-manifest.json) | 名前付き `start_takkeu_clear_play_v2` と匿名 `start_takkeu_guest_play_v1` の専用受付。 | 共通受付を追加するだけでは移行不可。既存の受付、累計の参照元、開始IDを照合する。 |

この5作品を固定台帳からの欠落だけで対象外にはしない。上表はソースに存在する経路の確認であり、本番の登録・受理・重複有無を示さない。本番集計・設定・配備は未変更。

### 12:55 JST追記：4作品の既存保全PRと名前付き受付

- カコマレ [#48の配備](https://github.com/chameleonjp-lab/kakomare/actions/runs/47867253525)、マスメン [#78の配備](https://github.com/chameleonjp-lab/masumen/actions/runs/47867226745)、サイスピ [#21の配備](https://github.com/chameleonjp-lab/saisupi/actions/runs/47873800186) はマージ後のbuild/verifyとdeployが成功。ハナビン #76 はマージ後の[Node](https://github.com/chameleonjp-lab/hanabin/actions/runs/47916920430)・[Chromium/WebKit](https://github.com/chameleonjp-lab/hanabin/actions/runs/47916920197)が成功、対応版の公開は未確認。これらは開始控え保全の根拠であり、まとめ送信の有効化ではない。
- 名前付き開始のコードでは、カコマレ・ハナビンが `start_game_play_v1`、マスメンが既存開始UUIDを渡す `start_masumen_play_v1`、サイスピは開始UUID引数のない `record_game_play`。名前付き経路を一律置換せず、該当作品の合計が参照する経路と二重加算回避を隔離試験で区別する。サイスピの旧受付に開始UUIDの再送保証があるとはみなさない。
- タッケウの[既存検証資料](https://github.com/chameleonjp-lab/takkeu/blob/6268e58632536d5c467ab62bcef30d8c98761b7e/docs/verification/guest-play-count/README.md)では匿名開始は合計のみ、名前あり人数に含めない。本番の定義・登録・実測は依然として復旧待ち。

### 通信量の比較補足：送信本文と応答本文を分ける

| 同じ仮定の送信回数 | 旧方式 36,384件 | 新方式 5,480件 |
|---|---:|---:|
| ブラウザから送るJSON本文 | 3,019,872 B（83 B/件） | 690,480 B（126 B/件） |
| Supabaseが返す成功JSON本文のみ（全件成功の例） | 145,536 B（4 B/件） | 372,640 B（68 B/件） |

旧リキッドリバーシは[成功時にJSONの `true` を読む](https://github.com/chameleonjp-lab/liquid_reversi/blob/7ecf5c46a7ebd1632f242f919674579320d3b148/src/game/play-count.js#L126-L151)。新方式の[受理応答](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/d295a53d63bf808ce44dd20575d56b9464a3d658/docs/chameleonjp-lab/sql/lab-play-start-batch-v1.sql#L123-L133)は状態・累計・再試行間隔を返し、累計12・再試行なしを空白なしで表した例は68 B。仮に追加274件も同じ大きさなら391,272 Bだが、失敗時の実際の応答とは限らない。応答ヘッダー・圧縮・実測を含めていないため、この比較だけでは請求対象の通信量が増えるとも減るとも判断できない。

[Supabase公式のEgress定義](https://supabase.com/docs/guides/platform/manage-your-usage/egress)はサービスからクライアントへ出る通信。前記の約76%減は送信本文に限り、無料枠に収まる根拠にはしない。復旧後に実際に上限に達した指標と期間を先に特定し、開始受付・一覧やランキングの読み取りを分けて比較する。リキッドリバーシの[部屋接続・対戦WebSocket](https://github.com/chameleonjp-lab/liquid_reversi/blob/7ecf5c46a7ebd1632f242f919674579320d3b148/src/ui/online-room.js#L288-L308)はCloudflare側なので、Supabase開始受付の試算には含めない。本番の照会・変更・試験送信は行っていない。

### 2026-12-09：120開始の隔離SQL計測

実験場の固定版 [d295a53](https://github.com/chameleonjp-lab/chameleonjp_lab/tree/d295a53d63bf808ce44dd20575d56b9464a3d658) の標準開始テストのfixtureと4本のSQLを、PGlite 0.3.14の空DBで使用。1ゲーム、8ブラウザ相当×15開始、JST同日、直列呼出しで各3回。DBを毎回作り直し、旧→新・新→旧・旧→新の順で測定。アプリやネットワークではなく、JSからローカルDBクエリの応答までを計測。全試行で集計は120、最初の要求を再送した後も120、時間切れ0。

| 方式 | SQL受付の呼出数 | 合計実行時間（3回の値、ms） | 1回あたりのp95（3回の値、ms） |
|---|---:|---|---|
| 旧：開始ごとに1回 | 120 | 104.063 / 65.241 / 60.676 | 1.406 / 0.747 / 0.699 |
| 新：1ブラウザ分をまとめて1回 | 8 | 13.722 / 9.416 / 11.517 | 6.144 / 3.358 / 3.748 |

再現：同じ固定版の [scripts/test-lab-play-start-batch.mjs](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/d295a53d63bf808ce44dd20575d56b9464a3d658/scripts/test-lab-play-start-batch.mjs) のfixtureを初期化し、`lab-counted-starts-v1.sql` → `20261128_lab_monthly_game_plays_v1.sql` → `20261130_lab_play_summary_v1.sql` → `lab-play-start-batch-v1.sql` を適用する。架空モードを登録し旧・新を有効化、匿名ロールから、旧は異なる120 UUIDを順に、新は異なる8 producer UUIDから各累計15を送る。応答後は `get_game_play_stats` の `total_play_count` を確認。測定区間に初期化・再送・読み取りは含めない。PGliteの直列比較であり、同時接続下のDB処理、Supabase実測、Safari実機、無料枠の証明ではない。

### 2026-12-09：16接続の隔離SQL計測（PostgreSQL 17.10）

上と同じ固定版・fixture・4本のSQLを、ローカルの新規PostgreSQLに適用。試行ごとに別DBを作成し、匿名相当の接続を同時に最大16本使用。新旧は別の同一構成の架空モードで比較。全3試行で各120開始を集計、時間切れゼロ。ネットワークのないDB内試験ではなく、同一コンピュータのループバック接続でクライアントのクエリ送信から応答まで計測した。

| 方式 | SQL受付の試行数（再試行を含む） | 混雑での再試行応答 | 経過時間（ms） | 個々の応答p95（ms） |
|---|---|---|---|---|
| 旧：1開始につき1回 | 120 / 120 / 120 | 0 / 0 / 0 | 43.690 / 54.661 / 41.722 | 9.305 / 12.013 / 7.118 |
| 新：8ブラウザ分×15開始 | 24 / 24 / 23 | 16 / 16 / 15 | 8.047 / 5.567 / 5.295 | 0.918 / 1.096 / 1.061 |

別の試験では、1モードの受付をトランザクションで一時的に占有し、そのモード12件・別モード4件を同時に依頼した。占有中の12件は全件が再試行応答、別モードは各試行で1〜3件を受理。占有解除後に同じID・累計を再送して12件が集計された。再試行応答を時間切れや欠損に含めない。負荷計測では回数と整合性を比べるため試験内ですぐ再試行した。利用者端末の実際の待ち時間（本来のバックオフ）、分単位の飽和、本番Supabaseの性能・課金・iPhone実機はこの測定に含まない。

### 2026-12-09 13:45 JST：部分受理の進捗と滞留を分ける

共通送信 [PR #168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) の固定版 `f78d55380e7e67e95b0026e531984f9953a8b671`。旧版では受理累計が30→60→90と前進しても失敗と同じように送信間隔を伸ばし、3回目の部分受理後は120秒待った。修正版は集計が進むとバックオフ段階を初期段階に戻し、サーバー応答の下限とモード単位の60秒間隔を維持する。進まない応答の連続では待ち時間を延ばす。終了イベントによる前倒しも既存制約のまま。

- ローカル模擬IndexedDB：旧版で3回目の部分受理後に60秒で送れず失敗、修正版では正常な部分受理3回・連続無進捗・再開して120全件完了を確認。
- [固定版CI](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48229350373)：標準検査・Chromium実IndexedDBの追加ケース・WebKit端末模擬の既存確認が成功。PRの配備はスキップ。未マージで本番変更なし。
- 300開始が未送信、毎回30ずつ成功、サーバーの待ち指定60秒一定、画面を開いたまま、他の混雑なし、の**試算**では初回送信後の完了は旧約76分（乱数中央値）→修正後約9分。上の16接続の実測とは別。通信障害が続く場合、OSのバックグラウンド制御、実際の端末や本番の待ち時間は含まない。

### 2026-12-09 14:20 JST：旧受付の保留を1件単位に分離

通常の保存先が使えずIndexedDBに保全したV1の1件が、理由不明の `false` を返したとき、旧版はその1件の再試行時刻を全体に適用していた。後ろの正常な記録が次の送信枠で送れないことを再現。共通送信 [#168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) の `616888d9fd1fb04f58fd6cfd2c65b3ffaeba5b0c` では、予備控えに該当IDだけの再試行時刻を保存し、全体の60秒間隔と分離した。理由不明の記録は元ID・元日時のまま残し、別経路に送ったり無効と確定したりしない。

実Chromiumの隔離試験で旧実装は失敗、修正版は3回連続成功。[固定版CI 48234238568](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48234238568)も成功。開き直し後、次の60秒枠で正常な記録のみが送信され、確認応答で正常な1件だけを整理し、曖昧な1件は残る。これは通常の開き直しの検証。「戻る」で破棄前のページがそのまま復元されるケースと、iPhone実機、本番の受理は未確認。PR未マージ。

### 2026-12-09 14:30 JST：最近追加の3作品の配備と再開条件

| 対象 | マージ版と配備 | 本番の残り |
|---|---|---|
| 文字数魔法 #14 | `9687850d55b9da271f1a238e66b1fcefc90b962a`、[47949987308](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/47949987308) のChromium・WebKit・配備成功 | 新方式はOFF。本番受付・集計表示・ランキング整合は復旧後に照合。 |
| Galaxy Shark #21 | `4a7f7e9d8d8015a2f80e8b849fd24ffa1375d5d9`、[47986712874](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/47986712874) の配備成功 | 新方式はOFF。匿名の数え方と名前付き開始証明が同じプレイを二重に加算しないことを照合。 |
| 尊厳を賭けようか3 #44・#45 | #44 [47676235480](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/47676235480) は既存ランキングが準備されていないと判定され配備未実行。#45 `0044c4ee7af6c23ee24193aedd4ea23fcb5a5683` は [隔離CI](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/47916983770) 成功、[配備](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/47916983936) は取り消し。 | オンラインの開始はゲームページではなく既存対戦サーバーが扱う。両者準備後に2席、待機・再接続は0、再戦は新ID。開始の受理が確認できない結果は保持。復旧後に正規の配備検査と別に対戦サーバー採用版を照合する。 |

CI、Pages公開、対戦サーバーの採用、Supabaseでの受理を互いに代用しない。検査や公開設定、本番SQLを変更していない。

## メジェド専用キューの部分受理・回復待ち（2026-12-09 14:45 JST）

- [メジェド #28](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/28) 未マージ、`5feb63a2de6e0da10a92d4d23004572fceaea646`。部分受理が続くのに通常の1分間隔が伸びる旧版の挙動を隔離Chromiumで再現。変更版は進展時の通常間隔、受付指定90秒、進展なしの60/120/240秒、再読み込み後の元IDと受理状態を検証済み。ゲームの開始条件、記録の日付、名前付きの結果照合、無効フラグは変更なし。
- [Actions 48237734563](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48237734563)：指定コミットの配備用ファイル検査は合格。回帰ブラウザ試験は隔離環境で別に実施（Actionsでは未実行）。PR上の配備ジョブは対象外、iPhone実機・Supabaseの本番受理・公開反映は未確認。

## 専用キューの部分受理確認（2026-12-09 15:00 JST）

| 対象 | 固定コミット・検査 | 変更と限界 |
|---|---|---|
| [ジャングルジム鬼ごっこ #19](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/19)：通常・ハード・鬼ハード | `1e555e31e27e98993af630d455b73ccdf363428f`、[Actions 48239745958](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48239745958) の配備用パッケージ検査成功。 | 一部受理が続くと通常間隔へ戻し、サーバー指定の待ち時間は維持。隔離Chromiumで別タブ・再読み込み・元ID・受理済みだけの結果送信を3モード確認。 |
| [イカゲット #23](https://github.com/chameleonjp-lab/ikagetto/pull/23)：釣り・解体・調理の専用受付 | `f29c6bc4784713fecd07125853157e0af5952d22`、[Actions 48240110989](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48240110989) で隔離ブラウザ・ゲーム・ランキング・モバイル検査および配布物の検査成功。 | 専用キューで旧版の間隔伸長を再現し、部分受理と別タブの期限・重複防止、後で有効分が受理されても拒否された開始は未受理扱いのままを確認。 |

両PRとも未マージ。PR上の配備ジョブは対象外。公開反映、実機、本番集計への受理は未確認。新集計の有効化・本番SQL変更はしていない。

### ブラウザの「戻る」で同じ画面が復元される場合

| 場面 | 証拠・判定 |
|---|---|
| タブを閉じて新しいタブで開く | [#168の隔離Chromium試験](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/616888d9fd1fb04f58fd6cfd2c65b3ffaeba5b0c/scripts/test-play-start-fallback-v2-browser.mjs#L49-L85)で保存内容の読み戻しを確認。 |
| `pageshow` への反応 | [同試験の合成イベント](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/616888d9fd1fb04f58fd6cfd2c65b3ffaeba5b0c/scripts/test-play-start-fallback-v2-browser.mjs#L136-L167)で確認。ブラウザが古い画面を復元した証拠ではない。 |
| 同じ画面をブラウザの履歴から復元（BFCache） | 隔離Linux Chromiumでは「戻る」が新規読み込みになり、`pageshow.persisted=false`。旧画面が復元された場合とiPhone Safari実機は未確認。不具合が発生したという判定ではない。 |

追加試験は模擬受付で行う。タブAで1件を保存し別ページへ移動、同じオリジンのタブBで受理してからAに戻る。ブラウザが生成した `pageshow.persisted === true` と同じ文書であることを確認し、元ID・日付を保持、再送による増分0、新しい開始1件による増分+1をそれぞれ照合する。新規読み込みしか起きなければ、同じ画面の復元は未確認のままとする。

## イヌボーの匿名開始接続（2026-12-09 15:40 JST）

- [イヌボー #53](https://github.com/chameleonjp-lab/inubo/pull/53) は未マージ、`3af900952a9468b775b5cde3cb79d28a1e88da3b`。匿名競技の新規分のみ、専用受付へ同じ開始ID・JST日・順番を渡す候補。名前付きの開始・完走は元ID、旧方式の未送信分は旧方式、練習は送らない。既定OFF、SQL・公開・契約変更なし。
- [固定版Actions 48244670722](https://github.com/chameleonjp-lab/inubo/actions/runs/48244670722) の型検査、単体、Chromium4組とレビュー検査に合格。[ブラウザ試験ログ](https://github.com/chameleonjp-lab/inubo/actions/runs/48244670722/job/148100068604) に、2タブ・応答消失・再開時の同じID・日付またぎを検証する新テストの合格を確認。模擬受付であり、本番の稼働・公開・実機は未確認。

## カメレオるの通常・タイムアタック（2026-12-09 15:45 JST）

[カメレオる #63のマージ固定版](https://github.com/chameleonjp-lab/chameleol/commit/96449baa92b940783df63dee32df687ced3a6959)の[統合試験](https://github.com/chameleonjp-lab/chameleol/blob/96449baa92b940783df63dee32df687ced3a6959/tests/network/verify-guest-rollout-browser-db.mjs)を、Chromium・隔離PGliteの実SQLと専用受付コードで再実行。通常2件／タイムアタック1件のDB受理、応答消失後の同じID再送で重複0、期間外1件を元JST日付のまま保持、再読み込み後の後続受理、1分の間隔と対象モードの分離を確認。試験用に隔離DBのみ有効化。公開版・iPhone実機・本番受理は未確認。

## ファイトフライト：静的台帳と集計対象の切り分け（2026-12-09 15:50 JST）

GitHub上の [旧固定台帳](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/1d740d75926bea8d59db98dfecbd74728a2ee721/catalog/games.json) と [現行と同一の固定台帳](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/22ff5f3ddc9cc8cc2cfd4d30561800e2fa15aaeb/catalog/games.json)（現行blob `a62ef1a857ab0f9dbec49d88f729f31a80c62e0f`）では、`faitofuraito_normal` と `faitofuraito_easy` は両方 `is_active: true`。先行監査の「フォールバック非アクティブ」という記載をこのGitHub上の台帳にそのまま当てはめない。本番DBの稼働・掲載／受付の一致は別途未確認。既定OFFの[専用SQL候補](https://github.com/chameleonjp-lab/faitofuraito/blob/34735e74f666e4d9bacf30c1e38d26ed18cf0b61/docs/staged/guest-start-batch/README.md)は、共有テーブルのトリガー登録によりタッケウの公開検査にも影響する。復旧時は両側の照合結果と適用順をそろえてから判断し、検査は外さない。

## エレベータージャンプの部分受理（2026-12-09 16:05 JST）

[エレベータージャンプ #37](https://github.com/chameleonjp-lab/elevator_jump/pull/37) の最新 `14793a66a4f9fde4c3a5a6e150e7eecafa4ee2f6`。通常／ハードの専用台帳で、進展があれば一分間隔、受付指定90秒は維持、進展がなければ60秒から120秒へ延ばし、別タブに未受理部分だけ渡す。試験用IndexedDBで旧版失敗・修正版合格。名前付きの開始確認は変更なし。固定版 [CI 48248054297](https://github.com/chameleonjp-lab/elevator_jump/actions/runs/48248054297) は型・構築・Chromium両組・WebKit・デスクトップ・統合検査に合格（単体／統合231件）。未マージ。PRでは配備と公開後検査は対象外。既定OFF、実機・本番受理未確認。

## お年玉チンチロの部分受理（2026-12-09 16:15 JST）

[既存 #16](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/16) を `1e8f760b7623fe05a16c85faf57db110452efe80` に更新。受理が進んでいる場合に失敗回数をリセットし、受付指定90秒、無進展時の60／120秒、名前付き結果からの確認経路と元開始IDを維持。隔離の受付試験14件合格。[GitHub検査 48249491234](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48249491234) の単体・公平性・ビルド成功、PRでは配備対象外。既存の拒否理由の照合、新方式の有効化、実機、本番受理は別条件のまま。サンタは専用受付の部分受理が指定する待機が60秒で、端末も進展時に60秒へ戻る。今回の同種修正は不要とコードで確認。いずれも本番DB未変更。

## 文字数魔法の部分受理（2026-12-09 16:26 JST）

[文字数魔法 #16](https://github.com/chameleonjp-lab/mojisu_mahou/pull/16) の `2a5953db7459f03239b508cb24ff817f018efcc9`。部分受理が進むと失敗回数をリセットし、60秒と受付指定待機の長い方を守る。進まないときは再送の間隔を延ばし、送信範囲より先の記録と失効した送信者の応答を受理扱いにしない。修正前の単体回帰試験は失敗し、固定修正版は3件とも成功。Chromiumの実IndexedDBと模擬受付で2タブ・再読み込み・JST日付またぎの35件を5→6→35まで各1回確定し、未送信なし。別タブの終了と名前付き結果から待機を飛ばさないことも確認。[固定版CI](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48252013726)はルール・Chromium・WebKitに合格。配布と公開はPRでは未実行。Draft、未マージ、既定OFF、本番DB・公開未変更、iPhone実機未確認。

## サバサバの部分受理とモード分離（2026-12-09 16:28 JST）

[サバサバ #73](https://github.com/chameleonjp-lab/sabasaba/pull/73) `c2a3cac0f3c6c83d462ff20f0821ca61270ff099`。隔離Chromiumで通常の部分受理が指定90秒を無視して60秒後に送信する旧版の動作を再現。修正版は90秒を守り、進展のない受理で60秒から120秒へ延長し、待機中もエンドレス1件を独立受理。通常は日付をまたぐ5件を同じID・日付のまま順に確定し、次回送信なし。PR差分の確認後、待機上限と不正値への回帰試験を追加。DraftでCI待ち、既定OFF。名前付き結果・本番SQL・公開設定は変更していない。iPhone実機と本番受理は未確認。

## 部分受理時の旧タブ互換とサイノメ（2026-12-09 16:35 JST）

- [サイノメ #97](https://github.com/chameleonjp-lab/sainome/pull/97) `719573609d848c569cedd233962bd8599d6818ab`。固定ブラウザ試験で、期間外の行を元のID・日付のまま保持し、受理済みではないこと、続く開始を順に再送し、名前付き照合が正しいことを確認。90秒／60秒の待機、無進展時の間隔と旧版タブの待機も隔離Chromiumで確認。[固定版CI](https://github.com/chameleonjp-lab/sainome/actions/runs/48253284890)は実行中。
- [文字数魔法 #16](https://github.com/chameleonjp-lab/mojisu_mahou/pull/16) `55c37f6cc0dc2a5d53f2a277d0f5f4f791ae7962`、[サバサバ #73](https://github.com/chameleonjp-lab/sabasaba/pull/73) `fe5e9e0c7fe33a0573bba309c7225916640c12b9` に旧タブ互換の追加修正。同じブラウザの旧版・新版を同時に開き、旧版の終了や名前付き結果で90秒の待機を飛ばさないことを確認。互換用の印を新側の失敗回数に含めない。文字数魔法の35件、サバサバの通常5件／エンドレス1件は隔離で再確認。サバサバ前版 `c2a3cac` はChromium・WebKitとビルドが成功、PRの配備は対象外。今回の[文字数魔法CI](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48253378452)と[サバサバCI](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48253378413)は別途確認。いずれも未マージ・未配備・本番設定未変更、iPhone実機未確認。

## タッケウの閉じる時の送信と部分受理（2026-12-09 16:39 JST）

[既存 #41](https://github.com/chameleonjp-lab/takkeu/pull/41) `278a16a3d2a1bd01649918f288c8203f7ae25c25`。試験用クライアントで受理後も次の待機を飛ばさない。送信時点ですでに溜まっていた続きは1秒、新しく発生した開始は60秒、受付の指定がある場合はその指定を維持。無効候補を分離する処理が手前の正常分の受付指定を飛ばす不具合も修正し、正常な手前だけ部分受理された場合に90秒の待機を確認。固定版の単体8件と隔離Chromium・PGlite統合4本（応答消失／再開・日付・本文タイムアウトを含む）合格。[GitHub検査](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253737595)は別扱い。Pages設定の読み取り検査は合格。既定の本番読み取りゲートは `readonly_routines` の契約差で失敗（前の版は認証・通信・応答確認のいずれかで失敗）。今回の変更にSQL・本番設定・検査条件の差分はない。検査を外さず、復旧確認後に読み取り定義を照合する。公開エントリー未接続、本番受理・実機未確認。結果画像 #40 は対象外。

## 実ブラウザ履歴の検査と本番読み取りの切り分け（2026-12-09 16:44 JST）

- [共通 #168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) `83454fb8c013e6d94cae494b04d6e6fe612f3feb` に [履歴の隔離検査](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/83454fb8c013e6d94cae494b04d6e6fe612f3feb/scripts/test-play-start-bfcache-browser.mjs) を追加。別タブが先に受理した旧合計の再送で増分0、新規開始の増分1、旧日付と翌日の区分、残件なし。通常の戻る操作の対照は合格。簡易Chromiumは `BackForwardCacheDisabledForDelegate` を返すため、同じ文書の復元と `pageshow.persisted=true` を要求する厳格モードは「未確認」で停止する。OSやiPhoneの履歴復元を代用しない。実ブラウザの検査は自動CIに追加していない。
- タッケウの[本番読み取り検査の実装](https://github.com/chameleonjp-lab/takkeu/blob/278a16a3d2a1bd01649918f288c8203f7ae25c25/scripts/release/rest-contract.mjs#L57-L69) では、応答の新しさ・検査関数自身・マイグレーション・ゲーム設定・テーブル・更新系関数まで照合してから、8件の読み取り関数をひとまとめに比較。今回の停止はその組であり、後段のRPC照合は未実施。リポジトリのソースを照合すると `get_game_play_stats` はタッケウで承認済みの期待版と実験場の複数の隔離資料で本文が異なる。どの定義が本番にあるか、本文・引数・権限のどれが違うかはログでは特定できない。期待値を調整せず、復旧確認後に対象8件の定義と権限を読取で照合する。
- サイノメ [固定版CI](https://github.com/chameleonjp-lab/sainome/actions/runs/48253284890) 合格、文字数魔法とサバサバの旧タブ互換固定版も[文字数魔法のCI](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48253378452)・[サバサバの結果画面CI](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48253378413)に合格。いずれも今回のマージ・公開・本番有効化なし。

## リキッドリバーシ：開始控えの保存と終了が重なったとき（2026-12-09 16:52 JST）

[既存 #38](https://github.com/chameleonjp-lab/liquid_reversi/pull/38) を `8b64342c818b63768bf4afe0160acd2a8c6a35f7` に更新。先行の端末保存中に別モードの開始と複数の終了イベントが来ると、旧版は後から始まった分をメモリだけに残す問題をNodeと隔離Chromiumの両方で再現。修正版は固定の[共通モジュール #168](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/83454fb8c013e6d94cae494b04d6e6fe612f3feb/play-start-batch.mjs)と隔離Chromiumで、localStorage書込み拒否時もCPU／端末内2人対戦を各1件IndexedDBへ保存。閉じる際は1件の送信試行に収まり、開き直したタブから残る1件のみを送り、同じJST日・別モードで各1件と照合。コードと検査の3ファイルは固定版から読み戻し済み。[GitHub検査 48255724320](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48255724320)実行中。新方式の本番設定はOFF、オンライン経路、ランキング、本番DBは変更なし。

## 尊厳を賭けようか3：オンライン両席の開始（2026-12-09 16:54 JST）

[尊厳を賭けようか3 #46](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/46) 固定 `b3f076d1f0896d5b9244e118c70c556d0b5411a9`。送信が続けて失敗したあと一部が受理された際、未受理の席まで過剰に待たせる挙動と、429の受付指定を無視する挙動を隔離再現。進展で失敗回数をリセットし、429/503の秒数・日時指定を守る。受理済みの席の名前付き結果だけは独立して処理し、もう一方は同じ開始IDで保留。修正前の回帰2件は失敗、固定修正版の隔離ワーカー試験7件は成功。GitHub検査待ち。Draft・既定OFF、本番Worker・SQL・公開・マージなし。

## 尊厳を賭けようか3：先頭に保留が偏ったとき（2026-12-09 17:00枠）

[尊厳を賭けようか3 #46](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/46) を `a32366ae5bffd390bb4cc73f245d28a62cca3b2a` に更新。未受理の結果12件の後ろの開始が、繰り返し処理しても読まれない旧版を隔離で再現。候補フラグON時だけ、ローカルキューを最大13件読み、12件ずつ進める。別ページにある結果も自身の開始が未受理なら待つ。旧結果を削除せず、後続を一度だけ受理し、その結果も一度だけ登録する検査を追加して隔離9件成功。[固定版CI](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/48256300921)待ち。既定OFF、本番での内部読み取り負荷や公開・受理は未検証。Cloudflareの[公式ストレージAPI](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)に従い、データ形・課金設定・本番は変更していない。

## 共通のブラウザ履歴検査を既存CIに接続（2026-12-09 17:00枠）

[共通 #168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) `3071af641473ff5bdd9c9764439d1adcde548098` の既存ブラウザ検査に追加。簡易Chromiumの未復元を合格扱いにせず、実際の復元なら文書の識別値と `pageshow.persisted` を確認し、復元されない場合は対照試験のみとログに明記する。どちらの分岐でも再送増分0・別日新規1・残件なしを要求。手元の簡易Chromiumは対照のみ合格。[固定版CI 48256503696](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48256503696)でフルChromiumの結果を別途確認。iPhone実機・本番への試験送信なし。

尊厳3の固定 `a32366a` は、差分の輸送テストだけでなく既存の対戦ルーム・結果照合を合わせた18件を同じコードで隔離再実行し全件成功（リポジトリのVitest用宣言をローカルのNodeランナー用に変換した検査でありGitHub CIとは別）。

## 固定版CI更新（2026-12-09 17:05枠）

- [リキッドリバーシ #38](https://github.com/chameleonjp-lab/liquid_reversi/pull/38) `8b64342c818b63768bf4afe0160acd2a8c6a35f7` は、[CI 48255724320](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48255724320)のビルドと対戦検査に合格。PRの公開・公開後確認は対象外。
- [尊厳3 #46](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/46) `a32366ae5bffd390bb4cc73f245d28a62cca3b2a` は[CI 48256300921](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/48256300921)合格。Workerの公開と稼働確認は未実施。
- [共通 #168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) の前版CIは対象URLへ戻っていたが `load` を再び待って時間切れ。 `c96247dbce54b4f720b5fb2bda9b601f5c1e0a27` は履歴エントリを直接開き、ページの `pageshow` と識別値を確認する。判定を緩めず、簡易Chromiumの通常の戻る対照を再実行し成功。厳格モードは実復元未観測で停止することを確認。フルChromiumのCI再検査待ち。

## タッケウの過去の公開検査との比較（2026-12-09 17:10枠）

[結果画像 #40の既存ログ](https://github.com/chameleonjp-lab/takkeu/actions/runs/47662784902/job/146123875857)は「認証・通信・時間切れ・応答検証のいずれか」で、原因を一つに特定できない。[開始集計 #41の既存ログ](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253737595/job/148130216112)は `readonly_routines` の契約差で別の失敗区分。両PR頭（`796e721`／`278a16a`）でワークフロー、判定スクリプト、期待値、承認済み統計定義の差分、カタログSQL等9ファイルのGit blobが一致。#41で検査や期待値が変わった証拠はないが、#40当時も同じDB項目が違っていたとは判断できない。既存ログのみ比較し、公開ゲートの再実行・除外、本番SQLの変更なし。

## フルChromiumで履歴から同じ文書を復元した検査（2026-12-09 17:10 JST）

[共通 #168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) 固定 `c96247dbce54b4f720b5fb2bda9b601f5c1e0a27` の [CI検証ログ](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48257968544/job/148144307137) に実際の履歴復元成功を確認。同じ文書識別値、ネイティブの `pageshow.persisted=true`、残っていた旧送信を用い、別タブ受理後の同一合計再送は加算0、翌JST日の新規開始は加算1、受理後の残件0。通常の開き直し対照とは別に成功。隔離フルChromiumと模擬RPCでの結果で、iPhone Safari実機や本番受理・配備を確認したものではない。

## リキッドリバーシの復帰時の再開（2026-12-09 17:11 JST）

[リキッドリバーシ #38](https://github.com/chameleonjp-lab/liquid_reversi/pull/38) 固定 `2babc3a13bfc7bf74c88c94bb0d122689f9a7d4a`。ホームが既に存在する状態で別タブに保存が増え、通信状態が変化せず復帰通知だけが来る場合に、旧版が保留を再発見しないことを隔離Chromiumで再現。通常の `pageshow` では何も追加実行せず、復元通知が真のときだけ保留1件を再開。閉じる直前の保存競合も回帰なし。ゲーム固有の検査はイベント注入であり、実際の履歴復元は別の実験場共通CIでのみ確認済み。[最新版CI 48258525728](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48258525728)待ち。公開・本番有効化・iPhone実機なし。

## イロナラベ：共通部品の取得前に開始を保存（2026-12-09 17:18 JST）

[イロナラベ #41](https://github.com/chameleonjp-lab/ironarabe/pull/41) 固定 `dd64bf21a85d31a760ede9e497e9d6c081e98461`。本体の既定ブランチ（`claude/ironarabe-new-game-wlys30`）を対象に、旧版では共通クライアントの初回取得に失敗すると開始の共通控えを保存しないことを確認。修正版は実開始時に旧経路のUUIDと元時刻を先に端末へ保存し、復帰・開き直しで同じUUIDを引き継ぐ。別タブが引き継いだ控えの作り直しや異なる日時の上書きはしない。Node6件と共通クライアント固定版を使った隔離Chromiumで、初回取得503、閉じる、翌日の開き直しで既存受付へ同じIDを1回だけ送ることを検証。旧受付に元時刻が渡るとはみなさない。localStorageと共通部品の両方が使用不能のときはメモリ保持で、閉じた場合の保全は未対応。[検査 48259630295](https://github.com/chameleonjp-lab/ironarabe/actions/runs/48259630295)待ち。新方式・名前付き結果・専用匿名経路・本番設定未変更。

## イロナラベ・イロアテ：端末保存拒否と共通モジュール失敗が重なった場面（2026-12-09 17:22 JST）

[イロナラベ #41](https://github.com/chameleonjp-lab/ironarabe/pull/41) `3adf0d34eb3fa614d9058e045a722d348fd598a0`、[イロアテ #18](https://github.com/chameleonjp-lab/iroate/pull/18) `49f3229a2214aa10a99f5a5451dc9514910236c6`。共通部品の取得に失敗してlocalStorageも書けない場合、ゲーム内IndexedDBへ同じ開始IDと時刻で退避。次の開始／開き直しでも回復し、共通側で耐久保存を認めた同じ控えだけを除去。隔離で両作品それぞれNode6件とChromiumの取得503・ストレージ拒否・翌日の開き直し・同一IDを各1回・破損した控えの非破壊保持に合格。ゲーム名付き結果と専用匿名経路を保持。IndexedDBも使えない場合や端末保存確定前に終了した場合の保全は保証しない。旧経路に端末の元日時がそのまま計上されることは未確認。両方ともCI待ち・Draft・未マージ。新方式と本番設定は変更なし。

## ベクトル：保留が後続開始を塞ぐ場合（2026-12-09 17:30枠）

[ベクトル #11](https://github.com/chameleonjp-lab/bekutoru/pull/11) 固定 `6ee34cf3e748cda0843190ec67b42ed87009397f`。旧版では受け渡しがfalseまたは例外で中断すると、後続の別IDまで毎回処理しないことと、別タブが書き換えた控えまで消すことを再現。修正版は保留を保持し、後続を処理し、引渡し完了後に同じ内容の控えだけを除去する。読込済み共通部品の再取得も抑制。Node4件と隔離Chromiumの2タブで日またぎの元日時・後続処理・変更された控えの非破壊保持を確認。旧APIの扱い、名前付き結果・新方式の設定は変更なし。Draft・未マージ・未配備、本番とiPhone実機は未確認。

## あなたの1秒：保留の独立と共通側の保存拒否（2026-12-09 17:32 JST）

[あなたの1秒 #13](https://github.com/chameleonjp-lab/anatano_1byou/pull/13) `2da54cc6f3d10096f9c3167a6877bfdee6394303`。ベクトルと同じ現象を現物で確認し、先行を保持したまま後続を引き渡す。別タブで変わった控えを消さず、読込済み部品を使う。ゲーム控えがある一方で共通側の通常保存が拒否された場合は、同じUUID・日時で共通側の耐久保存に渡す。旧版で4件失敗、固定版は既存互換を含むNode7件と隔離Chromium2タブに合格。新方式の設定・本番・公開・名前付き結果は未変更、DraftでCI待ち。

[イロナラベ #41の固定版](https://github.com/chameleonjp-lab/ironarabe/actions/runs/48260233639)、[リキッドリバーシ #38の固定版](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48258525728)のCI成功を確認。PRの公開は対象外。本番の採択やiPhone実機は未検証。

## 手前の開始の保留と別タブの控えを分離した3作品（2026-12-09 17:37 JST）

|作品／Draft PR|固定コミット|隔離検証|
|---|---|---|
|[上手に描けるかな？ #10](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/10)|`0b6061a3044c6ed2cb026d29fa3812f1ecc7840c`|既存互換を含むNode8件とChromium2タブ|
|[水滴キャッチ #16](https://github.com/chameleonjp-lab/suitekicatch/pull/16)|`8ff72f997b7d01053b47a9f3d1fcfdf02f9ff112`|既存の控え保存確認・旧版保護を含むNode8件とChromium2タブ|
|[夢を見たんだけどさ #10](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/10)|`a2565cac20f4df2468ca799859f1fa7e7f3a51d3`|実開始のみ・中止や重複除外・旧版互換を含むNode9件とChromium2タブ|

旧版は各5件で回帰を再現。未受理・例外・共通側の通常保存拒否を分離し、正常な開始を後続処理。同じ元IDと時刻で、共通の耐久保存に引き渡す。別タブが変えた値や読めない旧控えを消さず、正常分だけを処理。最新版CIは別途確認中。各作品の旧版互換、開始境界、名前付き結果、新方式の既定状態を維持。本番受付・iPhone・公開は未確認。

## 充電ｶﾞｯ・虎に優しく：別タブ引継ぎを保ち、後続の開始を分離（2026-12-09 17:39 JST）

[充電ｶﾞｯ #13](https://github.com/chameleonjp-lab/juuden_ga/pull/13) `983b5400488fea13c6ac14ac6cc7a8bd09da296d`、[虎に優しく #15](https://github.com/chameleonjp-lab/toraniyasashiku/pull/15) `48bbf4202d1508ea34ae1b238b81283b31f94bfe`。旧版は先行未受理による後続の停止、別タブの更新消失、共通部品の再取得、追加コピーの保存拒否で5件失敗。修正版で開始ID・元日時・古い控えを維持し、正常な後続を独立処理。別タブが引き渡した控えを復帰時に再作成しない回帰検査を含むNode6件と隔離Chromium2タブにそれぞれ合格。既存のゲーム開始境界や名前付き結果、新方式の設定は変更なし。Draft・CI待ち・本番未変更。

上手に描けるかな？ #10 [CI](https://github.com/chameleonjp-lab/jouzunikakerukana/actions/runs/48262560031)、水滴キャッチ #16 [CI](https://github.com/chameleonjp-lab/suitekicatch/actions/runs/48262563444)、夢を見たんだけどさ #10 [CI](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/48262567016)の固定版検証に合格。公開段階はいずれもスキップ。本番集計・実機は未検証。

### 2026-12-09 17:40 JST枠：旧ゲームの公開候補ゲート

- 充電ｶﾞｯ #13（`983b5400488fea13c6ac14ac6cc7a8bd09da296d`）は[最新のPR検査](https://github.com/chameleonjp-lab/juuden_ga/actions/runs/48262839920)成功。未マージ・未公開。
- [虎に優しく #15](https://github.com/chameleonjp-lab/toraniyasashiku/pull/15)（`48bbf4202d1508ea34ae1b238b81283b31f94bfe`）の[CI](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/48262835277/job/148160769349)は `test/public-stage.test.cjs` の固定ハッシュ照合で失敗。既存の正本 `f33b11da…` と修正候補 `1b100d22…` を区別。検査は確認済みの公開用バイトを固定する目的で、ハッシュ期待値は書き換えず、同PRをDraft維持。新しい公開用候補の明示的な確認・再固定と全検証が必要。
- 暇をつぶそう（`a6684922c6df61a34986ae3227d7747e5b2525e5`）の現行関数で、1件の例外で後続停止、先頭30件の保留で31件目が届かないことを隔離再現。個別例外を分離して1回30件を循環するローカル修正版は3件合格（2件新規＋別タブの更新保持）。同タイトルにも固定公開バイトのゲートがあり未変更・未PR。実機・本番未確認。

### 2026-12-09 17:45〜17:50 JST枠：共通開始記録の旧ゲーム追加検証

- 暇をつぶそうのローカル修正版は隔離 Chromium の実ストレージ2タブで、1回30件の上限、31件目の受理、日付またぎ、別タブによる控え更新の保全に合格。外部通信なし。固定版検査は未変更。
- [サンドイッチ #14](https://github.com/chameleonjp-lab/sandoicchi/pull/14)（`777a83baa9a4a760623f51425c6eff4d6465c4dc`）はローカル Chromium と[最新版CI](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/48264551035)に合格。現在のコードで不受理・例外による後続停止と旧控えの消失を再現し、隔離ブラウザでJST日付またぎ、別タブ修正保存、既存の端末保存の引継ぎを確認。

以下4件も現行で後続停止を再現し、修正・PR・差分レビュー・ブラウザの実ロックを使う再試験・同PR更新・両ファイルの完全読み戻しまで確認済み。承認待ちで他の有効な開始を止めず、失敗記録の開始日時・IDを保持。各PRの最新CIはこの時点では未確認。未マージ、未公開。本番SupabaseとiPhone実機は未確認で変更なし。

- [ゴリラ豪雨 #25](https://github.com/chameleonjp-lab/goriragouu/pull/25) `598308826b5f42052b423ae5972db2d87cbd231c`
- [ビンカラビン #25](https://github.com/chameleonjp-lab/binkarabin/pull/25) `9824f677183c70ca4a48bd330f78afefd7dfa884`
- [打ち返る #45](https://github.com/chameleonjp-lab/uchikaeru/pull/45) `214cad5f0b2c369e565c7529e4274c3ed10c9635`
- [絵文字拾い #14](https://github.com/chameleonjp-lab/emojihiroi/pull/14) `ab89ab8ea1cd018ae7a27ca9150cd6f16734e3c9`

### 2026-12-09 17:50 JST枠：さらに4ゲームの独立処理を検証

次の4件は、利用中のブランチで保留1件が後続を止めるケースを再現し、修正版で後続のみ処理・保留元を保持することを確認。JST日付またぎ、実ブラウザのロックを有効にした2タブでの更新保全、従来のオフライン復帰を確認。PR差分をレビューして同じPRを更新し、最新版の2ファイルを読み戻し照合。目押しを制すは通常・難しいの各モードを別検証。マロン飛行の対象は実際の配備用ブランチ `claude/optimistic-cori-5e5735`。CIは未確定。本番・実機は未確認、未マージ・未公開。

- [取ればいいのよ #14](https://github.com/chameleonjp-lab/torebaiinoyo/pull/14) `746ff9237f73e281087ef6bb98c835dc2dc8fd87`
- [目押しを制す（通常・難しい） #15](https://github.com/chameleonjp-lab/meoshi_wo_seisu/pull/15) `d043ddfe3ce10f272075b507bfa7c620dc284060`
- [とれめし #26](https://github.com/chameleonjp-lab/toremeshi/pull/26) `ef51476efd7c51cab7502f9174ad631718a5a9b9`
- [マロン飛行 #18](https://github.com/chameleonjp-lab/maron_hikou/pull/18) `c74c4c073ee30501d49efb559cf4903f280fac64`

前枠の絵文字拾い #14 は[最新版CI](https://github.com/chameleonjp-lab/emojihiroi/actions/runs/48264801018)成功。ゴリラ豪雨、ビンカラビン、打ち返るは同時刻に実行中。

- [子どもでも解けちゃう #14](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/14)（`a72637a025e20241bbb29351d38a21d6e9ce13ed`）は旧版の5件失敗から最新版のNode 7件・隔離Chromium2タブに合格。開始記録の受渡し中に次の開始を保存しても元日時・IDを保つ。読み戻し3ファイル一致。CIでの新規ブラウザ試験は未設定で、隔離検証と既存CIを区別。未マージ・未公開、本番・実機未確認。

### 2026-12-09 17:55 JST枠：WebKit確認と4ゲーム追加

- [取ればいいのよ #14](https://github.com/chameleonjp-lab/torebaiinoyo/pull/14)：旧CIでWebKitの2タブの読み戻しに失敗。ACKを返す前に処理側タブが別タブの値を読めたことを明示確認するよう再現手順を修正。実装の照合とCIは残したまま。隔離Chromiumで3回合格、比較条件をそろえて保全コードだけを外す対照は失敗。最終 `9fcbe7cde5c88bc4bca4fca990d9cacb651d7a7a` の[CI](https://github.com/chameleonjp-lab/torebaiinoyo/actions/runs/48265709243) 成功。iPhone実機や別プロセス伝播前にACKが届く場合を合格とはしていない。
- 先行のサンドイッチ・絵文字拾い・ゴリラ豪雨・ビンカラビン・打ち返る・マロン飛行・目押しを制す・とれめし・子どもでも解けちゃうの現PR最新版もActions成功。マージ・公開なし。
- 次の4ゲームで旧版の先行エラーによる滞留を再現。元日時とID、既存のオフライン復帰を維持し、修正・PR・現物差分レビュー・実ブラウザのロックを使った再テスト・同PR更新・変更2ファイルの読み戻しまで確認。間違いみっけは easy / hard / super 別々。仕分け猿とヒトを許すなの旧ルート所有印も維持。CI確認中、本番・実機検証なし。

- [仕分け猿 #12](https://github.com/chameleonjp-lab/shiwakezaru/pull/12) `7775013180d94b1f84408119c4cc10a6f941474e`
- [ヒトを許すな！ #14](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/14) `ff5a475d5d0e8b09a6f253c960d466a4d65ce8d2`
- [間違いみっけ #12](https://github.com/chameleonjp-lab/matigaimikke/pull/12) `ed19b3bc83e363b029e4208142a125e4cb099064`
- [クマのFPS探し #17](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/17) `0724ea3705ea1d23bb1bf87c8d48b119fec5c263`

### 2026-12-09 18:00 JST枠：パリパリの初回端末保存

- [パリパリ #30](https://github.com/chameleonjp-lab/paripari/pull/30)（`9ffc263f9b826ee2ae112e8a90dc8bc2870fdc00`）は、元の通常開始関数で共通部品が読み込めないままタブを閉じると記録がない状況を隔離再現。修正版は実通常開始のIDと元日時を端末保存し、元のホームだけの共通待機列再開も維持。保存制限中の再訪、旧版の待機列、再送、別タブの更新保持、別パスで記録しないことに合格。名前ありランキング開始呼出は従来どおり1回、練習単体は従来どおり集計しない。配布HTMLをローカル生成・構文照合、PR差分の再検証と最終6ファイルの読み戻し一致。新方式有効化、マージ、公開なし。本番照合・iPhone実機未確認、最新CI待ち。
- 先行の仕分け猿 #12、ヒトを許すな！ #14、間違いみっけ #12、クマのFPS探し #17 は各最新PRのActionsに合格。未マージ・未公開。

### 2026-12-09 18:05 JST枠：3ゲーム追加と試験条件の厳密化

- 間違いみっけ #12 は新規滞留試験の3つ目を実際の `machigai_mikke_super_hard` に修正。3モードのIDを現行ソースから照合し、同PR `e723f004fe5fdeea54d80054359a717709cdd4eb` のローカルと[CI](https://github.com/chameleonjp-lab/matigaimikke/actions/runs/48267389087)に合格。以前の試験の追加ケースで短い `super` を使った点を訂正。既存試験は最初から正式IDを使用していた。
- [パリパリ #30](https://github.com/chameleonjp-lab/paripari/pull/30) に実際にWebKitが選ばれるCI環境変数と、受領側タブが保存更新を読み取ったことを待つ手順を追加。最終 `b6e8287cdf6ed0a6116e2f31532ce76eddf5511a` の隔離Chromium合格・読み戻し照合、CI確認中。
- 次の3件で旧版の滞留を再現。修正・隔離Chromium・差分再確認・同PR更新・2ファイル読み戻しを完了。ジョーバは実際の配備対象 `claude/eager-wozniak-1oe5zz` を基準にし、既存ランク処理と古い控えの二重送信防止を維持。マージ・公開・DB・実機は未実施。

- [カニジャン #20](https://github.com/chameleonjp-lab/kanijan/pull/20) `ca28e0b8e33619f5f1316bbb2291dd62252ffa42`
- [コロシネ #30](https://github.com/chameleonjp-lab/koroshine/pull/30) `0691aed821e1c79e96dc5e9aabfe522e75cf577a`
- [ジョーバ #15](https://github.com/chameleonjp-lab/johba/pull/15) `9cf74375d49adb1c48b225a573c9c78bc3eff990`

### 2026-12-09 18:10〜18:15 JST枠：固定版照合と追加4ゲーム

- [虎に優しく #15](https://github.com/chameleonjp-lab/toraniyasashiku/pull/15) `0ba4ea0fcc1320a206353af52b5537db11e20946`：[先例 #13](https://github.com/chameleonjp-lab/toraniyasashiku/pull/13/files) と同じく2箇所の期待値だけを、レビューしたHTMLのSHA256 `f33b11da… → 1b100d22…` に更新。検査・画像・パッケージの扱いは不変。1バイトを加えた対照は固定版検査で失敗。改変していない版は[CI](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/48267933736)・ローカル回帰6件と2タブで合格。新規回帰2ファイルはこのCIでは未実行。
- パリパリ #30、カニジャン #20、コロシネ #30、ジョーバ #15 はすべて各最新PRのActions合格。
- [暇をつぶそう #11](https://github.com/chameleonjp-lab/himatubushi/pull/11) `4ec7bef8eda23b870ceb047337c5d55e410195c8`：[同リポジトリの先例 #8](https://github.com/chameleonjp-lab/himatubushi/pull/8/files) に沿い2箇所の固定値のみ更新。31件の照合、再開、並行タブ、改変1バイトの拒否、[CI](https://github.com/chameleonjp-lab/himatubushi/actions/runs/48268857184)合格。CIはNodeでブラウザは隔離ローカル。
- [負けたらお前のせいだから #13](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/13) `41a324da83c4936ae86d3a1fd219f17f24da8511`：同じ31件の旧版停滞から修正。Node4件と隔離2タブ・[既存CI](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/actions/runs/48269105391)成功。
- [尊厳を賭けようか #19](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/19) `5c2440bb16428961dd9243b9b9ca65278a291729` と [2 #28](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/28) `f6594d9fb3cb983e75f566a7afe5cee4158fc098`：現行の詰まり・旧控えの再作成を再現し、遅延中でも後続を渡すこと、古い控えを再作成しないこと、競合時の元日時・ID保持を確認。Nodeは無印6件・2は7件、両方隔離Chromiumで合格、CIは未確定。マージ・公開・本番・実機検証なし。

### 2026-12-09 18:15 JST時点：静的一覧と集計スラッグの全量対応表

同じ実験場の固定版 `d295a53d63bf808ce44dd20575d56b9464a3d658` の[静的一覧](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/d295a53d63bf808ce44dd20575d56b9464a3d658/games.html)すべての作品URLを、[台帳](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/d295a53d63bf808ce44dd20575d56b9464a3d658/catalog/games.json)の有効行と[既存のURL置き換え](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/d295a53d63bf808ce44dd20575d56b9464a3d658/lab-catalog.js)で突合。作品URLは53件、台帳は48作品URL・54集計行（shared 39 / verified 15）。48作品は両方にあり、台帳だけに載るURLは0。静的一覧だけにある5作品はタッケウ、カコマレ、マスメン、ハナビン、サイスピ。ファイトフライトはnormal/easyとも台帳に一致し、この5作品に含めない。この差は静的資料の範囲であり、本番の現在の登録・配信・集計対象を確定しない。

「台帳の方式」は静的値で、新方式の有効化状態ではない。「追跡先」は今回の保全・集計候補を検証する参照で、マージ・現在の公開版・現在の本番受理を表さない。明示的な保留は下の5件と、全行共通の本番Supabase復旧後の照合・旧版共存・iPhone実機検証。練習など既存で計測しないモードを勝手に追加しない。台帳にない個別モードは専用受付の欄や個別PRで区別する。

| 作品（台帳の最近追加順） | 有効集計スラッグ | 台帳の方式 | 追跡先 |
|---|---|---|---|
| [リキッドリバーシ](https://chameleonjp-lab.github.io/liquid_reversi/) | `liquid_reversi` | verified | [liquid_reversi #38](https://github.com/chameleonjp-lab/liquid_reversi/pull/38) |
| [お年玉チンチロ](https://chameleonjp-lab.github.io/otoshidama_chinchiro/) | `otoshidama_chinchiro` | verified | [otoshidama_chinchiro #16](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/16) |
| [派遣のサンタクロース](https://chameleonjp-lab.github.io/haken_no_santaclaus/) | `haken_no_santaclaus` | verified | [haken_no_santaclaus #42](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/42) |
| [ツナワタル](https://chameleonjp-lab.github.io/tsunawataru/) | `tsunawataru` | verified | [tsunawataru #28](https://github.com/chameleonjp-lab/tsunawataru/pull/28) |
| [エレベータージャンプ（ノーマル）](https://chameleonjp-lab.github.io/elevator_jump/) | `elevator_jump_hard_ej6_lift5`・`elevator_jump_normal_ej6_lift5` | verified | [elevator_jump #37](https://github.com/chameleonjp-lab/elevator_jump/pull/37) |
| [文字数魔法](https://chameleonjp-lab.github.io/mojisu_mahou/) | `mojisu_mahou` | shared | [mojisu_mahou #16](https://github.com/chameleonjp-lab/mojisu_mahou/pull/16) |
| [ギャラクシーシャーク](https://chameleonjp-lab.github.io/galaxy_shark/) | `galaxy_shark` | shared | [隔離パイロット](./28_batch_first_pilot_galaxy.md) |
| [尊厳を賭けようか3（オンライン対戦）](https://chameleonjp-lab.github.io/songen_wo_kakeyouka3/) | `songen_wo_kakeyouka3_online` | verified | [songen_wo_kakeyouka3 #46](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/46) |
| [メジェド神は守ってる](https://chameleonjp-lab.github.io/medjedshin_ha_mamotteru/) | `medjedshin_ha_mamotteru` | verified | [medjedshin_ha_mamotteru #28](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/28) |
| [ジャングルジム鬼ごっこ](https://chameleonjp-lab.github.io/junglegym_onigokko/) | `junglegym_onigokko` | verified | [junglegym_onigokko #19](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/19) |
| [イカゲット](https://chameleonjp-lab.github.io/ikagetto/) | `ikagetto` | verified | [ikagetto #23](https://github.com/chameleonjp-lab/ikagetto/pull/23) |
| [イヌボー](https://chameleonjp-lab.github.io/inubo/) | `inubo` | verified | [inubo #53](https://github.com/chameleonjp-lab/inubo/pull/53) |
| [カメレオる](https://chameleonjp-lab.github.io/chameleol/) | `chameleol` | verified | [chameleol #63](https://github.com/chameleonjp-lab/chameleol/pull/63) |
| [ファイトフライト（ノーマル）](https://chameleonjp-lab.github.io/faitofuraito/) | `faitofuraito_easy`・`faitofuraito_normal` | shared | [faitofuraito #40](https://github.com/chameleonjp-lab/faitofuraito/pull/40) |
| [パリパリ](https://chameleonjp-lab.github.io/paripari/) | `paripari` | shared | [paripari #30](https://github.com/chameleonjp-lab/paripari/pull/30) |
| [サバサバ（ノーマル）](https://chameleonjp-lab.github.io/sabasaba/) | `sabasaba_endless`・`sabasaba_normal` | verified | [sabasaba #73](https://github.com/chameleonjp-lab/sabasaba/pull/73) |
| [サイノメ](https://chameleonjp-lab.github.io/sainome/) | `sainome_300_seconds` | shared | [sainome #97](https://github.com/chameleonjp-lab/sainome/pull/97) |
| [トマトオク](https://chameleonjp-lab.github.io/tomatooku/) | `tomatoku_competition_v1` | verified | [tomatooku #46](https://github.com/chameleonjp-lab/tomatooku/pull/46) |
| [ゴリラ豪雨](https://chameleonjp-lab.github.io/goriragouu/) | `goriragouu` | shared | [goriragouu #25](https://github.com/chameleonjp-lab/goriragouu/pull/25) |
| [イロナラベ](https://chameleonjp-lab.github.io/ironarabe/) | `ironarabe` | shared | [ironarabe #41](https://github.com/chameleonjp-lab/ironarabe/pull/41) |
| [尊厳を賭けようか2](https://chameleonjp-lab.github.io/songen_wo_kakeyouka2/) | `songen_wo_kakeyouka2` | shared | [songen_wo_kakeyouka2 #28](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/28) |
| [コロシャイン](https://chameleonjp-lab.github.io/koroshine/) | `koroshine` | shared | [koroshine #30](https://github.com/chameleonjp-lab/koroshine/pull/30) |
| [ビンカラビン](https://chameleonjp-lab.github.io/binkarabin/) | `binkarabin` | shared | [binkarabin #25](https://github.com/chameleonjp-lab/binkarabin/pull/25) |
| [うちかえる](https://chameleonjp-lab.github.io/uchikaeru/) | `uchikaeru` | shared | [uchikaeru #45](https://github.com/chameleonjp-lab/uchikaeru/pull/45) |
| [トレメシ](https://chameleonjp-lab.github.io/toremeshi/) | `toremeshi` | shared | [toremeshi #26](https://github.com/chameleonjp-lab/toremeshi/pull/26) |
| [カニジャン](https://chameleonjp-lab.github.io/kanijan/) | `kanijan` | shared | [kanijan #20](https://github.com/chameleonjp-lab/kanijan/pull/20) |
| [3度一致](https://chameleonjp-lab.github.io/sandoicchi/) | `sandoicchi` | shared | [sandoicchi #14](https://github.com/chameleonjp-lab/sandoicchi/pull/14) |
| [ジョーバ](https://chameleonjp-lab.github.io/johba/) | `johba` | shared | [johba #15](https://github.com/chameleonjp-lab/johba/pull/15) |
| [熊のFP探し](https://chameleonjp-lab.github.io/kuma_no_fpsagashi/) | `kuma_no_fpsagashi` | shared | [kuma_no_fpsagashi #17](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/17) |
| [間違いみっけ イージー](https://chameleonjp-lab.github.io/matigaimikke/) | `machigai_mikke_super_hard`・`machigai_mikke_hard`・`machigai_mikke_easy` | shared | [matigaimikke #12](https://github.com/chameleonjp-lab/matigaimikke/pull/12) |
| [絵文字拾い](https://chameleonjp-lab.github.io/emojihiroi/) | `emojihiroi` | shared | [emojihiroi #14](https://github.com/chameleonjp-lab/emojihiroi/pull/14) |
| [仕分けざる](https://chameleonjp-lab.github.io/shiwakezaru/) | `shiwakezaru` | shared | [shiwakezaru #12](https://github.com/chameleonjp-lab/shiwakezaru/pull/12) |
| [取ればいいのよ](https://chameleonjp-lab.github.io/torebaiinoyo/) | `toreba_iinoyo` | shared | [torebaiinoyo #14](https://github.com/chameleonjp-lab/torebaiinoyo/pull/14) |
| [マロン飛行](https://chameleonjp-lab.github.io/maron_hikou/) | `maron_hikou` | shared | [maron_hikou #18](https://github.com/chameleonjp-lab/maron_hikou/pull/18) |
| [目押しを制す ノーマル](https://chameleonjp-lab.github.io/meoshi_wo_seisu/) | `meoshi_wo_seisu_hard`・`meoshi_wo_seisu_normal` | shared | [meoshi_wo_seisu #15](https://github.com/chameleonjp-lab/meoshi_wo_seisu/pull/15) |
| [子供デモ解けちゃう](https://chameleonjp-lab.github.io/kodomodemo_toketyau/) | `kodomo_demo_tokechau` | shared | [kodomodemo_toketyau #14](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/14) |
| [負けたらお前のせいだから](https://chameleonjp-lab.github.io/maketara_omaenoseidakara/) | `maketara_omae_no_sei_dakara` | shared | [maketara_omaenoseidakara #13](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/13) |
| [ヒトを許すな！](https://chameleonjp-lab.github.io/hito_wo_yurusuna/) | `hito_wo_yurusuna` | shared | [hito_wo_yurusuna #14](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/14) |
| [尊厳を賭けようか](https://chameleonjp-lab.github.io/songen_wo_kakeyouka/) | `songen_wo_kakeyouka` | shared | [songen_wo_kakeyouka #19](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/19) |
| [ベク取る](https://chameleonjp-lab.github.io/bekutoru/) | `bekutoru` | shared | [bekutoru #11](https://github.com/chameleonjp-lab/bekutoru/pull/11) |
| [あなたの1秒って](https://chameleonjp-lab.github.io/anatano_1byou/) | `anatano_1byou` | shared | [anatano_1byou #13](https://github.com/chameleonjp-lab/anatano_1byou/pull/13) |
| [充電ｶﾞｯ](https://chameleonjp-lab.github.io/juuden_ga/) | `juden_ga` | shared | [juuden_ga #13](https://github.com/chameleonjp-lab/juuden_ga/pull/13) |
| [上手に描けるかな？](https://chameleonjp-lab.github.io/jouzunikakerukana/) | `jouzuni_kakerukana` | shared | [jouzunikakerukana #10](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/10) |
| [水滴キャッチ](https://chameleonjp-lab.github.io/suitekicatch/) | `suiteki_catch` | shared | [suitekicatch #16](https://github.com/chameleonjp-lab/suitekicatch/pull/16) |
| [夢を見たんだけどさ](https://chameleonjp-lab.github.io/yume_wo_mitandakedosa/) | `yume_wo_mitandakedosa` | shared | [yume_wo_mitandakedosa #10](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/10) |
| [イロアテ](https://chameleonjp-lab.github.io/iroate/) | `iroate` | shared | [iroate #18](https://github.com/chameleonjp-lab/iroate/pull/18) |
| [暇つぶし](https://chameleonjp-lab.github.io/himatubushi/) | `nayuta_no_himatsubushi` | shared | [himatubushi #11](https://github.com/chameleonjp-lab/himatubushi/pull/11) |
| [虎に優しく](https://chameleonjp-lab.github.io/toraniyasashiku/) | `torani_yasashiku` | shared | [toraniyasashiku #15](https://github.com/chameleonjp-lab/toraniyasashiku/pull/15) |

静的一覧のみ。対象外にせず、本番の登録と専用の計測方式を復旧後に個別確認：
- [takkeu](https://chameleonjp-lab.github.io/takkeu/)：静的台帳に行なし。候補 [#41](https://github.com/chameleonjp-lab/takkeu/pull/41)。
- [kakomare](https://chameleonjp-lab.github.io/kakomare/)：静的台帳に行なし。候補 [#48](https://github.com/chameleonjp-lab/kakomare/pull/48)。
- [masumen](https://chameleonjp-lab.github.io/masumen/)：静的台帳に行なし。候補 [#78](https://github.com/chameleonjp-lab/masumen/pull/78)。
- [hanabin](https://chameleonjp-lab.github.io/hanabin/)：静的台帳に行なし。候補 [#76](https://github.com/chameleonjp-lab/hanabin/pull/76)。
- [saisupi](https://chameleonjp-lab.github.io/saisupi/)：静的台帳に行なし。候補 [#21](https://github.com/chameleonjp-lab/saisupi/pull/21)。

### 2026-12-09 18:20 JST枠：36,384開始を単一モードに集中させた隔離測定

既存の固定SQL（旧受付・月次・現行サマリー・累計受付）を変更せず、新しいローカルの PostgreSQL 17.10 だけで実施。匿名ロール、接続16本、DB応答待ち上限2秒。全36,384開始を1モードへ同じ受付分に集中させる意図的な例で、実際の10分間のゲーム別内訳は不明。旧経路は開始ごとの固有ID、新経路は5,480の仮想ブラウザ（3,504件×累計7＋1,976件×累計6）。最初の一波だけを比較し、再送しない。計測した通信はDB呼び出しと応答JSON本文の再シリアライズで、HTTP/ヘッダーやSupabaseの請求対象通信量ではない。

| 経路 | DB呼び出し | 初回受理された開始 | DB応答本文合計 | ローカル時間 / 1呼び出しp95 | クエリー時間切れ |
|---|---:|---:|---:|---:|---:|
| 旧 | 36,384 | 120 | 181,800 B | 4,056 / 3.32 ms | 0 |
| まとめ | 5,480 | 120 | 345,700 B | 301 / 2.30 ms | 0 |

新経路で正常受理せず再送を求めた内訳は一時競合2,926、受付枠待ち2,537。現行SQLは1モード1分120開始（申告1要請の増分上限30）、呼び出し数は減ってもこの受付上限は上がらない。仮に36,384開始が1モードに偏り、新規流入が止まる前提でも全部の受理には最低304個の受付枠が必要。新経路を有効にする前に、復旧後に実際のゲーム別ピークと保留の解消時間を照合する。単純に閾値を上げない。

別の隔離試験では、新しい受付分を模すためテスト専用テーブルの対象1モードの分時刻だけを戻し、実装SQLと上限は変更せずに保留を順に処理。304枠、5,783回の受付・再送、部分受理175回、古い累計の再送21回を経てDBの確定合計は入力と同じ36,384。21件は追加0。これは加速したローカル再現であり304分の待機・本番受理・無料枠や実機の証明ではない。接続拒否、権限や本番設定の変更は行っていない。

### 2026-12-09 18:25〜18:30 JST枠：CIログで回帰試験の実行を確認

- [無印 #19 CI](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/actions/runs/48268988839/job/148181770128)の固定 `5c2440bb16428961dd9243b9b9ca65278a291729` は成功。既存 npm test に新規6件が含まれ、保留の次の開始・別タブが移した控えの非再作成に合格。既存のWebKit画面試験も成功。追加した2タブの専用試験は別途隔離Chromiumで確認。
- [2 #28 CI](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/48269755693/job/148184260163) の固定 `ce515c308881f826cf93b19facab0c1ac9d8fa7a` は成功。既存CIのテストディレクトリから新規回帰を呼ぶ接続を足し、7件実行と、送信中に新しい開始が生じるケースの合格をログ確認。本番配備はスキップ。
- [パリパリ #30 WebKit結果](https://github.com/chameleonjp-lab/paripari/actions/runs/48267687965/job/148177390882) は実際に WebKit の既存・新規の両テストを実行し、オフラインで閉じた開始が元の記録で再開することを確認。本番やiPhone実機の証明ではない。

### 2026-12-09 18:35 JST枠：新旧移行中の受付上限を同一モードで測定

固定SQLを変えず、隔離 PostgreSQL 17.10 の同一架空モードに、異なる旧方式の正規開始120件と新方式の正規開始120件を並行入力。旧方式は各開始ID、新方式は4送信元×累計30。両経路の合計は通算・JST当日とも240。旧121件目は未受理、新方式の追加分は60秒後に再送する応答。受理済み旧IDの再送と新側の前の累計の再送で増分0。ローカル試験時刻と同じ分の中で測定し、新方式だけ別分を模すと保留30を受理、旧の保留はまだ未受理、通算とJST当日は各270。

従って、現行の120開始/分は共通の合算上限ではなく、旧・新で別々に働く。移行中は自然流入の受付件数・送受信バイト・ロック待ち・タイムアウトを**両方式を合算**して評価する。「120×作品数」だけで負荷上限や無料枠を見積もらない。保留を解消するため旧方式を止めたり、二つの経路で同一開始を送ったりしない。今回は異なる正規開始の共存検査であり、同一開始を両方式へ送っても自動で相殺されるという証明ではない。復旧後の自然流入で照合。本番の設定、実機、開いている旧タブの破棄には手を加えていない。

### 2026-12-09 18:40 JST枠：ギャラクシーシャークの最新版候補を実SQLで再検証

ゲームの固定 [`b63110098b62`](https://github.com/chameleonjp-lab/galaxy_shark/blob/b63110098b6290e8e776ad4fe72e5a693545d87b/ranking-client.js) と共通 [#168 の `c96247dbce54`](https://github.com/chameleonjp-lab/chameleonjp_lab/tree/c96247dbce54b4f720b5fb2bda9b601f5c1e0a27) を隔離 Chromium の IndexedDB + PGlite に接続。試験内だけ Galaxy の新規候補と共通の当該モードをON。本番のバイトや設定は変更せず本番通信は遮断。ゲームの実開始アダプターと既存の4本の集計SQLを通し、別経路に割り当てた旧1、新2が通算3になることを確認。新2を収受後、ブラウザへ503を返して応答が届かない状況を模し、タブを閉じて新しい開始なしのOFF版で再訪。送信元・発生日・累計2が完全に同じ再送は加算0。旧経路は1回のみ。

隔離503に `Retry-After: 90` を付け、ブラウザから読める場合と読めない場合を比較。読める場合は86秒時点で再送なし・94秒時点で再送、読めない場合は58秒時点でなし・70秒時点で再送。いずれも試験時計を進めた値。ヘッダーが公開されないクロスオリジン応答では、ブラウザで読めないためHTTPの指定値は保証せず、クライアント既定の60秒の間隔を用いた。[FetchのCORS応答ヘッダー仕様](https://fetch.spec.whatwg.org/#cors-safelisted-response-header-name) 本番のゲートウェイでヘッダーが公開されるかは未確認。DBが正常なJSONで返す再試行指定とは別。iPhone実機と本番は検証していない。

### 2026-12-09 18:45 JST枠：遅着のJST日付・月次算入を新旧で照合

18:40枠と同じ固定 Galaxy＋Lab＋Browser IndexedDB＋PGlite。試験モードに限り前日／前月から受け付け可能とし、ブラウザだけ開始時刻を前日のJST23:58／11月30日JST23:58に設定。DBの受理は12月9日のまま。新方式の2開始は開始時のJST日を付けて遅着し、その発生日の集計へ2件。12月8日→9日の別日集計で前日2・当日1、11月30日→12月の月区間で11月2・12月1。旧経路の1開始は従来のAPIが発生日を受け取らず、DB受付日の12月欄に計上。再訪時に新方式の同じ累計を再送して通算3のまま。移行で旧記録を新方式に作り直したり、過去の日付を修正したりしない。新旧の差は運用手順に明記。本番は未変更、iPhoneは未確認。

### 2026-12-09 18:50 JST枠：名前付き結果と開始回数の同時応答消失

同じ固定 Galaxy＋Lab #168＋隔離 Chromium を使用。匿名旧1回に続き、試験内だけ新方式を有効にして匿名1・名前付き1の2開始。名前付きは本物のゲーム側 `begin → finish` を呼び、試験スコア12,345（決着フェーズ5）を使用。ランキング受付は3つの模擬RPC、開始回数と通算プレイ数の読み取りは実PGlite SQL。名前付き開始・完了・結果を処理した後に結果応答を失わせ、開始側も実DBが受理した後に応答を失わせた。

タブを閉じて新規試合なしで再訪。結果側は元の開始ID・プレイID・投稿IDを使い、開始・完了・結果を同じ内容で各2回照合した（新規登録は1件のみ）。次に開始側が元の送信元・日付・累計2を再送。保存した試験スコアは12,345のまま、ランキング登録者1、通算3、再送による増分0。全外部通信を遮断。本番の順位RPCとSafari実機の認証等は未確認。ゲームと本番DB、公開設定には変更なし。

### 2026-12-09 18:55 JST枠：台帳照合待ち5作品の候補・戻し方

静的一覧には載るが固定台帳に行がない5作品。現在の本番登録を推測しない。4作品の現行ゲームアダプターのソースとローカル受け渡しを照合し、環境内の保存と受付応答だけを模擬した。試験用UUID、同一JST開始時刻、非公開通信なし。

- [サイスピ](https://github.com/chameleonjp-lab/saisupi/blob/523021207de7e1fb4b096b89a502e1a498048b49/js/start-handoff.mjs)、[カコマレ](https://github.com/chameleonjp-lab/kakomare/blob/31b5c9b723a64842684f74470ecec9dc315dab1d/src/app/start-handoff.mjs)、[マスメン](https://github.com/chameleonjp-lab/masumen/blob/2c4452a56bf2c14cfa32a9f77d5a1120d2c696c6/client/src/game/start-handoff.mjs)：アプリは端末保存を既定OFFとし、保存をONにしただけでは候補に `batchMode` を渡さない。試験で旧経路の受け渡し、次に `batchMode=default` の新経路をそれぞれ確認。新方式の1件を未受理のまま残し、端末保存を停止すると消えずに残るが送信もしない。端末保存は稼働させ、新規の経路指定だけを旧へ戻した版で再訪すると、同じID・時刻の旧方式へ変換せず `requireBatch` のまま送り、受領後だけ元の控えを取り除く。
- [ハナビン](https://github.com/chameleonjp-lab/hanabin/blob/076e11589e37283d22f4527194c98ebf4c712656/src/game/start-handoff.mjs)：現行候補は旧経路の控えを保全する段階。候補に新経路の指定を与えても旧経路のままだった。3作品の設定手順は流用しない。
- [タッケウ](https://github.com/chameleonjp-lab/takkeu/blob/6268e58632536d5c467ab62bcef30d8c98761b7e/ranking-manifest.json)：ゲームの公開契約は匿名と名前付きで専用の開始受付。共通切替は行わず、#41の候補・既存の公開ゲートは従来どおり保留。復旧後、共通／専用の正本・切替境界・名前付き結果IDを作品ごとに照合。

この枠は候補ロジックの試験のみ。5作品の公開・DB登録・開始の有効化・iPhone実機を確認したわけではない。本番設定や既存の公開ゲートは変更しない。

### 2026-12-09 19:00 JST枠：ギャラクシーの隔離テスト手順を再実行可能に保存

[同PRの検証スクリプト](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/cfb581ec03e0faf5633f1458c2a7ca4d1c0d55af/docs/chameleonjp-lab/staged/galaxy-start-batch/verify-replay.mjs)。実験場 `c96247dbce54b4f720b5fb2bda9b601f5c1e0a27` のチェックアウトと、Galaxy `b63110098b6290e8e776ad4fe72e5a693545d87b` の `ranking-client.js` を引数に指定。既存の Node 24・Playwright・PGlite 依存を使用。実ファイルのSHA256を照合し、一つでも違えばブラウザでの再現を開始しない。別の作業用コピーでゲームファイルを1バイト変え、ブラウザを開く前に照合で停止することも確認した。試験用コピーのRPC宛先を `.invalid` に置換し、許可済みの固定ファイルと模擬RPC以外の通信もブラウザ側で遮断する。ランキングは模擬、開始受付と日別・月間・通算は実SQL。出荷・本番配備・自動CIの起動条件は変更しない。

```sh
node docs/chameleonjp-lab/staged/galaxy-start-batch/verify-replay.mjs LAB_ROOT GALAXY_RANKING_CLIENT_JS
EXPOSE=0 CASE=late-day node docs/chameleonjp-lab/staged/galaxy-start-batch/verify-replay.mjs LAB_ROOT GALAXY_RANKING_CLIENT_JS
CASE=late-month node docs/chameleonjp-lab/staged/galaxy-start-batch/verify-replay.mjs LAB_ROOT GALAXY_RANKING_CLIENT_JS
```

固定版のSQLを一切変更せずこの3ケースを実行して成功。いずれも外部通信0、受理済み開始の再送で通算3のまま、模擬ランキング登録者1・結果1件。次の本番確認とiPhone実機の代用にはしない。

### 2026-12-09 19:05〜19:10 JST枠：リキッドリバーシ・オンラインの残件

固定 `7ecf5c46a7ebd1632f242f919674579320d3b148` の[オンライン画面](https://github.com/chameleonjp-lab/liquid_reversi/blob/7ecf5c46a7ebd1632f242f919674579320d3b148/src/ui/online-room.js)の受信処理を読み取り、実関数を隔離VMの表示・保存・送信スタブで試験。待機0、ホストの対戦成立で1、ゲスト0、再接続・繰返し受信0、再戦1。待機中に保存した旧IDを復元した場合、すでに決着した局面を再訪で受け取ってもその同じIDを1回使う。[Worker](https://github.com/chameleonjp-lab/liquid_reversi/blob/7ecf5c46a7ebd1632f242f919674579320d3b148/worker/index.mjs)は対戦成立と再戦ごとのラウンドを管理するが、現行のプレイ開始受付IDはそれとは別にホスト側が作る。実WebSocketや本番をこの試験に接続していない。

CPU・同端末2人戦はゲーム候補 #38 の範囲。オンラインの旧IDをクライアントだけで累計経路へ振り替えると、旧タブや旧キャッシュが同じ試合の旧受付を送れるため、現行の別ID・旧新APIの契約だけでは加算1を保証できない。オンラインは旧受付維持、未完了。次の隔離設計では、試合成立時に選んだ集計経路をラウンド単位で固定でき、旧タブから復帰しても一方だけが所有することを合格条件にする。待機離脱、決着後の復帰、別タブ交代、再戦、通信失敗、移行時に既に保存された旧ID、停止後の旧タブを同じ手順で試験する。旧IDの二重送信に対する防護が確立されるまで、Worker配備・受付設定・公開ルートは変更しない。

### 2026-12-09 19:15 JST枠：オンライン再戦の別タブ復帰

前節と同じ固定版の `acceptState` 自体を、前ラウンドのホスト情報を持つ二つの独立した保存状態に対して順に実行した。新ラウンドの初回通知を受けると、各状態は別々の旧受付IDを生成し、同じラウンドで `record` を計2回呼んだ。同一タブへの同じ通知の繰返しは0追加。一方、あらかじめ同じ旧IDを保存していた二つの状態では、同じIDしか送出しなかった。実装は再読み込みでタブごとの sessionStorage を使い、Worker はホスト接続を置き換えるが、ここでは接続・復元そのものは再現していない。送信呼び出しまでの再現であり、実DBでの二重受理や発生頻度は未確認。

次の隔離試験では、実際のローカル接続で、前試合のタブAを閉じる・再戦をタブBで成立させる・タブAを復帰させる手順を検証する。正本は Worker のラウンドIDとし、計測経路を成立時に固定できるまでは新旧同時送信を行わない。旧IDを持つラウンドを切替対象に入れないこと、待機中に放棄した試合は0、同じ成立ラウンドは1、別ラウンドは別々に1であることを確認対象にする。オンラインの本体・本番設定は変更していない。

### 2026-12-09 19:20 JST枠：タブの保存・再読み込みで再現

隔離 Chromium で同一オリジンの別タブを開き、実際に sessionStorage の複製が起きることを確認。固定版の `restore`・`resume`・`acceptState`・`saveSeat` をそのまま使用し、対戦中の状態通知のみ模擬した。タブAに新ラウンドを通知して保存すると、タブBを再読み込みしてもBは前ラウンドを復元した。同じ通知に対してA/Bは各1件の異なる受付IDを生成し、Bが保存した後の再読み込みは0件。外部通信0。実際の Worker 接続・Supabaseでの受理・iPhoneは未確認。

次は同じ二つの保存状態を使い、隔離 Worker の接続交代と実際の状態通知を検証する。修正候補はオンライン集計のラウンド単位の識別を対象とし、色・ルール・対戦進行・ランキングには触れない。

### 2026-12-09 19:25 JST枠：Worker の接続交代を含む隔離再現

固定版の Worker `GameRoom` をローカル SQLite と Cloudflare 接続の代替実装につないで実行。部屋作成、ゲスト参加、降参、再戦、別ホスト接続への交代を通し、交代前の接続に終了コード4002、交代後に同じ再戦ラウンドの通知が出ることを確認した。二つの通知を旧ホスト情報を持つ二つの現行受信処理に渡すと、同じラウンドから異なる開始受付IDが2つ発行された。19:20のChromium確認と合わせ、保存状態と接続交代をそれぞれ実コードで確認したが、二つを連結した実ブラウザと実Cloudflareの通信・Supabase受理・iPhoneは未確認。外部通信0。

修正は新方式の有効化から切り離し、同じ成立ラウンドが複数のクライアント状態を通っても開始記録が一つになることを先に検証する。移行前の待機や再戦、受理済み旧ID、旧タブによる再送を別条件として管理する。

### 2026-12-09 19:30 JST枠：ラウンド共通IDの試作と旧タブ境界

Workerが発行するラウンド UUID は既存受付のUUID形式に適合する。ゲーム本体には未適用の試作判定を11条件で検証した。待機・ゲストでは新記録を作らず、同一ラウンドの成立・再接続・決着後復帰は同じID、再戦は別ID。旧経路に固定した試合は保存済み旧IDを維持。不明な経路、異常なID、残存旧ID、旧タブが同じラウンドを送信できる状態は新経路に入れない。この試験は経路の判定とIDの同一性のみ。受理済み件数や状態通知を扱う実装の検証ではない。

安易にクライアントが新IDへ置換すると、旧タブの別IDが同時に送れるため修正にならない。採用前に、旧ブラウザを締め出さず、同じ試合が旧・新両方に入らないことを成立・再戦・復帰の各境界で確認する。オンラインの本体・本番・累計モードは変更せず、CPU・同端末 #38の切り替え判断と分離する。

### 2026-12-09 19:35 JST枠：旧試合の復帰情報を残したまま、新規部屋を分離する試験

隔離 Chromium の同一オリジンで、旧版が使う実キーと、新規部屋の候補キーの両方に模擬情報を保存した。現在タブの sessionStorage、別タブの localStorage、再読み込みのいずれでも旧キーは旧部屋のまま、新キーは新部屋のみ。外部通信なし。保存の分離は、公開版の新旧混在やサーバーの受付分離を証明しない。

候補は「新規部屋だけ開始経路を固定し、開いている旧部屋は再戦まで旧経路を維持」。新部屋のホスト情報を旧キーにも書く設計では二重記録を防げない。旧ブラウザが新部屋へゲストとして参加できる点と、同じ端末で更新済み版から旧キャッシュへ戻ったホストが新部屋を復帰できない点を別々に検証する。後者はゲームの挙動変更になるため、その場で新方式へ切り替えない。既存ページや配備に変更なし。

### 2026-12-09 19:45 JST枠：未送信の記録と部屋の有効期限を分離

リキッドリバーシ固定版の `GameRoom.expire` をローカルの保存インターフェイスに接続して確認。部屋の有効期限が切れると `current` の行が消え、接続を4004で閉じ、部屋を一覧から外す。開始送信の控えを部屋の行だけに置く案は、通信障害が部屋期限をまたぐと控えを失うので不採用。試験用の独立した控えは、この削除の対象外だった。実装として別の保存領域や再試行アラームを追加・配備したわけではない。

[尊厳を賭けようか3 #46](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/46) からは、受理確認前に控えを消さず、対象が多くても別の開始を先送りし続けない検証方法を再利用できる。席ごとのランキング連携や送信方式そのものは、ホストの試合開始を1回数える本作とは別。次は「待機のみ0」「開始成功の通知前に切断」「部屋終了より長い通信障害」「受理後に応答が落ちた再送」を一組の隔離試験にする。

### 2026-12-09 19:50 JST枠：部屋終了後の模擬再送

Node SQLiteの隔離試作で、待機の放棄0件、試合成立＋送信控えの保存途中に失敗した場合は両方を取り消し、同時期の再受信は初回だけ記録することを確認。元の部屋を削除してから503を返し、SQLite接続を閉じて開き直しても控えが残った。次は模擬受付が1件を受理して応答を消失。再戦を含め4回の送信試行で受付は初戦1・再戦1、最後に控え0。初戦はJST 12月9日、再戦は12月10日のままで、後から届いても日付が変わらない。この試作は既存Workerの実装やSupabase RPCに未適用で、通信は0、iPhone未確認。

比較は部屋本体の行だけを控えにする案との切り分け。ブラウザに保存する方針は維持し、Workerに別保存を足す構成を採用する場合は必要性・利用枠・負荷・旧クライアント互換を先に確認する。費用や本番設定は変更しない。

### 2026-12-09 19:55 JST枠：共通ブラウザ保存が重複を防げる範囲

実験場 #168 の固定コミット `c96247dbce54b4f720b5fb2bda9b601f5c1e0a27` から取得した `play-start-batch.mjs` を SHA256 `38ec6f1973b61e30cf8bd2d47c5993818f299219ed7b8977b372d192bf1a269e` と照合。隔離 Chromium から同じラウンドIDを2タブで同時に保存しても1件。日付をまたいで同じIDを保存し直しても元の日付の1件のまま、別IDの再戦だけ翌日に1件。同じIDを別ブラウザプロファイルに入力すると、そちらも別の送信元IDとして1件保存する。固定版の開始受付の仕様はプロファイル別累計のため、試合IDの共通化だけで別端末をまたぐ重複を防げるとは判断しない。試験は端末保存まで、ネットワーク送出0。新旧の経路固定と、実際のホストだけが記録できることはまだ確認していない。

### 2026-12-09 20:15 JST枠：ハナビンの匿名と名前付きの開始経路

ハナビン main の `src/game/controller.js` で、ゲームが準備段階から実際のプレイへ移る分岐を隔離試験した。現行は匿名時に共通開始1回、名前付き時に共通開始1回と結果登録に必要な名前付き開始1回を呼ぶ。保全用候補を試験上ONにすると共通呼び出しが保全用に置き換わるだけで、名前付き開始は別途残る。テストモードではどちらも呼ばない。ネットワーク0。二つの呼び出しが本番で二重加算するかは確認していない。

[ゲーム側マニフェスト](https://github.com/chameleonjp-lab/hanabin/blob/076e11589e37283d22f4527194c98ebf4c712656/ranking-manifest.json) の名前付き開始は `start_game_play_v1`。結果登録に必要な `play_id` の照合は維持する。共通・名前付きのどちらが集計の正本かを隔離SQLと復旧後の読み取りで確認するまでは、保全候補と新しい累計送信をOFFのままにする。

### 2026-12-09 20:20 JST枠：ハナビンの集計と名前付き結果IDを分けて隔離確認

実験場 #168 の固定版と照合済みの共通SQL 4本を隔離PGliteで適用し、ハナビンを試験用に登録。共通計測を有効にする前の名前付き1件が初期値1。共通計測へ切り替えた後は名前付きセッションだけ追加しても通算1のまま、旧共通受付と同じIDの再送で通算2。別のプレイを新累計で保存し同じ累計を再送すると通算3、ランキング側の名前付きセッションは各IDを保った3件、登録者1名。この試験で共通SQLは実物、名前付きRPCはローカル行挿入による模擬で、実際の結果送信・本番の登録・実際に適用されているSQLは未確認。外部接続0。ゲーム側フラグは変えない。

### 2026-12-09 20:25 JST枠：ハナビンの結果登録クライアントを隔離照合

ハナビン `src/ranking/client.js` の取得blob `9d031f5d16e458fa90b6042c432ec396f15c90a6` を模擬通信で実行した。名前付き開始の受理後に503を返すと再試行は同じ開始IDを使い、受理済みのプレイIDが返る。結果確定には返ったプレイIDを使い、開始IDを誤用した場合は模擬受付に拒否させた。スコア1234は受理後に応答を失っても同じプレイID・送信IDで再送し、結果1件のまま受理応答を読めた。模擬RPC呼び出し6回、外部接続0。20:20の共通SQL検証とは別試験で、Supabase本番や実際の端末での順位反映を確認していない。

### 2026-12-09 20:30 JST枠：ハナビンの旧・新受付を固定する候補

既存ハナビンは候補設定を渡しても旧受付だけになることを再現。既存 [Saisupiの保全コード](https://github.com/chameleonjp-lab/saisupi/blob/523021207de7e1fb4b096b89a502e1a498048b49/js/start-handoff.mjs) をハナビンのスラッグで動かす隔離試作では、旧保存は旧受付のみ、新保存は新受付のみを要求した。受理確認失敗で両方を保留。作成設定を旧受付へ戻した後も、新形式で既に保存した分は新受付・同じID・同じ日時で再送。同じIDが旧新の両方にある場合は両方保留し、1つに推測で寄せない。機能OFFでは新規記録を作らない。ゲームへの適用、既定値切り替え、本番DB登録は未実施。

### 2026-12-09 20:35〜20:40 JST枠：ハナビンの分離保全 PR #78

[ハナビン #78](https://github.com/chameleonjp-lab/hanabin/pull/78) の最終確認版 `64e357e5b3dfe3c8cc58122b78df0520ed9ee8c2`。未有効化の保全モジュールと既存のテストファイルのみ。旧新の経路固定、旧へ戻した後も新形式を元の経路で再送、古い受け口への誤送信防止、別経路に同じIDがあるときの再保存防止を検証。PR差分から最後のケースを再現し、修正前失敗・修正後を含む隔離15件成功。追加検証として、控えを両方読めない間は送信0、読取り復旧後は無関係な1件だけ送信、同じIDで経路が矛盾する2つの控えは保持。回復前に判断できない保留分を削除しない。GitHubのCore・Browserは最新コミットで実行中。ゲーム側フラグOFF、接続・ランキング・本番公開は未変更。

### 2026-12-09 20:55〜21:10 JST枠：保全候補の同型修正を3作品に展開

- ハナビン #78：固定 `64e357e5b3dfe3c8cc58122b78df0520ed9ee8c2` で [Core](https://github.com/chameleonjp-lab/hanabin/actions/runs/48293153089) と [Browser](https://github.com/chameleonjp-lab/hanabin/actions/runs/48293153016) が成功。Node 22・24の実行ログで新規4ケースを確認。
- [サイスピ #27](https://github.com/chameleonjp-lab/saisupi/pull/27)：`86fff170bfed93ab8635c69e6b5f2e6e2034d2bb` の [CI](https://github.com/chameleonjp-lab/saisupi/actions/runs/48296869362) で追加2ケースが成功。公開処理はスキップ。
- [カコマレ #52](https://github.com/chameleonjp-lab/kakomare/pull/52)：`3abc78d0da174124718449d8bc7eb0f88b959c12` の [CI](https://github.com/chameleonjp-lab/kakomare/actions/runs/48296861950) は詳細検査成功、残り実行中。
- [マスメン #82](https://github.com/chameleonjp-lab/masumen/pull/82)：`9c5a890465d296739a8a74776bb4a28b1b34fcbd` の [Combat validation](https://github.com/chameleonjp-lab/masumen/actions/runs/48296874269) と [Pagesビルド](https://github.com/chameleonjp-lab/masumen/actions/runs/48296874370) が成功。保全テストファイルは12ケースを実行、公開処理はスキップ。

3作品は従来コードの旧→新・新→旧で控えの重複保存を再現し、同条件の修正後6ケースは成功。PR固定版でも、別の保存場所が一時的に読めなければ保留し、復帰後は別IDだけ処理して矛盾する2件を保持することを再確認。対象は非有効の保全とテストのみ。マージ、本番接続・展開、iPhone実機はなし。

### 2026-12-09 21:20 JST枠：4作品を実ブラウザの保存領域で閉じ直して検証

ハナビン #78、サイスピ #27、カコマレ #52、マスメン #82 の前節の固定版すべてで、保全モジュールとバックアップモジュールをGitHubから取得。隔離 Chromium で旧形式の開始を localStorage に保存し、新形式の初回書込みを意図的に拒否して IndexedDB に保存した。タブを閉じ、同じブラウザで新規タブを開いて作成設定だけ旧方式に戻した。両記録とも最初の否認で維持され、二回目は元のID・経路・JST日付（12月9日と10日）のまま再送され、模擬受け口の確定後は両方の控えが0件。不要な3回目の送信がないことも確認。各作品2件、外部通信0。受け口は模擬、端末上の保存はChromiumの実機能。カコマレ #52 の Chromium・WebKit を含む最新CIも成功。本番・実機iPhoneは未確認。全PR未マージ。

### 2026-12-09 21:40 JST枠：ギャラクシーシャーク #23 の確定版で再送を再検証

[PR #23](https://github.com/chameleonjp-lab/galaxy_shark/pull/23) の固定版 `2f64895b05d1607062278ee474389f68c4dfb82b` を再取得して使用。別の保存先を全件確認できないときは誤送信を避け、単に未作成のIndexedDBは空として扱う。同一IDの経路が矛盾する控えは旧新の両方で保留。ローカル保存が途中から読めなくなる再現試験で初版PRの問題を確認し、同じPRで修正。単体14件と隔離Chromiumの控え復元が成功。[最終CI](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48302694966) の検証成功、公開処理はスキップ。

既存の隔離再送試験でゲーム側のファイル照合値だけを当該版のSHA-256 `bd7694616037af0729c0041c0704697db4d74a494322265be765d41ef2dd5aa8` に替え、共通部品とSQLの固定版は維持。同日・JST翌日・JST翌月に受理応答喪失と再送をそれぞれ実施。いずれも旧1＋新2＝合計3、再送で上乗せなし。模擬ランキングは登録1人、得点12345の結果1件。再試行指示を参照できたとき90秒、参照できないとき60秒。隔離 Chromium と PGlite の結果であり、本番接続・実機・本番での有効化はなし。

### 2026-12-09 21:50 JST枠：メジェドの同じ受付に受理と競合が混在

[メジェド #28](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/28) を `f04426937ae9bbc6a716d46348caa5a147fab56f` に更新。#161 の固定SQLで、先頭1件を確定した後の2件目で競合すると、先頭の受理位置と拒否位置が同じ応答に返ることを隔離PGliteで再確認。Chromiumでは旧PR版が全件未受理と記録することを再現。修正版で受理済みの先頭1件のみ結果照合に使える状態となり、競合・後続の控えを消さず送信を停止することを確認。矛盾する応答・範囲外・旧形式で受理を進めないことも確認（計4条件）。[最新CI](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48305903544) のサイト検査成功、配備スキップ。競合以降の正規の後続を別経路で保全・再開できる条件は引き続き隔離検証する。本番接続・SQL変更・方式の有効化・iPhone確認・マージなし。

### 2026-12-09 21:55 JST枠：メジェドの競合後の正常な控えを再開

[メジェド #28](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/28) の `b3640f26617e75468991ed5aaf26a7b7c4d67f24`。確実に位置を特定できる競合だけを、元ID・日付・参加者ごと保留。以降の有効な開始には同じ控えを使い、送信列だけを新しくする。修正前は後続が送れないことを再現。隔離Chromiumで、受理済み先頭の維持、競合を結果登録に使わない、正常な後続を再読み込み後に別送、古い応答を無視、指定90秒より早く再送しない、位置が矛盾する応答では停止、を確認した。固定の実SQLを使った別の隔離試験で、後続を別の列から再送しても合計3件のまま、元のJST日付を維持し、競合した参加者の結果は受理されないことを確認。[最新CI](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48306578857) のサイト検査合格・配備スキップ。本番有効化・マージ・iPhone実機確認なし。

### 2026-12-09 22:00 JST枠：切戻し時の端末データ互換性

[メジェド #28](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/28) を `32619ad5d39e32c73a62eed5389abb856f182034` に更新。診断ONでv2を開いた端末をOFF用読取に切り替えると、以前のコードはVersionErrorになることを実ブラウザの隔離IndexedDBで確認。修正後は受理済みと未受理を区別し、元のJST日付・ID・送信列で保留分を再送できる。旧受付の再送間隔用データも読める。v1を明示する旧キャッシュそのものはv2を開けないので、切戻しでも互換読取版を使う。端末データ削除で対処しない。[最新CI](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48308569290) の検査成功・配備スキップ。

ジャングルジム鬼ごっこの診断SQLは競合を受付前に検知し、競合位置までは返さない。メジェドの競合位置あり専用処理をそのまま適用しない。ブラウザ側では診断OFFがv1指定で同じ問題になり得るため、別の互換性回帰として検証する。

### 2026-12-09 22:10 JST枠：ジャングルジム鬼ごっこの3モードを切戻し検証

[ジャングルジム鬼ごっこ #19](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/19) を `edb7461f5d63b05e33081c085551bb40f0b1aaa0` に更新。同じ端末で診断ONからOFFへ戻した際、固定旧版はIndexedDBのVersionErrorで開始控えを読めないことを隔離Chromiumで再現。通常・ハード・鬼ハードの各モードで、修正版は同じブラウザの別タブから受理済みを保持し、保留分だけ元のID・JST日付・参加者・名前のまま再送。競合する別タブの送信を抑え、受理後は再送しない。従来の結果照合とv2への更新待ちも合格。旧v1専用キャッシュ自体は互換でないため、切戻しでも互換読取版を維持する。[最新CI](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48309031439) の公開用パッケージ検査成功・配備スキップ。本番設定、受付SQL、既定OFF、マージは変更なし。

### 2026-12-09 22:20 JST枠：ツナワタルの匿名開始を切戻し後も引き継ぐ

[ツナワタル #30](https://github.com/chameleonjp-lab/tsunawataru/pull/30) の固定版 `579ffa60bce90d2be36bace58a37fa304d6ef480`。診断ONの隔離Chromiumで端末DBをv2にし、日付をまたぐ匿名2件を保存して応答を切断。旧版はOFFで開き直した後に再送できずタイムアウト。修正後はデータベースをv2のまま読み、元と同じ送信列・ID・JST日付で2件を再送し、受理位置が2件で確定することを確認。その後の新たな匿名開始は旧受付だけを使い、確定済み2件は再送しない。名前付き開始・結果は従来の受付を使用。PR差分を読み戻して試験を追加し、同じPRを更新。[最新CI](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/48310571177) は確認時点で実行待ち。本番・iPhone実機・マージは未実施。

### 2026-12-09 22:25 JST枠：ツナワタルCIとチンチロの専用応答

[ツナワタル #30の最新CI](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/48310571177) でビルド・Chromeのゲーム検査・配備用パッケージのChromiumとWebKitが合格。公開ジョブと公開版試験はスキップ。本番・実機とは区別する。

お年玉チンチロ #16 の固定 `1e8f760b7623fe05a16c85faf57db110452efe80` は保存DB v1のみ。今回のv2切戻しの不具合は同じ形では該当しない。一方、実験場 #166 の専用SQLは別ゲームに属する識別子の競合位置を明示するが、#16 の端末は現時点で同じ応答のうち期間外しか個別保留しない。位置を明示しない競合は従来どおり停止とし、正確な位置を返す場合だけ後続を安全に再送できるかを隔離確認する。新方式は無効、本番設定なし。

### 2026-12-09 22:30 JST枠：チンチロの競合位置を使った保留と再送

[チンチロ #16](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/16) の固定版 `df2411bd18ed8dcf166d5de387271d7637346661`。別ゲームとのID競合を位置付きで示した場合に限り、期間外と同じ個別保留処理を適用。先頭分が停止する旧版を再現し、修正後は先頭の受理を独立に確認、該当1件を保留したまま後続を再送する。位置のない応答、矛盾、過大範囲では受理・切替なし。単体16件成功。固定版の隔離Chromiumで、実IndexedDB・2タブ・日付またぎ・古い応答を組み合わせ、後続の元ID・JST日付、再送重複0、保留した記録の結果照合を解除しないことを確認。ゲーム側既定OFF、実験場 #166 のSQLは変更・適用なし。[最新CI](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48313918376) 確認中。

### 2026-12-09 22:35 JST枠：チンチロの実SQLと実IndexedDBを隔離接続

前節のチンチロ #16 固定版と、実験場 #166 の固定診断SQL `2d128915baffba7cbf912433296faf8f2cffe6a9`・前提SQL `9ef34f267db10b9ec048d9027b9cf70890b8c779` を使用。試験用の別ゲームが2件目のIDを先に所持。隔離PGliteの実受付が拒否位置2と受理位置0を返し、Chromiumの実IndexedDBに従って先頭を単独受理後、2件目だけ保留。別タブで末尾を送信・応答喪失・同じ内容を再送し、チンチロ側は元のJST日付12月8日／9日で2件だけ受理。競合は別ゲームのまま、結果照合不可。外部実トラフィックなし。[最終CI](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48313918376) のログで新規2テストの合格を確認、公開スキップ。マージ、実機、本番設定・SQL変更なし。

### 2026-12-09 22:40 JST枠：サイノメの受付待機を遅着時も維持

[サイノメ #97](https://github.com/chameleonjp-lab/sainome/pull/97) の固定版 `6f92b4a1c41b675b80fdcd5b70abb577fb344141`。位置のないID競合は安全に切り分けられないため、停止ルールは変更なし。一方、明示された期間外の末尾を保留して一時的にキューが空くと、別タブから遅れて復元した日時の古い正常な開始で、受付待機の期限が上書きされることを隔離Chromiumで再現。修正版は既存の期限と受付側の待機の長い方を維持。ページ終了・名前付き結果・再読み込み・指定90秒を組み合わせ、期限前の送信なし、期限後は正常な1件だけ元のID・JST日付・名前で受理、期間外は保留のまま。最新CI待ち。新方式・本番SQL・公開・マージ変更なし。

### 2026-12-09 22:45 JST枠：サイノメ最終CIとエレベータージャンプの相違

[サイノメ #97の最終CI](https://github.com/chameleonjp-lab/sainome/actions/runs/48315494094) で新規の「古い控えと名前付き結果から期限を早めない」ケースを実行して合格。公開なし。

エレベータージャンプ #37 固定版 `14793a66a4f9fde4c3a5a6e150e7eecafa4ee2f6` は別モードのDBを分離し、DBの版はv1のみ。サイノメと同じ個別除外後の待機問題ではない。実験場 #124 の専用SQLは競合と期間外を同じ応答で返すため、位置を推測して後続を振り替えない。端末側の別の候補として、開始の同期保存に失敗するとIndexedDBへ渡す前に処理が終了する箇所を確認。保存先ごとに失敗させる隔離検証を行い、結果登録の開始照合を維持できる場合だけ修正する。

### 2026-12-09 22:55〜23:00 JST枠：エレベータージャンプの端末保存失敗

[エレベータージャンプ #37](https://github.com/chameleonjp-lab/elevator_jump/pull/37) の固定版 `14793a66a4f9fde4c3a5a6e150e7eecafa4ee2f6` の開始実装を隔離Chromiumで検証。通常モードは記録を保留できるが、ハードで端末の初期保存だけを拒否すると `unavailable` となり、ハードのIndexedDB・元の控えともに存在しない。隔離・外部接続0。名前付きの場合、回数用IDだけを別保存しても結果側の照合ができないため、開始の全項目を保全する設計が必要。

実IndexedDBのローカル試作では開始ID・モード・元日時・固定名・版を一緒に保存し、別タブで同じIDのモード／名前を変えようとした場合は拒否。閉じ直した後も元のJST日付・IDで既存の回数用台帳へ1件だけ渡し、2タブの送信権は片方のみ。受理済み状態の上書きを防ぎ、名前付き結果の控えも再読込できた。これは端末の予備保存庫と既存回数用台帳の隔離試作で、ゲーム側の実結合・結果RPC・本番は未検証。PRへの実装変更なし。

### 2026-12-09 23:05 JST枠：エレベータージャンプの予備保存を開始・結果と隔離接続

前節のローカル試作をエレベータージャンプ #37 の開始・結果アダプターに結合。通常保存を継続して拒否し、JST日付またぎのハード開始と名前付き結果を別のIndexedDBに保存。初回の開始受付を503にしたときは結果送信0。タブを閉じて、作成フラグOFFの互換試作で翌日として開き直すと、既存開始を元のIDと日付で再送し、受理後に同じID・ハード・固定名・スコア10の結果だけ1回送信。再度の再開で追加送信0。2タブの回数用受付を片方に限定する試作も維持。存在しない予備DBを読取だけで作成しないよう試作を改善した。外部通信0、結果の受け口は模擬。ゲームリポジトリのPRは未更新で、正式化前に保存競合、通常経路との互換性、型・既存テストを追加確認する。

### 2026-12-10 00:40 JST枠：エレベータージャンプ予備保存のPR更新と最終CI

[エレベータージャンプ #37](https://github.com/chameleonjp-lab/elevator_jump/pull/37) 最新 `95f9fd24da3502cd10709995313c243795a250d0`。LocalStorageの書込み拒否でも、開始と名前付き結果を同一オリジンのIndexedDBへ保存。予備DBの読取りが一時的に失敗する逆条件では、LocalStorageの独立した未照合キーで待機し、照合できるまで送信しない。隔離Chromiumの容量拒否／読取拒否の2経路で、再読み込み・新規作成フラグOFF・日付またぎ後にも元JST日・ID・名前を維持し、開始1件→結果1件の順で送信。競合した同一IDを保持し、問題のない別の記録の送信も確認した。模擬受付で外部通信0。[最新CI](https://github.com/chameleonjp-lab/elevator_jump/actions/runs/48338530393) は型・ビルド・単体／結合・Chromium／WebKit・最終検査成功。公開なし・本番無接続・実機未確認、未マージ。

送信列の切替は上のPR更新に含めない。隔離の新旧混在試作と #124 実SQLで、旧側の遅い受理応答、日付跨ぎ、同一ID衝突を組み合わせ、通常3・別モード1、再送加算0。旧版が動いている状態の同一ID・別日付と切替後の永続化は未完。本番の匿名開始・結果・集計読取の再開は、本人からのSupabase復旧連絡後。SQL・権限・受付フラグ変更なし。

### 2026-12-10 00:50 JST枠：イヌボーの端末容量不足・旧記録混在

[イヌボー #53](https://github.com/chameleonjp-lab/inubo/pull/53) 最新 `d82ad311ddddf8c11d39deb84406d7c513ddc4ba`。通常保存が満杯で画面を閉じると新規匿名競技の記録がメモリから消える状態を隔離再現し、修正版でオフラインでも元ID・開始日時をIndexedDBに移す。移管の成功はV1の受理ではないため、別タブが後から保存した旧V1キューは保持する。旧V1・名前付きの既存経路はそのまま。フラグ既定OFF。[最新CI](https://github.com/chameleonjp-lab/inubo/actions/runs/48340673625) の型・単体・ブラウザ4分割・隔離レビューが合格。

隔離Chromiumの実IndexedDBから出たパケットを、実験場 #124 系の固定SQLで検査。新経路先／旧経路先を各1件つくり、合計2件、再送加算0。新経路が先に受理した記録は元JST 12月9日、旧経路が先に受理した既存記録は受理済みの日付12月10日を変更しない。ゲーム・名前付き結果の本番受入とiPhoneは未確認。端末の両保存先が使えない場合やIndexedDBの確定前にOSから強制終了された場合は保証しない。マージ、公開、SQL適用、本番通信なし。

### 2026-12-10 01:10 JST枠：イカゲット3モードの容量不足・別タブ復旧

[イカゲット #23](https://github.com/chameleonjp-lab/ikagetto/pull/23) 最新 `4a191582b9b3dcf9a0562cf8636a9175018fd545`。釣り・捌き・料理で、端末保存への書込みを拒否した直後にタブを閉じると名前付き結果が失われる問題を再現。修正版は既存の回数用の記録とは別に開始・結果の作業をIndexedDBへ保存。開始の受理後に限って結果を送る。隔離Chromiumで3モード各1開始・1結果、開始IDとJST日付の一致を確認。2タブで片側が開始を受理した後の追従、およびブラウザの排他制御がない経路でも順序と各1件を確認した。検査用の受付は模擬で外部通信なし。新規経路のフラグ既定OFF。

初回 [CI](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48344500447) は、従来テストがESモジュールのimportを1行しか処理できず、既存の受理確認試験が起動前に失敗。失敗を隔離再現し、テスト側で2つの実モジュールを読み込み直した。既存の3モードの確認は残し、同条件で合格。[最終CI](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48345241332) のゲーム・ランキング・モバイル試験が成功、公開処理は未実行。未マージ。本番Supabase、実機、今回の候補での本番受付・公開は未確認。

### 2026-12-10 01:20 JST枠：文字数魔法の旧版キャッシュと開始記録

[文字数魔法 #16](https://github.com/chameleonjp-lab/mojisu_mahou/pull/16) 最新 `55c37f6cc0dc2a5d53f2a277d0f5f4f791ae7962`。GitHubから取得した変更前・変更後のサービスワーカーと開始台帳を、固定blobと照合し、ローカルChromiumの実キャッシュ・実IndexedDBで検証。新版の素材ファイル1本を503にして更新失敗を発生させると、旧版が有効なまま。素材復旧後に再更新しても、旧タブを開いている間は新版が待機し、閉じてから新版が起動。旧版で記録した1件は元のIDとJST日付のまま新版で1回受理、追加送信0。同手順で3回確認。ゲームの他の素材とDB受理は試験用で、ゲーム全体や本番受理の証明ではない。別の隔離試験で35件を5→6→35、遅れた受理応答と再送待機を旧・新の2タブで再確認。[既存の最新CI](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48253378452) はChromium・WebKit・ルール成功。Draft、未マージ・未公開、本番への通信とiPhone実機確認なし。

### 2026-12-10 01:30 JST枠：サバサバの保存済み開始とモード別の待機

[サバサバ #73](https://github.com/chameleonjp-lab/sabasaba/pull/73) 最新 `fe5e9e0c7fe33a0573bba309c7225916640c12b9`。固定ソースと一致する実装を隔離Chromiumで実行。通常が部分受理後の指定90秒を守る間も、エンドレスは独立して送信。通常の無進展が続くと60秒から120秒へ再送間隔を延長し、別タブ・旧版でも早送りしない。追加ケースとしてオフラインで各モード1件を実IndexedDBに保存し、LocalStorageの目印を消して全タブを閉じた。既定OFFの新タブが IndexedDB の一覧から保留を見つけ、元のID・JST日付で2件を送信、受理後の再送0。受付は模擬、外部通信0。[固定版CI](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48253378413) のChromium・WebKitは合格。IndexedDB一覧取得に対応しないブラウザの目印消失時は未確認。Draft、未マージ・未公開、iPhone実機・本番は未確認。

### 2026-12-10 01:45 JST枠：サバサバの保存一覧不要の復旧と最終CI

[サバサバ #73](https://github.com/chameleonjp-lab/sabasaba/pull/73) 最新 `b8ae6a8894b97370b705b953ad13d6d4aaca536f`。前節の条件からさらに IndexedDB の一覧APIを無効化し、旧版で受理待ちの2件を見つけられないことを隔離Chromiumで再現。修正版はゲームの既知の2つのDB名だけを確認し、存在しなければ作成を確定しない。モードごとに元JST日付の1件を復旧し、受理後の再送0。新品のプロファイルで両DBが作られず、通信0も確認。元の一覧APIを使う経路も再検査済み。[Chromium・WebKit](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48351173691) および [ビルド](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48351173199) 成功、配備はスキップ。新規計測既定OFF、Draft、未マージ・本番無接続・iPhone実機未確認。

### 2026-12-10 02:10 JST枠：文字数魔法の名前付き開始と結果を予備保存

[文字数魔法 #16](https://github.com/chameleonjp-lab/mojisu_mahou/pull/16) 固定版 `fff4a0af7287058f84aa45979c57b57a78e934b4`。通常保存が満杯の場合に名前付き開始・結果を別のIndexedDBへ保持し、受付の一時失敗後は次回に元ID・投稿IDを維持して復帰。2タブの同時復帰、待機が明ける前の無送信、同じ開始IDに対する異なる結果の上書き防止、通常保存とIndexedDB未対応時の既存経路を隔離Chromiumで確認。容量不足と通信失敗からの再訪で開始1件→結果1件、再々訪の追加0。通信先は模擬、外部送信なし。両方の端末保存が拒否される場合や確定前の強制終了は保証しない。新規まとめ送信は既定OFF。[最新CI](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48358071308) のルール・Chromium・WebKitは成功、配備はスキップ。実機・本番受付未確認。Draft、未マージ。

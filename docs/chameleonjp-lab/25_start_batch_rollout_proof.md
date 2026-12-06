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

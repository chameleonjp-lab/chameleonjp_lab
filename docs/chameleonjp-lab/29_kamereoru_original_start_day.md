# カメレオる: 日付だけを元のJST日へ戻す読取候補

既定OFF。本番適用・接続・公開なし。集計先を統合しない。固定 [Lab #129 4ddeb668](https://github.com/chameleonjp-lab/chameleonjp_lab/tree/4ddeb66872db8cf1b03ca9b3b139ed2188918184) （本人マージ `0726f5d0399d997c0b59f2802161fea4be86055c`、DB適用を意味しない）の `lab-dedicated-start-receipts-v3-guarded.sql` では、期間関数 `game_plays_between` のカメレオる枠は通常だけ。旧 `20261130_lab_play_summary_v1.sql` の公開月間RPCがその期間関数を呼び、ページの人気順は月間RPC結果を直接使います。したがって月間人気順へTAを足しません。ダッシュボードの今日/7日/30日と通算は従来どおり通常＋TA、ランク人数は通常・TAの両名簿から重複除外です。

## 置換ではなく時点の振り分け

- 対象は `private.kamereoru_batch_ownership_v1` に正規受付が保存した `native_inserted=true` と元の `play_day` があり、かつ専用の正本に対応する匿名launchが存在する場合だけ。scope、launch UUID、version、TAはfamilyまで照合。旧先着（同じIDが一括再送されても `native_inserted=false`）、記名・採点証明、存在しないID、他ゲームは現状維持。
- 通常の対象launchを受理時刻の枝から除き、既存のJST日集計へ1回だけ入れます。TAはダッシュボードの既存の枝で、対象launchの判定を元JST日へ置き換えます。暦日の境界は既存の半開区間、途中の上限時刻には既存と同じく重なる日を含む扱い。元の秒は推定しません。
- 受理時刻の列、通常・TAの元の行、ランクとタイム証明、通算は不変。他作品の関数本文は正確な箇所だけを変更。旧クライアントや別モードの表示仕様は変えません。

## 前提と停止条件

Lab #129の基本読取→同PR内のサバサバ受付・読取→同PR内のトマトオク読取の順が対象。そのうえでカメレオる専用受付DDLを既定OFFで準備。この読取は前提と一致する場合にだけ適用可能（period本体 `acf840c3...`、summary `5e8d4014...`、monthly `6e3f1440...`）。定義やRLS/既存ownerのアクセスに差があれば停止し、権限を増やしません。読取スイッチはprivate、既定OFF、操作RPCなし。有効化は別判断。受付停止の際は、この読取を先にOFFにして既受領の記録を受理日に戻さない。新たな送信設定、既存ログまたは受付情報、本番閲覧を加えていません。

## 隔離再現

`PGLITE_MODULE=[ローカルPGliteのdist/index.js] node --test scripts/test-kamereoru-lab-period-v1.mjs`。実PostgreSQL 17.5-WASMのfreshメモリDB、実Lab SQLと前提2作の正確な読取、通常・TAの実旧受付本体と候補の専用受付本体を実行。Tomatookuの正本Viewの形状および一部他ゲームの表/データはfixtureで代用。月間からTAを除外、ちょうどJST境界、遅着の通常（前日/40日前）とTA（8日前）、旧先着重複、旧版受理日、架空の所有証跡（記名・孤立）、公開集計には閲覧権限を残して匿名へ専用証跡を公開しない、既存日時と通算不変、旧版/再適用のガードを確認。ネイティブの複数接続、本番の権限・現行関数・データ量、iPhone実機は未検証。

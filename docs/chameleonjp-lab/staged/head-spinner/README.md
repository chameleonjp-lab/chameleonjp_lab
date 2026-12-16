# ヘッドスピナー掲載候補

このPRのマージはゲーム本体と固定画像の配信照合後に限る。掲載日は未指定。開始受付は spinnerSince=null で停止。ゲーム側の控えを消さない。非掲載案は使用しない。

## 隔離検査
npm ci 後に node scripts/test-spinner.mjs、node scripts/test-spinner-browser.cjs chromium と webkit。ゲーム側 tests/intake.cjs はこの版を .work/lab として読み、送信先・起点のみ試験用に切替。共通の durable 成功は端末の取引完了。サーバーは送信元・作品・日本時間の日付ごとの最大累計だけを加算する。

## 上記とは別に承認が必要な設定案
1. 実DBの既存関数、権限、テーブルと集計経路を照合。既設バッチや集計の重複があれば停止。未設置の場合のみ fresh-batch-receiver/receiver-only.sql を隔離環境で評価する。専用の public.games 行は slug=head_spinner、正式URL、掲載時刻確定後の実日付、順位なし。private.lab_counted_start_modes_v1 は旧累計0、開始時刻は確定した同じ時刻。private.lab_play_batch_modes_v1 は同じ時刻の日本日付で accepting=false とする。
2. counts.sql は新規受付のみを想定。既存の lab-public-stats-snapshot-v1.sql の refresh 内で insert 直前に result := private.spinner_document(result); を追加する案。既に合算する読取関数とは併用禁止。個別・期間とも他作品を含め差分を検査し、順位書き出しから除外。旧単発受付でこの作品を拒否することを確認してから有効化。公式時刻は日別累計から復元できない。
3. 匿名ロールへの既存バッチRPC実行権限、対象モードだけの accepting=true、play-start.js の spinnerSince に同じ確定時刻のUNIXミリ秒を入れる変更を別途審査。公開側で再固定する。受信と集計の確認前に切り替えない。
4. 停止は当該モードだけ accepting=false、続いて起点を null に戻す。集計は旧 refresh を復元して既存の承認済みスナップショットへ戻す。控え、受理上限、日別表を削除しない。再開で起点を変更しない。

## 生成する差分
同じディレクトリで `node candidate.mjs > /tmp/review-spinner.sql`。既存のスナップショットSQLを照合し、上記手順2の差分と単発経路に対する対象作品だけの制約を含む候補を生成する。DBには接続しない。counts.sql と併せて確認する。既存の単発履歴があれば制約の検証が失敗するため履歴を残して中止する。旧 refresh を復元する場合も単発への移行は許可しない。制約の解除は対象モードが無効で従来経路からも隔離されていることを別途確認した場合に限る。

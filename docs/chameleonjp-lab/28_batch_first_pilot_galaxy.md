# 初回カナリア・既定OFF：ギャラクシーシャークのみ

**現状：本番未反映・有効化未承認／未実施。** 次工程の担当者用。SQL読取例も本番では実行していない。パリパリは実UIからの隔離合格実績があるが、既存V1有効化を必須にした公式SQLまで固定確認できるギャラクシーシャークを先行候補とする。1モードに限定：ゲーム側 main、共通側 default、DB slug galaxy_shark。debug/星・海などの進行局面を別モードにしない。01:44 JST公開Labにカード確認。ゲーム配備元 setup/pages-base a07e2ba47dc65a60e52cf45bee0aa357d14907e7 の Actions 47667321401 成功（直配信バイト未確認）。[公式のゲーム登録SQL](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/e585f1011b134a176620a47fc17d5baab1a1cfb4/docs/chameleonjp-lab/sql/galaxy-shark-lab-activate.sql) は shared・正規URL・台帳68を条件とし、V1有効化を必須（実DBで適用済みとは限らない）。

- [Lab #120](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/120) 62710a6d はバッチ基盤・隔離SQL試験。PR checks 成功、当該マージ後Pagesは取消。
- [Lab #121](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/121) 0fd6e2b4 は旧方式キュー保全と再送間隔、マージ後配備47673627841合格。
- [Lab #125](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/125) 760df1f8／マージ668d3c0、マージ後[47677810600](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47677810600)のvalidate・配備成功。共通allowlist空、共有JSは既存V1 UUIDと旧試行経路を新V2へ移さない。v2の durable marker/readback は受付成功ではない。いずれもSQLを本番に適用済みという証明にはならない。
- 隔離Chromiumでゲームの実 ranking-client＋現在の共通JS＋実IndexedDB、匿名/名前あり開始2→共通1POST、debug0、結果から名前を付けても開始追加なし、旧開始・再読込を検証済み。ゲーム画面通し実機、X、本番送信は未実施。元のランキング/スコア証明の即時通信は残るため全通信2→1ではない。

## 担当チェック（観測不一致で止める）

1. **本人／DB担当の事前証跡**：正規Pages URLと配信版、公開カタログの active/shared/slug/単一行、旧V1の有効化履歴と締切 enabled_at を、同じ環境で照合。 existing V1 receipt、legacy_play_count、同日の専用／旧証明による二重加算有無。V1行欠落なら自動で現行回数をスナップショットし直さない。過去の集計の正本や境界が不明なら進めない。read-only.sql は定義・権限・集計の確認用。推測でトークン/名前を集めない。
2. **移行**：隔離で当該スキーマと定義ハッシュを再現。既存の V1 counted foundation と現行summary/monthly が前提。承認済みの範囲で #120 のバッチ基盤→当該ゲームに無関係な既設専用移行を巻き戻さず、承認版の #122系JST reader overlay／その後の互換readerの順を適用履歴に一致させる。以前の本番 reader を単純再適用しない。migration guard / owner / ACL / PostgREST schema反映不一致は fail closed。全 mode OFF のまま、既存 totals/player countと更新前同じ timestampでの今日、7、30日、月別差ゼロ。検証中の通常新規プレイは分離。
3. **サーバ先行 → クライアント**：別途承認後、owner専用ヘルパーで galaxy_shark 一件のみ受付を設定し、readbackで accepting・最初のJST日・他モード不変を記録する。公開URLの共通JSがまだ空の間は新規V2を出さない。次にallowlistだけ galaxy_shark/default を明示する最小のLab PR、本人マージ後に公開バイトとキャッシュ伝播を読取確認。先に再訪復帰の[ゲーム側 #17](https://github.com/chameleonjp-lab/galaxy_shark/pull/17)が公開版に入ったことを確認する。**12月8日修正：現在のゲームアダプターでは、共通許可表だけでは新規開始も旧経路に残る。ゲーム側に新規開始の所有先を固定する変更も必要（下の追記参照）。**データを送る試験は隔離だけ。iPhone 17 Pro Safariの縦・横、閉じる→再開・切断回復・別タブは隔離環境で別枠検証、未実施なら未確認。
4. **反映監視**：既存の無料ログ範囲で自然流入のみ。旧V1＋名前あり別証明は継続。共通バッチ日別の件数＝当日highwater合計、ゲーム lifetime＝legacy snapshot＋V1＋バッチ、期間＝当該経路を日時別に各1回、rankingの登録者不変。JST日は初回の発生時刻、月替わりをまたいで遅着しても元日。スロットルは増えない間のPOSTなし、429/timeoutで保全、120/分は暫定上限であり無料枠保証ではない。既存のログだけでPOST数・bytes・DB処理時間・timeoutが取れない場合は欠測扱い。受理累計増分を実参加者数と読み替えない。
5. **戻し方**：新規V2の選択だけ先に空へ戻す。受理コードとJST reader、既存V1/V2ローカルキュー・サーバ受理累計は保持し、古い開きっぱなしのJS・長時間オフラインから自然排出できるよう batch受付を残す。未知の端末保留は完了に数えない。即時遮断が必要なら ownerが別承認の上で受付だけpausedにし、disabled応答では同一V2を保留、旧RPCへ流さない。再開で同じ producer/day/累計を受理。既存端末の再試行が終わった証明なしに停止期限・削除・本番試験を設けない。部分障害でも他ゲーム、既存スコア、履歴は操作しない。

## 04:45 JST枠の追加検証：共通クライアントから隔離DBまで

ゲームの固定ランキングアダプター `a07e2ba` と、[実験場の配備コミット `e221df2`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/e221df226469074a984e0044c4345fb42320f2a0) の共通コードで、ChromiumのIndexedDB → ループバック受付 → メモリ内PostgreSQLの旧・新受付SQL → 通算集計を通した。4 SQLとCI用fixtureは同コミットとGit blob一致。順位RPCは模擬で、開始受付と通算は実SQL。実ゲームの3D全編や本番はこの試験の対象外。

- 既存履歴を7とした検証データに、旧経路1と新経路2を追加。通算10・登録者1。新経路2回は1回のPOSTにまとまり、累計2の再送では通算10のまま。名前なし、名前ありと結果時の名前登録の既存証明を保持。
- 隔離環境の受付を一時停止中に開始を1回追加。通算10のまま、旧受付への付け替えなし。受付再開後も最短の再送間隔を守り、同じ端末ID・JST日・累計で再送。通算は11に1回だけ増えた。実測待機時間ではなく、ブラウザの試験時計を進めて確認。
- 本番の有効登録、旧受付の適用、実機Safariは未照合。ゲームや本番の設定を変更せず、新規クライアントの許可表も空のまま。

## 05:00 JST枠の追加検証：ホームだけの再訪

試験で「すでにDBへ確定したが応答が届かず、その後にゲームを開始せずホームを開き直す」ことを検証。従来は最初の試合まで共通モジュールを読み込まないため、次回訪問時の再送が始まらなかった。ギャラクシー [#17](https://github.com/chameleonjp-lab/galaxy_shark/pull/17)、パリパリ [#27](https://github.com/chameleonjp-lab/paripari/pull/27) に、未送信の可能性を示す端末情報がある場合だけ共通モジュールを再起動する修正を提出した。初回のモジュール取得にも一時的な503を返し、接続回復後に新しいプレイなしで同じ累計を再送できることを固定Lab版 `e221df2` と隔離DBで確認。受理済みの通算は増えず、空のホーム・練習・再現用デバッグを通常開始として数えない。未マージの間は切替前提未達。本番へ開始は送っておらず、実機確認は残る。

## 2026-12-08 13:25 JST 追記：ゲーム側と共通側の両方が必要

- 配備済みの Galaxy Shark [#19](https://github.com/chameleonjp-lab/galaxy_shark/pull/19)／`b9a1623265a992d8a0a5f8efbddf2825d579d2b1` は未送信控えを `legacyOwned: true` で引き渡す。共通側の許可表だけを変更しても旧経路のまま。従来の隔離試験で使ったアダプターはこの版より前で、現在のアダプターを有効化できる根拠ではない。
- [ゲーム側 #21](https://github.com/chameleonjp-lab/galaxy_shark/pull/21) 固定 `ac223093434f4f5964821de5c59e6c1095b14325` は既定OFF。試行時の新規だけ別の端末キーへ保存し、共通側には `requireBatch: true` と元ID・元日時を渡す。旧記録は旧経路のまま。実IndexedDBの隔離Chromiumで、旧版タブが新方式の控えを触らず、OFF復帰でも同じ経路を使うことを確認。受理は模擬。本番・実機未確認。
- 復旧後、登録・旧受理・読取・権限・数値不変の順に読取照合。変更には別途承認が必要。隔離で現行ゲームアダプターと実SQLの通し試験を再実行する。ゲーム側をOFFで先に配備し、承認済みのサーバー受理→共通許可表→ゲーム側の新規割当の順に調整する。停止時はゲーム側の新規割当をOFFにし、すでに新方式に割り当てた控えの受理に必要な対象・読取を維持する。旧方式への付け替えやデータ消去はしない。

### 13:45 JST：ゲーム・端末・集計の一貫検査

対象はGalaxy Sharkのマージ後固定版 [`4a7f7e9d8d80`](https://github.com/chameleonjp-lab/galaxy_shark/commit/4a7f7e9d8d8015a2f80e8b849fd24ffa1375d5d9)、実験場の [`d4d736b66591`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/d4d736b66591b00c2f0463fd5e4b29ffbeed46ac)。本番コードはOFFのまま、試験用にだけ両方の許可を設定し、通信はすべて隔離してChromiumの実IndexedDBとPGliteの実受付SQLへつないだ。

- 旧1＋新2で通算3。新2は1POSTで発生時のJST日に受理。同じ送信元・日付・累計のやり直しは加算0。
- 受理を停止して新1回を追加しても通算3。端末は控えを保持し、受理再開後に同じ送信元・日付・累計を再送して通算4。旧経路の送信は最初の1回だけ。
- 停止状態から再開するケースでは、ブラウザの試験時計を進めて現行の再送待ちを越えた。実時間の計測、ランキング結果の実受付、iPhone実機、本番の構成・受理・無料枠は確認対象外。

## 2026-12-11 JST：候補を切り替える前に配備版と再送修正を再照合

ギャラクシーシャークは [#25のマージ版 `54cd2486`](https://github.com/chameleonjp-lab/galaxy_shark/commit/54cd2486740c8b1b7974806308ddb05c9f8a5ee4) を使用。[配備ジョブ](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48566930534) は成功。以下の隔離試験で使ったのは、この版のゲーム側ランキング・開始アダプターであり、公開URLへ合成試験を送ってはいない。

| プロファイル | Lab側の固定入力 | 目的 |
| --- | --- | --- |
| `original`（既定） | 既存の固定ハッシュ。従来の試験結果を再現する。 | 過去の比較用。 |
| `dec11-deployed` | [Lab main `2d3771f`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/2d3771f667c2fe9d4b95240501de18c0d4adbf8c) | マージ後のゲームアダプターと、候補を足す前のLabソースの組み合わせ。 |
| `dec11-retry-candidates` | 上記に #179 `40a56eb5`、#180 `49a175c1`、#181 `28ba7f3a` の変更を合わせた検証用コピーのみ | 新旧の再送・無応答対応をまとめた影響確認。本番配備ではない。 |

[再実行スクリプト](staged/galaxy-start-batch/verify-replay.mjs)は、指定されたプロファイルと9入力のSHA-256が合わなければDBの初期化・ブラウザ起動前に停止する。候補用コピーでは `play-start.js` を #180 の固定版から、`play-start-batch.mjs` を #179と#181の固定版の3方向マージで取得（共通祖先は上記Labの固定版）。他の入力、SQLは上記Lab固定版のまま。ゲーム側の `ranking-client.js` は配備対象コミットのファイル。Node 24・Playwright Chromium・PGliteを既存の隔離テストと同じように用意し、必要なら依存の絶対パスを `PLAYWRIGHT_MODULE`、`PGLITE_MODULE`、`CHROMIUM_PATH` で渡す。

```sh
REPLAY_PROFILE=dec11-deployed CASE=same-day EXPOSE=1 node verify-replay.mjs LAB_COPY GALAXY_RANKING_CLIENT_JS
REPLAY_PROFILE=dec11-retry-candidates CASE=late-day EXPOSE=0 node verify-replay.mjs CANDIDATE_LAB_COPY GALAXY_RANKING_CLIENT_JS
REPLAY_PROFILE=dec11-retry-candidates CASE=late-month EXPOSE=1 node verify-replay.mjs CANDIDATE_LAB_COPY GALAXY_RANKING_CLIENT_JS
```

- 隔離Chromium・PGliteで各組み合わせを確認。通算は旧1＋新2＝3。新2件は初回1 POST、応答喪失後に同じ累計2を再送しても通算は3。日付をまたぐ例では新方式2件は元のJST日・月、旧方式1件は受付日に計上した。名前付き結果の受付は模擬で、旧リトライを含めても結果1件・登録者1人。
- 503の `Retry-After: 90` がブラウザから読める場合、候補版の固定サンプルでは仮想時刻で92.499秒は再送なし、92.500秒で再送。ヘッダーが読めない対照は59.999秒なし、60.000秒で再送。一切の本番通信なし。実時間計測や無料枠内での運用を示す値ではない。
- 現物のブラウザ公開配信バイト、ランキング本番受付、iPhone実機は未確認。ゲーム画面自体の隔離確認は #25 の別検査で、この試験はアダプター→実受付SQL→集計読取を対象とする。この変更は有効化や切替の承認を意味しない。

## 共通受け渡しの復帰修正版を固定して再照合

[実験場 #184 の `02b67966`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/02b67966c47fe2665da5619fb1209c42b9439504) を単独で共通スクリプトに使う `REPLAY_PROFILE=dec11-resume-candidate` を追加した（その他のファイルは配備版比較と同じ固定値、#179〜#181との組み合わせではない）。既存と同じコマンドにこの環境変数を付け、`CASE=same-day`、`CASE=late-day`、`CASE=late-month` で各1回実行した。

- 隔離Chromium・PGliteの3条件すべてで旧1＋新2＝通算3、受理後に返答を落としてからの再送は同一累計2で加算0。模擬ランキングは1人・1件（12,345点）。隔離外への通信は0件。
- 日・月またぎでは、新経路の2回を元のJST日に保持し、旧経路1回は受理日に集計した。名前付き結果は通信を再送しても一件で、実ランキングRPCは模擬。
- 90秒の再送待ちを下回らないことを試験時計で観測。カナリア側はブラウザを閉じて開き直すケースであり、BFCacheそのものは別の [#184のCI](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48669741782) 参照。公開配備、受理設定、本番Supabase、iPhone実機は変更・検証していない。

### 配備ファイルの開始ボタンから隔離DBまで

[配備ジョブ](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48566930534)の `github-pages` ZIP（artifact 16415586407、SHA-256 `bd5ff207263d346cb2af846c72cc6f97d0f718f6a892dca968cc387fad412e6a`）を照合し、展開フォルダを第3引数、その中の `ranking-client.js` を第2引数に指定。`REPLAY_PROFILE=dec11-resume-candidate CASE=same-day node docs/chameleonjp-lab/staged/galaxy-start-batch/verify-replay.mjs LAB_ROOT PAGES_ROOT/ranking-client.js PAGES_ROOT`。同様に `late-day` と `late-month`。主要配布ファイルのハッシュが違えば停止する。第3引数を省くと従来のアダプター単体比較。

- 隔離 Chromium 402×700。タイトル表示だけでは0。旧方式タブと試行タブそれぞれで実際の「ゲーム開始」を押し、HUDが出るまで待った。名前付き開始と結果登録はアダプターを直接呼ぶ模擬試験。試験タブ内だけ切替ONを模擬し、既定のOFFや配備ファイルは変更していない。
- 3条件とも、実UIからの旧1・新1と模擬の名前付き新1で通算3。新経路の受理後に応答を失っても、閉じて開き直した再送で増えない。試験DBで日付を照合し、本番への通信なし。名前付きゲームの終局操作、WebKitとiPhone実機、本番受付は今回未確認。

### 4修正を組み合わせた、配備版の結果画面からの確認

`REPLAY_PROFILE=dec11-combined` の固定入力は基準 `2d3771f667c2fe9d4b95240501de18c0d4adbf8c` と以下の組み合わせ。リポジトリへのマージや配信はせず、一時フォルダでファイルを3方向比較して合成した。

| ファイル | 基準との差分を適用する順番 |
| --- | --- |
| `play-start.js` | [#180 `49a175c1`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/49a175c1c411d9144a33e366cc29a6bc565600d8) → [#184 `02b67966`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/02b67966c47fe2665da5619fb1209c42b9439504) |
| `play-start-batch.mjs` | [#179 `40a56eb5`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/40a56eb5f0e2182790bafc4c40989256d0c3fa1a) → [#181 `28ba7f3a`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/28ba7f3a037a02c71c8705b08cc8a7898d1b8fa7) |

上記の2ファイルは、各段階で `git merge-file -p CURRENT BASE NEXT` を行い、終了成功を確認して出力を次のCURRENTにする。BASEはすべて固定基準の同じパス。その他のSQL・付帯ファイルは前のプロファイルと同じ固定版。前節と同じコマンドで環境変数を `REPLAY_PROFILE=dec11-combined RESULT_UI=1` に変更して、同日・日またぎ・月またぎを検証した。

- 実UIで匿名開始は1件。通常ゲームのクリア画面だけをメソッドで出し、名前入力と記録の再送ボタンを操作。模擬ランク受理後の応答を落としても元のランキング用IDで1件。名前登録・記録再送・「銀河エンドレス遊泳」では開始が増えず、「もう一度遊ぶ」で新しい開始1件だけ追加。開始集計とランキングのIDは別で、同一IDと仮定せずそれぞれの控えを照合した。
- Chromium・隔離PGliteの3条件すべて旧1＋新2＝3、受理後の切断・再送で加算0。固定乱数0.5では90秒指定に2.5秒だけ分散時間を加え、境界の直前は送らず境界以降に同一累計を再送した。正規のボス戦を通したクリアではなく、ランキングRPC、カナリアの有効化も試験内の模擬。本番接続・本番配備・iPhone実機はいずれも未実施。

## 2026-12-12 04:08 JST：最新2版のアダプター・受理・集計の再照合

再実行プロファイル `dec12-pilot-main` はゲーム配備ブランチのマージ版 [`b74d3aa27`](https://github.com/chameleonjp-lab/galaxy_shark/commit/b74d3aa27ecebb5d46a363f2fe1c4af5836152d2) の `ranking-client.js` と、実験場main [`7662c2160`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/7662c2160c361d5534904816e678a9f2e3497e43) の共通JSとSQLを固定する。GitHub取得時のblob一致に加え、実行前にアダプター、JS、試験fixture、4 SQLの9ファイルのSHA-256を照合する。試験内のファイル以外で切替フラグを変更しない。試験時の受理先はルートで隔離し、PostgreSQL互換のメモリDBだけで集計した。

| 再送時点 | Retry-Afterを取得できる/できない | 通算 | 受理後に応答が失われた場合 |
| --- | --- | --- | --- |
| 同日 | 2条件 | 旧1＋新2＝3 | 再訪時も同じ累計2。増分0 |
| JSTの日またぎ | 2条件 | 旧1＋新2＝3 | 元のJST日の記録。増分0 |
| JSTの月またぎ | 2条件 | 旧1＋新2＝3 | 元のJST日の記録。増分0 |

6条件とも登録者1、ランキング結果1で、想定外の通信0。90秒の指定を読み取れた場合は固定乱数のばらつき2.5秒を含め92.500秒で再送し、読めない場合は60.000秒。前の1msでは送らないことを試験時計で確認。このプロファイルはアダプターだけを起動するため、ゲーム実画面を対象とした旧プロファイルは上書きしない。

再現: `REPLAY_PROFILE=dec12-pilot-main CASE=late-month EXPOSE=1 node verify-replay.mjs LAB_ROOT GALAXY_RANKING_CLIENT_JS`。 `CASE` は `same-day` / `late-day` / `late-month`、`EXPOSE=0` がヘッダー不可。PR差分の再検証では、両経路が独立していることを確かめるため、日またぎ・ヘッダー不可と月またぎ・ヘッダー取得可に `REPLAY_ORDER=batch-first` を追加。新の2件を先に受け付けて旧1件が後着した場合も通算3。再試行での増分は0。既定は `legacy-first`。本番版のJSハッシュ照合、実機iPhone、実際のDB構成と切替承認は依然として別ゲートで、本番に問い合わせない。


### 2タブの同一開始IDと、受理前に両経路が止まる場合

同じ固定版で `REPLAY_PROFILE=dec12-pilot-main OWNERSHIP=race node verify-replay.mjs LAB_ROOT GALAXY_RANKING_CLIENT_JS`。 `OWNERSHIP` は `race`、`legacy-first`、`batch-first`。同じ開始IDを2タブから異なる方式に引き渡し、別IDは勝たなかった方式に引き渡す。両方式を実際に送信処理まで通し、検証用受理先が503を返した時点の集計が0であることを確認する。両タブを閉じ、再訪してから模擬通信を復帰させる。

3条件とも同一IDの受け渡しは片方だけ成功、再訪後の旧経路受付1件、新経路の累計1で通算2。旧方式が先に成功する条件と新方式が先に成功する条件の両方で、別IDは取りこぼさない。公開サイト、実ゲーム画面、iPhone実機、本番DB、新方式の有効化は対象外。先の応答喪失試験は受理後の確認で、本節は受理前の失敗を区別する。

# 開始回数のまとめ送信：公開工程の確認と再開時の確認順

2026-12-10 13:35 JST 更新。GitHub上の固定コミットとActionsジョブを照合。実装・隔離検証の経緯は [既存の台帳](25_start_batch_rollout_proof.md) を参照。ここでは「検査」「Pages公開処理」「Supabaseでの実受理」を区別する。この表は差分確認であり、実験場の全作品・全モードの完全な照合ではない。

| 対象 | 確認した固定版 | 証拠 | 状態 |
| --- | --- | --- | --- |
| [goriragouu #25](https://github.com/chameleonjp-lab/goriragouu/pull/25) | `3c5e9a5e5d86` マージ済み | [failure](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48362983696)、[success](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48362983758) | 検査合格／専用公開は旧方式の設定を検知して停止。同じコミットの [標準Pages公開](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48362981438) は成功し、配布物に `src/play-start-recovery.js` 等を確認。設定未変更。 |
| [sainome #97](https://github.com/chameleonjp-lab/sainome/pull/97) | `292b9087511e` マージ済み | [success](https://github.com/chameleonjp-lab/sainome/actions/runs/48363116173)、[failure](https://github.com/chameleonjp-lab/sainome/actions/runs/48363116076) | 検査合格／専用の公開処理は失敗。別系統の [標準Pages公開処理](https://github.com/chameleonjp-lab/sainome/actions/runs/48363114407) は同じコミットで成功。ただし標準版はJekyllで作られ、配布ファイル一覧に `release.json` がない。専用版では `release.json` と82件の読み込みURLのバージョンを検証済み。標準版の成功を専用版の公開成功とは扱わない。実行時は専用の配布物が見えず、後から [同じ配布物](https://github.com/chameleonjp-lab/sainome/actions/runs/48363116076/artifacts/16313077654) の存在を確認。公開は再実行していない。 |
| [chameleol #63](https://github.com/chameleonjp-lab/chameleol/pull/63) | `96449baa92b9` マージ済み | [success](https://github.com/chameleonjp-lab/chameleol/actions/runs/48137160797) | 検査合格／公開未反映。[現在の公開版の版情報](https://chameleonjp-lab.github.io/chameleol/release.json) は `f7ef931b14f7`（`0.1.0-2aafeff3c9`）。公開用 `gh-pages` も同じ値で、配布一覧に `guest-start-drain.mjs` はない。公開版はマージ版より13コミット前。通常・タイムアタックの本番受理は未確認。 |
| [ikagetto #23](https://github.com/chameleonjp-lab/ikagetto/pull/23) | `04d2eb34330d` マージ済み | [success](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48363220567) | 検査合格／専用公開スキップ。同じコミットの [標準Pages公開](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48363218529) は成功し、配布物に `src/ranking/receipt-batch.js` を確認。釣り・捌き・料理の実機・本番受理は未確認。 |
| [junglegym_onigokko #19](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/19) | `3fb7e903052b` マージ済み | [success](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48363184420) | 検査合格／専用公開スキップ。同じコミットの [標準Pages公開](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48363182306) は成功し、配布物に `assets/js/start-receipt-outbox.js` を確認。通常・ハード・鬼ハードの本番受理は未確認。 |
| [hanabin #78](https://github.com/chameleonjp-lab/hanabin/pull/78) | `417985703cb9` マージ済み | [success](https://github.com/chameleonjp-lab/hanabin/actions/runs/48366154945)、[success](https://github.com/chameleonjp-lab/hanabin/actions/runs/48366155124) | Chromium/WebKitとNodeの検査合格。後続の [Pages公開](https://github.com/chameleonjp-lab/hanabin/actions/runs/48369524750) と [公開ページ動作検査](https://github.com/chameleonjp-lab/hanabin/actions/runs/48369685352) も同じコミットで成功。本番Supabase受理は未確認。 |
| [takkeu #41](https://github.com/chameleonjp-lab/takkeu/pull/41) | `0f864db91c4c` PR HEAD | [failure](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253737595)、[cancelled](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253737582) | 未マージ。保存した本番チェックに失敗し、WebKit操作検査は取消。Supabaseの復旧連絡までは本番チェックを再実行しない。 |
| [sabasaba #73](https://github.com/chameleonjp-lab/sabasaba/pull/73) | `db1ccfb96f26` マージ済み | [success](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48363126583) | 検査・公開ジョブ成功。通常・エンドレスの本番受理は未確認。 |
| [mojisu_mahou #16](https://github.com/chameleonjp-lab/mojisu_mahou/pull/16) | `ba539f273012` マージ済み | [success](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48363106587) | ルール・Chromium・WebKit・公開ジョブ成功。本番受理は未確認。 |
| [inubo #53](https://github.com/chameleonjp-lab/inubo/pull/53) | `ac9a06bde71e` マージ済み | [success](https://github.com/chameleonjp-lab/inubo/actions/runs/48363172513) | ブラウザ4分割・ビルド・公開ジョブ成功。本番受理は未確認。 |
| [実験場 #168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) | `12edea942ae1` マージ済み | [検査・配備](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48364310317) | validate・deploy成功。本番受理の証拠ではない。 |

### サイノメ：専用配布物の識別情報

[Actions の配布物一覧](https://api.github.com/repos/chameleonjp-lab/sainome/actions/runs/48363116076/artifacts) で、マージ版 `292b9087511e73a29c2593f13a116e414c537630` の成果物 `sainome-pages-48363116076-1`（ID `16313077654`、303,972 バイト）を確認した。GitHub 記録のアーカイブダイジェストは `sha256:0d0d0b92bde87185253bb136cb55b45741923676fcd66c7fa56e37e7362eb545`、有効期限は 2026-12-11 02:41:14 JST。これは公開の証拠ではない。専用ワークフローは同じジョブ内で一意名のアップロードと取得を続けて実行し、後から期待した名前が一覧に現れた。重複名だった過去事例とは区別し、取得時に見つからなかった原因は未確定とする。

## カメレオる：開始回数のみの隔離候補

公開元コミット `f7ef931b14f7` のソースに、[PR #61](https://github.com/chameleonjp-lab/chameleol/pull/61)・[#62](https://github.com/chameleonjp-lab/chameleol/pull/62)・[#63](https://github.com/chameleonjp-lab/chameleol/pull/63) の変更23ファイルをマージ版 `96449baa92b9` から重ね、各Git blob IDを照合した。[X共有画像 #60](https://github.com/chameleonjp-lab/chameleol/pull/60) の4ファイルは変更していない。タイムアタック結果画面の blob は公開元コミットと同じ `15f2f69966d1`。

- 検証用ビルド `0.1.0-88839daf25` は153ファイル、新しい再送ファイルあり、ランキング接続先なし。既存のビルド処理は、作業用の別コピーで削除を行わず出力先が存在した場合は中断するようにして実行。既存の公開物には手を加えていない。
- 外部通信を遮断したChromiumで、その検証用配布物を直接開いて通常・タイムアタックの開始を確認。ソース側では保存と別タブの2件、タイムアタックの全20棟、タッチとマウスの操作、横画面・中断の計6件が合格。ランキングは模擬応答。別の正規DBを使うオンライン試験とiPhone実機はこの構成で未確認。
- まとめ送信の既定設定はOFF。隔離DBへ接続する専用試験のみONにし、3件を重複なく受理、対象日より古い1件を保存。通常・タイムアタックの日付、60秒待機と再読み込みを確認。本番へは接続・公開・切替を行っていない。

**公開が進まない理由の切り分け。** 現在の `main` の [CI設定](https://github.com/chameleonjp-lab/chameleol/blob/96449baa92b940783df63dee32df687ced3a6959/.github/workflows/ci.yml) にはテスト・レビュー用ビルドのアップロードのみがあり、GitHub Pagesへの配備はない。最新CIの [成果物](https://github.com/chameleonjp-lab/chameleol/actions/runs/48137160797/artifacts/16201799069) は単独動作用ビルドで、Pages向けの公開証拠ではない。`gh-pages` の先頭 `eb57e33eca485647b09b0d06d4811b2cefd73fff` はリリース元として `f7ef931b14f7` を明記。現在の `main` 全体には停止中のX共有画像更新も含まれるため、丸ごとの公開はしない。開始集計だけを重ねた隔離候補で公開対象を確認する。

## イロナラベ：匿名専用受付から共通受付へ切り替える際の差

[ゲーム #41](https://github.com/chameleonjp-lab/ironarabe/pull/41) のマージ版では、匿名開始時に共通開始と匿名専用の両方を呼ぶ。新旧集計SQL4本はGit blobを照合し、接続先を持たないメモリ内PostgreSQLで通算と期間集計を確認した。端末からの匿名専用受付は、専用テーブルに有効な記録が届いた状態を試験用の行で模した。

| 順番 | 通算 | 期間 |
| --- | ---: | ---: |
| 切替前の匿名専用1件 | 1 | 1 |
| 共通受付へ登録直後 | 1 | 1 |
| 新しい1開始で専用受付だけ成功 | 1 | 1 |
| その1開始の共通控えも受理 | 2 | 2 |
| 同じ共通控えを再送 | 2 | 2 |

このSQLの組合せは、切替後に両記録を二重加算するのではなく、専用受付だけが成功して共通控えが失われると取りこぼす。切替前に一意な加算元と控えの保全を照合する。異なるUUIDの過去記録は日付や件数だけで同一開始とみなさない。本番の設定・受理状況は未確認、切替は保留。

[ゲームPR #42](https://github.com/chameleonjp-lab/ironarabe/pull/42) の `98772c53ecab` では、新規匿名だけ両経路で同じUUIDを使う。隔離Chromiumで、専用受付だけ一時エラーのまま共通受付が先に完了し、専用再送も同じIDになることを確認。単体8件合格。両経路を残し、過去の行、受理方式、集計SQL、名前付き開始は変更しない。このPRは将来の照合の準備であり、片経路のみの受理を自動補正したり過去を推測で結び付けたりはしない。

[イロアテ #19](https://github.com/chameleonjp-lab/iroate/pull/19) の `c6586bcb8872` でも同一UUIDにそろえ、単体8件と隔離Chromiumで片経路ずつ復帰する再送を確認。いずれもゲームの集計先・名前付き開始・過去の記録を維持したまま。

共通UUIDで直接照合できるのは、**開始IDを保持する窓口同士**に限る。累計受付は端末・ゲーム・日付の受理済み累計を保存し、個々の開始IDを持たない。したがって、この変更だけで専用受付と累計を安全に足せるわけではない。今後の切替では、開始時にその開始を数える方式を1つ固定し、古い端末の控えは元の経路で受け取る設計を、隔離環境で確認してから提案する。切替はまだ行わない。

## 共通部品：切替と停止を模したブラウザ検証

実験場 `7c3d05b96887` 時点の共通部品を使用。Chromiumの別タブで同じ端末の保存領域を使い、送信先はすべて模擬応答に置き換え、本番への送信を遮断。切替後を模すページにだけ試験用モードを追加した。

| 試験 | 確認した送信 |
| --- | --- |
| 23:59 JSTに旧方式でオフライン開始・閉じる。翌日、切替後のページで開き直して新規開始 | 旧1件は元のUUIDで旧窓口に1送信。新規1件は翌日分の累計1として新窓口に1送信。 |
| 23:59 JSTに新方式でオフライン開始。送信待ちの保存を確認して閉じる。翌日、新規の新方式振り分けを止めたページで開き直す | 保留1件は元のJST日付の累計1として新窓口へ1送信。旧窓口への転送は0件。 |

停止時も、すでに新方式を選んだ保留分を排出できるまで新窓口を維持する。旧窓口のリクエストには日付を付けないため、旧方式で実際に集計される日付はこの試験の対象外。実ゲームの新旧の同時使用、本番受理、iPhone実機は未確認。

## Fight Flight：専用受付（通常・かんたん）

共通受付への登録対象から除外され、匿名は既存の専用開始窓口、名前付きは開始IDと結果を結ぶスコア登録用の窓口を使う。専用まとめ送信候補は公開側の入口では未使用。

[ゲームPR #42](https://github.com/chameleonjp-lab/faitofuraito/pull/42) の `cc15db0dec97645f50aed208f0c6a8e0771afc2c` は回帰テストだけを変更。通常・かんたんの両方で旧方式の保留分は元のUUID・旧専用窓口、新規分は別UUID・専用まとめ送信へ渡すことを確認。新規のまとめ送信を止めたときは、保存済み分の送信だけを許し、JST日付を保持する。標準テスト入口で関連12件を隔離実行。名前付きの開始→完了→スコア登録も両モードで模擬応答により別途確認した。本番試験、公開、新方式の有効化はしていない。

## パリパリ：切替前の名前付き開始と遅着する控え

[ゲームPR #30](https://github.com/chameleonjp-lab/paripari/pull/30) の公開用ブランチのマージ版 `28588a235d6d` を確認。通常の実開始に共通控えを1件作り、名前ありでは別に順位登録用の開始を行う。練習は共通控えを作らない。公開用ブランチと別の `main` を混同しない。

隔離PostgreSQLで、`lab-counted-starts-v1.sql`、`20261128_lab_monthly_game_plays_v1.sql`、`20261130_lab_play_summary_v1.sql`、`lab-play-start-batch-v1.sql` を適用。切替前に名前付きで受理された1件は、試験用テーブルで模した。共通控えは旧V1の実関数に別UUIDで渡した。

| 操作 | 通算 | 検証期間 |
| --- | ---: | ---: |
| 旧V1登録前に名前付き開始1件を受理 | 1 | 1 |
| 旧V1へ初めて登録し、通算を引き継ぎ | 1 | 1 |
| 同一開始の共通V1控えが切替後に到着 | 2 | 2 |
| 同じ共通UUIDを再送 | 2 | 2 |

通常の再送重複ではなく、2種類の受付の境界で発生する。古い全件を捨てると匿名の有効記録が失われるため、元日時だけで一律拒否しない。開始時に名前付きと共通の新規IDの対応を固定し、すでに集計に含まれた開始だけを識別できるかを先に検証する。既存の別ID・時刻だけから同一開始を推測しない。上記SQL構成の結果であり、本番設定・JST受理の別窓口・iPhone実機は未確認。パリパリの切替は保留。

## ギャラクシーシャーク：旧V1への新規登録と、その後のまとめ送信開始は別

パリパリの上記試験は `enable_lab_counted_starts_v1` を初めて実行し、名前付きの旧通算をスナップショットした境界のもの。すでに旧V1へ登録済みのゲームで `set_lab_play_batch_v1` を実行する場合、関数定義には旧通算を再スナップショットする処理がない。旧V1登録済みのギャラクシーシャークは引き続き先行候補とし、初回登録の再現結果だけでは除外しない。ゲーム個別の本番V1登録・読取定義は復旧後に照合し、未登録なら自動登録しない。

旧V1リクエストはUUIDとスラッグを送り、日付はサーバー受信時刻で決まる。端末が元日時を保持できても、旧V1から期間集計に入った分が元のJST日になる保証はない。JST対応受付を使う条件を別に確認し、通算結果と期間の日付を区別する。隔離PostgreSQLで2系統を同じ4本のSQLで比較した。初回登録のパリパリは前節のとおり1開始が2回。旧V1登録済みを模したギャラクシーシャークでは、既存1→登録後の名前付き開始だけでは1→まとめ受付を有効化しても1→その開始の旧V1控えが着いて2→新規まとめ送信1件で3。旧・新の同じ控えを再送しても増えず、通算と検証期間の値は一致した。順位RPCは試験データで代用。この比較では元日付の再現と公開版・本番受付を確認していない。

### 日別の隔離比較

ギャラクシーシャークの旧V1登録済みを模した環境で、12月10日 JST に旧V1で1開始を受理し、別の開始を新方式で12月9日分として遅延送信した。新方式の受付開始日は試験用に12月9日。期間集計は、旧V1だけでは12月9日／10日が0／1、新方式の受理後は1／1、同じ累計を再送しても1／1。通算は2。旧V1は受信日、新方式は開始日のJSTを使い、旧履歴の後付け補正はしない。実DBの経路・日付設定は未照合。

## サバサバ：名前付き開始を実戦開始へ（通常・エンドレス）

名前付きの旧コードは出撃・再戦のカウントダウン前にランキング用セッションを作る。専用の期間集計・全体集計は開始セッションを数えるため、戦闘に入らなかった出撃を拾う条件があった。[ゲームPR #74](https://github.com/chameleonjp-lab/sabasaba/pull/74) の `704994687d2b15ee9feda026134862768cfa9328` は名前とモードを先に保持し、準備完了・カウントダウン終了・選択モードのプレイ状態がそろった後、1回だけセッションを開始する。名前付き証明・結果照合方式・匿名専用まとめ送信の既定OFFには変更なし。

差分のコールバックを隔離した8件で、離脱、再戦、一時停止からの復帰、別モードの古い状態、受付応答待ちでの結果送信、再戦後の古い応答無視、匿名側の専用経路を確認。GitHubの [Chromium／WebKit](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48433957344) と [ビルド](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48433957352) は合格。PRは未マージ。本番DBでの開始・結果受理とiPhone実機は未確認。

### サバサバ：別タブで後から保存された匿名開始

[ゲームPR #75](https://github.com/chameleonjp-lab/sabasaba/pull/75) の `b8a0b5ef75b5743964cd42bce4c93fb97cd4b961`。停止版を開いた時点ではDBなし、後から旧設定のタブが保存、LocalStorageの控えと目印を拒否する設定で比較。旧版は通信復帰後も0件、修正版は通常を12月9日JST、エンドレスを12月10日JSTに各1件だけ模擬受付へ送った。同時の復帰通知・再通知でも重複なし。空ホームで定期処理・送信なし。標準テストは探索中の通知の集約と終了時の解除を確認。[Chromium／WebKit](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48457877933)、[型・契約テスト・ビルド](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48457878042) は成功。PRの配備は対象外。本番DB・iPhone実機未検証、既定OFFと名前付き経路は変更なし。

## サイノメ：専用公開経路の梱包と配備を分離

[ゲームPR #98](https://github.com/chameleonjp-lab/sainome/pull/98) は未マージ。最終差分 `d01185eadb6d529c76e6782fbac01d816c533ce6` を読み戻し、公開設定と梱包スクリプトの2ファイルのみを確認した。公開用ファイルの生成・確認・アップロードを専用ジョブにまとめ、配備側はアップロード側が返した正確な名前を使う。既存の出力ディレクトリは消さず、失敗として停止する。既存ディレクトリに置いた検証ファイルが残ることを隔離環境で確認した。

同コミットの [通常CI](https://github.com/chameleonjp-lab/sainome/actions/runs/48438358931) と [公開ワークフローのPR検証](https://github.com/chameleonjp-lab/sainome/actions/runs/48438358770) は成功。後者の test・package が成功し、成果物 `sainome-pages-48438358770-1`（304,052 bytes）が生成された。deploy は意図どおり対象外。この結果は過去の失敗の原因を確定せず、専用経路での本番反映も証明しない。本番公開後は同コミットの配備ジョブと公開される `release.json`、対応する配信ファイルを別々に確認する。SupabaseとiPhone実機には未接続。

## ハナビン：先行保全は公開済み、切替の前提を隔離検証

[ゲームPR #78](https://github.com/chameleonjp-lab/hanabin/pull/78) の公開版 `417985703cb962b0a97e03c2ec1d306748c6c0e0` を確認。先行保全の既定はOFF。現行はカウントダウンを終えてプレイに移ったときに共通開始を送り、名前付きのみ別の `start_game_play_v1` で順位登録用の開始を記録する。

上記ギャラクシーシャーク・パリパリと同じ共通SQL 4本を隔離PostgreSQLで実行し、ゲーム識別子を `hanabin` にして2件を比較した。名前付き開始は試験テーブルで代用した。旧V1登録済みを模した場合、まとめ受付切替では既存合計1を再取得せず、遅れて来た旧控え1件と新方式1件で通算・期間は3。同じ控え・累計の再送で加算なし。一方、初めて旧V1へ登録する場合、切替前に数えた名前付き1件の共通控えが切替後に届くと通算・期間とも1→2となった。同一ID再送とは別の問題で、本番発生の確認ではない。

**照合に使うID。** [ゲーム側の開始処理](https://github.com/chameleonjp-lab/hanabin/blob/417985703cb962b0a97e03c2ec1d306748c6c0e0/src/game/controller.js#L1107-L1120) は現行の共通開始に順位登録の `startId` を渡していない。[順位登録SQL](sql/20260829065129_ranking_start_idempotency_v1.sql) ではクライアントの `start_id` とサーバー発行の `play_id` は別。以後の名前付き開始に共通IDを渡す設計なら、照合候補はクライアント側 `start_id`。ただし [旧共通受付](sql/lab-counted-starts-v1.sql) は `lab_counted_starts_v1` 内だけで重複を判定するため、クライアントのIDを揃えるだけでは過去の集計との二重計上は防げない。従来の別IDの控えは時刻で推定・廃棄しない。

現在の本番V1登録と通算・日別表示の参照先が復旧後の確認事項。未登録なら先行保全やまとめ送信を有効にせず、名前付きと共通の控えを切替時にどう識別するか決める。同じ時間帯というだけで一律に控えを捨てない。iPhone実機・実際の順位RPC・本番受付は未検証。

## イヌボ：新規の振り分け停止とDB受付停止は別

[ゲームPR #54](https://github.com/chameleonjp-lab/inubo/pull/54) は、まとめ経路への新規振り分けと、保存済みの未送信分の再送を分離する。本番の既定は両方OFF。受理と集計の参照先を確認して展開する場合は両方ONとし、通常の一時停止では新規振り分けだけOFFにする。旧画面を開いたままのタブには古い設定が残るため、短時間の無送信を「全端末で送信完了」と判定しない。

最終差分 `9dd8f3e70c0aea4fc9e5f02702da5d9e9c79f1e4` の [CI](https://github.com/chameleonjp-lab/inubo/actions/runs/48445732684) は、4分割のブラウザ・単体／ビルド・フリースタイルの全ジョブが成功。1組目の追加検査も成功し、旧画面の保存から新規振り分けOFFの画面へ移ると、保存済み1件は元のJST日でまとめ経路、新規1件は旧経路に渡ることを確認した。ブラウザの通信先は隔離された模擬応答のみ。PR未マージ。

[受付SQL](sql/inubo-guest-start-batch-v1.sql) を照合。DB側を緊急停止した場合、完全に受理済みの同じ控えは `accepted` を返すが、新しい未受理分を含めば `disabled` と60秒後の再試行を返す。保留分を送り切りたい通常停止でDB受付を止めない。既存SQLは再開しても元の最初の受付日を保持する。旧タブ・停止後の画面・DB受付の停止を重ねた検証は別途行い、過去の模擬応答をその実行結果と混同しない。

**受付停止・再開の隔離結果。** 照合済みSQL `7de585017e53ed5e4719075bfcc0a8fbc33a3637`、名前付き・旧受付の検証用定義、現行のクライアント待ち行列を使用。応答紛失を模した受理済み控えの再送は受付停止中でも通算＋0、停止中の未受理記録は60秒の再送間隔を守って保持、再開後は同じ控えで12月9日JSTに＋1、総数2。受付開始日は12月9日のまま。試験内の保管はIndexedDBの模擬環境で、別試験のChromium結果と合わせても、本番で旧タブと新規停止版が長期混在する場合の送信完了を保証しない。

## 尊厳を賭けようか3 オンライン：対戦サーバーの部屋単位の送信

[公開フロントのソース](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/tree/f1759f607ac3efd8636ba758ec162e5661eb1cef) のWorkerでは、実際の対戦開始で両席に開始イベントを作り、部屋の永続ストレージへ保存する。待機と再接続では増やさない。一括送信は、専用の書き込み設定かつ `RANKING_START_BATCH=true` の場合のみ。60秒を基準に部屋単位で送り、SQLの受付上限は12件／12,288バイト。結果は個別送信し、開始が未受理なら待たせる。この方式は共通のブラウザ累計とは別。別の部屋をまたいではまとめない。

2席の開始が一緒に届く単一試合なら、開始のPOSTは2→1。両席の結果POSTが各1件成功する例では、開始＋結果の合計は4→3。健全性確認・再試行を含まない経路上の試算であり、本番予測ではない。[最新CI](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/48363098196) と [GitHub Pages](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/48363098127) は成功。Workerの本番設定と実受理は別であり確認していない。共通クライアントを重ねて送信しない。

## お年玉チンチロ・サンタ・エレベータージャンプ：マージ版の公開

| ゲーム | マージ版 | 同じ版の公開 |
| --- | --- | --- |
| お年玉チンチロ [#16](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/16) | `ce1ab1297fd5474f2e49074eb0d3b4fd5f477d9e` | [build・deploy](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48362811261) 成功 |
| 派遣のサンタクロース [#42](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/42) | `5362e74d46752a20b555af1bc173552d9d4a93e1` | [Chromium・WebKit・publish](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/48363209902) 成功 |
| エレベータージャンプ [#37](https://github.com/chameleonjp-lab/elevator_jump/pull/37) | `2526e6a5c9076b5c6f923259fd0210b6d2f56cb0` | [検査・deploy・公開後の練習モード起動](https://github.com/chameleonjp-lab/elevator_jump/actions/runs/48363152485) 成功 |

チンチロの実験場 [#166](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/166) は `76e845e9a015cd59e84c5bd07d2f8a997598dc83` でマージ済み。直後の [実験場CI](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48362749811) は取消。後続の成功版 `12edea942ae1` はこのコミットを含み、現行 `7c3d05b96887` にもマージ時と同じ `chinchiro-start-batch-v1.sql` の blob `b4b118f0aefe585f9416d6c994e109454b7c3805` がある。ファイルの存在とPagesの配備は、SupabaseのSQL適用・実受理の証拠ではない。どのゲームも本番の受付設定とiPhone実機は別途確認する。

## リキッドリバーシ：公開後の端末保全の確認範囲

[ゲームPR #38](https://github.com/chameleonjp-lab/liquid_reversi/pull/38) は `3d943a3ed5abebc0f9870d7d7b53bbf72c5f35a1` でマージ。固定版の [ビルド・公開・公開後検査](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48363197696) は成功。対戦サーバーの検査はこの実行では対象外。CPU・端末内2人対戦の新規まとめ振り分けは既定OFF、オンラインは既存の単体記録経路。#38の隔離試験は、別タブ保存・通信復帰・履歴復帰イベントの検証であり、iPhone実機や本番受理の証明ではない。

手がかりとなるLocalStorageの記録が保存できず、IndexedDBにだけ未送信分があるとき、探索処理は `indexedDB.databases()` を利用する。このAPIがない環境では探索せず既存記録を残す。APIなしの条件での再開と、空ホームで新規DB・通信を作らないことを合わせて検証する。実際のiPhoneでこのAPIが使えないという意味ではない。

**一覧APIの代替探索（初版の証拠）。** [リキッドリバーシ #40](https://github.com/chameleonjp-lab/liquid_reversi/pull/40) の `2e981022b43bce0d9d38bbca2b15e7718b84d45f` で、一覧がない／拒否される場合だけ既知のDB名を確認し、未作成なら作成を中止する。隔離Chromiumで両ケースとも元JST日の1件を再送、空ホームのDB作成・通信なし。標準テストで探索失敗やブロックも確認。[初版CI](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48454112993) は成功、PR上の公開は対象外。iPhone実機・本番DBは未確認。

**#40の現行版。** `4d8b0b18b188cd564c3e5f5bdab6f41189d00238` で、リキッド／カフェオレ／抹茶ラテのCPU戦と端末内2人対戦を隔離Chromiumで確認。各組合せで開始とやり直し各1件、計12件。ホーム滞在・失敗した開始・オンライン側のローカル経路では0件。[現行版CI](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48463579895) はビルドと対戦サーバー試験が成功、公開は対象外。iPhone実機・本番受理は未確認。

### ツナワタル：補助目印がないときの未送信記録の復元

[ゲームPR #31](https://github.com/chameleonjp-lab/tsunawataru/pull/31) の `0ad430124ca304f9e513d65dc8121175969ffcad` で、LocalStorageへの補助目印の書込みを拒否し、記録がIndexedDBだけにある条件を隔離Chromeで検証。旧版は再送0件、修正版は一覧取得不可／拒否など3条件でそれぞれ元JST日の1件を再送。二重送信、空ホームでの新規DB・通信はなし。[現行版CI](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/48465815811) は当該Chrome試験とChromium・WebKit配布物試験が成功、公開は対象外。iPhone実機・本番受理は未確認。

### サンタ：最初の端末保存を拒否した場合

公開用ソース `5362e74d46752a20b555af1bc173552d9d4a93e1` の `createRecords`、`createLocal` と日付変換を、隔離Nodeで実行した。LocalStorageの書込みを全面拒否しても、既存のメモリ控えから同一の開始ID・ルール・シナリオ・機体・元JST日でまとめ待ち行列の登録へ渡る。IndexedDBの登録完了を遅らせても、最初の保存が成功していたケースでは後から開いたタブが元の開始を復元できた。最初の書込みが拒否され、IndexedDBにも未確定な状態を模した場合にだけ、別タブからは復元できない。今回はIndexedDB登録の境界を模擬し、実データの消失や実際のタブ終了／iPhone動作を確認したわけではない。既定OFF、本番は未変更。

### エレベータージャンプ：切替停止後の未送信分と、新しいプレイを分離

[ゲームPR #37](https://github.com/chameleonjp-lab/elevator_jump/pull/37) の公開コミット `2526e6a5c9076b5c6f923259fd0210b6d2f56cb0` にあるアダプターを、通信先を隔離したChromiumで検証。ONのとき開始した名前付きハード1件を503で保留し、LocalStorage書込み拒否のままタブを閉じて、JST日付をまたいでOFFの版を開いた。IndexedDBから元のJST日と開始IDで再送し、受理後に同じIDの結果を1件送信。別の匿名通常プレイは旧受付に単体1件だけ送り、まとめ送信には混ざらなかった。その後の再送処理でハード結果の重複はなし。試験の設定と応答は模擬で、実際のiPhone・本番受理は未確認、公開設定は未変更。固定コミットの[CI](https://github.com/chameleonjp-lab/elevator_jump/actions/runs/48363152485) の本番確認は練習起動まで。

### お年玉チンチロ：公開中の旧方式で混雑後に再送

[お年玉チンチロ #18](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/18) の `d16e28b295c8f3e634ce0f1002b949b69345515e` は、旧受付の503とHTTP 200 `false` を区別して検証。`false` は入場制限以外でも返るため、有効な開始記録を確定拒否として捨てない。画面が前面かつ通信できるときに待機期限後、同じIDを再送し、受理したタブだけが保留結果を送る。隔離試験では2タブで結果1件、同時に期限が来た3件の自動再送は同一タブ内で5秒ずつ、空になれば停止。単体20件合格、[現行版CI](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48469628928) の通常試験・公平性試験・ビルド合格、公開は対象外。全クライアントを跨ぐ制限や実環境のRetry-Afterヘッダー公開、本番受理、iPhone実機は未確認。まとめ送信の既定OFFと本番設定は変更なし。

### メジェド神は守ってる：旧受付の混雑で開始・結果が保留された場合

[PR #28](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/28) のマージ版 `ca1b7652d7d367326d824866512e3e381fa007b0` は[配備前検査・Pages配備成功](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48363234554)。配備版 `ranking-client.js` の blob `9352ab70d606d16597d70dcb51cac2d4f8332aab` を、実IndexedDBを共有する隔離Chromiumの2タブで実行した。名前付き1件と匿名1件の最初の開始を `limited` にし、同時に再送処理を起こしても最初の窓は1件。失敗後の2分の待機を守り、復旧時に名前付き開始と結果を各1件、その次の窓で匿名開始1件を元IDで送信。試験の時刻と通信は模擬で、ブラウザの自動タイマー実測・iPhone・本番受理は未確認。まとめ送信の既定OFFおよび本番の設定は未変更。

### カコマレ：ランキングの開始登録と表示用の累計は別

[PR #52](https://github.com/chameleonjp-lab/kakomare/pull/52) のマージ版 `140805b88637d5425bea3882be416f8af0822760` は[検査・Pages配備成功](https://github.com/chameleonjp-lab/kakomare/actions/runs/48362720169)。エンドレス1モード。現行のアプリで、名前付きはカウントダウン前に `start_game_play_v1`（ランキング用 `game_play_sessions`）を呼び、名前なしはランキング登録なし。新規の共通開始通知はいずれもカウントダウン後で `lab_record_play_start_v1`（`lab_counted_starts_v1`）への別経路。途中復帰には新規の共通通知がなく、名前付きで保存済みランキングセッションがない場合は別途ランキング開始処理へ進む。新しい端末控えの設定は既定OFF。

保存先が分かれていることだけでは二重計上を証明しない。[公開ソースの集計SQL](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/main/docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql) は共通受付の登録ありなら従来の確定値＋共通開始、登録なしなら名前付きの従来集計。どちらも両経路を単純には足さない。本番の現登録、旧日付の復元、名前付き途中復帰で表示が加算されるかは未確認。移行前に、隔離環境で開始前中断0、新規匿名／名前付き各1、途中復帰0、同じID再送0、ランキングIDで結果照合を満たすことを確認する。設定や本番データは未変更。

### カコマレ #53：カウントダウン中の中断を開始に数えない

[ゲームPR #53](https://github.com/chameleonjp-lab/kakomare/pull/53) の `311eddb4bcd40fe84403a92659467b0deaf1ae21` では、端末の回数加算と名前付きランキングの開始を、カウントダウン開始時から対戦開始時へ移した。隔離試験で、対戦前の再読み込みは端末回数・ランキング開始控えとも0、連打して対戦が始まっても各1。既存の途中復帰処理は未変更。[同コミットのCI](https://github.com/chameleonjp-lab/kakomare/actions/runs/48474394805) で静的・単体、Chromium、WebKitとV7対戦検査が成功。PRは未マージ。本番の集計・iPhone実機は未確認。

### カニジャン #20：公開時の未送信控えを確認

[ゲームPR #20](https://github.com/chameleonjp-lab/kanijan/pull/20) のマージコミット `1d8a8d4ae3d2ca5dd30edd6ecf61971e35d5ede6` は[検査・Pages配備](https://github.com/chameleonjp-lab/kanijan/actions/runs/48362758722)成功。固定ソースでは名前付きの提出IDはREADYで用意するが、開始通知はPLAYINGへ移った後に1回呼ぶ。隔離Chromium・WebKitで、共通部品へ未送信控えを移せない間は保持し、保存が確認できた時だけ元の控えを消すことと、混雑時の再送待ちを検証した。iPhone実機、本番受理、タブを隠したままのカウントダウン経過は未確認。

公開コミットの `index.html`（blob `e76e742e4970b968fbc2daf6bfb5074ea1c663c8`）全体を隔離Chromiumで動かした追加試験では、開始前再読み込み0、連打を含む名前付き開始1、終了で開始追加0、次の匿名プレイで新しいIDの開始1。名前付き開始と `submit_score_once_shared_v1` の `p_submission_id` は同一だった。共有部品とSupabase応答は差し替え、結果の本番受理までは確認していない。

### ジョーバ #15：古い開始の再送失敗で後続を止めない

[PR #15](https://github.com/chameleonjp-lab/johba/pull/15) の公開コミット `d7f682cb141dc7bf5901aa1f6e983813190a0ad2` は、[同コミットの検査・Pages配備](https://github.com/chameleonjp-lab/johba/actions/runs/48362779826) に成功。Chromium・WebKitの隔離試験で、先行記録の引き渡しが失敗しても開始時刻を保って保留し、後続だけ受理することを確認。受理待ちに別タブが控えを書き換えた場合は、古い確認通知でその控えを消さない。匿名の実ゲーム起動検査も成功。本番の受理、iPhone実機、累計切替は未確認。

### タッケウ #41：隔離試験と本番公開判定を分ける

[タッケウ #41](https://github.com/chameleonjp-lab/takkeu/pull/41) は未マージ。現行PRヘッド `278a16a3d2a1bd01649918f288c8203f7ae25c25` は[通常CI](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253737582) が取消し。同時点の[本番公開用検査ログ](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253737595/job/148130216112) は `DB contract mismatch: readonly_routines`。検証コード上、読み取り関数の指紋が期待値と異なった段階で停止する。どの関数が変わったか、無料枠と同一原因かは、この履歴だけでは特定できない。[以前のCI](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253680563) は隔離PostgreSQL・Chromium・WebKit成功だが別コミット。

現行差分には段階導入のSQL・試験用部品に加え、匿名開始の差し替え口がある。サービスを指定しない公開エントリーは従来経路のまま。Supabase復旧までは本番側を照会・再実行せず、最新コミットの隔離検証と本番判定を区別する。本番設定・期待値・検査は変更していない。結果画像 #40 とは別件。

同ヘッドの段階導入資料15ファイルはGitのblobと照合。再実行した単体8件と隔離Chromium＋PGliteの日付またぎ・終了時再送・保存前終了・応答消失／時間切れの4スクリプトはすべて成功。公開エントリーの `createApp` は差し替え口を指定せず、ゲーム開始処理は準備完了からセッションを開始した後に集計を分岐する。新方式とゲームをつないだ実プレイやiPhone、本番は未検証。

### 現在のコードで公開リンクと旧集計台帳を照合（12月10日）

[固定版の静的一覧](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/7c3d05b96887a0050bf94dad076e2e12c0e26846/games.html) のゲームタイトルリンク54件、詳細ランキング導線52件。[旧DB書き出し](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/7c3d05b96887a0050bf94dad076e2e12c0e26846/catalog/games.json)（8月28日）は48作品・54集計行（shared 39、verified 15）。旧URL名ではなくゲームキーで照合し、目押しを制す・間違いみっけ・サバサバ・ファイトフライト・エレベータージャンプは複数の旧集計行を同一作品にまとめた。

静的一覧にあり旧台帳に作品行がないのは、タッケウ、カコマレ、マス目ん、ハナビン、サイスピ、回転リバーシの6件。前5件は既存の調査対象として保持。回転リバーシは[現行の一覧コード](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/7c3d05b96887a0050bf94dad076e2e12c0e26846/lab-catalog.js)上で明示の `playOnly` として扱われ、今回の集計対象に追加しない。比較はGitHubの固定ファイル間だけ。本番DBの公開・集計設定や、全モードの適用完了を意味しない。

### マス目ん #82：旧控え・新控えに同じ開始IDを保存しない

[PR #82](https://github.com/chameleonjp-lab/masumen/pull/82) は `7e96147210d97df826ea924a2b743fa5b2e12ef4` で公開。[同コミットの単体・Chromium／WebKit検査](https://github.com/chameleonjp-lab/masumen/actions/runs/48362692599) と [Pages配備](https://github.com/chameleonjp-lab/masumen/actions/runs/48362692568) は成功。単体は旧→新・新→旧の両方向で同じIDの2件目を作らず、元時刻と控えを残すことを検査。ブラウザはランキング通信を隔離した既存動作検査。

マージ版のゲームはプレイセッションが戦闘に入った場合のみ、同じセッションから1回だけ通知。準備用の引き渡しは既定OFFで、公開フロントは直接共通部品へ渡す。本番の受理とiPhone実機は未確認。

### サイスピ #27：初回・再プレイの開始点と旧／新の同一ID保全

[サイスピ #27](https://github.com/chameleonjp-lab/saisupi/pull/27) のマージ版 `0ad28daaf7cd6d983f7b833d5d9c507bc2f39827` は[同コミットの検査・Pages配備](https://github.com/chameleonjp-lab/saisupi/actions/runs/48362683494) に成功。Chromium・WebKitの標準試験と実描画試験を含む。単体試験で元の控えが旧・新のどちらでも、同一IDをもう片方に作らない。

固定ソースでは初回の3D準備成功後、再プレイでは盤面リセットと再開後に共通開始通知。名前付きの専用ランキング受付は別経路のまま。まとめ用の端末控えは既定OFFで、現在の本番集計が両経路を足すかどうか、iPhone実機は確認していない。サイノメ（`sainome`）の検査とは別。

### 文字数魔法 #17：初回の登録確認に失敗しても開始と結果を保存

#16公開版 `ba539f273012bed65420830423c88d6c6d4d48c4` で、端末に登録状態の控えがなく、初回の照会に失敗すると開始・結果を保存せず終わることを隔離で再現。[PR #17](https://github.com/chameleonjp-lab/mojisu_mahou/pull/17) の `a60ba9fca32676e51f36a9fcab3e2e8413f56396` は照会前に保存、成功後だけ送る。同じタブへの復帰でも再試行し、非アクティブ確認済みでは送らない。一次保存を拒否した隔離ChromiumでもIndexedDBの3件を別タブで復元し、元IDで匿名・名前付き開始を各1件、名前付き結果を1件送信。外部通信は遮断。[最新CI](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48481665129) は単体とChromium・WebKit成功、PRの公開対象外。未マージ。既定OFF、本番・iPhoneは未確認。

### Galaxy Shark #23：保存先照合に失敗したときは控えを保留

[PR #23](https://github.com/chameleonjp-lab/galaxy_shark/pull/23) の公開版 `5a91b882757e0abddebc32a89c532172a497f289` は[固定版の検査・配備](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48362705099)成功。実行ログの16テストには、IndexedDB読み取り失敗時に旧・新経路を選ばず保留し、復旧後に元の開始IDで引き渡すテストを含む。文字数魔法と違い、この版の共通開始控えは登録照会より先に端末保存を試みる。まとめ用の候補は既定OFF、名前付き専用の開始証明IDは共通計数IDと別。

初回の引き渡しに失敗し、そのまま画面を開き続けるときの自動再送は未確認。固定ソースで再開イベントは `online`、`pageshow`、前面復帰。集計側の受理・iPhone実機は確認していない。

### Galaxy Shark #24：タブを開いたままでも保留済み開始を再開する

公開 #23 では、最初の共通部品読み込みに失敗すると、別タブへの移動などをしない限り控えが残ることを隔離再現。[PR #24](https://github.com/chameleonjp-lab/galaxy_shark/pull/24) の `67d9856fe8d39fd502da3b29e71c4a0907e6a950` では、ゲーム側や共通部品側に保留の根拠がある場合だけ、1分から最大15分まで間隔を延ばして再試行。別経路の重複を排除したうえで元の開始ID・時刻を引き継ぐ。隔離試験の対象は、読み込み失敗、保存先の一時読取失敗、共通側だけにある控え、空のページ。[固定版CI](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48485264813) は共有を含む19件成功。公開対象外・未マージ。iPhoneと本番受理は未確認。

### ジャングルジム鬼ごっこ #19：3モードの部分受理と旧版混在

[PR #19](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/19) の公開版 `3fb7e903052bf8fedf635a434ec1ca31a78cf9cb` は[通常Pages配備](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48363182306)成功。[別の配布用ワークフロー](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48363184420) は検査成功・配布ジョブスキップ。固定版の試験と対象2ファイルのblobを照合し隔離Chromiumで実行。通常・ハード・鬼ハードの各モードで部分受理後の90秒指定、進捗がない場合の間隔延長、再読み込み後の残件、旧版と新版が混じるタブ、名前付きの開始・結果の順を検証。保留のIDは結果に使わず受理したIDだけ通す。ゲーム全編・iPhone・本番受理は未検証。まとめ送信と診断保存の既定OFFは変えていない。

### イカゲット #23：釣り・解体・調理の回復と部分受理

[PR #23](https://github.com/chameleonjp-lab/ikagetto/pull/23) のマージコミット `04d2eb34330d9c7b343927dcc4c2bfff018915ea` の[隔離CI](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48363220567) は成功。実行ログで釣り・解体・調理各開始1件／結果1件・元JST日維持を確認。部分受理の試験では日付無効だけを除き、指定90秒より前には別タブからも再送せず、受付が進めば通常の1分間隔に戻る。別の[Pages配備](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48363218529) は成功。検証付きの特殊配備ワークフローの配備ジョブはスキップで、こちらの成功とは別。専用まとめ受付は既定OFF。3モードを本番総計へどう含めるか、受理結果、iPhoneは未確認。

### ファイトフライト #42：切替前後の匿名開始をノーマル・イージーで分離

[PR #42](https://github.com/chameleonjp-lab/faitofuraito/pull/42) の `cc15db0dec97645f50aed208f0c6a8e0771afc2c` は[固定版CI](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48420641477)で3検査グループ合格、公開はスキップ。検査ログでノーマル・イージーとも、新方式へ切り替えた試験で旧未送信は元の受付とID、新規は新受付だけ。また新規積み込みを止めて送信だけ継続した場合は、既存控えを元JST日のまま送る。差分は試験2ファイルのみ、公開ゲームを切り替えない。PR未マージ、iPhoneと本番受理未確認。

### goriragouu #25：同じマージ版の端末保全と公開経路を確認

マージ版 `3c5e9a5e5d86351c39021ed7f0bcb6bfa3921cef` の [Chromium・WebKit実行ログ](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48362983758/job/148514284213) で、通信切断・保存拒否・タブ終了を挟んで元の開始ID・日時を保全し、永続化確認後だけ控えを消すことを確認。滞った古い控えは後続の引き渡しを止めず、同時に別タブが差し替えた控えは削除しない。通信先は隔離用で、本番受理の証拠ではない。[専用公開ジョブ](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48362983696/job/148520102038) の失敗理由は `Pages gate: legacy publishing source.`。[標準Pages](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48362981438) は同じコミットでデプロイ成功。公開設定変更・再実行は不要。本番Supabase・iPhone未確認。

### 共通部品 #168：マージ版での履歴復帰と本番有効化の区別

[PR #168](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/168) のマージ版 `12edea942ae1ca71b6de1d8d082217d500fb1d54` は [検査・Pages公開](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48364310317) 成功。検査ログでは実際のブラウザ履歴キャッシュからの復帰で古い累計は +0、次のJST日付の開始は +1。旧方式90件の復元、2タブでの部分受理・送信中の追加、応答消失時の同一ID再送、保存拒否時の旧控え復元も隔離環境で成功。マージ版の `BATCH_MODES` は空で、新規の本番振り分けは無効。Pages更新は本番RPC稼働・受理・iPhone実機を保証しない。

### メジェド神は守ってる：拒否位置の診断SQLをマージ版から隔離再実行

実験場 [#161](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/161) マージ版 `a29c3b1d605ee82039c32c7f1516c8088d461b32` の診断・受付SQLとテスト、SHA-256照合済みの従来版SQLを隔離PGliteで実行、1/1成功。切替より古い日や既存IDとの衝突では拒否位置を返し、衝突前に受理済みの控えは維持される。再試行・名前付き開始IDでの結果登録を含む隔離確認は最終集計3件、ランキング1件。SQLを再適用しても関数の権限は変わらず、受付中の適用は拒否する。[マージ時の検査・Pages公開](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48076240910) と本番DBでの適用は別。本番への適用・負荷試験・受理確認は未実施。

### カメレオる #63：通常CIの成果物をPagesに流用しない

[#63のマージ版CI](https://github.com/chameleonjp-lab/chameleol/actions/runs/48137160797) は成功したが、[CI定義](https://github.com/chameleonjp-lab/chameleol/blob/96449baa92b940783df63dee32df687ced3a6959/.github/workflows/ci.yml) の公開候補ビルドは別のChatGPT Sites向け単独版で、ランキングAPIを含むGitHub Pagesへの配備ジョブはない。現行の[配布ブランチ](https://github.com/chameleonjp-lab/chameleol/tree/eb57e33eca485647b09b0d06d4811b2cefd73fff/v)には版別のリリース記録が31件。公開許可後は [切り戻し手順](https://github.com/chameleonjp-lab/chameleol/blob/96449baa92b940783df63dee32df687ced3a6959/docs/release/release-and-rollback.md) に沿って、旧31版の資源を残したPages用配布を別途生成し、通常・タイムアタックの旧保存復帰、接続先、開始の再送、ランキング表示を照合する。CI成果物の単純な置き換え、公開設定変更、本番衝突テストは行わない。

### イロナラベ #42・イロアテ #19：新規匿名開始を同じIDで照合

[イロナラベ #42](https://github.com/chameleonjp-lab/ironarabe/pull/42) `98772c53ecabfa8e2704b96712dca1a6e5052625` と [イロアテ #19](https://github.com/chameleonjp-lab/iroate/pull/19) `c6586bcb88727cae4cbb170cbe769bbe083a8336` は未マージ。[イロナラベの検査](https://github.com/chameleonjp-lab/ironarabe/actions/runs/48406619673/job/148670531727)・[イロアテの検査](https://github.com/chameleonjp-lab/iroate/actions/runs/48409918529/job/148682560855)で、新しい匿名開始1件が既存の専用・共通の両経路で同一IDを持つことと、端末ストレージ拒否時に同じ控えを永続化へ引き渡すことを確認。いずれも公開ジョブはスキップ。既存の異なるIDは書き換えず、両窓口も残すため、この段階は照合の準備であってDB側で重複排除が有効になった証拠ではない。切替前には片方のみ受理した新規・旧形式と、名前付きランキングを分けて照合する。

### 尊厳2・コロシャイン・うちかえる・マロン飛行：端末保全の配備確認

| 対象 | マージ版 | 検査・配備 | 検査ログで確認したこと |
| --- | --- | --- | --- |
| [尊厳を賭けようか2 #28](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/28) | `13fdea0f6f75` | [検査・Pages成功](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/48362806318) | 古い控えの拒否で後続を止めない。送信中に別タブで変わった控えは削除しない。追加開始を保全。単体50件、ブラウザ38件。 |
| [コロシャイン #30](https://github.com/chameleonjp-lab/koroshine/pull/30) | `fc1fafde00c8` | [検査・Pages成功](https://github.com/chameleonjp-lab/koroshine/actions/runs/48362770257) | オフライン・保存拒否・タブ終了後に元の開始控えを復元し、永続化できてから1回だけ引き渡す。Chromium・WebKit、外部通信なし。 |
| [うちかえる #45](https://github.com/chameleonjp-lab/uchikaeru/pull/45) | `f51fd4d002c0` | [検査・Pages成功](https://github.com/chameleonjp-lab/uchikaeru/actions/runs/48362910638) | 同じ隔離操作で開始控えを復元し1回だけ引き渡す。Chromium・WebKit、外部通信なし。 |
| [マロン飛行 #18](https://github.com/chameleonjp-lab/maron_hikou/pull/18) | `0cc5653fc8d2` | [検査・Pages成功](https://github.com/chameleonjp-lab/maron_hikou/actions/runs/48362900893) | 同じ隔離操作で開始控えを復元し1回だけ引き渡す。Chromium・WebKit、外部通信なし。 |

上記は復旧と公開工程の証拠。新方式の受付や本番の加算、iPhone実機は未確認。

#### イロナラベ・イロアテ：専用側だけ控えを失う逆条件（切替不可）

上記両PRの同じ版で、共通ファイルの取得失敗、端末の保存拒否、専用受付の503を同時に起こし、JST日付をまたいでタブを開き直す隔離Chromium検査を追加した。共通の未送信控えはIndexedDBに元のUUID・日時で残り、復帰時に旧共通受付モックへ同一UUIDで1件送信された。専用は送信失敗時の控えがメモリだけにあり、再起動後の専用受付への再試行は0件。元日時は端末保全までの確認で、旧共通受付に転送された本文には日時がないため、本番の日別反映は合格扱いしない。専用側の永続化と再送、両窓口が分かれた状態での件数・日別照合を同条件で確認するまで、どちらの集計先にも切り替えない。本番の欠損を確認したものではない。

#### 専用側の永続化修正：同じ逆条件を両作品で再試験

[イロナラベ #42](https://github.com/chameleonjp-lab/ironarabe/pull/42) `b61f586781bc0d341537932d674cd0400b2f2d51`、[イロアテ #19](https://github.com/chameleonjp-lab/iroate/pull/19) `70243ae7d2b24e5ca39b48543e11690eacd18bd6`。通常保存に失敗した専用控えを作品別IndexedDBに退避し、再訪時に元のIDで再送。上記の逆条件は旧版で専用再送の期待に失敗し、両修正版では同じ開始が各模擬窓口に1件ずつ到達、受理後の2度目の再訪では再送ゼロ。実際のGitHubの対象ファイルとローカルのGit blob SHAも一致。単体イロナラベ41件、イロアテ15件、隔離Chromium両作品合格。本番・iPhone実機は未確認。日付は端末の共通控えで確認済み、専用旧受付の日別加算や両経路の集計先切替は引き続き保留。

最新の検査対象はイロナラベ `08003775bff603847012043985c499dd9749f3ec`、イロアテ `9b5ff2aa8b0c0e34e85b0d23c6a02d27253d6ace`。復旧ブラウザ試験をCIに登録した。共通部品は既にマージ済みの `12edea94` 固定、両ファイルのSHA-256を実行前に照合し、通信は模擬窓口に遮断・置換する。固定資材で両方のローカル再試験合格。[イロナラベ CI](https://github.com/chameleonjp-lab/ironarabe/actions/runs/48494481302) と [イロアテ CI](https://github.com/chameleonjp-lab/iroate/actions/runs/48494475795) の同じコミットで、登録した再試験の成功ログまで確認。両方とも公開ジョブはスキップ。集計切替と本番接続はしていない。

#### イロナラベ・イロアテ：専用控えを含む初期値と後着共通控えとの重複

実験場 `7c3d05b9` の開始・まとめ送信・月間・集計SQLの4ファイルをGit blobで照合し、合成データのPGliteに適用した。専用受付に入った1件を初期値として保存した後、同じUUIDの共通側が遅れて届くと、両作品で総数1→2。共通側に同じUUIDを再送しても2のままであり、再送そのものではなく、初期値と後着分の重なりが根本原因。25時間遅れの条件で、両受付のJST受付日も異なった。切替前に「初期値に含まれるIDを後着の加算から除く」「初期値に含まれず専用だけに届いた開始を失わない」「元JST日付を取れる新方式のデータを優先し、取れない旧記録を推定で動かさない」を独立に検証する。未適用・本番未確認。

#### 切替影響を確認する隔離モデル

[隔離モデル](../../scripts/fixtures/dual-start-readers/reconcile-model.test.mjs)で、作品と開始IDを組にして照合した。合成データで各作品につき確定6件、匿名・名前付き未分類の旧控え1件は保留、名前付き1件は既存経路に残る。元の開始日が証明できる場合は受付日より優先し、旧経路しかない場合には受付日と区別する。このモデルの分類値は合成のため、現行の集計SQLは変更していない。既存共通V1の単独控えは匿名／名前付きの証拠がなく、掛け合わせによる推定で本番に反映しない。切替候補には、未分類控えを解決できる書き込み経路、並行稼働時の両順序、集計期間ごとの照合が別途必要。

### トマトオク・パリパリ・ビンカラビン・3度一致：マージ後の検査と配備

| 対象 | マージ版 | 検査・配備 | 検査ログで確認したこと |
| --- | --- | --- | --- |
| [トマトオク #47](https://github.com/chameleonjp-lab/tomatooku/pull/47) | `c343398c5c88` | [検査・配備成功](https://github.com/chameleonjp-lab/tomatooku/actions/runs/47945567295) | 既定OFF。隔離単体4件：同一ID・日付またぎ・応答消失、永続保存失敗時に送らない、別タブを閉じても受理後1分以内に次の束を送らない。練習や準備は加えない。 |
| [パリパリ #30](https://github.com/chameleonjp-lab/paripari/pull/30) | `28588a235d6d` | [検査・配備成功](https://github.com/chameleonjp-lab/paripari/actions/runs/48362853613) | Chromium・WebKitで通信切断・保存拒否・タブ終了から復元。ホーム再訪だけで未送信開始を回復し、空なら読み込まない。別タブのACKは後続控えを消さない。 |
| [ビンカラビン #25](https://github.com/chameleonjp-lab/binkarabin/pull/25) | `085c6f1601ad` | [検査・配備成功](https://github.com/chameleonjp-lab/binkarabin/actions/runs/48362972394) | Chromium・WebKitで同条件の端末保全と一度の引き渡し。単体70件合格。 |
| [3度一致 #14](https://github.com/chameleonjp-lab/sandoicchi/pull/14) | `d595fd78d80e` | [検査・配備成功](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/48363002701) | Chromium・WebKitで同条件の端末保全と一度の引き渡し。 |

配備成功はまとめ送信の本番受理ではない。iPhone実機・本番の日別反映は未確認。

### ヒトを許すな！・尊厳無印・ベク取る・トレメシ・夢を見たんだけどさ

| 対象 | マージ版 | 検査・公開 | 結果 |
| --- | --- | --- | --- |
| [ヒトを許すな！ #14](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/14) | `e919920fcbe3` | [成功](https://github.com/chameleonjp-lab/hito_wo_yurusuna/actions/runs/48362842006) | 単体88件と隔離Chromium・WebKit。保存拒否・通信切断・終了から復元し一度引き渡す。 |
| [尊厳を賭けようか無印 #19](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/19) | `96cfbe5d0af4` | [成功](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/actions/runs/48362815984) | 単体73件。古い控えの明示拒否・例外で後続を止めない。 |
| [ベク取る #11](https://github.com/chameleonjp-lab/bekutoru/pull/11) | `46c2a1ed36a1` | [成功](https://github.com/chameleonjp-lab/bekutoru/actions/runs/48363077712) | 単体62件。同じ後続保全の確認。 |
| [トレメシ #26](https://github.com/chameleonjp-lab/toremeshi/pull/26) | `150f5d9f2986` | [成功](https://github.com/chameleonjp-lab/toremeshi/actions/runs/48362952913) | 単体67件と隔離Chromium・WebKit。同じ端末保全の確認。 |
| [夢を見たんだけどさ #10](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/10) | `95f8237d23f2` | [公開成功](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/48363045058) | 公開前CIが `tests/*.cjs` だけ実行し追加の2つの `.mjs` は対象外だった。[#11](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/11)でCI対象に追加。固定版から取り出した単体6件・隔離Chromium合格。[#11 の最新CI](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/48498740063)でも両テストが実行され、JSTをまたぐ後続開始と別タブで更新した控えの保全を確認。ゲーム側の差分はなく、公開ジョブはスキップ。 |

#### ベク取る・尊厳無印のブラウザ回帰を公開前CIに追加

マージ済み版の単体検査は成功していたが、後続のJST日付の開始と別タブで更新された控えを確かめる既存ブラウザ試験はCI未登録。[ベク取る #12](https://github.com/chameleonjp-lab/bekutoru/pull/12) `c1be382c3c492ad3ecaff9619b45091f131544f5` と [尊厳無印 #20](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/20) `c033b92d9912ac7257f06bba5ea6c736c4971558` で既存Playwrightに追加。Git blob一致のファイルで隔離Chromiumを再実行し両方合格。[ベク取るCI](https://github.com/chameleonjp-lab/bekutoru/actions/runs/48499044418)・[尊厳無印CI](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/actions/runs/48499054515) は両方とも成功し、実際に追加の隔離ブラウザ検査まで走った。変更はワークフローのみで未マージ。

### 開始控えの公開後確認と追加CI整備

| 対象 | マージ版 | 検査・Pages | 確認できた範囲 |
| --- | --- | --- | --- |
| [熊のFP探し #17](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/17) | `b0d1344c0ea5` | [成功](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/actions/runs/48362830024) | 隔離Chromium・WebKitで通信切断、保存拒否、終了から元の開始を一度引き渡す。 |
| [間違いみっけ #12](https://github.com/chameleonjp-lab/matigaimikke/pull/12) | `48100fe23e47` | [成功](https://github.com/chameleonjp-lab/matigaimikke/actions/runs/48362861833) | 隔離Chromium・WebKitで端末の復元を確認。3難易度の名前付き開始ID照合は既存検査。 |
| [絵文字拾い #14](https://github.com/chameleonjp-lab/emojihiroi/pull/14) | `58b7af264316` | [成功](https://github.com/chameleonjp-lab/emojihiroi/actions/runs/48362932908) | 隔離Chromium・WebKitの端末保全合格。 |
| [仕分けざる #12](https://github.com/chameleonjp-lab/shiwakezaru/pull/12) | `bd0837e336c9` | [成功](https://github.com/chameleonjp-lab/shiwakezaru/actions/runs/48362873820) | 隔離Chromium・WebKitの端末保全合格。 |
| [子供デモ解けちゃう #14](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/14) | `eca98f5216cc` | [成功](https://github.com/chameleonjp-lab/kodomodemo_toketyau/actions/runs/48362884961) | 開始記録の単体・ブラウザ回帰は未実行だったので[追加PR #15](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/15)で登録。 |
| [上手に描けるかな？ #10](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/10) | `6f9401fd4635` | [成功](https://github.com/chameleonjp-lab/jouzunikakerukana/actions/runs/48363034891) | 同じCI対象漏れを[追加PR #11](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/11)で修正。 |

追加PRはいずれも未マージ、CI待ち。配布・本番DB・ゲーム側の差分なし。

### 公開前の開始保全CI：検査実行の補完

[子供デモ #15 最新CI](https://github.com/chameleonjp-lab/kodomodemo_toketyau/actions/runs/48500550081) と [上手に描けるかな？ #11 最新CI](https://github.com/chameleonjp-lab/jouzunikakerukana/actions/runs/48500555911) は、追加した単体・隔離Chromium検査の実行ログまで確認し成功。公開ジョブは未実行。

追加で、[負けたらお前のせいだから #14](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/14)、[あなたの1秒って #14](https://github.com/chameleonjp-lab/anatano_1byou/pull/14)、[充電ｶﾞｯ #14](https://github.com/chameleonjp-lab/juuden_ga/pull/14)、[水滴キャッチ #17](https://github.com/chameleonjp-lab/suitekicatch/pull/17)、[虎に優しく #16](https://github.com/chameleonjp-lab/toraniyasashiku/pull/16) の既存回帰テストをCIに登録した。従来の公開ジョブ成功は、これら回帰の合格を意味しない。いずれもCI設定のみ・未マージで、最新実行結果を確認する。

[取ればいいのよ #14](https://github.com/chameleonjp-lab/torebaiinoyo/actions/runs/48362943791) `0f2f04f074cf` と [目押しを制す #15](https://github.com/chameleonjp-lab/meoshi_wo_seisu/actions/runs/48362921143) `710c58644073` は、隔離Chromium・WebKitで保存拒否／通信切断／タブ終了から一度引き渡す試験とマージ版のPages公開がいずれも成功。本番DBの受理は未確認。

#### 回帰CIの合格と、実ゲームの開始フックを分ける

新規の開始控えテストを登録した [負けたらお前のせいだから](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/actions/runs/48500760295)、[あなたの1秒って](https://github.com/chameleonjp-lab/anatano_1byou/actions/runs/48500769172)、[充電ｶﾞｯ](https://github.com/chameleonjp-lab/juuden_ga/actions/runs/48500778230)、[虎に優しく](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/48500774690) の最新CIが成功。いずれも控えの引き渡し処理を直接試す部品検査で、ゲーム画面の押下や開始フックの動作は別の確認。公開ジョブはスキップ。

[水滴キャッチ #17](https://github.com/chameleonjp-lab/suitekicatch/pull/17) の更新 `e5df97330491a4a27f3f1144ae9c536e24fed598` には、配布時と同じ許可リストで梱包し、縦402×700の実画面を操作する試験も追加。ホーム・カウントダウン0、操作可能になって1、リタイア直後も1、再ゲームで別UUIDが1件。外部通信は遮断し、既存受付の模擬だけを使う。呼び出し行を外したローカル対照は期待どおり失敗した。[最新CI](https://github.com/chameleonjp-lab/suitekicatch/actions/runs/48502460741)でも部品検査・配布画面の両方が成功。公開ジョブはスキップ。iPhone実機・本番DBは未確認。

#### 夢を見たんだけどさ：配布版でカウントダウン中断を含む実開始を確認

[#11](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/11) `b358c0b5c85dc4ded40f2f026a4276f78607d774` に、実際に梱包したPages一式を公式URLに見立てた隔離Chromium検査を追加。ホーム表示0、カウントダウン中のリタイアから時間が経っても0、実際に遊べると1、結果・リタイアでは増えず再戦で別IDが1件。ゲーム冒頭で開始控えを送る行だけを外した対照は、期待どおり不合格。既存ワークフローの梱包物をそのまま検査し、公開対象ファイルと本番設定は変えていない。最新CI待ち、iPhone実機・本番DB未確認。

#### 子供デモ解けちゃう：1問目と2問目を実画面で区別

[#15](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/15) `94833c18433e8745692c2eaf1f4986eda6027e71` に公式ページの配布用ファイル一式を使う隔離Chromium検査を追加。ホーム・開始前リロードで0、1問目が体験可能になると1、実画面の式に答えて2問目へ進んでも1、リタイアでも1、再戦は新しいIDで1。開始フックを外した対照だけが受理待ちの検査に失敗した。新しいCI結果待ち。本番へのアクセス・記録送信なし。

夢を見たんだけどさ #11 の [実画面検査CI](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/48503532669) は同一コミットで実行・成功、公開ジョブはスキップ。

#### 充電ｶﾞｯ：カードを操作できる初手で1回だけ記録

[#14](https://github.com/chameleonjp-lab/juuden_ga/pull/14) `7154ff2e93d8a0c18bda32527938a9c9c6464972` は梱包版の画面を使う。開始前のリロード0、カードを選べる初手で1、実際にカードを出して2ターン目でも1、リタイアでは増えず、再戦は別IDで1。開始記録を呼ぶ1行を外した対照では不合格。隔離Chromium・模擬受付で確認し、最新CI待ち。

子供デモ解けちゃう #15 の [配布版実画面CI](https://github.com/chameleonjp-lab/kodomodemo_toketyau/actions/runs/48504227336) は同一コミットで実行・成功、公開ジョブはスキップ。

#### 虎に優しく：一時停止と再開もプレイ開始とは別

[#16](https://github.com/chameleonjp-lab/toraniyasashiku/pull/16) `18b9b178e995da31116bab025aa6fdc96475d06d` は実際の配布一式の隔離Chromium試験を追加。ホーム・カウントダウン・開始前リロード0、本編開始1、一時停止・再開・リタイアで増えず、再戦は新IDで1。開始記録の呼び出しだけを外した対照は不合格。PR時も一時ディレクトリにだけ梱包し、アップロード／配備の条件は従来のmain限定のまま。最新CI待ち。

[充電ｶﾞｯ #14 の配布版実画面CI](https://github.com/chameleonjp-lab/juuden_ga/actions/runs/48504678902) は同一コミットで実行・成功。公開ジョブはスキップ。

### 公開リンク54件の作品別一覧

[作品別照合表](27_start_batch_title_inventory.md)に、公開一覧54作品とGitHubリポジトリ、旧台帳の登録キー（48作品・54モード行）を紐付けた。回転リバーシは集計対象外。残る53作品について、切替・本番受理は別判定。照合から漏れていた [暇つぶし #11](https://github.com/chameleonjp-lab/himatubushi/pull/11) は同じマージ版の[検査・Pages公開](https://github.com/chameleonjp-lab/himatubushi/actions/runs/48362791698)成功。専用の開始控え試験は対象外だったため [#12](https://github.com/chameleonjp-lab/himatubushi/pull/12) に追加、最新CI待ち。[虎に優しく #16 の配布版実画面CI](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/48505609380) は一時停止・再開も含め同じコミットで成功、公開ジョブはスキップ。

#### 暇つぶし：最初の描画・一時停止・スコア閲覧を区別

[#12](https://github.com/chameleonjp-lab/himatubushi/pull/12) `f137b9754e0d97c71aa377806766120e39503064` は配布用ファイルで隔離Chromium試験を追加。ホーム・開始前のリロード0、本編の最初のプレイ描画で1、一時停止・再開・スコアを見る操作では増えず、再戦で別UUIDを1回。開始を確定する行を外した対照は不合格。新しい実画面検査CI待ち。直前コミットの[部品検査CI](https://github.com/chameleonjp-lab/himatubushi/actions/runs/48506424577)は成功済み。本番アクセス・書き込みなし。

#### 旧集計と同一IDが重なる2作品を誤って有効化しないための候補

[実験場 #174](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/174) `10c0b5875c6ff9fda5435c911f3920725c11a044`。旧受付・共通受付の重なりが未解決のイロアテ・イロナラベだけを対象に、手動操作経由の新規登録・再有効化を拒否する候補。既存の受付設定・集計値は変更せず、停止操作と他作品の有効化は維持。初期値との重複再現、再適用、想定外の関数への適用拒否、権限保持を隔離DBで確認。未適用・最新CI待ち。これは事故予防で、正しい本番集計への移行は未実施。

[暇つぶし #12 の配布版実画面CI](https://github.com/chameleonjp-lab/himatubushi/actions/runs/48507882954) は最新コミットで成功、公開ジョブはスキップ。

[実験場 #174](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/174) を `ac9ca5b4f61ca61a3ccaf70b916f48973ea8f26f` に更新。切替前の読み取り専用診断は、両方に届いた同一ID・専用だけ・名前付きを照合・未分類・競合、および受付日の差を件数で出す。日付の窓をまたいだ相手側の控えも照合し、IDや名前は出力しない。合成データの読み取り専用トランザクションで検証し、既存の誤切替テストを含め4件合格。これは見分けるための補助で、現行の合計値は変えない。最新CI待ち。本番未実行。

### 共通受付：同じゲームへの集中で120件を超えた場合

[隔離DBの再現テスト](../../scripts/test-start-batch-minute-recovery.mjs)を追加。共通の受付SQLで、1モードに250件を集中させた最初の分は上限120件で残りを再送対象にし、別モードの7件は同じ分に受理した。その後、経過した分を隔離DBに模して再送すると、集中側250件・別モード7件がすべて一致した。応答喪失を見立てた同じ累計と古い累計の再送を含め14回のRPC、増減や取りこぼしなし。1接続の合成検査で、実運用の通信量・同時ロック待ち・無料枠の保証ではない。

[実験場 #174 の最新CI](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48509439145)は、誤切替防止、重複の再現、読み取り専用診断の検査を含め合格。公開ジョブはスキップ。本番適用はしていない。

### 使い捨てPostgreSQL 17：2接続と送受信・時間の比較

[隔離PG検査](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48511488262/job/149030604478)の固定版 `a0b486395a3c10368cf0d2566b2068f71acf142b` で、別PIDの2接続を確認。集中したモードのロック保持中、他方からの同モード要求は再送可能と返し、別モードは7件受理。集中250件は最初120件、隔離の分送りを経て250件すべて一致。同じ累計・古い累計を再送しても増減しない。

同じ合成100開始×3試行では、旧100呼び出し・合計9,000本文バイトから、新20呼び出し・3,900本文バイト（本文57%減、ヘッダー・TLS除外）。SQL処理時間の合計中央値は旧5.623→新2.273 ms。1呼び出しのp95中央値は逆に0.071→0.153 ms。強制ロック保持時は旧の隔離設定200msで1件時間切れ、新は0.349msで再送案内（どちらも単発の隔離チェック）。本番の通信量、待ち時間、無料枠は未確認。

[実験場 #174](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/174) `eadc0d1fde0a841366781c4678cf09633552caf9` に診断前の表の有無と読取権限の確認を追加。日別に別々に取得すると日付をまたいだIDが各1回現れるため、別期間の結果を足さない。隔離での境界検査合格。最新CI待ち、本番未実行。

[実験場 #174](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/174) `f90d5237563c169ed040d4ced5f60390388df7fd` に、1開始を1日に固定する読み取り専用の別診断を追加。同じ固定時点の合成データで、3日を個別に出した合計と3日を一括で出した件数が一致。元の開始日が受付期間外にある例をその開始日に1件だけ含め、元日不明は最初の受付日と明示する。これは集計の切替前照合であり、未分類を本番の表示値へ足さない。最新CI待ち。

## 復旧の連絡を受けてから確認する順番

1. まず許可された読み取りで既存の稼働と現行の受付方式を照合する。リリースフラグやSQLは変更しない。
2. 隔離した検証先で、旧形式の未送信、同一ID再送、順不同、別タブ、JST日付またぎ、名前付き結果の順序を対象モード別に確認する。数は投入した開始IDと突合する。
3. 新旧切替は、受理方式と各ゲームの設定が揃ったものだけ別途判断する。公開処理成功だけでは切替済みにしない。書き込み・SQL適用・フラグ切替は今回の範囲外。
4. 本番の集計・転送量・タイムアウトは許可された範囲で実測し、36,384件→5,480件の合成試験と混同しない。iPhone実機で未検証の操作は別欄に残す。

本資料作成時はGitHubを読み取っただけで、Supabase本番への接続、データ送信、SQL適用、公開の再実行はしていない。

## 追加の開始保全・再送検査（2026-12-10 23:10 JST時点）

下表のCIは記載した固定版の隔離検査で、実際の件数が本番で受理されたことは示さない。公開処理の確認はマージ済みと明記した2作品のみ。未マージ行のSHAはPR先端、マージ済み行はマージコミット。

| 作品・PR | 固定版 | 検査・公開状態 | 確認した範囲 |
| --- | --- | --- | --- |
| [派遣のサンタクロース #44](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/44) | `55fc0d3b641ecbac5fd7c4bd510b10cbf28782a7` | [マージ後検査・Pages配備成功](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/48535797002) | 2タブ・再読込でも再送の待機を守り、古い応答で消さない。 |
| [文字数魔法 #18](https://github.com/chameleonjp-lab/mojisu_mahou/pull/18) | `2494e9b092dd01ba6c4f5c7de6b099e17a33a2ee` | [マージ後検査・Pages配備成功](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48535814999) | 呪文の準備は0件、本編から1件。普通の端末保存を拒否しても復旧後に2タブで重複しない。 |
| [ギャラクシーシャーク #25](https://github.com/chameleonjp-lab/galaxy_shark/pull/25) | `28f6af9d72383bf304c7609741d528c1681b29ad` | [最新CI合格、未マージ](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48538011249) | 配布版で実戦開始、停止・再開、共通部品の読込失敗後の再開。元のID・時刻を保全。 |
| [メジェド神は守ってる #29](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/29) | `ff3eb720c82e4ce8de2d6792ec628491caa61c7c` | [最新CI合格、未マージ](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48542609751) | 保存部品だけでなく実際の再送を検証。OFFに戻して開き直し、IndexedDBだけの未受理分を元ID・元日で回収。 |
| [ジャングルジム鬼ごっこ #20](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/20) | `c8244f226a260546f2d3e458b3d7d50c6aa6847d` | [最新CI合格、未マージ](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48543199814) | 通常・ハード・鬼ハードのIndexedDBだけの控えをOFFから回収し、2タブ同時復帰でも各1件。 |
| [イヌボー #55](https://github.com/chameleonjp-lab/inubo/pull/55) | `25a9db7e3b21ac3c2e4547868cc93bf629c0ca19` | [最新CI合格、未マージ](https://github.com/chameleonjp-lab/inubo/actions/runs/48545227381) | 新規割当だけOFFにし、保存済みの再送はON。端末保存障害との組み合わせでも旧IDはまとめ受付、新規は旧受付。 |
| [カコマレ #54](https://github.com/chameleonjp-lab/kakomare/pull/54) | `9ae8e5e15df95d376bdcf3913ac39ba2fde208f7` | [最新CI合格、未マージ](https://github.com/chameleonjp-lab/kakomare/actions/runs/48548351515) | 古い途中保存で名前しかない場合に新規の開始を登録しない。元IDを確認できればそのまま復旧。 |
| [ゴリラ豪雨 #26](https://github.com/chameleonjp-lab/goriragouu/pull/26) | `ab97c814413aa5d9fe9fb459623c09ee041938d5` | [最新CI合格、未マージ](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48552308989) | 実画面でカウントダウン中断0、本編開始1、停止・再開で追加0。開始フックと送信の両方を照合。 |
| [尊厳を賭けようか2 #29](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/29) | `3aa64fc25142472e83f96e74c54cd0fd564e05c8` | [最新CI合格、未マージ](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/48551759305) | 次の日の開始が先に受理されても、開き直して残った前日分を元のID・日時で1件だけ再送。 |

- イカゲット：釣り・捌き・料理の既存の[隔離CI](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48363220567)には、通常の端末保存拒否とOFFへの切替を同時に試す例あり。ファイトフライトの準備中の実装も、ローカルの拒否と切断後にChromium・WebKitで通常・かんたんの元IDと元JST日を回収した。本番設定は変更していない。
- [タッケウ #41](https://github.com/chameleonjp-lab/takkeu/pull/41)：隔離WebKit操作171件は2分割で合格（86件・85件）。[前回の本番ゲート](https://github.com/chameleonjp-lab/takkeu/actions/runs/48253737595/job/148130216112)の失敗は読み取り用DB関数群の照合不一致。無料枠再開だけで直るとは判定しない。どの関数が異なるか、原因と現時点の状態は未確定。先端 `278a16a3d2a1bd01649918f288c8203f7ae25c25`。PR更新で本番ゲートが再実行されるため保留中。復旧後は、まず既存の基準で再照合する。
- 上記のいずれもiPhone実機・本番DBでの受理は未確認。まとめ送信の既定値、SQL、本番環境には変更を入れていない。

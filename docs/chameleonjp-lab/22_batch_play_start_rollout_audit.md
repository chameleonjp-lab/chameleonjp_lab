# 開始回数まとめ送信：適用台帳（初回照合）

実験場の照合元は main `1d740d75926bea8d59db98dfecbd74728a2ee721`。追加順は release_date ではなく、実験場の `displayOrder` 降順。フォールバックの48カードと54集計スラッグは一致。以前の公開台帳（53作品、実験場 `eb3cb4f`）と差があるため、フォールバックだけで現在の公開・集計対象を断定しない。ファイトフライトは今回のフォールバックで非アクティブ、以前は公開が確認されたため未確認に保持する。表はコードとデプロイ系統の照合結果で、本番の計測結果・適用済みを意味しない。

| 追加順キー | 対象 | 確認した開始・スコア経路 | 状態 |
|---:|---|---|---|
| 75 | 液体オセロ `ba8c670` | CPU、端末内2PはPLAYINGへの遷移で1回。オンラインはホストが待機を抜けて開始した時点で保存済みUUIDを使用。ゲストと待機自体は加算しない。 | CPU/2Pを最初のパイロット。オンライン切替は混在・再接続・再戦を確認後。 |
| 74 | お年玉チンチロ `bc4b20e` | 初回と新しいゲーム開始のみ。サイコロを振るごとではない。終了後に名前を入れても同じUUIDの開始行を参照し、開始時刻をランキングに使用。 | 開始の永続証明と統計への加算を分離するサーバー設計が先。開始時の名前有無だけでは分けられない。 |
| 73 | 派遣のサンタクロース `a261fd2` | 実際のシフト開始イベント。機体3種は同じ公開スラッグ。UUID、ルール、シナリオ、機体を使って終了と照合。終了先着で既存の開始行を作ることがある。 | 開始・終了どちらが先でも加算元を一つにする。専用開始と累計を単純加算しない。 |
| 72 | ツナワタル `e074f4d` | シーン準備後の実際の開始。専用RPCは UUID とルールを記録。名前付き記録の距離上限はサーバーの開始時刻から算出。 | ランキングの即時開始証明を残す。遅延まとめ送信だけでは正当な名前付き終了を拒否しうる。 |
| 70 | エレベータージャンプ `012ccf6` | 実際の開始のみ。練習除外、通常・ハード別スラッグ。スコアは開始UUID、スラッグ、バージョン、クリア情報を照合。 | 既存開始IDが必要。累計値だけで証明は作れない。 |
| 69 | 文字数魔法 `86f3169` | 通常、共通開始UUID・スコアの重複防止。 | 個別デプロイ・スコア連携は要再検証。 |
| 68 | Galaxy Shark `a07e2ba` | 匿名共通／名前付き開始IDと専用終了。 | 匿名と名前付きの二重経路をテスト。 |
| 67 | 尊厳を賭けようか3 オンライン（公開 `fb323a6`） | Workerによる開始書込み。旧オフラインカードは非表示。 | サーバー側の開始・結果照合が先。 |
| 66 | メジェド `0b21c76` | 専用開始・終了。 | 結果照合を確認後。 |
| 65 | ジャングルジム鬼ごっこ `8268a07` | normal / hard / oni_hard が同一スラッグ、専用開始・終了。 | モードごとの既存集計ルールとIDを保持。 |
| 64 | イカゲット `d8628c2` | 専用開始と釣りの終了。 | 釣りとその他のモード、ランキングを別確認。 |
| 63 | イヌボー `606f6dc` | 専用の匿名開始と名前付き経路。 | 同一ランの重複排除を確認。 |
| 60 | カメレオる `31101b5` | 公開系統の launch/complete でサーバーが管理。 | 通常とTAの経路を別確認。 |
| 58 | ファイトフライト `1a7c907` | 通常・イージー、名前付き開始と専用匿名先。 | フォールバック非アクティブ。現在の集計可否は未確認。 |

以前の公開台帳にあり現行フォールバックだけでは確認できない項目：タッケウ（ラリーの名前付き・匿名専用）、ハナビン（standard60の専用開始証明）、サイスピ・マス目ん（共通の呼び出し）、カコマレ（エンドレスの名前付き専用開始）。最新の公開・開始受付と順序は未確認として保持。

共通 `play-start.js` の使用を静的確認したゲーム：充電ｶﾞｯ、上手に描けるかな？、夢を見たんだけどさ、あなたの1秒、暇つぶし、水滴キャッチ、イロアテ、虎に優しく、子供デモ解けちゃう、ベクトル、取ればいいのよ、目押しを制す、尊厳を賭けようか、マロン飛行、サンドイッチ、トレメシ、絵文字拾い、カニジャン、仕分けざる、ゴリラ豪雨、トマトオク、ビンカラビン、イロナラベ、コロシネ、サイノメ、尊厳を賭けようか2、うちかえる、パリパリ、間違いみっけ、負けたらお前のせいだから、ヒトを許すな！、熊のFP探し、ジョーバ、サバサバ、サイスピ、マス目ん。**呼び出しがあるだけでは全モード移行可能としない。** 一部は匿名と名前付きの混在や別途開始証明がある。実際の開始点・同じプレイの識別・本番の集計源・旧版との重複除去を個別判定する。

## 専用開始証明を保つ方法の比較

- **受付済みの開始レコードに基づくランキング**：開始IDで正当な成績を照合する現在の働きを残す。新しい証明IDを累計から復元できると仮定しない。名前を後から登録できる作品では「開始時に匿名だから証明不要」にしない。
- **計上元の固定**：旧開始イベントと新累計を別のレコードとして扱い、同じプレイを両方で足さない構成をゲーム単位で検証。互換期間の古いタブの計上とスコア照合も維持する。
- **時刻による不正対策の維持**：実時間尺度で正当性を判定する作品には、日付だけの累計レコードをランキング開始時刻として使用しない。回数のバッチと証明トラフィックの削減量は別測定。

## フォールバック内の既確認共通コード（追加順）

以下はコード照合済み・移行未実施。キーはフォールバック上の表示順で、欠番は未確認または専用と区別する。

| キー | リポジトリ | 照合した改訂 |
|---:|---|---|
|40|paripari|04771b5|
|36|sabasaba（normal / endless）|2fc6bbe|
|35|sainome|ddb3f96|
|34|tomatooku|8645aa4|
|33|goriragouu|fe4637a|
|32|ironarabe|8bd07af|
|31|songen_wo_kakeyouka2|9896054|
|30|koroshine|6507424|
|29|binkarabin|5af4da0|
|28|uchikaeru|774b224|
|27|toremeshi|1e15fc9|
|26|kanijan|9404844|
|25|sandoicchi|dedb9a4|
|24|johba|2e8e834|
|23|kuma_no_fpsagashi（専用照合あり）|82b7b00|
|22|matigaimikke（easy / hard / super_hard）|465b208|
|19|emojihiroi|45e38cb|
|18|shiwakezaru|e1d0338|
|17|torebaiinoyo|017986d|
|16|maron_hikou|502662e|
|15|meoshi_wo_seisu（normal / hard）|669a504|
|13|kodomodemo_toketyau|6d7f02c|
|12|maketara_omaenoseidakara|7adb6b6|
|11|hito_wo_yurusuna（専用照合あり）|8b0609b|
|10|songen_wo_kakeyouka|45a956f|
|9|bekutoru|06deb8c|
|8|anatano_1byou|14aee18|
|7|juuden_ga|91cf0c4|
|6|jouzunikakerukana|48bc8d9|
|5|suitekicatch|47925d8|
|4|yume_wo_mitandakedosa|620a347|
|3|iroate|39ab5f5|
|2|himatubushi|08bd02a|
|1|toraniyasashiku|23ee101|

集計側の正本の比較は `docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql`。サバサバ／トマトオクのようにブラウザが共通モジュールを読んでいても、集計側は専用行を選ぶ場合がある。ブラウザ呼び出しの差し替えだけでは二重加算・取りこぼしを防げない。


## 2026-12-08 01:30 JST 照合追記

「端末で開始記録を残し、旧経路へ再送できる」「PRの検査／マージ後の配備が通る」「新方式で本番の集計が受理される」は別の状態。共通クライアントの `BATCH_MODES` は空のまま。下記の「配備」「PR検査」は新方式の本番受理やiPhone実機検証の証拠にしない。無料枠の復旧連絡までは本番にテスト記録を送らない。

|対象|変更・確認状態|手がかり|
|---|---|---|
|サンドイッチ / 間違いみっけ / 絵文字拾い / 取ればいいのよ / 目押しを制す / マロン飛行 / ヒトを許すな！|開始記録の再開に関する先行修正。マージコミットの検査と通常のPages配備を確認|[サンドイッチ](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/47855816086) · [間違いみっけ](https://github.com/chameleonjp-lab/matigaimikke/actions/runs/47855824783) · [絵文字拾い](https://github.com/chameleonjp-lab/emojihiroi/actions/runs/47855858691) · [取ればいいのよ](https://github.com/chameleonjp-lab/torebaiinoyo/actions/runs/47855871691) · [目押しを制す](https://github.com/chameleonjp-lab/meoshi_wo_seisu/actions/runs/47855884908) · [マロン飛行](https://github.com/chameleonjp-lab/maron_hikou/actions/runs/47855896909) · [ヒトを許すな！](https://github.com/chameleonjp-lab/hito_wo_yurusuna/actions/runs/47855907658)|
|暇つぶし / 負けたらお前のせいだから|共通部品を最初に読み込めない場合に旧経路の日時・IDを保全。PR検査合格、照合時未マージ|[暇つぶし #9](https://github.com/chameleonjp-lab/himatubushi/pull/9) `042bb1e` · [負けたらお前のせいだから #11](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/11) `5492c13`|
|ハナビン / サイスピ / マス目ん / カコマレ|既定OFFの候補。容量不足時も共通側の保存確認を待つ。ハナビン・マス目ん・カコマレはPR検査合格。サイスピは検査実行中|[#76](https://github.com/chameleonjp-lab/hanabin/pull/76) `9f35305` · [#21](https://github.com/chameleonjp-lab/saisupi/pull/21) `1fa47ff` · [#78](https://github.com/chameleonjp-lab/masumen/pull/78) `4dc5f5a` · [#48](https://github.com/chameleonjp-lab/kakomare/pull/48) `4e65f41`|
|カメレオる|通常とタイムアタックで未接続候補の保存先を分離。片方のみ無効でも他方まで停止しない。PR検査合格、実行は既定OFF|[#62](https://github.com/chameleonjp-lab/chameleol/pull/62) `41149ba`|
|イヌボー|匿名開始控え1件が読み取れない場合に正常な後続行が止まらないよう修正。専用の開始／ランキングを保持。PR検査中|[#51](https://github.com/chameleonjp-lab/inubo/pull/51) `69f5bc3`|

### 次の適用条件

1. 作品ごとに、既定ブランチ名ではなく公開時のコミット、実験場の表示、現在の集計元とモードを照合する。登録／公開が確認できないものは保留。
2. 匿名開始の計上元を一つに固定し、別に必要な名前付き開始証明は残す。受理済みの累計、日別表示と遅れて届いた元のJST日付を、同じ隔離入力で照合する。
3. 旧版の未送信を保持したまま少数パイロットを検証し、失敗・再送・順不同・同時タブ・画面終了を確認する。ランキング照合を落とす切り替えや本番の試験送信はしない。

## 2026-12-08 02:30 JST 追記（過去欄は照合時点の記録）

|対象|現在確認できた状態|マージ・配備検査、またはPRの根拠|
|---|---|---|
|暇つぶし／負けたらお前のせいだから|開始控え保全の検査と通常のPages配備が成功。まとめ送信の有効化は別。|[暇つぶし](https://github.com/chameleonjp-lab/himatubushi/actions/runs/47867275298) `a668492`、[負けたらお前のせいだから](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/actions/runs/47867266522) `c3cc843`|
|マス目ん／カコマレ／イヌボー|検査と通常のPages配備が成功。既定OFFの候補に対する回復修正を、集計が本番で切り替わった根拠にしない。|[マス目ん](https://github.com/chameleonjp-lab/masumen/actions/runs/47867226745) `a00eb27`、[カコマレ](https://github.com/chameleonjp-lab/kakomare/actions/runs/47867253525) `08646c7`、[イヌボー](https://github.com/chameleonjp-lab/inubo/actions/runs/47867242719) `5905071`|
|サイスピ／サバサバ／実験場共通部品|控えの受渡し・モード単位の回復・旧記録の再送。マージ後の検査とPages配備が成功。共通クライアントの `BATCH_MODES` は空。|[サイスピ](https://github.com/chameleonjp-lab/saisupi/actions/runs/47873800186) `544d6d9`、[サバサバ](https://github.com/chameleonjp-lab/sabasaba/actions/runs/47873814166) `67bf5e1`、[実験場](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/47873825306) `03d1c21`|
|ジャングルジム鬼ごっこ（normal／hard／oni_hard）|壊れた控えは残し、開始証明が受理された正常な結果だけ再送する隔離試験が合格。未有効化の候補・PR未マージ。|[PR #16](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/16) `1ed3e88`・[検査](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/47875070455)|
|メジェド|現行コードの隔離モックで、内蔵DBの一時障害時は旧控えを維持し、復旧後に元IDで再送。2タブで開始2件は各1回、60秒間隔。本番DB・実機では未確認。|[参照コード](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/blob/424632de088957f45f4a05cc498162a78d782178/ranking-client.js)|
|ハナビン／カメレオる|候補PRの検査は合格。PR未マージ。通常の配備経路と実際の公開版を確認するまで配備済みとしない。|[ハナビン #76](https://github.com/chameleonjp-lab/hanabin/pull/76) `9f35305`、[カメレオる #62](https://github.com/chameleonjp-lab/chameleol/pull/62) `41149ba`|

無料枠の復旧連絡前は本番DBを照会せず、登録・受理・日別集計を推測しない。次の切替判定は既存の専用開始IDと匿名計上元の対応を、隔離データと読取可能になった本番設定で別々に確かめること。


## 2026-12-08 05:10 JST 追記

この表の「合格」はその列に記した検査のみ。公開経路が確認できないPRは、CI合格でも配備済みとはしない。改訂後も本番SupabaseとiPhone実機は未確認。共通新方式の許可リストは空で、下記の専用候補も既定OFF。

| 対象 | 状態・確認した境界 | 根拠 |
|---|---|---|
| ツナワタル | 受理後60秒を別タブの終了でも守る。マージ版の検査・Pages配備・公開版の動作に合格。 | [#27](https://github.com/chameleonjp-lab/tsunawataru/pull/27)・[配備検査](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/47897824658) `106caf7` |
| イカゲット | 釣り・解体・調理の旧受付は明示受理まで控えを保持。PR検査合格、未マージ。実験場向け通算は既存の釣りのみ。 | [#20](https://github.com/chameleonjp-lab/ikagetto/pull/20)・[PR検査](https://github.com/chameleonjp-lab/ikagetto/actions/runs/47897342035) `5c8d65b` |
| ジャングルジム鬼ごっこ | 送った範囲だけを確定し、後続の開始を残す。PR検査合格、未マージ・未配備。 | [#16](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/16)・[PR検査](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/47904024564) `b465fde` |
| 文字数魔法／お年玉チンチロ | 未送信開始の保全は隔離Chromiumの実IndexedDB・2タブ・再読み込みで確認。GitHub検査は両件ともジョブ開始前停止。未マージ。 | [文字数魔法 #13](https://github.com/chameleonjp-lab/mojisu_mahou/pull/13) `d1520c0`・[チンチロ #12](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/12) `503ad88` |
| カメレオる／サイノメ | カメレオるは通常・TAの分離、部分受理、再送を隔離DBで確認。サイノメは遅着を元JST日へ計上し、新規受付停止中も受理済み開始の結果を登録できることを隔離DBで確認。 | [カメレオる #62](https://github.com/chameleonjp-lab/chameleol/pull/62) `41149ba`・[サイノメ検査](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/366c4d89f003d767e9b7f748198eedea1d03d04f/scripts/test-sainome-start-finish-v2.mjs) |

切替前に、匿名・名前付き・各モードごとの受理結果を旧・新で照合する。DBや公開設定の変更はこの記録に含まない。GitHub検査が開始しない場合は、隔離合格で代替せず、同じPRの検査を確認してから進める。

受理位置の照合は契約別。文字数魔法の受付は送信した末尾を超える値を返さないため、超えた応答は再送扱い。チンチロ・ジャングルジムの受付は重複再送に現在の受理位置を返せるため、その応答でも今回送信した範囲だけを確定する。どちらも送信中に新しく保存した記録は保持する。旧方式の明示受理を必要とするイカゲットとは別の確認項目。


## 2026-12-08 07:35 JST 追記

|対象|マージコミット|確認結果|
|---|---|---|
|文字数魔法 #13|`9d4484b72f0e`|Chromium・WebKit検査とPages配備が成功。 [Actions](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/47917028946)|
|ハナビン #76|`875a5d627de1`|基本・ブラウザ検査と再試行後の配備、公開後検査が成功。 [Actions](https://github.com/chameleonjp-lab/hanabin/actions/runs/47919702201)|
|ファイトフライト #34|`b0af43c08bc1`|通常・イージーの匿名開始。マージ後ブラウザ検査とPages配備が成功。 [Actions](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/47916880515)|
|お年玉チンチロ #12|`24247037b139`|マージ後の検査とPages配備が成功。 [Actions](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/47917145275)|
|ゴリラ豪雨 #24|`c14e23a50dd7`|マージ後CI成功。配備は旧Pages公開方式のため停止。別の隔離試験では保存制限・応答消失をまたぐ2日分を各1回計上。 [Actions](https://github.com/chameleonjp-lab/goriragouu/actions/runs/47916903142)|
|イカゲット #20|`45ce166d6fb4`|マージ後の検査成功。配備ジョブは未実行。 [Actions](https://github.com/chameleonjp-lab/ikagetto/actions/runs/47917132357)|
|ジャングルジム鬼ごっこ #16|`0130dc40d093`|マージ後の検査成功。配備ジョブは未実行。 [Actions](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/47916967839)|
|カメレオる #62|`8e682cc13cf6`|マージ後の検査成功。配備は未確認。 [Actions](https://github.com/chameleonjp-lab/chameleol/actions/runs/47916941695)|
|イロアテ #15|[`022c6e9192b5`](https://github.com/chameleonjp-lab/iroate/commit/022c6e9192b526989784ea7a3cc16d319b200207)|匿名開始の再送修正。マージ後検査と配備成功。 [Actions](https://github.com/chameleonjp-lab/iroate/actions/runs/47923140733)|
|イロナラベ #38|[`9a63d2d352e6`](https://github.com/chameleonjp-lab/ironarabe/commit/9a63d2d352e67134c95c96c8ac58a8e0c3b98043)|恒久拒否を次の開始から分離。マージ後検査と配備成功。 [Actions](https://github.com/chameleonjp-lab/ironarabe/actions/runs/47929989246)|
|パリパリ #28|[`4631dcf67d6a`](https://github.com/chameleonjp-lab/paripari/commit/4631dcf67d6a54c314cca9e1e33cca07ea58859d)|保存制限中のホーム再訪で控えを再開。マージ後検査と配備成功。 [Actions](https://github.com/chameleonjp-lab/paripari/actions/runs/47837390884)|

Pages配備の成功は新方式の本番受理を意味しない。共通の許可リストは空のまま。Supabaseの本番読み取り・新方式有効化・試験送信・iPhone実機検証は行っていない。

## 2026-12-08 12:40 JST追記：専用開始経路の現行版と配備確認

対象は既存の専用経路から6作品。配備成功は該当コードのGitHub Pages配備であり、新方式の本番受理・有効化ではない。公開フラグは当該ジョブのログで確認した時点の状態。配備ジョブがない作品は公開済みコードとの差を別途照合する。

|作品|照合範囲|固定マージ版|公開検査|検査で守った境界|
|---|---|---|---|---|
|サバサバ|通常・無限|[PR #71](https://github.com/chameleonjp-lab/sabasaba/pull/71)・[`df975be6006c`](https://github.com/chameleonjp-lab/sabasaba/commit/df975be6006c7f8dbc5f5bbd1adb89f2239418bb)|[配備成功](https://github.com/chameleonjp-lab/sabasaba/actions/runs/47940920252)|隔離で片方の60秒間隔・他方への非波及を確認。現行通算と期間別を維持。|
|イヌボー|匿名開始・名前付きへの引継ぎ|[PR #51](https://github.com/chameleonjp-lab/inubo/pull/51)・[`5905071f6ae0`](https://github.com/chameleonjp-lab/inubo/commit/5905071f6ae0556b9874ca145ccb89b87d782d80)|[配備成功](https://github.com/chameleonjp-lab/inubo/actions/runs/47867242719)|壊れた端末控えと後続の正常2件を分離。名前付き登録と別経路。|
|カメレオる|通常・タイムアタック|[PR #62](https://github.com/chameleonjp-lab/chameleol/pull/62)・[`8e682cc13cf6`](https://github.com/chameleonjp-lab/chameleol/commit/8e682cc13cf6fbc86adc0aa9f545ff4590c9f277)|[CI成功、当該版の配備ジョブなし](https://github.com/chameleonjp-lab/chameleol/actions/runs/47916941695)|片方の保存先無効でも他方を処理。月間人気と全体集計の範囲は別。|
|イカゲット|釣り・捌き・料理|[PR #21](https://github.com/chameleonjp-lab/ikagetto/pull/21)・[`daae34201f0f`](https://github.com/chameleonjp-lab/ikagetto/commit/daae34201f0f7f73b37365e110f63baed05425a9)|[通常CIの配備はスキップ](https://github.com/chameleonjp-lab/ikagetto/actions/runs/47945575195)、[同じSHAのPagesブランチ配備は成功](https://github.com/chameleonjp-lab/ikagetto/actions/runs/47945573084)|端末終了でも60秒を守る。実験場の通算は釣りのみ。|
|ジャングルジム鬼ごっこ|通常・難しい・鬼ハード|[PR #17](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/17)・[`335b795eef9c`](https://github.com/chameleonjp-lab/junglegym_onigokko/commit/335b795eef9caa8c96db66bd228c2be79748f16a)|[通常CIの配備はスキップ](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/47945559554)、[同じSHAのPagesブランチ配備は成功](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/47945558148)|端末終了と名前付き結果に必要な既存の開始受付確認を区別。|
|メジェド神は守ってる|匿名開始・名前付き開始と結果|[PR #24](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/24)・[`4a23c0e18799`](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/commit/4a23c0e18799d4612ae55b7de1e7b93df1c4d019)|[配備成功](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/47949978573)|受理直後に別タブで終了しても次の送信を前倒ししない。名前付き結果の照合は維持。|

共通側 [#154](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/154) は固定 `b42b0730d0671fdd284f5dd085df2539e555e117` の検査とPages配備が成功。送信箱の再開保全のみ。本番許可リストは空。実機・本番の既存受理構成・合計差は未確認。復旧後の照合まで本番設定とデータは変えない。

### 端末の開始控えを受け渡す経路

次の6作品は開始控えの復旧修正が配備済み。モードの受入範囲が一部に限られる場合は、その範囲以外を検証済みとしない。日別受理・名前付き結果・本番集計の有効化は配備とは別。

|作品|固定マージ版|配備の根拠|確認内容|
|---|---|---|---|
|ハナビン|[#77](https://github.com/chameleonjp-lab/hanabin/pull/77)・[`076e11589e37`](https://github.com/chameleonjp-lab/hanabin/commit/076e11589e37283d22f4527194c98ebf4c712656)|[配備成功](https://github.com/chameleonjp-lab/hanabin/actions/runs/47966142197)|終了・復帰後、失敗済み取得を次の再開イベントで再試行。公開後の動作検査まで成功。|
|サイスピ|[#22](https://github.com/chameleonjp-lab/saisupi/pull/22)・[`f4745e14ea75`](https://github.com/chameleonjp-lab/saisupi/commit/f4745e14ea75c4e9050b4409c62152bf2c1e433c)|[配備成功](https://github.com/chameleonjp-lab/saisupi/actions/runs/47963596913)|通常の再訪で開始控え復帰。|
|マス目ん|[#79](https://github.com/chameleonjp-lab/masumen/pull/79)・[`af24fb43dae6`](https://github.com/chameleonjp-lab/masumen/commit/af24fb43dae6b85264c54466b547f170d85c43a8)|[配備成功](https://github.com/chameleonjp-lab/masumen/actions/runs/47963609826)|既存の開始ID・元日時を維持。|
|カコマレ|[#49](https://github.com/chameleonjp-lab/kakomare/pull/49)・[`ef9360ddf8d2`](https://github.com/chameleonjp-lab/kakomare/commit/ef9360ddf8d2b6898c560095731732099324bdbc)|[配備成功](https://github.com/chameleonjp-lab/kakomare/actions/runs/47963623030)|既存受付への二重送信を増やさず続行。|
|Galaxy Shark|[#19](https://github.com/chameleonjp-lab/galaxy_shark/pull/19)・[`b9a1623265a9`](https://github.com/chameleonjp-lab/galaxy_shark/commit/b9a1623265a992d8a0a5f8efbddf2825d579d2b1)|[配備成功](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/47959133474)|保存拒否時のIndexedDBと2タブを隔離検証。|
|リキッドリバーシ|[#36](https://github.com/chameleonjp-lab/liquid_reversi/pull/36)・[`c4026cc64f5c`](https://github.com/chameleonjp-lab/liquid_reversi/commit/c4026cc64f5ca48aa08ee18a9e4a9c9c96432cc1)|[配備成功](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/47967940515)|CPU・端末内2人戦の候補のみ。オンラインの既存ホスト開始は変更なし。公開後動作検査成功。|

### 12月8日 14:50 JST 照合：端末の開始控えと本番切替は別

- サイスピ [#24](https://github.com/chameleonjp-lab/saisupi/pull/24) は `5fe6dac01ac96ecb70c2894e0bceea6d6da74273` の [CI・Pages](https://github.com/chameleonjp-lab/saisupi/actions/runs/47994251169) が成功。専用起動で新方式はOFF。
- 保存先の片方を読めない場合、同一IDが別経路に残っていないか確認できるまで引き渡しを保留する修正：[サイスピ #25](https://github.com/chameleonjp-lab/saisupi/pull/25) [7bdd4daのCI](https://github.com/chameleonjp-lab/saisupi/actions/runs/47996692755)、[マス目ん #80](https://github.com/chameleonjp-lab/masumen/pull/80) [9486deaの検査](https://github.com/chameleonjp-lab/masumen/actions/runs/47995304115)、[カコマレ #50](https://github.com/chameleonjp-lab/kakomare/pull/50) [adcf370のCI](https://github.com/chameleonjp-lab/kakomare/actions/runs/47995301010)。いずれもこの照合時点では未マージ。隔離環境で元ID・開始日時の保全を確認。本番受理・iPhone実機は未確認。
- 通常CIの配備スキップだけでは未公開と判定できない。固定SHAに一致する別のPages実行をブランチ単位で探し、build・deploy・reportの各ジョブを確認する。配備ジョブ成功だけで、本番Supabaseの登録・受理・集計一致は合格にしない。

### 同じ判定で照合した別の2作品（15:05 JST）

- ゴリラ豪雨 [#24](https://github.com/chameleonjp-lab/goriragouu/pull/24) の固定 `c14e23a50dd76a9960b49286c109ef32f9ce3f89` は、[Actions側の公開ジョブ](https://github.com/chameleonjp-lab/goriragouu/actions/runs/47916903142) が版確認で失敗し、同じSHAの[ブランチ側Pages](https://github.com/chameleonjp-lab/goriragouu/actions/runs/47916899552) はbuild・deploy・report成功。Actions側の失敗は解消扱いにしない。公開方法・検査は変更していない。
- 尊厳を賭けようか3 [#45](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/45) の固定 `0044c4ee7af6c23ee24193aedd4ea23fcb5a5683` は通常CI成功。 [公開ワークフロー](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/47916983936) はWebKit導入で取り消され、対戦サーバー確認・配備は未実行。別の成功した同一SHAの配備も確認できていない。再実行には本番への確認を含むため、復旧後に既存の検査手順で確認する。公開検査を外したり本番に試験データを送ったりしない。

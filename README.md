# chameleonjp_lab

## カメレオンの実験場とは

短いブラウザゲームを探し、気になる作品を遊びに行けるゲーム紹介サイトです。ゲームごとの紹介、プレイ回数と参加人数、プレイ入口をまとめています。順位やスコアは、作品カードの「詳細ランキングを見る」から開けます。すきま時間に遊ぶゲームを見つけたい人向けです。

[カメレオンの実験場を開く](https://chameleonjp.com/chameleonjp_lab/)

作品カードの説明からゲームを選び、プレイ用のボタンで各作品のページへ進んでください。ランキングは対応するゲームとデータ取得状況によって表示が異なり、未公開・準備中のものもあります。各ゲームのルールや遊び方は、その作品側の案内を確認してください。

このリポジトリにはサイトのファイルに加えて、ゲームを登録・保守する人向けの共通仕様を収録しています。以下は主にその開発・運用資料です。資料に記された新しい契約と、現在公開中の実装は区別しています。

## GitHub Actions で検査するタイミング

作業中は下書き（Draft）で提出し、検査する版が決まったら「Ready for review」を押します。通常のPRは作成時、再オープン時、追加の変更を送った時にも検査されます。検査が省略された表示は合格に含めず、最新の変更に対する `Validate experiment lab` と該当する個別検査の実行結果を確認してください。

- 下書きのまま検査したい場合は、タイトルの先頭に `[lab-ci]` を付けて作成するか、その状態で変更を送ります。タイトル編集だけでは起動しません。外すと次の下書き更新から通常の待機に戻ります。
- 同じPRの同じ検査を更新すると、実行中の古い版は取り消されます。個別検査は対象ファイルに変更があるときだけ実行します。ゲーム連携では環境の準備を共有し、Chromium と WebKit を別工程で確認します。片方でも失敗したら不合格です。
- main への反映時は再検査まで行います。公開は `chameleonjp-home-pages` で対象の版を指定し、新ドメインで確認します。順位表と集計の[毎時の更新](docs/chameleonjp-lab/ranking-pages-operations.md)は別に続きます。

## 開発・運用資料

[順位表の毎時配信とログの調査範囲](docs/chameleonjp-lab/ranking-pages-operations.md)

このリポジトリは、カメレオンJPの実験場、詳細ランキング、Supabase連携、新規ゲーム登録の共通仕様を置く場所です。

最終更新: 2026-08-29

## 最初に読むファイル

ランキングまたは実験場へ関係する作業では、次の順で確認します。

1. ルートの`CLAUDE.md`
2. `docs/chameleonjp-lab/11_ranking_integration_standard.md`
3. 作業内容に合う詳細文書
4. 対象ゲーム側の仕様書と`ranking-manifest.json`

| 目的 | 読むファイル |
|---|---|
| ランキング連携の共通ルール | `docs/chameleonjp-lab/11_ranking_integration_standard.md` |
| 実験場トップを直す | `docs/chameleonjp-lab/01_lab_top_index.md` |
| 詳細ランキングページを直す | `docs/chameleonjp-lab/02_ranking_detail_page.md` |
| Supabase連携を確認する | `docs/chameleonjp-lab/03_supabase_ranking_flow.md` |
| ゲーム側へランキング送信を入れる | `docs/chameleonjp-lab/04_game_supabase_required.md` |
| 新しいゲームを実験場へ追加する | `docs/chameleonjp-lab/05_new_game_registration_checklist.md` |
| SQLを作る | `docs/chameleonjp-lab/06_sql_templates.md` |
| 現在のゲーム一覧を確認する | `docs/chameleonjp-lab/07_current_games_catalog.md` |
| ゲーム別の特殊表示を確認する | `docs/chameleonjp-lab/07_game_specific_score_display.md` |
| 過去の注意事項を確認する | `docs/chameleonjp-lab/08_game_ranking_cautions.md` |

## このリポジトリで扱う範囲

ここでは、次の共通部分を扱います。

- カメレオンJPの実験場トップ
- 詳細ランキングページ
- Supabaseを使った開始記録、スコア送信、集計、ランキング取得
- ゲーム側のランキング連携契約
- `ranking-manifest.json`の形式
- 新しいゲームを登録する時のSQLと受入手順
- `score_scale`だけでは表せないゲーム別表示
- 障害時に調べる順番と必要な証拠

ゲームのルール、難易度、スコア計算そのものは、各ゲーム側の仕様書を正とします。ランキングの識別子、送信、再送、登録、表示、受入は、このリポジトリの共通規約を正とします。

## 正として扱う場所

| 内容 | 正として扱う場所 |
|---|---|
| 作ろうとしているランキング契約 | ゲーム側の`ranking-manifest.json` |
| 本番で現在使われている登録値 | Supabase `public.games` |
| ゲーム固有のスコア計算 | 各ゲーム側の仕様書 |
| 実験場とランキングの共通ルール | `11_ranking_integration_standard.md` |
| 配備後に一致した証拠 | ゲームごとの受入記録 |

マニフェストとSupabaseのどちらか一方だけを変更してはいけません。公開前に両者を照合します。

## 現在の実装前提

- ゲームは`index.html`一つに限定しません。必要に応じてHTML、CSS、JavaScript、画像、3Dデータを分割できます。
- 正式な公開先は、ゲームごとの`ranking-manifest.json`へ一つだけ記録します。
- 実験場と新しいゲームの公開・更新・シェアには `https://chameleonjp.com/` だけを使います。旧ドメインは既存リンクの転送と移行処理専用です。古い資料に別の公開先があっても、この方針を優先してください。
- Supabaseでは、ブラウザへ入れてよい公開用のPublishable keyだけを使います。
- `service_role`キーを公開HTML、JavaScript、マニフェストへ入れてはいけません。
- 表示ゲームの本番値はSupabase `public.games`です。固定配列は旧実装または一時的な補助として扱います。
- 新規ゲームの開始記録とスコア送信は、同じ内容を再送しても1件だけになる処理を必須とします。
- 現行の`submit_score`は再送識別子を受け取らないため、新規ゲーム向けの完成形として扱いません。
- 現行の`submit_score_once`はサイノメ専用です。全ゲーム共通処理として流用しません。

## マニフェスト

新規ゲームと、ランキング処理を変更する既存ゲームは、ゲーム側のリポジトリへ`ranking-manifest.json`を追加します。

形式:

- `docs/chameleonjp-lab/schemas/ranking-manifest-v1.schema.json`
- `docs/chameleonjp-lab/examples/ranking-manifest-v1.example.json`

マニフェストには、正式URL、`game_slug`、`client_version`、スコア表示、送信対象結果、開始記録処理、スコア送信処理を記録します。秘密情報は入れません。

## 個別スコア表示

保存用の整数と表示内容が一致しないゲームは、`docs/chameleonjp-lab/07_game_specific_score_display.md`も確認します。

たとえば`うちかえる`は、`clearWave * 100000000 + battleScore`を保存し、表示では`○波クリア / ○○点`へ分けます。

ビンカラビンは、クリアタイムをミリ秒で送る短いほど良いゲームです。Supabase側は次を使います。

- `score_order`: `asc`
- `score_unit`: `秒`
- `score_scale`: `1000`
- `score_decimals`: `3`


## イロナラベのGitHub Pages切替（公開待ち）

[本体追補PR #17](https://github.com/chameleonjp-lab/ironarabe/pull/17) のマージ・公開後受入が終わるまで、DB追補PR #38はマージしません。新URLが未公開の間、Supabase登録URLを変更しません。

切替対象は `ironarabe` だけです。他ゲーム・既存記録・ランキング方式は維持します。公開順序、未適用のURL2列だけの安全なSQL、読取証拠、管理画面操作は [切替手順](docs/chameleonjp-lab/15_ironarabe_github_pages_migration.md) を参照してください。

## イロアテのGitHub Pages移行

本体PR①のマージ・新版の公開とプレイを確認済みです。実験場PR②のマージとSupabase登録URLの切替は未完了です。Pagesの公開元設定、URL2列だけの切替手順、既存25名/175履歴の保全、テストと残作業は [イロアテ切替記録](docs/chameleonjp-lab/16_iroate_github_pages_migration.md) を参照してください。

追加検証:

```bash
npm ci
npm test
npx playwright install --with-deps chromium webkit
npm run test:browser
```

ブラウザ試験は外部通信をmockにし、本番スコアを送信しません。既存の `scripts/check-public-rankings.mjs` は読取専用API確認です。

## 尊厳を賭けようか3のオンライン対戦

作品識別子は `songen_wo_kakeyouka3_online` です。対戦画面からは [詳細ランキング](https://chameleonjp.com/chameleonjp_lab/ranking.html?game=songen_wo_kakeyouka3_online) を開きます。ベストスコアを最初に表示し、戦績とソンカケptへ切り替えられます。

実験場では、登録時に前後の空白を除いた表示名が一致する記録を、ブラウザをまたいで一人分に集計します。ソンカケptは通算スコア × 戦績点 ÷ 10,000 を負の方向に丸めます。戦績点が0なら計算結果は0 ptです。

Supabaseに登録と集計のSQLを適用します。対戦サーバーは `record_songen3_online_event` に `{ "p_event": { … } }` を送り、対戦サーバーに保存した `RANKING_API_KEY` を `apikey` ヘッダーで渡します。公開画面は公開キーで `songen3_online_stats_v1` と `songen3_online_board_v1` を読み取ります。 [登録と集計のSQL](docs/chameleonjp-lab/sql/songen3-online-ranking-v1.sql)

同じ試合・席・イベント種別の同じ内容は再送できます。その組に以前と異なる内容が届くと `409` が返ります。本番で導入を確認するときは、公開キーで `songen3_online_stats_v1` に `{}` を送り、プレイ回数と名前付きで参加した人数を確認します。`npm test` と `npm run test:browser` では試験用の記録を使います。

# 実験場とイレギュラーの連携検証

## 発端

[実験場 #311](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/311) のPR検査は成功したが、[mainの検査](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/51276454766/job/158393407904) は作品一覧で停止した。
PRでは固定の一覧を使う。mainへの取り込み後は公開中の作品から一覧を作り直すため、固定版にない2作品が検査対象になった。
2026年12月23日 07時32分 UTCの[公開用集計](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/51277098517)から66件の掲載情報を取り出してローカルで再現した。試験プレーの送信は不要。

## 課題と対応

| 課題 | 再現結果 | 修正と再検査 |
| --- | --- | --- |
| 1. ランキング対象の判定が古い | うさぎの星拾いとイレギュラーを含むと予想54件、実際52件 | [公開処理の対象定義](../../scripts/publish-detail.mjs) を参照し、従来からリンクのない3作品も維持。各作品のリンクIDと件数、一覧全体の余分なリンクを検査 |
| 2. PRで取り込み後の一覧を検査できない | 両作品が固定版にないため、対象判定が壊れていても検査を通過 | [ブラウザ試験](../../scripts/test-game-guide-browser.mjs) に両作品とランキングのある花火の作品を同時に生成するケースを追加。外部通信を使わず、両作品のリンクが各0件、花火のリンクが1件であることも独立に検査 |
| 3. 旧サイトからの起動先と画像 | 再生成した一覧のリンクは相対パスで画像もなく、JavaScript無効時は開始を記録できないホストへ移動 | [一覧生成](../../scripts/game-guide.mjs) で両作品の公開URLと画像を明示。旧サイト上でスクリプトを切った状態でもそれぞれの公開先を検査 |

## 比較対象と検証範囲

- [うさぎの星拾いの公開版](https://github.com/chameleonjp-lab/usagi_no_hoshihiroi/blob/41c719151a25dae3fdb1f1e9d782b036e164a9e1/src/core/starts.js) と [イレギュラーの公開版](https://github.com/chameleonjp-lab/irregular/blob/d7117efec719ecb63ba54b73984c491f36cf932b/src/core/starts.js) は、作品IDと共通処理の版指定だけが異なる。公開元の制限、開始ID、通信断時の保留、復帰と再送を比較した。
- 実験場の[開始受付](../../scripts/test-common-play-start-batch.mjs) と[集計出力](../../scripts/test-publish-statistics.mjs) は同じ検査を両作品に適用する。公開する個別統計はプレー回数だけ。参加者数や成績のランキングは表示しない。
- [独自ドメインの公開手順](https://github.com/chameleonjp-lab/chameleonjp-home-pages/pull/86) と、このリポジトリのGitHub Pagesは個別の検査を行う。今回失敗したのは後者。

## 再検証

依存関係とブラウザをワークフローに合わせて用意し、リポジトリのルートで実行する。

```sh
npm test
npm run build
node scripts/test-game-guide-browser.mjs
```

同じブラウザ試験で固定版と再生成した一覧を検査する。取り込み後は [Validate experiment lab](../../.github/workflows/validate-lab.yml) の公開用ビルド、統計の取り込み、配信までを確認する。

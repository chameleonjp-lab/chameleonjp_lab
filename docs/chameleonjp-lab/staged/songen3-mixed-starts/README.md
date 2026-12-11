# 尊厳を賭けようか3：旧受付・まとめ受付が同じ対戦を受けた場合の隔離検証

本番の設定・データ・DBには触れない。各試験は使い捨てDBから始め、対象6 SQLのSHA-256が一致しなければDBを起動しない。ゲームは **対戦ID・座席・イベント種別** を記録のキーに使うため、ブラウザ単位の累計へ置き換えない。ランキングと共通表示に使う旧来の集計行も維持する。

- Labの入力：[固定版 `2d3771f`](https://github.com/chameleonjp-lab/chameleonjp_lab/commit/2d3771f667c2fe9d4b95240501de18c0d4adbf8c) の既存受付・集計SQL。
- ゲームの入力：[固定版 `f1759f6`](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/commit/f1759f607ac3efd8636ba758ec162e5661eb1cef) の専用受付とまとめ受付のSQL。[部屋別の再送を分散するPR #47](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/47) は受付のSQLを変えない。
- `fixture.sql` は隔離でのみ使うテーブルの下地。テスト用のDB利用者・鍵は本番のものではない。別ゲームのテーブルはSQLが参照できる最低限の空の表。対象ゲームの開始・結果・ランキング・期間集計は固定した実SQL。

## 実行

Node.js 24、PGlite 0.5.11（pgcrypto同梱）、並行検査は任意で埋め込みPostgreSQL 17.12（`embedded-postgres@17.12.0-beta.19`）。既存のローカル依存を使う場合は `PGLITE_MODULE`、`PGCRYPTO_MODULE`、`EMBEDDED_POSTGRES_MODULE` にエントリーファイルの絶対パスを指定する。DBの接続URLを指定する引数はない。並行検査も127.0.0.1だけに接続する。

```sh
node verify-sequential.mjs LOCAL_LAB_CHECKOUT LOCAL_SONGEN3_CHECKOUT
node verify-parallel.mjs LOCAL_LAB_CHECKOUT LOCAL_SONGEN3_CHECKOUT
```

## 隔離での結果（2026-12-11 JST）

| 検証 | 合格条件 | 結果 |
| --- | --- | --- |
| まとめ受付→旧受付→逆順のまとめ受付 | 受理応答を失った同じ対戦・同じ座席を二重計上しない | 2対戦×2席＝4。ゲストの開始も各1件。 |
| 同じ対戦・座席で開始時刻だけ変えて再送 | 別の開始として追加せず、元の時刻も上書きしない | 旧受付とまとめ受付の両方で不一致を拒否し、元時刻を維持。 |
| 名前付き結果の再送 | 名前付きの既存ランキングが増えない | 1件、点数444のまま。 |
| JST日・月の境界 | 11/30と12/01が各2件。固定範囲とローリング範囲を混同しない | 日・暦月とも2＋2。12/11実行時の公開ローリング1か月は4。 |
| 実PostgreSQLの3接続 | 1受付枠が混雑しても別枠の開始は受理。混雑側はいつまでも順番待ちしない | 混雑の応答まで5.26ms（単発の往復）。別枠は受理。再送して各1件。 |
| 旧受付が保持中の1席と同じ試合の別の席 | ロック待ちの1席だけを再送。別の席まで捨てない | 1席は再送、別の席は受理（単発の往復101.47ms）。再送後は期待どおり4件。 |

固定SQLにコメント1行を追加した異なる版を渡し、DBを開く前に停止することも確認した。

通常のGitHub CIとは別の任意検証。時間はローカルの測定値で、通信量、Supabase本番の応答時間、無料枠の保証、iPhone実機の証拠ではない。本番のSQL・受付設定・リリース・公開URLには変化なし。

# サイスピ：記名開始と共通開始の集計差（隔離再現）

**合格は反例を再現したという意味。修正や本番の判定ではない。** サイスピ [main 固定版](https://github.com/chameleonjp-lab/saisupi/tree/40fbba9f9513d6839e0a4ce62b1a580819de5cd2) と [#31 固定版](https://github.com/chameleonjp-lab/saisupi/tree/91a5cd7007cf763a96f63d726845fb636e8102c9)、Lab `52f62dc363f32f2e57e28c51e4abbea6d782034c` の17入力を SHA-256 で検査。Node 24・Lab の PGlite 0.3.14 を使う。

```sh
npm ci --ignore-scripts --no-audit --no-fund
node scripts/test-saisupi-start-cutover.mjs . /path/to/saisupi-main /path/to/saisupi-pr31
```

両版で開始→リタイア→再戦の2開始。スコア確定なし。公式2オリジン、別パス・別オリジンは各1条件。

|条件|記名イベント|共通受理|累計|7日・30日各|共通保留|
|---|---:|---:|---:|---:|---:|
|匿名、共通ON|0|2|2|2|0|
|記名、共通ON（公式2条件）|2|2|2|2|0|
|記名、共通OFF|2|0|**0**|**2**|2|
|最初の記名後・共通前にON|2|2|**2**|**3**|0|
|記名、別パス・別オリジン（2条件）、共通ON|2|0|0|0|0|
|記名登録照会の並び順が不一致、共通ON|0|2|2|2|0|

[旧記名関数](../../scripts/fixtures/legacy-sainome-functions-fixture.sql) の本文は [更新前の検査値](sql/receipt-rank-baseline-v1.sql) に一致。サイスピではイベントを保存するが、[切替前の累計](sql/20261013202016_restore_legacy_play_count_ranking.sql) はスコア回数とセッションを参照する。[共通登録](sql/lab-counted-starts-v1.sql) で旧累計が固定され、[期間集計](sql/20261130_lab_play_summary_v1.sql) には登録前の記名イベント1件と登録後の共通2件が入る。DBの時計と実際の登録境界を照合する。

両版の開始・再戦関数、記名クライアント、共通開始控えと Lab V1 を使用。画面・描画準備・結果表示・時計・登録照会・通信・保管層は模擬。JST年越しは端末控えのみで、SQLは受信日時。最初の受理後の503に対し共通は同一UUIDで再送、記名は再送しない。[#27](https://github.com/chameleonjp-lab/saisupi/pull/27) のID重複防止は共通控えに限られ、記名開始にはIDも元日時もない。DB内だけで記名を再送するとイベントが2→3件になるため、確認後ロールバックする。

実際の登録、トリガー、現在の集計定義、旧保留との対応が判明するまで切替や記名の自動再送は保留。名前と時刻だけで照合しない。#31の可視性、実機、順位確定、実環境はこの検査の対象外。

# 開始記録チェックポイント：2026-12-11 JST

[対象台帳](27_start_batch_title_inventory.md) と [公開状況](26_start_batch_release_status.md) への追補。実験場集計の全件実装や新方式の有効化を表すものではない。**端末保全、隔離CI、Pages配布、Supabase本番の受理は別々に判定する。** 以下の確認で本番DBへの読み書き、試験記録の送信、公開設定の変更は行っていない。iPhone実機は未確認。

| ゲーム | 固定版と根拠 | 確認済み | 残り |
| --- | --- | --- | --- |
| リキッドリバーシ | [#41](https://github.com/chameleonjp-lab/liquid_reversi/pull/41) `f0d497a25e1e` ／ [CI](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48579494636) | 3テーマ×CPU・同端末対戦の実画面。端末保存制限・通信切断時の旧開始控えの復旧。隔離対戦の回帰も合格。 | 未マージ。オンライン開始は別経路。 |
| カメレオる | [#63](https://github.com/chameleonjp-lab/chameleol/pull/63) `96449baa92b9` ／ [CI](https://github.com/chameleonjp-lab/chameleol/actions/runs/48137160797) | マージ・CI合格。通常2件とTA1件を試験用の受付で照合し、期間外1件は保留。 | 開始候補のPages反映・本番受付は未確認。 |
| マスメン | [#83](https://github.com/chameleonjp-lab/masumen/pull/83) `7361cf630ab8` ／ [CI](https://github.com/chameleonjp-lab/masumen/actions/runs/48580561926) | 読込失敗・LocalStorage書込拒否・開き直しでも元の1件を旧方式へ渡す。既存ランキング回帰も合格。 | 未マージ。 |
| サバサバ | [#76](https://github.com/chameleonjp-lab/sabasaba/pull/76) `c8121ba0af30` ／ [ブラウザCI](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48583706790) | 通常・エンドレスの保全部品。受領を確認できない場合に同じID・日時で再試行、確認後は削除。Chromium・WebKit合格。 | 未マージ。新規まとめ送信は既定OFF。 |
| サイノメ | [#99](https://github.com/chameleonjp-lab/sainome/pull/99) `468f454c1cd1` ／ [CI](https://github.com/chameleonjp-lab/sainome/actions/runs/48584121559) | 300秒モードの保全部品。読込失敗・旧式受領部品・端末保存制限を検査。 | 未マージ。専用公開の修正 [#98](https://github.com/chameleonjp-lab/sainome/pull/98) は別のマージ済み差分。 |
| トマトオク | [#49](https://github.com/chameleonjp-lab/tomatooku/pull/49) `3f2e4d0cbe6c` ／ [CI](https://github.com/chameleonjp-lab/tomatooku/actions/runs/48586510133) | 実画面で練習・カウントダウンは開始記録なし、公式開始の端末控えを失敗後に再開。Chromium・WebKit合格。 | 未マージ。専用のまとめ送信候補は既定OFF。 |
| イロナラベ | [#42](https://github.com/chameleonjp-lab/ironarabe/pull/42) `a966e6be28ca` ／ [配備CI](https://github.com/chameleonjp-lab/ironarabe/actions/runs/48514130665) | マージ済み版を隔離Chromiumで再検査。片方が失敗しても別々の模擬受付に同じIDが届き、元のJST日付を維持。 | 両方に届くことは本番で重複しない証拠ではない。DBの集計元と切替を別に照合。 |
| ビンカラビン | [#25](https://github.com/chameleonjp-lab/binkarabin/pull/25) `085c6f1601ad` | マージ済み版の隔離Chromiumを再検査。オフライン・保存拒否・再開時の元の開始の保全、後続の独立処理。 | 切替未確認。 |
| トレメシ | [#26](https://github.com/chameleonjp-lab/toremeshi/pull/26) `150f5d9f2986` | マージ済み版の隔離Chromiumを再検査。オフライン・保存拒否から元の1件を再開。 | 切替未確認。 |
| 3度一致 | [#14](https://github.com/chameleonjp-lab/sandoicchi/pull/14) `d595fd78d80e` | 同上。 | 切替未確認。 |
| 熊のFP探し | [#17](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/17) `b0d1344c0ea5` | 同上。 | 切替未確認。 |
| タッケウ | [#41](https://github.com/chameleonjp-lab/takkeu/pull/41) `ce66d7e7229b` ／ [隔離CI](https://github.com/chameleonjp-lab/takkeu/actions/runs/48575067138) ／ [本番ゲート](https://github.com/chameleonjp-lab/takkeu/actions/runs/48575067118) | 隔離CIは全件合格。本番のネットワーク要求前に停止することを確認。 | 未マージ。無料枠の復旧を前提にせず、既知の `readonly_routines` の仕様不一致は別途確認。 |

本番の照合順は [公開状況の台帳](26_start_batch_release_status.md) を参照。受け付け済みの累計や旧形式データは、端末テストの結果だけで移行済みと扱わない。旧方式が日付を送らない窓口では、元の日付の端末保持とサーバー側の日付は別に記録する。

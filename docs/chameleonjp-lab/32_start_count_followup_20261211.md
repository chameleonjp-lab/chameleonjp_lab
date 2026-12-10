# 12/11 05:00 JST 後続のPR検査（本番切替なし）

[53作品の04:00以前のスナップショット](31_start_count_evidence_snapshot_20261211.md)は当時のまま保持し、後続の6作品と実験場の隔離試験だけをこの表に追記する。**未マージPRの検査証拠であり、この時点での配備、本番受理、実機iPhoneを意味しない。** 「検査済み」は下記の場面だけを指す。

| 作品・範囲 | PR（固定head） | 検査実行 | 注意 |
| --- | --- | --- | --- |
| イカゲット：釣り・解体・調理 | [#24](https://github.com/chameleonjp-lab/ikagetto/pull/24) · `1d48daa4a351` | [成功](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48622709273) | 隔離試験でだけ新経路を有効。429/503後の元ID・JST日を維持。 |
| リキッドリバーシ：CPU戦（3テーマ）・同端末2人戦（3テーマ）・オンラインのホスト再戦 | [#41](https://github.com/chameleonjp-lab/liquid_reversi/pull/41) · `b0d685735b86` | [成功](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48624324479/attempts/2) | オンラインは旧経路のまま。対戦通し検査の初回時間切れは再実行で解消。 |
| カメレオる：通常・タイムアタック | [#64](https://github.com/chameleonjp-lab/chameleol/pull/64) · `1a0bf1d801a5` | [成功](https://github.com/chameleonjp-lab/chameleol/actions/runs/48625965934) | 架空受付付きの配備不可候補。公開ブランチは#63より13コミット前。 |
| マスメン：戦闘開始 | [#83](https://github.com/chameleonjp-lab/masumen/pull/83) · `335ff742344b` | [成功](https://github.com/chameleonjp-lab/masumen/actions/runs/48628084049) | ゲームの保全部品から既存受付へ渡す試験。最新CIのPages公開工程はスキップ。 |
| サイノメ：300秒 | [#99](https://github.com/chameleonjp-lab/sainome/pull/99) · `d3b477300da0` | [成功](https://github.com/chameleonjp-lab/sainome/actions/runs/48628494403) | 旧部品に控えを渡さず、同じタブで復旧。実対局と実機の証拠ではない。 |
| サバサバ：通常・エンドレス | [#76](https://github.com/chameleonjp-lab/sabasaba/pull/76) · `1749cad0599a` | [成功](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48628746292) | 両エンジンの保全部品試験。実対局・本番受付の証拠ではない。 |
| 実験場 | [#178](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/178) · `dc6a84ec05bb` | [成功](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48633948875) | HTTP/SQLの実測は隔離のみ。36,384/275は別の合成条件。 |

[機械チェック用の観測値](32_start_count_followup_20261211.json)：GitHubの特定コミット・実行番号・実行回・ジョブの状態を固定。公開を予約・実行する情報ではない。ルーム検査が初回に時間切れだったリキッドリバーシは、再実行（attempt 2）の証拠を使用する。

復旧の連絡が来るまでは、本番の問い合わせ・新経路の有効化・SQL反映を行わない。復旧後は[先行1作品の計画](28_batch_first_pilot_galaxy.md)で、現行集計と署名、既存開始ID、残っている記録、作品別の保留を順に照合する。ほかの作品の受付は一斉に切り替えない。

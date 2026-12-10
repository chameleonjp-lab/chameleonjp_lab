# 開始回数の実画面・隔離検査の追補（2026-12-11 06:55 JST）

[初回スナップショット](31_start_count_evidence_snapshot_20261211.md)と[05:00版](32_start_count_followup_20261211.md)は時点記録として保持。今回は固定した代表53件を再照合し、38件がマージ済み、15件が未マージ。今回の追加PRは旧代表と別のため、集計に二重加算していない。これは「全作品の集計切替完了」を意味しない。

下表は、各PRのその時点の先端と一致する検査。対象コミットのPRはすべて未マージ。公開、本番Supabaseによる受理、実機iPhone、新方式切替は、この追補では確認していない。旧方式の控えを保全する変更と、新方式適用の可否は別。

| 対象 | 固定PR | 指定した検査 | 検証範囲 |
| --- | --- | --- | --- |
| イカゲット：釣り／解体／調理 | [#24](https://github.com/chameleonjp-lab/ikagetto/pull/24) · `c271a77b57e8` | [成功](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48644480710) | 準備中・初期化失敗は0回。実画面でプレイ開始は各1回。 |
| マスメン：デッキ準備→戦闘 | [#83](https://github.com/chameleonjp-lab/masumen/pull/83) · `4bc2aa5e6617` | [成功](https://github.com/chameleonjp-lab/masumen/actions/runs/48639593148) | 準備0回。戦闘開始1回を保存し、再プレイせずホームで復旧。 |
| サバサバ：通常／エンドレス | [#76](https://github.com/chameleonjp-lab/sabasaba/pull/76) · `c449fda5c1dc` | [成功](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48638317166) | 準備0回。別モードへ切り替えても元モード・元ID・元JST日付を維持。 |
| サイノメ：300秒・名前付き | [#99](https://github.com/chameleonjp-lab/sainome/pull/99) · `91efe814238b` | [成功](https://github.com/chameleonjp-lab/sainome/actions/runs/48637325641) | 開始前離脱と初期化失敗は0回。正常は既存の両経路に1回ずつ。同一DBの重複判定ではない。 |
| 夢を見たんだけどさ：通常／再戦 | [#12](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/12) · `8943a475390b` | [成功](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/48645863304) | 初回描画前にリタイアした旧版は1回、修正版は0回。正常開始と再戦は各1回。 |
| パリパリ：通常・名前付き | [#31](https://github.com/chameleonjp-lab/paripari/pull/31) · `b456d0549040` | [成功](https://github.com/chameleonjp-lab/paripari/actions/runs/48647176228) | 初期化失敗で旧版の名前付き経路は1回、修正版は両経路0回。正常時は両経路で同一ID。旧SQLの重複リスクは残る。 |
| サイスピ：通常・旧受付 | [#28](https://github.com/chameleonjp-lab/saisupi/pull/28) · `209231ae684c` | [成功](https://github.com/chameleonjp-lab/saisupi/actions/runs/48652824275) | 保存拒否・読み込み失敗後、同じタブと再起動で元ID・JST日に一度だけ復旧。 |
| ハナビン：通常・練習の開始境界 | [#79](https://github.com/chameleonjp-lab/hanabin/pull/79) · `e28b439a45db` | [成功](https://github.com/chameleonjp-lab/hanabin/actions/runs/48654985932) | 練習・カウントダウン中は0回。実際の開始を同じタブと再起動で一度だけ復旧。 |
| 実験場：隔離DB・合成36,384件 | [#178](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/178) · `bfe88db9da6d` | [成功](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48635616898) | 一時再送込み5,481/5,483 POST。日別・月別・累計36,384で一致。本番や無料枠の実測ではない。 |

ハナビンは[Browser CI](https://github.com/chameleonjp-lab/hanabin/actions/runs/48654985932)が成功。[Core CI](https://github.com/chameleonjp-lab/hanabin/actions/runs/48654986045)は同じ先端で 単体ジョブ成功・通しシミュレーション実行中。Browser CIの成功をCore CI全体の成功として数えない。

パリパリ・イロナラベ・イロアテは集計元の重複対策が別途必要。タッケウは復旧判定と本番契約が未確認。隔離の合成36,384件は通信容量の比較用で、本番の負荷や無料枠適合の判定には使わない。

# 開始回数：代表53作品のマージと配備の再照合

確認: 2026-12-11 19:15 JST。対象と順序は [代表53作品の記録](35_start_count_latest_prs_20261211.md) と同じ。これは、先の開発PR一覧に対するGitHubの状態確認であり、53作品の全モードで新方式が本番適用されたことを示すものではない。

- 代表PRは **52件マージ済み、1件未マージ**。タッケウ #41 は隔離テスト成功と本番準備の保留を分離した。無料枠とは別のDB契約差も未照合。
- **44件**は main または gh-pages で、同一のマージ版または下記の修正マージ版に対応する配備工程が成功。**6件**は個別ブランチの配備工程が成功し、ジョブログ上の配備先が各作品の正規GitHub Pages URLと一致。公開URLを読み直しての版確認は未実施。ジョーバ等の個別ブランチを main と見なさない。
- **エレベータージャンプ**の代表PRは docs/bootstrap にマージされた検査用の版。公開済みとは扱わない。
- **カメレオる**はCIと新しい公開ブランチ上の成果物を確認したが、公開URLで読み直した配布情報は旧版。マージ成功を公開完了に置き換えない。
- 配備成功はGitHubの実行ジョブと配備ステップの成功。スキップや呼び出し元の緑だけではカウントしない。読者の端末への配信や、本番Supabaseでの受理・iPhone実機は別検証で、この照合では未確認。
- メジェドの [#31](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/31)・[#32](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/32) はこの固定した代表PRの次の候補。最新の隔離CI [#31](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48757657524)・[#32](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48759955521) は成功、未マージ。#32で新方式や本番DBを有効化していない。

| 作品と代表PR | マージ先 | 配備・事後確認 |
| --- | --- | --- |
| [派遣のサンタクロース #45](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/45) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/48738837690) |
| [ツナワタル #32](https://github.com/chameleonjp-lab/tsunawataru/pull/32) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/48738804568) |
| [文字数魔法 #19](https://github.com/chameleonjp-lab/mojisu_mahou/pull/19) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48738791737) |
| [ギャラクシーシャーク #25](https://github.com/chameleonjp-lab/galaxy_shark/pull/25) | `setup/pages-base` | 個別ブランチから[正規URL](https://chameleonjp-lab.github.io/galaxy_shark/)へ配備（ジョブログ、公開応答未照合）、[実行](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48566930534) |
| [尊厳を賭けようか3（オンライン対戦） #47](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/47) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/48738714140) |
| [メジェド神は守ってる #30](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/30) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48738817137) |
| [ジャングルジム鬼ごっこ #21](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/21) | `gh-pages` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48738763096) |
| [イカゲット #24](https://github.com/chameleonjp-lab/ikagetto/pull/24) | `gh-pages` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48738750416) |
| [イヌボー #55](https://github.com/chameleonjp-lab/inubo/pull/55) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/inubo/actions/runs/48566907499) |
| [タッケウ #41](https://github.com/chameleonjp-lab/takkeu/pull/41) | 未マージ | 本番DB待ち・未マージ、[実行](https://github.com/chameleonjp-lab/takkeu/actions/runs/48575067138) |
| [ファイトフライト #43](https://github.com/chameleonjp-lab/faitofuraito/pull/43) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48738674913) |
| [カコマレ #55](https://github.com/chameleonjp-lab/kakomare/pull/55) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/kakomare/actions/runs/48738689028) |
| [ゴリラ豪雨 #27](https://github.com/chameleonjp-lab/goriragouu/pull/27) | `main` | 配備工程成功、[修正 #28](https://github.com/chameleonjp-lab/goriragouu/pull/28)、[実行](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48741041720) |
| [尊厳を賭けようか2 #30](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/30) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/48738564668) |
| [コロシャイン #32](https://github.com/chameleonjp-lab/koroshine/pull/32) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/koroshine/actions/runs/48738523851) |
| [うちかえる #47](https://github.com/chameleonjp-lab/uchikaeru/pull/47) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/uchikaeru/actions/runs/48738557434) |
| [カニジャン #22](https://github.com/chameleonjp-lab/kanijan/pull/22) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/kanijan/actions/runs/48738537742) |
| [ジョーバ #17](https://github.com/chameleonjp-lab/johba/pull/17) | `claude/eager-wozniak-1oe5zz` | 個別ブランチから[正規URL](https://chameleonjp-lab.github.io/johba/)へ配備（ジョブログ、公開応答未照合）、[修正 #18](https://github.com/chameleonjp-lab/johba/pull/18)、[実行](https://github.com/chameleonjp-lab/johba/actions/runs/48741287727) |
| [マロン飛行 #20](https://github.com/chameleonjp-lab/maron_hikou/pull/20) | `claude/optimistic-cori-5e5735` | 個別ブランチから[正規URL](https://chameleonjp-lab.github.io/maron_hikou/)へ配備（ジョブログ、公開応答未照合）、[実行](https://github.com/chameleonjp-lab/maron_hikou/actions/runs/48738544412) |
| [ヒトを許すな！ #16](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/16) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/hito_wo_yurusuna/actions/runs/48738590807) |
| [尊厳を賭けようか #21](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/21) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/actions/runs/48738584528) |
| [ベク取る #13](https://github.com/chameleonjp-lab/bekutoru/pull/13) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/bekutoru/actions/runs/48738632968) |
| [夢を見たんだけどさ #12](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/12) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/48738823724) |
| [暇つぶし #14](https://github.com/chameleonjp-lab/himatubushi/pull/14) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/himatubushi/actions/runs/48740094273) |
| [リキッドリバーシ #41](https://github.com/chameleonjp-lab/liquid_reversi/pull/41) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48738831001) |
| [カメレオる #64](https://github.com/chameleonjp-lab/chameleol/pull/64) | `main` | 公開URLは旧版、[実行](https://github.com/chameleonjp-lab/chameleol/actions/runs/48738647658) |
| [マスメン #83](https://github.com/chameleonjp-lab/masumen/pull/83) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/masumen/actions/runs/48738619375) |
| [サバサバ #76](https://github.com/chameleonjp-lab/sabasaba/pull/76) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48738682132) |
| [サイノメ #99](https://github.com/chameleonjp-lab/sainome/pull/99) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/sainome/actions/runs/48738702338) |
| [トマトオク #50](https://github.com/chameleonjp-lab/tomatooku/pull/50) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/tomatooku/actions/runs/48738913463) |
| [イロナラベ #43](https://github.com/chameleonjp-lab/ironarabe/pull/43) | `claude/ironarabe-new-game-wlys30` | 個別ブランチから[正規URL](https://chameleonjp-lab.github.io/ironarabe/)へ配備（ジョブログ、公開応答未照合）、[実行](https://github.com/chameleonjp-lab/ironarabe/actions/runs/48738626371) |
| [ビンカラビン #26](https://github.com/chameleonjp-lab/binkarabin/pull/26) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/binkarabin/actions/runs/48738530716) |
| [トレメシ #27](https://github.com/chameleonjp-lab/toremeshi/pull/27) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/toremeshi/actions/runs/48738597355) |
| [3度一致 #15](https://github.com/chameleonjp-lab/sandoicchi/pull/15) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/48738797622) |
| [熊のFP探し #18](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/18) | `claude/beautiful-allen-ub85cz` | 個別ブランチから[正規URL](https://chameleonjp-lab.github.io/kuma_no_fpsagashi/)へ配備（ジョブログ、公開応答未照合）、[実行](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/actions/runs/48738550969) |
| [間違いみっけ #13](https://github.com/chameleonjp-lab/matigaimikke/pull/13) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/matigaimikke/actions/runs/48738738996) |
| [絵文字拾い #15](https://github.com/chameleonjp-lab/emojihiroi/pull/15) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/emojihiroi/actions/runs/48738661038) |
| [仕分けざる #13](https://github.com/chameleonjp-lab/shiwakezaru/pull/13) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/shiwakezaru/actions/runs/48738695321) |
| [子供デモ解けちゃう #16](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/16) | `main` | 配備工程成功、[修正 #17](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/17)、[実行](https://github.com/chameleonjp-lab/kodomodemo_toketyau/actions/runs/48740127556) |
| [上手に描けるかな？ #12](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/12) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/jouzunikakerukana/actions/runs/48738725358) |
| [イロアテ #20](https://github.com/chameleonjp-lab/iroate/pull/20) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/iroate/actions/runs/48738604126) |
| [エレベータージャンプ #38](https://github.com/chameleonjp-lab/elevator_jump/pull/38) | `docs/bootstrap` | 検査用ブランチ、公開未確認、[実行](https://github.com/chameleonjp-lab/elevator_jump/actions/runs/48738810719) |
| [ハナビン #79](https://github.com/chameleonjp-lab/hanabin/pull/79) | `main` | 配備工程成功、[修正 #81](https://github.com/chameleonjp-lab/hanabin/pull/81)、[実行](https://github.com/chameleonjp-lab/hanabin/actions/runs/48752917342) |
| [サイスピ #28](https://github.com/chameleonjp-lab/saisupi/pull/28) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/saisupi/actions/runs/48738654837) |
| [パリパリ #31](https://github.com/chameleonjp-lab/paripari/pull/31) | `claude/paripari-game-spec-2dc0tr` | 個別ブランチから[正規URL](https://chameleonjp-lab.github.io/paripari/)へ配備（ジョブログ、公開応答未照合）、[実行](https://github.com/chameleonjp-lab/paripari/actions/runs/48738577783) |
| [取ればいいのよ #15](https://github.com/chameleonjp-lab/torebaiinoyo/pull/15) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/torebaiinoyo/actions/runs/48738745654) |
| [目押しを制す #16](https://github.com/chameleonjp-lab/meoshi_wo_seisu/pull/16) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/meoshi_wo_seisu/actions/runs/48738720318) |
| [負けたらお前のせいだから #15](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/15) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/actions/runs/48738785774) |
| [あなたの1秒って #15](https://github.com/chameleonjp-lab/anatano_1byou/pull/15) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/anatano_1byou/actions/runs/48738571068) |
| [充電ｶﾞｯ #15](https://github.com/chameleonjp-lab/juuden_ga/pull/15) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/juuden_ga/actions/runs/48738758447) |
| [水滴キャッチ #18](https://github.com/chameleonjp-lab/suitekicatch/pull/18) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/suitekicatch/actions/runs/48738771153) |
| [虎に優しく #17](https://github.com/chameleonjp-lab/toraniyasashiku/pull/17) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/48738667821) |
| [お年玉チンチロ #19](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/19) | `main` | 配備工程成功、[実行](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48738779109) |

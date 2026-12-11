# 開始回数：対象53作品の代表PR・最終コミット照合

2026-12-11 13:07 JSTのスナップショット。13:31 JSTにリキッドリバーシ、トマトオク、ハナビン、サイスピの4作品を再確認し、該当行だけ更新した。13:50 JSTにゴリラ豪雨の代表を再修正版 #27 に更新した。14:31 JSTにファイトフライトと尊厳を賭けようか3の最終版へ更新した。14:49 JSTにメジェド神を再確認した。15:09 JSTに派遣のサンタクロースとメジェド神をさらに更新した。16:20 JSTに文字数魔法を最終版に更新した。[対象台帳](27_start_batch_title_inventory.md)の順序・53作品に合わせ、各作品につき開始回数に関する代表PRを1件選んだ。[機械参照用のJSON](35_start_count_latest_prs_20261211.json)に同じ版とワークフローの状態を保存する。回転リバーシのプレイ専用カードは集計対象外。

- 固定した代表PRはオープン51件、マージ済み2件。以前の版でのマージ数とは別のものを数えている。新しい修正PRがある場合はそちらを代表にし、古い公開版を上書き扱いにしない。
- 同じコミットのActionsで、成功実行あり52、失敗・保留1、実行中0。各ワークフローの最新実行を照合。少なくとも一つの成功実行があり、同じコミットの対象実行に失敗や未完了がないものを「成功実行あり」と表記する。スキップされたジョブを配備成功や本番合格と扱わない。
- この表のキーは旧カタログの集計単位。複数の対戦方法が同じキーを共有する作品があり、全モードの動作確認数ではない。個別のブラウザ、開始境界、端末復旧は[詳細の証拠](34_start_count_deployed_checks_20261211.md)と各PRを参照。
- 本番Supabaseでの受理とiPhone実機は全行で未確認。新方式を有効化した表ではない。マージ・SQL適用・本番への試験送信はしていない。

### この時点の未解決

- タッケウ：隔離CIは合格。本番準備は接続前の停止で失敗扱い。過去の `readonly_routines` 不一致は無料枠と別の未解決事項。
- ゴリラ豪雨：代表の [#27](https://github.com/chameleonjp-lab/goriragouu/pull/27) は隔離CIが成功し、未マージ。旧 [#26の専用Actions](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48566869704) は旧公開方式のため配備を拒否した。旧版の標準Pages公開とCIは成功。#27の合格で旧公開設定を直したわけではない。
- オープン中の代表PRを公開済みと扱わない。パリパリ・イロアテ・イロナラベの旧新併用の重複防止は旧受付の記録と同じ開始IDで照合できるまで切り替えない。

| 作品とPR | 選んだ版 | 同じ版のActions | 旧集計キー |
| --- | --- | --- | --- |
| [派遣のサンタクロース #45](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/45) | PR `822ee6cef3ed` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/48724299928) | `haken_no_santaclaus` |
| [ツナワタル #32](https://github.com/chameleonjp-lab/tsunawataru/pull/32) | PR `9a227cb978fe` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/48684277541) | `tsunawataru` |
| [文字数魔法 #19](https://github.com/chameleonjp-lab/mojisu_mahou/pull/19) | PR `e07f5c194bd4` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48734924566) | `mojisu_mahou` |
| [ギャラクシーシャーク #25](https://github.com/chameleonjp-lab/galaxy_shark/pull/25) | マージ `54cd2486740c` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/galaxy_shark/actions/runs/48566930534) | `galaxy_shark` |
| [尊厳を賭けようか3（オンライン対戦） #47](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/47) | PR `e96f5ec29f94` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/48720436685) | `songen_wo_kakeyouka3_online` |
| [メジェド神は守ってる #30](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/30) | PR `5506136b224d` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48725701268) | `medjedshin_ha_mamotteru` |
| [ジャングルジム鬼ごっこ #21](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/21) | PR `ade90b9064da` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48690552319) | `junglegym_onigokko` |
| [イカゲット #24](https://github.com/chameleonjp-lab/ikagetto/pull/24) | PR `c271a77b57e8` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/ikagetto/actions/runs/48644480710) | `ikagetto` |
| [イヌボー #55](https://github.com/chameleonjp-lab/inubo/pull/55) | マージ `ccfcf98f994d` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/inubo/actions/runs/48566907499) | `inubo` |
| [タッケウ #41](https://github.com/chameleonjp-lab/takkeu/pull/41) | PR `ce66d7e7229b` | 失敗／保留： [成功 1](https://github.com/chameleonjp-lab/takkeu/actions/runs/48575067138)・[失敗 2](https://github.com/chameleonjp-lab/takkeu/actions/runs/48575067118) | 旧台帳なし（対象台帳を参照） |
| [ファイトフライト #43](https://github.com/chameleonjp-lab/faitofuraito/pull/43) | PR `db40c2ec6cc4` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48717732752) | `faitofuraito_normal`、`faitofuraito_easy` |
| [カコマレ #55](https://github.com/chameleonjp-lab/kakomare/pull/55) | PR `5536973d1994` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/kakomare/actions/runs/48703619502) | 旧台帳なし（対象台帳を参照） |
| [ゴリラ豪雨 #27](https://github.com/chameleonjp-lab/goriragouu/pull/27) | PR `6eb8bc452072` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48715775828) | `goriragouu` |
| [尊厳を賭けようか2 #30](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/30) | PR `6aebd1bec935` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/48700784155) | `songen_wo_kakeyouka2` |
| [コロシャイン #32](https://github.com/chameleonjp-lab/koroshine/pull/32) | PR `5b44df41787c` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/koroshine/actions/runs/48702046309) | `koroshine` |
| [うちかえる #47](https://github.com/chameleonjp-lab/uchikaeru/pull/47) | PR `2e6a47a4820e` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/uchikaeru/actions/runs/48703071764) | `uchikaeru` |
| [カニジャン #22](https://github.com/chameleonjp-lab/kanijan/pull/22) | PR `8e35bbd77ef4` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/kanijan/actions/runs/48703205749) | `kanijan` |
| [ジョーバ #17](https://github.com/chameleonjp-lab/johba/pull/17) | PR `5e80c8be2204` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/johba/actions/runs/48704429866) | `johba` |
| [マロン飛行 #20](https://github.com/chameleonjp-lab/maron_hikou/pull/20) | PR `9b686021400e` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/maron_hikou/actions/runs/48704913185) | `maron_hikou` |
| [ヒトを許すな！ #16](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/16) | PR `d7e013e110a9` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/hito_wo_yurusuna/actions/runs/48706823195) | `hito_wo_yurusuna` |
| [尊厳を賭けようか #21](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/pull/21) | PR `229421311c6f` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/songen_wo_kakeyouka/actions/runs/48567929524) | `songen_wo_kakeyouka` |
| [ベク取る #13](https://github.com/chameleonjp-lab/bekutoru/pull/13) | PR `b5a98d0dcd39` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/bekutoru/actions/runs/48569028153) | `bekutoru` |
| [夢を見たんだけどさ #12](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/pull/12) | PR `8943a475390b` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/yume_wo_mitandakedosa/actions/runs/48645863304) | `yume_wo_mitandakedosa` |
| [暇つぶし #14](https://github.com/chameleonjp-lab/himatubushi/pull/14) | PR `8af7cbac28da` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/himatubushi/actions/runs/48708733246) | `nayuta_no_himatsubushi` |
| [リキッドリバーシ #41](https://github.com/chameleonjp-lab/liquid_reversi/pull/41) | PR `748f3515b868` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48710777850) | `liquid_reversi` |
| [カメレオる #64](https://github.com/chameleonjp-lab/chameleol/pull/64) | PR `1a0bf1d801a5` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/chameleol/actions/runs/48625965934) | `chameleol` |
| [マスメン #83](https://github.com/chameleonjp-lab/masumen/pull/83) | PR `0945b2f25258` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/masumen/actions/runs/48709771027)・[成功 2](https://github.com/chameleonjp-lab/masumen/actions/runs/48709771001) | 旧台帳なし（対象台帳を参照） |
| [サバサバ #76](https://github.com/chameleonjp-lab/sabasaba/pull/76) | PR `a989e8c423dc` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48709777834)・[成功 2](https://github.com/chameleonjp-lab/sabasaba/actions/runs/48709777825) | `sabasaba_normal`、`sabasaba_endless` |
| [サイノメ #99](https://github.com/chameleonjp-lab/sainome/pull/99) | PR `74503ad52ca5` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/sainome/actions/runs/48709787780) | `sainome_300_seconds` |
| [トマトオク #50](https://github.com/chameleonjp-lab/tomatooku/pull/50) | PR `3192617f5d8b` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/tomatooku/actions/runs/48712697709) | `tomatoku_competition_v1` |
| [イロナラベ #43](https://github.com/chameleonjp-lab/ironarabe/pull/43) | PR `a84dbb19d47e` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/ironarabe/actions/runs/48661880273) | `ironarabe` |
| [ビンカラビン #26](https://github.com/chameleonjp-lab/binkarabin/pull/26) | PR `835ec0814114` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/binkarabin/actions/runs/48705080812) | `binkarabin` |
| [トレメシ #27](https://github.com/chameleonjp-lab/toremeshi/pull/27) | PR `7cf9198d1b66` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/toremeshi/actions/runs/48705278144) | `toremeshi` |
| [3度一致 #15](https://github.com/chameleonjp-lab/sandoicchi/pull/15) | PR `211675c1722c` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/48705423917) | `sandoicchi` |
| [熊のFP探し #18](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/18) | PR `08514b0938e0` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/actions/runs/48705343258) | `kuma_no_fpsagashi` |
| [間違いみっけ #13](https://github.com/chameleonjp-lab/matigaimikke/pull/13) | PR `c1a228464bb7` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/matigaimikke/actions/runs/48705572198) | `machigai_mikke_easy`、`machigai_mikke_hard`、`machigai_mikke_super_hard` |
| [絵文字拾い #15](https://github.com/chameleonjp-lab/emojihiroi/pull/15) | PR `17c17ab3c0a4` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/emojihiroi/actions/runs/48706414716) | `emojihiroi` |
| [仕分けざる #13](https://github.com/chameleonjp-lab/shiwakezaru/pull/13) | PR `6d3f73aa8e59` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/shiwakezaru/actions/runs/48706546969) | `shiwakezaru` |
| [子供デモ解けちゃう #16](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/16) | PR `15e1f8d21615` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/kodomodemo_toketyau/actions/runs/48707320879) | `kodomo_demo_tokechau` |
| [上手に描けるかな？ #12](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/12) | PR `a671940b1522` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/jouzunikakerukana/actions/runs/48708038412) | `jouzuni_kakerukana` |
| [イロアテ #20](https://github.com/chameleonjp-lab/iroate/pull/20) | PR `91732c7ff106` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/iroate/actions/runs/48666510716) | `iroate` |
| [エレベータージャンプ #38](https://github.com/chameleonjp-lab/elevator_jump/pull/38) | PR `1a76bd20c66e` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/elevator_jump/actions/runs/48709612504) | `elevator_jump_normal_ej6_lift5`、`elevator_jump_hard_ej6_lift5` |
| [ハナビン #79](https://github.com/chameleonjp-lab/hanabin/pull/79) | PR `660b14043316` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/hanabin/actions/runs/48709881260)・[成功 2](https://github.com/chameleonjp-lab/hanabin/actions/runs/48709881262) | 旧台帳なし（対象台帳を参照） |
| [サイスピ #28](https://github.com/chameleonjp-lab/saisupi/pull/28) | PR `13123c5f57c7` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/saisupi/actions/runs/48711551192) | 旧台帳なし（対象台帳を参照） |
| [パリパリ #31](https://github.com/chameleonjp-lab/paripari/pull/31) | PR `cf9fd299abe5` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/paripari/actions/runs/48709933867) | `paripari` |
| [取ればいいのよ #15](https://github.com/chameleonjp-lab/torebaiinoyo/pull/15) | PR `ff4a38543a45` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/torebaiinoyo/actions/runs/48706573780) | `toreba_iinoyo` |
| [目押しを制す #16](https://github.com/chameleonjp-lab/meoshi_wo_seisu/pull/16) | PR `a8c439ff47f0` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/meoshi_wo_seisu/actions/runs/48706626875) | `meoshi_wo_seisu_normal`、`meoshi_wo_seisu_hard` |
| [負けたらお前のせいだから #15](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/15) | PR `9dc92e223286` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/actions/runs/48707176470) | `maketara_omae_no_sei_dakara` |
| [あなたの1秒って #15](https://github.com/chameleonjp-lab/anatano_1byou/pull/15) | PR `206d42c84c96` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/anatano_1byou/actions/runs/48707640681) | `anatano_1byou` |
| [充電ｶﾞｯ #15](https://github.com/chameleonjp-lab/juuden_ga/pull/15) | PR `07b02bfbc62b` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/juuden_ga/actions/runs/48707655992) | `juden_ga` |
| [水滴キャッチ #18](https://github.com/chameleonjp-lab/suitekicatch/pull/18) | PR `c5ef9a9c868b` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/suitekicatch/actions/runs/48708068258) | `suiteki_catch` |
| [虎に優しく #17](https://github.com/chameleonjp-lab/toraniyasashiku/pull/17) | PR `3ea61757bdc4` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/48708746482) | `torani_yasashiku` |
| [お年玉チンチロ #19](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/19) | PR `794f0433c5d3` | 成功実行あり： [成功 1](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48708998622) | `otoshidama_chinchiro` |

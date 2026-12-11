# 開始記録：配備と隔離検証を分けた追加照合（2026-12-11 08:55 JST）

[06:55の実フロー調査](33_start_count_real_flow_20261211.md)を置き換えず、マージ後の配備が確認できた3作品と、未配備の共通部品・先行候補を分けて記録する。作品全体の母数や完了数は変更しない。

| 対象 | コミット | 隔離試験の観測 | GitHub Pages |
| --- | --- | --- | --- |
| メジェド神は守ってる [#29](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/29) | `55ee8f59ef61dfdc9ecb6fa20bb4bc9ff10b5794` | [実再送経路](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48566920196/job/149224120138)：Chromium・WebKit。2件の一部受理後にOFFで再訪し、未受理1件だけ継続。 | [配備成功](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48566920196/job/149224565787) |
| ジャングルジム鬼ごっこ [#20](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/20) | `1386cd2a4c141f8be0f837266c0efb79e20fd820` | [同一SHAの別ワークフロー](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48566946265/job/149224219615)：Chromium・WebKit。通常・ハード・鬼ハードの保存済み元ID・元JST日をOFFで復旧。 | [配備成功](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48566940437/job/149224459912)。検査側のdeployはskipped。 |
| イヌボー [#55](https://github.com/chameleonjp-lab/inubo/pull/55) | `ccfcf98f994d6e4b3a1bfc54d6b4044ebf08b8e1` | [Chromiumのログ](https://github.com/chameleonjp-lab/inubo/actions/runs/48566907499/job/149224076217)：新規割り当て停止中にIndexedDBだけに保管した元IDのみ新経路で復旧。新規開始は旧経路。 | [配備成功](https://github.com/chameleonjp-lab/inubo/actions/runs/48566907499/job/149225669313)。iPhoneテスト用ビルドはskipped。 |
| 実験場 [#184](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/184) | `02b67966c47fe2665da5619fb1209c42b9439504` | [最新成功](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48669741782)。早い復帰・前面化・再接続を模擬し待機時間と一回受理を確認。別ケースでChromiumの実BFCache復元も確認。 | PRのみ、未配備。 |
| ギャラクシーシャーク先行候補 [実験場 #182](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/182) | `3420f6d9a00c93f53497d3e8ecccbf8765cc2c97` | [再現資料](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/3420f6d9a00c93f53497d3e8ecccbf8765cc2c97/docs/chameleonjp-lab/28_batch_first_pilot_galaxy.md)と[標準CI成功](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48675331394)。配備版の開始ボタンから隔離DBへ旧1＋新2、同日・日またぎ・月またぎで3回。名前付き結果のみ模擬。 | ゲームの元版は配備済み。実験場の候補と受付方式は未配備・未有効化。 |

上のPages配備成功は、開始方式の本番切り替えやSupabaseの受理を示さない。費用、本番負荷、iPhone Safari実機は未確認。新規受付設定を変更せず、旧記録と未受理記録は残す。

## 10:15 JST：未マージの再送修正を追加照合

ここから下はPRの隔離結果。上段の配備済み作品数には加えない。長時間の指定は試験時計で進め、サーバーへの実送信や実機測定をしていない。

| PR | 検査したコミット・CI | 隔離で確認した範囲 |
| --- | --- | --- |
| [サンタ #45](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/45) | `4bb484f4b603e6310cf407a734c4cda064ad736e`、[Chromium](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/48687395250/job/149653620894)・[WebKit](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/48687395250/job/149653621120)成功 | 旧受付は2タブの待機中に送信3→1。HTTP指定を守り、開き直し後に元IDで2件受理。新受付もJSTをまたいで元の連番と日付を再送。実結果画面の呼び出しを隔離し、スコア送信だけを待ち、開始応答を待たないことを確認。 |
| [ツナワタル #32](https://github.com/chameleonjp-lab/tsunawataru/pull/32) | `9a227cb978fe302620ec2ed37e594cdabe8cd530`、[開始再送を実行したChromeジョブ](https://github.com/chameleonjp-lab/tsunawataru/actions/runs/48684277541/job/149642977601)成功 | 匿名旧受付が600秒待機後にページを開いたまま自動再送。期限前の再訪と期限直後の2タブ同時復帰でも各IDは一度だけ受理。名前付き結果通信の契約維持。Pages成果物はChromium・WebKitとも成功だが、この開始再送のログはChrome。 |
| [メジェド神 #30](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/30) | `60f115be287edb0160b159616ec4b9f11186e3a2`、[Chromium・WebKitの受理控えテスト](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48686418545)成功 | まとめ受付の600秒（429）／指定時刻（503）を守る。ヘッダーがブラウザから不可視なら既存30秒、同時復帰の2タブで再送は1回。元のJST日・IDを維持。 |

これらの修正で既定OFFは変えていない。実際の本番ゲートウェイが待機ヘッダーを返すか、ブラウザに公開しているかは未確認。旧受付の元IDを保つことと、本番で遅延した旧受付の統計が元日時に帰属することは別。

## 11:30 JST：実画面での開始境界、配備後の検査

| PR | 固定版と根拠 | 判定 |
| --- | --- | --- |
| [ゴリラ豪雨 #26](https://github.com/chameleonjp-lab/goriragouu/pull/26) | `d07e2b06077b88e1d031daad4f8d08177e34a6ed`： [CI](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48566869525) と [現行Pages配備](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48566867889) 成功。別の [Actions配備](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48566869704/job/149226357310) はテスト成功後、`Pages gate: legacy publishing source.` で停止。 | 本編開始・中断・再開の隔離検査と実際のブランチ配備は成功。別Actionsの停止理由は本番Supabaseでもテスト失敗でもない。設定変更なし。 |
| [尊厳を賭けようか2 #29](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/29) | `72df2107ff5eeebe689f7ac1d1cb21df2fd6e5cb`：[ブラウザ検査とPages配備](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/48566893204) 成功。 | 端末の開始控えの保全と配備まで。本番受理を確認した意味ではない。 |
| [コロシャイン #31](https://github.com/chameleonjp-lab/koroshine/pull/31) | `cd47e120538c284927a91211fc741fcd1cfc4ac4`：[検査とPages配備](https://github.com/chameleonjp-lab/koroshine/actions/runs/48566836399) 成功。 | 実画面の開始・再送回復の隔離検証と配備まで。 |
| [カコマレ #54](https://github.com/chameleonjp-lab/kakomare/pull/54) | `3525e345becccf8381efafda065e33e548ecadfa`：[ビルド・配備](https://github.com/chameleonjp-lab/kakomare/actions/runs/48566857171) 成功。 | 途中からの再開を新しい開始にしない。 |
| [カコマレ #55](https://github.com/chameleonjp-lab/kakomare/pull/55) | `bf7354e53043e110a58368bee9006a90d3bf3e64`：[Chromium／WebKit実画面を含むCI](https://github.com/chameleonjp-lab/kakomare/actions/runs/48695949651/job/149683149518) 成功、未配備。 | 普段の匿名でカウントダウン中断0・新しい戦闘1。初回import失敗後も元IDで既存V1へ引渡。名前付き・V2の既定OFFは維持。 |
| [ファイトフライト #43](https://github.com/chameleonjp-lab/faitofuraito/pull/43) | `095a754a22f50005113f96ec1e27260cf6dd0331`：[全CI](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48692779371) 成功、未配備。 | 匿名の通常／かんたんで429・503の指定前送信0。指定後、操作なしで元データを再送する隔離追加試験を通過。 |
| [ジャングルジム鬼ごっこ #21](https://github.com/chameleonjp-lab/junglegym_onigokko/pull/21) | `ade90b9064daa80e244e90458dddfeb4d6f27919`：[Chromium／WebKit](https://github.com/chameleonjp-lab/junglegym_onigokko/actions/runs/48690552319) 成功、未配備。 | 旧ブラウザのタイムアウト代替、通常・ハードの期限待ちと鬼ハードの独立受理、期限時の2タブ復帰を隔離確認。 |

いずれも本番DBへの通信・受付設定の変更はしていない。公開方式の切り替えと受理方式の切り替えは別の承認・作業。

## 12:15 JST：保存・取込みの同時障害と再訪2タブ

次の4件はPR上の隔離検証結果であり、配備一覧・全体集計の完了数には加えない。

| PR | コミット／成功した CI | 今回確認できた範囲 |
| --- | --- | --- |
| [尊厳を賭けようか2 #30](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/pull/30) | `6aebd1bec9359cfc61f58f0f39e8365eaf5b5051`／[ブラウザログ](https://github.com/chameleonjp-lab/songen_wo_kakeyouka2/actions/runs/48700784155/job/149699568321) | 共通部品の初回読込とLocalStorageが同時に失敗。IndexedDBから再訪時に元ID・日時を保って回収。2タブへの所有権競合もChromium・WebKitで確認。 |
| [コロシャイン #32](https://github.com/chameleonjp-lab/koroshine/pull/32) | `5b44df41787cf3f3298441275903347ed911ab60`／[ブラウザログ](https://github.com/chameleonjp-lab/koroshine/actions/runs/48702046309/job/149703839181) | 2タブが同じ控えを読み、後のタブが先行タブの確定後に進む順序。隔離で引き渡し2→1。途中で変わった控えを残すこともChromium・WebKitで確認。 |
| [うちかえる #47](https://github.com/chameleonjp-lab/uchikaeru/pull/47) | `2e6a47a4820e760337d03d286bba5d943396eaed`／[ブラウザログ](https://github.com/chameleonjp-lab/uchikaeru/actions/runs/48703071764/job/149707347680) | 2タブ・控え置換・一時読込エラーをChromium・WebKitで検査。一時障害では削除せず、再読込後に旧日付の控えを1回引き渡す。 |
| [カニジャン #22](https://github.com/chameleonjp-lab/kanijan/pull/22) | `8e35bbd77ef41a8bbe8c51c35ef7657e9db5c19b`／[ブラウザログ](https://github.com/chameleonjp-lab/kanijan/actions/runs/48703205749/job/149707675884) | 実IndexedDBを使う2タブ検査、控え置換・一時読込エラー、元のID・開始日時の保全をChromium・WebKitで確認。 |

引き渡し2回の再現は本番集計が2回増えた証拠ではない。Web Locksがない環境での同時引き渡しを一回に制限できる証拠や、本番Supabaseの受理・iPhone実機を示す証拠としては扱わない。どのPRも受付の新規有効化ではない。

## 12:30 JST：別作品への再訪2タブ検査の展開

実ブラウザ検査（ChromiumとWebKit）で以下を確認。すべて未配備PRの記録。最新コミットを変えた場合は該当する検査からやり直す。

| PR | 検査したコミット・ログ | 追加確認 |
| --- | --- | --- |
| [カコマレ #55](https://github.com/chameleonjp-lab/kakomare/pull/55) | `5536973d1994e90a557fdcbbf68a0192fb5e57a4`／[CIログ実行](https://github.com/chameleonjp-lab/kakomare/actions/runs/48703619502/job/149709190405) | 配布ゲームの匿名ルートを2つのタブで開き、読み込み待ちとACKの前後逆転を確認。V2はOFF。 |
| [ジョーバ #17](https://github.com/chameleonjp-lab/johba/pull/17) | `5e80c8be2204bd9a15d79d68da1cebd6ff4d4959`／[CIログ実行](https://github.com/chameleonjp-lab/johba/actions/runs/48704429866/job/149711875537) | 実IndexedDBで再訪2タブ、一時読取失敗と再送、別データ保全。 |
| [マロン飛行 #20](https://github.com/chameleonjp-lab/maron_hikou/pull/20) | `9b686021400e52d9f2e0169f0075bf8fad4953c1`／[CIログ実行](https://github.com/chameleonjp-lab/maron_hikou/actions/runs/48704913185/job/149713530577) | 実IndexedDBで再訪2タブ、一時読取失敗と再送、別データ保全。 |
| [ビンカラビン #26](https://github.com/chameleonjp-lab/binkarabin/pull/26) | `835ec08141143dd72a4b87dfe11cc2ce555bbb5f`／[CIログ実行](https://github.com/chameleonjp-lab/binkarabin/actions/runs/48705080812/job/149714085313) | 実IndexedDBで再訪2タブ、一時読取失敗と再送、別データ保全。 |
| [トレメシ #27](https://github.com/chameleonjp-lab/toremeshi/pull/27) | `7cf9198d1b66d7ced4c9b4de060ca4276e4f1921`／[CIログ実行](https://github.com/chameleonjp-lab/toremeshi/actions/runs/48705278144/job/149714750149) | ゲームが読み込む共通JSモジュールの隔離、元ID・日時の保全。 |
| [熊のFP探し #18](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/pull/18) | `08514b0938e0b7011b2fb06f9e11394184b3aa9e`／[CIログ実行](https://github.com/chameleonjp-lab/kuma_no_fpsagashi/actions/runs/48705343258/job/149714971256) | 実IndexedDBで再訪2タブ、一時読取失敗と再送、別データ保全。 |
| [3度一致 #15](https://github.com/chameleonjp-lab/sandoicchi/pull/15) | `211675c1722c07c24e912dff9930586dce651829`／[CIログ実行](https://github.com/chameleonjp-lab/sandoicchi/actions/runs/48705423917/job/149715240443) | 実IndexedDBで再訪2タブ、一時読取失敗と再送、別データ保全。 |
| [間違いみっけ #13](https://github.com/chameleonjp-lab/matigaimikke/pull/13) | `c1a228464bb7f7b047b3e26d188f5a380b39ed9f`／[CIログ実行](https://github.com/chameleonjp-lab/matigaimikke/actions/runs/48705572198/job/149715747409) | イージー／ハード／超ハードすべてで開始控え競合を確認。 |

元の受付設定は変更していない。ここで測定したのはゲームから共有部品への引き渡しの回数であり、実データの受付件数・iPhone実機・実際の通信量ではない。

## 12:55 JST：同時障害からの回復と混雑時の再送

以下は非公開の隔離入力・テスト通信で検証したPR。端末保全の行はChromiumとWebKitの実ブラウザ、通信単体の行は実際の送信関数を呼ぶ隔離試験。公開済み・本番受理済みの件数には加えない。

| PR | 検査したコミット・ログ | 追加確認 |
| --- | --- | --- |
| [絵文字拾い #15](https://github.com/chameleonjp-lab/emojihiroi/pull/15) | `17c17ab3c0a449fb462a03b2e748559b971cb029`／[CIログ](https://github.com/chameleonjp-lab/emojihiroi/actions/runs/48706414716/job/149718621513) | 控えの差し替え、読み取り失敗後に同じIDで回復。 |
| [仕分けざる #13](https://github.com/chameleonjp-lab/shiwakezaru/pull/13) | `6d3f73aa8e59bc382cf35a4cc60856684522268c`／[CIログ](https://github.com/chameleonjp-lab/shiwakezaru/actions/runs/48706546969/job/149719082548) | IndexedDBとLocalStorageの両方で先に確定した控えを再送しない。 |
| [取ればいいのよ #15](https://github.com/chameleonjp-lab/torebaiinoyo/pull/15) | `ff4a38543a45d53ab4a2c1b19d13f0e75b7299d8`／[CIログ](https://github.com/chameleonjp-lab/torebaiinoyo/actions/runs/48706573780/job/149719156152) | 再訪2タブと控え置換・読み取り失敗からの回復。 |
| [目押しを制す #16](https://github.com/chameleonjp-lab/meoshi_wo_seisu/pull/16) | `a8c439ff47f0ddddaaaa5fa3430cde916207c5d4`／[CIログ](https://github.com/chameleonjp-lab/meoshi_wo_seisu/actions/runs/48706626875/job/149719328489) | 通常／ハードの両方で再訪2タブ。 |
| [ヒトを許すな！ #16](https://github.com/chameleonjp-lab/hito_wo_yurusuna/pull/16) | `d7e013e110a9f21de626ed282272c975d7d9a5b1`／[CIログ](https://github.com/chameleonjp-lab/hito_wo_yurusuna/actions/runs/48706823195/job/149719995378) | IndexedDBとLocalStorageの両方で再訪2タブ。 |
| [負けたらお前のせいだから #15](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/pull/15) | `9dc92e2232864bcb62c0e51e265c68fc638c2f9d`／[CIログ](https://github.com/chameleonjp-lab/maketara_omaenoseidakara/actions/runs/48707176470/job/149721179267) | 保存・読込の同時障害、再訪、30件制限と後続繰り送り。 |
| [子供デモ解けちゃう #16](https://github.com/chameleonjp-lab/kodomodemo_toketyau/pull/16) | `15e1f8d21615f79cf53a6586b740986aa8b8a64b`／[CIログ](https://github.com/chameleonjp-lab/kodomodemo_toketyau/actions/runs/48707320879/job/149721675525) | 同時障害と再訪2タブ、元ID・JST日時保全。 |
| [あなたの1秒って #15](https://github.com/chameleonjp-lab/anatano_1byou/pull/15) | `206d42c84c96486fa757f4f7c6d3441e4e45c37f`／[CIログ](https://github.com/chameleonjp-lab/anatano_1byou/actions/runs/48707640681/job/149722734177) | 同時障害と再訪2タブ、元ID・JST日時保全。 |
| [充電ｶﾞｯ #15](https://github.com/chameleonjp-lab/juuden_ga/pull/15) | `07b02bfbc62b755a3268b3adde253730e26877e2`／[CIログ](https://github.com/chameleonjp-lab/juuden_ga/actions/runs/48707655992/job/149722783286) | 同時障害と再訪2タブ、元ID・JST日時保全。 |
| [暇つぶし #14](https://github.com/chameleonjp-lab/himatubushi/pull/14) | `8af7cbac28da8a800d5f91309fe8b3b4346fb12f`／[CIログ](https://github.com/chameleonjp-lab/himatubushi/actions/runs/48708733246/job/149726395179) | 候補の整合性SHAを確認し再検査。既存の30件制限と元日付を維持。 |
| [上手に描けるかな？ #12](https://github.com/chameleonjp-lab/jouzunikakerukana/pull/12) | `a671940b15225f1d127f4f808ff49060364dfcc9`／[CIログ](https://github.com/chameleonjp-lab/jouzunikakerukana/actions/runs/48708038412/job/149724051618) | 同時障害と再訪2タブ、元ID・JST日時保全。 |
| [虎に優しく #17](https://github.com/chameleonjp-lab/toraniyasashiku/pull/17) | `3ea61757bdc4dbaa8c5e47322f892a2d7edbd13e`／[CIログ](https://github.com/chameleonjp-lab/toraniyasashiku/actions/runs/48708746482/job/149726436567) | 候補の整合性SHAと、同時障害から再訪後に一度だけ回復することを確認。 |
| [水滴キャッチ #18](https://github.com/chameleonjp-lab/suitekicatch/pull/18) | `c5ef9a9c868be6356e1ac44845eca8a102f5834b`／[CIログ](https://github.com/chameleonjp-lab/suitekicatch/actions/runs/48708068258/job/149724153075) | 同時障害と再訪2タブ。実ゲームの旧受付指定を維持。 |
| [トマトオク #50](https://github.com/chameleonjp-lab/tomatooku/pull/50) | `e03e2ab2deb3b524754453e26be70a4acf09cab8`／[CIログ](https://github.com/chameleonjp-lab/tomatooku/actions/runs/48708788464/job/149726571024) | 匿名の隔離テストで小数時刻の控え・600秒待機・本文停止・別タブの新規開始を検査。 |
| [お年玉チンチロ #19](https://github.com/chameleonjp-lab/otoshidama_chinchiro/pull/19) | `794f0433c5d3640c42621ac168cb237385b08b0e`／[CIログ](https://github.com/chameleonjp-lab/otoshidama_chinchiro/actions/runs/48708998622/job/149727267992) | 隔離した送信関数で429の秒、503の日付、本文停止を検査。 |

実機iPhoneと本番Supabaseは未確認。既存の開始ルートとランキングを維持し、更新したハッシュはPR候補の現物との照合値であり、公開許可や本番受理を示さない。


## 14:49 JST：実画面・再送期限・タブ間の引き渡し

| 作品 | 版と隔離検査 | 実際に確かめたこと | 本番で未確認の点 |
| --- | --- | --- | --- |
| リキッドリバーシ | [#41](https://github.com/chameleonjp-lab/liquid_reversi/pull/41) `748f3515b868`・[CI](https://github.com/chameleonjp-lab/liquid_reversi/actions/runs/48710777850) | 配布画面相当で3テーマの開始とオンライン再戦を確認。同一ラウンドを2タブから扱っても同じID。対戦操作・ルーム再利用も合格。 | DB受理、古い別IDの照合、物理端末。 |
| ゴリラ豪雨 | [#27](https://github.com/chameleonjp-lab/goriragouu/pull/27) `6eb8bc452072`・[CI](https://github.com/chameleonjp-lab/goriragouu/actions/runs/48715775828) | 両ブラウザ。IDB控えを先に渡した別タブがあれば遅いタブは送らない。控えが変わった場合は旧内容を送らず変更後の控えを保存。 | 旧公開設定は変更なし。DB受理、物理端末。 |
| ファイトフライト | [#43](https://github.com/chameleonjp-lab/faitofuraito/pull/43) `db40c2ec6cc4`・[CI](https://github.com/chameleonjp-lab/faitofuraito/actions/runs/48717732752) | 両ブラウザで通常・易しいの実画面、開始1、再オープン後に期限まで待機。同じ開始IDを再送。新方式候補の停止応答は隔離単体検査。 | 新方式の本番有効化、DB受理、物理端末。 |
| 尊厳を賭けようか3 | [#47](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/pull/47) `e96f5ec29f94`・[CI](https://github.com/chameleonjp-lab/songen_wo_kakeyouka3/actions/runs/48720436685) | 旧オンライン受付の待機を隔離ワーカー検査。待機中でも別試合の確定済み結果は送信可能。同じ試合の未受理開始がある結果を先送しない。 | 本番ワーカー配備、DB受理、物理端末。 |
| メジェド神は守ってる | [#30](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/30) `307a9d861e70`・[CI](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48722630448) | 両ブラウザの受付差し替えで旧開始の429／503、再オープン、手動の結果処理と自動再送を確認。期限前は送らず、期限時に元IDで開始→結果。 | DB受理、物理端末。この旧受付のテストから日別の本番集計日は判断しない。 |


## 15:09 JST：3種別の開始と遅延応答を追加確認
- 派遣のサンタクロース [#45](https://github.com/chameleonjp-lab/haken_no_santaclaus/pull/45) `822ee6cef3ed` の [CI](https://github.com/chameleonjp-lab/haken_no_santaclaus/actions/runs/48724299928)：実画面のレンタルで小型・中型・大型を選び、実際の開始にだけ1件、3種別とIDが一致しIDの重複なし。選び直し、途中終了、再選択画面は増えない。両ブラウザ。端末の控えを検証したものでDBの計上ではない。
- メジェド神 [#30](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/pull/30) `5506136b224d` の [CI](https://github.com/chameleonjp-lab/medjedshin_ha_mamotteru/actions/runs/48725701268)：別タブの結果確定後に旧開始の遅延503が返っても、控えが復活せず、期限後の余計な送信なし。真に未送信の控えは繰り返し規定の待機を守る。両ブラウザの隔離通信。旧版の再送が本番で二重計上されたとする結果ではない。


## 15:50 JST：共通部品の「戻る」と再読み込みを区別
共通部品 [#184](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/184) `ff64a74bd717` の [CI](https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/48729987186) は合格。読み込み失敗・早い復帰・遅い復帰・前面化・通信復帰の5場合を、縦画面相当の隔離Chromium/WebKitで合計10件確認。期限より前には送らず、最初の開始ID・元のJST日付・同じ送信元の合計1で保全し、受理後の追加送信なし。
- 実際に履歴を「戻る」別試験：Chromiumは `pageshow.persisted=true` と同じページ印で復帰を確認した。先に別タブが受理した古い合計の加算は0、新しい翌日分のみ+1。WebKitでは新しいページ印になったため再読み込み対照のみ合格。成功した人工復帰イベントをWebKitの実履歴キャッシュ復帰の証拠にしない。
- 送信先はすべて隔離。物理iPhone Safari、本番Supabase、新方式の有効化は未確認。#184 は未マージ。


## 16:20 JST：文字数魔法の再訪時バックログ
[文字数魔法 #19](https://github.com/chameleonjp-lab/mojisu_mahou/pull/19) `e07f5c194bd4` の [CI](https://github.com/chameleonjp-lab/mojisu_mahou/actions/runs/48734924566) が合格。Chrome・WebKitの双方で、LocalStorageだけの控えとIndexedDB混在の控えを事前に置いて実際にページを開いた。初回応答を保留しても開始送信は最大4件、後続は4件・1件。未来期限の開始と、その開始を待つ結果は対象外。実ゲーム操作では呪文準備0、名前あり・なしの実対戦でそれぞれ開始1、名前付きだけ旧ランキング受付にも1。バッチの本番移行、DB集計、物理端末は未確認。

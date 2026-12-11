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

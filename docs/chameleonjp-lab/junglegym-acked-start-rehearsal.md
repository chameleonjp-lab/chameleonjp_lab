# ジャングルジム鬼ごっこ：開始受付と結果送信の並行検査

この試作は既存のテストにのみ追加し、ゲーム・公開用処理・DBは変更しない。

- 比較対象: ゲームの [送信処理](https://github.com/chameleonjp-lab/junglegym_onigokko/blob/f15e17381dbce12952209cd50eaf7421b92d05bc/assets/js/ranking.js#L252-L327)、実験場の [受付SQL](https://github.com/chameleonjp-lab/chameleonjp_lab/blob/e3f22a6fd3bfa1f58ebf937465ff611081408710/docs/chameleonjp-lab/sql/junglegym-ranking-v1.sql#L32-L72)。
- 現行コードを隔離した通信先で照合すると、オフライン開始3件と名前付き結果2件の再開で、結果前の再確認により開始要求は5件。受理は元IDで3件。保留中の開始と結果は別キーなので、最初の返事が届く前にも2回目の開始要求を送った。
- 試作では保管キーを混ぜず、同一プレイの送信順を一つのロックで制御。結果側は、選手・モード・名前・IDすべてに対する確実な受理がある場合だけ開始を省く。旧控え・読取失敗は未確認として既存経路を保つ。
- 結果の false は、未登録のほか別の結果がすでにある場合などを含む。「開始がない」とは断定せず、開始を省いた場合だけ元IDで1回の再確認を試す。通信例外は再試行判断を呼出し側に返す。結果を上書きしない。
- 再実行: `node --test scripts/test-junglegym-acked-start-rehearsal.mjs`。Node検査のポートとロックは隔離スタブ。加えて `node scripts/test-junglegym-acked-start-browser.mjs` で、テスト用の通信先だけを使い、別タブのロック順と実IndexedDBの書き込み確定・中断を検査する。実機・実ゲーム内の競技・本番受付・新しい送信経路・サーバー負荷と料金は確認していない。

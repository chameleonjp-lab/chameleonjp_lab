# 公開先を切り替えるときの確認

この手順書と検査は公開先を変更しません。対象は実験場と `games.json` の55作品です。作品一覧にない置き配トラップも、すでに共有されたリンクから開けることを確認します。個別に別ドメインを使うサイトと Codeberg の過去のリンクは別に確認します。

公開には GitHub Pages を使います。Cloudflare はドメインの接続設定に使い、置き配トラップ用の別サイトは再作成しません。新ドメインが未接続の間は、旧サイトの検査だけで準備を進めます。

## 切り替え前

1. [未送信の確認に対応した版](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/207)を含む公開候補を用意し、旧サイトへ反映します。`records-before` はこの版の7ファイルと公開中の内容を照合します。画面が開けても旧版なら停止します。[引き継ぎ画面](https://chameleonjp-lab.github.io/chameleonjp_lab/records/?lang=ja)を普段遊ぶ iPhone の Safari で直接開き、未送信分を確認し、保存したファイルを選び直して件数を照合します。必須の進行記録に問題があれば旧サイトを維持します。保存ファイルは公開しません。
2. 旧サイトで周知と保存の時間を確保します。ドメインを変えると旧サイトの保存領域は新サイトから読めません。自動転送が始まってからでは旧サイトで書き出せない可能性があります。
3. 公開中の版、元のドメイン設定と接続先を記録し、下の検査で旧サイトの全55件を確認します。実験場の公開中の作品と検査一覧に増減があれば照合し直します。
4. 入口の GitHub Pages 設定とドメイン所有確認の状態を確かめます。新ドメインがまだ別のサイトに接続されている場合、ここで止めます。特に新しい入口や実験場が旧サイトに戻す設定のまま、旧サイトから逆向きの転送を始めると、両方を行き来し続けるおそれがあります。旧サイトがそのまま使えるうちに各作品の公開版も確かめます。

```sh
python3 scripts/domain-transfer/check-links.py rehearse
python3 scripts/domain-transfer/check-links.py records-before
python3 scripts/domain-transfer/check-links.py before --check-sharing
```

## 各作品の検索用・共有用のアドレスを準備する

各作品に公開先を選ぶ設定があれば、それを使って生成します。例として、カメレオるの動作用の設定は `KAMEREORU_PUBLIC_URL` です。設定のない作品で公開用の HTML に旧アドレスが残る場合は、次の方法で比較用のコピーを作れます。入力には最新の公開候補を使います。

```sh
python3 scripts/domain-transfer/test-prepare-page.py
python3 scripts/domain-transfer/prepare-page.py to-new porch_pirate index.html new.html
python3 scripts/domain-transfer/prepare-page.py to-old porch_pirate new.html restored.html
cmp index.html restored.html
```

既存のファイルは上書きしません。HTML の先頭にある検索用 URL、共有用 URL、紹介画像のアドレスだけを変更します。別作品のアドレスや必須項目の欠落を見つけたときは停止します。動作用の設定、ゲーム内のリンクや共有文、サイトマップ、通信先は変更しません。結果は各作品の公開手順で検査し、新しい接続先が有効になってから反映します。コピー作成だけでは公開されず、個別の公開処理が元の設定のままだと次回更新で旧 URL に戻ります。

## 本人が切り替えを決めた後

[GitHub の手順](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)に従い、アカウントの入口サイトで先に独自ドメインを指定し、次に Cloudflare で接続します。所有確認用の TXT は残します。[入口の設定は原則ほかの公開作品にも及びます](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages)。1作品だけ試すためには使えません。証明書、暗号化、www からの転送、入口と実験場を確認します。

新しい入口、実験場、引き継ぎ画面の3ページは、それぞれのアドレスで直接表示できることを確認します。`entrances` は転送をたどらず、旧サイトに戻る設定を `returns_to_old` で知らせます。`records-after` は切り替え前と同じ公開候補の7ファイルを新ドメインで照合します。1作品の直接確認では残りの作品や過去のリンクの合格にはなりません。

```sh
python3 scripts/domain-transfer/check-links.py entrances
python3 scripts/domain-transfer/check-links.py records-after
python3 scripts/domain-transfer/check-links.py direct --game porch_pirate --check-sharing
python3 scripts/domain-transfer/check-links.py direct
python3 scripts/domain-transfer/check-links.py after
```

- 新しい公開先が使えることを確認してから実験場のリポジトリ変数 `LAB_PUBLIC_ORIGIN` を `https://chameleonjp.com` にします。未指定時は `https://chameleonjp-lab.github.io` です。末尾のスラッシュや www を付けると検査で停止します。両方の公開処理が同じ値を使います。設定前に開始した公開処理が残っていないか確認します。
- main で「Publish public play counts」を実行して公開し、次の定時更新後も実験場の共有先、検索用 URL、サイトマップを確かめます。「Validate experiment lab」の手動実行だけでは公開されません。この変数は個別作品の設定には影響しません。各作品の検索用 URL、共有文、画像をその作品の公開手順で確認します。
- 最後に `python3 scripts/domain-transfer/check-links.py after --check-sharing` を実行します。自動転送、作品名、検索用 URL、投稿先 URL、紹介画像の参照先を検査します。画像そのものの読み込み、実際の画面、過去の投稿、難易度や部屋番号を含むリンクは別途確認します。転送に失敗した場合は未知の転送先にアクセスしません。
- iPhone で復元後にゲームを開きます。全作品で起動、実験場への移動と共有先、対象作品で記録と順位、対戦を確認します。本番の記録追加や対戦は許可された範囲で行います。未確認や不合格が残れば完了とせず、台帳変更と告知を止めます。

## 不具合が見つかった場合

影響のある作品と最後に成功した版を控えます。新旧の保存データを消さず、必要なら新側の進行も書き出します。旧サイトへ戻す場合は、まず独自ドメインを指す接続設定が取り残されないようにしてから、入口の独自ドメイン設定を元に戻します。旧サイトが開くことを確認し、実験場の変数を以前の値に戻して再公開します。個別作品で切り替えた設定も戻し、再び全件の before を確認します。ブラウザに残る転送や反映待ちの間は即時復旧を保証できません。

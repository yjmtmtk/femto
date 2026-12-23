# Femto

人と AI が同じ操作定義と権限でデータを扱える軽量バックエンド。管理画面や LLM 契約は不要です。
REST、CLI、MCP から取引先を登録・参照・更新できます。閲覧専用の AI は、接続時に自分が使える操作を確認できます。

## 開発版から新規プロジェクトを作る

Node.js 24 と npm を使用します。npm レジストリには未公開です。開発版の tgz があるディレクトリで実行します。

```bash
pkg="$PWD/yjmtmtk-femto-0.3.0-alpha.0.tgz"
npx --package="$pkg" femto init demo
cd demo
npm install
npm run check
npx --package="$pkg" femto dev
```

初期化先は新規ディレクトリに限ります。開発用キーは .local/dev.token に保存されます。使い方は [CLI ガイド](cli/README.md) を参照してください。

## リポジトリから起動する

Node.js 24、npm、Bash、curl を使います。npm や Cloudflare へのログインは不要です。
秘密値が表示されないようシェルのトレースを無効にしてください。

```bash
git clone -b work/operations https://github.com/yjmtmtk/femto.git
cd femto
npm ci
npm run check
npm test
source examples/env.sh
npm run dev &
```

起動ログに Femto と URL が出たら、同じシェルで実行します。
開発用の認証キーは source のたびに再生成されます。保存先は .local/d1 です。

```bash
api=http://127.0.0.1:8787/api
records=$api/collections/customers/records
curl -fsS -H "Authorization: Bearer $READER" "$api/describe"
curl -fsS -H "Authorization: Bearer $WRITER" -H 'Content-Type: application/json' \
  -d '{"data":{"name":"サンプル商店","city":"旭川市"}}' "$records"
curl -fsS -H "Authorization: Bearer $READER" "$records"
```

登録結果の id を入力し、所在地を変更します。同じ更新を再送すると 409 になります。

```bash
read -rp 'id > ' id
curl -fsS -H "Authorization: Bearer $READER" "$records/$id"
curl -i -X PATCH -H "Authorization: Bearer $WRITER" -H 'Content-Type: application/json' \
  -d '{"version":1,"data":{"city":"富良野市"}}' "$records/$id"
curl -fsS -H "Authorization: Bearer $DENIED" "$api/describe"
```

停止は `fg` の後に Ctrl+C。ローカル検証用です。実データや本番の鍵を使用しないでください。

## 開発資料

- [初期設計](docs/FEMTO-START.md) と [設計判断・API 契約](docs/architecture.md)
- [ロードマップ](docs/roadmap.md) と [開発経緯・検証結果](docs/progress.md)
- [キー管理・監査・ページ取得](docs/operations.md)
- [Cloudflare ビルドと検証環境の準備](docs/cloudflare.md)
- [npm パッケージの検証](docs/release.md)
- [エージェント向け手順](AGENTS.md)

CLI は未公開です。npm の `femto` は別製品です。ライセンスは選定中です。

## CLI と MCP を試す

上の手順で npm test を実行すると CLI もビルドされます。サーバーの起動中に同じシェルで試します。

```bash
FEMTO_TOKEN="$READER" node cli/dist/main.js describe
FEMTO_TOKEN="$READER" node cli/dist/main.js list customers
echo '{"data":{"name":"駅前商店"}}' | FEMTO_TOKEN="$WRITER" node cli/dist/main.js create customers
```

MCP クライアントの stdio 設定ではコマンドを node、引数を cli/dist/main.js の絶対パスと mcp にします。
クライアントへ渡す秘密値は閲覧用キーを設定した FEMTO_TOKEN だけで十分です。開発サーバーの起動シェルには全員分のキーがあるため、AI クライアントは別の環境で起動してください。

[CLI の使い方](cli/README.md) に更新とエラー処理の説明があります。ソース変更後は npm run build で再ビルドします。
npm に公開せず npx で動かす場合は次の手順を使います。

```bash
npm pack -w cli
FEMTO_TOKEN="$READER" npx --package=./yjmtmtk-femto-0.3.0-alpha.0.tgz femto describe
```

### 担当顧客だけを検索する

```bash
echo '{"data":{"name":"駅前商店"}}' | FEMTO_TOKEN="$SALES" node cli/dist/main.js create customers
echo '{"field":"name","equals":"駅前商店"}' | FEMTO_TOKEN="$SALES" node cli/dist/main.js search customers
```

この例では sales_01 が自動で担当者になります。SALES キーでは city を読んだり検索したりできません。

### 予約取消

開発用 BOOKING キーにだけ取消を許可しています。予約データを作成する実サービスは含みません。ローカル D1 にテスト用の予約を用意して3つの入口から同じ依頼を再送する例は `npm run build && node --test tests/action.test.ts tests/reservations.test.ts` で動かせます。

### お知らせとテキスト添付

```bash
echo '{"title":"営業日","body":"明日は営業します","attachment":"午前10時から"}' | FEMTO_TOKEN="$AUTHOR" node cli/dist/main.js run draft-news
read -rp 'articleId > ' article
echo "{\"articleId\":\"$article\"}" | FEMTO_TOKEN="$PUBLISHER" node cli/dist/main.js run preview-news
echo "{\"articleId\":\"$article\",\"version\":1}" | FEMTO_TOKEN="$PUBLISHER" node cli/dist/main.js run publish-news
echo "{\"articleId\":\"$article\"}" | FEMTO_TOKEN="$AUDIENCE" node cli/dist/main.js run read-news
```

### フォーム申請と審査

```bash
echo '{"subject":"利用申請","message":"利用希望日を登録します"}' | FEMTO_TOKEN="$APPLICANT" node cli/dist/main.js run submit-form
echo '{}' | FEMTO_TOKEN="$REVIEWER" node cli/dist/main.js run review-inbox
```

審査は review-form に applicationId、version、decision（approved または returned）、comment を渡します。本人は my-application で状況を確認し、差し戻された場合に resubmit-form で再提出できます。

[TypeScript SDK の導入と独自 Action の追加手順](docs/integration.md)

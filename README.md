# Femto

人と AI が同じ操作定義と権限でデータを扱える軽量バックエンド。管理画面や LLM 契約は不要です。
第1段階では取引先を登録・参照・更新できます。閲覧専用の AI は、接続時に自分が使える操作を確認できます。

## ローカルで試す

Node.js 24、npm、Bash、curl を使います。npm や Cloudflare へのログインは不要です。
秘密値が表示されないようシェルのトレースを無効にしてください。

```bash
git clone -b work/customers https://github.com/yjmtmtk/femto.git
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
- [エージェント向け手順](AGENTS.md)

CLI は未公開です。npm の `femto` は別製品です。ライセンスは選定中です。

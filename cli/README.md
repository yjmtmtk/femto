# @yjmtmtk/femto

Node.js 24 以上。Femto の REST API に接続する CLI と標準入出力の MCP サーバーです。開発版で npm には未公開です。

認証キーを環境変数 FEMTO_TOKEN に設定してください。FEMTO_URL は既定で http://127.0.0.1:8787 です。外部接続には HTTPS が必要です。

```bash
femto describe
femto list customers
femto get customers "$id"
echo '{"data":{"name":"サンプル商店"}}' | femto create customers
echo '{"version":1,"data":{"city":"旭川市"}}' | femto update customers "$id"
```

登録結果の id を変数 id に設定して使います。更新には取得した version を指定します。
成功時は標準出力に JSON を出力します。失敗時は標準エラー出力に status と error.code を含む JSON を出力し、終了コード1を返します。status が0なら接続先や通信を確認してください。

MCP クライアントではコマンド femto、引数 mcp を指定してください。環境変数はクライアントの秘密情報管理機能から渡します。ツールの引数は本文の各項目と、必要な場合に id です。まず閲覧専用キーで動作を確認してください。

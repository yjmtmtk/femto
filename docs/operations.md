# 運用準備

## API キーの発行と交換

運用設定は Worker の秘密変数 FEMTO_ACCESS に JSON として渡す。FEMTO_LOCAL、FEMTO_ACTORS は本番に設定しない。開発用の平文キーは FEMTO_LOCAL が 1 で、かつ FEMTO_ACCESS が存在しない場合だけ有効。運用設定が壊れたときに開発用キーで代替しない。

信頼できる管理端末で、初回だけ設定例をコピーする。管理用ファイルと出力先はバージョン管理の対象外。シェルのトレースを無効にしておく。

```bash
mkdir -p .local
cp -n examples/access.json .local/access.json
expiry=$(node -p 'new Date(Date.now()+86400000).toISOString()')
node scripts/keys.ts issue reader1 sales_01 "$expiry" read -
FEMTO_ACCESS="$(cat .local/access.json)" npm run dev
```

issue の引数はキー ID、主体 ID、UTC 期限、許可操作のカンマ区切り、Action 名のカンマ区切り。空は - で指定する。主体にない操作は追加できない。read のないキーでは顧客の書き込みも許可しない。

秘密値は .local/reader1.token に所有者だけが読み書きできるモードで保存する。発行元の管理端末から安全に利用者の秘密情報管理機能へ移す。設定ファイルに入るのは256ビット乱数から生成したトークンの SHA-256 ダイジェスト。秘密値をログ、コマンド引数、Git に含めない。

交換時は別の ID で発行し、更新した設定を適用後、新しいキーで疎通を確認する。次に `node scripts/keys.ts revoke reader1` を実行して再度設定を適用する。ローカルは上記コマンドで再起動、本番は Worker の秘密変数を更新する。管理端末の変更だけでは稼働中のキーは失効しない。設定を過去の版に戻すと失効済みキーが再び有効になるので注意する。

現行モデルは単一組織用。組織を分ける場合は Worker、秘密変数、D1、R2 を組織ごとに分離する。

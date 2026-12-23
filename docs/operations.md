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

## 監査と履歴

0003_audit.sql の適用後、D1 トリガーで records の登録・更新と seat_returns の確定を audit_log に記録する。取消では version は返席記録の初版を示す。records の変更時は revisions に変更後の data も保存する。変更保存と履歴作成は同一トランザクションで、競合した更新や取消の再送に重複記録は残らない。適用前の変更、認証失敗、閲覧は記録対象外。

管理者が D1 内で確認する例。

```sql
SELECT sequence, collection, record_id, version, actor, operation, occurred_at
FROM audit_log ORDER BY sequence DESC LIMIT 50;
```

履歴は非公開の項目を含む。通常の API からは取得できない。D1 への直接アクセスを管理者に限定し、保持期限を定めて過去の revisions を削除すること。自動削除と改ざん耐性は未実装。R2 オブジェクトの回収時には履歴の参照も確認する。

## ページ単位の取得

従来の list、search、review-inbox は最大50件の配列を返す。顧客のページ取得は read と page の両方を許可する。運用キーでも両方を指定する。申請には review-page を独立して付与する。

```bash
echo '{"limit":10}' | FEMTO_TOKEN="$SALES" node cli/dist/main.js page customers
echo '{"limit":10}' | FEMTO_TOKEN="$REVIEWER" node cli/dist/main.js run review-page
```

顧客は POST /api/collections/customers/records/page、申請は POST /api/actions/review-page。limit は1〜50、既定50。返り値は items と nextCursor。次の要求では nextCursor のオブジェクトをそのまま cursor に渡す。null なら終了する。顧客で search も許可した場合、filter に field と equals を指定できる。ページ間で同じ条件を指定する。

作成時刻と ID の降順で、前の最後の行より後の行だけを取得する。カーソルは位置を表し、権限は毎回検査する。読み取り中に追加された先頭の行は次の巡回で取得する。担当変更や条件変更があれば結果は変わる。固定スナップショットではない。

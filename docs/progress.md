# 開発経緯と引き継ぎ

## 第1段階

空の作業場所で開始し、所有者が公開リポジトリを作成した後に初期構成を main、実装を work/customers に push。既存製品の履歴やコードは取り込んでいない。

|コミット|主な変更|
|---|---|
|d1cc7bb|設計書原本、AGENTS.md、README、strict TypeScript と依存関係|
|baa59e8|src/core/records.ts、顧客スキーマと境界値テスト|
|192b7ec|migrations、D1 アダプター、保存と競合のテスト|
|79727d5|src/core/access.ts、共通操作、権限ごとの describe と設定テスト|
|cf85ce0|Worker、HTTP、開発用設定例、ローカル起動と HTTP 統合テスト|
|2091bfc|JSON Schema と文字数の数え方を統一し、補助文字をテスト|

## 再現確認

Node.js 24.22.3、npm 11.19.1。2091bfc を GitHub から新しい一時ディレクトリへ clone。

- npm ci は成功。esbuild、workerd の install scripts に関する npm の警告あり。両方とも実行確認済み。
- npm run check はエラーなし。npm test は9件成功、失敗とスキップは0件。未認証、権限不足、存在しない ID、不正データ、同時更新の 200 と 409、再起動後の再取得を含む。
- source examples/env.sh と npm run dev で起動。README の curl で閲覧者の操作が list と get のみであること、取引先の登録と一覧の内容が一致することを確認。
- D1 は Miniflare のローカル環境で検証。初回は空のスクリプトで D1 が起動せず、モジュール形式の Worker と互換日を指定して解消した。リモート D1、本番運用、npm 公開は未検証。

## 次の担当者へ

work/customers の先端を確認し、README の手順でテストする。次は CLI の describe と一覧を HTTP だけで動かし、権限別のテストを追加する。配布名の決定とライセンス選定は公開前に所有者と確認する。設計の理由は [architecture.md](architecture.md)、その後の計画は [roadmap.md](roadmap.md) にある。

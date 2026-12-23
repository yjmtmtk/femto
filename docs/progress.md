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

## 第2段階

work/customers の 67934e5 から work/cli-mcp を作成。

- 8e3f2e2 で cli/ の npm ワークスペース、HTTP クライアント、CLI と tests/cli.test.ts を追加。npm run check、npm run build、node --test tests/cli.test.ts が成功。
- 78d9a00 で公式 SDK による MCP stdio と tests/mcp.test.ts を追加。npm run check と npm test が成功。全12件で失敗とスキップは0件。MCP の権限別ツール数は4、2、0。CLI と MCP の両方で書き込み拒否と更新競合を確認。
- npm pack -w cli で README、package.json、JavaScript 3ファイルを収録。一時ディレクトリから npx --yes --package=./yjmtmtk-femto-0.1.0-alpha.0.tgz femto describe を実行。閲覧者には records.list と records.get だけが返った。
- ルートと CLI は private。公開レジストリへの配布、外部 AI アプリ接続、init と dev の CLI コマンドは未実施。開発サーバーは npm run dev で起動する。

## 第3段階

work/access で 1a13d36 にロール、担当者条件と項目制限、f1d35da に紹介元の参照を実装。検索と開発用のロール設定も追加。npm run check と npm test で15件成功。担当外の行を51件作って一覧の上限より前に制約が効くこと、担当替え後の参照、非公開項目への書き込みと検索、MCP のツール説明を検証。次は予約取消と返席の一括確定。

## 第4段階

work/reservations の 9a0eca8 で D1 台帳と通知予定を追加し、続いて取消を REST、CLI、MCP に登録。npm run check、npm test で17件成功。再送、同時要求、定員違反時のロールバック、配送失敗後の再試行をローカルで確認。実際の通知は送信していない。次は CMS プリセットとローカル R2。

## 第5段階

work/publishing で CMS の基本操作とローカル R2 のテキスト添付を追加。npm run check と node --test tests/extensions.test.ts tests/action.test.ts tests/http.test.ts で5件成功。下書きの非公開、本人承認の拒否、同時公開、顧客の既存契約を確認。次はフォーム、審査フローと SDK。

## 第6段階と引き継ぎ

最新の作業先は work/forms-sdk。先行ブランチの変更もすべて含む。main は初期構成だけで、マージは未実施。

- edbf9ee で申請フォームと審査の状態遷移を実装。申請者以外の再提出、自己承認、古いバージョン、承認済み申請の再提出を拒否する。
- da8adc5 で @yjmtmtk/femto の開発版 0.2.0-alpha.0 に TypeScript SDK を追加。npm pack -w cli で生成した tgz を別の npm プロジェクトにインストールし、tsc --strict --module nodenext --target ES2023、SDK での顧客登録・取得、npx --offline femto list customers を確認。
- da8adc5 を GitHub から新しいディレクトリに clone。npm ci、npm run check、npm test に成功。20件成功、失敗・スキップ0件。Miniflare のローカル D1 と R2 を使用。依存導入時の npm 警告は第1段階と同様。
- 作業コピーを別途用意し、examples/welcome.ts.txt の登録、型検査、専用キーでの describe と HTTP 呼び出しに成功。手順は [integration.md](integration.md)。

次は本番運用前の課題を [roadmap.md](roadmap.md) から選ぶ。公開ライセンス、npm 公開、main への統合は未決定。本番の認証、Cloudflare 上の動作、外部通知、実際の AI アプリからの接続は未検証。

## 運用準備フェーズ

現在の作業ブランチは work/operations。work/forms-sdk の 964eaf7 までの変更を含む。main は初期構成のまま。

|コミット|変更と確認結果|
|---|---|
|5d94881|FEMTO_ACCESS と scripts/keys.ts。ローカルで発行、期限切れ、交換、旧キー失効、権限縮小を確認|
|0a6944d|0003_audit.sql で監査・履歴を追加。履歴作成の障害を模擬してロールバックを確認|
|33fa139|顧客・申請のページ取得。作成日時が同一の80件から担当60件を重複なく取得し、途中の追加も検証|
|6157d06|CLI 0.3.0-alpha.0。別ディレクトリから tgz を指定して npx、init、npm install、npm run check、dev、登録とページ取得を確認|
|e0428e5|cf 1.3.0 と Vite 8.4.5 のビルド例。ワークスペース直下では cf が失敗したため、init が生成する独立プロジェクトで検証。生成した Worker の 401 と 200 を Miniflare で確認|
|13311f1|npm run verify:package でパス検査、新規インストール、CLI 初期化、SDK 読み込みと SHA-256 表示を確認|

GitHub から 6157d06 を新規 clone し、npm ci、npm run check、node --test --test-concurrency=3 tests/*.test.ts を実行。24件成功、失敗とスキップは0件。13311f1 で npm run check と npm test も再実行し、全24件成功。

実運用前に [キー管理と監査](operations.md)、[Cloudflare](cloudflare.md)、[配布検証](release.md) を参照する。GitHub Actions はサンプルのみ。クラウドへの実配備、npm 公開、main 統合、組織間の共有 DB、実通知は未実施。次は [ロードマップ](roadmap.md) の配送とファイル回収を検証する。

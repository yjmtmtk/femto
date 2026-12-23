# npm 公開前の検証

対象は cli ワークスペースの @yjmtmtk/femto。ルートと cli はどちらも private のまま。開発版の利用に npm ログインは不要。

```bash
npm ci
npm run check
npm test
npm run verify:package
```

検査は macOS または Linux、Node.js 24、npm、tar を前提とする。生成した tgz のファイル名一覧とテンプレート内のパスを検査し、別ディレクトリへインストールする。npx からの初期化と SDK の読み込みに成功すると SHA-256 を表示する。出力は .local/release に置く。パスの検査は内容の秘密情報検査を代替しないので公開前にソース差分も確認する。

[GitHub Actions の手動検証例](../examples/release-check.yml) はサンプル。利用する場合は .github/workflows に配置し、既定ブランチで workflow_dispatch を有効にする。読み取り権限だけで検証し、公開は実行しない。

## 公開を決定した後の作業

1. ライセンス、同梱するサーバーコードの利用条件、npm スコープの所有権、初回のバージョンと配布タグを確認する。現在の開発版を latest にしない。
2. CLI 側だけの private を外し、パッケージ名、公開範囲、ロックファイルを確認して再検証する。ルートは非公開を維持する。
3. npm の [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) で対象リポジトリと公開専用ワークフロー、保護された環境を登録する。未登録パッケージの初回公開手順は公開時の npm の条件を確認する。検証ジョブと公開ジョブを分け、公開ジョブだけに id-token の書き込み権限を付与する。
4. 公開対象のタグ、コミット、アーカイブのハッシュと検証結果を記録し、配布後は新規環境から開発版のバージョンを指定して npx と SDK を確認する。

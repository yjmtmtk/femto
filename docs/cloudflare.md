# Cloudflare Workers への導入準備

Node.js 24 を使い、ソースリポジトリのクリーンな作業コピーで実行する。以下はローカルのビルドと動作確認まで。Cloudflare のアカウント、実データ、API トークンは不要。

```bash
npm ci
npm run check
root="$PWD"
workspace=$(mktemp -d)
node cli/dist/main.js init "$workspace/demo"
cp examples/cloudflare.config.ts.txt "$workspace/demo/cloudflare.config.ts"
cp examples/vite.config.ts.txt "$workspace/demo/vite.config.ts"
cd "$workspace/demo"
npm install -D --save-exact cf@1.3.0 @cloudflare/vite-plugin@2.2.3 vite@8.4.5
npx cf build
node "$root/scripts/check-worker.ts"
```

cf は npm ワークスペースのルートからビルドできないため、init で独立した検証用プロジェクトを作る。cf build は Vite にバンドルを委譲する。生成物は .cloudflare/output 以下に置かれる。検証スクリプトは単一モジュールの出力を Miniflare に読み込み、空のローカル D1 とランダムな検証用キーで 401 と 200 を確認する。クラウドの実環境を検査するものではない。

## 検証環境に移す前の確認

1. cloudflare.config.ts の Worker 名、D1 名、R2 名を対象組織と環境ごとに分ける。サンプルは femto-staging 用。互換日はローカルと同じ 2026-06-01。
2. D1 の DB バインディングと非公開 R2 の FILES バインディングを確認する。D1 には migrations の SQL を番号順に一度ずつ適用し、空の検証環境で各テーブル、索引、トリガーを確認する。scripts/migrate.ts は Miniflare 専用。既存データに適用する前にバックアップと復旧手順を用意する。
3. [キー管理手順](operations.md) に従い FEMTO_ACCESS を Worker の秘密変数として登録する。開発用の FEMTO_LOCAL と FEMTO_ACTORS は配備しない。
4. デプロイ先、課金範囲と公開経路を確認してから検証環境に反映する。未認証の 401、閲覧者の登録拒否、担当範囲、更新の競合、非公開の添付、監査レコードを実環境で再検証する。
5. 問題があれば Worker の直前のバージョンに戻す。認証設定の失効状況と DB の互換性を別途確認する。

[cf のプロジェクト設定](https://developers.cloudflare.com/cf/projects/cloudflare-config/) と [ビルドの仕組み](https://developers.cloudflare.com/cf/projects/) を参照。

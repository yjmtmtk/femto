# 別プロジェクトから Femto を使う

## サーバー側 TypeScript から呼び出す

Node.js 24 と npm を使う。まず Femto のルートで npm ci と npm pack -w cli を実行し、生成された tgz を利用側にコピーする。利用側で次を実行する。

```bash
npm install ./yjmtmtk-femto-0.3.0-alpha.0.tgz
```

下記を app.mts に保存する。環境変数 FEMTO_TOKEN は対象サーバーの閲覧用キーを利用側の秘密情報管理機能から渡す。ローカル以外では FEMTO_URL に HTTPS のオリジンを指定する。

```ts
import { createFemto } from "@yjmtmtk/femto";

const token = process.env.FEMTO_TOKEN;
if (!token) throw new Error("FEMTO_TOKEN is required");
const api = createFemto({token, url: process.env.FEMTO_URL});
const info = await api.describe();
if (info.operations.some(op => op.name === "records.list" && op.collection === "customers")) {
  const rows = await api.customers.list();
  console.log(rows.length);
}
```

node app.mts で実行する。型検査には利用側の TypeScript と @types/node が必要。SDK は HTTP クライアントであり、DB の権限を必要としない。業務項目は権限により欠落するため data は Partial 型にしている。更新の 409 は再取得して差分を確認する。ApiError.status と message で HTTP ステータスとエラーコードを取得できる。

## サーバーに独自 Action を追加する

サーバーのソースを使う開発者向けの手順。npm パッケージには Worker 本体は含めていない。

1. リポジトリのルートで `cp examples/welcome.ts.txt src/extensions/welcome.ts` を実行する。
2. src/operations/actions.ts に `import { welcome } from "../extensions/welcome.ts";` を追加し、actions 配列に welcome を追加する。Action 名は小文字英数字とハイフンを使い、MCP でハイフンをアンダースコアに変換した後も既存名と重複しないようにする。
3. npm run check と npm test を実行する。顧客用の権限は不要。ローカルの検証用に下記の設定を使い、既存の開発サーバーを停止してから起動する。

```bash
export FEMTO_TOKEN="$(node -p 'crypto.randomUUID()')"
export FEMTO_ACTORS="$(node -p 'JSON.stringify([{id:"demo",key:process.env.FEMTO_TOKEN,grants:[],actions:["welcome"]}])')"
npm run dev &
```

起動後に同じシェルで以下を試す。

```bash
node cli/dist/main.js describe
echo '{"message":"hello"}' | node cli/dist/main.js run welcome
```

返り値は `{"recipient":"demo","message":"hello"}`。MCP では welcome、SDK では `api.run("welcome", {message:"hello"})` を使う。

Action のコードは開発者が管理する信頼済みコード。操作権限は共通実行部で検査するが、Action 内で store を直接利用するときの行・項目や業務条件は実装者が明示的に検証する。対象外の主体、未知の項目、同時実行、再送についてテストを追加する。

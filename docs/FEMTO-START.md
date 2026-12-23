# Femto 開発開始ガイド

**新規プロジェクト `femto` をゼロから設計・実装する。既存の `yjmtmtk/femtocms` は独立した製品としてそのまま残す。**

このファイルは、最初に Codex Cloud に渡す設計書兼開発指示書。会話履歴や別の資料がなくても着手できる。まず全体を読み、初回は「8. 最初の実装」の完了条件まで進める。

## 1. 最初に作業先を確認する

- 新しいリポジトリの想定名は `yjmtmtk/femto`。現在のディレクトリ、Git のルート、接続先、ブランチ、未コミットの変更を確認する。認証情報をログに出さない。
- 新しい `femto` が接続済みなら、その作業コピーを使う。リポジトリ未接続なら、既存の Git 管理領域の外に空の `femto/` を作り、そこで Git を初期化して進める。空の作業場所を確保できない場合だけ、作業先の変更を依頼する。
- `femtocms` の中に新規フォルダやブランチを作らない。clone、fork、コードの転用、移行、改名、既存製品へのコミットや push は行わない。既存 API や DB との互換性は要件に含めない。
- 以前の改修用資料 `femtocms-codex.md` と、別の会話で作られた試作コードは使用しない。新しい設計の起点はこの文書とする。
- 今回はローカルで動く実装、テスト、設計記録まで進める。GitHub への反映は「10. 作業の残し方」に従う。クラウド資源の作成、本番デプロイ、npm 公開は初回の対象外。

## 2. 何を作るか

**Femto は、人間と AI が同じルールでデータを扱える、管理画面を持たない軽量バックエンド。**

開発者は、データの構造、誰にどの操作を許すか、業務上守るべき条件を定義する。AI は接続時に、自分が操作できるデータと操作方法を調べられる。必要な画面は各アプリが API を通して作る。LLM の契約や推論処理を、Femto の稼働条件にしない。

最初の設計判断は、次の三つの利用例で確かめる。

| 利用例 | 利用者がしたいこと | 設計上の条件 |
|---|---|---|
| 顧客管理 | 「新しい取引先を登録して、一覧に出して」 | 作成直後に権限のある人が読める。公開操作は存在しない |
| お知らせ | 「記事を下書きして、担当者に公開してもらう」 | このコレクションだけに公開機能を付ける。執筆者は公開できない |
| 予約 | 「この予約を取り消して、空席を戻して」 | AI は一つの操作を呼ぶ。重複取消や二重の返席をサーバー側で防ぐ |

初回に動かすのは顧客管理。お知らせと予約は設計に無理がないか確認するための次の事例とする。

## 3. 全体設計図

目標は、一つの Worker にまとめて配置できる構成。図の箱はコード上の責務を表し、箱ごとにサービスを立てる必要はない。

```mermaid
flowchart TD
    Agent["AI エージェント"] --> MCP["MCP"]
    Agent --> CLI["CLI"]
    Dev["開発者"] --> CLI
    App["Web・アプリ・外部システム"] --> HTTP["REST API"]
    CLI --> HTTP
    HTTP --> Ops["共通の操作定義と実行処理"]
    MCP --> Ops
    Ops --> Auth["認証・操作権限・入力検証"]
    Auth --> Core["Femto Core"]
    Auth --> Ext["有効な拡張と Action"]
    Ext --> Core
    Core --> Policy["データの範囲・制約・競合を検査"]
    Policy --> DB["レコード保存"]
    Policy --> Files["ファイル保存"]
    DB --> D1[("D1")]
    Files --> R2[("R2")]
```

共通の実行処理で、どの入口から呼ばれても操作権限と入力を検査する。拡張を呼ぶ場合も同じ検査を通す。Core は対象レコードや更新後の値を使って、さらに具体的な制約を適用する。CLI は HTTP クライアントとして動き、データベースへ直接接続しない。

### Core と拡張の境界

```mermaid
flowchart BT
    Core["Femto Core"] --> CMS["CMS プリセット"]
    Core --> Forms["Forms"]
    Core --> Ledger["Ledger"]
    Core --> Workflow["Workflow"]
    Core --> Custom["プロジェクト独自の Action"]
    CMS --> Site["下書き・公開・予約公開・slug・プレビュー"]
    Forms --> Inbox["問い合わせ・応募"]
    Ledger --> Stock["在庫・残席・ポイント"]
    Workflow --> Review["申請・承認・差し戻し"]
    Custom --> Booking["予約取消などの業務処理"]
```

下から上へ、共通機能を使って何を組み立てられるかを示した図。コードの依存方向は拡張から Core へ向ける。Core は具体的な拡張を import しない。プロジェクトの起動処理が必要な拡張を登録する。

CMS プリセットは新しい Femto の利用例の一つ。既存の `femtocms` パッケージとは別に扱う。RSS、サイトマップ、SEO、HTML 埋め込み、サイト描画には Core から依存しない。

## 4. データモデル

| 概念 | 担当すること |
|---|---|
| Collection | データ集合の名前、用途、適用する拡張 |
| Schema | 型、必須項目、長さ、値の範囲、一意性 |
| Record | 業務データとバージョン、作成・更新情報 |
| Relation | 他レコードへの参照と参照先の可視性 |
| Identity | 人、AI、サービスを識別する主体 |
| Permission | 操作、対象レコード、項目ごとの許可 |
| Action | キャンセルや公開のような、意味のある業務操作 |
| Event | 確定した変更を別の処理に伝える仕組み |

顧客レコードの例。作成者と更新者は、サーバーが認証結果から決める。

```json
{
  "id": "rec_001",
  "collection": "customers",
  "version": 1,
  "data": {
    "name": "サンプル商店",
    "city": "旭川市"
  },
  "createdAt": "2026-12-23T00:00:00Z",
  "updatedAt": "2026-12-23T00:00:00Z",
  "createdBy": "user_01",
  "updatedBy": "user_01"
}
```

- 共通レコードに `status`、`slug`、`publishedAt`、`unpublishAt`、レビュー状態を必須化しない。業務上必要な状態はスキーマまたは拡張で定義する。
- 更新時には読み取った `version` を要求する。保存先でバージョン一致を条件に更新し、成功した場合だけ 1 増やす。事前の読み取りだけで競合を判定しない。
- 初期案はレコードの共通列と JSON の `data`。一覧や検索に必要な列・索引を用途に合わせて加える。大量取得してから権限に合わない行を捨てる実装は避ける。
- 将来の保存先候補は `collections`、`records`、`relations`、`identities`、`roles`、`permissions`、`credentials`、`files`、`revisions`、`events`、`audit_logs`。使う段階で最小限のテーブルを追加する。

## 5. 権限と AI からの見え方

ロールはプロジェクトが定義する許可の組み合わせ。Core に editor や contributor などの固定の序列を埋め込まない。未許可の操作は拒否し、API キーの制限で主体の権限を広げない。

次は完成時の設定イメージ。初回に YAML パーサーを実装する必要はない。

```yaml
roles:
  sales:
    customers:
      read:
        where:
          assignedTo: "$user.id"
        fields: [name, city]
  reservation-assistant:
    reservations:
      read:
        fields: [id, state, quantity]
    actions: [cancel-reservation]
  news-writer:
    news:
      allow: [read, create, update-draft]
```

予約担当 AI は取消操作を実行できても、残席や予約状態を任意の値に書き換えられない。Action が内部で行う更新は、開発者が定義した対象と処理に限定する。権限のある人が行う承認は、AI の指示文だけに依存させない。

### 接続時の自己記述

`GET /api/describe` は、認証した主体が利用できるコレクション、用途、項目、入力制約、操作、呼び方を返す。例えば閲覧用 AI には次のように見える。

```json
{
  "actor": "agent_reader",
  "collections": {
    "customers": {
      "description": "取引先の所在地を管理する",
      "fields": {
        "name": { "type": "string", "required": true, "maxLength": 120 },
        "city": { "type": "string", "required": false, "maxLength": 80 }
      }
    }
  },
  "operations": [
    { "name": "records.list", "collection": "customers", "method": "GET", "path": "/api/collections/customers/records" },
    { "name": "records.get", "collection": "customers", "method": "GET", "path": "/api/collections/customers/records/{id}" }
  ]
}
```

この応答は抜粋。実装では引数、入力スキーマ、エラー時の対処も操作定義から取得できるようにする。利用できない項目は一覧、単件、検索条件、参照の展開、説明、エラーの全経路で保護する。操作名を知っている人が直接 API を呼んでも、実行時に必ず再判定する。

## 6. 操作を一度定義し、複数の入口で使う

```mermaid
flowchart TD
    Def["Operation 定義"] --> Run["権限検査と実行"]
    Def --> Meta["名前・説明・入力・出力・副作用"]
    Meta --> Web["REST ルート"]
    Meta --> Tools["MCP ツール"]
    Meta --> CLI["CLI コマンド"]
    Meta --> Help["describe・ドキュメント"]
    Meta --> SDK["TypeScript SDK"]
```

一つの定義から、各入口が同じ入力条件、権限、エラーの意味を共有する。通信形式の変換は各アダプターが担当する。最初からコード生成ツールを作り込まず、まず REST と describe で同じ定義を利用する。

以下は TypeScript による設計例。関数名や配置は実装で調整できる。

```ts
defineOperation({
  name: "records.create",
  description: "指定したコレクションにレコードを追加する",
  input: createRecordInput,
  output: recordOutput,
  permission: "create",
  effect: "write",
  execute: createRecord
})
```

### 独自 Action の例

予約取消を追加する段階では、一つの処理を三つの入口から呼べるようにする。

| 入口 | 呼び出し例 |
|---|---|
| REST | `POST /api/actions/cancel-reservation` |
| CLI | `femto run cancel-reservation --reservation-id rec_123 --request-id req_456` |
| MCP | `cancel_reservation` |

```mermaid
sequenceDiagram
    participant A as AI またはアプリ
    participant B as 予約取消 Action
    participant D as 保存先
    participant Q as 通知処理
    A->>B: 予約 ID とリクエスト ID
    B->>B: 権限と入力を検査
    B->>D: 取消条件を確認し、取消・返席・通知予定を一括確定
    alt 初回の取消成功
        D-->>B: 確定した結果
        B-->>A: 取消完了
        Q->>D: 確定済みの通知予定を取得
        Q->>Q: 通知を送信し、失敗時は再試行
    else 同じ依頼の再送
        D-->>B: 保存済みの結果
        B-->>A: 同じ結果を返す
    else 取消不可または競合
        D-->>B: 変更なし
        B-->>A: 理由を返す
    end
```

再送の識別には呼び出し主体、操作名、リクエスト ID を使い、同じ ID で内容が違う要求は拒否する。異なる ID で同時に届いた場合も、予約の状態を条件に更新して二重返席を防ぐ。通知は確定後に処理し、再送時の重複を抑える。こうした保証が必要な処理は Action に閉じ込める。

## 7. 技術構成と配置

初期案は TypeScript の strict モード、Cloudflare Workers、D1。ファイル機能の追加時に R2 を使う。ローカルだけで起動・テストできることを優先する。HTTP は標準の Request / Response を境界とし、Core の型に Worker の環境変数や HTTP の型を持ち込まない。

| 配置案 | 責務 | 着手 |
|---|---|---|
| `src/core/` | スキーマ、レコード、操作実行、ポリシー判定、保存先のインターフェース | 初回 |
| `src/operations/` | 標準操作の登録、操作説明の組み立て | 初回 |
| `src/adapters/http/` | 認証情報の受け取り、REST、エラー変換 | 初回 |
| `src/adapters/d1/`、`migrations/` | DB 操作とテーブル定義 | 初回の第一候補 |
| `src/worker.ts` | 設定、保存先、操作、拡張の組み立て | 初回 |
| `examples/`、`tests/` | 動作例と自動テスト | 初回 |
| `src/extensions/` | Publishing、Forms、Ledger、Workflow、履歴 | 必要な機能から |
| `src/adapters/mcp/`、`cli/`、`sdk/` | 各利用者向けの入口 | 後続 |
| `src/adapters/r2/` | ファイル保存と取得 | 後続 |

この表は責務の目安。未使用のディレクトリや空パッケージを先に量産しない。初回は一つのリポジトリ、一つの非公開 npm パッケージで始める。製品名は Femto、リポジトリ名は femto とし、公開パッケージ名は別途決める。

## 8. 最初の実装

**初回のゴールは、担当者が取引先を登録・更新し、閲覧専用の AI が自分の権限を調べて取引先を参照できるところまでを実際に動かすこと。**

1. 作業先を確認し、この文書を `docs/FEMTO-START.md` として残す。README、AGENTS.md、開発手順、テスト実行手順を用意する。
2. `customers` をコードで定義する。必須の `name` は空白だけの値を拒否し最大 120 文字、任意の `city` は最大 80 文字。未定義の項目、型違い、サーバー管理項目への上書きは拒否する。
3. 操作を定義し、登録、一覧、単件、部分更新と describe を同じ権限判定につなぐ。初回はコレクションと操作単位の許可まで。行・項目単位は後続とし、未対応の設定を黙って許可しない。
4. 開発用に、操作できる人、閲覧専用 AI、権限のない主体を設定できるようにする。役割は設定で決める。認証情報は実行環境から受け取り、本文や任意ヘッダーで主体を自己申告させない。実際の秘密値を Git やログに残さない。
5. ローカル D1 で保存・再取得・条件付き更新を実装する。利用できない場合は同じ保存インターフェースで SQLite を使い、D1 で未検証の点を記録する。外部サービスの認証がなくてもテストできる経路を用意する。
6. 実行できる最小構成を作ってから、型チェック、自動テスト、HTTP 経由での一連の操作を検証する。実際に使ったコマンドと結果を残す。

### 最初の HTTP 契約

| メソッド | パス | 正常時の結果 |
|---|---|---|
| GET | `/api/describe` | 利用できるコレクションと操作 |
| POST | `/api/collections/customers/records` | 201 と作成済みレコード |
| GET | `/api/collections/customers/records` | 200 と一覧。取得件数に上限を設ける |
| GET | `/api/collections/customers/records/{id}` | 200 と対象レコード |
| PATCH | `/api/collections/customers/records/{id}` | 200 と更新後のレコード |

登録するリクエスト本文

```json
{ "data": { "name": "サンプル商店", "city": "旭川市" } }
```

返された ID を使って所在地だけを更新するリクエスト本文

```json
{ "version": 1, "data": { "city": "富良野市" } }
```

### 完了条件

- [ ] 新しい環境で README の手順どおりに起動し、外部アカウントや本番データを使わずに動作確認できる。
- [ ] 顧客を登録すると `version: 1` で保存され、公開操作を挟まずに一覧と単件から読める。CMS 固有の列・状態・操作が顧客の契約に混ざらない。
- [ ] 部分更新で所在地だけが変わり、名前と作成者は保たれ、更新者と `version: 2` が記録される。再起動後も読み取れる。
- [ ] 同じバージョンからの二つの更新は片方だけが成功し、もう片方は 409 を返す。失敗した更新で保存内容が変わらない。
- [ ] 閲覧専用 AI の describe には一覧と単件だけが現れる。登録・更新を直接呼ぶと 403。権限のない主体には顧客の定義も見えない。
- [ ] 未認証は 401、閲覧権限がある利用者が存在しない ID を要求すると 404、不正なデータは 422。エラーには機械判読可能なコードを含める。
- [ ] 型チェックと自動テストの結果、変更ファイル、実行できなかった検証、次の作業が報告されている。

## 9. 初回以降のロードマップ

優先順位は初回の結果を見て調整する。次の段階を初回に一括実装しない。

| 段階 | 成果 | 次へ進む判断材料 |
|---|---|---|
| 1 | Core と REST、describe、顧客管理 | 上記の完了条件を満たす |
| 2 | CLI と MCP | 同じ定義から操作を発見・実行でき、各入口の権限とエラーが一致する |
| 3 | 自由なロール、行・項目単位の権限、Relation | 自分の担当顧客だけが見え、検索や参照経由でも非公開情報が漏れない |
| 4 | Action、Event、Ledger | 予約取消の競合や再送でも二重返席しない |
| 5 | CMS プリセットと R2 | お知らせだけに公開機能を追加でき、顧客管理の挙動が変わらない |
| 6 | Forms、Workflow、SDK、導入手順 | 別のプロジェクトが設定と独自操作を定義して再利用できる |

## 10. 作業の残し方

- `AGENTS.md` に作業対象、境界、実行コマンド、テスト方針を簡潔に記載する。次の担当者が会話履歴を必要としない状態にする。
- `docs/architecture.md` に実装した構成と採用理由、`docs/roadmap.md` に予定、`docs/progress.md` に完了事項・検証結果・次の一手を残す。元の設計案から変えた点は理由を記録する。
- 初期構成、Core、保存処理、HTTP と権限、テストと文書など、レビュー可能なまとまりごとに差分を確認して小さくコミットする。テストは対応する機能の変更と一緒に残す。
- 利用者が push を指示していて、接続先が `yjmtmtk/femto` と確認でき、書き込み可能なら、検証済みのコミットを作業ブランチへこまめに push する。既存の変更を上書きしない。force push は使わない。
- リモートが未接続または書き込み不可なら、ローカル作業を進めて、終了時にソース・文書・テストを含む取得可能なアーカイブを用意する。機密情報、依存パッケージ、ローカル DB を除外する。
- 最後は日本語で、動くようになったこと、試し方、検証結果、保存場所とコミット ID、リモート反映の有無、次に決めることを報告する。未実行の検証や未反映の変更を完了扱いにしない。

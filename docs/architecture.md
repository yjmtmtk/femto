# 設計判断と API 契約

Femto は独立した新規プロジェクト。人と AI の違いは付与された権限だけにする。
顧客は登録直後から読める。お知らせの公開は将来の拡張で扱い、予約取消は状態変更と返席を一括確定する Action として扱う。いずれも顧客の共通列に業務状態を持ち込まない。

## 処理の流れ

1. src/worker.ts が D1 と HTTP を接続する。開発時は scripts/local.ts で esbuild と Miniflare を使う。外部アカウントなしで Worker と D1 の組み合わせを試せる。
2. HTTP は Authorization の Bearer キーを環境変数 FEMTO_ACTORS の設定と照合する。設定例は examples/env.sh。開発用の主体ごとの直接付与であり、キーのローテーションやロール継承は未実装。重複 ID、重複キー、未知の権限、未対応の条件は設定エラーになる。
3. src/operations/index.ts が REST と describe の操作定義を共有する。利用可能な操作の列挙と実行時に同じ permits を呼ぶ。書き込みは結果全体を返すため、同じ grant に read も必要。権限の確認後に本文を読む。次の入口も必ず execute を通す。
4. Core は HTTP と Worker の型に依存しない。更新では既存データと差分の結合後にも検証する。D1 の UPDATE は collection、id、version が一致するときだけ加算し、RETURNING でその更新結果を返す。事前に読んだ後の競合も検出できる。作成者と作成日時は SQL で変更しない。

## 第1段階の仕様（後続の変更は下記）

- GET /api/describe の collections.customers.fields は JSON Schema 全体。設計書の抜粋にある項目の辞書は properties に入る。必須項目や未知のキーの禁止を表現できる。operations の input は本文のスキーマ。
- /api/collections/customers/records に POST で登録、GET で作成日時降順、同時刻は ID 降順の最大50件。末尾に /{id} を付けて GET または PATCH。検索、ページング、削除は未対応。クエリは拒否する。
- 本文は application/json、最大16 KiB。name は空白のみ不可で120文字まで、city は任意で80文字まで。Unicode コードポイントで数える。PATCH は正の整数 version と1項目以上の data が必要。
- エラーは error.code を返す。401 unauthorized は認証を確認、403 forbidden は権限を確認、404 not_found はパスと ID を確認、409 conflict は再取得して変更を照合、422 invalid_input は入力を修正。500 internal_error は内部情報を隠す。
- 起動時には初期 SQL を再適用する。現在の単純な DDL のみを想定。次のスキーマ変更前に履歴を管理するマイグレーション方式を選ぶ。

## 第2段階での判断

CLI と MCP は cli/ ワークスペースで HTTP クライアントを共有する。MCP は当初の図で想定した Worker 内の直接呼び出しから、ローカルで起動する stdio サーバーに変更した。既存の Bearer 認証と HTTP 経由の実行時検査を再利用でき、MCP プロセスに DB や全主体の認証情報を渡す必要がない。代わりに各実行前に describe の通信が1回増える。

CLI は records 操作を短いコマンドに対応付ける。MCP は接続主体に見える操作だけを tools/list に載せる。どちらも実行前に定義を再取得し、非表示の操作には 403 を返す。HTTP サーバーも必ず再判定する。MCP では id を本文の各プロパティと同じ階層に置く。将来の Action では名前の衝突や引数の重複を検査する必要がある。

FEMTO_URL はループバック以外で HTTPS 必須。別オリジンへの操作パスとリダイレクトは拒否する。更新を自動再試行しない。CLI は失敗を標準エラーと終了コード1、MCP は isError とテキスト内の JSON で伝える。

## 第3段階の権限と参照

FEMTO_ACTORS は従来の配列に加え、roles と actors を持つオブジェクトを受け付ける。examples/env.sh の sales は担当者本人の行だけを読み書きし、name と referrerId だけを扱う。where は assignedTo が $user.id に等しい条件のみ。既存の未割当行は担当者に見えない。管理者が assignedTo を設定すると見えるようになる。

- 同じ主体で同じコレクションへの付与が重なる場合は拒否する。行条件と項目の単純な和集合は、別の行に対する項目権限を広げる危険がある。
- D1 で担当者を LIMIT より前に絞り、更新時にも条件を再検査する。担当外は存在しない ID と同じ 404。担当者限定の作成ではサーバーが担当を設定し、変更は許さない。fields は data 内の読み書きに適用する。共通の監査情報は行の閲覧者に見える。
- search は read と別に必要。POST /api/collections/customers/records/search で field と equals を指定する。閲覧可能な name、city の完全一致のみ。任意の JSON パスや関連 ID は条件に使えない。
- referrerId は同じ顧客集合の紹介元。設定時には自己参照、存在しない対象、担当外を同じ 422 で拒否し、保存文でも対象の可視性を確認する。一覧の参照先はまとめて取得し、現在の権限で1段だけ relations.referrer に展開する。見えない場合は元の ID も返さない。汎用の多対多関係や循環検出は未実装。

## 第4段階の予約取消

予約担当は actions に cancel-reservation を明示した主体。顧客の読み取りや残席の任意更新は不要。現在の権限は全予約の取消を許すので、組織間の分離が必要な環境にはそのまま導入しない。

1. D1 batch の先頭で有効な予約の数量を seat_returns に転記する。予約 ID と、主体・操作・リクエスト ID の組に一意制約を置く。
2. 試行ごとに新しいイベント ID を発行する。その ID の台帳行ができたときだけ予約更新、返席、outbox 追加が行われる。定員違反なら一括でロールバックする。
3. 主体・操作・リクエスト ID で確定済みの結果を読み、要求の予約 ID と照合する。成功後の再送には同じ結果を返す。異なる予約での ID 再利用、未登録、取消済みは 409。失敗した要求の ID は保存しない。
4. deliverNext は通知予定を60秒間確保し、送信関数の成功時に配信済みを記録する。失敗時や停止時は期限後に再試行可能。外部送信直後の停止などで重複は起こり得るため、受信側でも eventId を重複排除に使う。自動配送ジョブや実際の通知先は設定していない。

scripts/migrate.ts は適用済み SQL を schema_migrations に記録する。既存の初期テーブルには冪等な初期 SQL を一度再適用する。新規 SQL は既存ファイルを変更せず、順序付きで追加する。

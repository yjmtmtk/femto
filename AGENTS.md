# Femto の開発

- 対象は yjmtmtk/femto のみ。独立した新規製品として扱う。
- docs/FEMTO-START.md で目的、docs/architecture.md で判断理由、docs/progress.md と docs/roadmap.md で進捗と次の課題を確認する。
- Core に HTTP、Worker、個別の拡張への依存を入れない。操作の説明と実行で同じ権限制御を使う。
- Node.js 24 で npm ci、npm run check、npm test を実行する。開発サーバーは npm run dev。
- 機能と回帰テストを一緒にコミットする。正常系に加え拒否、競合、保存結果を確認し、判断理由と検証結果を docs に残す。
- 秘密値やローカル DB を記録しない。push 前にリモートとブランチを確認する。

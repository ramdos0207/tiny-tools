# CLAUDE.md

ブラウザだけで完結する小さなツール集（Svelte 5 + Vite + TypeScript）。個人用の小さなプロジェクトなので、気楽に進めてOK。

## 進め方

- まず作る。作業の途中で毎回 test / check を回す必要はない
- 一通り作業が終わったら、最後にまとめて `npm run check` と `npm test` を回す
- テストは必須ではない。ロジック（`src/lib/*.ts`）を大きく触ったときに、必要そうなら足す程度でいい
- UIに見れば分かる説明を書かない。

## コマンド

```sh
npm run dev      # 開発サーバー
npm run check    # 型チェック
npm test         # ユニットテスト (vitest)
npm run build    # ビルド
```

## 構成メモ

- ツール本体は `src/tools/`、共通ロジックは `src/lib/`
- ツールを追加するときは `src/lib/tools.ts` の `tools` 配列に1件足す（ナビとトップに自動で載る）
- デザインルールは `.claude/rules/design.md`
- 入力はサーバーに送らず localStorage にだけ保存する（`src/lib/persisted.svelte.ts`）

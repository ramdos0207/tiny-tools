# tiny-tools

ブラウザだけで完結する小さなツール集（Svelte 5 + Vite + TypeScript）。
入力したテキストはサーバーに送信されず、ブラウザの `localStorage` にのみ保存されます。

## ツール

### 文字数カウント（`#/count`）

- **文字数・幅・容量**: 書記素数・コードポイント数・UTF-16 コード単位数、半角/全角換算、文字の種類数、バイト数（UTF-8 / UTF-16 / Shift_JIS / JIS / EUC-JP）、圧縮サイズ（gzip / brotli / zstd）、QR コードの必要バージョン
- **文章・日本語・LLM**: 文・段落数、原稿用紙換算、読み上げ時間、形態素・品詞内訳（IPADIC）、拍数（モーラ）と打鍵数（ローマ字・かな・フリック）、LLM トークン数（o200k_base・Gemma 4）
- **文字数メーター**: 上限・下限と数え方を指定できるメーター（X・Bluesky・Misskey・Mastodon などのプリセット付き）
- **除外・正規化**: Markdown・HTML タグ・URL・ルビ（青空文庫・pixiv 形式）・前後空白を除いて数える設定、Unicode 正規化（NFC / NFD / NFKC / NFKD）
- **文字の検査**: 見えない文字・紛らわしい文字の検出、漢字区分（学年別・常用・人名用・表外）の色分け、1文字ごとの Unicode プロパティ・JIS 水準・IVS 登録情報の表示（選択範囲のみの集計にも対応）

### テキスト比較（`#/compare`）

- **変更箇所をハイライト**: Myers アルゴリズムによる行単位 diff と行内の文字単位ハイライト（左右表示／1列表示、変更箇所のみ表示、空白・大文字小文字の無視）
- **片方にだけある行を抽出**: 行の集合として比較し、A のみ・B のみ・両方にある行を抽出

## 開発

```sh
npm install
npm run dev      # 開発サーバー
npm test         # ユニットテスト (Vitest)
npm run check    # 型チェック (svelte-check)
npm run build    # dist/ に静的ファイルを出力
```

### ツールの追加

1. `src/tools/` にコンポーネントを作成する
2. `src/lib/tools.ts` の `tools` 配列に1件追加する（ナビゲーションとトップページに自動反映）

### データの再生成

生成済みデータはリポジトリに同梱されているため、通常のビルドでは実行不要です。

```sh
npm run build:unicode                                       # Unicode (UCD / IVD) データ更新
npm run build:jis                                           # JIS X 0213 / 0212 対応表更新
node scripts/build-gemma-tokenizer.mjs path/to/tokenizer.json  # Gemma 4 トークナイザー変換
```

## デプロイ

### 静的ホスティング

`dist/` は相対パスで出力されるため、GitHub Pages などの任意のディレクトリにそのまま配置できます。

### Docker（Static Web Server）

```sh
docker compose up -d --build
```

デフォルトで `http://localhost:8080` で公開されます（`PORT` 環境変数で変更可）。
`main` ブランチへの push 時には GitHub Actions で `ghcr.io/ramdos0207/tiny-tools:latest` にイメージが公開されます。

## 使用データ・ライセンス

以下のサードパーティ製データ・ライブラリを利用しています。著作権表示とライセンス全文は [public/THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt) にまとめてあり、ビルド時に `dist/` へ同梱されます。

- **Gemma 4 トークナイザー** (`src/lib/tokens/data/gemma4.bin`): Google Gemma 4（Apache License 2.0）から変換。詳細は [src/lib/tokens/data/README.md](src/lib/tokens/data/README.md)
- **o200k_base トークナイザー**: [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer)（MIT）
- **形態素解析**: [kuromoji.js](https://github.com/takuyaa/kuromoji.js)（Apache License 2.0）および同梱の `mecab-ipadic-2.7.0-20070801`
- **X 文字数カウント**: [twitter-text](https://github.com/twitter/twitter-text)（Apache License 2.0）
- **文字情報データ**: Unicode Character Database / IVD（Unicode License v3）、Project X0213 対応表、WHATWG JIS X 0212 インデックス
- **フォント**: IBM Plex Sans / IBM Plex Sans JP（SIL Open Font License 1.1）

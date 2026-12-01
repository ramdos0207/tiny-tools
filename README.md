# tiny-tools

ブラウザだけで完結する小さなツール集（Svelte 5 + Vite + TypeScript）。
入力したテキストはサーバーに送信されず、ブラウザの localStorage にのみ保存されます。

## ツール

| ツール | URL | 内容 |
| --- | --- | --- |
| 文字数カウント | `#/count` | 書記素数・コードポイント数・length・半角/全角換算、UTF-8 / UTF-16 / Shift_JIS のバイト数、原稿用紙の枚数、読み上げ時間、LLM のトークン数（o200k_base・Gemma 4）、形態素数と品詞の内訳、拍数（モーラ）とローマ字・かな・フリック入力の打鍵数、gzip などで圧縮したサイズ、QR コードに入れるのに必要なバージョン、書記素・コードポイントの種類数、文字種の内訳、文・段落の数。上限・下限と数え方（X 方式・原稿用紙換算なども選べる）を決められる文字数メーター。X・Bluesky・Misskey・Mastodon などのプリセット付き。Markdown の記法・HTML のタグ・URL・ルビ（青空文庫形式・pixiv 形式）・前後の空白を除いて数える設定。入力欄の横に見えない文字や漢字の区分（学年・常用・人名用）を示す表示欄と、1文字ごとの Unicode の情報（名前・カテゴリ・ブロックなど）や IVS の登録内容 |
| テキスト比較 | `#/compare` | 2つのテキストを比較。モードを切り替えて使う<br>・**変更箇所をハイライト**: Myers アルゴリズムによる行単位の diff と行内の文字単位ハイライト。左右表示／1列表示、変更箇所のみ表示<br>・**片方にだけある行を抽出**: 行の集合として比較し、A のみ・B のみ・両方にある行を抽出 |

## 開発

```sh
npm install
npm run dev      # 開発サーバー
npm test         # ユニットテスト (vitest)
npm run check    # 型チェック (svelte-check)
npm run build    # dist/ に静的ファイルを出力
```

`dist/` は相対パスで出力されるので、任意の静的ホスティング（GitHub Pages など）にそのまま置けます。

## ツールの追加

1. `src/tools/` にコンポーネントを作る
2. `src/lib/tools.ts` の `tools` 配列に1件追加する

ナビゲーションとトップページには自動で載ります。

## 使っているデータ

- `src/lib/tokens/data/gemma4.bin`: Google の Gemma 4 のトークナイザーから作ったデータ（Apache License 2.0）。出どころと変更点は [src/lib/tokens/data/README.md](src/lib/tokens/data/README.md)
- o200k_base のトークン数は [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer)（MIT）で数えています
- 形態素解析は [kuromoji.js](https://github.com/takuyaa/kuromoji.js)（Apache License 2.0）と、そのパッケージに入っている辞書 mecab-ipadic-2.7.0-20070801 を使っています。辞書の著作権表示と使用条件は `node_modules/kuromoji/NOTICE.md` にあり、ビルドした辞書を配布するときはこれも一緒に置く必要があります

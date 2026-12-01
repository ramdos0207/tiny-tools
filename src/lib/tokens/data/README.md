# トークナイザーのデータ

## gemma4.bin

Google の Gemma 4 のトークナイザー（[google/gemma-4-E2B-it](https://huggingface.co/google/gemma-4-E2B-it) の `tokenizer.json`）から作ったデータです。

- 元のデータ: Copyright Google LLC. Apache License 2.0（[LICENSE-gemma4.txt](./LICENSE-gemma4.txt)）
- 変更点: `scripts/build-gemma-tokenizer.mjs` で、トークン数を数えるのに要る部分（1文字のトークン、マージの規則、追加トークン）だけを取り出し、独自のバイナリ形式に変えています

このプロジェクトは Google とは関係ありません。

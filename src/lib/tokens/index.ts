// LLM のトークン数。どちらもブラウザの中だけで数える（テキストは送らない）。
// 辞書のデータが大きい（数 MB）ので、最初に数えるときに読み込む。Web Worker（analysis.ts）から呼ぶ。

import { GemmaTokenizer } from './gemma';

/** OpenAI の o200k_base（GPT-4o・GPT-4.1・o 系・GPT-5 など）のトークン数 */
export async function countO200k(text: string): Promise<number> {
  if (!text) return 0;
  const { countTokens } = await import('gpt-tokenizer/encoding/o200k_base');
  // <|endoftext|> などの特殊トークンの文字列も、ふつうの文字として数える
  return countTokens(text, { disallowedSpecial: new Set() });
}

let gemma: Promise<GemmaTokenizer> | undefined;

function loadGemma(): Promise<GemmaTokenizer> {
  gemma ??= fetch(new URL('./data/gemma4.bin', import.meta.url))
    .then((res) => {
      if (!res.ok) throw new Error(`gemma4.bin: ${res.status}`);
      return res.arrayBuffer();
    })
    .then((buf) => new GemmaTokenizer(buf))
    .catch((e) => {
      // 次に数えるときに読み込み直す
      gemma = undefined;
      throw e;
    });
  return gemma;
}

/** Gemma 4 のトークナイザー（SentencePiece）のトークン数。Gemini の目安 */
export async function countGemma(text: string): Promise<number> {
  if (!text) return 0;
  return (await loadGemma()).count(text);
}

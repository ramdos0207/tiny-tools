import { describe, expect, it } from 'vitest';
import { GemmaTokenizer } from './gemma';
import { countO200k, tokenizeO200kSpans } from './index';
import gemmaBin from './data/gemma4.bin?inline';

// 期待値は Hugging Face の tokenizers（Gemma 4 の tokenizer.json）で数えたもの
describe('GemmaTokenizer', async () => {
  const gemma = new GemmaTokenizer(await (await fetch(gemmaBin)).arrayBuffer());

  it.each([
    ['', 0],
    ['hello world', 2],
    ['  a  b', 4],
    ['吾輩は猫である。名前はまだ無い。', 11],
    ['Hello, 世界! 🎉👨‍👩‍👧‍👦', 12],
    ['a\n\n\nb\tc', 5],
    ['\n'.repeat(40), 2],
    ['<table><tr><td>x</td></tr></table>', 15],
    // 語彙にない文字は UTF-8 のバイトごとに数える
    ['𩸽', 4],
  ])('%j → %i', (text, n) => {
    expect(gemma.count(text)).toBe(n);
    const { spans, total } = gemma.tokenizeSpans(text);
    expect(total).toBe(n);
    expect(spans.map((s) => text.slice(s.start, s.end)).join('')).toBe(text);
  });
});

describe('countO200k', () => {
  it('数える', async () => {
    expect(await countO200k('')).toBe(0);
    expect(await countO200k('hello world')).toBe(2);
    const { spans, total } = await tokenizeO200kSpans('Hello, 世界! 🎉');
    expect(total).toBe(await countO200k('Hello, 世界! 🎉'));
    expect(spans.map((s) => 'Hello, 世界! 🎉'.slice(s.start, s.end)).join('')).toBe('Hello, 世界! 🎉');
  });

  it('特殊トークンの文字列もふつうの文字として数える', async () => {
    expect(await countO200k('<|endoftext|>')).toBeGreaterThan(1);
  });
});

import { describe, expect, it } from 'vitest';
import { summarizeTokens } from './index';
import { createTokenizer, DICT_FILES, type DictName } from './ipadic';
import { fetchGzip } from './load';
import base from 'kuromoji/dict/base.dat.gz?inline';
import check from 'kuromoji/dict/check.dat.gz?inline';
import tid from 'kuromoji/dict/tid.dat.gz?inline';
import tid_pos from 'kuromoji/dict/tid_pos.dat.gz?inline';
import tid_map from 'kuromoji/dict/tid_map.dat.gz?inline';
import cc from 'kuromoji/dict/cc.dat.gz?inline';
import unk from 'kuromoji/dict/unk.dat.gz?inline';
import unk_pos from 'kuromoji/dict/unk_pos.dat.gz?inline';
import unk_map from 'kuromoji/dict/unk_map.dat.gz?inline';
import unk_char from 'kuromoji/dict/unk_char.dat.gz?inline';
import unk_compat from 'kuromoji/dict/unk_compat.dat.gz?inline';
import unk_invoke from 'kuromoji/dict/unk_invoke.dat.gz?inline';

const URLS: Record<DictName, string> = {
  base, check, tid, tid_pos, tid_map, cc, unk, unk_pos, unk_map, unk_char, unk_compat, unk_invoke,
};

describe('形態素解析', async () => {
  const files = Object.fromEntries(await Promise.all(DICT_FILES.map(async (n) => [n, await fetchGzip(URLS[n])])));
  const tokenizer = createTokenizer(files as Record<DictName, ArrayBuffer>);
  const summarize = (s: string) => summarizeTokens(tokenizer.tokenize(s));

  it('形態素数・品詞・拍数・打鍵数', () => {
    const r = summarize('東京都に行った。');
    expect(r.morphemes).toBe(6);
    expect(r.lemmas).toBe(5);
    expect(r.pos).toEqual([
      { label: '名詞', n: 2 },
      { label: '助詞', n: 1 },
      { label: '動詞', n: 1 },
      { label: '助動詞', n: 1 },
      { label: '記号', n: 1 },
    ]);
    // トウキョウ・ト・ニ・イッ・タ
    expect(r.mora).toBe(9);
    expect(r.moraUnknown).toBe(0);
    // to u kyo u to ni i t ta .
    expect(r.keys.romaji.short).toBe(16);
    expect(r.keys.kana).toBe(11);
    expect(r.keys.flick).toBe(13);
    expect(r.keysUnknown).toBe(0);
  });

  it('空白・改行は形態素に数えない。読みの分からない語は別に数える', () => {
    const r = summarize('ABC株式会社 ※注意\n');
    expect(r.morphemes).toBe(4); // ABC・株式会社・※・注意
    expect(r.moraUnknown).toBe(1); // ABC
    expect(r.keysUnknown).toBe(1); // ※
    // ABC(3) + kabusikigaisya(14) + 空白(1) + tyuui(5) + 改行(1)
    expect(r.keys.romaji.short).toBe(24);
  });
});

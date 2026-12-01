import { describe, expect, it } from 'vitest';
import { buildPosHighlight, summarizeTokens } from './index';
import { POS_CATEGORIES } from './posColor';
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

  it('頻出語ランキング（内容語とすべて）を集計する', () => {
    const r = summarize('猫は猫が好きで、猫と走る。走った。');
    expect(r.topWords[0]).toEqual({ word: '猫', pos: '名詞', n: 3 });
    expect(r.topWords[1]).toEqual({ word: '走る', pos: '動詞', n: 2 });
    // 内容語には助詞が入らない
    expect(r.topWords.some((w) => w.pos === '助詞')).toBe(false);
    // すべてには助詞も含まれる
    expect(r.topAllWords.some((w) => w.pos === '助詞')).toBe(true);
  });

  it('品詞ハイライトで書記素ごとにカテゴリを割り当てる', () => {
    const text = '猫が走る。';
    const hl = buildPosHighlight(text, tokenizer.tokenize(text));
    const cats = [...hl.classes].map((idx) => (idx ? POS_CATEGORIES[idx - 1] : null));
    expect(cats).toEqual(['n', 'p-case', 'v', 'v', 'sym-punct']);
    expect(hl.counts).toMatchObject({ noun: 1, verb: 1, gray: 1, blue: 1 });
  });
});

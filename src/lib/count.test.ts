import { describe, expect, it } from 'vitest';
import { flaggedCodePoints, graphemeWidth } from './chars';
import { breakdown, countVariants, proseStats, splitSentences } from './count';
import { simulateGenkou } from './genkou';
import { kanjiClass } from './kanji';
import { countSjis, encodeSjis } from './sjis';
import { countX, findUrls } from './twitter';

describe('countVariants', () => {
  it('counts graphemes, code points, UTF-16 units and widths', () => {
    const v = countVariants('aあ👨‍👩‍👧\n');
    expect(v.graphemes).toBe(4);
    expect(v.codePoints).toBe(8);
    expect(v.utf16Units).toBe(11);
    expect(v.halfFull).toBe(1 + 2 + 2); // 改行は数えない
    expect(v.ratio35).toBeCloseTo((3 + 5 + 5) / 5);
    expect(v.utf8Bytes).toBe(1 + 3 + 18 + 1);
    expect(v.utf16Bytes).toBe(22);
  });

  it('treats halfwidth katakana as half and Greek as full', () => {
    expect(graphemeWidth('ｱ')).toBe(1);
    expect(graphemeWidth('α')).toBe(2);
    expect(graphemeWidth('é')).toBe(1);
    expect(graphemeWidth('​')).toBe(0);
  });
});

describe('Shift_JIS', () => {
  it('encodes like CP932', () => {
    expect(encodeSjis('あ'.codePointAt(0)!)).toEqual([0x82, 0xa0]);
    expect(encodeSjis('①'.codePointAt(0)!)).toEqual([0x87, 0x40]);
    expect(encodeSjis('ｱ'.codePointAt(0)!)).toEqual([0xb1]);
    expect(encodeSjis('髙'.codePointAt(0)!)).toEqual([0xfb, 0xfc]); // IBM 拡張を優先
    expect(encodeSjis('😀'.codePointAt(0)!)).toBeNull();
  });

  it('counts bytes and unencodable chars', () => {
    expect(countSjis('aあ😀')).toEqual({ bytes: 1 + 2 + 1, unencodable: 1 });
  });
});

describe('countX', () => {
  it('weights CJK as 2 and ASCII as 1', () => {
    expect(countX('あいう').weighted).toBe(6);
    expect(countX('abc').weighted).toBe(3);
    expect(countX('“quote”').weighted).toBe(7);
  });

  it('counts each emoji as 2 regardless of length', () => {
    expect(countX('👨‍👩‍👧').weighted).toBe(2);
    expect(countX('🇯🇵👍🏽').weighted).toBe(4);
  });

  it('counts URLs as 23', () => {
    expect(countX('見て https://example.com/very/long/path?query=1 です').weighted).toBe(4 + 1 + 23 + 1 + 4);
    expect(countX('example.com').weighted).toBe(23);
    expect(findUrls('(https://ja.wikipedia.org/wiki/A_(B))。')).toEqual([{ start: 1, end: 36 }]);
    expect(findUrls('mail@example.com')).toEqual([]);
  });
});

describe('simulateGenkou', () => {
  const opts = { cols: 20, rows: 20, pairHalfwidth: true, indent: false };

  it('counts lines per paragraph', () => {
    expect(simulateGenkou('', opts).lines).toBe(0);
    expect(simulateGenkou('あ\n\nい', opts).lines).toBe(3);
    expect(simulateGenkou('あ'.repeat(21), opts).lines).toBe(2);
  });

  it('hangs punctuation at the line end instead of starting a new line', () => {
    expect(simulateGenkou('あ'.repeat(20) + '。」', opts).lines).toBe(1);
    expect(simulateGenkou('あ'.repeat(20) + '。」」', opts).lines).toBe(2);
  });

  it('moves an opening bracket at the last cell to the next line', () => {
    expect(simulateGenkou('あ'.repeat(19) + '「い」', opts).lines).toBe(2);
    expect(simulateGenkou('あ'.repeat(19) + '「', { ...opts, cols: 20 }).filledCells).toBe(20);
  });

  it('pairs halfwidth alphanumerics and indents', () => {
    expect(simulateGenkou('a'.repeat(40), opts).lines).toBe(1);
    expect(simulateGenkou('a'.repeat(40), { ...opts, pairHalfwidth: false }).lines).toBe(2);
    expect(simulateGenkou('あ'.repeat(20), { ...opts, indent: true }).lines).toBe(2);
    expect(simulateGenkou('あ'.repeat(400), opts)).toMatchObject({ pages: 1, lastPageLines: 20 });
    expect(simulateGenkou('あ'.repeat(401), opts)).toMatchObject({ pages: 2, lastPageLines: 1 });
  });
});

describe('kanjiClass', () => {
  it('classifies by grade, jouyou, jinmeiyou', () => {
    expect(kanjiClass('一')).toBe('g1');
    expect(kanjiClass('茨')).toBe('g4');
    expect(kanjiClass('亜')).toBe('sec');
    expect(kanjiClass('𠮟')).toBe('sec');
    expect(kanjiClass('叱')).toBe('sec');
    expect(kanjiClass('凜')).toBe('jin');
    expect(kanjiClass('鬱')).toBe('sec');
    expect(kanjiClass('龘')).toBe('out');
    expect(kanjiClass('あ')).toBeNull();
    expect(kanjiClass('々')).toBeNull();
  });
});

describe('breakdown / flagged', () => {
  it('counts kinds and invisible chars', () => {
    const b = breakdown('ひらカナ漢字ABC123、 　😀​\n');
    expect(b.kinds).toMatchObject({ hiragana: 2, katakana: 2, kanji: 2, latin: 3, digit: 3, punct: 1, space: 2, emoji: 1, newline: 1 });
    expect([...b.flagged]).toEqual([[0x200b, 1]]);
  });

  it('does not flag ZWJ in emoji or variation selectors after a base char', () => {
    expect(flaggedCodePoints('👨‍👩‍👧')).toEqual([]);
    expect(flaggedCodePoints('葛\u{E0100}')).toEqual([]);
    expect(flaggedCodePoints('あ‍')).toEqual([0x200d]);
  });
});

describe('sentences', () => {
  it('does not split inside brackets', () => {
    expect(splitSentences('「はい。そうです。」と言った。次の文！？\n段落')).toEqual([
      '「はい。そうです。」と言った。',
      '次の文！？',
      '段落',
    ]);
    expect(splitSentences('Pi is 3.14. Yes.')).toEqual(['Pi is 3.14.', 'Yes.']);
  });

  it('computes averages', () => {
    expect(proseStats('あいう。えお。\n\nか')).toMatchObject({ sentences: 3, paragraphs: 2, avgSentence: 8 / 3, maxSentence: 4 });
  });
});

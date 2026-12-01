import { describe, expect, it } from 'vitest';
import { flaggedCodePoints, graphemeWidth } from './chars';
import { breakdown, lineRange, measure, proseStats, splitSentences, splitSentenceSpans } from './count';
import { columnWidth, summarizeLines, zenkakuWidth } from './width';
import { simulateGenkou } from './genkou';
import { kanjiClass } from './kanji';
import { countEucJp, countIso2022Jp, countSjis, encodeSjis } from './japaneseEncodings';
import { countX } from './twitter';
import { loadIvd } from './unicode/ivd';
import { loadUcd, parseDecomposition } from './unicode/ucd';

describe('measure', () => {
  it('counts graphemes, code points, UTF-16 units and words', () => {
    const v = measure('aあ👨‍👩‍👧\n');
    expect(v).toMatchObject({ chars: 4, codePoints: 8, utf16Units: 11, utf8Bytes: 1 + 3 + 18 + 1, utf16Bytes: 22 });
    expect(measure('Hello, world!  こんにちは。').spaceWords).toBe(3);
    expect(measure('「はい」、そう。 ok').charsNoSpacePunct).toBe(6);
    expect(measure('😀❤️👨‍👩‍👧‍👦1️⃣、※').charsNoSpacePunct).toBe(4);
    expect(measure('あ👨‍👩‍👧‍👦').charsNoSpacePunct).toBe(2);
  });

  it('treats Shift_JIS single-byte chars as half width', () => {
    expect(graphemeWidth('a')).toBe(1);
    expect(graphemeWidth('ｱ')).toBe(1);
    expect(graphemeWidth('é')).toBe(2);
    expect(graphemeWidth('α')).toBe(2);
    expect(graphemeWidth('\u200b')).toBe(0);
  });
});

describe('width', () => {
  const eaw = (cp: number) => (cp === 0x3042 ? 'W' : cp === 0x25cb ? 'A' : 'Na');

  it('sums zenkaku width per line and finds the longest line', () => {
    expect(summarizeLines('あいう\nabcd\nあいうえ', zenkakuWidth)).toEqual({ total: 3 + 2 + 4, max: 4, maxLine: 3 });
    expect(summarizeLines('', zenkakuWidth)).toEqual({ total: 0, max: 0, maxLine: 0 });
  });

  it('counts monospace columns with ambiguous width and tabs', () => {
    expect(columnWidth('あa○', eaw, true)).toBe(5);
    expect(columnWidth('あa○', eaw, false)).toBe(4);
    expect(columnWidth('ab\tc', eaw, false)).toBe(9);
    expect(columnWidth('👨‍👩‍👧e\u0301', eaw, false)).toBe(3);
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

  it('counts EUC-JP like the WHATWG encoder', () => {
    expect(countEucJp('aあb')!.bytes).toBe(4);
    expect(countEucJp('漢字とkana\nテスト。')!.bytes).toBe(19);
    expect(countEucJp('ｱ¥')!.bytes).toBe(2 + 1);
    expect(countEucJp('①髙😀')).toEqual({ bytes: 2 + 2 + 1, unencodable: 1 });
    expect(countEucJp('\uE000')!.unencodable).toBe(1); // 外字は変換できない
  });

  it('counts ISO-2022-JP with escape sequences', () => {
    expect(countIso2022Jp('Hello')!.bytes).toBe(5);
    expect(countIso2022Jp('あ')!.bytes).toBe(3 + 2 + 3);
    expect(countIso2022Jp('aあb')!.bytes).toBe(1 + 3 + 2 + 3 + 1);
    expect(countIso2022Jp('あ\nい')!.bytes).toBe(17);
    expect(countIso2022Jp('漢字とkana\nテスト。')!.bytes).toBe(31);
    expect(countIso2022Jp('ｱｲ')!.bytes).toBe(3 + 4 + 3); // 半角カナは全角になる
    expect(countIso2022Jp('¥a\\')!.bytes).toBe(3 + 1 + 1 + 3 + 1); // JIS-Roman のまま a、\\ で ASCII に戻る
    expect(countIso2022Jp('あ😀')).toEqual({ bytes: 3 + 2 + 3 + 1, unencodable: 1 });
  });
});

describe('countX (twitter-text)', () => {
  it('weights CJK as 2, ASCII as 1, emoji as 2 and URLs as 23', () => {
    expect(countX('あいう').weighted).toBe(6);
    expect(countX('abc').weighted).toBe(3);
    expect(countX('👨‍👩‍👧').weighted).toBe(2);
    expect(countX('見て https://example.com/very/long/path?query=1 です')).toEqual({ weighted: 4 + 1 + 23 + 1 + 4, urls: 1 });
  });
});

describe('Unicode data', () => {
  it('looks up names and properties', async () => {
    const ucd = await loadUcd();
    expect([ucd.eaw(0x3042), ucd.eaw(0x41), ucd.eaw(0x25cb), ucd.eaw(0xff21), ucd.eaw(0xff71)]).toEqual(['W', 'Na', 'A', 'F', 'H']);
    expect(ucd.lookup(0x3042)).toMatchObject({ name: 'HIRAGANA LETTER A', gc: 'Lo', script: 'Hiragana', block: 'Hiragana', age: '1.1', eaw: 'W' });
    expect(ucd.lookup(0x4e00).name).toBe('CJK UNIFIED IDEOGRAPH-4E00');
    expect(ucd.lookup(0xd55c).name).toBe('HANGUL SYLLABLE HAN');
    expect(ucd.lookup(0x0000)).toMatchObject({ name: 'NULL', label: '<control>', gc: 'Cc' });
    expect(ucd.lookup(0x0041)).toMatchObject({ lower: 0x61, upper: null });
    expect(ucd.lookup(0xe000)).toMatchObject({ name: null, label: '<Private Use>', gc: 'Co' });
    expect(ucd.lookup(0xfffe)).toMatchObject({ label: '<noncharacter>', gc: 'Cn' });
    expect(parseDecomposition(ucd.lookup(0xfa19).decomposition!)).toEqual({ kind: '正準分解', cps: [0x795e] });
    expect(parseDecomposition(ucd.lookup(0xff21).decomposition!)).toEqual({ kind: '互換分解（全角形）', cps: [0x41] });
  });

  it('looks up IVD collections', async () => {
    const ivd = await loadIvd();
    const v = ivd.variants(0x845b);
    expect(v[0]).toEqual({ vs: 0xe0100, entries: [{ collection: 'Adobe-Japan1', id: 'CID+1481' }] });
    expect(v.find((x) => x.vs === 0xe0102)!.entries.map((e) => e.id)).toEqual(['JA1975', 'MJ022335']);
    expect(ivd.variants(0x3042)).toEqual([]);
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

  it('splits "other" by general category and script, listing only present kinds', () => {
    const b = breakdown('あ한국어Ωяé\u200b\uE000\u0301x①𝓗');
    expect(b.rows.map((r) => [r.label, r.n])).toEqual([
      ['ひらがな', 1],
      ['英字', 1],
      ['ハングル', 3],
      ['ギリシャ文字', 1],
      ['キリル文字', 1],
      ['ラテン文字（英字以外）', 1],
      ['書式制御文字', 1],
      ['私用領域の文字', 1],
      ['丸数字・ローマ数字など', 1],
      ['数学用・装飾用の文字', 1],
    ]);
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

  it('computes averages and longest line / sentence ranges', () => {
    const text = 'あいう。えお。\n\nかきくけこ';
    const p = proseStats(text);
    expect(p).toMatchObject({ sentences: 3, paragraphs: 2, avgSentence: 12 / 3, maxSentence: 5, maxLineChars: 7, maxLineNo: 1 });
    expect(text.slice(p.maxSentenceRange!.start, p.maxSentenceRange!.end)).toBe('かきくけこ');
    expect(splitSentenceSpans('  あ。  い。').map((s) => [s.text, s.start, s.end])).toEqual([
      ['あ。', 2, 4],
      ['い。', 6, 8],
    ]);
    expect(lineRange('ab\r\ncde\nf', 2)).toEqual({ start: 4, end: 7 });
    expect(lineRange('ab\ncde', 3)).toBeNull();
  });
});

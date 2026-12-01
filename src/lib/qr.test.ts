import { describe, expect, it } from 'vitest';
import { minVersion, qrVersions, sjisChars, utf8Chars } from './qr';

// 期待値は JIS X 0510 の表にある、バージョンごとの最大文字数
describe('QR コードのバージョン', () => {
  const utf8 = (s: string, e: 'L' | 'M' | 'Q' | 'H') => minVersion(utf8Chars(s), e);
  const sjis = (s: string, e: 'L' | 'M' | 'Q' | 'H') => minVersion(sjisChars(s)!, e);

  it.each([
    ['1'.repeat(41), 'L', 1],
    ['1'.repeat(42), 'L', 2],
    ['1'.repeat(17), 'H', 1],
    ['A'.repeat(25), 'L', 1],
    ['A'.repeat(26), 'L', 2],
    ['a'.repeat(17), 'L', 1],
    ['a'.repeat(18), 'L', 2],
    ['a'.repeat(14), 'M', 1],
    ['a'.repeat(2953), 'L', 40],
    ['1'.repeat(7089), 'L', 40],
  ] as const)('UTF-8 %#', (s, e, v) => expect(utf8(s, e)).toBe(v));

  it('入らなければ null', () => {
    expect(utf8('a'.repeat(2954), 'L')).toBeNull();
    expect(qrVersions('1'.repeat(7090)).utf8.L).toBeNull();
  });

  it('Shift_JIS では漢字モード（1字 13 ビット）を使う', () => {
    expect(sjis('漢'.repeat(10), 'L')).toBe(1);
    expect(sjis('漢'.repeat(11), 'L')).toBe(2);
    expect(sjis('あ'.repeat(4), 'H')).toBe(1);
    // UTF-8 では 1 字 3 バイト
    expect(utf8('漢'.repeat(5), 'L')).toBe(1);
    expect(utf8('漢'.repeat(6), 'L')).toBe(2);
  });

  it('Shift_JIS にできない字があれば sjis は null', () => {
    expect(qrVersions('😀').sjis).toBeNull();
    expect(qrVersions('漢字').sjis?.M).toBe(1);
  });
});

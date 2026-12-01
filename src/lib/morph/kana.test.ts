import { describe, expect, it } from 'vitest';
import { countMora, flickKeystrokes, kanaKeystrokes, keystrokes, romajiKeystrokes, toKatakana } from './kana';

describe('countMora', () => {
  it.each([
    ['きって', 3],
    ['きゃく', 2],
    ['トーキョー', 4],
    ['ヴァイオリン', 5],
    ['ABC', 0],
  ])('%s → %i', (s, n) => expect(countMora(s)).toBe(n));
});

describe('romajiKeystrokes', () => {
  it.each([
    ['カンジ', 5, 5], // ka n zi / ka n ji
    ['シンブン', 7, 8], // si n bu nn / shi n bu nn
    ['コンニチハ', 10, 11], // ko nn ni ti ha（な行の前の ん は nn）
    ['ホンヤ', 6, 6], // ho nn ya
    ['キッテ', 5, 5], // ki t te
    ['アッ', 4, 4], // a xtu
    ['ザッヤ', 5, 5], // za y ya
    ['ラーメン', 7, 7], // ra - me nn
    ['ジャ', 2, 2],
    ['シャチョウ', 7, 7], // sya tyo u / sha cho u（拗音はどちらも3打）
    ['フィクション', 9, 9], // fi ku syo nn / fi ku sho nn
    ['ツ', 2, 3],
    ['abc 1', 5, 5],
  ])('%s → 最短 %i・ヘボン式 %i', (s, short, hepburn) => {
    expect(romajiKeystrokes(s, 'short')).toBe(short);
    expect(romajiKeystrokes(s, 'hepburn')).toBe(hepburn);
  });
});

describe('かな入力・フリック入力', () => {
  it.each([
    ['ガッコウ', 5, 6],
    ['パン', 3, 4],
    ['ヅ', 2, 3],
    ['ヴ', 2, 3],
    ['キャ', 2, 3],
    ['ー', 1, 1],
    ['a。', 2, 2],
  ])('%s → かな %i・フリック %i', (s, kana, flick) => {
    expect(kanaKeystrokes(s)).toBe(kana);
    expect(flickKeystrokes(s)).toBe(flick);
  });

  it('ひらがなはカタカナにしてから数える', () => {
    expect(toKatakana('がっこう')).toBe('ガッコウ');
    expect(keystrokes('がっこう')).toEqual({ romaji: { short: 6, hepburn: 6 }, kana: 5, flick: 6 });
  });
});

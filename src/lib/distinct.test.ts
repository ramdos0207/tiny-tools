import { describe, expect, it } from 'vitest';
import { distinctStats } from './distinct';

describe('distinctStats', () => {
  it('空白・改行を除いて、字の種類を数える', () => {
    const d = distinctStats('猫の手も借りたい猫\n 👨‍👩‍👧');
    expect(d.graphemes).toBe(9); // 猫の手も借りたい（8 種類）＋ 絵文字
    expect(d.top[0]).toEqual({ char: '猫', n: 2 });
    // 家族の絵文字は 👨 ZWJ 👩 ZWJ 👧 の 5 コードポイント（ZWJ は 1 種類）
    expect(d.codePoints).toBe(8 + 4);
  });
});

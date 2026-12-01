import { describe, expect, it } from 'vitest';
import { measure } from './count';
import { computeSetDiff } from './setDiff';
import { computeTextDiff, foldRows, inlineDiff, toUnified } from './textDiff';

describe('measure', () => {
  it('counts graphemes, lines, bytes', () => {
    const s = measure('こんにちは 世界\n👨‍👩‍👧　abc\r\n');
    expect(s.chars).toBe(15); // こんにちは(5)+空白+世界(2)+改行+家族絵文字(1)+全角空白+abc(3)+改行
    expect(s.charsNoNewline).toBe(13);
    expect(s.charsNoSpace).toBe(11);
    expect(s.lines).toBe(3);
  });

  it('treats empty text as zero lines', () => {
    expect(measure('').lines).toBe(0);
    expect(measure('').chars).toBe(0);
  });
});

describe('computeSetDiff', () => {
  const opts = { trim: true, ignoreEmpty: true, ignoreCase: false, unique: true };

  it('splits lines into A-only, B-only and common', () => {
    const r = computeSetDiff('apple\nbanana\ncherry\napple\n', 'banana\n  date \ncherry', opts);
    expect(r).toEqual({ onlyA: ['apple'], onlyB: ['date'], both: ['banana', 'cherry'] });
  });

  it('respects ignoreCase and unique=false', () => {
    const r = computeSetDiff('A\na\nb', 'a', { ...opts, ignoreCase: true, unique: false });
    expect(r).toEqual({ onlyA: ['b'], onlyB: [], both: ['A', 'a'] });
  });
});

describe('computeTextDiff', () => {
  const opts = { ignoreWhitespace: false, ignoreCase: false };

  it('pairs changed lines and highlights inline changes', () => {
    const r = computeTextDiff('one\nhello world\nthree', 'one\nhello there world\nthree\nfour', opts);
    if (!r.ok) throw new Error();
    expect(r.added).toBe(2);
    expect(r.removed).toBe(1);
    expect(r.rows.map((x) => x.kind)).toEqual(['equal', 'change', 'equal', 'change']);
    expect(r.rows[1].b!.segs).toEqual([
      { text: 'hello ', hl: false },
      { text: 'there ', hl: true },
      { text: 'world', hl: false },
    ]);
    expect(r.rows[3].a).toBeNull();
  });

  it('ignores whitespace and case when asked', () => {
    const r = computeTextDiff('Foo  bar', ' foo bar ', { ignoreWhitespace: true, ignoreCase: true });
    expect(r.ok && r.added + r.removed).toBe(0);
  });

  it('does not inline-highlight unrelated lines', () => {
    expect(inlineDiff('完全に別の行', 'xyz')).toBeNull();
  });

  it('folds distant unchanged rows and converts to unified', () => {
    const a = Array.from({ length: 20 }, (_, i) => `line${i}`);
    const b = [...a];
    b[10] = 'changed';
    const r = computeTextDiff(a.join('\n'), b.join('\n'), opts);
    if (!r.ok) throw new Error();
    const items = foldRows(r.rows, 3);
    expect(items[0]).toEqual({ kind: 'fold', count: 7 });
    expect(items.at(-1)).toEqual({ kind: 'fold', count: 6 });
    const unified = toUnified(items);
    expect(unified.map((l) => l.kind)).toEqual([
      'fold', 'equal', 'equal', 'equal', 'del', 'ins', 'equal', 'equal', 'equal', 'fold',
    ]);
  });
});

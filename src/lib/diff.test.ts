import { describe, expect, it } from 'vitest';
import { diff, type Op } from './diff';

function lcsLength<T>(a: T[], b: T[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
}

/** 操作列から a と b を復元できるか、順序が正しいかを確認 */
function assertValid<T>(a: T[], b: T[], ops: Op[]) {
  const ra: T[] = [];
  const rb: T[] = [];
  for (const op of ops) {
    if (op.type === 'equal') {
      expect(a[op.a]).toBe(b[op.b]);
      expect(op.a).toBe(ra.length);
      expect(op.b).toBe(rb.length);
      ra.push(a[op.a]);
      rb.push(b[op.b]);
    } else if (op.type === 'delete') {
      expect(op.a).toBe(ra.length);
      ra.push(a[op.a]);
    } else {
      expect(op.b).toBe(rb.length);
      rb.push(b[op.b]);
    }
  }
  expect(ra).toEqual(a);
  expect(rb).toEqual(b);
}

describe('diff', () => {
  it('handles empty inputs', () => {
    expect(diff([], [])).toEqual([]);
    expect(diff(['x'], [])).toEqual([{ type: 'delete', a: 0 }]);
    expect(diff([], ['x'])).toEqual([{ type: 'insert', b: 0 }]);
  });

  it('finds a minimal edit script on random inputs', () => {
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let t = 0; t < 500; t++) {
      const gen = () => Array.from({ length: Math.floor(rand() * 12) }, () => 'abcd'[Math.floor(rand() * 4)]);
      const a = gen();
      const b = gen();
      const ops = diff(a, b)!;
      assertValid(a, b, ops);
      const equal = ops.filter((o) => o.type === 'equal').length;
      expect(equal).toBe(lcsLength(a, b));
    }
  });

  it('gives up when exceeding maxEdits', () => {
    expect(diff(['a', 'b', 'c'], ['x', 'y', 'z'], { maxEdits: 2 })).toBeNull();
  });
});

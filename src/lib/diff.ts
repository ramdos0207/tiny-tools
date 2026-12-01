/**
 * Myers の O(ND) 差分アルゴリズム。
 * 2つの配列を比較し、equal / delete / insert の編集操作列を返す。
 */

export type Op =
  | { type: 'equal'; a: number; b: number }
  | { type: 'delete'; a: number }
  | { type: 'insert'; b: number };

export interface DiffOptions {
  /** 編集距離がこれを超えたら打ち切って null を返す（巨大入力でのフリーズ防止） */
  maxEdits?: number;
}

export function diff<T>(a: readonly T[], b: readonly T[], options: DiffOptions = {}): Op[] | null {
  const n = a.length;
  const m = b.length;

  // 共通の先頭・末尾を先に取り除いて計算量を減らす
  let start = 0;
  while (start < n && start < m && a[start] === b[start]) start++;
  let endA = n;
  let endB = m;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const middle = myers(a.slice(start, endA), b.slice(start, endB), options.maxEdits);
  if (!middle) return null;

  const ops: Op[] = [];
  for (let i = 0; i < start; i++) ops.push({ type: 'equal', a: i, b: i });
  for (const op of middle) {
    if (op.type === 'equal') ops.push({ type: 'equal', a: op.a + start, b: op.b + start });
    else if (op.type === 'delete') ops.push({ type: 'delete', a: op.a + start });
    else ops.push({ type: 'insert', b: op.b + start });
  }
  for (let i = 0; i < n - endA; i++) ops.push({ type: 'equal', a: endA + i, b: endB + i });
  return ops;
}

function myers<T>(a: readonly T[], b: readonly T[], maxEdits?: number): Op[] | null {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  // trace[d] には d 回目のループ開始時点の v（k ∈ [-d-1, d+1] の範囲）を保存する
  const trace: Int32Array[] = [];

  for (let d = 0; d <= max; d++) {
    if (maxEdits !== undefined && d > maxEdits) return null;
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])
          ? v[offset + k + 1]
          : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) return backtrack(trace, n, m);
    }
  }
  /* c8 ignore next */
  throw new Error('unreachable');
}

function backtrack(trace: Int32Array[], n: number, m: number): Op[] {
  const ops: Op[] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d];
    const base = d + 1; // v[k + base] が元の V[k]
    const k = x - y;
    const prevK = k === -d || (k !== d && v[k - 1 + base] < v[k + 1 + base]) ? k + 1 : k - 1;
    const prevX = v[prevK + base];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      ops.push({ type: 'equal', a: x - 1, b: y - 1 });
      x--;
      y--;
    }
    if (d > 0) {
      if (x === prevX) ops.push({ type: 'insert', b: y - 1 });
      else ops.push({ type: 'delete', a: x - 1 });
    }
    x = prevX;
    y = prevY;
  }
  return ops.reverse();
}

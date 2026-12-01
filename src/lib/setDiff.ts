import { splitLines } from './textDiff';

export interface SetDiffOptions {
  /** 各行の前後の空白を取り除く */
  trim: boolean;
  /** 空行を無視する */
  ignoreEmpty: boolean;
  /** 大文字・小文字を区別しない */
  ignoreCase: boolean;
  /** 重複する行を1つにまとめる */
  unique: boolean;
}

export interface SetDiffResult {
  onlyA: string[];
  onlyB: string[];
  both: string[];
}

type Line = { text: string; key: string };

/** 2つのテキストを行の集合として比較する。結果の並び順は元のテキストの順 */
export function computeSetDiff(aText: string, bText: string, opts: SetDiffOptions): SetDiffResult {
  const prepare = (text: string): Line[] =>
    splitLines(text)
      .map((line) => {
        const t = opts.trim ? line.trim() : line;
        return { text: t, key: opts.ignoreCase ? t.toLowerCase() : t };
      })
      .filter((l) => !(opts.ignoreEmpty && l.key.trim() === ''));

  const a = prepare(aText);
  const b = prepare(bText);
  const aKeys = new Set(a.map((l) => l.key));
  const bKeys = new Set(b.map((l) => l.key));

  const pick = (lines: Line[], pred: (key: string) => boolean) => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const l of lines) {
      if (!pred(l.key)) continue;
      if (opts.unique) {
        if (seen.has(l.key)) continue;
        seen.add(l.key);
      }
      out.push(l.text);
    }
    return out;
  };

  return {
    onlyA: pick(a, (k) => !bKeys.has(k)),
    onlyB: pick(b, (k) => !aKeys.has(k)),
    both: pick(a, (k) => bKeys.has(k)),
  };
}

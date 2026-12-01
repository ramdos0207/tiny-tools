// 文字の種類数（同じ字は1回と数える）。空白・改行は数えない。

import { eachGrapheme } from './chars';

export interface DistinctStats {
  /** 書記素の種類数 */
  graphemes: number;
  /** コードポイントの種類数 */
  codePoints: number;
  /** よく出てくる字（多い順に最大 limit 個。同じ回数なら先に出てきた順） */
  top: { char: string; n: number }[];
}

export function distinctStats(text: string, limit = 5): DistinctStats {
  const freq = new Map<string, number>();
  const cps = new Set<number>();
  for (const g of eachGrapheme(text)) {
    if (/^\s+$/u.test(g)) continue;
    freq.set(g, (freq.get(g) ?? 0) + 1);
    for (const ch of g) cps.add(ch.codePointAt(0)!);
  }
  // sort は安定なので、同じ回数なら Map に入った順（先に出てきた順）のまま
  const top = [...freq]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([char, n]) => ({ char, n }));
  return { graphemes: freq.size, codePoints: cps.size, top };
}

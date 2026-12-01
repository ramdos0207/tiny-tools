// 文字数カウントの重い計算。Web Worker（analysis.worker.ts）で動かす。
// 引数と戻り値は postMessage で送れる値（構造化複製できるもの）にすること。関数やクラスのインスタンスは送れない。
// 呼び出し側は background.svelte.ts の Background / runTask を使う。

import { eachGrapheme, flaggedCodePoints } from './chars';
import { findConfusables } from './confusables';
import { compressStats } from './compress';
import { breakdown, measure, proseStats } from './count';
import { distinctStats } from './distinct';
import { simulateGenkou } from './genkou';
import { countEucJp, countIso2022Jp, countSjis, type EncodedCount } from './japaneseEncodings';
import { kanjiClass, type KanjiClass } from './kanji';
import { countBy } from './limits';
import { analyzeMorph } from './morph';
import { countNormalizeChanges } from './normalize';
import { qrVersions } from './qr';
import { readingUnits } from './reading';
import { countGemma, countO200k } from './tokens';
import { loadUcd } from './unicode/ucd';
import { columnWidth, summarizeLines, zenkakuWidth } from './width';

export interface RenderCounts {
  kanji: Record<KanjiClass, number>;
  /** 見えない・紛らわしい文字の数 */
  flagged: number;
}

/** 表示欄の凡例に出す数（数えないものも含めた、元のテキスト全体について） */
export function renderCounts(text: string): RenderCounts {
  const kanji: Record<KanjiClass, number> = { g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, g6: 0, sec: 0, jin: 0, out: 0 };
  let flagged = 0;
  for (const g of eachGrapheme(text)) {
    const c = kanjiClass(g);
    if (c) kanji[c]++;
    flagged += flaggedCodePoints(g).length;
  }
  return { kanji, flagged };
}

export const tasks = {
  measure,
  breakdown,
  proseStats,
  genkou: simulateGenkou,
  countBy,
  readingUnits,
  countNormalizeChanges,
  findConfusables,
  renderCounts,
  /** 辞書を読み込めなかったときは null */
  o200k: (text: string) => countO200k(text).catch(() => null),
  gemma: (text: string) => countGemma(text).catch(() => null),
  /** 形態素解析。辞書を読み込めなかったときは null */
  morph: (text: string) => analyzeMorph(text).catch(() => null),
  compress: compressStats,
  distinct: (text: string) => distinctStats(text),
  qr: qrVersions,
  /** Shift_JIS・ISO-2022-JP・EUC-JP の順 */
  legacy: (text: string): (EncodedCount | null)[] => [countSjis(text), countIso2022Jp(text), countEucJp(text)],
  zenkaku: (text: string) => summarizeLines(text, zenkakuWidth),
  columns: async (text: string, ambiguousWide: boolean) => {
    const ucd = await loadUcd();
    return summarizeLines(text, (line) => columnWidth(line, (cp) => ucd.eaw(cp), ambiguousWide));
  },
};

export type Tasks = typeof tasks;
export type TaskName = keyof Tasks;
export type TaskArgs<K extends TaskName> = Parameters<Tasks[K]>;
export type TaskResult<K extends TaskName> = Awaited<ReturnType<Tasks[K]>>;

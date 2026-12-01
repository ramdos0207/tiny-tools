// 文字数カウントの重い計算。Web Worker（analysis.worker.ts）で動かす。
// 引数と戻り値は postMessage で送れる値（構造化複製できるもの）にすること。関数やクラスのインスタンスは送れない。
// 呼び出し側は background.svelte.ts の Background / runTask を使う。

import { eachGrapheme, flaggedCodePoints, graphemes } from './chars';
import { findConfusables } from './confusables';
import { compressStats } from './compress';
import { breakdown, measure, proseStats } from './count';
import { distinctStats } from './distinct';
import { simulateGenkou } from './genkou';
import { countEucJp, countIso2022Jp, countSjis, type EncodedCount } from './japaneseEncodings';
import { kanjiClass, type KanjiClass } from './kanji';
import { countBy } from './limits';
import { analyzeMorph, highlightPos } from './morph';
import { countNormalizeChanges } from './normalize';
import { qrVersions } from './qr';
import { readingUnits } from './reading';
import { countGemma, countO200k, tokenizeGemmaSpans, tokenizeO200kSpans, type TokenSpan } from './tokens';
import { jisClass, loadJis, type JisClass } from './unicode/jis';
import { loadUcd } from './unicode/ucd';
import { columnWidth, summarizeLines, zenkakuWidth } from './width';

export interface RenderCounts {
  kanji: Record<KanjiClass, number>;
  /** 見えない文字の数 */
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

export async function jisCounts(text: string): Promise<Record<JisClass, number>> {
  const counts: Record<JisClass, number> = { l1: 0, l2: 0, l3: 0, l4: 0, sup: 0, out: 0 };
  if (!text) return counts;
  const jis = await loadJis();
  for (const g of eachGrapheme(text)) {
    const c = jisClass(jis, g);
    if (c) counts[c]++;
  }
  return counts;
}

export interface TokenHighlightResult {
  /** 書記素ごとのトークン色番号（0: なし, 1..5: 交互の色） */
  classes: Uint8Array;
  /** トークン数 */
  total: number;
}

function spansToClasses(text: string, spans: TokenSpan[]): Uint8Array {
  const gs = graphemes(text);
  const classes = new Uint8Array(gs.length);
  let s = 0;
  for (let i = 0; i < gs.length; i++) {
    const at = gs[i].start;
    while (s < spans.length && spans[s].end <= at) s++;
    if (s < spans.length && spans[s].start <= at) classes[i] = (s % 5) + 1;
  }
  return classes;
}

export async function tokenHighlight(model: 'o200k' | 'gemma', text: string): Promise<TokenHighlightResult | null> {
  if (!text) return { classes: new Uint8Array(0), total: 0 };
  try {
    const { spans, total } = model === 'o200k' ? await tokenizeO200kSpans(text) : await tokenizeGemmaSpans(text);
    return { classes: spansToClasses(text, spans), total };
  } catch {
    return null;
  }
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
  jisCounts: (text: string) => jisCounts(text).catch(() => null),
  tokenHighlight,
  posHighlight: (text: string) => highlightPos(text).catch(() => null),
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

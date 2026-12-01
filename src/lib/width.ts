// 「幅」の計算。行ごとに測って、合計と最も長い行を出す。
//
// - 全角換算: 全角=1、半角（Shift_JIS で1バイトの文字）=0.5。「全角○字以内」の指定に合わせた幅
// - 等幅の桁数: Unicode の東アジアの文字幅（UAX #11）で、F・W=2桁、それ以外=1桁。曖昧（A）はどちらか選ぶ。
//   ターミナルや等幅フォントで何桁使うか（wcwidth と同じ考え方）。タブは8桁ごとのタブ位置まで進める
// - 表示幅: 実際のフォントで測った幅を「水」の送り幅で割ったもの（CSS の ic / ric と同じ単位）。測るのは画面側

import { eachGrapheme, graphemeWidth, isEmoji, isZeroWidth } from './chars';
import { normalizeNewlines } from './count';

export interface LineWidthSummary {
  total: number;
  /** 最も長い行の幅 */
  max: number;
  /** 最も長い行の行番号（1始まり。テキストが空なら 0） */
  maxLine: number;
}

export function summarizeLines(raw: string, widthOf: (line: string) => number): LineWidthSummary {
  const text = normalizeNewlines(raw);
  if (text === '') return { total: 0, max: 0, maxLine: 0 };
  let total = 0;
  let max = -1;
  let maxLine = 0;
  text.split('\n').forEach((line, i) => {
    const w = widthOf(line);
    total += w;
    if (w > max) {
      max = w;
      maxLine = i + 1;
    }
  });
  return { total, max, maxLine };
}

/** 全角換算の幅（全角=1, 半角=0.5） */
export function zenkakuWidth(line: string): number {
  let halves = 0;
  for (const g of eachGrapheme(line)) halves += graphemeWidth(g);
  return halves / 2;
}

const TAB_SIZE = 8;

/** 等幅で表示したときの桁数。eaw は東アジアの文字幅を返す関数 */
export function columnWidth(line: string, eaw: (cp: number) => string, ambiguousWide: boolean): number {
  let col = 0;
  for (const g of eachGrapheme(line)) {
    if (g === '\t') {
      col = (Math.floor(col / TAB_SIZE) + 1) * TAB_SIZE;
      continue;
    }
    if (isEmoji(g)) {
      col += 2;
      continue;
    }
    const cp = g.codePointAt(0)!;
    if (isZeroWidth(cp)) continue;
    const w = eaw(cp);
    col += w === 'W' || w === 'F' || (w === 'A' && ambiguousWide) ? 2 : 1;
  }
  return col;
}

// 原稿用紙に書いたときの行数・枚数のシミュレーション
//
// 決まりごと（一般的な原稿用紙の書き方に合わせる）
// - 改行（段落の区切り）ごとに新しい行から書き始める。空行も1行使う
// - 句読点・閉じかっこが行頭に来るときは、前の行の最後のマスに入れる（ぶら下げ）。2文字まで
// - 開きかっこが行末（最後のマス）に来るときは、そのマスを空けて次の行に送る
// - オプションで、半角英数字は1マスに2文字入れる・段落の頭を1マス下げる

import { eachGrapheme, isHalfWidthCodePoint } from './chars';

export interface GenkouPreset {
  value: string;
  label: string;
  cols: number;
  rows: number;
}

export const GENKOU_PRESETS: GenkouPreset[] = [
  { value: '400', label: '400字詰め（20字×20行）', cols: 20, rows: 20 },
  { value: '200', label: '200字詰め（20字×10行）', cols: 20, rows: 10 },
  { value: '150', label: '150字詰め（15字×10行）', cols: 15, rows: 10 },
  { value: '40x30', label: '1,200字（40字×30行）', cols: 40, rows: 30 },
  { value: '40x34', label: '1,360字（40字×34行・公募）', cols: 40, rows: 34 },
  { value: '40x40', label: '1,600字（40字×40行）', cols: 40, rows: 40 },
  { value: '42x34', label: '1,428字（42字×34行・文庫）', cols: 42, rows: 34 },
];

export interface GenkouOptions {
  cols: number;
  rows: number;
  /** 半角の英数字・記号を1マスに2文字入れる */
  pairHalfwidth: boolean;
  /** 字下げのない段落の頭を1マス空ける */
  indent: boolean;
}

export interface GenkouResult {
  /** 使う行数 */
  lines: number;
  /** 枚数（端数切り上げ） */
  pages: number;
  /** 最後の1枚で使う行数 */
  lastPageLines: number;
  /** 文字の入ったマスの数 */
  filledCells: number;
}

const HANG = new Set([...'、。，．,.」』）】〕〉》］｝〙〗”’)]}']);
const OPEN = new Set([...'「『（【〔〈《［｛〘〖“‘([{']);

function isHalfAscii(g: string): boolean {
  const cp = g.codePointAt(0)!;
  return g.length === 1 && cp >= 0x20 && cp < 0x7f && isHalfWidthCodePoint(cp);
}

/** 1段落をマス（1マスに入る文字列）の列にする */
function toCells(paragraph: string, pairHalfwidth: boolean): string[] {
  const cells: string[] = [];
  let pending = '';
  for (const g of eachGrapheme(paragraph)) {
    if (pairHalfwidth && isHalfAscii(g) && !HANG.has(g) && !OPEN.has(g)) {
      pending += g;
      if (pending.length === 2) {
        cells.push(pending);
        pending = '';
      }
      continue;
    }
    if (pending) {
      cells.push(pending);
      pending = '';
    }
    cells.push(g);
  }
  if (pending) cells.push(pending);
  return cells;
}

export function simulateGenkou(raw: string, opts: GenkouOptions): GenkouResult {
  const text = raw.replace(/\r\n?/g, '\n');
  const cols = Math.max(1, Math.floor(opts.cols) || 1);
  const rows = Math.max(1, Math.floor(opts.rows) || 1);
  let lines = 0;
  let filledCells = 0;
  if (text !== '') {
    for (const paragraph of text.split('\n')) {
      const cells = toCells(paragraph, opts.pairHalfwidth);
      filledCells += cells.length;
      lines++;
      let col = opts.indent && cells.length > 0 && !/^[\s「『（【]/.test(cells[0]) ? 1 : 0;
      let hanging = 0;
      for (const cell of cells) {
        if (col >= cols) {
          if (HANG.has(cell) && hanging < 2) {
            hanging++;
            continue;
          }
          lines++;
          col = 0;
          hanging = 0;
        }
        if (OPEN.has(cell) && col === cols - 1) {
          lines++;
          col = 0;
        }
        col++;
      }
    }
  }
  const pages = Math.ceil(lines / rows);
  return { lines, pages, lastPageLines: lines - Math.max(0, pages - 1) * rows, filledCells };
}

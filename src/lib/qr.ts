// QR コードに入れるのに必要な、いちばん小さいバージョン（型番）を求める。
//
// データは数字・英数字（0-9 A-Z と空白 $%*+-./:）・8ビットバイト・漢字の4つのモードを組み合わせて入れられる。
// どこでモードを切り替えるといちばん短くなるかは、Project Nayuki の QR Code generator library と同じ動的計画法で決める。
// - UTF-8: バイトモードの中身を UTF-8 にする（いまの QR コード作成ツールの多くはこれ）
// - Shift_JIS: Shift_JIS の2バイト文字は漢字モード（1字 13 ビット）、それ以外はバイトモードで Shift_JIS にする
// 誤り訂正の表は JIS X 0510（ISO/IEC 18004）のもの。

import { normalizeNewlines } from './count';
import { encodeSjis, sjisAvailable } from './japaneseEncodings';

export type EcLevel = 'L' | 'M' | 'Q' | 'H';
export const EC_LEVELS: EcLevel[] = ['L', 'M', 'Q', 'H'];

// バージョンごとの、1ブロックの誤り訂正コード語数とブロック数（添字 0 は使わない）
// prettier-ignore
const ECC_PER_BLOCK: Record<EcLevel, number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
// prettier-ignore
const NUM_BLOCKS: Record<EcLevel, number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

/** データを置けるモジュール（マス）の数。位置検出パターンなどの機能パターンを除いたもの */
function rawDataModules(ver: number): number {
  let n = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const align = Math.floor(ver / 7) + 2;
    n -= (25 * align - 10) * align - 55;
    if (ver >= 7) n -= 36;
  }
  return n;
}

/** データに使えるビット数 */
export function dataCapacityBits(ver: number, ecl: EcLevel): number {
  return (Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK[ecl][ver] * NUM_BLOCKS[ecl][ver]) * 8;
}

/** 1辺のモジュール数 */
export const qrSize = (ver: number) => 17 + ver * 4;

const BYTE = 0;
const ALNUM = 1;
const NUMERIC = 2;
const KANJI = 3;
const MODES = [BYTE, ALNUM, NUMERIC, KANJI];

/** 文字数指示子のビット数。[バイト, 英数字, 数字, 漢字] × [1〜9, 10〜26, 27〜40] */
const COUNT_BITS = [
  [8, 16, 16],
  [9, 11, 13],
  [10, 12, 14],
  [8, 10, 12],
];
const versionGroup = (ver: number) => (ver <= 9 ? 0 : ver <= 26 ? 1 : 2);
const GROUP_RANGES = [
  [1, 9],
  [10, 26],
  [27, 40],
];

const ALNUM_CHARS = new Set([...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:']);

interface QrChar {
  /** バイトモードで入れるときのバイト数 */
  bytes: number;
  alnum: boolean;
  numeric: boolean;
  kanji: boolean;
}

/** モードごとの、1文字あたりのビット数 × 6（数字は 10/3 ビット、英数字は 11/2 ビットなので6倍して整数にする） */
function charCost(c: QrChar, mode: number): number {
  switch (mode) {
    case BYTE:
      return c.bytes * 8 * 6;
    case ALNUM:
      return c.alnum ? 33 : Infinity;
    case NUMERIC:
      return c.numeric ? 20 : Infinity;
    default:
      return c.kanji ? 78 : Infinity;
  }
}

function segmentDataBits(mode: number, chars: QrChar[]): number {
  const n = chars.length;
  switch (mode) {
    case BYTE:
      return chars.reduce((a, c) => a + c.bytes * 8, 0);
    case ALNUM:
      return 11 * Math.floor(n / 2) + 6 * (n % 2);
    case NUMERIC:
      return 10 * Math.floor(n / 3) + [0, 4, 7][n % 3];
    default:
      return 13 * n;
  }
}

/** バージョンの区分 group で、モードの切り替えをいちばんよくしたときのビット数 */
export function encodedBits(chars: QrChar[], group: number): number {
  if (chars.length === 0) return 0;
  const head = MODES.map((m) => (4 + COUNT_BITS[m][group]) * 6);
  // costs[m]: ここまでを入れて、次の文字をモード m で続けるときのコスト。from[i][m]: そのときの i 文字目のモード
  let costs = head.slice();
  const from: Int8Array[] = [];
  for (const c of chars) {
    const cur = MODES.map((m) => costs[m] + charCost(c, m));
    const mode = Int8Array.from(MODES);
    // この文字の後でモードを切り替える（新しいセグメントの見出しのぶんを足す）
    const stay = cur.slice();
    for (const next of MODES) {
      for (const prev of MODES) {
        if (stay[prev] === Infinity) continue;
        const cost = Math.ceil(stay[prev] / 6) * 6 + head[next];
        if (cost < cur[next]) {
          cur[next] = cost;
          mode[next] = prev;
        }
      }
    }
    from.push(mode);
    costs = cur;
  }
  // 後ろからたどって、各文字のモードを決める
  let state = MODES.reduce((best, m) => (costs[m] < costs[best] ? m : best), 0);
  const modes = new Array<number>(chars.length);
  for (let i = chars.length - 1; i >= 0; i--) {
    state = from[i][state];
    modes[i] = state;
  }
  // 同じモードが続くところを1つのセグメントにして、ビット数を正確に数える
  let bits = 0;
  for (let i = 0; i < chars.length; ) {
    let j = i;
    while (j < chars.length && modes[j] === modes[i]) j++;
    bits += 4 + COUNT_BITS[modes[i]][group] + segmentDataBits(modes[i], chars.slice(i, j));
    i = j;
  }
  return bits;
}

/** 入れられるいちばん小さいバージョン。バージョン 40 にも入らなければ null */
export function minVersion(chars: QrChar[], ecl: EcLevel): number | null {
  for (let g = 0; g < 3; g++) {
    const bits = encodedBits(chars, g);
    const [lo, hi] = GROUP_RANGES[g];
    for (let ver = lo; ver <= hi; ver++) if (bits <= dataCapacityBits(ver, ecl)) return ver;
  }
  return null;
}

const encoder = new TextEncoder();

function asciiFlags(cp: number) {
  const ch = String.fromCodePoint(cp);
  return { alnum: ALNUM_CHARS.has(ch), numeric: cp >= 0x30 && cp <= 0x39 };
}

export function utf8Chars(text: string): QrChar[] {
  return [...text].map((ch) => {
    const cp = ch.codePointAt(0)!;
    return { bytes: encoder.encode(ch).length, kanji: false, ...asciiFlags(cp) };
  });
}

/** Shift_JIS にできない文字があれば null */
export function sjisChars(text: string): QrChar[] | null {
  const out: QrChar[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const b = encodeSjis(cp);
    if (!b) return null;
    const code = b.length === 2 ? (b[0] << 8) | b[1] : 0;
    // 漢字モードに入れられるのは 0x8140〜0x9FFC と 0xE040〜0xEBBF（かな・記号も含む）
    const kanji = (code >= 0x8140 && code <= 0x9ffc) || (code >= 0xe040 && code <= 0xebbf);
    out.push({ bytes: b.length, kanji, ...(cp < 0x80 ? asciiFlags(cp) : { alnum: false, numeric: false }) });
  }
  return out;
}

export interface QrVersions {
  /** 誤り訂正レベルごとのバージョン。入らなければ null */
  utf8: Record<EcLevel, number | null>;
  /** Shift_JIS にできない文字があるか、このブラウザで Shift_JIS を扱えなければ null */
  sjis: Record<EcLevel, number | null> | null;
}

/** バージョン 40-L の数字モードの最大（7,089 字）を超えると、どうやっても入らない */
const MAX_CHARS = 7089;

const NONE: Record<EcLevel, null> = { L: null, M: null, Q: null, H: null };

function versionsFor(chars: QrChar[]): Record<EcLevel, number | null> {
  return { L: minVersion(chars, 'L'), M: minVersion(chars, 'M'), Q: minVersion(chars, 'Q'), H: minVersion(chars, 'H') };
}

/** 改行は LF として数える */
export function qrVersions(raw: string): QrVersions {
  const text = normalizeNewlines(raw);
  let n = 0;
  for (const _ of text) if (++n > MAX_CHARS) return { utf8: NONE, sjis: NONE };
  const sjis = sjisAvailable() ? sjisChars(text) : null;
  return { utf8: versionsFor(utf8Chars(text)), sjis: sjis && versionsFor(sjis) };
}

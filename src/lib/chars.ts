// 1文字（書記素）単位の判定まわり

import scriptNames from './unicode/data/scriptNames.json';
import { SCRIPT_LABELS } from './unicode/ucd';

const graphemeSegmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });

export interface Grapheme {
  text: string;
  /** UTF-16 での開始位置（textarea の selectionStart と同じ単位） */
  start: number;
  end: number;
}

export function graphemes(text: string): Grapheme[] {
  const out: Grapheme[] = [];
  for (const s of graphemeSegmenter.segment(text)) {
    out.push({ text: s.segment, start: s.index, end: s.index + s.segment.length });
  }
  return out;
}

/** 書記素ごとに回す（配列を作らない版） */
export function* eachGrapheme(text: string): Generator<string> {
  for (const s of graphemeSegmenter.segment(text)) yield s.segment;
}

// 絵文字の判定。RGI_Emoji（v フラグ）が使えない環境では Extended_Pictographic で近似する
const RGI_EMOJI: RegExp = (() => {
  try {
    return new RegExp('^\\p{RGI_Emoji}$', 'v');
  } catch {
    return /^(?:\p{Extended_Pictographic}️?(?:‍\p{Extended_Pictographic}️?)*|\p{Regional_Indicator}{2}|[#*0-9]️?⃣)$/u;
  }
})();

export function isEmoji(g: string): boolean {
  if (g.length === 1 && g.charCodeAt(0) < 0xa9) return false;
  return RGI_EMOJI.test(g);
}

export function isNewline(g: string): boolean {
  return g === '\n' || g === '\r\n' || g === '\r';
}

// ---------- 文字種 ----------

export type CharKind =
  | 'hiragana'
  | 'katakana'
  | 'kanji'
  | 'latin'
  | 'digit'
  | 'punct'
  | 'space'
  | 'emoji'
  | 'other'
  | 'newline';

export const KIND_LABELS: Record<CharKind, string> = {
  hiragana: 'ひらがな',
  katakana: 'カタカナ',
  kanji: '漢字',
  latin: '英字',
  digit: '数字',
  punct: '記号・句読点',
  space: '空白',
  emoji: '絵文字',
  other: 'その他',
  newline: '改行',
};

const RE_SPACE = /^\s$/u;
const RE_HAN = /^\p{Script=Han}$/u;
const RE_HIRA = /^\p{Script=Hiragana}$/u;
const RE_KATA = /^\p{Script=Katakana}$/u;
const RE_DIGIT = /^\p{Nd}$/u;
const RE_LATIN = /^[A-Za-zＡ-Ｚａ-ｚ]$/u;
const RE_PUNCT = /^[\p{P}\p{S}]$/u;

/** prev は直前の文字種（長音符「ー」をひらがな・カタカナのどちらに数えるかに使う） */
export function charKind(g: string, prev?: CharKind): CharKind {
  if (isNewline(g)) return 'newline';
  if (isEmoji(g)) return 'emoji';
  const base = String.fromCodePoint(g.codePointAt(0)!);
  if (RE_SPACE.test(base)) return 'space';
  if (RE_HAN.test(base)) return 'kanji';
  if (RE_HIRA.test(base)) return 'hiragana';
  if (RE_KATA.test(base)) return 'katakana';
  if (base === 'ー' || base === 'ｰ') return prev === 'hiragana' ? 'hiragana' : 'katakana';
  if (RE_DIGIT.test(base)) return 'digit';
  if (RE_LATIN.test(base)) return 'latin';
  if (RE_PUNCT.test(base)) return 'punct';
  return 'other';
}

// ---------- 「その他」をさらに分ける ----------

export interface KindDetail {
  /** 集計用のキー（基本の文字種はそのまま、細かく分けたものは "gc:Cf" や "script:Hangul" など） */
  key: string;
  label: string;
}

// 文字でない「その他」は一般カテゴリで分ける
const GC_GROUPS: [RegExp, string, string][] = [
  [/^\p{Cc}$/u, 'gc:Cc', '制御文字'],
  [/^\p{Cf}$/u, 'gc:Cf', '書式制御文字'],
  [/^\p{Co}$/u, 'gc:Co', '私用領域の文字'],
  [/^\p{Cs}$/u, 'gc:Cs', '壊れたサロゲート'],
  [/^\p{Cn}$/u, 'gc:Cn', '未割り当ての文字'],
  [/^\p{M}$/u, 'gc:M', '単独の結合文字'],
];

// 用字（Script）の判定。データの一覧のうち、この環境の正規表現が知っているものだけ使う
let scriptRegexes: [string, RegExp][] | null = null;
const scriptCache = new Map<number, string | null>();

/** 用字（Script）。共通（Common）・継承（Inherited）の文字は null */
export function scriptOf(cp: number): string | null {
  const cached = scriptCache.get(cp);
  if (cached !== undefined) return cached;
  scriptRegexes ??= (scriptNames as string[]).flatMap((name): [string, RegExp][] => {
    if (name === 'Common' || name === 'Inherited') return [];
    try {
      return [[name, new RegExp(`^\\p{Script=${name}}$`, 'u')]];
    } catch {
      return [];
    }
  });
  const ch = String.fromCodePoint(cp);
  const found = scriptRegexes.find(([, re]) => re.test(ch))?.[0] ?? null;
  scriptCache.set(cp, found);
  return found;
}

/** 文字種を、「その他」も一般カテゴリや用字で分けた形で返す */
export function kindDetail(g: string, kind: CharKind): KindDetail {
  if (kind !== 'other') return { key: kind, label: KIND_LABELS[kind] };
  const cp = g.codePointAt(0)!;
  const ch = String.fromCodePoint(cp);
  for (const [re, key, label] of GC_GROUPS) if (re.test(ch)) return { key, label };
  // 10進数字以外の数字（①、Ⅻ、½ など）は、用字より先にまとめる
  if (/^\p{N}$/u.test(ch)) return { key: 'gc:N', label: '丸数字・ローマ数字など' };
  const script = scriptOf(cp);
  if (script === 'Latin') return { key: 'script:Latin', label: 'ラテン文字（英字以外）' };
  if (script) return { key: `script:${script}`, label: SCRIPT_LABELS[script] ?? script.replace(/_/g, ' ') };
  // 用字が「共通」の文字（数学用の装飾英字 𝓗 など）
  if (/^\p{L}$/u.test(ch)) return { key: 'gc:L', label: '数学用・装飾用の文字' };
  return { key: 'other', label: KIND_LABELS.other };
}

// ---------- 半角・全角 ----------

const RE_ZERO_WIDTH = /^[\p{Mn}\p{Me}\p{Cf}]$/u;

/**
 * 日本語の「半角」: Shift_JIS で1バイトになる文字（ASCII・半角カナ、¥ と ‾ も含む）。
 * 「全角○字以内」や Excel の LENB など、日本語の慣習はこの区別が元になっている。
 */
export function isHalfWidthCodePoint(cp: number): boolean {
  return (cp >= 0x20 && cp < 0x7f) || (cp >= 0xff61 && cp <= 0xff9f) || cp === 0xa5 || cp === 0x203e;
}

/** 幅が0の文字（結合文字・書式制御文字・タブ以外の制御文字） */
export function isZeroWidth(cp: number): boolean {
  return RE_ZERO_WIDTH.test(String.fromCodePoint(cp)) || (cp < 0x20 && cp !== 0x09) || (cp >= 0x7f && cp < 0xa0);
}

/** 書記素の幅（半角=1, 全角=2, 改行やゼロ幅文字=0）。タブは半角として数える */
export function graphemeWidth(g: string): 0 | 1 | 2 {
  if (isNewline(g)) return 0;
  if (isEmoji(g)) return 2;
  const cp = g.codePointAt(0)!;
  if (cp === 0x09) return 1;
  if (isZeroWidth(cp)) return 0;
  return isHalfWidthCodePoint(cp) ? 1 : 2;
}

// ---------- 見えない文字・特殊な文字 ----------

export interface SpecialChar {
  /** レンダリング欄のバッジに出す短い名前 */
  abbr: string;
  name: string;
}

const C0 = [
  'NUL', 'SOH', 'STX', 'ETX', 'EOT', 'ENQ', 'ACK', 'BEL', 'BS', 'HT', 'LF', 'VT', 'FF', 'CR', 'SO', 'SI',
  'DLE', 'DC1', 'DC2', 'DC3', 'DC4', 'NAK', 'SYN', 'ETB', 'CAN', 'EM', 'SUB', 'ESC', 'FS', 'GS', 'RS', 'US',
];

const SPECIAL: Record<number, SpecialChar> = {
  0x09: { abbr: 'TAB', name: 'タブ' },
  0x0a: { abbr: 'LF', name: '改行 (LF)' },
  0x0d: { abbr: 'CR', name: '復帰 (CR)' },
  0x20: { abbr: 'SP', name: '半角スペース' },
  0x7f: { abbr: 'DEL', name: '削除 (制御文字)' },
  0x85: { abbr: 'NEL', name: '次行 (制御文字)' },
  0xa0: { abbr: 'NBSP', name: 'ノーブレークスペース' },
  0xad: { abbr: 'SHY', name: 'ソフトハイフン' },
  0x034f: { abbr: 'CGJ', name: '書記素結合子' },
  0x061c: { abbr: 'ALM', name: 'アラビア文字マーク' },
  0x115f: { abbr: 'HCF', name: 'ハングル初声フィラー' },
  0x1160: { abbr: 'HJF', name: 'ハングル中声フィラー' },
  0x180e: { abbr: 'MVS', name: 'モンゴル語母音区切り' },
  0x2000: { abbr: 'NQSP', name: 'EN QUAD' },
  0x2001: { abbr: 'MQSP', name: 'EM QUAD' },
  0x2002: { abbr: 'ENSP', name: 'EN スペース' },
  0x2003: { abbr: 'EMSP', name: 'EM スペース' },
  0x2004: { abbr: '3/MSP', name: '1/3 EM スペース' },
  0x2005: { abbr: '4/MSP', name: '1/4 EM スペース' },
  0x2006: { abbr: '6/MSP', name: '1/6 EM スペース' },
  0x2007: { abbr: 'FSP', name: '数字幅スペース' },
  0x2008: { abbr: 'PSP', name: '句読点幅スペース' },
  0x2009: { abbr: 'THSP', name: '細いスペース' },
  0x200a: { abbr: 'HSP', name: 'ヘアスペース' },
  0x200b: { abbr: 'ZWSP', name: 'ゼロ幅スペース' },
  0x200c: { abbr: 'ZWNJ', name: 'ゼロ幅非接合子' },
  0x200d: { abbr: 'ZWJ', name: 'ゼロ幅接合子' },
  0x200e: { abbr: 'LRM', name: '左から右マーク' },
  0x200f: { abbr: 'RLM', name: '右から左マーク' },
  0x2028: { abbr: 'LSEP', name: '行区切り' },
  0x2029: { abbr: 'PSEP', name: '段落区切り' },
  0x202a: { abbr: 'LRE', name: '左から右埋め込み' },
  0x202b: { abbr: 'RLE', name: '右から左埋め込み' },
  0x202c: { abbr: 'PDF', name: '方向書式の終了' },
  0x202d: { abbr: 'LRO', name: '左から右上書き' },
  0x202e: { abbr: 'RLO', name: '右から左上書き' },
  0x202f: { abbr: 'NNBSP', name: '狭いノーブレークスペース' },
  0x205f: { abbr: 'MMSP', name: '数式用中スペース' },
  0x2060: { abbr: 'WJ', name: '単語結合子' },
  0x2061: { abbr: 'FA', name: '関数適用 (不可視演算子)' },
  0x2062: { abbr: 'IT', name: '不可視の乗算' },
  0x2063: { abbr: 'IS', name: '不可視の区切り' },
  0x2064: { abbr: 'IP', name: '不可視の加算' },
  0x2066: { abbr: 'LRI', name: '左から右分離' },
  0x2067: { abbr: 'RLI', name: '右から左分離' },
  0x2068: { abbr: 'FSI', name: '先頭強方向分離' },
  0x2069: { abbr: 'PDI', name: '方向分離の終了' },
  0x3000: { abbr: '全角SP', name: '全角スペース' },
  0x3164: { abbr: 'HF', name: 'ハングルフィラー' },
  0xfeff: { abbr: 'BOM', name: 'バイト順マーク / ゼロ幅ノーブレークスペース' },
  0xffa0: { abbr: 'HWHF', name: '半角ハングルフィラー' },
  0xfffc: { abbr: 'OBJ', name: 'オブジェクト置換文字' },
  0xfffd: { abbr: '�', name: '置換文字（文字化けの跡かもしれません）' },
};

export function specialChar(cp: number): SpecialChar | null {
  if (SPECIAL[cp]) return SPECIAL[cp];
  if (cp < 0x20) return { abbr: C0[cp], name: `制御文字 ${C0[cp]}` };
  if (cp >= 0x80 && cp < 0xa0) return { abbr: hex(cp), name: 'C1 制御文字' };
  // 対になっていないサロゲート（JavaScript の文字列には入りうるが、UTF-8 などにすると U+FFFD に置き換わる）
  if (cp >= 0xd800 && cp <= 0xdbff) return { abbr: 'SURR', name: '対になっていない上位サロゲート（壊れた UTF-16）' };
  if (cp >= 0xdc00 && cp <= 0xdfff) return { abbr: 'SURR', name: '対になっていない下位サロゲート（壊れた UTF-16）' };
  if (cp >= 0xfe00 && cp <= 0xfe0f) return { abbr: `VS${cp - 0xfe00 + 1}`, name: '異体字セレクタ' };
  if (cp >= 0xe0100 && cp <= 0xe01ef) return { abbr: `VS${cp - 0xe0100 + 17}`, name: '異体字セレクタ (IVS)' };
  if (cp >= 0xe0000 && cp <= 0xe007f) return { abbr: 'TAG', name: 'タグ文字' };
  if ((cp >= 0xe000 && cp <= 0xf8ff) || cp >= 0xf0000) return { abbr: 'PUA', name: '私用領域の文字（環境によって見え方が変わります）' };
  return null;
}

const RE_INVISIBLE = /^[\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}\p{Co}\p{Cn}]$/u;
const RE_VS = /^[︀-️\u{E0100}-\u{E01EF}]$/u;
const NORMAL_WHITESPACE = new Set([0x09, 0x0a, 0x0d, 0x20, 0x3000]);

/**
 * 書記素のうち「見えない・紛らわしい」として知らせるべきコードポイント。
 * 絵文字の ZWJ シーケンスや、文字の直後の異体字セレクタは正当な使い方なので除く。
 * タブ・改行・半角/全角スペースは別枠で表示するのでここでは返さない。
 */
export function flaggedCodePoints(g: string): number[] {
  if (isEmoji(g)) return [];
  const cps = [...g].map((c) => c.codePointAt(0)!);
  const out: number[] = [];
  cps.forEach((cp, i) => {
    if (NORMAL_WHITESPACE.has(cp)) return;
    const ch = String.fromCodePoint(cp);
    if (RE_VS.test(ch) && i > 0) return;
    if (RE_INVISIBLE.test(ch) || specialChar(cp)) out.push(cp);
  });
  return out;
}

export function hex(cp: number): string {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}

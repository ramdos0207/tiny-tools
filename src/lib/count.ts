import { KIND_LABELS, charKind, eachGrapheme, flaggedCodePoints, kindDetail, type CharKind } from './chars';
import { kanjiClass, type KanjiClass } from './kanji';

const graphemeSegmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });
const wordSegmenter = new Intl.Segmenter('ja', { granularity: 'word' });
const encoder = new TextEncoder();

/** 書記素数（絵文字や結合文字の並びも1と数える） */
export function countGraphemes(text: string): number {
  let n = 0;
  for (const _ of graphemeSegmenter.segment(text)) n++;
  return n;
}

export function countWords(text: string): number {
  let n = 0;
  for (const seg of wordSegmenter.segment(text)) if (seg.isWordLike) n++;
  return n;
}

export interface TextStats {
  /** 書記素数 */
  chars: number;
  codePoints: number;
  /** JavaScript の String.prototype.length（UTF-16 のコード単位数） */
  utf16Units: number;
  charsNoNewline: number;
  charsNoSpace: number;
  /** 記号・句読点・空白・改行を除いた文字数 */
  charsNoSpacePunct: number;
  lines: number;
  /** 単語数（日本語も単語に区切る） */
  words: number;
  /** 空白で区切った単語数 */
  spaceWords: number;
  utf8Bytes: number;
  utf16Bytes: number;
}

export function measure(raw: string): TextStats {
  const text = normalizeNewlines(raw);
  let codePoints = 0;
  for (const _ of text) codePoints++;
  let chars = 0;
  let charsNoNewline = 0;
  let charsNoSpace = 0;
  let charsNoSpacePunct = 0;
  for (const g of eachGrapheme(text)) {
    chars++;
    const kind = charKind(g);
    if (kind !== 'newline') {
      charsNoNewline++;
      if (kind !== 'space') {
        charsNoSpace++;
        if (kind !== 'punct') charsNoSpacePunct++;
      }
    }
  }
  return {
    chars,
    codePoints,
    utf16Units: text.length,
    charsNoNewline,
    charsNoSpace,
    charsNoSpacePunct,
    lines: text === '' ? 0 : text.split('\n').length,
    words: countWords(text),
    spaceWords: text.split(/\s+/).filter(Boolean).length,
    utf8Bytes: encoder.encode(text).length,
    utf16Bytes: text.length * 2,
  };
}

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

// ---------- 文字種の内訳 ----------

export interface BreakdownRow {
  key: string;
  label: string;
  n: number;
}

export interface Breakdown {
  kinds: Record<CharKind, number>;
  /** 表示用の内訳（改行を除き、含まれる文字種だけ）。「その他」は一般カテゴリや用字で分けてある */
  rows: BreakdownRow[];
  kanji: Record<KanjiClass, number>;
  /** 見えない・紛らわしい文字（コードポイント → 個数） */
  flagged: Map<number, number>;
}

export function breakdown(raw: string): Breakdown {
  const text = normalizeNewlines(raw);
  const kinds: Record<CharKind, number> = {
    hiragana: 0, katakana: 0, kanji: 0, latin: 0, digit: 0, punct: 0, space: 0, emoji: 0, other: 0, newline: 0,
  };
  const kanji: Record<KanjiClass, number> = { g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, g6: 0, sec: 0, jin: 0, out: 0 };
  const flagged = new Map<number, number>();
  const detailed = new Map<string, BreakdownRow>();
  let prev: CharKind | undefined;
  for (const g of eachGrapheme(text)) {
    const kind = charKind(g, prev);
    kinds[kind]++;
    prev = kind;
    if (kind !== 'newline') {
      const d = kindDetail(g, kind);
      const row = detailed.get(d.key);
      if (row) row.n++;
      else detailed.set(d.key, { ...d, n: 1 });
    }
    if (kind === 'kanji') {
      const c = kanjiClass(g);
      if (c) kanji[c]++;
    }
    for (const cp of flaggedCodePoints(g)) flagged.set(cp, (flagged.get(cp) ?? 0) + 1);
  }
  // 並び順: 基本の文字種（決まった順）→ 細かく分けたもの（多い順）→ 分けきれなかった「その他」
  const order = Object.keys(KIND_LABELS);
  const rank = (r: BreakdownRow) => (r.key === 'other' ? order.length + 1 : order.includes(r.key) ? order.indexOf(r.key) : order.length);
  const rows = [...detailed.values()].sort((a, b) => rank(a) - rank(b) || b.n - a.n);
  return { kinds, rows, kanji, flagged };
}

// ---------- 文・段落 ----------

export interface ProseStats {
  sentences: number;
  paragraphs: number;
  /** 1文の平均の長さ（空白を除いた文字数） */
  avgSentence: number;
  maxSentence: number;
}

const OPEN_BRACKETS = new Set([...'「『（(【〔〈《［[｛{“‘']);
const CLOSE_BRACKETS = new Set([...'」』）)】〕〉》］]｝}”’']);
const ENDERS = new Set([...'。！？!?．｡']);

/** 文に分ける。かっこの中の「。」では区切らず、改行（段落の終わり）でも区切る */
export function splitSentences(raw: string): string[] {
  const chars = [...normalizeNewlines(raw)];
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  let ending = false;
  const flush = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = '';
    ending = false;
  };
  chars.forEach((ch, i) => {
    if (ch === '\n') {
      flush();
      depth = 0;
      return;
    }
    // 文末記号の後ろに続く文末記号・閉じかっこは同じ文に含める
    if (ending && !ENDERS.has(ch) && !CLOSE_BRACKETS.has(ch)) flush();
    cur += ch;
    if (OPEN_BRACKETS.has(ch)) depth++;
    else if (CLOSE_BRACKETS.has(ch)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && ENDERS.has(ch)) ending = true;
    // 半角ピリオドは、後ろが空白か末尾のときだけ文末とみなす（3.14 や URL を区切らない）
    else if (depth === 0 && ch === '.' && (i === chars.length - 1 || /\s/.test(chars[i + 1]))) ending = true;
  });
  flush();
  return out;
}

export function proseStats(raw: string): ProseStats {
  const sentences = splitSentences(raw).map((s) => countGraphemes(s.replace(/\s/g, '')));
  const total = sentences.reduce((a, b) => a + b, 0);
  return {
    sentences: sentences.length,
    paragraphs: normalizeNewlines(raw).split('\n').filter((l) => l.trim()).length,
    avgSentence: sentences.length ? total / sentences.length : 0,
    maxSentence: sentences.length ? Math.max(...sentences) : 0,
  };
}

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

export interface SentenceSpan {
  text: string;
  /** raw 内の UTF-16 開始位置 */
  start: number;
  /** raw 内の UTF-16 終了位置 */
  end: number;
  /** 空白を除いた書記素数 */
  length: number;
}

export interface ProseStats {
  sentences: number;
  paragraphs: number;
  /** 1文の平均の長さ（空白を除いた文字数） */
  avgSentence: number;
  maxSentence: number;
  /** いちばん長い文の UTF-16 範囲（文がなければ null） */
  maxSentenceRange: { start: number; end: number } | null;
  /** いちばん長い文の番号（0始まり。文がなければ -1） */
  maxSentenceIndex: number;
  /** いちばん長い行の書記素数（改行を除く） */
  maxLineChars: number;
  /** いちばん長い行の行番号（1始まり。空なら 0） */
  maxLineNo: number;
}

const OPEN_BRACKETS = new Set([...'「『（(【〔〈《［[｛{“‘']);
const CLOSE_BRACKETS = new Set([...'」』）)】〕〉》］]｝}”’']);
const ENDERS = new Set([...'。！？!?．｡']);

/** 文に分けて、元の文字列内での UTF-16 位置も返す。かっこの中の「。」では区切らず、改行（段落の終わり）でも区切る */
export function splitSentenceSpans(raw: string): SentenceSpan[] {
  const out: SentenceSpan[] = [];
  let curStart = -1;
  let curEnd = -1;
  let depth = 0;
  let ending = false;
  const flush = () => {
    if (curStart >= 0 && curEnd > curStart) {
      let s = curStart;
      let e = curEnd;
      while (s < e && /\s/.test(raw[s])) s++;
      while (e > s && /\s/.test(raw[e - 1])) e--;
      if (e > s) {
        const text = raw.slice(s, e);
        out.push({ text, start: s, end: e, length: countGraphemes(text.replace(/\s/g, '')) });
      }
    }
    curStart = -1;
    curEnd = -1;
    ending = false;
  };
  let i = 0;
  while (i < raw.length) {
    const cp = raw.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    const ch = step === 2 ? raw.slice(i, i + 2) : raw[i];
    if (ch === '\r' || ch === '\n') {
      flush();
      depth = 0;
      i += ch === '\r' && raw[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    // 文末記号の後ろに続く文末記号・閉じかっこは同じ文に含める
    if (ending && !ENDERS.has(ch) && !CLOSE_BRACKETS.has(ch)) flush();
    if (curStart < 0) curStart = i;
    curEnd = i + step;
    if (OPEN_BRACKETS.has(ch)) depth++;
    else if (CLOSE_BRACKETS.has(ch)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && ENDERS.has(ch)) ending = true;
    // 半角ピリオドは、後ろが空白か末尾のときだけ文末とみなす（3.14 や URL を区切らない）
    else if (depth === 0 && ch === '.' && (curEnd === raw.length || /\s/.test(raw[curEnd]))) ending = true;
    i = curEnd;
  }
  flush();
  return out;
}

/** 文に分ける。かっこの中の「。」では区切らず、改行（段落の終わり）でも区切る */
export function splitSentences(raw: string): string[] {
  return splitSentenceSpans(raw).map((s) => s.text);
}

/** 1始まりの行番号に対応する UTF-16 範囲（行末の改行は除く） */
export function lineRange(raw: string, lineNo: number): { start: number; end: number } | null {
  if (lineNo < 1 || raw === '') return null;
  let line = 1;
  let start = 0;
  let i = 0;
  while (i < raw.length) {
    if (raw[i] === '\r' || raw[i] === '\n') {
      if (line === lineNo) return { start, end: i };
      line++;
      i += raw[i] === '\r' && raw[i + 1] === '\n' ? 2 : 1;
      start = i;
      continue;
    }
    i++;
  }
  return line === lineNo ? { start, end: raw.length } : null;
}

export function proseStats(raw: string): ProseStats {
  const spans = splitSentenceSpans(raw);
  let total = 0;
  let maxSentence = 0;
  let maxSentenceIndex = -1;
  spans.forEach((s, i) => {
    total += s.length;
    if (s.length > maxSentence) {
      maxSentence = s.length;
      maxSentenceIndex = i;
    }
  });
  const text = normalizeNewlines(raw);
  let paragraphs = 0;
  let maxLineChars = 0;
  let maxLineNo = 0;
  if (text !== '') {
    text.split('\n').forEach((line, i) => {
      if (line.trim()) paragraphs++;
      const n = countGraphemes(line);
      if (n > maxLineChars || maxLineNo === 0) {
        maxLineChars = n;
        maxLineNo = i + 1;
      }
    });
  }
  return {
    sentences: spans.length,
    paragraphs,
    avgSentence: spans.length ? total / spans.length : 0,
    maxSentence,
    maxSentenceRange: maxSentenceIndex >= 0 ? { start: spans[maxSentenceIndex].start, end: spans[maxSentenceIndex].end } : null,
    maxSentenceIndex,
    maxLineChars,
    maxLineNo,
  };
}

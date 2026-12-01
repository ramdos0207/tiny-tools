import { charKind, eachGrapheme, flaggedCodePoints, graphemeWidth, type CharKind } from './chars';
import { kanjiClass, type KanjiClass } from './kanji';
import { countSjis, type SjisCount } from './sjis';

const graphemeSegmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });
const wordSegmenter = new Intl.Segmenter('ja', { granularity: 'word' });
const encoder = new TextEncoder();

/** 見た目の1文字（絵文字や結合文字も1文字）として数える */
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
  chars: number;
  charsNoNewline: number;
  charsNoSpace: number;
  lines: number;
  words: number;
  bytes: number;
}

export function measure(raw: string): TextStats {
  const text = normalizeNewlines(raw);
  return {
    chars: countGraphemes(text),
    charsNoNewline: countGraphemes(text.replace(/\n/g, '')),
    charsNoSpace: countGraphemes(text.replace(/\s/g, '')), // \s は全角スペースも含む
    lines: text === '' ? 0 : text.split('\n').length,
    words: countWords(text),
    bytes: encoder.encode(text).length,
  };
}

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

// ---------- 数え方のバリエーション ----------

export interface CountVariants {
  graphemes: number;
  codePoints: number;
  /** JavaScript の String.prototype.length（UTF-16 のコード単位数） */
  utf16Units: number;
  /** 半角=1・全角=2（改行は数えない） */
  halfFull: number;
  /** 半角=3・全角=5 を全角1文字の単位にしたもの（改行は数えない） */
  ratio35: number;
  halfChars: number;
  fullChars: number;
  utf8Bytes: number;
  utf16Bytes: number;
  sjis: SjisCount | null;
}

export function countVariants(raw: string): CountVariants {
  const text = normalizeNewlines(raw);
  let graphemes = 0;
  let half = 0;
  let full = 0;
  for (const g of eachGrapheme(text)) {
    graphemes++;
    const w = graphemeWidth(g);
    if (w === 1) half++;
    else if (w === 2) full++;
  }
  let codePoints = 0;
  for (const _ of text) codePoints++;
  return {
    graphemes,
    codePoints,
    utf16Units: text.length,
    halfFull: half + full * 2,
    ratio35: (half * 3 + full * 5) / 5,
    halfChars: half,
    fullChars: full,
    utf8Bytes: encoder.encode(text).length,
    utf16Bytes: text.length * 2,
    sjis: countSjis(text),
  };
}

// ---------- 文字種の内訳 ----------

export interface Breakdown {
  kinds: Record<CharKind, number>;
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
  let prev: CharKind | undefined;
  for (const g of eachGrapheme(text)) {
    const kind = charKind(g, prev);
    kinds[kind]++;
    prev = kind;
    if (kind === 'kanji') {
      const c = kanjiClass(g);
      if (c) kanji[c]++;
    }
    for (const cp of flaggedCodePoints(g)) flagged.set(cp, (flagged.get(cp) ?? 0) + 1);
  }
  return { kinds, kanji, flagged };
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

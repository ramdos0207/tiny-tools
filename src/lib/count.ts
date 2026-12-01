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
  const text = raw.replace(/\r\n?/g, '\n');
  return {
    chars: countGraphemes(text),
    charsNoNewline: countGraphemes(text.replace(/\n/g, '')),
    charsNoSpace: countGraphemes(text.replace(/\s/g, '')), // \s は全角スペースも含む
    lines: text === '' ? 0 : text.split('\n').length,
    words: countWords(text),
    bytes: encoder.encode(text).length,
  };
}

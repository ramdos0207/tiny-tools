// 読み上げ時間の目安。
// 日本語などは空白・改行を除いた文字数を「字/分」で、英単語（数字の並びを含む）は語数を「語/分」で割って足す。

import { countGraphemes } from './count';

const LATIN_WORD = /[A-Za-z0-9À-ɏ]+(?:['’.\-][A-Za-z0-9À-ɏ]+)*/g;

export interface ReadingUnits {
  /** 英単語以外の文字数（空白・改行を除く） */
  chars: number;
  /** 英単語の数 */
  words: number;
}

export function readingUnits(text: string): ReadingUnits {
  const words = text.match(LATIN_WORD)?.length ?? 0;
  const chars = countGraphemes(text.replace(LATIN_WORD, '').replace(/\s/g, ''));
  return { chars, words };
}

/** 読み上げにかかる秒数 */
export function readingSeconds(u: ReadingUnits, charsPerMinute: number, wordsPerMinute: number): number {
  const c = charsPerMinute > 0 ? (u.chars / charsPerMinute) * 60 : 0;
  const w = wordsPerMinute > 0 ? (u.words / wordsPerMinute) * 60 : 0;
  return c + w;
}

/** 「2分30秒」「1時間5分」の形にする（秒は四捨五入） */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s}秒`;
  if (s < 3600) return `${Math.floor(s / 60)}分${s % 60 ? `${s % 60}秒` : ''}`;
  const m = Math.round(s / 60);
  return `${Math.floor(m / 60)}時間${m % 60 ? `${m % 60}分` : ''}`;
}

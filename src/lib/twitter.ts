// X（旧Twitter）の文字数カウント。twitter-text v3 の重み付けに合わせている。
// - NFC 正規化してからコードポイント単位で数える
// - U+0000–U+10FF, U+2000–U+200D, U+2010–U+201F, U+2032–U+2037 は重み 1、それ以外（日本語など）は重み 2
// - 絵文字は ZWJ シーケンスや肌の色の修飾も含めて 1つで重み 2
// - URL は長さに関係なく 23（t.co に短縮されるため）

import { eachGrapheme, isEmoji } from './chars';

/** 通常のポストの上限（重み付き）。全角だけなら 140 字 */
export const X_LIMIT = 280;
/** X Premium の長文ポストの上限 */
export const X_PREMIUM_LIMIT = 25000;
const URL_LENGTH = 23;

const LIGHT_RANGES: [number, number][] = [
  [0x0000, 0x10ff],
  [0x2000, 0x200d],
  [0x2010, 0x201f],
  [0x2032, 0x2037],
];

function weightOf(cp: number): 1 | 2 {
  for (const [a, b] of LIGHT_RANGES) if (cp >= a && cp <= b) return 1;
  return 2;
}

// プロトコルなしの URL として扱うドメイン（よく使われるものだけ）
const BARE_TLDS = new Set(
  (
    'com net org edu gov info biz jp co io me ai app dev xyz tv us uk de fr it es nl ca au cn kr tw hk in ' +
    'ly gl gg to so fm cc site online tech blog page shop link news'
  ).split(' '),
);

const URL_RE =
  /(?<![\w@.\-\/])(https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,63}))(?::\d{1,5})?(?:\/[\w\-.~:/?#[\]@!$&'()*+,;=%]*)?/giu;

export interface Range {
  start: number;
  end: number;
}

/** テキスト中の URL の位置（簡易判定） */
export function findUrls(text: string): Range[] {
  const out: Range[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const [whole, protocol, , tld] = m;
    if (!protocol && !BARE_TLDS.has(tld.toLowerCase())) continue;
    let url = whole;
    // 末尾の句読点や、対応の取れない閉じかっこは URL に含めない
    for (;;) {
      const last = url.at(-1)!;
      if (/[.,:;!?'"]/.test(last)) url = url.slice(0, -1);
      else if (last === ')' && count(url, '(') < count(url, ')')) url = url.slice(0, -1);
      else break;
    }
    out.push({ start: m.index, end: m.index + url.length });
  }
  return out;
}

function count(s: string, ch: string): number {
  return s.split(ch).length - 1;
}

export interface XCount {
  /** 重み付きの文字数（上限 280 と比べる値） */
  weighted: number;
  urls: number;
  emoji: number;
}

export function countX(raw: string): XCount {
  const text = raw.normalize('NFC');
  const urls = findUrls(text);
  let weighted = urls.length * URL_LENGTH;
  let emoji = 0;
  let pos = 0;
  let u = 0;
  for (const g of eachGrapheme(text)) {
    const start = pos;
    pos += g.length;
    while (u < urls.length && urls[u].end <= start) u++;
    if (u < urls.length && start >= urls[u].start) continue; // URL の中
    if (isEmoji(g)) {
      weighted += 2;
      emoji++;
      continue;
    }
    for (const ch of g) weighted += weightOf(ch.codePointAt(0)!);
  }
  return { weighted, urls: urls.length, emoji };
}

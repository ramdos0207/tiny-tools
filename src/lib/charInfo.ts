import { charKind, kindDetail, graphemeWidth, hex, isNewline, specialChar, type Grapheme } from './chars';
import { kanjiClass, kanjiClassLabel } from './kanji';
import { encodeSjis, sjisAvailable } from './japaneseEncodings';

const encoder = new TextEncoder();

export interface CodePointInfo {
  cp: number;
  hex: string;
  name: string | null;
}

export interface CharDetail {
  text: string;
  line: number;
  col: number;
  kind: string;
  kanji: string | null;
  codePoints: CodePointInfo[];
  utf8: string;
  utf16: string;
  /** null: 変換できない / undefined: この環境では調べられない */
  sjis: string | null | undefined;
  width: string;
  occurrences: number;
  /** HTML の数値文字参照 */
  html: string;
  /** JavaScript の文字列リテラルでのエスケープ */
  js: string;
  /** URL エンコード（不正なサロゲートなどで失敗したら null） */
  url: string | null;
  /** 正規化すると変わる場合だけ、その結果 */
  normalized: { form: string; text: string; hex: string }[];
  /** 「親字＋異体字セレクタ」の形なら、その2つ */
  variation: { base: number; selector: number } | null;
}

const byteHex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** gs[i] の文字についての情報 */
export function describeChar(gs: Grapheme[], i: number): CharDetail {
  const g = gs[i].text;

  // 行・列（列は書記素で数える）
  let line = 1;
  let lineStart = 0;
  for (let j = 0; j < i; j++) {
    if (isNewline(gs[j].text)) {
      line++;
      lineStart = j + 1;
    }
  }
  let occurrences = 0;
  for (const x of gs) if (x.text === g) occurrences++;

  const prev = i > 0 ? charKind(gs[i - 1].text) : undefined;
  const cls = kanjiClass(g);
  const cps = [...g].map((c) => c.codePointAt(0)!);

  let sjis: string | null | undefined;
  if (sjisAvailable()) {
    const bytes: number[] = [];
    sjis = '';
    for (const cp of cps) {
      const b = encodeSjis(cp);
      if (!b) {
        sjis = null;
        break;
      }
      bytes.push(...b);
    }
    if (sjis !== null) sjis = bytes.map(byteHex).join(' ');
  }

  const units: string[] = [];
  for (let k = 0; k < g.length; k++) units.push(g.charCodeAt(k).toString(16).toUpperCase().padStart(4, '0'));

  const w = graphemeWidth(g);
  let url: string | null;
  try {
    url = encodeURIComponent(g);
  } catch {
    url = null;
  }
  const normalized = (['NFC', 'NFD', 'NFKC', 'NFKD'] as const)
    .map((form) => ({ form, text: g.normalize(form) }))
    .filter((n) => n.text !== g)
    .map((n) => ({ ...n, hex: [...n.text].map((c) => hex(c.codePointAt(0)!)).join(' ') }));
  const isVs = (cp: number) => (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
  return {
    text: g,
    line,
    col: i - lineStart + 1,
    kind: kindDetail(g, charKind(g, prev)).label,
    kanji: cls ? kanjiClassLabel(cls) : null,
    codePoints: cps.map((cp) => ({ cp, hex: hex(cp), name: specialChar(cp)?.name ?? null })),
    utf8: [...encoder.encode(g)].map(byteHex).join(' '),
    utf16: units.join(' '),
    sjis,
    width: w === 0 ? '幅なし' : w === 1 ? '半角' : '全角',
    occurrences,
    html: cps.map((cp) => `&#x${cp.toString(16).toUpperCase()};`).join(''),
    js: cps
      .map((cp) => (cp > 0xffff ? `\\u{${cp.toString(16).toUpperCase()}}` : `\\u${cp.toString(16).toUpperCase().padStart(4, '0')}`))
      .join(''),
    url,
    normalized,
    variation: cps.length === 2 && isVs(cps[1]) ? { base: cps[0], selector: cps[1] } : null,
  };
}

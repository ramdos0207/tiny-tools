// レンダリング欄の HTML を組み立てる。
// 文字数が多くても軽く動くように、Svelte の each ではなく文字列で作る。
// 行（改行まで）ごとに HTML を分けて返し、表示側は変わった行だけを作り直す（差分更新）。
// 各文字は <span data-i="行の中での書記素の番号"> で包む。行の先頭の番号（starts）と足すと元の位置になる。
// 番号を行の中で数えるので、ある行に文字を足しても、後ろの行の HTML は変わらない。

import { flaggedCodePoints, hex, specialChar, type Grapheme } from './chars';
import { kanjiClass } from './kanji';
import { POS_CATEGORIES } from './morph/posColor';
import { jisClass, type Jis } from './unicode/jis';

/** これより多い文字はレンダリング欄に出さない（重くなるため） */
export const RENDER_LIMIT = 30000;

export type ColorMode = 'none' | 'kanji' | 'jis' | 'token-o200k' | 'token-gemma' | 'pos';

export interface RenderOptions {
  colorMode: ColorMode;
  marks?: Uint8Array;
  /** 紛らわしい文字の書記素インデックス */
  confusables?: Set<number>;
  jis?: Jis | null;
  /** トークン境界の色分け用（1..5 がトークン色） */
  tokenClasses?: Uint8Array | null;
  /** 品詞色分け用（1..N が POS_CATEGORIES[v - 1]） */
  posClasses?: Uint8Array | null;
}

const HTML_SPECIAL = /[&<>]/;
// ほとんどの文字はそのままなので、置き換えが要るときだけ replace する（文字ごとに呼ぶので）
const escapeHtml = (s: string) =>
  HTML_SPECIAL.test(s) ? s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : s;

export interface RenderedLines {
  /** 行ごとの HTML（行末の改行の印を含む） */
  html: string[];
  /** 行の先頭の書記素の番号 */
  starts: number[];
}

/** marks は書記素ごとの「数えないもの」の印（0: 数える、1: 数えない、2: 別の文字として数える） */
export function renderLines(gs: Grapheme[], opts: boolean | RenderOptions, marks?: Uint8Array): RenderedLines {
  const o: RenderOptions = typeof opts === 'boolean' ? { colorMode: opts ? 'kanji' : 'none', marks } : opts;
  const html: string[] = [];
  const starts: number[] = [];
  const n = Math.min(gs.length, RENDER_LIMIT);
  let line: string[] = [];
  let start = 0;
  for (let i = 0; i < n; i++) {
    line.push(renderOne(gs[i].text, i - start, i, o));
    if (NEWLINES.has(gs[i].text)) {
      html.push(line.join(''));
      starts.push(start);
      line = [];
      start = i + 1;
    }
  }
  if (line.length) {
    html.push(line.join(''));
    starts.push(start);
  }
  return { html, starts };
}

const NEWLINES = new Set(['\n', '\r\n', '\r']);

const MARK_CLASSES = ['', 'ex', 'rep'];

function renderOne(g: string, i: number, gi: number, opts: RenderOptions): string {
  const mark = opts.marks?.[gi] ?? 0;
  const isTokenMode = opts.colorMode === 'token-o200k' || opts.colorMode === 'token-gemma';
  const tk = isTokenMode && !mark && opts.tokenClasses && gi < opts.tokenClasses.length ? opts.tokenClasses[gi] : 0;
  const tkCls = tk ? `tk tk-${tk - 1}` : '';
  const conf = opts.confusables?.has(gi) ? 'conf' : '';
  const span = (cls: string, html: string) => {
    const c = [cls, conf, MARK_CLASSES[mark]].filter(Boolean).join(' ');
    return `<span data-i="${i}"${c ? ` class="${c}"` : ''}>${html}</span>`;
  };
  switch (g) {
    case '\n':
    case '\r\n':
    case '\r':
      return span(tkCls ? `ws nl ${tkCls}` : 'ws nl', '↵');
    case '\t':
      return span(tkCls ? `ws tab ${tkCls}` : 'ws tab', '→');
    case ' ':
      return span(tkCls ? `ws sp ${tkCls}` : 'ws sp', ' ');
    case '　':
      return span(tkCls ? `ws zsp ${tkCls}` : 'ws zsp', '　');
  }
  const flagged = flaggedCodePoints(g);
  if (flagged.length) {
    const visible = [...g].filter((c) => !flagged.includes(c.codePointAt(0)!)).join('');
    const badges = flagged
      .map((cp) => `<span class="badge">${escapeHtml(specialChar(cp)?.abbr ?? hex(cp))}</span>`)
      .join('');
    return span(tkCls ? `warn ${tkCls}` : 'warn', escapeHtml(visible) + badges);
  }
  if (!mark) {
    switch (opts.colorMode) {
      case 'kanji': {
        const cls = kanjiClass(g);
        if (cls) return span(`k k-${cls}`, g);
        break;
      }
      case 'jis': {
        const cls = opts.jis ? jisClass(opts.jis, g) : null;
        if (cls) return span(`j j-${cls}`, g);
        break;
      }
      case 'token-o200k':
      case 'token-gemma':
        if (tkCls) return span(tkCls, escapeHtml(g));
        break;
      case 'pos': {
        const p = opts.posClasses && gi < opts.posClasses.length ? opts.posClasses[gi] : 0;
        if (p > 0) return span(`pos-${POS_CATEGORIES[p - 1]}`, escapeHtml(g));
        break;
      }
    }
  }
  return span('', escapeHtml(g));
}

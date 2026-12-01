// レンダリング欄の HTML を組み立てる。
// 文字数が多くても軽く動くように、Svelte の each ではなく文字列で一気に作る。
// 各文字は <span data-i="書記素の番号"> で包み、ホバーやクリックで元の位置が分かるようにする。

import { flaggedCodePoints, hex, specialChar, type Grapheme } from './chars';
import { kanjiClass } from './kanji';

/** これより多い文字はレンダリング欄に出さない（重くなるため） */
export const RENDER_LIMIT = 30000;

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function renderGraphemes(gs: Grapheme[], kanjiColor: boolean): string {
  const out: string[] = [];
  const n = Math.min(gs.length, RENDER_LIMIT);
  for (let i = 0; i < n; i++) out.push(renderOne(gs[i].text, i, kanjiColor));
  return out.join('');
}

function renderOne(g: string, i: number, kanjiColor: boolean): string {
  const span = (cls: string, html: string) => `<span data-i="${i}"${cls ? ` class="${cls}"` : ''}>${html}</span>`;
  switch (g) {
    case '\n':
    case '\r\n':
    case '\r':
      return span('ws nl', '↵') + '\n';
    case '\t':
      return span('ws tab', '→');
    case ' ':
      return span('ws sp', ' ');
    case '　':
      return span('ws zsp', '　');
  }
  const flagged = flaggedCodePoints(g);
  if (flagged.length) {
    const visible = [...g].filter((c) => !flagged.includes(c.codePointAt(0)!)).join('');
    const badges = flagged
      .map((cp) => `<span class="badge">${escapeHtml(specialChar(cp)?.abbr ?? hex(cp))}</span>`)
      .join('');
    return span('warn', escapeHtml(visible) + badges);
  }
  if (kanjiColor) {
    const cls = kanjiClass(g);
    if (cls) return span(`k k-${cls}`, g);
  }
  return span('', escapeHtml(g));
}

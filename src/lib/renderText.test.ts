import { describe, expect, it } from 'vitest';
import { graphemes } from './chars';
import { RENDER_LIMIT, renderLines } from './renderText';

describe('renderLines', () => {
  it('行ごとに分け、番号は行の中で数える', () => {
    const { html, starts } = renderLines(graphemes('ab\nc'), false);
    expect(starts).toEqual([0, 3]);
    expect(html[0]).toBe('<span data-i="0">a</span><span data-i="1">b</span><span data-i="2" class="ws nl">↵</span>');
    expect(html[1]).toBe('<span data-i="0">c</span>');
  });

  it('前の行に文字を足しても、後ろの行の HTML は変わらない', () => {
    const before = renderLines(graphemes('ab\ncd\nef'), true);
    const after = renderLines(graphemes('aXb\ncd\nef'), true);
    expect(after.html.slice(1)).toEqual(before.html.slice(1));
    expect(after.starts).toEqual([0, 4, 7]);
  });

  it('改行で終わるときは空の行を作らない。空なら行なし', () => {
    expect(renderLines(graphemes('a\n'), false).html).toHaveLength(1);
    expect(renderLines([], false)).toEqual({ html: [], starts: [] });
  });

  it('HTML の特殊文字はエスケープする', () => {
    expect(renderLines(graphemes('<&>'), false).html[0]).toContain('&lt;</span><span data-i="1">&amp;</span><span data-i="2">&gt;');
  });

  it('RENDER_LIMIT 文字で打ち切る', () => {
    const { html } = renderLines(graphemes('a'.repeat(RENDER_LIMIT + 10)), false);
    expect(html[0].match(/data-i/g)).toHaveLength(RENDER_LIMIT);
  });

  it('紛らわしい文字・トークン境界・品詞のクラスを付ける', () => {
    const gs = graphemes('a b');
    const conf = renderLines(gs, { colorMode: 'none', confusables: new Set([2]) });
    expect(conf.html[0]).toContain('<span data-i="2" class="conf">b</span>');

    const tok = renderLines(gs, { colorMode: 'token-o200k', tokenClasses: new Uint8Array([1, 2, 2]) });
    expect(tok.html[0]).toContain('class="tk tk-0">a</span>');
    expect(tok.html[0]).toContain('class="ws sp tk tk-1"> </span>');
    expect(tok.html[0]).toContain('class="tk tk-1">b</span>');

    const pos = renderLines(gs, { colorMode: 'pos', posClasses: new Uint8Array([1, 0, 1]) });
    expect(pos.html[0]).toContain('class="pos-n">a</span>');
  });
});

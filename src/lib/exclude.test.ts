import { describe, expect, it } from 'vitest';
import { graphemes } from './chars';
import { NO_EXCLUDE, applyExclusions, findExclusions, markGraphemes, type ExcludeOptions } from './exclude';
import { countBy, countMastodon, resolveMeter } from './limits';
import { formatDuration, readingSeconds, readingUnits } from './reading';

const strip = (text: string, opts: Partial<ExcludeOptions>) =>
  applyExclusions(text, findExclusions(text, { ...NO_EXCLUDE, ...opts }));

describe('exclude: markdown', () => {
  const md = (t: string) => strip(t, { markdown: true });

  it('removes block markers', () => {
    expect(md('# 見出し #\n\n> 引用\n- 項目\n  1. 番号\n- [x] 済み')).toBe('見出し\n\n引用\n項目\n番号\n済み');
    expect(md('前\n\n---\n\n後')).toBe('前\n\n\n後');
    expect(md('見出し\n===\n本文')).toBe('見出し\n本文');
  });

  it('keeps link text and drops images, urls and definitions', () => {
    expect(md('[リンク](https://example.com/a_(b)) と ![画像](a.png) と [参照][1]\n[1]: https://example.com')).toBe(
      'リンク と  と 参照\n',
    );
    expect(md('<https://example.com>')).toBe('https://example.com');
    expect(md('本文[^1]\n[^1]: 注')).toBe('本文\n注');
  });

  it('removes emphasis but not intraword underscores', () => {
    expect(md('**太字** と *斜体* と ~~消し~~ と ***両方*** と **外 *内* 外**')).toBe('太字 と 斜体 と 消し と 両方 と 外 内 外');
    expect(md('snake_case_name と _強調_')).toBe('snake_case_name と 強調');
    expect(md('2 * 3 * 4')).toBe('2 * 3 * 4');
  });

  it('keeps code contents as is', () => {
    expect(md('`**a**` と\n```js\nconst a = *b*;\n# not heading\n```\n後')).toBe('**a** と\nconst a = *b*;\n# not heading\n後');
    expect(md('```a`b```\n**太字**')).toBe('a`b\n太字');
    expect(md('\\*そのまま\\*')).toBe('*そのまま*');
  });

  it('removes table pipes and separators', () => {
    expect(md('| 名前 | 値 |\n| --- | :-: |\n| あ | い |\n\n後')).toBe('名前値\nあい\n\n後');
  });
});

describe('exclude: html, url', () => {
  it('removes tags and comments, decodes entities', () => {
    expect(strip('<p class="a">本文<br/>&amp;&#x3042;&unknown;</p><!-- メモ --><style>p{}</style>', { html: true })).toBe(
      '本文&あ&unknown;',
    );
    expect(strip('1 < 2 > 0', { html: true })).toBe('1 < 2 > 0');
  });

  it('removes urls with a protocol only', () => {
    expect(strip('詳しくはhttps://example.com/a?b=1を見て。example.com は残す', { url: true })).toBe(
      '詳しくはを見て。example.com は残す',
    );
  });
});

describe('exclude: novel formats', () => {
  it('handles Aozora Bunko ruby, notes and emphasis dots', () => {
    expect(strip('｜青空《あおぞら》と漢字《かんじ》と|半角《はんかく》、《《傍点》》［＃改ページ］', { aozora: true })).toBe(
      '青空と漢字と半角、傍点',
    );
  });

  it('handles pixiv ruby and tags', () => {
    expect(
      strip('[chapter:第一章]\n[[rb:漢字 > かんじ]]と[[jumpuri:サイト > https://example.com]]\n[newpage]\n次', { pixiv: true }),
    ).toBe('第一章\n漢字とサイト\n次');
  });
});

describe('exclude: trim and helpers', () => {
  it('trims leading and trailing whitespace, skipping other exclusions', () => {
    expect(strip('\n　 本文 です \n\n', { trim: true })).toBe('本文 です');
    expect(strip('https://example.com\n\n本文\n<br>\n', { trim: true, url: true, html: true })).toBe('本文');
    expect(strip(' \n ', { trim: true })).toBe('');
  });

  it('applies to a selected range and marks graphemes', () => {
    const text = 'a<b>c</b>&amp;';
    const edits = findExclusions(text, { ...NO_EXCLUDE, html: true });
    expect(applyExclusions(text, edits, 2, 6)).toBe('c');
    expect(applyExclusions(text, edits, 9, 14)).toBe('&');
    expect(applyExclusions(text, edits, 9, 12)).toBe('');
    expect([...markGraphemes(graphemes(text), edits)].join('')).toBe('01110111122222');
  });
});

describe('limits', () => {
  it('counts by method', () => {
    const t = 'aあ👍\n b';
    expect(countBy('graphemes', t)).toBe(6);
    expect(countBy('noNewline', t)).toBe(5);
    expect(countBy('noSpace', t)).toBe(4);
    expect(countBy('utf16', t)).toBe(7);
    expect(countBy('zenkaku', 'aあ')).toBe(1.5);
    expect(countBy('utf8', 'aあ')).toBe(4);
    expect(countBy('x', 'aあ https://example.com/long')).toBe(1 + 2 + 1 + 23);
    // 20マスの原稿用紙で2行（21字の段落）＋1行
    expect(countBy('genkou', 'あ'.repeat(21) + '\nい', { cols: 20, rows: 20, pairHalfwidth: true, indent: false })).toBe(60);
  });

  it('counts like Mastodon', () => {
    expect(countMastodon('見て https://example.com/very/long/path @alice@example.social さん')).toBe(
      '見て '.length + 23 + ' @alice さん'.length,
    );
  });

  it('resolves presets and custom meters', () => {
    expect(resolveMeter({ preset: 'bluesky', max: null, min: null, method: 'utf8' })).toMatchObject({ max: 300, method: 'graphemes' });
    expect(resolveMeter({ preset: 'custom', max: 1200, min: 800, method: 'noSpace' })).toMatchObject({
      label: '800〜1,200 字',
      min: 800,
    });
    expect(resolveMeter({ preset: 'custom', max: null, min: null, method: 'graphemes' }).max).toBeNull();
  });
});

describe('reading', () => {
  it('counts chars and latin words separately', () => {
    expect(readingUnits('今日は Svelte 5 を使う。')).toEqual({ chars: 7, words: 2 });
    expect(readingSeconds({ chars: 300, words: 150 }, 300, 150)).toBe(120);
  });

  it('formats durations', () => {
    expect(formatDuration(45.4)).toBe('45秒');
    expect(formatDuration(150)).toBe('2分30秒');
    expect(formatDuration(120)).toBe('2分');
    expect(formatDuration(3720)).toBe('1時間2分');
  });
});

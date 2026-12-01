// 文字数メーターの数え方とプリセット

import twitterText from 'twitter-text';
import { countGraphemes, normalizeNewlines } from './count';
import { simulateGenkou, type GenkouOptions } from './genkou';
import { countX } from './twitter';
import { summarizeLines, zenkakuWidth } from './width';

export type CountMethod =
  | 'graphemes'
  | 'noNewline'
  | 'noSpace'
  | 'codePoints'
  | 'utf16'
  | 'zenkaku'
  | 'utf8'
  | 'x'
  | 'mastodon'
  | 'genkou';

export const COUNT_METHODS: { value: CountMethod; label: string; unit: string }[] = [
  { value: 'graphemes', label: '書記素数（見た目の文字数）', unit: '字' },
  { value: 'noNewline', label: '改行を除く', unit: '字' },
  { value: 'noSpace', label: '空白・改行を除く', unit: '字' },
  { value: 'codePoints', label: 'コードポイント数', unit: '字' },
  { value: 'utf16', label: 'UTF-16 のコード単位数（length）', unit: '字' },
  { value: 'zenkaku', label: '全角換算（半角は 0.5 字）', unit: '字' },
  { value: 'utf8', label: 'UTF-8 のバイト数', unit: 'バイト' },
  { value: 'x', label: 'X 方式（全角は 2、半角は 1、URL は 23）', unit: '' },
  { value: 'mastodon', label: 'Mastodon 方式（URL は 23 字）', unit: '字' },
  { value: 'genkou', label: '原稿用紙換算（行数 × 1行のマス数）', unit: '字' },
];

const encoder = new TextEncoder();

/**
 * method の数え方で数える。原稿用紙換算は、原稿用紙に書いたときの行数 × 1行のマス数
 * （段落の終わりの空きマスも数える）。マス目の設定は genkou で渡す
 */
export function countBy(method: CountMethod, raw: string, genkou?: GenkouOptions): number {
  const text = normalizeNewlines(raw);
  switch (method) {
    case 'graphemes':
      return countGraphemes(text);
    case 'noNewline':
      return countGraphemes(text.replace(/\n/g, ''));
    case 'noSpace':
      return countGraphemes(text.replace(/\s/g, ''));
    case 'codePoints':
      return [...text].length;
    case 'utf16':
      return text.length;
    case 'zenkaku':
      return summarizeLines(text, zenkakuWidth).total;
    case 'utf8':
      return encoder.encode(text).length;
    case 'x':
      return countX(text).weighted;
    case 'mastodon':
      return countMastodon(text);
    case 'genkou': {
      const opts = genkou ?? { cols: 20, rows: 20, pairHalfwidth: true, indent: false };
      return simulateGenkou(text, opts).lines * opts.cols;
    }
  }
}

/**
 * Mastodon の数え方（app/validators/status_length_validator.rb）。
 * 書記素で数え、URL（http(s):// で始まるもの）は長さによらず 23 字、
 * リモートのメンション（@user@example.com）は @user の部分だけ数える
 */
export function countMastodon(text: string): number {
  let s = text;
  const urls = twitterText.extractUrlsWithIndices(s, { extractUrlsWithoutProtocol: false });
  for (const u of urls.reverse()) s = s.slice(0, u.indices[0]) + 'x'.repeat(23) + s.slice(u.indices[1]);
  s = s.replace(/(^|[^\w@/])@(\w+)@[\w.-]+\w/g, '$1@$2');
  return countGraphemes(s);
}

export interface LimitPreset {
  id: string;
  name: string;
  max: number;
  method: CountMethod;
  note: string;
}

export const LIMIT_PRESETS: LimitPreset[] = [
  {
    id: 'x',
    name: 'X（旧Twitter）',
    max: 280,
    method: 'x',
    note: 'twitter-text で数える。全角は 2、半角は 1、URL は長さによらず 23。全角だけなら 140 字',
  },
  { id: 'x-premium', name: 'X Premium', max: 25000, method: 'x', note: 'X 方式で数える。全角だけなら 12,500 字' },
  { id: 'bluesky', name: 'Bluesky', max: 300, method: 'graphemes', note: '見た目の文字数（書記素）で数える' },
  {
    id: 'misskey',
    name: 'Misskey',
    max: 3000,
    method: 'utf16',
    note: 'UTF-16 のコード単位数で数える（絵文字は 2 字以上）。上限はサーバーによって違い、3,000 は misskey.io など',
  },
  {
    id: 'mastodon',
    name: 'Mastodon',
    max: 500,
    method: 'mastodon',
    note: 'URL は 23 字、リモートのメンションは @ユーザー名 だけ数える。上限はサーバーによって違う',
  },
  { id: 'threads', name: 'Threads', max: 500, method: 'graphemes', note: '数え方は公開されていないので、見た目の文字数で数えた目安' },
  { id: 'instagram', name: 'Instagram のキャプション', max: 2200, method: 'graphemes', note: '見た目の文字数で数えた目安' },
  { id: 'youtube-title', name: 'YouTube のタイトル', max: 100, method: 'graphemes', note: '見た目の文字数で数えた目安' },
  { id: 'youtube-description', name: 'YouTube の概要欄', max: 5000, method: 'utf8', note: 'UTF-8 のバイト数で数える（日本語は 1 字 3 バイト）' },
];

/** メーターの設定。preset が 'custom' のときは max・min・method を使う */
export interface MeterConfig {
  preset: string;
  max: number | null;
  min: number | null;
  method: CountMethod;
}

export interface ResolvedMeter {
  label: string;
  max: number | null;
  min: number | null;
  method: CountMethod;
  unit: string;
  note: string;
}

export function resolveMeter(m: MeterConfig): ResolvedMeter {
  const p = LIMIT_PRESETS.find((p) => p.id === m.preset);
  const method = p?.method ?? m.method;
  const info = COUNT_METHODS.find((c) => c.value === method) ?? COUNT_METHODS[0];
  if (p) return { label: p.name, max: p.max, min: null, method, unit: info.unit, note: p.note };
  const max = validLimit(m.max);
  const min = validLimit(m.min);
  const fmt = (n: number) => n.toLocaleString('ja-JP');
  const unit = info.unit ? ` ${info.unit}` : '';
  const label =
    max === null ? '上限を入れてください' : min !== null && min < max ? `${fmt(min)}〜${fmt(max)}${unit}` : `${fmt(max)}${unit}以内`;
  return { label, max, min: min !== null && max !== null && min < max ? min : null, method, unit: info.unit, note: info.label };
}

const validLimit = (n: number | null) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null);

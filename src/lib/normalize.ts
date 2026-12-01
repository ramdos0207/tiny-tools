// Unicode 正規化（NFC / NFD / NFKC / NFKD）

import { eachGrapheme } from './chars';

export type NormForm = 'NFC' | 'NFD' | 'NFKC' | 'NFKD';

export const NORM_FORMS: { value: NormForm; hint: string }[] = [
  { value: 'NFC', hint: '濁点などを合成済みの1文字にそろえる。ふつうはこれ' },
  { value: 'NFD', hint: '濁点などを分解する（macOS のファイル名などはこの形）' },
  { value: 'NFKC', hint: '互換文字もそろえる（半角カナ→全角、全角英数→半角、㍻→平成、①→1 など）' },
  { value: 'NFKD', hint: 'NFKC と同じく互換文字をそろえたうえで、濁点などを分解する' },
];

export function normalizeText(text: string, form: NormForm | null): string {
  return form ? text.normalize(form) : text;
}

/** 正規化で変わる書記素の数（書記素ごとに比べた目安） */
export function countNormalizeChanges(text: string, form: NormForm): number {
  if (text.normalize(form) === text) return 0;
  let n = 0;
  for (const g of eachGrapheme(text)) if (g.normalize(form) !== g) n++;
  return n;
}

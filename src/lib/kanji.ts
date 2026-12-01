import { GRADE_KANJI, JINMEIYOU, JOUYOU_SECONDARY } from './kanjiData';

/** g1〜g6: 小学1〜6年 / sec: 常用（中学以降） / jin: 人名用 / out: 表外 */
export type KanjiClass = 'g1' | 'g2' | 'g3' | 'g4' | 'g5' | 'g6' | 'sec' | 'jin' | 'out';

export const KANJI_CLASSES: { key: KanjiClass; label: string; short: string }[] = [
  { key: 'g1', label: '小学1年', short: '1年' },
  { key: 'g2', label: '小学2年', short: '2年' },
  { key: 'g3', label: '小学3年', short: '3年' },
  { key: 'g4', label: '小学4年', short: '4年' },
  { key: 'g5', label: '小学5年', short: '5年' },
  { key: 'g6', label: '小学6年', short: '6年' },
  { key: 'sec', label: '常用漢字（中学以降）', short: '常用' },
  { key: 'jin', label: '人名用漢字', short: '人名用' },
  { key: 'out', label: '表外漢字', short: '表外' },
];

export function kanjiClassLabel(c: KanjiClass): string {
  const found = KANJI_CLASSES.find((k) => k.key === c)!;
  if (c.startsWith('g')) return `教育漢字（${found.label}）`;
  return found.label;
}

let table: Map<string, KanjiClass> | null = null;

function build(): Map<string, KanjiClass> {
  const map = new Map<string, KanjiClass>();
  GRADE_KANJI.forEach((chars, i) => {
    for (const c of chars) map.set(c, `g${i + 1}` as KanjiClass);
  });
  for (const c of JOUYOU_SECONDARY) map.set(c, 'sec');
  for (const c of JINMEIYOU) if (!map.has(c)) map.set(c, 'jin');
  return map;
}

const RE_HAN = /^\p{Script=Han}$/u;
// 漢字の仲間だが、常用・人名用の表の対象外のもの
const NOT_CLASSIFIED = new Set(['々', '〆', '〇', '〻']);

/** 漢字でなければ null。異体字セレクタ付きの字は親字で判定する */
export function kanjiClass(g: string): KanjiClass | null {
  const base = String.fromCodePoint(g.codePointAt(0)!);
  if (!RE_HAN.test(base) || NOT_CLASSIFIED.has(base)) return null;
  table ??= build();
  return table.get(base) ?? 'out';
}

// 品詞分類（IPADIC の品詞体系）から色分け用のカテゴリを決める。
// nerd-traQ の src/lib/markdown/pos/classify.ts をベースにしている。
//
// 色の方向性:
// - 名詞: 緑系統
// - 動詞: 赤系統
// - 形容詞: 黄系統
// - 副詞・助詞・連体詞・接続詞・感動詞など意味の薄い語: 灰色系統
// - 数・記号・未知語など分類しがたいもの: 青系統
//
// 中間的な品詞は系統の中間色にする（形容動詞語幹 = 赤と黄の間のオレンジ、助動詞 = 赤と灰の間の淡い赤 など）

export interface PosFeatures {
  pos: string;
  pos_detail_1: string;
  pos_detail_2: string;
  word_type: string;
  surface_form: string;
}

export type PosColorFamily = 'noun' | 'verb' | 'adjective' | 'gray' | 'blue';

export interface PosColor {
  /** OKLCH の色相 (0-360) */
  hue: number;
  /** OKLCH の彩度 */
  chroma: number;
  /** 灰色系統など意味の薄い語かどうか */
  muted?: boolean;
  family: PosColorFamily;
  /** 品詞の説明 */
  label: string;
}

// OKLCH の色相の目安: 赤 25, オレンジ 55, 黄 95, 緑 145, 青 250
export const posColors = {
  // ---- 名詞 (緑系統) ----
  n: { family: 'noun', label: '名詞-一般', hue: 145, chroma: 0.15 },
  'n-prop': { family: 'noun', label: '名詞-固有名詞', hue: 158, chroma: 0.15 },
  'n-person': { family: 'noun', label: '名詞-固有名詞-人名', hue: 170, chroma: 0.14 },
  'n-place': { family: 'noun', label: '名詞-固有名詞-地域', hue: 132, chroma: 0.15 },
  'n-org': { family: 'noun', label: '名詞-固有名詞-組織', hue: 182, chroma: 0.12 },
  'n-pron': { family: 'noun', label: '名詞-代名詞', hue: 125, chroma: 0.12 },
  'n-sahen': { family: 'noun', label: '名詞-サ変接続', hue: 112, chroma: 0.14 },
  'n-adjv': { family: 'noun', label: '名詞-形容動詞語幹', hue: 55, chroma: 0.15 },
  'n-nai': { family: 'noun', label: '名詞-ナイ形容詞語幹', hue: 100, chroma: 0.12 },
  'n-adv': { family: 'noun', label: '名詞-副詞可能', hue: 150, chroma: 0.08 },
  'n-dep': { family: 'noun', label: '名詞-非自立', hue: 155, chroma: 0.06 },
  'n-suf': { family: 'noun', label: '名詞-接尾', hue: 165, chroma: 0.1 },
  'n-counter': { family: 'noun', label: '名詞-接尾-助数詞', hue: 200, chroma: 0.1 },
  'n-misc': { family: 'noun', label: '名詞-その他', hue: 140, chroma: 0.09 },

  // ---- 動詞 (赤系統) ----
  v: { family: 'verb', label: '動詞-自立', hue: 25, chroma: 0.19 },
  'v-dep': { family: 'verb', label: '動詞-非自立', hue: 38, chroma: 0.11 },
  'v-suf': { family: 'verb', label: '動詞-接尾', hue: 5, chroma: 0.15 },
  aux: { family: 'verb', label: '助動詞', hue: 15, chroma: 0.07 },

  // ---- 形容詞 (黄系統) ----
  a: { family: 'adjective', label: '形容詞-自立', hue: 95, chroma: 0.13 },
  'a-dep': { family: 'adjective', label: '形容詞-非自立', hue: 90, chroma: 0.07 },
  'a-suf': { family: 'adjective', label: '形容詞-接尾', hue: 78, chroma: 0.12 },

  // ---- 意味の薄い語 (灰色系統) ----
  adv: { family: 'gray', label: '副詞-一般', hue: 85, chroma: 0.055, muted: true },
  'adv-p': { family: 'gray', label: '副詞-助詞類接続', hue: 60, chroma: 0.055, muted: true },
  'p-case': { family: 'gray', label: '助詞-格助詞', hue: 250, chroma: 0.065, muted: true },
  'p-bind': { family: 'gray', label: '助詞-係助詞', hue: 305, chroma: 0.07, muted: true },
  'p-final': { family: 'gray', label: '助詞-終助詞', hue: 200, chroma: 0.07, muted: true },
  'p-conj': { family: 'gray', label: '助詞-接続助詞', hue: 30, chroma: 0.07, muted: true },
  'p-adv': { family: 'gray', label: '助詞-副助詞', hue: 100, chroma: 0.065, muted: true },
  'p-para': { family: 'gray', label: '助詞-並立助詞', hue: 170, chroma: 0.065, muted: true },
  'p-adnom': { family: 'gray', label: '助詞-連体化', hue: 140, chroma: 0.07, muted: true },
  'p-advz': { family: 'gray', label: '助詞-副詞化', hue: 70, chroma: 0.065, muted: true },
  'p-misc': { family: 'gray', label: '助詞-その他', hue: 340, chroma: 0.065, muted: true },
  adn: { family: 'gray', label: '連体詞', hue: 125, chroma: 0.055, muted: true },
  conj: { family: 'gray', label: '接続詞', hue: 275, chroma: 0.055, muted: true },
  intj: { family: 'gray', label: '感動詞', hue: 340, chroma: 0.065, muted: true },
  filler: { family: 'gray', label: 'フィラー', hue: 0, chroma: 0, muted: true },
  misc: { family: 'gray', label: 'その他', hue: 0, chroma: 0, muted: true },
  'pre-n': { family: 'gray', label: '接頭詞-名詞接続', hue: 145, chroma: 0.075, muted: true },
  'pre-v': { family: 'gray', label: '接頭詞-動詞接続', hue: 25, chroma: 0.075, muted: true },
  'pre-a': { family: 'gray', label: '接頭詞-形容詞接続', hue: 95, chroma: 0.075, muted: true },
  'pre-num': { family: 'gray', label: '接頭詞-数接続', hue: 250, chroma: 0.075, muted: true },

  // ---- 分類しがたいもの (青系統) ----
  num: { family: 'blue', label: '名詞-数', hue: 250, chroma: 0.16 },
  sym: { family: 'blue', label: '記号-一般', hue: 235, chroma: 0.1 },
  'sym-alpha': { family: 'blue', label: '記号-アルファベット', hue: 265, chroma: 0.13 },
  'sym-punct': { family: 'blue', label: '記号-句読点', hue: 230, chroma: 0.05, muted: true },
  'sym-paren': { family: 'blue', label: '記号-括弧', hue: 215, chroma: 0.08 },
  foreign: { family: 'blue', label: '未知語（英数字）', hue: 282, chroma: 0.12 },
  unk: { family: 'blue', label: '未分類', hue: 245, chroma: 0.08 },
} as const satisfies Record<string, PosColor>;

export type PosCategory = keyof typeof posColors;

/** Uint8Array の番号（1始まり）との相互変換用 */
export const POS_CATEGORIES = Object.keys(posColors) as PosCategory[];
export const POS_CATEGORY_INDEX = new Map<PosCategory, number>(POS_CATEGORIES.map((c, i) => [c, i + 1]));

export type PosLegendKey = 'noun' | 'verb' | 'adj' | 'adjv' | 'gray' | 'blue';

export const POS_LEGEND: { key: PosLegendKey; label: string; sample: PosCategory }[] = [
  { key: 'noun', label: '名詞', sample: 'n' },
  { key: 'verb', label: '動詞', sample: 'v' },
  { key: 'adj', label: '形容詞', sample: 'a' },
  { key: 'adjv', label: '形容動詞', sample: 'n-adjv' },
  { key: 'gray', label: '助詞・副詞など', sample: 'p-case' },
  { key: 'blue', label: '数・記号・未知語', sample: 'num' },
];

export function posLegendKey(cat: PosCategory): PosLegendKey {
  if (cat === 'n-adjv') return 'adjv';
  const f = posColors[cat].family;
  return f === 'adjective' ? 'adj' : f;
}

function nounCategory(detail1: string, detail2: string): PosCategory {
  switch (detail1) {
    case '一般':
      return 'n';
    case '固有名詞':
      switch (detail2) {
        case '人名':
          return 'n-person';
        case '地域':
          return 'n-place';
        case '組織':
          return 'n-org';
        default:
          return 'n-prop';
      }
    case '代名詞':
      return 'n-pron';
    case 'サ変接続':
      return 'n-sahen';
    case '形容動詞語幹':
      return 'n-adjv';
    case 'ナイ形容詞語幹':
      return 'n-nai';
    case '副詞可能':
      return 'n-adv';
    case '非自立':
      return 'n-dep';
    case '接尾':
      return detail2 === '助数詞' ? 'n-counter' : 'n-suf';
    case '数':
      return 'num';
    default:
      return 'n-misc';
  }
}

function particleCategory(detail1: string): PosCategory {
  switch (detail1) {
    case '格助詞':
      return 'p-case';
    case '係助詞':
      return 'p-bind';
    case '終助詞':
      return 'p-final';
    case '接続助詞':
      return 'p-conj';
    case '副助詞':
      return 'p-adv';
    case '並立助詞':
      return 'p-para';
    case '連体化':
      return 'p-adnom';
    case '副詞化':
      return 'p-advz';
    default:
      return 'p-misc';
  }
}

function symbolCategory(detail1: string): PosCategory | undefined {
  switch (detail1) {
    case '空白':
      return undefined;
    case '句点':
    case '読点':
      return 'sym-punct';
    case '括弧開':
    case '括弧閉':
      return 'sym-paren';
    case 'アルファベット':
      return 'sym-alpha';
    default:
      return 'sym';
  }
}

function prefixCategory(detail1: string): PosCategory {
  switch (detail1) {
    case '動詞接続':
      return 'pre-v';
    case '形容詞接続':
      return 'pre-a';
    case '数接続':
      return 'pre-num';
    default:
      return 'pre-n';
  }
}

function dependencyCategory<T extends PosCategory>(
  detail1: string,
  categories: { independent: T; dependent: T; suffix: T },
): T {
  switch (detail1) {
    case '非自立':
      return categories.dependent;
    case '接尾':
      return categories.suffix;
    default:
      return categories.independent;
  }
}

// 半角・全角の英数字や ASCII 記号のみからなる語
const foreignWordRegex = /^[!-~！-～]+$/;

/**
 * 形態素の品詞情報から色分けカテゴリを返す。
 * 空白など色を付ける必要がないものは undefined を返す。
 */
export function classifyPos(features: PosFeatures): PosCategory | undefined {
  const { pos, pos_detail_1: detail1, pos_detail_2: detail2 } = features;

  if (features.surface_form.trim() === '') return undefined;

  // 辞書にない英単語などは分類しがたいものとして扱う（数は除く）
  if (
    features.word_type === 'UNKNOWN' &&
    !(pos === '名詞' && detail1 === '数') &&
    foreignWordRegex.test(features.surface_form)
  ) {
    return 'foreign';
  }

  switch (pos) {
    case '名詞':
      return nounCategory(detail1, detail2);
    case '動詞':
      return dependencyCategory(detail1, {
        independent: 'v',
        dependent: 'v-dep',
        suffix: 'v-suf',
      });
    case '形容詞':
      return dependencyCategory(detail1, {
        independent: 'a',
        dependent: 'a-dep',
        suffix: 'a-suf',
      });
    case '助動詞':
      return 'aux';
    case '副詞':
      return detail1 === '助詞類接続' ? 'adv-p' : 'adv';
    case '助詞':
      return particleCategory(detail1);
    case '連体詞':
      return 'adn';
    case '接続詞':
      return 'conj';
    case '感動詞':
      return 'intj';
    case '接頭詞':
      return prefixCategory(detail1);
    case 'フィラー':
      return 'filler';
    case 'その他':
      return 'misc';
    case '記号':
      return symbolCategory(detail1);
    default:
      return 'unk';
  }
}

// Unicode 文字データベース（UCD）の引き。データは scripts/build-unicode-data.mjs で生成したもの。
// データが大きい（gzip で約 300KB）ので、使うときに loadUcd() で遅延読み込みする。

export interface UcdProps {
  version: string;
  /** [開始, 終了, 名前の接頭辞, ラベル, 一般カテゴリ, 双方向クラス] */
  nameRanges: [number, number, string, string, string, string][];
  blocks: [number, number, string][];
  scripts: string[];
  scriptRanges: number[];
  eaw: string[];
  eawRanges: number[];
  versions: string[];
  ageRanges: number[];
  aliases: Record<string, [string, string][]>;
}

export interface CodePointProps {
  cp: number;
  /** 文字の名前（制御文字などは別名から補う）。名前がなければ null */
  name: string | null;
  /** 名前がない範囲のラベル（<Private Use> など） */
  label: string | null;
  aliases: { alias: string; type: string }[];
  gc: string;
  block: string | null;
  script: string;
  eaw: string;
  age: string | null;
  ccc: number;
  bidi: string | null;
  decomposition: string | null;
  numeric: string | null;
  upper: number | null;
  lower: number | null;
  title: number | null;
}

export class Ucd {
  readonly version: string;
  private lines = new Map<number, string>();

  constructor(
    unicodeData: string,
    private props: UcdProps,
  ) {
    this.version = props.version;
    for (const line of unicodeData.split('\n')) {
      if (!line) continue;
      this.lines.set(parseInt(line.slice(0, line.indexOf(';')), 16), line);
    }
  }

  /** 東アジアの文字幅（F / H / W / Na / A / N） */
  eaw(cp: number): string {
    return this.props.eaw[findRange(this.props.eawRanges, cp) ?? 0];
  }

  lookup(cp: number): CodePointProps {
    const p = this.props;
    const aliases = (p.aliases[cp] ?? []).map(([alias, type]) => ({ alias, type }));
    const base = {
      cp,
      aliases,
      block: p.blocks.find(([s, e]) => cp >= s && cp <= e)?.[2] ?? null,
      script: p.scripts[findRange(p.scriptRanges, cp) ?? -1] ?? 'Unknown',
      eaw: p.eaw[findRange(p.eawRanges, cp) ?? 0],
      age: p.versions[findRange(p.ageRanges, cp) ?? -1] ?? null,
    };

    const line = this.lines.get(cp);
    if (line) {
      const [, name, gc, ccc, bidi, decomp, numeric, upper, lower, title] = line.split(';');
      const realName = name.startsWith('<') ? null : name;
      const hex = (s: string | undefined) => (s ? parseInt(s, 16) : null);
      return {
        ...base,
        name: realName ?? aliases.find((a) => a.type === 'control')?.alias ?? null,
        label: realName ? null : name,
        gc,
        ccc: ccc ? Number(ccc) : 0,
        bidi: bidi || null,
        decomposition: decomp || null,
        numeric: numeric || null,
        upper: hex(upper),
        lower: hex(lower),
        title: hex(title) ?? hex(upper),
      };
    }

    const range = p.nameRanges.find(([s, e]) => cp >= s && cp <= e);
    if (range) {
      const [, , prefix, label, gc, bidi] = range;
      let name: string | null = null;
      if (prefix === 'HANGUL SYLLABLE ') name = prefix + hangulSyllableName(cp);
      else if (prefix) name = prefix + cp.toString(16).toUpperCase().padStart(4, '0');
      return {
        ...base,
        name,
        label: name ? null : label,
        gc,
        ccc: 0,
        bidi,
        decomposition: null,
        numeric: null,
        upper: null,
        lower: null,
        title: null,
      };
    }

    const nonchar = (cp & 0xfffe) === 0xfffe || (cp >= 0xfdd0 && cp <= 0xfdef);
    return {
      ...base,
      name: null,
      label: nonchar ? '<noncharacter>' : '<unassigned>',
      gc: 'Cn',
      ccc: 0,
      bidi: null,
      decomposition: null,
      numeric: null,
      upper: null,
      lower: null,
      title: null,
    };
  }
}

/** [開始, 終了, 値, ...] の平らな配列を二分探索する */
function findRange(flat: number[], cp: number): number | null {
  let lo = 0;
  let hi = flat.length / 3 - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = flat[mid * 3];
    const e = flat[mid * 3 + 1];
    if (cp < s) hi = mid - 1;
    else if (cp > e) lo = mid + 1;
    else return flat[mid * 3 + 2];
  }
  return null;
}

// ハングル音節の名前は字母の組み合わせから決まる（Unicode 3.12 節）
const JAMO_L = 'G GG N D DD R M B BB S SS _ J JJ C K T P H'.split(' ');
const JAMO_V = 'A AE YA YAE EO E YEO YE O WA WAE OE YO U WEO WE WI YU EU YI I'.split(' ');
const JAMO_T = '_ G GG GS N NJ NH D L LG LM LB LS LT LP LH M B BS S SS NG J C K T P H'.split(' ');

function hangulSyllableName(cp: number): string {
  const s = cp - 0xac00;
  const l = Math.floor(s / 588);
  const v = Math.floor((s % 588) / 28);
  const t = s % 28;
  return [JAMO_L[l], JAMO_V[v], JAMO_T[t]].map((x) => (x === '_' ? '' : x)).join('');
}

let loading: Promise<Ucd> | null = null;

export function loadUcd(): Promise<Ucd> {
  loading ??= Promise.all([import('./data/unicodeData.txt?raw'), import('./data/props.json')]).then(
    ([data, props]) => new Ucd(data.default, props.default as unknown as UcdProps),
  );
  return loading;
}

// ---------- 表示用のラベル ----------

export const GC_LABELS: Record<string, string> = {
  Lu: '大文字',
  Ll: '小文字',
  Lt: 'タイトルケース文字',
  Lm: '修飾文字',
  Lo: 'その他の文字',
  Mn: '結合文字（幅なし）',
  Mc: '結合文字（幅あり）',
  Me: '囲み結合文字',
  Nd: '10進数字',
  Nl: '文字による数',
  No: 'その他の数字',
  Pc: '連結句読点',
  Pd: 'ダッシュ',
  Ps: '開きかっこ',
  Pe: '閉じかっこ',
  Pi: '始め引用符',
  Pf: '終わり引用符',
  Po: 'その他の句読点',
  Sm: '数学記号',
  Sc: '通貨記号',
  Sk: '修飾記号',
  So: 'その他の記号',
  Zs: '空白',
  Zl: '行区切り',
  Zp: '段落区切り',
  Cc: '制御文字',
  Cf: '書式制御文字',
  Cs: 'サロゲート',
  Co: '私用',
  Cn: '未割り当て',
};

export const EAW_LABELS: Record<string, string> = {
  F: '全角 (F)',
  H: '半角 (H)',
  W: '広い (W)',
  Na: '狭い (Na)',
  A: '曖昧 (A)',
  N: '中立 (N)',
};

export const BIDI_LABELS: Record<string, string> = {
  L: '左から右',
  R: '右から左',
  AL: 'アラビア文字',
  EN: 'ヨーロッパ数字',
  ES: 'ヨーロッパ数字の符号',
  ET: 'ヨーロッパ数字の終端',
  AN: 'アラビア数字',
  CS: '数字の区切り',
  NSM: '結合文字',
  BN: '境界中立',
  B: '段落区切り',
  S: '区分区切り',
  WS: '空白',
  ON: 'その他の中立',
  LRE: '左から右埋め込み',
  LRO: '左から右上書き',
  RLE: '右から左埋め込み',
  RLO: '右から左上書き',
  PDF: '方向書式の終了',
  LRI: '左から右分離',
  RLI: '右から左分離',
  FSI: '先頭強方向分離',
  PDI: '方向分離の終了',
};

export const SCRIPT_LABELS: Record<string, string> = {
  Common: '共通',
  Inherited: '継承',
  Unknown: '不明',
  Han: '漢字',
  Hiragana: 'ひらがな',
  Katakana: 'カタカナ',
  Latin: 'ラテン文字',
  Greek: 'ギリシャ文字',
  Cyrillic: 'キリル文字',
  Hangul: 'ハングル',
  Bopomofo: '注音字母',
  Yi: 'イ文字',
  Arabic: 'アラビア文字',
  Hebrew: 'ヘブライ文字',
  Syriac: 'シリア文字',
  Thaana: 'ターナ文字',
  Armenian: 'アルメニア文字',
  Georgian: 'ジョージア文字',
  Ethiopic: 'エチオピア文字',
  Devanagari: 'デーヴァナーガリー',
  Bengali: 'ベンガル文字',
  Gurmukhi: 'グルムキー文字',
  Gujarati: 'グジャラート文字',
  Oriya: 'オリヤー文字',
  Tamil: 'タミル文字',
  Telugu: 'テルグ文字',
  Kannada: 'カンナダ文字',
  Malayalam: 'マラヤーラム文字',
  Sinhala: 'シンハラ文字',
  Thai: 'タイ文字',
  Lao: 'ラーオ文字',
  Khmer: 'クメール文字',
  Myanmar: 'ミャンマー文字',
  Tibetan: 'チベット文字',
  Mongolian: 'モンゴル文字',
  Javanese: 'ジャワ文字',
  Balinese: 'バリ文字',
  Cherokee: 'チェロキー文字',
  Canadian_Aboriginal: 'カナダ先住民文字',
  Runic: 'ルーン文字',
  Ogham: 'オガム文字',
  Coptic: 'コプト文字',
  Gothic: 'ゴート文字',
  Tifinagh: 'ティフィナグ文字',
  Nko: 'ンコ文字',
  Vai: 'ヴァイ文字',
  Egyptian_Hieroglyphs: 'エジプト聖刻文字',
  Cuneiform: '楔形文字',
  Linear_B: '線文字B',
  Tangut: '西夏文字',
  Nushu: '女書',
  Braille: '点字',
};

const DECOMP_TAGS: Record<string, string> = {
  font: '字体の違い',
  noBreak: '改行しない形',
  initial: '語頭形',
  medial: '語中形',
  final: '語尾形',
  isolated: '独立形',
  circle: '丸囲み',
  super: '上付き',
  sub: '下付き',
  vertical: '縦書き用',
  wide: '全角形',
  narrow: '半角形',
  small: '小字形',
  square: '組み文字',
  fraction: '分数',
  compat: 'その他',
};

/** "<wide> 0041" → { kind: '互換分解（全角形）', cps: [0x41] } */
export function parseDecomposition(d: string): { kind: string; cps: number[] } {
  const m = d.match(/^<(\w+)> (.*)$/);
  const cps = (m ? m[2] : d).split(' ').map((h) => parseInt(h, 16));
  return { kind: m ? `互換分解（${DECOMP_TAGS[m[1]] ?? m[1]}）` : '正準分解', cps };
}

export const ALIAS_TYPES: Record<string, string> = {
  correction: '訂正',
  control: '制御文字名',
  alternate: '別名',
  figment: '未使用の名前',
  abbreviation: '略称',
};

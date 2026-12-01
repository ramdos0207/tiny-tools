// IVD（Ideographic Variation Database）の引き。
// 「葛 + VS17」のような異体字シーケンスが、どのコレクション（Adobe-Japan1, Hanyo-Denshi, Moji_Joho など）の
// どの字形に当たるかを調べる。データは scripts/build-unicode-data.mjs で生成したもの。

export const COLLECTION_NAMES: Record<string, string> = {
  A: 'Adobe-Japan1',
  H: 'Hanyo-Denshi（汎用電子）',
  M: 'Moji_Joho（文字情報基盤）',
  S: 'MSARG（マカオ）',
  K: 'KRName（韓国人名）',
  C: 'CAAPH',
};

export interface IvdEntry {
  collection: string;
  id: string;
}

export interface IvdVariant {
  /** 異体字セレクタ（U+E0100 など） */
  vs: number;
  entries: IvdEntry[];
}

export class Ivd {
  readonly version: string;
  private lines = new Map<number, string>();

  constructor(data: string) {
    this.version = data.match(/^# IVD (\S+)/)?.[1] ?? '';
    for (const line of data.split('\n')) {
      if (!line || line.startsWith('#')) continue;
      this.lines.set(parseInt(line.slice(0, line.indexOf('|')), 16), line);
    }
  }

  /** 親字に登録されている異体字の一覧 */
  variants(base: number): IvdVariant[] {
    const line = this.lines.get(base);
    if (!line) return [];
    return line
      .split('|')
      .slice(1)
      .map((slot, i) => ({
        vs: 0xe0100 + i,
        entries: slot
          ? slot.split(',').map((e) => ({ collection: COLLECTION_NAMES[e[0]] ?? e[0], id: e.slice(2) }))
          : [],
      }))
      .filter((v) => v.entries.length > 0);
  }
}

let loading: Promise<Ivd> | null = null;

export function loadIvd(): Promise<Ivd> {
  loading ??= import('./data/ivd.txt?raw').then((m) => new Ivd(m.default));
  return loading;
}

/** VS17〜VS256 の番号 */
export function vsNumber(cp: number): number | null {
  if (cp >= 0xfe00 && cp <= 0xfe0f) return cp - 0xfe00 + 1;
  if (cp >= 0xe0100 && cp <= 0xe01ef) return cp - 0xe0100 + 17;
  return null;
}

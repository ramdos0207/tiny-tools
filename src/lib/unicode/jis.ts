// JIS X 0213（第1〜第4水準）と JIS X 0212（補助漢字）での位置。データは scripts/build-jis-data.mjs で生成したもの。
// gzip で約 50KB あるので、使うときに loadJis() で遅延読み込みする。

type Cell = string | string[];

export interface JisData {
  /** "面-区" → 94 マス */
  x0213: Record<string, Cell[]>;
  /** "区" → 94 マス */
  x0212: Record<string, Cell[]>;
}

export type JisLevel = 1 | 2 | 3 | 4;

export interface JisPosition {
  /** "1-16-01" のような面区点（JIS X 0212 は "16-01" のような区点） */
  code: string;
  plane: number;
  row: number;
  cell: number;
}

export interface JisInfo {
  /** JIS X 0213 での位置と水準（漢字でなければ level は null） */
  x0213: (JisPosition & { level: JisLevel | null }) | null;
  /** JIS X 0212 での位置（kanji: 補助漢字か、補助非漢字か） */
  x0212: (JisPosition & { kanji: boolean }) | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * JIS X 0213 の第1面・第2面の位置から水準を出す。
 * 第1面の 1〜13 区は非漢字。第1水準は 16区〜47区51点、第2水準は 48区〜84区6点、
 * 第1面のそれ以外の漢字（14・15区、47区52点〜、84区7点〜、85〜94区）が第3水準、第2面が第4水準。
 */
export function x0213Level(plane: number, row: number, cell: number): JisLevel | null {
  if (plane === 2) return 4;
  if (row <= 13) return null;
  if (row >= 16 && (row < 47 || (row === 47 && cell <= 51))) return 1;
  if (row >= 48 && (row < 84 || (row === 84 && cell <= 6))) return 2;
  return 3;
}

export class Jis {
  private x0213 = new Map<string, JisPosition & { level: JisLevel | null }>();
  private x0212 = new Map<string, JisPosition & { kanji: boolean }>();

  constructor(data: JisData) {
    const each = (rows: Record<string, Cell[]>, f: (key: string, cell: number, ch: string) => void) => {
      for (const [key, cells] of Object.entries(rows)) {
        cells.forEach((c, i) => {
          for (const ch of Array.isArray(c) ? c : c ? [c] : []) f(key, i + 1, ch);
        });
      }
    };
    each(data.x0213, (key, cell, ch) => {
      if (this.x0213.has(ch)) return;
      const [plane, row] = key.split('-').map(Number);
      this.x0213.set(ch, { code: `${plane}-${pad(row)}-${pad(cell)}`, plane, row, cell, level: x0213Level(plane, row, cell) });
    });
    each(data.x0212, (key, cell, ch) => {
      if (this.x0212.has(ch)) return;
      const row = Number(key);
      this.x0212.set(ch, { code: `${pad(row)}-${pad(cell)}`, plane: 2, row, cell, kanji: row >= 16 });
    });
  }

  /** 文字（書記素）を引く。後ろに異体字セレクタが付いていれば、それを除いた字で引く */
  lookup(g: string): JisInfo {
    const key = this.x0213.has(g) || this.x0212.has(g) ? g : g.replace(/[︀-️\u{E0100}-\u{E01EF}]$/u, '');
    return { x0213: this.x0213.get(key) ?? null, x0212: this.x0212.get(key) ?? null };
  }
}

export const JIS_LEVEL_LABELS: Record<JisLevel, string> = {
  1: '第1水準',
  2: '第2水準',
  3: '第3水準',
  4: '第4水準',
};

let loading: Promise<Jis> | null = null;

export function loadJis(): Promise<Jis> {
  loading ??= import('./data/jis.json').then((m) => new Jis(m.default as unknown as JisData));
  return loading;
}

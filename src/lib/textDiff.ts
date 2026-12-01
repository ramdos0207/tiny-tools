import { diff } from './diff';

/** 行内の断片。hl = 変更箇所としてハイライトするか */
export type Seg = { text: string; hl: boolean };
export type Side = { no: number; segs: Seg[] };
export type Row = { kind: 'equal' | 'change'; a: Side | null; b: Side | null };
export type Fold = { kind: 'fold'; count: number };
export type Item = Row | Fold;
export type UnifiedLine =
  | { kind: 'equal' | 'del' | 'ins'; aNo: number | null; bNo: number | null; segs: Seg[] }
  | Fold;

export interface TextDiffOptions {
  ignoreWhitespace: boolean;
  ignoreCase: boolean;
}

export type TextDiffResult =
  | { ok: true; rows: Row[]; added: number; removed: number }
  | { ok: false; reason: 'too-large' };

const MAX_LINE_EDITS = 5000;
const MAX_INLINE_TOKENS = 4000;

export function splitLines(text: string): string[] {
  return text === '' ? [] : text.replace(/\r\n?/g, '\n').split('\n');
}

export function computeTextDiff(aText: string, bText: string, opts: TextDiffOptions): TextDiffResult {
  const aLines = splitLines(aText);
  const bLines = splitLines(bText);
  const key = (line: string) => {
    let k = line;
    if (opts.ignoreWhitespace) k = k.replace(/\s+/g, ' ').trim();
    if (opts.ignoreCase) k = k.toLowerCase();
    return k;
  };
  const ops = diff(aLines.map(key), bLines.map(key), { maxEdits: MAX_LINE_EDITS });
  if (!ops) return { ok: false, reason: 'too-large' };

  const rows: Row[] = [];
  let added = 0;
  let removed = 0;
  const plain = (text: string): Seg[] => [{ text, hl: false }];

  let i = 0;
  while (i < ops.length) {
    const op = ops[i];
    if (op.type === 'equal') {
      rows.push({
        kind: 'equal',
        a: { no: op.a + 1, segs: plain(aLines[op.a]) },
        b: { no: op.b + 1, segs: plain(bLines[op.b]) },
      });
      i++;
      continue;
    }
    // 連続する削除・追加をひとまとまりにし、上から順にペアにする
    const dels: number[] = [];
    const ins: number[] = [];
    while (i < ops.length && ops[i].type !== 'equal') {
      const o = ops[i];
      if (o.type === 'delete') dels.push(o.a);
      else if (o.type === 'insert') ins.push(o.b);
      i++;
    }
    removed += dels.length;
    added += ins.length;
    for (let j = 0; j < Math.max(dels.length, ins.length); j++) {
      const ai = dels[j];
      const bi = ins[j];
      let aSegs = ai !== undefined ? plain(aLines[ai]) : null;
      let bSegs = bi !== undefined ? plain(bLines[bi]) : null;
      if (ai !== undefined && bi !== undefined) {
        const inline = inlineDiff(aLines[ai], bLines[bi]);
        if (inline) [aSegs, bSegs] = inline;
      }
      rows.push({
        kind: 'change',
        a: aSegs ? { no: ai + 1, segs: aSegs } : null,
        b: bSegs ? { no: bi + 1, segs: bSegs } : null,
      });
    }
  }
  return { ok: true, rows, added, removed };
}

/** 英数字は単語単位、それ以外（日本語など）は1文字単位で区切る */
export function tokenize(line: string): string[] {
  return line.match(/[A-Za-z0-9_]+|\s+|[^]/gu) ?? [];
}

/** 変更された行同士を比べ、行内の変更箇所を求める。似ていない行なら null */
export function inlineDiff(aLine: string, bLine: string): [Seg[], Seg[]] | null {
  const ta = tokenize(aLine);
  const tb = tokenize(bLine);
  if (ta.length + tb.length > MAX_INLINE_TOKENS) return null;
  const ops = diff(ta, tb);
  if (!ops) return null;

  let same = 0;
  for (const op of ops) if (op.type === 'equal') same += ta[op.a].length;
  // 共通部分が少なすぎる行は行全体の変更として扱った方が読みやすい
  if (same / Math.max(aLine.length, bLine.length, 1) < 0.3) return null;

  const aSegs: Seg[] = [];
  const bSegs: Seg[] = [];
  for (const op of ops) {
    if (op.type === 'equal') {
      pushSeg(aSegs, ta[op.a], false);
      pushSeg(bSegs, tb[op.b], false);
    } else if (op.type === 'delete') {
      pushSeg(aSegs, ta[op.a], true);
    } else {
      pushSeg(bSegs, tb[op.b], true);
    }
  }
  return [aSegs, bSegs];
}

function pushSeg(segs: Seg[], text: string, hl: boolean) {
  const last = segs[segs.length - 1];
  if (last && last.hl === hl) last.text += text;
  else segs.push({ text, hl });
}

/** 変更行から context 行以上離れた一致行を折りたたむ */
export function foldRows(rows: Row[], context: number): Item[] {
  const keep = new Array<boolean>(rows.length).fill(false);
  rows.forEach((row, i) => {
    if (row.kind !== 'change') return;
    for (let j = Math.max(0, i - context); j <= Math.min(rows.length - 1, i + context); j++) keep[j] = true;
  });
  const items: Item[] = [];
  let hidden = 0;
  rows.forEach((row, i) => {
    if (keep[i]) {
      if (hidden) items.push({ kind: 'fold', count: hidden });
      hidden = 0;
      items.push(row);
    } else {
      hidden++;
    }
  });
  if (hidden) items.push({ kind: 'fold', count: hidden });
  return items;
}

/** 左右表示用の行リストを、統合（unified）表示用の行リストに変換する */
export function toUnified(items: Item[]): UnifiedLine[] {
  const out: UnifiedLine[] = [];
  let dels: Side[] = [];
  let ins: Side[] = [];
  const flush = () => {
    for (const s of dels) out.push({ kind: 'del', aNo: s.no, bNo: null, segs: s.segs });
    for (const s of ins) out.push({ kind: 'ins', aNo: null, bNo: s.no, segs: s.segs });
    dels = [];
    ins = [];
  };
  for (const item of items) {
    if (item.kind === 'change') {
      if (item.a) dels.push(item.a);
      if (item.b) ins.push(item.b);
      continue;
    }
    flush();
    if (item.kind === 'fold') out.push(item);
    else out.push({ kind: 'equal', aNo: item.a!.no, bNo: item.b!.no, segs: item.b!.segs });
  }
  flush();
  return out;
}

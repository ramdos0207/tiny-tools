// Gemma 4 のトークナイザー（SentencePiece 由来の BPE）でトークン数を数える。
// データは scripts/build-gemma-tokenizer.mjs で tokenizer.json から作った data/gemma4.bin（Apache License 2.0）。
// Hugging Face の tokenizers と同じ手順で数える:
//   1. 追加トークンがあれば、左から最長一致で切り出す（それぞれ 1 トークン。Gemma 4 には普通の文章に出てくるものはない）
//   2. 残りの部分は、半角スペースを ▁ に置き換えてから BPE。語彙にない文字は UTF-8 の 1 バイトにつき 1 トークン
// BPE は、隣り合う2つのうちマージの優先順位がいちばん高いもの（同じなら左）から順にくっつけていく。

const SHIFT = 2 ** 32;

export class GemmaTokenizer {
  /** コードポイント → ID（1文字のトークン） */
  private chars = new Map<number, number>();
  /** マージの表（オープンアドレス法）。左の ID・右の ID → 優先順位 */
  private keysA: Int32Array;
  private keysB: Int32Array;
  private ranks: Int32Array;
  private mask: number;
  /** 優先順位 → マージしてできるトークンの ID */
  private results: Int32Array;
  private added: RegExp | null;

  constructor(buf: ArrayBuffer) {
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);
    if (new TextDecoder().decode(bytes.subarray(0, 4)) !== 'GTK1') throw new Error('gemma4.bin の形式が違う');
    let p = 4;
    const u32 = () => {
      const n = view.getUint32(p, true);
      p += 4;
      return n;
    };
    const varint = () => {
      let n = 0;
      let mul = 1;
      for (;;) {
        const b = bytes[p++];
        n += (b & 0x7f) * mul;
        if (b < 0x80) return n;
        mul *= 128;
      }
    };

    const headerLen = u32();
    const header = JSON.parse(new TextDecoder().decode(bytes.subarray(p, p + headerLen))) as { added: string[] };
    p += headerLen;
    const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // 長いものを先に並べると、同じ位置から始まるもののうち最長のものに一致する
    const added = [...header.added].sort((a, b) => b.length - a.length).map(escape);
    this.added = added.length ? new RegExp(added.join('|'), 'gu') : null;

    const nChars = u32();
    let cp = 0;
    for (let i = 0; i < nChars; i++) {
      cp += varint();
      this.chars.set(cp, varint());
    }

    const nMerges = u32();
    let size = 1;
    while (size < nMerges * 2) size *= 2;
    this.mask = size - 1;
    this.keysA = new Int32Array(size).fill(-1);
    this.keysB = new Int32Array(size);
    this.ranks = new Int32Array(size);
    this.results = new Int32Array(nMerges);
    let id = 0;
    for (let rank = 0; rank < nMerges; rank++) {
      const a = bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16);
      const b = bytes[p + 3] | (bytes[p + 4] << 8) | (bytes[p + 5] << 16);
      p += 6;
      const z = varint();
      id += z % 2 ? -(z + 1) / 2 : z / 2;
      this.results[rank] = id;
      // 同じ組が2回出てきたら、後のほうで上書きする（Hugging Face の tokenizers と同じ）
      let h = this.hash(a, b);
      while (this.keysA[h] !== -1 && !(this.keysA[h] === a && this.keysB[h] === b)) h = (h + 1) & this.mask;
      this.keysA[h] = a;
      this.keysB[h] = b;
      this.ranks[h] = rank;
    }
  }

  private hash(a: number, b: number): number {
    return (Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77)) & this.mask;
  }

  /** a と b をマージするときの優先順位。マージできなければ -1 */
  private rank(a: number, b: number): number {
    if (a < 0 || b < 0) return -1;
    let h = this.hash(a, b);
    for (;;) {
      const k = this.keysA[h];
      if (k === -1) return -1;
      if (k === a && this.keysB[h] === b) return this.ranks[h];
      h = (h + 1) & this.mask;
    }
  }

  count(text: string): number {
    if (!this.added) return this.runBpe(text).count;
    let n = 0;
    let last = 0;
    for (const m of text.matchAll(this.added)) {
      n += this.runBpe(text.slice(last, m.index)).count + 1;
      last = m.index + m[0].length;
    }
    return n + this.runBpe(text.slice(last)).count;
  }

  /** トークン境界（UTF-16 の範囲）と合計トークン数を返す */
  tokenizeSpans(text: string): { spans: { start: number; end: number }[]; total: number } {
    if (!text) return { spans: [], total: 0 };
    const spans: { start: number; end: number }[] = [];
    let total = 0;
    const pushBpe = (segment: string, baseOffset: number) => {
      if (!segment) return;
      const res = this.runBpe(segment);
      total += res.count;
      let i = 0;
      while (i >= 0 && i < res.len) {
        const endIdx = res.next[i] >= 0 ? res.next[i] : res.len;
        spans.push({ start: baseOffset + res.offsets[i], end: baseOffset + res.offsets[endIdx] });
        i = res.next[i];
      }
    };
    if (!this.added) {
      pushBpe(text, 0);
      return { spans, total };
    }
    let last = 0;
    for (const m of text.matchAll(this.added)) {
      pushBpe(text.slice(last, m.index), last);
      spans.push({ start: m.index, end: m.index + m[0].length });
      total++;
      last = m.index + m[0].length;
    }
    pushBpe(text.slice(last), last);
    return { spans, total };
  }

  /** 追加トークンを含まない部分を BPE で分割する */
  private runBpe(segment: string): { count: number; len: number; next: Int32Array; offsets: Int32Array } {
    if (!segment) return { count: 0, len: 0, next: new Int32Array(0), offsets: new Int32Array(0) };
    const s = segment.replaceAll(' ', '▁');
    // 各記号の ID と元の UTF-16 オフセット。語彙にない文字は UTF-8 のバイトに分かれ、どれともマージしないので -1 にしておく
    const ids: number[] = [];
    const offsetList: number[] = [];
    let byteTokens = 0;
    let utf16Pos = 0;
    for (const ch of s) {
      offsetList.push(utf16Pos);
      utf16Pos += ch.length;
      const cp = ch.codePointAt(0)!;
      const id = this.chars.get(cp);
      if (id === undefined) {
        ids.push(-1);
        byteTokens += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      } else ids.push(id);
    }
    offsetList.push(utf16Pos);
    const len = ids.length;
    const offsets = Int32Array.from(offsetList);
    let symbols = 0;
    for (const id of ids) if (id >= 0) symbols++;

    const prev = new Int32Array(len);
    const next = new Int32Array(len);
    const alive = new Uint8Array(len).fill(1);
    for (let i = 0; i < len; i++) {
      prev[i] = i - 1;
      next[i] = i + 1 < len ? i + 1 : -1;
    }

    // 優先順位の高い（数の小さい）順、同じなら左から取り出す最小ヒープ。値は 優先順位 × 2^32 + 位置
    const heap: number[] = [];
    const push = (v: number) => {
      let i = heap.length;
      heap.push(v);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heap[parent] <= v) break;
        heap[i] = heap[parent];
        i = parent;
      }
      heap[i] = v;
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          if (l >= heap.length) break;
          const c = l + 1 < heap.length && heap[l + 1] < heap[l] ? l + 1 : l;
          if (heap[c] >= last) break;
          heap[i] = heap[c];
          i = c;
        }
        heap[i] = last;
      }
      return top;
    };

    for (let i = 0; i + 1 < len; i++) {
      const r = this.rank(ids[i], ids[i + 1]);
      if (r >= 0) push(r * SHIFT + i);
    }
    while (heap.length) {
      const v = pop();
      const r = Math.floor(v / SHIFT);
      const pos = v - r * SHIFT;
      if (!alive[pos]) continue;
      const right = next[pos];
      if (right < 0) continue;
      // 取り出したものが古い（その後のマージで組が変わった）ときは飛ばす。
      // Hugging Face の tokenizers と同じく、できるトークンが同じなら古いものでもマージする
      const cur = this.rank(ids[pos], ids[right]);
      if (cur < 0 || this.results[cur] !== this.results[r]) continue;

      ids[pos] = this.results[r];
      alive[right] = 0;
      next[pos] = next[right];
      if (next[right] >= 0) prev[next[right]] = pos;
      symbols--;

      if (prev[pos] >= 0) {
        const rp = this.rank(ids[prev[pos]], ids[pos]);
        if (rp >= 0) push(rp * SHIFT + prev[pos]);
      }
      if (next[pos] >= 0) {
        const rn = this.rank(ids[pos], ids[next[pos]]);
        if (rn >= 0) push(rn * SHIFT + pos);
      }
    }
    return { count: symbols + byteTokens, len, next, offsets };
  }
}

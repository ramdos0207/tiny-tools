// Shift_JIS（Windows-31J / CP932）への変換表。
// 表を同梱する代わりに、ブラウザの TextDecoder('shift_jis') で2バイト文字を全部デコードして逆引き表を作る。
// 同じ文字が複数の位置にあるとき（NEC/IBM 拡張の重複）は WHATWG Encoding Standard のエンコーダと同じ位置を選ぶ。

let table: Map<number, number> | null | undefined;

function build(): Map<number, number> | null {
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder('shift_jis');
  } catch {
    return null;
  }
  const pairs: number[] = [];
  const bytes: number[] = [];
  for (let lead = 0x81; lead <= 0xfc; lead++) {
    if (lead >= 0xa0 && lead < 0xe0) continue;
    for (let trail = 0x40; trail <= 0xfc; trail++) {
      if (trail === 0x7f) continue;
      pairs.push((lead << 8) | trail);
      bytes.push(lead, trail, 0x0a); // 改行で区切って、不正な組み合わせがあってもずれないようにする
    }
  }
  const parts = decoder.decode(new Uint8Array(bytes)).split('\n');
  const map = new Map<number, number>();
  const deferred: [number, number][] = [];
  pairs.forEach((code, i) => {
    const s = parts[i];
    if (!s || s.includes('�')) return;
    const cp = s.codePointAt(0)!;
    const lead = code >> 8;
    const trail = code & 0xff;
    const pointer = (lead - (lead < 0xa0 ? 0x81 : 0xc1)) * 188 + trail - (trail < 0x7f ? 0x40 : 0x41);
    // NEC 選定 IBM 拡張（0xED, 0xEE 区）は、同じ字が IBM 拡張にあるのでそちらを優先する
    if (pointer >= 8272 && pointer <= 8835) deferred.push([cp, code]);
    else if (!map.has(cp)) map.set(cp, code);
  });
  for (const [cp, code] of deferred) if (!map.has(cp)) map.set(cp, code);
  return map;
}

/** Shift_JIS が使えない環境なら false */
export function sjisAvailable(): boolean {
  if (table === undefined) table = build();
  return table !== null;
}

/** コードポイントを Shift_JIS のバイト列にする。変換できなければ null */
export function encodeSjis(cp: number): number[] | null {
  if (cp <= 0x80) return [cp];
  if (cp === 0xa5) return [0x5c];
  if (cp === 0x203e) return [0x7e];
  if (cp >= 0xff61 && cp <= 0xff9f) return [cp - 0xff61 + 0xa1];
  if (cp === 0x2212) cp = 0xff0d;
  if (table === undefined) table = build();
  const code = table?.get(cp);
  return code === undefined ? null : [code >> 8, code & 0xff];
}

export interface SjisCount {
  bytes: number;
  /** 変換できない文字の数（1バイトの「?」に置き換わる前提で bytes に含める） */
  unencodable: number;
}

export function countSjis(text: string): SjisCount | null {
  if (!sjisAvailable()) return null;
  let bytes = 0;
  let unencodable = 0;
  for (const ch of text) {
    const b = encodeSjis(ch.codePointAt(0)!);
    if (b) bytes += b.length;
    else {
      bytes += 1;
      unencodable++;
    }
  }
  return { bytes, unencodable };
}

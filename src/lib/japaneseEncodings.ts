// 日本語のレガシーエンコーディング（Shift_JIS・EUC-JP・ISO-2022-JP）でのバイト数。
//
// 変換表は同梱せず、ブラウザの TextDecoder('shift_jis') で2バイト文字を全部デコードして逆引き表を作る。
// どの文字をどのバイト列にするかは WHATWG Encoding Standard のエンコーダに合わせている。
// - Shift_JIS: 「index Shift_JIS pointer」（NEC 選定 IBM 拡張の位置は避け、IBM 拡張の位置を使う）
// - EUC-JP / ISO-2022-JP: 「index pointer」（JIS X 0208 の表で最初に現れる位置）。外字（私用領域）は変換できない

let tables: { sjis: Map<number, number>; jis0208: Map<number, number> } | null | undefined;

function build(): typeof tables {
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
  const sjis = new Map<number, number>();
  const jis0208 = new Map<number, number>();
  const deferred: [number, number][] = [];
  pairs.forEach((code, i) => {
    const s = parts[i];
    if (!s || s.includes('�')) return;
    const cp = s.codePointAt(0)!;
    const lead = code >> 8;
    const trail = code & 0xff;
    const pointer = (lead - (lead < 0xa0 ? 0x81 : 0xc1)) * 188 + trail - (trail < 0x7f ? 0x40 : 0x41);
    // 外字（8836〜10715）は JIS X 0208 の表にはない（Shift_JIS のデコーダが私用領域に割り当てているだけ）
    const isEudc = pointer >= 8836 && pointer <= 10715;
    if (!isEudc && !jis0208.has(cp)) jis0208.set(cp, pointer);
    // NEC 選定 IBM 拡張（0xED, 0xEE 区）は、同じ字が IBM 拡張にあるのでそちらを優先する
    if (pointer >= 8272 && pointer <= 8835) deferred.push([cp, code]);
    else if (!sjis.has(cp)) sjis.set(cp, code);
  });
  for (const [cp, code] of deferred) if (!sjis.has(cp)) sjis.set(cp, code);
  return { sjis, jis0208 };
}

function getTables() {
  if (tables === undefined) tables = build();
  return tables;
}

/** Shift_JIS などを調べられない環境なら false */
export function sjisAvailable(): boolean {
  return getTables() != null;
}

const isHalfKana = (cp: number) => cp >= 0xff61 && cp <= 0xff9f;

/** コードポイントを Shift_JIS のバイト列にする。変換できなければ null */
export function encodeSjis(cp: number): number[] | null {
  if (cp <= 0x80) return [cp];
  if (cp === 0xa5) return [0x5c];
  if (cp === 0x203e) return [0x7e];
  if (isHalfKana(cp)) return [cp - 0xff61 + 0xa1];
  if (cp === 0x2212) cp = 0xff0d;
  const code = getTables()?.sjis.get(cp);
  return code === undefined ? null : [code >> 8, code & 0xff];
}

/** JIS X 0208 の表での位置（EUC-JP・ISO-2022-JP 用） */
function jis0208Pointer(cp: number): number | undefined {
  if (cp === 0x2212) cp = 0xff0d;
  return getTables()?.jis0208.get(cp);
}

export interface EncodedCount {
  bytes: number;
  /** 変換できない文字の数（1バイトの「?」に置き換わる前提で bytes に含める） */
  unencodable: number;
}

export function countSjis(text: string): EncodedCount | null {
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

export function countEucJp(text: string): EncodedCount | null {
  if (!sjisAvailable()) return null;
  let bytes = 0;
  let unencodable = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80 || cp === 0xa5 || cp === 0x203e) bytes += 1;
    else if (isHalfKana(cp)) bytes += 2; // 0x8E + 1バイト
    else if (jis0208Pointer(cp) !== undefined) bytes += 2;
    else {
      bytes += 1;
      unencodable++;
    }
  }
  return { bytes, unencodable };
}

const ESC_LENGTH = 3; // ESC ( B / ESC ( J / ESC $ B

/**
 * ISO-2022-JP（いわゆる JIS コード）。文字集合を切り替えるたびにエスケープシーケンス（3バイト）が入る。
 * 末尾では ASCII に戻す。半角カナは全角カナに変換される（WHATWG のエンコーダと同じ）。
 */
export function countIso2022Jp(text: string): EncodedCount | null {
  if (!sjisAvailable()) return null;
  type State = 'ascii' | 'roman' | 'jis0208';
  // to() の中で書き換えるので、初期値で型が絞り込まれないように as で広げておく
  let state = 'ascii' as State;
  let bytes = 0;
  let unencodable = 0;
  const to = (next: State) => {
    if (state !== next) {
      bytes += ESC_LENGTH;
      state = next;
    }
  };
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) {
      // JIS-Roman のままでも書ける ASCII は書く。\ と ~ は JIS-Roman では ¥ と ‾ になるので ASCII に戻す
      if (state !== 'roman' || cp === 0x5c || cp === 0x7e) to('ascii');
      bytes += 1;
    } else if (cp === 0xa5 || cp === 0x203e) {
      to('roman');
      bytes += 1;
    } else if (isHalfKana(cp) || jis0208Pointer(cp) !== undefined) {
      to('jis0208');
      bytes += 2;
    } else {
      if (state === 'jis0208') to('ascii'); // 「?」に置き換わる
      bytes += 1;
      unencodable++;
    }
  }
  to('ascii');
  return { bytes, unencodable };
}

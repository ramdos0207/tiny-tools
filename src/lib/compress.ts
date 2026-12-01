// 圧縮したときのサイズ。圧縮はブラウザの CompressionStream で行う。gzip はどのブラウザでも使える。brotli・zstd は使えるブラウザでだけ数える。

import { normalizeNewlines } from './count';

export interface CompressedSize {
  format: string;
  bytes: number;
}

export interface CompressStats {
  /** UTF-8 のバイト数（改行は LF） */
  original: number;
  /** 使える形式だけ */
  compressed: CompressedSize[];
}

const FORMATS = ['gzip', 'brotli', 'zstd'];

async function compressedSize(data: Uint8Array<ArrayBuffer>, format: string): Promise<number | null> {
  let stream: CompressionStream;
  try {
    stream = new CompressionStream(format as CompressionFormat);
  } catch {
    return null; // このブラウザでは使えない形式
  }
  const buf = await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer();
  return buf.byteLength;
}

export async function compressStats(raw: string): Promise<CompressStats> {
  const text = normalizeNewlines(raw);
  const data = new TextEncoder().encode(text);
  const compressed: CompressedSize[] = [];
  // 空でも圧縮する（形式ごとのヘッダーのぶんだけのサイズになる）
  for (const format of FORMATS) {
    const bytes = await compressedSize(data, format);
    if (bytes !== null) compressed.push({ format, bytes });
  }
  return { original: data.length, compressed };
}

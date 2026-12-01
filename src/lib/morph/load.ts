// 辞書（IPADIC、展開すると約 90MB、gzip で約 18MB）を fetch して Tokenizer を作る。最初に使うときに1回だけ読み込む。
// ファイルは kuromoji のパッケージに入っている .dat.gz を、Vite がアセットとしてそのまま出力したもの。

import type Tokenizer from 'kuromoji/src/Tokenizer.js';
import { createTokenizer, type DictName } from './ipadic';
import base from 'kuromoji/dict/base.dat.gz?url';
import check from 'kuromoji/dict/check.dat.gz?url';
import tid from 'kuromoji/dict/tid.dat.gz?url';
import tid_pos from 'kuromoji/dict/tid_pos.dat.gz?url';
import tid_map from 'kuromoji/dict/tid_map.dat.gz?url';
import cc from 'kuromoji/dict/cc.dat.gz?url';
import unk from 'kuromoji/dict/unk.dat.gz?url';
import unk_pos from 'kuromoji/dict/unk_pos.dat.gz?url';
import unk_map from 'kuromoji/dict/unk_map.dat.gz?url';
import unk_char from 'kuromoji/dict/unk_char.dat.gz?url';
import unk_compat from 'kuromoji/dict/unk_compat.dat.gz?url';
import unk_invoke from 'kuromoji/dict/unk_invoke.dat.gz?url';

const URLS: Record<DictName, string> = {
  base, check, tid, tid_pos, tid_map, cc, unk, unk_pos, unk_map, unk_char, unk_compat, unk_invoke,
};

function decodeDataUrl(url: string): ArrayBuffer {
  const comma = url.indexOf(',');
  if (comma < 0) throw new Error('Invalid data URL');
  const meta = url.slice(5, comma);
  const body = url.slice(comma + 1);
  if (meta.endsWith(';base64')) {
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  return new TextEncoder().encode(decodeURIComponent(body)).buffer;
}

export async function fetchGzip(url: string): Promise<ArrayBuffer> {
  // 小さい .dat.gz は Vite が data: URL としてインライン化する。
  // CSP の connect-src 'self' でブロックされないよう、data: URL は fetch せず直接デコードする
  let buf: ArrayBuffer;
  if (url.startsWith('data:')) {
    buf = decodeDataUrl(url);
  } else {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    buf = await res.arrayBuffer();
  }
  // サーバーが .gz に Content-Encoding: gzip を付けて送ってくると、ブラウザが展開したものが届く。
  // gzip のマジックナンバーで始まっているときだけ自分で展開する
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

let tokenizer: Promise<Tokenizer> | undefined;

export function loadTokenizer(): Promise<Tokenizer> {
  tokenizer ??= Promise.all(Object.entries(URLS).map(async ([name, url]) => [name, await fetchGzip(url)] as const))
    .then((entries) => createTokenizer(Object.fromEntries(entries) as Record<DictName, ArrayBuffer>))
    .catch((e) => {
      // 次に使うときに読み込み直す
      tokenizer = undefined;
      throw e;
    });
  return tokenizer;
}

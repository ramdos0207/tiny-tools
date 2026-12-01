// Gemma 4 のトークナイザー（Hugging Face 形式の tokenizer.json）を、ブラウザで数えるための
// 小さいバイナリ（src/lib/tokens/data/gemma4.bin）に変換する。
//
//   node scripts/build-gemma-tokenizer.mjs path/to/tokenizer.json
//
// tokenizer.json は Hugging Face の google/gemma-4-*（どのサイズも同じ）から取ってくる。
// Gemma 4 は Apache License 2.0。生成物はリポジトリに含め、ライセンスは src/lib/tokens/data/LICENSE-gemma4.txt に置く。
// （Gemma 3 以前は Gemma 独自の利用規約なので使わない）。読み込み側は src/lib/tokens/gemma.ts。
//
// 形式（リトルエンディアン）
//   "GTK1"
//   u32 ヘッダーの長さ, ヘッダー（JSON）: { added: string[] }  …BPE の前に切り出す追加トークン
//   u32 1文字のトークンの数, [varint コードポイントの差分, varint ID] × 数
//   u32 マージの数, [u24 左の ID, u24 右の ID, varint（zigzag）結果の ID の差分] × 数（優先順）

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/build-gemma-tokenizer.mjs path/to/tokenizer.json');
  process.exit(1);
}
const OUT = new URL('../src/lib/tokens/data/', import.meta.url);

const tok = JSON.parse(readFileSync(src, 'utf8'));
const model = tok.model;
if (model.type !== 'BPE' || !model.byte_fallback) throw new Error('byte fallback つきの BPE ではない');
if (JSON.stringify(tok.normalizer) !== JSON.stringify({ type: 'Replace', pattern: { String: ' ' }, content: '▁' })) {
  throw new Error(`想定していない normalizer: ${JSON.stringify(tok.normalizer)}`);
}
const vocab = model.vocab;
for (let b = 0; b < 256; b++) {
  const name = `<0x${b.toString(16).toUpperCase().padStart(2, '0')}>`;
  if (!(name in vocab)) throw new Error(`バイトのトークン ${name} がない`);
}

// 普通の文章に出てくる追加トークン（改行・タブの連続、HTML のタグなど）。<unused…> と特殊トークンは除く
const added = tok.added_tokens
  .filter((t) => !t.special && !/^<unused\d+>$/.test(t.content))
  .map((t) => {
    if (t.normalized || t.lstrip || t.rstrip || t.single_word) throw new Error(`想定していない追加トークン: ${JSON.stringify(t)}`);
    return t.content;
  });

const bytes = [];
const u32 = (n) => bytes.push(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff);
const u24 = (n) => bytes.push(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff);
const varint = (n) => {
  while (n >= 0x80) {
    bytes.push((n & 0x7f) | 0x80);
    n = Math.floor(n / 128);
  }
  bytes.push(n);
};

bytes.push(...Buffer.from('GTK1'));
const header = Buffer.from(JSON.stringify({ added }));
u32(header.length);
bytes.push(...header);

const chars = Object.entries(vocab)
  .filter(([k]) => [...k].length === 1)
  .map(([k, id]) => [k.codePointAt(0), id])
  .sort((a, b) => a[0] - b[0]);
u32(chars.length);
let prevCp = 0;
for (const [cp, id] of chars) {
  varint(cp - prevCp);
  varint(id);
  prevCp = cp;
}

const merges = model.merges.map((m) => (Array.isArray(m) ? m : m.split(' ')));
u32(merges.length);
let prevId = 0;
for (const [l, r] of merges) {
  const [a, b, c] = [vocab[l], vocab[r], vocab[l + r]];
  if (a === undefined || b === undefined || c === undefined) throw new Error(`マージの片方か結果が語彙にない: ${l} ${r}`);
  // 読み込み側は、バイトのトークンをマージしない区切りとして扱う
  if (/^<0x[0-9A-F]{2}>$/.test(l) || /^<0x[0-9A-F]{2}>$/.test(r)) throw new Error(`バイトのトークンを含むマージ: ${l} ${r}`);
  if (a >= 1 << 24 || b >= 1 << 24) throw new Error('ID が 24 ビットに収まらない');
  u24(a);
  u24(b);
  const d = c - prevId;
  varint(d >= 0 ? d * 2 : -d * 2 - 1);
  prevId = c;
}

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('gemma4.bin', OUT), Buffer.from(bytes));
console.log(`gemma4.bin: ${bytes.length.toLocaleString()} bytes（1文字 ${chars.length}、マージ ${merges.length}、追加 ${added.length}）`);

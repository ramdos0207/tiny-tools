// JIS X 0213（第1〜第4水準）と JIS X 0212（補助漢字）の表を取ってきて、
// 文字 → 面区点 を引けるようにした JSON を src/lib/unicode/data/jis.json に書き出す。
//
//   node scripts/build-jis-data.mjs
//
// - JIS X 0213:2004: Project X0213 の対応表（jisx0213-2004-std.txt）
// - JIS X 0212: WHATWG Encoding Standard の index-jis0212.txt（EUC-JP の 0x8F で始まる3バイト文字）
//
// 出力: { x0213: { "面-区": [94 マス], ... }, x0212: { "区": [94 マス], ... } }
// マスは "" （空き）か文字列、または同じマスに対応する複数の文字列の配列（全角形・CP932 の対応も引けるように）。

import { writeFileSync } from 'node:fs';

const X0213_URL = 'https://x0213.org/codetable/jisx0213-2004-std.txt';
const X0212_URL = 'https://encoding.spec.whatwg.org/index-jis0212.txt';
const OUT = new URL('../src/lib/unicode/data/jis.json', import.meta.url);

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

const [x0213Text, x0212Text] = await Promise.all([get(X0213_URL), get(X0212_URL)]);

/** rows[key][cell - 1] に文字を足す */
function put(rows, key, cell, chars) {
  rows[key] ??= Array(94).fill('');
  const cur = rows[key][cell - 1];
  const list = [...(Array.isArray(cur) ? cur : cur ? [cur] : []), ...chars].filter((c, i, a) => a.indexOf(c) === i);
  rows[key][cell - 1] = list.length === 1 ? list[0] : list;
}

const fromUcs = (s) => String.fromCodePoint(...s.split('+').map((h) => parseInt(h, 16)));

// 3-XXXX = 第1面、4-XXXX = 第2面（どちらも GL 表現。区 = 上位バイト - 0x20）
const x0213 = {};
for (const line of x0213Text.split('\n')) {
  const m = line.match(/^([34])-([0-9A-F]{2})([0-9A-F]{2})\tU\+([0-9A-F+]+)\t.*$/);
  if (!m) continue;
  const plane = m[1] === '3' ? 1 : 2;
  const row = parseInt(m[2], 16) - 0x20;
  const cell = parseInt(m[3], 16) - 0x20;
  const chars = [fromUcs(m[4].replace(/\+$/, ''))];
  // 「Fullwidth: U+FF0C」「Windows: U+FFE3」なども同じマスとして引けるようにする
  for (const alt of line.matchAll(/(?:Fullwidth|Windows): U\+([0-9A-F]+)/g)) chars.push(fromUcs(alt[1]));
  put(x0213, `${plane}-${row}`, cell, chars);
}

// index-jis0212 の pointer = (区 - 1) * 94 + (点 - 1)
const x0212 = {};
for (const line of x0212Text.split('\n')) {
  const m = line.match(/^\s*(\d+)\t0x([0-9A-F]+)/);
  if (!m) continue;
  const pointer = Number(m[1]);
  put(x0212, String(Math.floor(pointer / 94) + 1), (pointer % 94) + 1, [String.fromCodePoint(parseInt(m[2], 16))]);
}

writeFileSync(OUT, JSON.stringify({ x0213, x0212 }) + '\n');
const count = (rows) => Object.values(rows).flat().filter(Boolean).length;
console.log(`JIS X 0213: ${count(x0213)} マス / JIS X 0212: ${count(x0212)} マス → ${OUT.pathname}`);

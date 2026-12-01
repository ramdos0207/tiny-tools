// Unicode の文字データ（UCD）と IVD を unicode.org から取ってきて、
// ブラウザで読み込みやすい形にして src/lib/unicode/data/ に書き出す。
//
//   node scripts/build-unicode-data.mjs
//
// UCD_URL / IVD_URL を変えれば別のバージョンでも作れる。生成物はリポジトリに含める。

import { mkdirSync, writeFileSync } from 'node:fs';

const UCD_URL = 'https://www.unicode.org/Public/18.0.0/ucd/';
const IVD_URL = 'https://www.unicode.org/ivd/data/2026-08-03/';
const OUT = new URL('../src/lib/unicode/data/', import.meta.url);

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

/** "#" 以降を落とした空でない行を ";" で分けて返す */
function rows(text) {
  return text
    .split('\n')
    .map((l) => l.replace(/#.*/, '').trim())
    .filter(Boolean)
    .map((l) => l.split(';').map((f) => f.trim()));
}

function range(field) {
  const [a, b = a] = field.split('..');
  return [parseInt(a, 16), parseInt(b, 16)];
}

/** 範囲を [開始, 終了, 値] の平らな配列にする（隣り合う同じ値はまとめる） */
function packRanges(list) {
  list.sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [s, e, v] of list) {
    const n = out.length;
    if (n && out[n - 1] === v && out[n - 2] === s - 1) out[n - 2] = e;
    else out.push(s, e, v);
  }
  return out;
}

const [unicodeData, blocks, scripts, eaw, age, aliases, ivd] = await Promise.all([
  get(UCD_URL + 'UnicodeData.txt'),
  get(UCD_URL + 'Blocks.txt'),
  get(UCD_URL + 'Scripts.txt'),
  get(UCD_URL + 'EastAsianWidth.txt'),
  get(UCD_URL + 'DerivedAge.txt'),
  get(UCD_URL + 'NameAliases.txt'),
  get(IVD_URL + 'IVD_Sequences.txt'),
]);

// ---------- UnicodeData.txt ----------
// 1行1文字: コード;名前;一般カテゴリ;結合クラス;双方向クラス;分解;数値;大文字;小文字;タイトルケース
// 名前が規則で決まる範囲（CJK 統合漢字など）は ranges にまとめる
const lines = [];
const nameRanges = [];
let first = null;
for (const f of rows(unicodeData)) {
  const [cp, name, gc, ccc, bidi, decomp, , , numeric, , , , upper, lower, title] = f;
  const m = name.match(/^<(.+), (First|Last)>$/);
  if (m) {
    if (m[2] === 'First') first = parseInt(cp, 16);
    else {
      const label = m[1];
      let prefix = '';
      if (label.startsWith('CJK Ideograph')) prefix = 'CJK UNIFIED IDEOGRAPH-';
      else if (label === 'Hangul Syllable') prefix = 'HANGUL SYLLABLE ';
      else if (!/Surrogate|Private Use/.test(label)) prefix = label.replace(/ (Extension \w+|Supplement)$/, '').toUpperCase() + '-';
      nameRanges.push([first, parseInt(cp, 16), prefix, `<${label}>`, gc, bidi]);
    }
    continue;
  }
  const fields = [cp, name, gc, ccc === '0' ? '' : ccc, bidi, decomp, numeric, upper, lower, title === upper ? '' : title];
  while (fields.at(-1) === '') fields.pop();
  lines.push(fields.join(';'));
}

// ---------- その他のプロパティ ----------
const blockList = rows(blocks).map(([r, name]) => [...range(r), name]);

const scriptNames = [];
const scriptRanges = rows(scripts).map(([r, name]) => {
  let i = scriptNames.indexOf(name);
  if (i < 0) i = scriptNames.push(name) - 1;
  return [...range(r), i];
});

const EAW = ['N', 'A', 'H', 'W', 'F', 'Na'];
const eawRanges = rows(eaw).map(([r, v]) => [...range(r), EAW.indexOf(v)]);

const versions = [];
const ageRanges = rows(age).map(([r, v]) => {
  let i = versions.indexOf(v);
  if (i < 0) i = versions.push(v) - 1;
  return [...range(r), i];
});

const aliasMap = {};
for (const [cp, alias, type] of rows(aliases)) (aliasMap[parseInt(cp, 16)] ??= []).push([alias, type]);

const props = {
  version: UCD_URL.match(/\/(\d+\.\d+\.\d+)\//)[1],
  nameRanges,
  blocks: blockList,
  scripts: scriptNames,
  scriptRanges: packRanges(scriptRanges),
  eaw: EAW,
  eawRanges: packRanges(eawRanges),
  versions,
  ageRanges: packRanges(ageRanges),
  aliases: aliasMap,
};

// ---------- IVD ----------
// 1行1親字: 親字のコード|VS17 の登録|VS18 の登録|...（登録は「コレクション:ID」を "," で区切る）
const COLLECTIONS = { 'Adobe-Japan1': 'A', 'Hanyo-Denshi': 'H', Moji_Joho: 'M', MSARG: 'S', KRName: 'K', CAAPH: 'C' };
const ivdMap = new Map();
for (const [seq, collection, id] of rows(ivd)) {
  const [base, vs] = seq.split(' ').map((h) => parseInt(h, 16));
  const code = COLLECTIONS[collection];
  if (!code) throw new Error(`unknown IVD collection: ${collection}`);
  if (!ivdMap.has(base)) ivdMap.set(base, []);
  const slots = ivdMap.get(base);
  const i = vs - 0xe0100;
  slots[i] = (slots[i] ? slots[i] + ',' : '') + `${code}:${id}`;
}
const ivdLines = [...ivdMap]
  .sort((a, b) => a[0] - b[0])
  .map(([base, slots]) => [base.toString(16).toUpperCase(), ...Array.from(slots, (s) => s ?? '')].join('|'));

mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('unicodeData.txt', OUT), lines.join('\n') + '\n');
writeFileSync(new URL('props.json', OUT), JSON.stringify(props));
// 用字の名前だけの小さな一覧（文字種の内訳で、正規表現の \p{Script=...} と組み合わせて使う）
writeFileSync(new URL('scriptNames.json', OUT), JSON.stringify(scriptNames) + '\n');
writeFileSync(new URL('ivd.txt', OUT), `# IVD ${IVD_URL.match(/(\d{4}-\d{2}-\d{2})/)[1]}\n` + ivdLines.join('\n') + '\n');
console.log(`UnicodeData: ${lines.length} 行, IVD: ${ivdLines.length} 字`);

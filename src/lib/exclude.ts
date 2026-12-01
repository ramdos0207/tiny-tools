// 「数えないもの」の指定に従って、テキストのどこを数えないかを探す。
//
// 元のテキストは書き換えず、「[start, end) をこの文字列として数える（空文字なら数えない）」という
// 編集の一覧を返す。表示欄で数えない部分に印を付けたり、選択範囲だけに当てはめたりするため。
//
// - Markdown: 見出し・引用・リストの記号、強調、リンク（文字は残す）、画像、コードの囲み、表の区切りなど
// - HTML: タグ・コメント・script/style の中身。文字参照（&amp; など）は元の1文字として数える
// - URL: http(s):// で始まるもの（twitter-text で見つける）
// - 青空文庫形式: ｜漢字《かんじ》のルビ（｜は省略可）、［＃…］の注記。《《傍点》》は中身を残す
// - pixiv 形式: [[rb:漢字 > かんじ]] のルビ、[newpage]・[chapter:…]・[[jumpuri:… > …]] などのタグ
// - 前後の空白: テキスト全体の先頭と末尾の空白・改行（ほかの指定で数えない部分は飛ばして探す）

import twitterText from 'twitter-text';

export interface ExcludeOptions {
  markdown: boolean;
  html: boolean;
  url: boolean;
  aozora: boolean;
  pixiv: boolean;
  trim: boolean;
}

export const NO_EXCLUDE: ExcludeOptions = {
  markdown: false,
  html: false,
  url: false,
  aozora: false,
  pixiv: false,
  trim: false,
};

/** 元のテキストの [start, end) を text として数える（text が空文字なら数えない） */
export interface Edit {
  start: number;
  end: number;
  text: string;
}

export function findExclusions(text: string, opts: ExcludeOptions): Edit[] {
  const edits: Edit[] = [];
  if (opts.markdown) markdown(text, edits);
  if (opts.html) html(text, edits);
  if (opts.url) urls(text, edits);
  if (opts.aozora) aozora(text, edits);
  if (opts.pixiv) pixiv(text, edits);
  const merged = merge(edits);
  return opts.trim ? merge([...merged, ...trimEdits(text, merged)]) : merged;
}

/** 編集を当てはめた「数える文字列」を作る。from / to を渡すとその範囲（選択範囲）だけを作る */
export function applyExclusions(text: string, edits: Edit[], from = 0, to = text.length): string {
  let out = '';
  let pos = from;
  for (const e of edits) {
    if (e.end <= from) continue;
    if (e.start >= to) break;
    const s = Math.max(e.start, from);
    const end = Math.min(e.end, to);
    out += text.slice(pos, s);
    // 置き換え（文字参照など）は、範囲を丸ごと含むときだけ数える
    if (e.text && s === e.start && end === e.end) out += e.text;
    pos = end;
  }
  return out + text.slice(pos, to);
}

/** 書記素ごとの印。0: 数える、1: 数えない、2: 別の文字として数える */
export function markGraphemes(gs: { start: number }[], edits: Edit[]): Uint8Array {
  const marks = new Uint8Array(gs.length);
  let j = 0;
  for (let i = 0; i < gs.length; i++) {
    const at = gs[i].start;
    while (j < edits.length && edits[j].end <= at) j++;
    if (j < edits.length && edits[j].start <= at) marks[i] = edits[j].text ? 2 : 1;
  }
  return marks;
}

// ---------- 共通 ----------

/** 並べ替えて、重なる編集をまとめる。重なったら数えない範囲を広げる（置き換えは捨てる） */
function merge(edits: Edit[]): Edit[] {
  const sorted = edits
    .filter((e) => e.end > e.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Edit[] = [];
  for (const e of sorted) {
    const last = out[out.length - 1];
    if (last && e.start < last.end) {
      if (e.end > last.end) {
        last.end = e.end;
        last.text = '';
      }
      continue;
    }
    out.push({ ...e });
  }
  return out;
}

/** 範囲を同じ長さの記号で塗りつぶす。後の正規表現が、処理済みの部分やコードの中を拾わないようにする */
const MASK = '\u0001';
function mask(s: string, ranges: [number, number][]): string {
  if (!ranges.length) return s;
  const chars = s.split('');
  for (const [a, b] of ranges) for (let i = a; i < b; i++) chars[i] = MASK;
  return chars.join('');
}

interface Line {
  start: number;
  /** 改行の手前 */
  end: number;
  /** 改行の後ろ（行を丸ごと消すときはここまで消す） */
  next: number;
}

function splitLines(s: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (;;) {
    const nl = s.indexOf('\n', start);
    if (nl === -1) {
      lines.push({ start, end: s.length, next: s.length });
      return lines;
    }
    // CRLF の CR は行の中身に含めない
    lines.push({ start, end: nl > start && s[nl - 1] === '\r' ? nl - 1 : nl, next: nl + 1 });
    start = nl + 1;
  }
}

/** 正規表現に一致したところごとに fn を呼ぶ */
function each(s: string, re: RegExp, fn: (m: RegExpExecArray, start: number, end: number) => void) {
  for (const m of s.matchAll(re)) fn(m as RegExpExecArray, m.index!, m.index! + m[0].length);
}

// ---------- Markdown ----------

function markdown(text: string, out: Edit[]) {
  const removed: [number, number][] = [];
  const rm = (a: number, b: number) => {
    if (b <= a) return;
    out.push({ start: a, end: b, text: '' });
    removed.push([a, b]);
  };
  const protect: [number, number][] = [];
  let s = text;
  const lines = splitLines(s);
  const isCode = new Array<boolean>(lines.length).fill(false);

  // コードブロック: 囲みの行は数えず、中身はそのまま数える（ほかの記法として扱わない）
  let fence: { ch: string; len: number } | null = null;
  lines.forEach((l, i) => {
    const line = s.slice(l.start, l.end);
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (m && m[1][0] === fence.ch && m[1].length >= fence.len && /^\s*$/.test(line.slice(m[0].length))) {
        rm(l.start, l.next);
        fence = null;
      } else {
        isCode[i] = true;
        protect.push([l.start, l.end]);
      }
    } else if (m && (m[1][0] !== '`' || !line.slice(m[0].length).includes('`'))) {
      rm(l.start, l.next);
      fence = { ch: m[1][0], len: m[1].length };
    }
  });
  s = mask(s, [...protect, ...removed]);

  // インラインコード: ` を数えず、中身は守る
  each(s, /(?<!`)(`+)(?!`)([^\n]*?[^`\n]|[^`\n])\1(?!`)/g, (m, a, b) => {
    rm(a, a + m[1].length);
    rm(b - m[1].length, b);
    protect.push([a, b]);
  });
  s = mask(s, [...protect, ...removed]);

  // バックスラッシュによるエスケープ（\* なら * を文字として数える）と、行末の \（改行）
  each(s, /\\([!-/:-@[-`{-~])/g, (_m, a) => {
    rm(a, a + 1);
    protect.push([a, a + 2]);
  });
  each(s, /\\(?=\r?\n)/g, (_m, a) => rm(a, a + 1));
  s = mask(s, [...protect, ...removed]);

  // 表: 区切りの行（| --- | :-: |）があれば、その前の行から空行までを表とみなす
  const isTable = new Array<boolean>(lines.length).fill(false);
  const tableSep = /^ {0,3}\|? *:?-+:? *(\| *:?-+:? *)+\|? *$|^ {0,3}\| *:?-+:? *\|? *$/;
  lines.forEach((l, i) => {
    if (isCode[i] || i === 0 || isCode[i - 1]) return;
    if (!tableSep.test(s.slice(l.start, l.end)) || !s.slice(lines[i - 1].start, lines[i - 1].end).includes('|')) return;
    isTable[i - 1] = true;
    for (let j = i + 1; j < lines.length && !isCode[j]; j++) {
      const t = s.slice(lines[j].start, lines[j].end);
      if (!t.trim() || !t.includes('|')) break;
      isTable[j] = true;
    }
    rm(l.start, l.next);
  });

  // 行の頭の記号など
  lines.forEach((l, i) => {
    if (isCode[i]) return;
    const line = s.slice(l.start, l.end);
    if (!line.trim()) return;
    const prevBlank = i === 0 || !s.slice(lines[i - 1].start, lines[i - 1].end).trim();
    // 区切り線（---・***・___）と、見出しの下線（===）は行ごと
    if (/^ {0,3}([-*_])( *\1){2,} *$/.test(line) || (!prevBlank && /^ {0,3}=+ *$/.test(line))) {
      rm(l.start, l.next);
      return;
    }
    // 参照リンクの定義（[id]: https://…）は行ごと。脚注の定義（[^1]: …）は印だけ
    const foot = /^ {0,3}\[\^[^\]]+\]:[ \t]*/.exec(line);
    if (foot) {
      rm(l.start, l.start + foot[0].length);
      return;
    }
    if (/^ {0,3}\[[^\]]+\]:[ \t]*\S/.test(line)) {
      rm(l.start, l.next);
      return;
    }
    if (isTable[i]) {
      each(line, /[ \t]*\|[ \t]*/g, (_m, a, b) => rm(l.start + a, l.start + b));
      return;
    }
    // 引用（>）→ リスト（- * + 1. 1)）→ チェックボックス → 見出し（#）の順に、行頭の記号を数えない
    let p = 0;
    const take = (re: RegExp) => {
      const m = re.exec(line.slice(p));
      if (m) p += m[0].length;
      return !!m;
    };
    while (take(/^ {0,3}>[ \t]?/));
    if (take(/^[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/)) take(/^\[[ xX]\](?:[ \t]+|$)/);
    if (take(/^ {0,3}#{1,6}(?:[ \t]+|$)/)) {
      const close = /[ \t]+#+[ \t]*$/.exec(line);
      if (close && close.index >= p) rm(l.start + close.index, l.end);
    }
    rm(l.start, l.start + p);
  });
  s = mask(s, [...protect, ...removed]);

  // 脚注の参照（[^1]）
  each(s, /\[\^[^\]\n]+\]/g, (_m, a, b) => rm(a, b));
  s = mask(s, removed);

  // 画像は丸ごと数えない。リンクは文字だけ数える
  const label = String.raw`((?:[^\[\]\n]|\[[^\[\]\n]*\])*)`;
  const dest = String.raw`\(([^()\n]*(?:\([^()\n]*\)[^()\n]*)*)\)`;
  each(s, new RegExp(String.raw`!\[${label}\](?:${dest}|\[[^\[\]\n]*\])`, 'g'), (_m, a, b) => rm(a, b));
  s = mask(s, removed);
  each(s, new RegExp(String.raw`\[${label}\](?:${dest}|\[[^\[\]\n]*\])`, 'g'), (m, a, b) => {
    rm(a, a + 1);
    rm(a + 1 + m[1].length, b);
  });
  // <https://…> の形の自動リンクは < > だけ数えない
  each(s, /<((?:https?|ftp|mailto):[^\s<>]*)>/gi, (_m, a, b) => {
    rm(a, a + 1);
    rm(b - 1, b);
  });
  s = mask(s, removed);

  // 強調・打ち消し線。入れ子に対応するため、変わらなくなるまで繰り返す
  const emphasis = [
    /(?<!\*)(\*{1,3})(?=[^\s*])([^\n]*?[^\s*])\1(?!\*)/g,
    /(?<![\p{L}\p{N}_])(_{1,3})(?=[^\s_])([^\n]*?[^\s_])\1(?![\p{L}\p{N}_])/gu,
    /(?<!~)(~~)(?=[^\s~])([^\n]*?[^\s~])~~(?!~)/g,
  ];
  for (let pass = 0; pass < 3; pass++) {
    const before = removed.length;
    for (const re of emphasis) {
      each(s, re, (m, a, b) => {
        rm(a, a + m[1].length);
        rm(b - m[1].length, b);
      });
      s = mask(s, removed);
    }
    if (removed.length === before) break;
  }
}

// ---------- HTML ----------

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ',
  thinsp: ' ', zwnj: '‌', zwj: '‍', shy: '­', copy: '©', reg: '®', trade: '™',
  hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«',
  raquo: '»', middot: '·', bull: '•', times: '×', divide: '÷', yen: '¥', euro: '€', deg: '°',
  larr: '←', rarr: '→', uarr: '↑', darr: '↓', sect: '§', para: '¶', plusmn: '±',
};

function html(text: string, out: Edit[]) {
  const removed: [number, number][] = [];
  const rm = (a: number, b: number) => {
    out.push({ start: a, end: b, text: '' });
    removed.push([a, b]);
  };
  let s = text;
  each(s, /<!--[\s\S]*?-->/g, (_m, a, b) => rm(a, b));
  s = mask(s, removed);
  each(s, /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, (_m, a, b) => rm(a, b));
  s = mask(s, removed);
  each(s, /<\/?[A-Za-z][A-Za-z0-9-]*(?:\s(?:[^<>"']|"[^"]*"|'[^']*')*)?\/?>|<![A-Za-z][^>]*>/g, (_m, a, b) => rm(a, b));
  s = mask(s, removed);
  each(s, /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/g, (m, a, b) => {
    let ch: string | undefined;
    if (m[3]) ch = NAMED_ENTITIES[m[3]];
    else {
      const cp = m[1] ? Number(m[1]) : parseInt(m[2], 16);
      if (cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)) ch = String.fromCodePoint(cp);
    }
    if (ch) out.push({ start: a, end: b, text: ch });
  });
}

// ---------- URL ----------

function urls(text: string, out: Edit[]) {
  for (const u of twitterText.extractUrlsWithIndices(text, { extractUrlsWithoutProtocol: false })) {
    out.push({ start: u.indices[0], end: u.indices[1], text: '' });
  }
}

// ---------- 青空文庫形式（なろう・カクヨムの ｜漢字《かんじ》 も同じ） ----------

function aozora(text: string, out: Edit[]) {
  const done: [number, number][] = [];
  const rm = (a: number, b: number) => out.push({ start: a, end: b, text: '' });
  let s = text;
  // 注記 ［＃…］
  each(s, /［＃[^］\n]*］/g, (_m, a, b) => {
    rm(a, b);
    done.push([a, b]);
  });
  // 傍点 《《…》》（カクヨム）は中身を数える
  each(s, /《《([^《》\n]+)》》/g, (_m, a, b) => {
    rm(a, a + 2);
    rm(b - 2, b);
    done.push([a, b]);
  });
  s = mask(s, done);
  // ルビ ｜親文字《よみ》
  each(s, /[｜|]([^｜|《》\n]+)《[^《》\n]*》/g, (m, a, b) => {
    rm(a, a + 1);
    rm(a + 1 + m[1].length, b);
    done.push([a, b]);
  });
  s = mask(s, done);
  // ルビ 親文字《よみ》（｜を省略したもの）
  each(s, /《[^《》\n]*》/g, (_m, a, b) => rm(a, b));
}

// ---------- pixiv 形式 ----------

function pixiv(text: string, out: Edit[]) {
  const lines = splitLines(text);
  const rm = (a: number, b: number) => out.push({ start: a, end: b, text: '' });
  // [[rb:親文字 > よみ]]・[[jumpuri:文字 > URL]] は親文字・文字だけ数える
  each(text, /\[\[(?:rb|jumpuri):([ \t]*)([^>\]\n]*?)[ \t]*>[^\]\n]*\]\]/g, (m, a, b) => {
    const head = m[0].indexOf(':') + 1 + m[1].length;
    rm(a, a + head);
    rm(a + head + m[2].length, b);
  });
  // [chapter:見出し] は見出しだけ数える
  each(text, /\[chapter:([^\]\n]*)\]/g, (_m, a, b) => {
    rm(a, a + '[chapter:'.length);
    rm(b - 1, b);
  });
  // 改ページ・ページ移動・画像は丸ごと。行にそれだけなら改行も数えない
  each(text, /\[(?:newpage|jump:\d+|pixivimage:[^\]\n]*|uploadedimage:[^\]\n]*)\]/g, (_m, a, b) => {
    const line = lines.find((l) => l.start <= a && a <= l.end);
    if (line && !text.slice(line.start, a).trim() && !text.slice(b, line.end).trim()) rm(line.start, line.next);
    else rm(a, b);
  });
}

// ---------- 前後の空白 ----------

function trimEdits(text: string, edits: Edit[]): Edit[] {
  const out: Edit[] = [];
  const isSpace = (c: string) => /\s/.test(c);
  // 先頭から: 数えない部分は飛ばし、空白が続くところを数えない
  let p = 0;
  let j = 0;
  while (p < text.length) {
    while (j < edits.length && edits[j].end <= p) j++;
    if (j < edits.length && edits[j].start <= p) {
      if (edits[j].text) break;
      p = edits[j].end;
    } else if (isSpace(text[p])) {
      out.push({ start: p, end: p + 1, text: '' });
      p++;
    } else break;
  }
  // 末尾から
  let q = text.length;
  j = edits.length - 1;
  while (q > p) {
    while (j >= 0 && edits[j].start >= q) j--;
    if (j >= 0 && edits[j].end >= q) {
      if (edits[j].text) break;
      q = edits[j].start;
    } else if (isSpace(text[q - 1])) {
      out.push({ start: q - 1, end: q, text: '' });
      q--;
    } else break;
  }
  return out;
}

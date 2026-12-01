// 前後の文字との組み合わせで「紛らわしい」と分かる文字を探す。
// 1文字だけで判定できる見えない文字は chars.ts の flaggedCodePoints で扱い、ここでは文脈が要るものだけを見る。
//
// - 用字の混在: 1つの単語にラテン文字とキリル文字が混ざっている（"pаypal" の а はキリル文字）など。
//   UTS #39 の考え方にならうが、漢字・かな・ハングル・注音字母は区切りとみなす（「α版」「Tシャツ」は混在にしない）
// - 全角と半角の英数字の混在（"iPhoneＸ"）
// - カタカナの間の漢字（「力」「口」「工」「一」など）、漢字の間のカタカナ（「第ー回」「日本エ業」）
// - カタカナの間のダッシュ類（「コンピュ－タ」）、ひらがなの間のカタカナ（「あリがとう」）
// - 数字の間の英字（"2O24" の O、"1l0" の l）
// - 波ダッシュ「〜」と全角チルダ「～」の混在

import { eachGrapheme, scriptOf } from './chars';
import { SCRIPT_LABELS } from './unicode/ucd';

export interface ConfusableRow {
  /** 集計用のキー（理由とコードポイント） */
  key: string;
  /** 該当する文字（書記素） */
  text: string;
  cp: number;
  /** どう紛らわしいか */
  label: string;
  n: number;
  /** 該当する書記素のインデックス（元のテキストでの位置） */
  positions: number[];
}

type Cls = 'kata' | 'hira' | 'han' | 'cjk' | 'letter' | 'digit' | 'other';

const RE_HAN = /^\p{Script=Han}$/u;
const RE_HIRA = /^\p{Script=Hiragana}$/u;
const RE_KATA = /^\p{Script=Katakana}$/u;
const RE_CJK_OTHER = /^[\p{Script=Hangul}\p{Script=Bopomofo}]$/u;
const RE_LETTER = /^[\p{L}\p{M}]$/u;
const RE_DIGIT = /^\p{Nd}$/u;

function classify(g: string): Cls {
  const ch = String.fromCodePoint(g.codePointAt(0)!);
  if (ch === 'ー' || ch === 'ｰ' || RE_KATA.test(ch)) return 'kata';
  if (RE_HIRA.test(ch)) return 'hira';
  if (RE_HAN.test(ch) || ch === '々' || ch === '〆') return 'han';
  if (RE_CJK_OTHER.test(ch)) return 'cjk';
  if (RE_DIGIT.test(ch)) return 'digit';
  if (RE_LETTER.test(ch)) return 'letter';
  return 'other';
}

const scriptLabel = (s: string) => SCRIPT_LABELS[s] ?? s.replace(/_/g, ' ');

/** カタカナの間に紛れ込みやすい漢字 → 似ているカタカナ */
const KANJI_LIKE_KATA: Record<string, string> = {
  力: 'カ', 口: 'ロ', 工: 'エ', 二: 'ニ', 八: 'ハ', 夕: 'タ', 卜: 'ト', 一: 'ー', 三: 'ミ', 千: 'チ',
};
/** 漢字の間に紛れ込みやすいカタカナ → 似ている漢字 */
const KATA_LIKE_KANJI: Record<string, string> = {
  カ: '力', ロ: '口', エ: '工', ニ: '二', ハ: '八', タ: '夕', ト: '卜', ー: '一', ミ: '三', チ: '千',
};
/** ひらがなの間に紛れ込みやすいカタカナ → 似ているひらがな */
const KATA_LIKE_HIRA: Record<string, string> = { ヘ: 'へ', ベ: 'べ', ペ: 'ぺ', リ: 'り', カ: 'か', モ: 'も' };
/** カタカナの間に紛れ込みやすいひらがな（「へ」は助詞としてカタカナ語の間に来るので除く） */
const HIRA_LIKE_KATA: Record<string, string> = { べ: 'ベ', ぺ: 'ペ', り: 'リ' };
/** 長音符「ー」と紛らわしいダッシュ類 */
const DASHES = new Set([...'‐‑‒–—―−－─━']);
/** 数字の間で 0 や 1 と紛らわしい文字 */
const DIGIT_LIKE: Record<string, string> = {
  O: '0', o: '0', '〇': '0', 'О': '0', 'о': '0', 'Ο': '0', 'ο': '0',
  I: '1', l: '1', 'І': '1', 'Ι': '1', 'ǀ': '1',
};

const RE_HALF_ALNUM = /^[A-Za-z0-9]$/;
const RE_FULL_ALNUM = /^[Ａ-Ｚａ-ｚ０-９]$/;

export function findConfusables(text: string): ConfusableRow[] {
  const gs = [...eachGrapheme(text)];
  const cls = gs.map(classify);
  const rows = new Map<string, ConfusableRow>();
  const hit = (i: number, reason: string, label: string) => {
    const key = `${reason}:${gs[i]}`;
    const row = rows.get(key);
    if (row) {
      row.n++;
      row.positions.push(i);
    } else {
      rows.set(key, { key, text: gs[i], cp: gs[i].codePointAt(0)!, label, n: 1, positions: [i] });
    }
  };

  // ---------- 用字の混在・全角半角の混在（単語ごと） ----------
  // 単語 = 漢字・かな以外の文字・数字の続き
  let start = 0;
  const flushWord = (end: number) => {
    if (end - start < 2) return;
    const idx = Array.from({ length: end - start }, (_, k) => start + k);

    const scripts = new Map<string, number[]>();
    for (const i of idx) {
      if (cls[i] !== 'letter') continue;
      const s = scriptOf(gs[i].codePointAt(0)!);
      if (!s) continue;
      const list = scripts.get(s);
      if (list) list.push(i);
      else scripts.set(s, [i]);
    }
    if (scripts.size > 1) {
      // いちばん多い用字を基準にする（同数ならラテン文字）
      const base = [...scripts].sort(([a, x], [b, y]) => y.length - x.length || (b === 'Latin' ? 1 : 0) - (a === 'Latin' ? 1 : 0))[0][0];
      for (const [s, list] of scripts) {
        if (s === base) continue;
        for (const i of list) hit(i, `script-${base}`, `${scriptLabel(s)}が${scriptLabel(base)}の単語に混ざっている`);
      }
    }

    const half = idx.filter((i) => RE_HALF_ALNUM.test(gs[i]));
    const full = idx.filter((i) => RE_FULL_ALNUM.test(gs[i]));
    if (half.length && full.length) {
      if (full.length <= half.length) for (const i of full) hit(i, 'width-full', '全角の英数字が半角の英数字に混ざっている');
      else for (const i of half) hit(i, 'width-half', '半角の英数字が全角の英数字に混ざっている');
    }
  };
  for (let i = 0; i <= gs.length; i++) {
    if (i < gs.length && (cls[i] === 'letter' || cls[i] === 'digit')) continue;
    flushWord(i);
    start = i + 1;
  }

  // ---------- 前後の文字との組み合わせ ----------
  for (let i = 0; i < gs.length; i++) {
    const g = gs[i];
    const prev = i > 0 ? cls[i - 1] : 'other';
    const next = i + 1 < gs.length ? cls[i + 1] : 'other';

    // カタカナに挟まれた漢字: 「コンピュ一タ」「カ口リー」（「パート二」のように後ろが続かなければ数字として正当）
    if (cls[i] === 'han' && KANJI_LIKE_KATA[g] && prev === 'kata' && next === 'kata') {
      hit(i, 'kanji-in-kata', `カタカナの間にある漢字（カタカナ「${KANJI_LIKE_KATA[g]}」と紛らわしい）`);
      continue;
    }
    // 漢字に挟まれたカタカナ: 「第ー回」「日本エ業」
    if (cls[i] === 'kata' && KATA_LIKE_KANJI[g] && prev === 'han' && next === 'han') {
      hit(i, 'kata-in-kanji', `漢字の間にあるカタカナ（漢字「${KATA_LIKE_KANJI[g]}」と紛らわしい）`);
      continue;
    }
    // ひらがなに挟まれたカタカナ: 「あリがとう」
    if (cls[i] === 'kata' && KATA_LIKE_HIRA[g] && prev === 'hira' && next === 'hira') {
      hit(i, 'kata-in-hira', `ひらがなの間にあるカタカナ（ひらがな「${KATA_LIKE_HIRA[g]}」と紛らわしい）`);
      continue;
    }
    // カタカナに挟まれたひらがな: 「デべロッパー」
    if (cls[i] === 'hira' && HIRA_LIKE_KATA[g] && prev === 'kata' && next === 'kata') {
      hit(i, 'hira-in-kata', `カタカナの間にあるひらがな（カタカナ「${HIRA_LIKE_KATA[g]}」と紛らわしい）`);
      continue;
    }
    // カタカナに挟まれたダッシュ類: 「コンピュ－タ」（「ジャズ――」のような句読点としての使い方は除く）
    if (DASHES.has(g) && prev === 'kata' && next === 'kata') {
      hit(i, 'dash-in-kata', 'カタカナの間にあるダッシュ（長音符「ー」と紛らわしい）');
      continue;
    }
    // 数字に挟まれた英字など: "2O24"
    if (DIGIT_LIKE[g] && i > 0 && i + 1 < gs.length && /^[0-9]$/.test(gs[i - 1]) && /^[0-9]$/.test(gs[i + 1])) {
      hit(i, 'in-digits', `数字の間にある文字（数字の ${DIGIT_LIKE[g]} と紛らわしい）`);
    }
  }

  // ---------- 波ダッシュと全角チルダの混在 ----------
  const waves = gs.flatMap((g, i) => (g === '〜' ? [i] : []));
  const tildes = gs.flatMap((g, i) => (g === '～' ? [i] : []));
  if (waves.length && tildes.length) {
    const minority = tildes.length <= waves.length ? tildes : waves;
    for (const i of minority) hit(i, 'wave', '波ダッシュ「〜」と全角チルダ「～」が混ざっている');
  }

  return [...rows.values()].sort((a, b) => b.n - a.n);
}

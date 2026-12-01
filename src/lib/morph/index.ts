// 形態素解析（kuromoji.js + IPADIC）で、形態素数・品詞の内訳・拍数・打鍵数を数える。Web Worker（analysis.ts）から呼ぶ。
//
// 読みは辞書から推定するので、同じ字でも文脈で読みが違う語（「行った」の いった/おこなった など）は外れることがある。
// - 拍数: かなだけの語はそのかなで、漢字を含む語は辞書の読みで数える。記号は数えない。
//   読みが分からない語（辞書にない英単語・数字・漢字など）は数えず、その数を moraUnknown に入れる
// - 打鍵数: そのまま打てる字（かな・英数字・句読点など）だけの語はその字を、それ以外は辞書の読みを打つものとする。
//   読みも分からない語（※ などの記号、辞書にない漢字）は数えず、その字数を keysUnknown に入れる

import type { IpadicToken } from 'kuromoji/src/Tokenizer.js';
import { graphemes } from '../chars';
import { normalizeNewlines } from '../count';
import { countMora, isAllKana, isDirectlyTypable, keystrokes, type Keystrokes } from './kana';
import { loadTokenizer } from './load';
import {
  POS_CATEGORY_INDEX,
  classifyPos,
  posLegendKey,
  type PosLegendKey,
} from './posColor';

export interface WordFreq {
  word: string;
  pos: string;
  n: number;
}

export interface MorphStats {
  /** 形態素数（空白・改行は除く。句読点などの記号は含む） */
  morphemes: number;
  /** 語の種類数（基本形と品詞が同じものは1つと数える。記号は除く） */
  lemmas: number;
  /** 品詞ごとの形態素数（多い順） */
  pos: { label: string; n: number }[];
  /** 頻出語（内容語のみ、多い順） */
  topWords: WordFreq[];
  /** 頻出語（記号以外のすべて、多い順） */
  topAllWords: WordFreq[];
  /** 拍数（モーラ） */
  mora: number;
  /** 読みが分からず、拍数に入れなかった語の数 */
  moraUnknown: number;
  keys: Keystrokes;
  /** 打ち方が分からず、打鍵数に入れなかった字の数（コードポイント数） */
  keysUnknown: number;
}

export const EMPTY_MORPH: MorphStats = {
  morphemes: 0,
  lemmas: 0,
  pos: [],
  topWords: [],
  topAllWords: [],
  mora: 0,
  moraUnknown: 0,
  keys: { romaji: { short: 0, hepburn: 0 }, kana: 0, flick: 0 },
  keysUnknown: 0,
};

const isSpace = (t: IpadicToken) => t.surface_form.trim() === '';
const hasReading = (t: IpadicToken): t is IpadicToken & { reading: string } => !!t.reading && isAllKana(t.reading);
const RE_PUNCT_ONLY = /^[\p{P}\p{S}\s]+$/u;
const WORD_FREQ_LIMIT = 15;

function isContentWord(t: IpadicToken): boolean {
  switch (t.pos) {
    case '名詞':
      return (
        t.pos_detail_1 !== '非自立' &&
        t.pos_detail_1 !== '接尾' &&
        t.pos_detail_1 !== '数' &&
        t.pos_detail_1 !== '代名詞'
      );
    case '動詞':
    case '形容詞':
      return t.pos_detail_1 === '自立';
    case '副詞':
    case '感動詞':
      return true;
    default:
      return false;
  }
}

function rankWords(map: Map<string, WordFreq>): WordFreq[] {
  return [...map.values()].sort((a, b) => b.n - a.n).slice(0, WORD_FREQ_LIMIT);
}

/** 形態素解析の結果から数える（辞書の読み込みと切り離して、テストしやすくしてある） */
export function summarizeTokens(tokens: IpadicToken[]): MorphStats {
  const pos = new Map<string, number>();
  const lemmas = new Set<string>();
  const contentWords = new Map<string, WordFreq>();
  const allWords = new Map<string, WordFreq>();
  let morphemes = 0;
  let mora = 0;
  let moraUnknown = 0;
  let keysUnknown = 0;
  // 打つ字を1つにつなげてから数える（っ・ん の打ち方は次の語の頭の字で決まるため）
  let typed = '';
  const countWord = (map: Map<string, WordFreq>, key: string, word: string, wordPos: string) => {
    const entry = map.get(key);
    if (entry) entry.n++;
    else map.set(key, { word, pos: wordPos, n: 1 });
  };
  for (const t of tokens) {
    const s = t.surface_form;
    if ([...s].every(isDirectlyTypable)) typed += s;
    else if (hasReading(t)) typed += t.reading;
    else {
      // 前後の字がつながって見えないよう、区切りの字（U+0000）を入れておく（あとで引く）
      typed += '\u0000';
      keysUnknown += [...s].length;
    }
    if (isSpace(t)) continue;
    morphemes++;
    pos.set(t.pos, (pos.get(t.pos) ?? 0) + 1);
    if (t.pos === '記号') continue;
    const lemma = t.basic_form === '*' ? s : t.basic_form;
    const key = `${lemma}\t${t.pos}`;
    lemmas.add(key);
    if (!RE_PUNCT_ONLY.test(lemma)) {
      countWord(allWords, key, lemma, t.pos);
      if (isContentWord(t)) countWord(contentWords, key, lemma, t.pos);
    }
    if (isAllKana(s)) mora += countMora(s);
    else if (hasReading(t)) mora += countMora(t.reading);
    else moraUnknown++;
  }
  const marks = typed.split('\u0000').length - 1;
  const k = keystrokes(typed);
  // 区切りに入れた字は、どの数え方でも1打と数えられているので引く
  const keys: Keystrokes = {
    romaji: { short: k.romaji.short - marks, hepburn: k.romaji.hepburn - marks },
    kana: k.kana - marks,
    flick: k.flick - marks,
  };
  return {
    morphemes,
    lemmas: lemmas.size,
    pos: [...pos].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
    topWords: rankWords(contentWords),
    topAllWords: rankWords(allWords),
    mora,
    moraUnknown,
    keys,
    keysUnknown,
  };
}

export async function analyzeMorph(raw: string): Promise<MorphStats> {
  const text = normalizeNewlines(raw);
  if (!text.trim()) return EMPTY_MORPH;
  const tokenizer = await loadTokenizer();
  return summarizeTokens(tokenizer.tokenize(text));
}

export interface PosHighlightResult {
  /** 書記素ごとの品詞カテゴリ番号（0 は色なし、1.. は POS_CATEGORIES[v - 1]） */
  classes: Uint8Array;
  /** 凡例グループごとの形態素数 */
  counts: Record<PosLegendKey, number>;
}

export const EMPTY_POS_COUNTS: Record<PosLegendKey, number> = {
  noun: 0,
  verb: 0,
  adj: 0,
  adjv: 0,
  gray: 0,
  blue: 0,
};

/** テキストの各書記素に品詞カテゴリ番号を割り当てる（テストしやすくトークン列版を分離） */
export function buildPosHighlight(text: string, tokens: IpadicToken[]): PosHighlightResult {
  const gs = graphemes(text);
  const classes = new Uint8Array(gs.length);
  const counts: Record<PosLegendKey, number> = { ...EMPTY_POS_COUNTS };
  let offset = 0;
  let gi = 0;
  for (const t of tokens) {
    const start = offset;
    const end = start + t.surface_form.length;
    offset = end;
    const cat = classifyPos(t);
    if (!cat) continue;
    counts[posLegendKey(cat)]++;
    const idx = POS_CATEGORY_INDEX.get(cat) ?? 0;
    while (gi < gs.length && gs[gi].start < start) gi++;
    while (gi < gs.length && gs[gi].start < end) {
      classes[gi] = idx;
      gi++;
    }
  }
  return { classes, counts };
}

export async function highlightPos(text: string): Promise<PosHighlightResult> {
  if (!text) return { classes: new Uint8Array(0), counts: { ...EMPTY_POS_COUNTS } };
  const tokenizer = await loadTokenizer();
  return buildPosHighlight(text, tokenizer.tokenize(text));
}

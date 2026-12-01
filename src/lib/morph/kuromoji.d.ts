// kuromoji.js の型（使う部分だけ）。辞書の読み込みは自前でするので、Tokenizer と辞書のクラスを直接使う

declare module 'kuromoji/src/dict/DynamicDictionaries.js' {
  export default class DynamicDictionaries {
    loadTrie(base: Int32Array, check: Int32Array): this;
    loadTokenInfoDictionaries(tokenInfo: Uint8Array, pos: Uint8Array, targetMap: Uint8Array): this;
    loadConnectionCosts(cc: Int16Array): this;
    loadUnknownDictionaries(
      unk: Uint8Array,
      unkPos: Uint8Array,
      unkMap: Uint8Array,
      catMap: Uint8Array,
      compatCatMap: Uint32Array,
      invokeDef: Uint8Array,
    ): this;
  }
}

declare module 'kuromoji/src/Tokenizer.js' {
  import type DynamicDictionaries from 'kuromoji/src/dict/DynamicDictionaries.js';

  export interface IpadicToken {
    word_type: 'KNOWN' | 'UNKNOWN';
    surface_form: string;
    /** 品詞（名詞・動詞・助詞 など） */
    pos: string;
    pos_detail_1: string;
    pos_detail_2: string;
    pos_detail_3: string;
    conjugated_type: string;
    conjugated_form: string;
    /** 基本形。辞書にない語は '*' */
    basic_form: string;
    /** 読み（カタカナ）。辞書にない語にはない */
    reading?: string;
    pronunciation?: string;
  }

  export default class Tokenizer {
    constructor(dic: DynamicDictionaries);
    tokenize(text: string): IpadicToken[];
  }
}

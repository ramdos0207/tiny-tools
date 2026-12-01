// kuromoji.js の Tokenizer を、読み込んだ辞書（IPADIC）から作る。
// kuromoji の DictionaryLoader は Node の path モジュールと XHR を使うので使わず、辞書のファイルを自前で渡す。

import DynamicDictionaries from 'kuromoji/src/dict/DynamicDictionaries.js';
import Tokenizer from 'kuromoji/src/Tokenizer.js';

/** 辞書のファイル名（kuromoji/dict/<名前>.dat.gz） */
export const DICT_FILES = [
  'base', 'check', 'tid', 'tid_pos', 'tid_map', 'cc',
  'unk', 'unk_pos', 'unk_map', 'unk_char', 'unk_compat', 'unk_invoke',
] as const;

export type DictName = (typeof DICT_FILES)[number];

/** 展開済み（gzip を解いた）辞書のファイルから Tokenizer を作る */
export function createTokenizer(files: Record<DictName, ArrayBuffer>): Tokenizer {
  const u8 = (name: DictName) => new Uint8Array(files[name]);
  const dic = new DynamicDictionaries();
  dic.loadTrie(new Int32Array(files.base), new Int32Array(files.check));
  dic.loadTokenInfoDictionaries(u8('tid'), u8('tid_pos'), u8('tid_map'));
  dic.loadConnectionCosts(new Int16Array(files.cc));
  dic.loadUnknownDictionaries(u8('unk'), u8('unk_pos'), u8('unk_map'), u8('unk_char'), new Uint32Array(files.unk_compat), u8('unk_invoke'));
  return new Tokenizer(dic);
}

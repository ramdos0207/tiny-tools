// X（旧Twitter）の文字数カウント。公式の twitter-text ライブラリ（v3 の設定）で数える。
// 日本語などは 2、半角英数字は 1、絵文字は 2、URL は長さに関係なく 23 になる。

import twitterText from 'twitter-text';

/** 通常のポストの上限（重み付き）。全角だけなら 140 字 */
export const X_LIMIT = 280;
/** X Premium の長文ポストの上限 */
export const X_PREMIUM_LIMIT = 25000;

export interface XCount {
  /** 重み付きの文字数（上限 280 と比べる値） */
  weighted: number;
  urls: number;
}

export function countX(text: string): XCount {
  return {
    weighted: twitterText.parseTweet(text).weightedLength,
    urls: twitterText.extractUrlsWithIndices(text).length,
  };
}

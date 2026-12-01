import type { Component } from 'svelte';
import CharCount from '../tools/count/CharCount.svelte';
import Compare from '../tools/compare/Compare.svelte';

export interface Tool {
  /** URL に使う ID（#/<id>） */
  id: string;
  name: string;
  description: string;
  component: Component;
}

/** ツールを追加するときはここに1件足すだけで、ナビとトップページに載る */
export const tools: Tool[] = [
  {
    id: 'count',
    name: '文字数カウント',
    description: '文字数をいろいろな数え方で数えます。X の文字数や原稿用紙の枚数、見えない文字や漢字の区分も確認できます。',
    component: CharCount,
  },
  {
    id: 'compare',
    name: 'テキスト比較',
    description: '2つのテキストを比べて、変更箇所をハイライトしたり、片方にだけある行を抜き出したりします。',
    component: Compare,
  },
];

import type { Component } from 'svelte';
import CharCount from '../tools/CharCount.svelte';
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
    description: 'テキストの文字数・行数・単語数・バイト数をリアルタイムに数えます。',
    component: CharCount,
  },
  {
    id: 'compare',
    name: 'テキスト比較',
    description: '2つのテキストを比べて、変更箇所をハイライトしたり、片方にだけある行を抜き出したりします。',
    component: Compare,
  },
];

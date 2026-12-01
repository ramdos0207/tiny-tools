import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // 相対パスで出力し、どのディレクトリに置いても動くようにする
  base: './',
  plugins: [svelte()],
});

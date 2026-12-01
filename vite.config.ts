import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // 相対パスで出力し、どのディレクトリに置いても動くようにする
  base: './',
  plugins: [svelte()],
  // Unicode / IVD のデータ（src/lib/unicode/data）は意図的に大きいチャンクにして遅延読み込みしている
  build: { chunkSizeWarningLimit: 2000 },
});

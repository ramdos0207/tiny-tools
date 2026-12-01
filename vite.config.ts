import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // 相対パスで出力し、どのディレクトリに置いても動くようにする
  base: './',
  plugins: [svelte()],
  // Unicode / IVD のデータ（src/lib/unicode/data）は意図的に大きいチャンクにして遅延読み込みしている
  // トークナイザーの辞書（o200k_base, 約 2.1MB）も同じく遅延読み込み
  build: { chunkSizeWarningLimit: 2500 },
  // トークナイザーの辞書（src/lib/tokens/data/*.bin）と形態素解析の辞書（kuromoji/dict/*.dat.gz）は
  // アセットとして出力し、使うときに fetch する
  assetsInclude: ['**/*.bin', '**/*.dat.gz'],
  // 重い計算は Web Worker（src/lib/analysis.worker.ts）で動かす。Worker の中でも Unicode のデータを遅延読み込みするので ES モジュールにする
  worker: { format: 'es' },
});

<script lang="ts">
  /** 数値を表示する。選択範囲の値（sel）があれば「選択範囲 / 全体」の形で並べる */
  let { value, sel = null, digits = 0 }: { value: number; sel?: number | null; digits?: number } = $props();

  const fmt = (n: number) => n.toLocaleString('ja-JP', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
</script>

{#if sel === null}{fmt(value)}{:else}<span class="num-sel">{fmt(sel)}</span> <span class="num-of">/ {fmt(value)}</span>{/if}

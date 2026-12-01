<script lang="ts">
  import type { Snippet } from 'svelte';

  /**
   * 上限に対するメーター。選択中は「選択範囲 / 全体」を出し、棒と残り・オーバーは選択範囲の値で出す。
   * label の代わりに head を渡すと、見出しの位置に好きなもの（プリセットの選択など）を置ける。
   * children は見出しと棒のあいだに入る
   */
  let {
    label = '',
    head,
    children,
    value,
    sel = null,
    max,
    min = null,
    caption,
    digits = 0,
  }: {
    label?: string;
    head?: Snippet;
    children?: Snippet;
    value: number;
    sel?: number | null;
    max: number | null;
    min?: number | null;
    caption: string;
    digits?: number;
  } = $props();

  const fmt = (n: number) => n.toLocaleString('ja-JP', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  const shown = $derived(sel ?? value);
  const over = $derived(max !== null && shown > max);
  const under = $derived(min !== null && shown < min);
</script>

<div class="meter">
  <div class="meter-head">
    {#if head}{@render head()}{:else}<span class="meter-label">{label}</span>{/if}
    <span class="meter-value">
      {#if sel === null}
        <strong class:over>{fmt(value)}</strong>{#if max !== null}&nbsp;/ {fmt(max)}{/if}
      {:else}
        <strong class="num-sel" class:over>{fmt(sel)}</strong>&nbsp;/ {fmt(value)}
      {/if}
    </span>
  </div>
  {@render children?.()}
  {#if max !== null}
    <div class="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={shown}>
      <div class="fill" class:over style:width="{Math.min(100, (shown / max) * 100)}%"></div>
      {#if min !== null}
        <div class="min-mark" style:left="{(min / max) * 100}%" title="下限 {fmt(min)}"></div>
      {/if}
    </div>
  {/if}
  <div class="meter-foot">
    <span>{caption}</span>
    {#if max !== null}
      <span class="rest" class:over>
        {#if over}
          {fmt(shown - max)} オーバー
        {:else if under}
          下限まであと {fmt(min! - shown)}
        {:else}
          残り {fmt(max - shown)}
        {/if}
      </span>
    {/if}
  </div>
</div>

<script lang="ts">
  import { onMount } from 'svelte';
  import { loadUcd, type Ucd } from '../../lib/unicode/ucd';
  import { columnWidth, summarizeLines, zenkakuWidth, type LineWidthSummary } from '../../lib/width';
  import Num from './Num.svelte';

  let {
    text,
    selected = null,
    ambiguousWide = $bindable(),
  }: { text: string; selected?: string | null; ambiguousWide: boolean } = $props();

  /** 表示幅はこのサイトの本文と同じ IBM Plex Sans (JP) で測る */
  const FAMILY = '"IBM Plex Sans Variable", "IBM Plex Sans JP", sans-serif';

  let ucd: Ucd | null = $state.raw(null);
  onMount(() => {
    loadUcd().then((u) => (ucd = u));
  });

  const columnsOf = (s: string) =>
    ucd ? summarizeLines(s, (line) => columnWidth(line, (cp) => ucd!.eaw(cp), ambiguousWide)) : null;
  const zenkaku = $derived(summarizeLines(text, zenkakuWidth));
  const columns = $derived(columnsOf(text));
  const selZenkaku = $derived(selected ? summarizeLines(selected, zenkakuWidth) : null);
  const selColumns = $derived(selected ? columnsOf(selected) : null);

  // 表示幅: canvas で測って「水」の送り幅で割る（CSS の ic 単位）。
  // フォントは文字に応じて分割読み込みされるので、読み込みが済んだら測り直す
  const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  let fontsLoaded = $state(0);

  $effect(() => {
    const spec = `100px ${FAMILY}`;
    document.fonts.load(spec, text.slice(0, 5000) + '水').then(() => fontsLoaded++);
  });

  function measureRic(s: string): LineWidthSummary | null {
    void fontsLoaded;
    if (!ctx) return null;
    ctx.font = `100px ${FAMILY}`;
    const unit = ctx.measureText('水').width;
    if (!unit) return null;
    return summarizeLines(s, (line) => ctx.measureText(line).width / unit);
  }
  const ric = $derived(measureRic(text));
  const selRic = $derived(selected ? measureRic(selected) : null);

  const fmt = (n: number, digits = 0) =>
    n.toLocaleString('ja-JP', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
</script>

{#snippet row(label: string, sub: string, w: LineWidthSummary | null, s: LineWidthSummary | null, unit: string, digits: number)}
  <dt>{label}<span class="sub">{sub}</span></dt>
  <dd>
    {#if w}
      <Num value={w.total} sel={s && s.total} {digits} /><span class="unit">{unit}</span>
    {:else}
      <span class="muted">…</span>
    {/if}
  </dd>
  {#if w && w.maxLine}
    <dd class="max">最も長い行: {fmt(w.max, digits)} {unit}（{w.maxLine} 行目）</dd>
  {/if}
{/snippet}

<section class="panel">
  <h2>幅</h2>
  <dl class="rows widths">
    {@render row('全角換算', '半角は 0.5 字', zenkaku, selZenkaku, '字', 1)}
    {@render row('等幅の桁数', '全角・広い字は 2 桁', columns, selColumns, '桁', 0)}
    {@render row('表示幅', 'IBM Plex Sans JP・「水」の幅= 1', ric, selRic, 'ic', 2)}
  </dl>
  <div class="checks">
    <label class="check"><input type="checkbox" bind:checked={ambiguousWide} />幅が曖昧な文字（○ ※ α など）を2桁にする</label>
  </div>
</section>

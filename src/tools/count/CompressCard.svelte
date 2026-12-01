<script lang="ts">
  import { Background } from '../../lib/background.svelte';
  import type { CompressStats } from '../../lib/compress';
  import Num from './Num.svelte';

  let { text, selected = null }: { text: string; selected?: string | null } = $props();

  const job = new Background('compress', () => [text], null as CompressStats | null);
  const selJob = new Background('compress', () => (selected === null ? null : [selected]), null);
  const stats = $derived(job.current);
  const sel = $derived(selJob.current);

  const LABELS: Record<string, string> = { gzip: 'gzip', brotli: 'Brotli', zstd: 'Zstandard' };
  const ratio = (s: CompressStats | null, bytes: number | undefined) =>
    s && s.original && bytes !== undefined ? `${Math.round((bytes / s.original) * 100)}%` : '';
  const selBytes = (format: string) => sel?.compressed.find((c) => c.format === format)?.bytes;
</script>

<section class="panel">
  <h2>圧縮</h2>
  {#if stats}
    <dl class="rows">
      <dt>UTF-8</dt>
      <dd><Num value={stats.original} sel={sel && sel.original} /><span class="unit">バイト</span></dd>
      {#each stats.compressed as c (c.format)}
        {@const s = selBytes(c.format)}
        <dt>{LABELS[c.format] ?? c.format}</dt>
        <dd><Num value={c.bytes} sel={s ?? null} /><span class="unit">バイト</span></dd>
        <dd class="max">{sel ? ratio(sel, s) : ratio(stats, c.bytes)}</dd>
      {/each}
    </dl>
  {:else}
    <p class="muted">…</p>
  {/if}
</section>

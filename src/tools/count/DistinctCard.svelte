<script lang="ts">
  import { Background } from '../../lib/background.svelte';
  import { distinctStats } from '../../lib/distinct';
  import Num from './Num.svelte';

  let { text, selected = null }: { text: string; selected?: string | null } = $props();

  const job = new Background('distinct', () => [text], distinctStats(''));
  const selJob = new Background('distinct', () => (selected === null ? null : [selected]), null);
  const d = $derived(job.current);
  const sel = $derived(selJob.current);
  const top = $derived((sel ?? d).top);
</script>

<section class="panel">
  <h2>種類数</h2>
  <dl class="rows">
    <dt>書記素の種類数</dt>
    <dd><Num value={d.graphemes} sel={sel && sel.graphemes} /></dd>
    <dt>コードポイントの種類数</dt>
    <dd><Num value={d.codePoints} sel={sel && sel.codePoints} /></dd>
  </dl>
  {#if top.length}
    <div class="top-chars">
      <span class="note">よく出る字</span>
      <ol>
        {#each top as t (t.char)}
          <li><span class="char">{t.char}</span><span class="n">{t.n.toLocaleString('ja-JP')}</span></li>
        {/each}
      </ol>
    </div>
  {/if}
</section>

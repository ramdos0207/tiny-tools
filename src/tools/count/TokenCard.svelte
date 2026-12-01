<script lang="ts">
  import { Background } from '../../lib/background.svelte';
  import Num from './Num.svelte';

  let { text, selected = null }: { text: string; selected?: string | null } = $props();

  // 結果が null のときは辞書を読み込めなかった。undefined はまだ数え終わっていない
  const o200kJob = new Background('o200k', () => [text], undefined);
  const gemmaJob = new Background('gemma', () => [text], undefined);
  const selO200kJob = new Background('o200k', () => (selected === null ? null : [selected]), null);
  const selGemmaJob = new Background('gemma', () => (selected === null ? null : [selected]), null);

  const rows = $derived([
    { label: 'o200k_base', sub: 'GPT-4o以降', value: o200kJob.current, sel: selO200kJob.current },
    { label: 'SentencePiece（Gemma 4）', sub: '', value: gemmaJob.current, sel: selGemmaJob.current },
  ]);
  const failed = $derived(rows.some((r) => r.value === null));
</script>

<section class="panel">
  <h2>トークン数</h2>
  <dl class="rows">
    {#each rows as r (r.label)}
      <dt>{r.label}<span class="sub">{r.sub}</span></dt>
      <dd>
        {#if r.value === undefined}
          <span class="muted">読み込み中</span>
        {:else if r.value === null}
          —
        {:else}
          <Num value={r.value} sel={r.sel ?? null} />
        {/if}
      </dd>
    {/each}
  </dl>
  {#if failed}
    <p class="note warn-text">辞書を読み込めませんでした</p>
  {/if}
</section>

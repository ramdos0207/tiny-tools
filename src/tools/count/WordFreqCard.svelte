<script lang="ts">
  import type { MorphStats } from '../../lib/morph';
  import { Persisted } from '../../lib/persisted.svelte';

  // morph が undefined なら辞書を読み込み中、null なら読み込めなかった
  let { morph, sel = null }: { morph: MorphStats | null | undefined; sel?: MorphStats | null } = $props();

  const includeAll = new Persisted('count.wordFreqAll', false);
  const LIMIT = 10;

  const target = $derived(sel ?? morph);
  const rows = $derived.by(() => {
    if (!target) return [];
    const list = (includeAll.current ? target.topAllWords : target.topWords).slice(0, LIMIT);
    const max = list[0]?.n ?? 0;
    return list.map((w, i) => ({ ...w, rank: i + 1, ratio: max ? w.n / max : 0 }));
  });

  const fmt = (n: number) => n.toLocaleString('ja-JP');
</script>

<section class="panel">
  <h2>頻出語</h2>
  {#if morph === undefined}
    <p class="muted">辞書を読み込み中</p>
  {:else if morph === null}
    <p class="note warn-text">辞書を読み込めませんでした</p>
  {:else}
    {#if rows.length}
      <ol class="word-freq">
        {#each rows as r (`${r.word}\t${r.pos}`)}
          <li>
            <span class="rank">{r.rank}</span>
            <span class="word">{r.word}<span class="pos">{r.pos}</span></span>
            <span class="n" class:num-sel={sel !== null}>{fmt(r.n)}</span>
            <div class="bar" aria-hidden="true"><div class="fill" style:width="{r.ratio * 100}%"></div></div>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="muted">—</p>
    {/if}
    <label class="check"><input type="checkbox" bind:checked={includeAll.current} />助詞・助動詞なども含める</label>
  {/if}
</section>

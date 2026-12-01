<script lang="ts">
  import type { MorphStats } from '../../lib/morph';
  import Num from './Num.svelte';

  // morph が undefined なら辞書を読み込み中、null なら読み込めなかった
  let { morph, sel = null }: { morph: MorphStats | null | undefined; sel?: MorphStats | null } = $props();

  // 文字種の内訳カードと同じく、選択中は選択範囲について割合と棒を出す
  const rows = $derived.by(() => {
    if (!morph) return [];
    const selN = new Map(sel?.pos.map((p) => [p.label, p.n]));
    const rows = morph.pos.map((p) => ({ ...p, sel: sel ? (selN.get(p.label) ?? 0) : null }));
    for (const p of sel?.pos ?? []) if (!rows.some((r) => r.label === p.label)) rows.push({ ...p, n: 0, sel: p.n });
    const shown = (r: { n: number; sel: number | null }) => r.sel ?? r.n;
    const total = rows.reduce((a, r) => a + shown(r), 0);
    rows.sort((a, b) => shown(b) - shown(a));
    return rows.map((r) => ({ ...r, ratio: total ? shown(r) / total : 0 }));
  });
  const pct = (r: number) => `${(r * 100).toFixed(1)}%`;
</script>

<section class="panel">
  <h2>形態素・品詞</h2>
  {#if morph === undefined}
    <p class="muted">辞書を読み込み中</p>
  {:else if morph === null}
    <p class="note warn-text">辞書を読み込めませんでした</p>
  {:else}
    <dl class="rows">
      <dt>形態素数<span class="sub">IPADIC</span></dt>
      <dd><Num value={morph.morphemes} sel={sel && sel.morphemes} /></dd>
      <dt>語の種類数</dt>
      <dd><Num value={morph.lemmas} sel={sel && sel.lemmas} /></dd>
    </dl>
    {#if rows.length}
      <ul class="kinds">
        {#each rows as r (r.label)}
          <li>
            <span class="label">{r.label}</span>
            <span class="n"><Num value={r.n} sel={r.sel} /></span>
            <span class="pct">{pct(r.ratio)}</span>
            <div class="bar" aria-hidden="true"><div class="fill" style:width="{r.ratio * 100}%"></div></div>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

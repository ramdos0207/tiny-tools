<script lang="ts">
  import type { RomajiStyle } from '../../lib/morph/kana';
  import type { MorphStats } from '../../lib/morph';
  import { Persisted } from '../../lib/persisted.svelte';
  import Num from './Num.svelte';

  // morph が undefined なら辞書を読み込み中、null なら読み込めなかった
  let { morph, sel = null }: { morph: MorphStats | null | undefined; sel?: MorphStats | null } = $props();

  const romaji = new Persisted<RomajiStyle>('count.romaji', 'short');
  const styles: { value: RomajiStyle; label: string; hint: string }[] = [
    { value: 'short', label: '最短', hint: 'し = si' },
    { value: 'hepburn', label: 'ヘボン式', hint: 'し = shi' },
  ];

  const shown = $derived(sel ?? morph);
  const fmt = (n: number) => n.toLocaleString('ja-JP');
</script>

<section class="panel">
  <h2>読み・打鍵数</h2>
  {#if morph === undefined}
    <p class="muted">辞書を読み込み中</p>
  {:else if morph === null}
    <p class="note warn-text">辞書を読み込めませんでした</p>
  {:else}
    <dl class="rows">
      <dt>拍数</dt>
      <dd><Num value={morph.mora} sel={sel && sel.mora} /></dd>
      <dt>ローマ字入力</dt>
      <dd><Num value={morph.keys.romaji[romaji.current]} sel={sel && sel.keys.romaji[romaji.current]} /></dd>
      <dt>かな入力<span class="sub">JIS 配列</span></dt>
      <dd><Num value={morph.keys.kana} sel={sel && sel.keys.kana} /></dd>
      <dt>フリック入力</dt>
      <dd><Num value={morph.keys.flick} sel={sel && sel.keys.flick} /></dd>
    </dl>
    <div class="segmented" role="radiogroup" aria-label="ローマ字の打ち方">
      {#each styles as s (s.value)}
        <label title={s.hint}><input type="radio" bind:group={romaji.current} value={s.value} />{s.label}</label>
      {/each}
    </div>
    {#if shown && (shown.moraUnknown || shown.keysUnknown)}
      <p class="note">
        {#if shown.moraUnknown}読めない語 {fmt(shown.moraUnknown)} 個を除く{/if}{#if shown.moraUnknown && shown.keysUnknown}・{/if}{#if shown.keysUnknown}打てない字 {fmt(shown.keysUnknown)} 字を除く{/if}
      </p>
    {/if}
  {/if}
</section>

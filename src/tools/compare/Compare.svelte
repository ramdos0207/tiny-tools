<script lang="ts">
  import { Persisted } from '../../lib/persisted.svelte';
  import { splitLines } from '../../lib/textDiff';
  import DiffResult from './DiffResult.svelte';
  import LineSetResult from './LineSetResult.svelte';

  type Mode = 'diff' | 'set';

  const modes: { value: Mode; label: string; labels: [string, string] }[] = [
    { value: 'diff', label: '変更箇所をハイライト', labels: ['変更前', '変更後'] },
    { value: 'set', label: '片方にだけある行を抽出', labels: ['A', 'B'] },
  ];

  const a = new Persisted('compare.a', '');
  const b = new Persisted('compare.b', '');
  const mode = new Persisted<Mode>('compare.mode', 'diff');

  const labels = $derived(modes.find((m) => m.value === mode.current)?.labels ?? modes[0].labels);

  function swap() {
    [a.current, b.current] = [b.current, a.current];
  }
</script>

<div class="toolbar">
  <div class="segmented" role="radiogroup" aria-label="比較方法">
    {#each modes as m (m.value)}
      <label><input type="radio" bind:group={mode.current} value={m.value} />{m.label}</label>
    {/each}
  </div>
  <span class="spacer"></span>
  <button onclick={swap}>{labels[0]} ⇄ {labels[1]}</button>
</div>

<div class="grid-2">
  <div class="field">
    <div class="field-head">
      <label for="compare-a">{labels[0]}</label>
      <span class="count">{splitLines(a.current).length} 行</span>
    </div>
    <textarea id="compare-a" bind:value={a.current} spellcheck="false"></textarea>
  </div>
  <div class="field">
    <div class="field-head">
      <label for="compare-b">{labels[1]}</label>
      <span class="count">{splitLines(b.current).length} 行</span>
    </div>
    <textarea id="compare-b" bind:value={b.current} spellcheck="false"></textarea>
  </div>
</div>

{#if mode.current === 'set'}
  <LineSetResult a={a.current} b={b.current} />
{:else}
  <DiffResult a={a.current} b={b.current} />
{/if}

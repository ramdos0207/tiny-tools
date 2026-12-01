<script lang="ts">
  import CopyButton from '../../lib/CopyButton.svelte';
  import { Persisted } from '../../lib/persisted.svelte';
  import { computeSetDiff, type SetDiffOptions } from '../../lib/setDiff';

  let { a, b }: { a: string; b: string } = $props();

  const opts = new Persisted<SetDiffOptions>('compare.set.opts', {
    trim: true,
    ignoreEmpty: true,
    ignoreCase: false,
    unique: true,
  });

  const result = $derived(computeSetDiff(a, b, opts.current));
  const panels = $derived([
    { title: 'A にだけある行', lines: result.onlyA },
    { title: 'B にだけある行', lines: result.onlyB },
    { title: '両方にある行', lines: result.both },
  ]);
</script>

<div class="toolbar">
  <label><input type="checkbox" bind:checked={opts.current.trim} /> 前後の空白を無視</label>
  <label><input type="checkbox" bind:checked={opts.current.ignoreEmpty} /> 空行を無視</label>
  <label><input type="checkbox" bind:checked={opts.current.ignoreCase} /> 大文字・小文字を区別しない</label>
  <label><input type="checkbox" bind:checked={opts.current.unique} /> 重複をまとめる</label>
</div>

<div class="grid-3">
  {#each panels as panel (panel.title)}
    {@const output = panel.lines.join('\n')}
    <div class="field">
      <div class="field-head">
        <h2>{panel.title}</h2>
        <span class="count">{panel.lines.length} 行 <CopyButton text={output} /></span>
      </div>
      <textarea readonly value={output} aria-label={panel.title}></textarea>
    </div>
  {/each}
</div>

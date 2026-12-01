<script lang="ts">
  import { Persisted } from '../../lib/persisted.svelte';
  import { computeTextDiff, foldRows, toUnified, type Seg, type Side } from '../../lib/textDiff';

  let { a, b }: { a: string; b: string } = $props();

  /** 「変更箇所のみ」表示で、変更行の前後に残す行数 */
  const CONTEXT = 3;

  interface Options {
    ignoreWhitespace: boolean;
    ignoreCase: boolean;
    onlyChanges: boolean;
    view: 'split' | 'unified';
  }

  const opts = new Persisted<Options>('compare.diff.opts', {
    ignoreWhitespace: false,
    ignoreCase: false,
    onlyChanges: false,
    view: 'split',
  });

  const result = $derived(
    computeTextDiff(a, b, {
      ignoreWhitespace: opts.current.ignoreWhitespace,
      ignoreCase: opts.current.ignoreCase,
    }),
  );
  const items = $derived(
    result.ok ? (opts.current.onlyChanges ? foldRows(result.rows, CONTEXT) : result.rows) : [],
  );
  const unified = $derived(opts.current.view === 'unified' ? toUnified(items) : []);
</script>

<!-- 行内のテキストは pre-wrap で表示するため、スニペット内に余計な空白を入れないこと -->
{#snippet segs(list: Seg[])}{#each list as s}{#if s.hl}<span class="hl">{s.text}</span>{:else}{s.text}{/if}{/each}{/snippet}

{#snippet side(s: Side | null, cls: string)}
  {#if s}
    <td class="ln">{s.no}</td><td class="code {cls}">{@render segs(s.segs)}</td>
  {:else}
    <td class="ln empty"></td><td class="code empty"></td>
  {/if}
{/snippet}

{#snippet fold(count: number, colspan: number)}
  <tr class="fold"><td {colspan}>⋯ 変更のない {count} 行</td></tr>
{/snippet}

<div class="toolbar">
  <div class="segmented" role="radiogroup" aria-label="表示形式">
    <label><input type="radio" bind:group={opts.current.view} value="split" />左右に並べる</label>
    <label><input type="radio" bind:group={opts.current.view} value="unified" />1列にまとめる</label>
  </div>
  <label><input type="checkbox" bind:checked={opts.current.onlyChanges} /> 変更箇所のみ</label>
  <label><input type="checkbox" bind:checked={opts.current.ignoreWhitespace} /> 空白の違いを無視</label>
  <label><input type="checkbox" bind:checked={opts.current.ignoreCase} /> 大文字・小文字を区別しない</label>
  {#if result.ok && (result.added || result.removed)}
    <span class="spacer"></span>
    <span class="summary">
      <span class="del">−{result.removed} 行</span>
      <span class="add">+{result.added} 行</span>
    </span>
  {/if}
</div>

<div class="diff-output">
  {#if !result.ok}
    <div class="empty-state">差分が大きすぎるため表示できません。</div>
  {:else if !a && !b}
    <div class="empty-state">2つのテキストを入力すると、ここに差分が表示されます。</div>
  {:else if !result.added && !result.removed}
    <div class="empty-state">差分はありません。</div>
  {:else if opts.current.view === 'split'}
    <table class="diff split">
      <colgroup><col class="ln" /><col /><col class="ln" /><col /></colgroup>
      <tbody>
        {#each items as item, i (i)}
          {#if item.kind === 'fold'}
            {@render fold(item.count, 4)}
          {:else}
            <tr>
              {@render side(item.a, item.kind === 'change' ? 'del' : '')}
              {@render side(item.b, item.kind === 'change' ? 'ins' : '')}
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  {:else}
    <table class="diff unified">
      <colgroup><col class="ln" /><col class="ln" /><col class="sign" /><col /></colgroup>
      <tbody>
        {#each unified as line, i (i)}
          {#if line.kind === 'fold'}
            {@render fold(line.count, 4)}
          {:else}
            <tr class={line.kind}>
              <td class="ln">{line.aNo ?? ''}</td>
              <td class="ln">{line.bNo ?? ''}</td>
              <td class="sign">{line.kind === 'del' ? '−' : line.kind === 'ins' ? '+' : ''}</td>
              <td class="code">{@render segs(line.segs)}</td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  {/if}
</div>

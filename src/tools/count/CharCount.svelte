<script lang="ts">
  import { tick } from 'svelte';
  import CopyButton from '../../lib/CopyButton.svelte';
  import { graphemes } from '../../lib/chars';
  import { measure } from '../../lib/count';
  import { Persisted } from '../../lib/persisted.svelte';
  import { SAMPLE_TEXT } from '../../lib/sampleText';
  import Details from './Details.svelte';
  import RenderView from './RenderView.svelte';

  const text = new Persisted('count.text', '');
  let textarea: HTMLTextAreaElement | undefined = $state();
  let selStart = $state(0);
  let selEnd = $state(0);

  const stats = $derived(measure(text.current));
  const selected = $derived(text.current.slice(selStart, selEnd));
  const selectedStats = $derived(selected ? measure(selected) : null);
  const gs = $derived(graphemes(text.current));
  const items = $derived([
    { label: '文字数', value: stats.chars, primary: true },
    { label: '改行を除く', value: stats.charsNoNewline },
    { label: '空白・改行を除く', value: stats.charsNoSpace },
    { label: '行数', value: stats.lines },
    { label: '単語数', value: stats.words },
    { label: 'バイト数 (UTF-8)', value: stats.bytes },
  ]);

  /** カーソル位置にある文字（書記素の番号）。カーソルが末尾なら直前の文字 */
  const caretIndex = $derived.by(() => {
    if (gs.length === 0) return null;
    let lo = 0;
    let hi = gs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (gs[mid].start <= selStart) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  });

  const fmt = (n: number) => n.toLocaleString('ja-JP');

  function updateSelection() {
    if (!textarea) return;
    selStart = textarea.selectionStart;
    selEnd = textarea.selectionEnd;
  }

  function onDocumentSelectionChange() {
    if (document.activeElement === textarea) updateSelection();
  }

  function pick(i: number) {
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(gs[i].start, gs[i].end);
    updateSelection();
  }

  /** テスト用の文字をカーソル位置に挿入し、挿入した範囲を選択する */
  async function insertSample() {
    const start = textarea?.selectionStart ?? text.current.length;
    const end = textarea?.selectionEnd ?? start;
    text.current = text.current.slice(0, start) + SAMPLE_TEXT + text.current.slice(end);
    await tick();
    textarea?.focus();
    textarea?.setSelectionRange(start, start + SAMPLE_TEXT.length);
    updateSelection();
  }

  function clear() {
    text.current = '';
    selStart = selEnd = 0;
    textarea?.focus();
  }
</script>

<svelte:document onselectionchange={onDocumentSelectionChange} />

<div class="stats">
  {#each items as item (item.label)}
    <div class="stat" class:primary={item.primary}>
      <div class="label">{item.label}</div>
      <div class="value">{fmt(item.value)}</div>
    </div>
  {/each}
</div>

<div class="toolbar">
  <span class="muted">
    {#if selectedStats}
      選択中: <strong>{fmt(selectedStats.chars)}</strong> 文字（空白・改行を除く {fmt(selectedStats.charsNoSpace)}）
    {:else}
      テキストの一部を選択すると、選択範囲の文字数も表示します
    {/if}
  </span>
  <span class="spacer"></span>
  <CopyButton text={text.current} small={false} primary />
  <button onclick={clear}>クリア</button>
</div>

<div class="grid-2 count-editor">
  <div class="field">
    <div class="field-head">
      <label for="count-input">テキスト</label>
      <button class="small" onclick={insertSample} title="見えない文字や絵文字など、数え方で差が出やすい文字をカーソル位置に挿入します">
        テスト用の文字を挿入
      </button>
    </div>
    <textarea
      id="count-input"
      class="tall"
      bind:this={textarea}
      bind:value={text.current}
      oninput={updateSelection}
      onselect={updateSelection}
      onclick={updateSelection}
      onkeyup={updateSelection}
      placeholder="ここにテキストを入力・貼り付け"
      spellcheck="false"
    ></textarea>
  </div>
  <RenderView {gs} {caretIndex} onpick={pick} />
</div>

<Details text={text.current} />

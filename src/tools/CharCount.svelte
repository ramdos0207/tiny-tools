<script lang="ts">
  import CopyButton from '../lib/CopyButton.svelte';
  import { measure } from '../lib/count';
  import { Persisted } from '../lib/persisted.svelte';

  const text = new Persisted('count.text', '');
  let textarea: HTMLTextAreaElement | undefined = $state();
  let selected = $state('');

  const stats = $derived(measure(text.current));
  const selectedStats = $derived(selected ? measure(selected) : null);
  const items = $derived([
    { label: '文字数', value: stats.chars, primary: true },
    { label: '改行を除く', value: stats.charsNoNewline },
    { label: '空白・改行を除く', value: stats.charsNoSpace },
    { label: '行数', value: stats.lines },
    { label: '単語数', value: stats.words },
    { label: 'バイト数 (UTF-8)', value: stats.bytes },
  ]);

  const fmt = (n: number) => n.toLocaleString('ja-JP');

  function updateSelection() {
    if (!textarea) return;
    selected = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
  }

  function clear() {
    text.current = '';
    selected = '';
    textarea?.focus();
  }
</script>

<svelte:document onselectionchange={updateSelection} />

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

<textarea
  class="tall"
  bind:this={textarea}
  bind:value={text.current}
  oninput={updateSelection}
  onselect={updateSelection}
  placeholder="ここにテキストを入力・貼り付け"
  aria-label="カウントするテキスト"
  spellcheck="false"
></textarea>

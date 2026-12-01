<script lang="ts">
  import { tick } from 'svelte';
  import CopyButton from '../../lib/CopyButton.svelte';
  import { graphemes } from '../../lib/chars';
  import { measure } from '../../lib/count';
  import { Persisted } from '../../lib/persisted.svelte';
  import { SAMPLE_TEXT } from '../../lib/sampleText';
  import Details from './Details.svelte';
  import Num from './Num.svelte';
  import RenderView from './RenderView.svelte';

  const text = new Persisted('count.text', '');
  let textarea: HTMLTextAreaElement | undefined = $state();
  let selStart = $state(0);
  let selEnd = $state(0);

  const stats = $derived(measure(text.current));
  const selected = $derived(text.current.slice(selStart, selEnd));
  const selectedStats = $derived(selected ? measure(selected) : null);
  const gs = $derived(graphemes(text.current));
  // 改行を CRLF で数えるかなど、カード間で共有する設定
  const settings = new Persisted('count.settings', {
    crlf: false,
    genkou: '400',
    pairHalfwidth: true,
    indent: false,
    ambiguousWide: true,
  });
  // 改行を CRLF で数えるときは、改行1つにつき1文字増える
  const crlfExtra = (s: { lines: number }) => (settings.current.crlf ? Math.max(0, s.lines - 1) : 0);
  const items = $derived([
    { label: '書記素数', value: stats.chars, sel: selectedStats?.chars, primary: true },
    {
      label: 'コードポイント数',
      value: stats.codePoints + crlfExtra(stats),
      sel: selectedStats && selectedStats.codePoints + crlfExtra(selectedStats),
    },
    {
      label: 'UTF-16 のコード単位数',
      value: stats.utf16Units + crlfExtra(stats),
      sel: selectedStats && selectedStats.utf16Units + crlfExtra(selectedStats),
    },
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

<!--
  幅が広いとき（1720px 以上）は「入力欄 | 主要ツール | 文字情報」の3カラム（主要ツールのカードはその中で3列）。
  それより狭いときは、ラッパー（count-tools / count-chars）を display: contents にして従来の並びに戻す。
  並びは app.css の grid-template-areas で決めている。
-->
<div class="count-layout">
  <div class="toolbar count-toolbar">
    <span class="muted">
      {#if selectedStats}
        選択中: <strong>{fmt(selectedStats.chars)}</strong> 文字（各欄は 選択範囲 / 全体）
      {/if}
    </span>
    <div class="count-actions">
      <CopyButton text={text.current} small={false} primary />
      <button onclick={clear}>クリア</button>
    </div>
  </div>

  <div class="field count-input">
    <div class="field-head">
      <label for="count-input">テキスト</label>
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
    <button class="small count-sample" onclick={insertSample}>テスト用の文字を挿入</button>
  </div>

  <div class="count-tools">
    <div class="stats">
      {#each items as item (item.label)}
        <div class="stat" class:primary={item.primary}>
          <div class="label">{item.label}</div>
          <div class="value"><Num value={item.value} sel={item.sel ?? null} /></div>
        </div>
      {/each}
    </div>
    <Details text={text.current} selected={selected || null} {stats} bind:settings={settings.current} />
  </div>

  <div class="count-chars">
    <RenderView {gs} {caretIndex} onpick={pick} />
  </div>
</div>

<script lang="ts">
  import { tick } from 'svelte';
  import CopyButton from '../../lib/CopyButton.svelte';
  import { Background } from '../../lib/background.svelte';
  import { graphemes } from '../../lib/chars';
  import { countGraphemes, measure } from '../../lib/count';
  import { NO_EXCLUDE, applyExclusions, findExclusions, markGraphemes, type ExcludeOptions } from '../../lib/exclude';
  import { NORM_FORMS, normalizeText, type NormForm } from '../../lib/normalize';
  import { Persisted } from '../../lib/persisted.svelte';
  import { SAMPLE_TEXT } from '../../lib/sampleText';
  import Details from './Details.svelte';
  import RenderView from './RenderView.svelte';

  const text = new Persisted('count.text', '');
  let textarea: HTMLTextAreaElement | undefined = $state();
  let selStart = $state(0);
  let selEnd = $state(0);

  // 広い画面では入力欄と表示欄の列をこの位置（ページの先頭からの距離）に貼り付け、ページをスクロールしても動かないようにする
  let layout: HTMLDivElement | undefined = $state();
  let layoutTop = $state(0);
  function measureLayoutTop() {
    if (layout) layoutTop = layout.getBoundingClientRect().top + window.scrollY;
  }
  $effect(() => {
    measureLayoutTop();
    // 見出しのフォントが読み込まれると高さが変わることがあるので、測り直す
    document.fonts.ready.then(measureLayoutTop);
  });

  // 「数えないもの」を除いた、実際に数える文字列。選択範囲も同じように除いてから数える
  const exclude = new Persisted<ExcludeOptions>('count.exclude', NO_EXCLUDE);
  const excludeItems: { key: keyof ExcludeOptions; label: string; example: string }[] = [
    { key: 'markdown', label: 'Markdown の記法', example: '# 見出し、**強調**、[リンク](https://…) など。リンクの文字は数える' },
    { key: 'html', label: 'HTML のタグ', example: '<p>・<br>・<!-- コメント --> など。&amp; などの文字参照は1文字として数える' },
    { key: 'url', label: 'URL', example: 'http:// か https:// で始まるもの' },
    { key: 'aozora', label: 'ルビ・注記（青空文庫形式）', example: '｜漢字《かんじ》、漢字《かんじ》、［＃改ページ］。《《傍点》》は中身を数える' },
    { key: 'pixiv', label: 'ルビ・タグ（pixiv 形式）', example: '[[rb:漢字 > かんじ]]、[newpage]、[chapter:見出し]、[[jumpuri:文字 > URL]] など' },
    { key: 'trim', label: '前後の空白・改行', example: 'テキスト全体の先頭と末尾にある空白・改行' },
  ];
  const edits = $derived(findExclusions(text.current, exclude.current));
  const excluded = $derived(edits.length ? applyExclusions(text.current, edits) : text.current);
  // 正規化して数えるときは、除いた後の文字列を正規化する（入力欄はそのまま）
  const normForm = new Persisted<NormForm | null>('count.normalize', null);
  const counted = $derived(normalizeText(excluded, normForm.current));
  const hasSelection = $derived(selStart < selEnd);
  const selected = $derived(
    hasSelection ? normalizeText(applyExclusions(text.current, edits, selStart, selEnd), normForm.current) : null,
  );
  // 正規化で変わる文字の数（入力欄全体について）
  const normChangesJob = new Background(
    'countNormalizeChanges',
    () => (normForm.current ? [text.current, normForm.current] : null),
    0,
  );
  // 数えるのは Web Worker で。計算が終わるまでは前の値を出しておく
  const statsJob = new Background('measure', () => [counted], measure(''));
  const selectedJob = new Background('measure', () => (selected === null ? null : [selected]), null);
  const stats = $derived(statsJob.current);
  const selectedStats = $derived(selectedJob.current);
  const gs = $derived(graphemes(text.current));
  const marks = $derived(markGraphemes(gs, edits));
  // 正規化すると文字数が変わることがあるので、除いた分は正規化する前の文字列で数える
  const excludedChars = $derived(edits.length ? gs.length - (normForm.current ? countGraphemes(excluded) : stats.chars) : 0);
  // 改行を CRLF で数えるかなど、カード間で共有する設定
  const settings = new Persisted('count.settings', {
    crlf: false,
    genkou: '400',
    pairHalfwidth: true,
    indent: false,
    ambiguousWide: true,
    readCpm: 300,
    readWpm: 150,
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

  /** 入力欄を正規化する（execCommand を使えるなら、元に戻せるように入力として置き換える） */
  async function normalizeInput() {
    const form = normForm.current;
    if (!form || !textarea) return;
    const next = text.current.normalize(form);
    if (next === text.current) return;
    textarea.focus();
    textarea.select();
    if (!document.execCommand('insertText', false, next)) text.current = next;
    await tick();
    textarea.setSelectionRange(0, 0);
    updateSelection();
  }

  function clear() {
    text.current = '';
    selStart = selEnd = 0;
    textarea?.focus();
  }
</script>

<svelte:document onselectionchange={onDocumentSelectionChange} />
<svelte:window onresize={measureLayoutTop} />

<!--
  幅が広いとき（1720px 以上）は「入力欄 | 主要ツール | 文字情報」の3カラム（主要ツールのカードはその中で3列）。
  主要ツールの列は下に伸ばしてページごとスクロールし、入力欄と文字情報の列は最初の位置に貼り付けて動かさない（sticky）。
  それより狭いときは、ラッパー（count-main / count-tools / count-chars）を display: contents にして従来の並びに戻す。
  並びは app.css の grid-template-areas で決めている。
-->
<div class="count-layout" bind:this={layout} style:--layout-top="{layoutTop}px">
  <div class="count-main">
    <div class="toolbar count-toolbar">
      <div class="count-actions">
        <CopyButton text={text.current} small={false} primary />
        <button onclick={clear}>クリア</button>
      </div>
    </div>

    <div class="field count-input">
      <div class="field-head">
        <label for="count-input">テキスト</label>
        <!-- 選択のたびに入力欄の位置が動かないよう、もともとある見出しの行に1行で収める（はみ出す分は省略） -->
        {#if selectedStats}
          <span class="count count-selection">
            選択中 <strong>{fmt(selectedStats.chars)}</strong> 文字（各欄は 選択範囲 / 全体）
          </span>
        {/if}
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
      <div class="count-exclude" role="group" aria-labelledby="count-exclude-label">
        <span id="count-exclude-label" class="count-exclude-label">数えないもの</span>
        {#each excludeItems as item (item.key)}
          <label class="check" title={item.example}><input type="checkbox" bind:checked={exclude.current[item.key]} />{item.label}</label>
        {/each}
        {#if edits.length}
          <p class="muted small">
            {#if excludedChars > 0}{fmt(excludedChars)} 文字分を数えていません。{/if}表示欄では取り消し線で示します
          </p>
        {/if}
      </div>
      <div class="count-exclude" role="group" aria-labelledby="count-normalize-label">
        <span id="count-normalize-label" class="count-exclude-label">正規化して数える</span>
        <div class="segmented" role="radiogroup" aria-labelledby="count-normalize-label">
          <label><input type="radio" bind:group={normForm.current} value={null} />しない</label>
          {#each NORM_FORMS as f (f.value)}
            <label title={f.hint}><input type="radio" bind:group={normForm.current} value={f.value} />{f.value}</label>
          {/each}
        </div>
        {#if normForm.current}
          <p class="muted small">
            {#if normChangesJob.current > 0}
              {normForm.current} で {fmt(normChangesJob.current)} 文字が変わります。数えるときだけ変えて、入力欄はそのままです
              <button class="small" onclick={normalizeInput}>入力欄を {normForm.current} にする</button>
            {:else}
              {normForm.current} にしても変わる文字はありません
            {/if}
          </p>
        {/if}
      </div>
    </div>
  </div>

  <div class="count-tools">
    <div class="stats">
      {#each items as item (item.label)}
        <div class="stat" class:primary={item.primary}>
          <div class="label">{item.label}</div>
          <!-- 「/ 全体」は数字の行の右端に出す（行を増やすと選択のたびに高さが変わって入力欄が動くため） -->
          <div class="value-row">
            <div class="value">
              {#if item.sel == null}{fmt(item.value)}{:else}<span class="num-sel">{fmt(item.sel)}</span>{/if}
            </div>
            {#if item.sel != null}<div class="stat-of">/ {fmt(item.value)}</div>{/if}
          </div>
        </div>
      {/each}
    </div>
    <Details text={counted} {selected} {stats} {selectedStats} bind:settings={settings.current} />
  </div>

  <div class="count-chars">
    <RenderView text={text.current} {gs} {marks} {caretIndex} onpick={pick} />
  </div>
</div>

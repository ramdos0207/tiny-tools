<script lang="ts">
  import { tick } from 'svelte';
  import CopyButton from '../../lib/CopyButton.svelte';
  import { Background } from '../../lib/background.svelte';
  import { flaggedCodePoints, graphemes } from '../../lib/chars';
  import { countGraphemes, lineRange, measure, splitSentenceSpans } from '../../lib/count';
  import { NO_EXCLUDE, applyExclusions, findExclusions, markGraphemes, type ExcludeOptions } from '../../lib/exclude';
  import { NORM_FORMS, normalizeText, type NormForm } from '../../lib/normalize';
  import { Persisted } from '../../lib/persisted.svelte';
  import { SAMPLE_TEXT } from '../../lib/sampleText';
  import Details from './Details.svelte';
  import RenderView from './RenderView.svelte';

  const text = new Persisted('count.text', '');
  let textarea: HTMLTextAreaElement | undefined = $state();
  let fileInput: HTMLInputElement | undefined = $state();
  let selStart = $state(0);
  let selEnd = $state(0);
  let dragDepth = $state(0);
  let fileError = $state('');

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
  // 表示欄のハイライト・ジャンプ用（元のテキスト全体に対して紛らわしい文字を探す）
  const rawConfusablesJob = new Background('findConfusables', () => [text.current], []);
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
    genkouCols: 20,
    genkouRows: 20,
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

  /** 入力欄の指定範囲を選択してスクロールする */
  function selectRange(start: number, end: number) {
    if (!textarea) return;
    textarea.setSelectionRange(start, end);
    // すでにフォーカスがあるとスクロールしないブラウザがあるため、一度外してから当て直す
    textarea.blur();
    textarea.focus();
    updateSelection();
  }

  function pick(i: number) {
    const g = gs[i];
    if (g) selectRange(g.start, g.end);
  }

  /** 候補の書記素番号から、現在の選択より後ろのものを順に選んで循環する */
  function jumpNextGrapheme(indices: number[]) {
    if (!indices.length) return;
    const cur = hasSelection ? (caretIndex ?? -1) : -1;
    const next = indices.find((i) => i > cur) ?? indices[0];
    pick(next);
  }

  function jumpToFlagged(cp?: number) {
    const indices: number[] = [];
    for (let i = 0; i < gs.length; i++) {
      const flagged = flaggedCodePoints(gs[i].text);
      if (cp === undefined ? flagged.length > 0 : flagged.includes(cp)) indices.push(i);
    }
    jumpNextGrapheme(indices);
  }

  function jumpToConfusable(key?: string) {
    const rows = rawConfusablesJob.current;
    if (key !== undefined) {
      const hit = rows.find((r) => r.key === key);
      if (hit) {
        jumpNextGrapheme(hit.positions);
        return;
      }
    }
    const all = new Set<number>();
    for (const r of rows) for (const p of r.positions) all.add(p);
    jumpNextGrapheme([...all].sort((a, b) => a - b));
  }

  function jumpToLine(lineNo: number) {
    const r = lineRange(text.current, lineNo);
    if (r) selectRange(r.start, r.end);
  }

  function jumpToLongestSentence(range: { start: number; end: number } | null, index: number) {
    if (!edits.length && !normForm.current && range) {
      selectRange(range.start, range.end);
      return;
    }
    const spans = splitSentenceSpans(text.current);
    if (!spans.length) return;
    const target = spans[index] ?? spans.reduce((a, b) => (b.length > a.length ? b : a));
    selectRange(target.start, target.end);
  }

  // ---------- ファイルのドラッグ＆ドロップ・読み込み ----------

  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const TEXT_EXT =
    /\.(?:txt|md|markdown|csv|tsv|json|xml|html?|css|m?js|cjs|tsx?|jsx|svelte|vue|ya?ml|toml|ini|tex|srt|vtt|log|rst|org|adoc|py|rs|go|rb|sh|sql|c|h|cpp|java|kt|swift)$/i;
  const BINARY_EXT =
    /\.(?:png|jpe?g|gif|webp|avif|ico|bmp|pdf|zip|gz|tar|7z|rar|mp3|wav|ogg|mp4|webm|mov|docx?|xlsx?|pptx?|exe|dll|so|wasm|bin|ttf|otf|woff2?)$/i;
  const BINARY_MIME =
    /^(?:image|audio|video)\/|application\/(?:pdf|zip|gzip|x-tar|octet-stream|vnd\.|msword|x-msdownload)/i;

  const isFileDrag = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

  async function loadTextFile(file: File) {
    fileError = '';
    if (file.size > MAX_FILE_BYTES) {
      fileError = 'ファイルが大きすぎます（10 MB まで）';
      return;
    }
    if (!TEXT_EXT.test(file.name) && (BINARY_EXT.test(file.name) || BINARY_MIME.test(file.type))) {
      fileError = 'テキストファイル（.txt・.md など）を読み込めます';
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      let decoded: string;
      try {
        decoded = new TextDecoder('utf-8', { fatal: true }).decode(buf);
      } catch {
        try {
          decoded = new TextDecoder('shift_jis').decode(buf);
        } catch {
          decoded = new TextDecoder('utf-8').decode(buf);
        }
      }
      text.current = decoded;
      selStart = selEnd = 0;
      await tick();
      textarea?.focus();
      textarea?.setSelectionRange(0, 0);
      updateSelection();
    } catch {
      fileError = 'ファイルを読み込めませんでした';
    }
  }

  function onDragEnter(e: DragEvent) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth++;
  }

  function onDragOver(e: DragEvent) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave(e: DragEvent) {
    if (!isFileDrag(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
  }

  function onDrop(e: DragEvent) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth = 0;
    const file = e.dataTransfer?.files[0];
    if (file) void loadTextFile(file);
  }

  function onFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void loadTextFile(file);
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
    fileError = '';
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
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="count-layout"
  bind:this={layout}
  style:--layout-top="{layoutTop}px"
  ondragenter={onDragEnter}
  ondragover={onDragOver}
  ondragleave={onDragLeave}
  ondrop={onDrop}
>
  <div class="count-main">
    <div class="toolbar count-toolbar">
      <div class="count-actions">
        <CopyButton text={text.current} small={false} primary />
        <button onclick={clear}>クリア</button>
      </div>
    </div>

    <div class="field count-input" class:drop-active={dragDepth > 0}>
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
        oninput={() => {
          fileError = '';
          updateSelection();
        }}
        onselect={updateSelection}
        onclick={updateSelection}
        onkeyup={updateSelection}
        placeholder="ここにテキストを入力・貼り付け（.txt / .md のドロップも可）"
        spellcheck="false"
      ></textarea>
      <div class="count-input-actions">
        <button class="small" onclick={() => fileInput?.click()}>ファイルを開く</button>
        <button class="small" onclick={insertSample}>テスト用の文字を挿入</button>
        <input
          type="file"
          class="sr-only"
          bind:this={fileInput}
          accept=".txt,.md,.markdown,.csv,.tsv,.json,.html,.htm,.xml,.yml,.yaml,.log,text/*"
          onchange={onFileChange}
        />
        {#if fileError}
          <span class="file-error warn-text">{fileError}</span>
        {/if}
      </div>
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
    <Details
      text={counted}
      {selected}
      {stats}
      {selectedStats}
      bind:settings={settings.current}
      onjumpLine={jumpToLine}
      onjumpLongestSentence={jumpToLongestSentence}
      onjumpFlagged={jumpToFlagged}
      onjumpConfusable={jumpToConfusable}
    />
  </div>

  <div class="count-chars">
    <RenderView
      text={text.current}
      {gs}
      {marks}
      {caretIndex}
      confusables={rawConfusablesJob.current}
      onpick={pick}
      onjumpFlagged={() => jumpToFlagged()}
      onjumpConfusable={() => jumpToConfusable()}
    />
  </div>
</div>

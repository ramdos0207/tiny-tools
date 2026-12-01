<script lang="ts">
  import { untrack } from 'svelte';
  import { Background } from '../../lib/background.svelte';
  import type { Grapheme } from '../../lib/chars';
  import type { ConfusableRow } from '../../lib/confusables';
  import { KANJI_CLASSES, type KanjiClass } from '../../lib/kanji';
  import { LineView } from '../../lib/lineView';
  import { POS_CATEGORIES, POS_LEGEND, posColors } from '../../lib/morph/posColor';
  import { Persisted } from '../../lib/persisted.svelte';
  import { RENDER_LIMIT, renderLines, type ColorMode } from '../../lib/renderText';
  import { JIS_CLASSES, loadJis, type Jis } from '../../lib/unicode/jis';
  import CharInfo from './CharInfo.svelte';

  let {
    text,
    gs,
    marks,
    caretIndex,
    confusables = [],
    onpick,
    onjumpFlagged,
    onjumpConfusable,
  }: {
    /** gs の元のテキスト */
    text: string;
    gs: Grapheme[];
    marks?: Uint8Array;
    caretIndex: number | null;
    confusables?: ConfusableRow[];
    onpick: (i: number) => void;
    onjumpFlagged?: () => void;
    onjumpConfusable?: () => void;
  } = $props();

  const colorMode = new Persisted<ColorMode>('count.colorMode', 'kanji');
  let box: HTMLDivElement | undefined = $state();
  let linesBox: HTMLDivElement | undefined = $state();
  let hoverIndex: number | null = $state(null);

  // 紛らわしい文字の位置 → 理由のマップ
  const confusableMap = $derived.by(() => {
    const map = new Map<number, string>();
    for (const r of confusables) {
      for (const p of r.positions) {
        const prev = map.get(p);
        map.set(p, prev ? `${prev}・${r.label}` : r.label);
      }
    }
    return map;
  });
  const confusableSet = $derived(new Set(confusableMap.keys()));

  // JIS 水準モードのときだけ JIS データを読み込む
  let jis: Jis | null = $state.raw(null);
  $effect(() => {
    if (colorMode.current === 'jis' && !jis) {
      loadJis().then(
        (j) => (jis = j),
        () => {},
      );
    }
  });
  const jisCountsJob = new Background('jisCounts', () => (colorMode.current === 'jis' ? [text] : null), null);

  // 表示する範囲のテキスト（トークン境界・品詞の色分けは表示範囲だけ計算する）
  const visibleText = $derived(gs.length > RENDER_LIMIT ? text.slice(0, gs[RENDER_LIMIT - 1].end) : text);
  const tokenModel = $derived(
    colorMode.current === 'token-o200k' ? 'o200k' : colorMode.current === 'token-gemma' ? 'gemma' : null,
  );
  const tokenJob = new Background('tokenHighlight', () => (tokenModel ? [tokenModel, visibleText] : null), undefined);
  const posJob = new Background('posHighlight', () => (colorMode.current === 'pos' ? [visibleText] : null), undefined);

  const lines = $derived(
    renderLines(gs, {
      colorMode: colorMode.current,
      marks,
      confusables: confusableSet,
      jis,
      tokenClasses: tokenJob.current?.classes ?? null,
      posClasses: posJob.current?.classes ?? null,
    }),
  );

  let view: LineView | null = null;
  /** DOM を更新するたびに増える（印やスクロールの effect を、更新のあとに動かし直すため） */
  let version = $state(0);

  // 変わった行だけを作り直す
  $effect(() => {
    const l = lines;
    if (!linesBox) return;
    view ??= new LineView(linesBox);
    view.update(l);
    untrack(() => version++);
  });
  const activeIndex = $derived(hoverIndex ?? caretIndex);

  const NO_KANJI: Record<KanjiClass, number> = { g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, g6: 0, sec: 0, jin: 0, out: 0 };
  const countsJob = new Background('renderCounts', () => [text], { kanji: NO_KANJI, flagged: 0 });
  const counts = $derived(countsJob.current);

  const confusableReason = $derived(activeIndex !== null ? (confusableMap.get(activeIndex) ?? null) : null);
  const posLabel = $derived.by(() => {
    if (colorMode.current !== 'pos' || !posJob.current || activeIndex === null) return null;
    const idx = posJob.current.classes[activeIndex];
    return idx ? posColors[POS_CATEGORIES[idx - 1]].label : null;
  });

  // 今見ている文字に印を付ける
  $effect(() => {
    void version;
    const i = activeIndex;
    const el = i === null ? null : view?.elementAt(i);
    el?.classList.add('cur');
    return () => el?.classList.remove('cur');
  });

  // 入力欄のカーソルが動いたら、レンダリング欄もその文字が見える位置までスクロールする
  $effect(() => {
    void version;
    const i = caretIndex;
    if (i === null || !box) return;
    const el = view?.elementAt(i);
    if (!el) return;
    // 行ごとの .line が offsetParent になるので、offsetTop ではなく表示欄の中での位置を測る
    const rect = el.getBoundingClientRect();
    const top = rect.top - box.getBoundingClientRect().top - box.clientTop + box.scrollTop;
    if (top < box.scrollTop || top + rect.height > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  });

  const indexOf = (e: Event) => view?.indexOf(e.target) ?? null;

  const fmt = (n: number) => n.toLocaleString('ja-JP');
</script>

<div class="field render-field">
  <div class="field-head render-head">
    <h2>表示</h2>
    <span class="count render-controls">
      {#if counts.flagged > 0}
        <button type="button" class="inline-jump warn-text" onclick={() => onjumpFlagged?.()}>
          見えない文字 {fmt(counts.flagged)}
        </button>
      {/if}
      {#if confusableMap.size > 0}
        <button type="button" class="inline-jump conf-text" onclick={() => onjumpConfusable?.()}>
          紛らわしい文字 {fmt(confusableMap.size)}
        </button>
      {/if}
      <select class="render-color-select" aria-label="色分け" bind:value={colorMode.current}>
        <option value="none">色分けなし</option>
        <option value="kanji">漢字（常用・学年）</option>
        <option value="jis">JIS 水準</option>
        <option value="token-o200k">トークン（o200k）</option>
        <option value="token-gemma">トークン（Gemma 4）</option>
        <option value="pos">品詞</option>
      </select>
    </span>
  </div>

  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_mouse_events_have_key_events -->
  <div
    class="render-view"
    bind:this={box}
    onmouseover={(e) => (hoverIndex = indexOf(e))}
    onmouseleave={() => (hoverIndex = null)}
    onclick={(e) => {
      const i = indexOf(e);
      if (i !== null) onpick(i);
    }}
  >
    <!-- 中身は LineView が直接書き換える（Svelte は触らない） -->
    <div bind:this={linesBox}></div>
    {#if gs.length > RENDER_LIMIT}
      <p class="truncated">先頭の {fmt(RENDER_LIMIT)} 文字だけ表示しています</p>
    {/if}
  </div>

  {#if colorMode.current === 'kanji'}
    <ul class="kanji-legend" aria-label="漢字の色分け">
      {#each KANJI_CLASSES as k (k.key)}
        <li><span class="swatch k-{k.key}"></span>{k.short}<span class="n">{fmt(counts.kanji[k.key])}</span></li>
      {/each}
    </ul>
  {:else if colorMode.current === 'jis'}
    {#if jisCountsJob.current}
      <ul class="kanji-legend" aria-label="JIS 水準の色分け">
        {#each JIS_CLASSES as k (k.key)}
          <li><span class="swatch j-{k.key}"></span>{k.short}<span class="n">{fmt(jisCountsJob.current[k.key])}</span></li>
        {/each}
      </ul>
    {:else}
      <p class="legend-note muted">読み込み中…</p>
    {/if}
  {:else if tokenModel}
    {#if tokenJob.current === undefined}
      <p class="legend-note muted">辞書を読み込み中…</p>
    {:else if tokenJob.current === null}
      <p class="legend-note warn-text">辞書を読み込めませんでした</p>
    {:else}
      <div class="kanji-legend" aria-label="トークン境界の色分け">
        <span class="token-swatches" aria-hidden="true">
          {#each [0, 1, 2, 3, 4] as k (k)}
            <span class="swatch tk-{k}"></span>
          {/each}
        </span>
        <span>
          {fmt(tokenJob.current.total)} トークン{#if gs.length > RENDER_LIMIT}（表示分）{/if}
        </span>
      </div>
    {/if}
  {:else if colorMode.current === 'pos'}
    {#if posJob.current === undefined}
      <p class="legend-note muted">辞書を読み込み中…</p>
    {:else if posJob.current === null}
      <p class="legend-note warn-text">辞書を読み込めませんでした</p>
    {:else}
      <ul class="kanji-legend" aria-label="品詞の色分け">
        {#each POS_LEGEND as g (g.key)}
          <li>
            <span class="swatch pos-swatch pos-{g.sample}"></span>{g.label}<span class="n"
              >{fmt(posJob.current.counts[g.key])}</span
            >
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<CharInfo {gs} index={activeIndex} {confusableReason} {posLabel} />

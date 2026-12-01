<script lang="ts">
  import { untrack } from 'svelte';
  import { Background } from '../../lib/background.svelte';
  import type { Grapheme } from '../../lib/chars';
  import { KANJI_CLASSES, type KanjiClass } from '../../lib/kanji';
  import { Persisted } from '../../lib/persisted.svelte';
  import { LineView } from '../../lib/lineView';
  import { RENDER_LIMIT, renderLines } from '../../lib/renderText';
  import CharInfo from './CharInfo.svelte';

  let {
    text,
    gs,
    marks,
    caretIndex,
    onpick,
  }: {
    /** gs の元のテキスト */
    text: string;
    gs: Grapheme[];
    marks?: Uint8Array;
    caretIndex: number | null;
    onpick: (i: number) => void;
  } = $props();

  const kanjiColor = new Persisted('count.kanjiColor', true);
  let box: HTMLDivElement | undefined = $state();
  let linesBox: HTMLDivElement | undefined = $state();
  let hoverIndex: number | null = $state(null);

  const lines = $derived(renderLines(gs, kanjiColor.current, marks));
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
  <div class="field-head">
    <h2>表示</h2>
    <span class="count">
      {#if counts.flagged > 0}
        <span class="warn-text">見えない文字 {fmt(counts.flagged)} 個</span>
      {/if}
      <label class="check"><input type="checkbox" bind:checked={kanjiColor.current} />漢字を色分け</label>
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

  {#if kanjiColor.current}
    <ul class="kanji-legend" aria-label="漢字の色分け">
      {#each KANJI_CLASSES as k (k.key)}
        <li><span class="swatch k-{k.key}"></span>{k.short}<span class="n">{fmt(counts.kanji[k.key])}</span></li>
      {/each}
    </ul>
  {/if}

</div>

<CharInfo {gs} index={activeIndex} />

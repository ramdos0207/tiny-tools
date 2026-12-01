<script lang="ts">
  import { flaggedCodePoints, type Grapheme } from '../../lib/chars';
  import { KANJI_CLASSES, kanjiClass, type KanjiClass } from '../../lib/kanji';
  import { Persisted } from '../../lib/persisted.svelte';
  import { RENDER_LIMIT, renderGraphemes } from '../../lib/renderText';
  import CharInfo from './CharInfo.svelte';

  let {
    gs,
    caretIndex,
    onpick,
  }: { gs: Grapheme[]; caretIndex: number | null; onpick: (i: number) => void } = $props();

  const kanjiColor = new Persisted('count.kanjiColor', true);
  let box: HTMLDivElement | undefined = $state();
  let hoverIndex: number | null = $state(null);

  const html = $derived(renderGraphemes(gs, kanjiColor.current));
  const activeIndex = $derived(hoverIndex ?? caretIndex);

  const counts = $derived.by(() => {
    const kanji: Record<KanjiClass, number> = { g1: 0, g2: 0, g3: 0, g4: 0, g5: 0, g6: 0, sec: 0, jin: 0, out: 0 };
    let flagged = 0;
    for (const { text } of gs) {
      const c = kanjiClass(text);
      if (c) kanji[c]++;
      flagged += flaggedCodePoints(text).length;
    }
    return { kanji, flagged };
  });

  // 今見ている文字に印を付ける
  $effect(() => {
    void html;
    const i = activeIndex;
    const el = i === null ? null : box?.querySelector(`[data-i="${i}"]`);
    el?.classList.add('cur');
    return () => el?.classList.remove('cur');
  });

  // 入力欄のカーソルが動いたら、レンダリング欄もその文字が見える位置までスクロールする
  $effect(() => {
    void html;
    const i = caretIndex;
    if (i === null || !box) return;
    const el = box.querySelector<HTMLElement>(`[data-i="${i}"]`);
    if (!el) return;
    const top = el.offsetTop;
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  });

  function indexOf(e: Event): number | null {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-i]');
    return el ? Number(el.dataset.i) : null;
  }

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
    {@html html}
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

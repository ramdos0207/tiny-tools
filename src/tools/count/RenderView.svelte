<script lang="ts">
  import { flaggedCodePoints, specialChar, type Grapheme } from '../../lib/chars';
  import { describeChar } from '../../lib/charInfo';
  import { KANJI_CLASSES, kanjiClass, type KanjiClass } from '../../lib/kanji';
  import { Persisted } from '../../lib/persisted.svelte';
  import { RENDER_LIMIT, renderGraphemes } from '../../lib/renderText';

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
  const detail = $derived(activeIndex !== null && activeIndex < gs.length ? describeChar(gs, activeIndex) : null);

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

  /** 見えない文字は、大きく表示しても分からないので略称で見せる */
  const glyph = $derived.by(() => {
    if (!detail) return null;
    const cps = detail.codePoints;
    if (detail.text === '\n') return { text: '↵', abbr: true };
    if (cps.length === 1 && specialChar(cps[0].cp)) return { text: specialChar(cps[0].cp)!.abbr, abbr: true };
    return { text: detail.text, abbr: false };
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

<div class="field">
  <div class="field-head">
    <h2>表示</h2>
    <span class="count">
      {#if counts.flagged > 0}
        <span class="warn-text">見えない文字が {fmt(counts.flagged)} 個あります</span>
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
    {#if gs.length === 0}
      <span class="placeholder">入力したテキストがここに表示されます。改行・空白・見えない文字に印が付きます</span>
    {:else}
      {@html html}
      {#if gs.length > RENDER_LIMIT}
        <p class="truncated">長いため、先頭の {fmt(RENDER_LIMIT)} 文字だけ表示しています</p>
      {/if}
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

<div class="char-info">
  {#if detail && glyph}
    <div class="glyph" class:abbr={glyph.abbr}>{glyph.text}</div>
    <dl>
      <div><dt>位置</dt><dd>{fmt(detail.line)} 行 {fmt(detail.col)} 文字目</dd></div>
      <div><dt>文字種</dt><dd>{detail.kind}{detail.kanji ? `・${detail.kanji}` : ''}</dd></div>
      <div>
        <dt>コード</dt>
        <dd>
          {#each detail.codePoints as c, k (k)}
            <span class="cp">{c.hex}{c.name ? ` ${c.name}` : ''}</span>
          {/each}
        </dd>
      </div>
      <div><dt>出現回数</dt><dd>{fmt(detail.occurrences)} 回</dd></div>
      <div><dt>UTF-8</dt><dd class="mono">{detail.utf8}</dd></div>
      <div><dt>UTF-16</dt><dd class="mono">{detail.utf16}</dd></div>
      <div>
        <dt>Shift_JIS</dt>
        <dd class="mono">
          {#if detail.sjis === undefined}
            <span class="muted">このブラウザでは調べられません</span>
          {:else if detail.sjis === null}
            <span class="warn-text">変換できない文字</span>
          {:else}
            {detail.sjis}
          {/if}
        </dd>
      </div>
      <div><dt>幅</dt><dd>{detail.width}</dd></div>
    </dl>
  {:else}
    <p class="muted">表示欄の文字にマウスを合わせるか、入力欄でカーソルを動かすと、その文字の情報を表示します</p>
  {/if}
</div>

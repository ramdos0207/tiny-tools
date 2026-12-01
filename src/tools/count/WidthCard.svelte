<script lang="ts">
  import { Background } from "../../lib/background.svelte";
  import { summarizeLines, type LineWidthSummary } from "../../lib/width";
  import Num from "./Num.svelte";

  let {
    text,
    selected = null,
    ambiguousWide = $bindable(),
    onjumpLine,
  }: {
    text: string;
    selected?: string | null;
    ambiguousWide: boolean;
    onjumpLine?: (lineNo: number) => void;
  } = $props();

  /** 表示幅はこのサイトの本文と同じ IBM Plex Sans (JP) で測る */
  const FAMILY = '"IBM Plex Sans Variable", "IBM Plex Sans JP", sans-serif';

  // 全角換算と等幅の桁数は Web Worker で計算する（等幅の桁数は Unicode のデータを読み込むまで出さない）
  const EMPTY: LineWidthSummary = { total: 0, max: 0, maxLine: 0 };
  const zenkakuJob = new Background("zenkaku", () => [text], EMPTY);
  const columnsJob = new Background(
    "columns",
    () => [text, ambiguousWide],
    null,
  );
  const selZenkakuJob = new Background(
    "zenkaku",
    () => (selected === null ? null : [selected]),
    null,
  );
  const selColumnsJob = new Background(
    "columns",
    () => (selected === null ? null : [selected, ambiguousWide]),
    null,
  );
  const zenkaku = $derived(zenkakuJob.current);
  const columns = $derived(columnsJob.current);
  const selZenkaku = $derived(selZenkakuJob.current);
  const selColumns = $derived(selColumnsJob.current);

  // 表示幅: canvas で測って「水」の送り幅で割る（CSS の ic 単位）。
  // フォントは文字に応じて分割読み込みされるので、読み込みが済んだら測り直す
  const ctx =
    typeof document !== "undefined"
      ? document.createElement("canvas").getContext("2d")
      : null;
  let fontsLoaded = $state(0);

  $effect(() => {
    const spec = `100px ${FAMILY}`;
    document.fonts
      .load(spec, text.slice(0, 5000) + "水")
      .then(() => fontsLoaded++);
  });

  function measureRic(s: string): LineWidthSummary | null {
    void fontsLoaded;
    if (!ctx) return null;
    ctx.font = `100px ${FAMILY}`;
    const unit = ctx.measureText("水").width;
    if (!unit) return null;
    return summarizeLines(s, (line) => ctx.measureText(line).width / unit);
  }
  const ric = $derived(measureRic(text));
  const selRic = $derived(selected !== null ? measureRic(selected) : null);

  const fmt = (n: number, digits = 0) =>
    n.toLocaleString("ja-JP", {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    });
</script>

{#snippet row(
  label: string,
  sub: string,
  w: LineWidthSummary | null,
  s: LineWidthSummary | null,
  unit: string,
  digits: number,
)}
  <dt>{label}<span class="sub">{sub}</span></dt>
  <dd>
    {#if w}
      <Num value={w.total} sel={s && s.total} {digits} /><span class="unit">
        {unit}
      </span>
    {:else}
      <span class="muted">…</span>
    {/if}
  </dd>
  {#if w && w.maxLine}
    <dd class="max">
      {#if onjumpLine}
        <button
          type="button"
          class="jump-link"
          onclick={() => onjumpLine(w.maxLine)}
        >
          最も長い行: {fmt(w.max, digits)}
          {unit}（{w.maxLine} 行目）
        </button>
      {:else}
        最も長い行: {fmt(w.max, digits)} {unit}（{w.maxLine} 行目）
      {/if}
    </dd>
  {/if}
{/snippet}

<section class="panel">
  <h2>幅</h2>
  <dl class="rows widths">
    {@render row("全角換算", "半角は 0.5 字", zenkaku, selZenkaku, "字", 1)}
    {@render row(
      "等幅の桁数",
      "全角・広い字は 2 桁",
      columns,
      selColumns,
      "桁",
      0,
    )}
    {@render row(
      "表示幅",
      "IBM Plex Sans・「水」の幅 = 1",
      ric,
      selRic,
      "ic",
      2,
    )}
  </dl>
  <div class="checks">
    <label class="check">
      <input type="checkbox" bind:checked={ambiguousWide} />幅が曖昧な文字（○ ※
      α など）を2桁にする
    </label>
  </div>
</section>

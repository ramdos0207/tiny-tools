<script lang="ts">
  import { hex, specialChar } from '../../lib/chars';
  import { Background } from '../../lib/background.svelte';
  import { breakdown, proseStats, type TextStats } from '../../lib/count';
  import CompressCard from './CompressCard.svelte';
  import DistinctCard from './DistinctCard.svelte';
  import KanaCard from './KanaCard.svelte';
  import MeterCard from './MeterCard.svelte';
  import Num from './Num.svelte';
  import PosCard from './PosCard.svelte';
  import QrCard from './QrCard.svelte';
  import ReadingCard from './ReadingCard.svelte';
  import TokenCard from './TokenCard.svelte';
  import WidthCard from './WidthCard.svelte';

  interface Settings {
    crlf: boolean;
    genkou: string;
    pairHalfwidth: boolean;
    indent: boolean;
    ambiguousWide: boolean;
    readCpm: number;
    readWpm: number;
  }

  let {
    text,
    selected = null,
    stats,
    selectedStats = null,
    settings = $bindable(),
  }: {
    text: string;
    selected?: string | null;
    stats: TextStats;
    selectedStats?: TextStats | null;
    settings: Settings;
  } = $props();

  const genkouPresets = [
    { value: '400', label: '400字', cols: 20, rows: 20 },
    { value: '200', label: '200字', cols: 20, rows: 10 },
  ];

  // 並びは analysis.ts の legacy の戻り値と同じ
  const legacyEncodings = [
    { label: 'Shift_JIS', sub: 'Windows-31J（CP932）' },
    { label: 'JIS', sub: 'ISO-2022-JP' },
    { label: 'EUC-JP', sub: '' },
  ];
  const preset = $derived(genkouPresets.find((p) => p.value === settings.genkou) ?? genkouPresets[0]);
  const genkouOpts = $derived({
    cols: preset.cols,
    rows: preset.rows,
    pairHalfwidth: settings.pairHalfwidth,
    indent: settings.indent,
  });

  // 重い計算は Web Worker で。全体の値と選択範囲の値（選択していないときは null）を別々に計算する
  const ZERO = { bytes: 0, unencodable: 0 };
  const legacyJob = new Background('legacy', () => [text], [ZERO, ZERO, ZERO]);
  const bdJob = new Background('breakdown', () => [text], breakdown(''));
  const proseJob = new Background('proseStats', () => [text], proseStats(''));
  const genkouJob = new Background('genkou', () => [text, genkouOpts], { lines: 0, pages: 0, lastPageLines: 0, filledCells: 0 });
  const selLegacyJob = new Background('legacy', () => (selected === null ? null : [selected]), null);
  const selBdJob = new Background('breakdown', () => (selected === null ? null : [selected]), null);
  const selProseJob = new Background('proseStats', () => (selected === null ? null : [selected]), null);
  const selGenkouJob = new Background('genkou', () => (selected === null ? null : [selected, genkouOpts]), null);
  // 形態素解析は「形態素・品詞」と「読み・打鍵数」のカードで共有する（undefined は辞書を読み込み中、null は読み込めなかった）
  const morphJob = new Background('morph', () => [text], undefined);
  const selMorphJob = new Background('morph', () => (selected === null ? null : [selected]), null);
  const confusableJob = new Background('findConfusables', () => [text], []);
  const selConfusableJob = new Background('findConfusables', () => (selected === null ? null : [selected]), null);

  const legacy = $derived(legacyEncodings.map((e, i) => ({ ...e, count: legacyJob.current[i] })));
  const unencodable = $derived(legacy.filter((e) => e.count && e.count.unencodable > 0));
  const bd = $derived(bdJob.current);
  const prose = $derived(proseJob.current);
  const genkou = $derived(genkouJob.current);

  // 改行を CRLF で数えるときは、改行1つにつき1文字（UTF-16 なら2バイト）増える
  const newlines = (s: TextStats) => (settings.crlf ? Math.max(0, s.lines - 1) : 0);
  const extra = $derived(newlines(stats));

  // 選択範囲について数えた値（選択していないときや、まだ計算が終わっていないときは null）
  const sel = $derived.by(() => {
    const [s, p, l, b, g] = [selectedStats, selProseJob.current, selLegacyJob.current, selBdJob.current, selGenkouJob.current];
    if (selected === null || !s || !p || !l || !b || !g) return null;
    return { stats: s, prose: p, extra: newlines(s), legacyCounts: l, bd: b, genkou: g };
  });

  // 並びは全体の内訳に合わせる。選択中は割合と棒を選択範囲について出す
  // （文字種の判定は前の文字に左右されるので、選択範囲にだけ現れる行も念のため足す）
  const kindRows = $derived.by(() => {
    const selN = new Map(sel?.bd.rows.map((r) => [r.key, r.n]));
    const rows = bd.rows.map((r) => ({ ...r, sel: sel ? (selN.get(r.key) ?? 0) : null }));
    for (const r of sel?.bd.rows ?? []) if (!bd.rows.some((t) => t.key === r.key)) rows.push({ ...r, n: 0, sel: r.n });
    const shown = (r: { n: number; sel: number | null }) => r.sel ?? r.n;
    const total = rows.reduce((a, r) => a + shown(r), 0);
    // 表示している数（選択中なら選択範囲の数）の多い順。同数なら breakdown の並び順のまま（sort は安定）
    rows.sort((a, b) => shown(b) - shown(a));
    return rows.map((r) => ({ ...r, ratio: total ? shown(r) / total : 0 }));
  });

  const flaggedRows = $derived.by(() => {
    const counts = new Map([...bd.flagged].map(([cp, n]) => [cp, { n, sel: sel ? 0 : null }]));
    for (const [cp, n] of sel?.bd.flagged ?? []) {
      const c = counts.get(cp);
      if (c) c.sel = n;
      else counts.set(cp, { n: 0, sel: n });
    }
    return [...counts].map(([cp, c]) => ({ cp, ...c, info: specialChar(cp) })).sort((a, b) => b.n - a.n);
  });

  // 前後の文字との組み合わせで紛らわしい文字（用字の混在など）
  const confusableRows = $derived.by(() => {
    const selRows = selected === null ? null : selConfusableJob.current;
    const selN = new Map(selRows?.map((r) => [r.key, r.n]));
    const rows = confusableJob.current.map((r) => ({ ...r, sel: selRows ? (selN.get(r.key) ?? 0) : null }));
    for (const r of selRows ?? []) if (!rows.some((t) => t.key === r.key)) rows.push({ ...r, n: 0, sel: r.n });
    return rows;
  });

  const fmt = (n: number, digits = 0) =>
    n.toLocaleString('ja-JP', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  const pct = (r: number) => `${(r * 100).toFixed(1)}%`;

  // カードの並び順。列の数は置かれた場所の幅で決め、i 番目のカードを i mod 列数 の列に積む
  const cards = [
    countsCard, widthCard, bytesCard, meterCard, readingCard, tokenCard, kanaCard, genkouCard,
    proseCard, compressCard, qrCard, distinctCard, posCard, flaggedCard, kindsCard,
  ];
  /** この幅以上で2列・3列にする */
  const COLUMN_BREAKPOINTS = [560, 840];
  let panelsWidth = $state(0);
  const columns = $derived.by(() => {
    const n = 1 + COLUMN_BREAKPOINTS.filter((w) => panelsWidth >= w).length;
    return Array.from({ length: n }, (_, c) => cards.filter((_, i) => i % n === c));
  });
</script>

<!--
  カードは上の順に並べる。列ごとに縦に積み（行で揃えると、低いカードの下に不揃いな隙間ができるため）、
  n 列のときは i 番目のカードを i mod n 列目に置く。カードを足すときは cards に1つ足すだけでいい。
  中身が伸びるカード（品詞・見えない文字・文字種の内訳）は最後のほうに置き、伸びても他のカードが動かないようにする。
-->
{#snippet countsCard()}
  <section class="panel">
    <h2>文字数・単語数</h2>
    <dl class="rows">
      <dt>改行を除く</dt>
      <dd><Num value={stats.charsNoNewline} sel={sel && sel.stats.charsNoNewline} /></dd>
      <dt>空白・改行を除く</dt>
      <dd><Num value={stats.charsNoSpace} sel={sel && sel.stats.charsNoSpace} /></dd>
      <dt>記号・空白・改行を除く</dt>
      <dd><Num value={stats.charsNoSpacePunct} sel={sel && sel.stats.charsNoSpacePunct} /></dd>
      <dt>行数</dt>
      <dd><Num value={stats.lines} sel={sel && sel.stats.lines} /></dd>
      <dt>単語数</dt>
      <dd><Num value={stats.words} sel={sel && sel.stats.words} /></dd>
      <dt>単語数（空白区切り）</dt>
      <dd><Num value={stats.spaceWords} sel={sel && sel.stats.spaceWords} /></dd>
    </dl>
  </section>
{/snippet}

{#snippet widthCard()}
  <WidthCard {text} {selected} bind:ambiguousWide={settings.ambiguousWide} />
{/snippet}

{#snippet bytesCard()}
  <section class="panel">
    <h2>バイト数</h2>
    <dl class="rows">
      <dt>UTF-8</dt>
      <dd><Num value={stats.utf8Bytes + extra} sel={sel && sel.stats.utf8Bytes + sel.extra} /></dd>
      <dt>UTF-16<span class="sub">BOM なし</span></dt>
      <dd><Num value={stats.utf16Bytes + extra * 2} sel={sel && sel.stats.utf16Bytes + sel.extra * 2} /></dd>
      {#each legacy as e, i (e.label)}
        {@const s = sel?.legacyCounts[i]}
        <dt>{e.label}{#if e.sub}<span class="sub">{e.sub}</span>{/if}</dt>
        <dd>
          {#if e.count}
            <Num value={e.count.bytes + extra} sel={s ? s.bytes + sel!.extra : null} />
          {:else}
            —
          {/if}
        </dd>
      {/each}
    </dl>
    {#if !legacy[0].count}
      <p class="note">このブラウザでは Shift_JIS・JIS・EUC-JP を数えられません</p>
    {:else if unencodable.length}
      <p class="note warn-text">
        変換できない文字があります（{unencodable.map((e) => `${e.label} ${fmt(e.count!.unencodable)} 個`).join('・')}）。「?」1バイトとして数えています
      </p>
    {/if}
    <label class="check"><input type="checkbox" bind:checked={settings.crlf} />改行を CRLF で数える</label>
  </section>
{/snippet}

{#snippet meterCard()}
  <MeterCard {text} {selected} genkou={genkouOpts} />
{/snippet}

{#snippet readingCard()}
  <ReadingCard {text} {selected} bind:charsPerMinute={settings.readCpm} bind:wordsPerMinute={settings.readWpm} />
{/snippet}

{#snippet tokenCard()}
  <TokenCard {text} {selected} />
{/snippet}

{#snippet kanaCard()}
  <KanaCard morph={morphJob.current} sel={selMorphJob.current} />
{/snippet}

{#snippet posCard()}
  <PosCard morph={morphJob.current} sel={selMorphJob.current} />
{/snippet}

{#snippet compressCard()}
  <CompressCard {text} {selected} />
{/snippet}

{#snippet qrCard()}
  <QrCard {text} {selected} />
{/snippet}

{#snippet distinctCard()}
  <DistinctCard {text} {selected} />
{/snippet}

{#snippet genkouCard()}
  <section class="panel">
    <h2>原稿用紙</h2>
    <div class="segmented" role="radiogroup" aria-label="原稿用紙の種類">
      {#each genkouPresets as p (p.value)}
        <label><input type="radio" bind:group={settings.genkou} value={p.value} />{p.label}</label>
      {/each}
    </div>
    <p class="big-result">
      <strong><Num value={genkou.pages} sel={sel && sel.genkou.pages} /></strong> 枚
      {#if genkou.pages > 0}
        <span class="muted">（最後の1枚は <Num value={genkou.lastPageLines} sel={sel && sel.genkou.lastPageLines} /> 行目まで）</span>
      {/if}
    </p>
    <p class="muted small">
      {preset.cols}字×{preset.rows}行で全 <Num value={genkou.lines} sel={sel && sel.genkou.lines} /> 行・文字の入ったマス
      <Num value={genkou.filledCells} sel={sel && sel.genkou.filledCells} />
    </p>
    <div class="checks">
      <label class="check"><input type="checkbox" bind:checked={settings.pairHalfwidth} />半角英数字は1マスに2文字</label>
      <label class="check"><input type="checkbox" bind:checked={settings.indent} />段落の頭を1マス下げる</label>
    </div>
  </section>
{/snippet}

{#snippet proseCard()}
  <section class="panel">
    <h2>文章</h2>
    <dl class="rows">
      <dt>文の数</dt>
      <dd><Num value={prose.sentences} sel={sel && sel.prose.sentences} /></dd>
      <dt>段落数<span class="sub">空行を除く</span></dt>
      <dd><Num value={prose.paragraphs} sel={sel && sel.prose.paragraphs} /></dd>
      <dt>1文の平均の長さ</dt>
      <dd><Num value={prose.avgSentence} sel={sel && sel.prose.avgSentence} digits={1} /></dd>
      <dt>いちばん長い文</dt>
      <dd><Num value={prose.maxSentence} sel={sel && sel.prose.maxSentence} /></dd>
    </dl>
  </section>
{/snippet}

{#snippet flaggedCard()}
  <section class="panel">
    <h2>見えない文字・紛らわしい文字</h2>
    {#if flaggedRows.length || confusableRows.length}
      <ul class="flagged">
        {#each flaggedRows as r (r.cp)}
          <li>
            <span class="badge">{r.info?.abbr ?? hex(r.cp)}</span>
            <span class="mono">{hex(r.cp)}</span>
            <span>{r.info?.name ?? '未割り当て・書式用の文字'}</span>
            <span class="n">× <Num value={r.n} sel={r.sel} /></span>
          </li>
        {/each}
        {#each confusableRows as r (r.key)}
          <li>
            <span class="badge confusable">{r.text}</span>
            <span class="mono">{hex(r.cp)}</span>
            <span>{r.label}</span>
            <span class="n">× <Num value={r.n} sel={r.sel} /></span>
          </li>
        {/each}
      </ul>
      {#if flaggedRows.length}
        <p class="note">赤い印のクリックで選択</p>
      {/if}
    {:else}
      <p class="muted">なし</p>
    {/if}
  </section>
{/snippet}

{#snippet kindsCard()}
  <section class="panel">
    <h2>文字種の内訳</h2>
    {#if kindRows.length}
      <ul class="kinds">
        {#each kindRows as r (r.key)}
          <li>
            <span class="label">{r.label}</span>
            <span class="n"><Num value={r.n} sel={r.sel} /></span>
            <span class="pct">{pct(r.ratio)}</span>
            <div class="bar" aria-hidden="true"><div class="fill" style:width="{r.ratio * 100}%"></div></div>
          </li>
        {/each}
      </ul>
      <p class="note">改行は除く</p>
    {:else}
      <p class="muted">—</p>
    {/if}
  </section>
{/snippet}

<div class="count-panels" bind:clientWidth={panelsWidth}>
  <div class="panel-cols" style:--cols={columns.length}>
    {#each columns as col, c (c)}
      <div class="panel-col">
        {#each col as card (card)}
          {@render card()}
        {/each}
      </div>
    {/each}
  </div>
</div>

<script lang="ts">
  import { hex, specialChar } from '../../lib/chars';
  import { breakdown, measure, normalizeNewlines, proseStats, type TextStats } from '../../lib/count';
  import { simulateGenkou } from '../../lib/genkou';
  import { countEucJp, countIso2022Jp, countSjis } from '../../lib/japaneseEncodings';
  import { X_LIMIT, X_PREMIUM_LIMIT, countX } from '../../lib/twitter';
  import Num from './Num.svelte';
  import WidthCard from './WidthCard.svelte';

  interface Settings {
    crlf: boolean;
    genkou: string;
    pairHalfwidth: boolean;
    indent: boolean;
    ambiguousWide: boolean;
  }

  let {
    text,
    selected = null,
    stats,
    settings = $bindable(),
  }: { text: string; selected?: string | null; stats: TextStats; settings: Settings } = $props();

  const genkouPresets = [
    { value: '400', label: '400字', cols: 20, rows: 20 },
    { value: '200', label: '200字', cols: 20, rows: 10 },
  ];

  const x = $derived(countX(text));
  const legacyEncodings = [
    { label: 'Shift_JIS', sub: 'Windows-31J（CP932）', count: countSjis },
    { label: 'JIS', sub: 'ISO-2022-JP', count: countIso2022Jp },
    { label: 'EUC-JP', sub: '', count: countEucJp },
  ];
  const legacy = $derived(legacyEncodings.map((e) => ({ ...e, count: e.count(text) })));
  const unencodable = $derived(legacy.filter((e) => e.count && e.count.unencodable > 0));
  const bd = $derived(breakdown(text));
  const prose = $derived(proseStats(text));
  const preset = $derived(genkouPresets.find((p) => p.value === settings.genkou) ?? genkouPresets[0]);
  const genkouOf = (s: string) =>
    simulateGenkou(s, {
      cols: preset.cols,
      rows: preset.rows,
      pairHalfwidth: settings.pairHalfwidth,
      indent: settings.indent,
    });
  const genkou = $derived(genkouOf(text));

  // 改行を CRLF で数えるときは、改行1つにつき1文字（UTF-16 なら2バイト）増える
  const extra = $derived(settings.crlf ? bd.kinds.newline : 0);

  // 選択範囲について数えた値（選択していないときは null）
  const sel = $derived.by(() => {
    if (!selected) return null;
    const legacyCounts = legacyEncodings.map((e) => e.count(selected));
    return {
      stats: measure(selected),
      prose: proseStats(selected),
      extra: settings.crlf ? normalizeNewlines(selected).split('\n').length - 1 : 0,
      legacyCounts,
      x: countX(selected),
      bd: breakdown(selected),
      genkou: genkouOf(selected),
    };
  });

  // 並びは全体の内訳に合わせる。選択中は割合と棒を選択範囲について出す
  // （文字種の判定は前の文字に左右されるので、選択範囲にだけ現れる行も念のため足す）
  const kindRows = $derived.by(() => {
    const selN = new Map(sel?.bd.rows.map((r) => [r.key, r.n]));
    const rows = bd.rows.map((r) => ({ ...r, sel: sel ? (selN.get(r.key) ?? 0) : null }));
    for (const r of sel?.bd.rows ?? []) if (!bd.rows.some((t) => t.key === r.key)) rows.push({ ...r, n: 0, sel: r.n });
    const shown = (r: { n: number; sel: number | null }) => r.sel ?? r.n;
    const total = rows.reduce((a, r) => a + shown(r), 0);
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

  const fmt = (n: number, digits = 0) =>
    n.toLocaleString('ja-JP', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  const pct = (r: number) => `${(r * 100).toFixed(1)}%`;
</script>

<!-- 選択中は「選択範囲 / 全体」を出し、棒と残り・オーバーは選択範囲の値で出す -->
{#snippet meter(label: string, value: number, selValue: number | null, max: number, caption: string)}
  {@const shown = selValue ?? value}
  {@const over = shown > max}
  <div class="meter">
    <div class="meter-head">
      <span class="meter-label">{label}</span>
      <span class="meter-value">
        {#if selValue === null}
          <strong class:over>{fmt(value)}</strong> / {fmt(max)}
        {:else}
          <strong class="num-sel" class:over>{fmt(selValue)}</strong> / {fmt(value)}
        {/if}
      </span>
    </div>
    <div class="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={shown}>
      <div class="fill" class:over style:width="{Math.min(100, (shown / max) * 100)}%"></div>
    </div>
    <div class="meter-foot">
      <span>{caption}</span>
      <span class="rest" class:over>{over ? `${fmt(shown - max)} オーバー` : `残り ${fmt(max - shown)}`}</span>
    </div>
  </div>
{/snippet}

<!--
  カードは列ごとに縦に積む（行で揃えると、低いカードの下に不揃いな隙間ができるため）。
  中身が伸びるカード（文字種の内訳・見えない文字）は列の一番下に置き、伸びても他のカードが動かないようにする。
  2列のときは3列目（幅・原稿用紙）を下の段に横並びにする。並びは app.css の .panel-cols で決めている。
-->
<div class="count-panels">
  <div class="panel-cols">
    <div class="panel-col">
      <section class="panel">
        <h2>文字数・単語数</h2>
        <dl class="rows">
          <dt>改行を除く</dt>
          <dd><Num value={stats.charsNoNewline} sel={sel && sel.stats.charsNoNewline} /></dd>
          <dt>空白・改行を除く<span class="sub">全角スペース・タブも除く</span></dt>
          <dd><Num value={stats.charsNoSpace} sel={sel && sel.stats.charsNoSpace} /></dd>
          <dt>記号・空白・改行を除く</dt>
          <dd><Num value={stats.charsNoSpacePunct} sel={sel && sel.stats.charsNoSpacePunct} /></dd>
          <dt>行数<span class="sub">空行も含む</span></dt>
          <dd><Num value={stats.lines} sel={sel && sel.stats.lines} /></dd>
          <dt>単語数<span class="sub">日本語も単語に区切る</span></dt>
          <dd><Num value={stats.words} sel={sel && sel.stats.words} /></dd>
          <dt>単語数（空白区切り）</dt>
          <dd><Num value={stats.spaceWords} sel={sel && sel.stats.spaceWords} /></dd>
        </dl>
      </section>
      <section class="panel">
        <h2>文章</h2>
        <dl class="rows">
          <dt>文の数</dt>
          <dd><Num value={prose.sentences} sel={sel && sel.prose.sentences} /></dd>
          <dt>段落数<span class="sub">空行でない行の数</span></dt>
          <dd><Num value={prose.paragraphs} sel={sel && sel.prose.paragraphs} /></dd>
          <dt>1文の平均の長さ<span class="sub">空白を除いた文字数</span></dt>
          <dd><Num value={prose.avgSentence} sel={sel && sel.prose.avgSentence} digits={1} /></dd>
          <dt>いちばん長い文</dt>
          <dd><Num value={prose.maxSentence} sel={sel && sel.prose.maxSentence} /></dd>
        </dl>
      </section>
      <section class="panel">
        <h2>見えない文字・紛らわしい文字</h2>
        {#if flaggedRows.length}
          <ul class="flagged">
            {#each flaggedRows as r (r.cp)}
              <li>
                <span class="badge">{r.info?.abbr ?? hex(r.cp)}</span>
                <span class="mono">{hex(r.cp)}</span>
                <span>{r.info?.name ?? '未割り当て・書式用の文字'}</span>
                <span class="n">× <Num value={r.n} sel={r.sel} /></span>
              </li>
            {/each}
          </ul>
          <p class="note">表示欄の赤い印をクリックすると、入力欄で選択します</p>
        {:else}
          <p class="muted">なし</p>
        {/if}
      </section>
    </div>
    <div class="panel-col">
      <section class="panel">
        <h2>X（旧Twitter）</h2>
        {@render meter('通常', x.weighted, sel && sel.x.weighted, X_LIMIT, '全角のみなら140字、半角のみなら280字')}
        {@render meter('X Premium', x.weighted, sel && sel.x.weighted, X_PREMIUM_LIMIT, '全角のみなら12,500字')}
        <p class="note">URL は長さによらず 23 として数える{#if x.urls}（URL {x.urls} 件）{/if}</p>
      </section>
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
    </div>
    <div class="panel-col">
      <WidthCard {text} {selected} bind:ambiguousWide={settings.ambiguousWide} />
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
    </div>
  </div>
</div>

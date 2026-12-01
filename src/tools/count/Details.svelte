<script lang="ts">
  import { KIND_LABELS, hex, specialChar, type CharKind } from '../../lib/chars';
  import { breakdown, countVariants, proseStats } from '../../lib/count';
  import { simulateGenkou } from '../../lib/genkou';
  import { Persisted } from '../../lib/persisted.svelte';
  import { X_LIMIT, X_PREMIUM_LIMIT, countX } from '../../lib/twitter';

  let { text }: { text: string } = $props();

  const genkouPresets = [
    { value: '400', label: '400字（20×20）', cols: 20, rows: 20 },
    { value: '200', label: '200字（20×10）', cols: 20, rows: 10 },
  ];

  const settings = new Persisted('count.settings', {
    crlf: false,
    genkou: '400',
    pairHalfwidth: true,
    indent: false,
  });

  const x = $derived(countX(text));
  const v = $derived(countVariants(text));
  const bd = $derived(breakdown(text));
  const prose = $derived(proseStats(text));
  const preset = $derived(genkouPresets.find((p) => p.value === settings.current.genkou) ?? genkouPresets[0]);
  const genkou = $derived(
    simulateGenkou(text, {
      cols: preset.cols,
      rows: preset.rows,
      pairHalfwidth: settings.current.pairHalfwidth,
      indent: settings.current.indent,
    }),
  );

  // 改行を CRLF で数えるときは、改行1つにつき1文字（UTF-16 なら2バイト）増える
  const extra = $derived(settings.current.crlf ? bd.kinds.newline : 0);

  const kindRows = $derived.by(() => {
    const keys = Object.keys(KIND_LABELS).filter((k) => k !== 'newline') as CharKind[];
    const total = keys.reduce((a, k) => a + bd.kinds[k], 0);
    return keys
      .map((k) => ({ key: k, label: KIND_LABELS[k], n: bd.kinds[k], ratio: total ? bd.kinds[k] / total : 0 }))
      .filter((r) => r.n > 0);
  });

  const flaggedRows = $derived(
    [...bd.flagged].map(([cp, n]) => ({ cp, n, info: specialChar(cp) })).sort((a, b) => b.n - a.n),
  );

  const fmt = (n: number, digits = 0) =>
    n.toLocaleString('ja-JP', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  const pct = (r: number) => `${(r * 100).toFixed(1)}%`;
</script>

{#snippet meter(label: string, value: number, max: number, caption: string)}
  {@const over = value > max}
  <div class="meter" class:over>
    <div class="meter-head">
      <span class="meter-label">{label}</span>
      <span class="meter-value"><strong>{fmt(value)}</strong> / {fmt(max)}</span>
    </div>
    <div class="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div class="fill" style:width="{Math.min(100, (value / max) * 100)}%"></div>
    </div>
    <div class="meter-foot">
      <span>{caption}</span>
      <span class="rest">{over ? `${fmt(value - max)} オーバー` : `残り ${fmt(max - value)}`}</span>
    </div>
  </div>
{/snippet}

<div class="count-panels">
  {#if flaggedRows.length}
    <section class="panel">
      <h2>見えない文字・紛らわしい文字</h2>
      <ul class="flagged">
        {#each flaggedRows as r (r.cp)}
          <li>
            <span class="badge">{r.info?.abbr ?? hex(r.cp)}</span>
            <span class="mono">{hex(r.cp)}</span>
            <span>{r.info?.name ?? '未割り当て・書式用の文字'}</span>
            <span class="n">× {fmt(r.n)}</span>
          </li>
        {/each}
      </ul>
      <p class="note">表示欄では赤い印の付いた位置にあります。印をクリックすると、入力欄でその文字を選択します。</p>
    </section>
  {/if}
  <section class="panel">
    <h2>X（旧Twitter）</h2>
    {@render meter('通常のポスト', x.weighted, X_LIMIT, '全角のみなら140字、半角のみなら280字')}
    {@render meter('X Premium の長文ポスト', x.weighted, X_PREMIUM_LIMIT, '全角のみなら12,500字')}
    <p class="note">
      X と同じ重み付けで数えています。日本語・全角記号は 2、半角英数字は 1、絵文字は種類を問わず 2、URL
      は長さに関係なく 23 です。
      {#if x.urls || x.emoji}
        <br />このテキストには URL が {x.urls} 件、絵文字が {x.emoji} 個あります。
      {/if}
    </p>
  </section>

  <section class="panel">
    <h2>数え方のちがい</h2>
    <dl class="rows">
      <dt>書記素数<span class="sub">見た目の1文字を1と数える</span></dt>
      <dd>{fmt(v.graphemes)}</dd>
      <dt>コードポイント数<span class="sub">Unicode の文字の数</span></dt>
      <dd>{fmt(v.codePoints)}</dd>
      <dt>JavaScript の length<span class="sub">UTF-16 のコード単位の数</span></dt>
      <dd>{fmt(v.utf16Units)}</dd>
      <dt>半角=1・全角=2<span class="sub">半角 {fmt(v.halfChars)}・全角 {fmt(v.fullChars)}、改行は除く</span></dt>
      <dd>{fmt(v.halfFull)}</dd>
      <dt>3:5 換算<span class="sub">半角を全角の 0.6 字として数える</span></dt>
      <dd>{fmt(v.ratio35, 1)}</dd>
    </dl>
  </section>

  <section class="panel">
    <h2>バイト数</h2>
    <dl class="rows">
      <dt>UTF-8</dt>
      <dd>{fmt(v.utf8Bytes + extra)}</dd>
      <dt>UTF-16<span class="sub">BOM なし</span></dt>
      <dd>{fmt(v.utf16Bytes + extra * 2)}</dd>
      <dt>Shift_JIS<span class="sub">Windows-31J（CP932）</span></dt>
      <dd>{v.sjis ? fmt(v.sjis.bytes + extra) : '—'}</dd>
    </dl>
    {#if v.sjis && v.sjis.unencodable > 0}
      <p class="note warn-text">
        Shift_JIS に変換できない文字が {fmt(v.sjis.unencodable)} 個あります（1バイトの「?」になるものとして数えています）
      </p>
    {:else if !v.sjis}
      <p class="note">このブラウザでは Shift_JIS のバイト数を調べられません</p>
    {/if}
    <label class="check"><input type="checkbox" bind:checked={settings.current.crlf} />改行を CRLF（2バイト）で数える</label>
  </section>

  <section class="panel">
    <h2>原稿用紙</h2>
    <div class="segmented" role="radiogroup" aria-label="原稿用紙の種類">
      {#each genkouPresets as p (p.value)}
        <label><input type="radio" bind:group={settings.current.genkou} value={p.value} />{p.label}</label>
      {/each}
    </div>
    <p class="big-result">
      <strong>{fmt(genkou.pages)}</strong> 枚
      {#if genkou.pages > 0}
        <span class="muted">（最後の1枚は {genkou.lastPageLines} 行目まで）</span>
      {/if}
    </p>
    <p class="muted small">全 {fmt(genkou.lines)} 行・文字の入ったマス {fmt(genkou.filledCells)}</p>
    <div class="checks">
      <label class="check"><input type="checkbox" bind:checked={settings.current.pairHalfwidth} />半角英数字は1マスに2文字</label>
      <label class="check"><input type="checkbox" bind:checked={settings.current.indent} />段落の頭を1マス下げる</label>
    </div>
    <p class="note">
      段落ごとに新しい行から書き始めます。行頭に来る句読点・閉じかっこは前の行の最後のマスに入れ、行末に来る開きかっこは次の行に送ります。
    </p>
  </section>

  <section class="panel">
    <h2>文字種の内訳</h2>
    {#if kindRows.length}
      <table class="kinds">
        <tbody>
          {#each kindRows as r (r.key)}
            <tr>
              <th scope="row">{r.label}</th>
              <td class="n">{fmt(r.n)}</td>
              <td class="bar-cell"><div class="bar"><div class="fill" style:width="{r.ratio * 100}%"></div></div></td>
              <td class="pct">{pct(r.ratio)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="note">改行は除いています。割合は改行以外の文字に対するものです。</p>
    {:else}
      <p class="muted">テキストを入力すると表示します</p>
    {/if}
  </section>

  <section class="panel">
    <h2>文章</h2>
    <dl class="rows">
      <dt>文の数<span class="sub">「。」「！」「？」などで区切る</span></dt>
      <dd>{fmt(prose.sentences)}</dd>
      <dt>段落数<span class="sub">空行でない行の数</span></dt>
      <dd>{fmt(prose.paragraphs)}</dd>
      <dt>1文の平均の長さ<span class="sub">空白を除いた文字数</span></dt>
      <dd>{fmt(prose.avgSentence, 1)}</dd>
      <dt>いちばん長い文</dt>
      <dd>{fmt(prose.maxSentence)}</dd>
    </dl>
  </section>

</div>

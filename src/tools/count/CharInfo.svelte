<script lang="ts">
  import { onMount } from 'svelte';
  import { hex, specialChar, type Grapheme } from '../../lib/chars';
  import { describeChar } from '../../lib/charInfo';
  import { loadIvd, vsNumber, type Ivd } from '../../lib/unicode/ivd';
  import { JIS_LEVEL_LABELS, loadJis, type Jis } from '../../lib/unicode/jis';
  import {
    ALIAS_TYPES,
    BIDI_LABELS,
    EAW_LABELS,
    GC_LABELS,
    SCRIPT_LABELS,
    loadUcd,
    parseDecomposition,
    type Ucd,
  } from '../../lib/unicode/ucd';

  let {
    gs,
    index,
    confusableReason = null,
    posLabel = null,
  }: {
    gs: Grapheme[];
    index: number | null;
    confusableReason?: string | null;
    posLabel?: string | null;
  } = $props();

  let ucd: Ucd | null = $state.raw(null);
  let ivd: Ivd | null = $state.raw(null);
  let jis: Jis | null = $state.raw(null);
  let failed = $state(false);

  onMount(() => {
    loadUcd().then((u) => (ucd = u), () => (failed = true));
    loadIvd().then((v) => (ivd = v), () => (failed = true));
    loadJis().then((j) => (jis = j), () => (failed = true));
  });

  const detail = $derived(index !== null && index < gs.length ? describeChar(gs, index) : null);
  const cpProps = $derived(ucd && detail ? detail.codePoints.map((c) => ucd!.lookup(c.cp)) : null);

  /** IVD の情報: IVS（U+E0100〜U+E01EF）なら全体の一覧と登録内容、漢字だけなら登録一覧 */
  const ivs = $derived.by(() => {
    if (!detail || !ivd) return null;
    const base = detail.variation?.base ?? detail.codePoints[0].cp;
    const variants = ivd.variants(base);
    const sel = detail.variation?.selector ?? null;
    const selector = sel !== null && sel >= 0xe0100 && sel <= 0xe01ef ? sel : null;
    if (!variants.length && selector === null) return null;
    return { base, selector, variants, current: variants.find((v) => v.vs === selector) ?? null };
  });

  /** JIS X 0213 の水準・JIS X 0212 の補助漢字。どちらにもない漢字は「なし」、漢字以外で表にないものは出さない */
  const jisLabels = $derived.by(() => {
    if (!detail || !jis) return null;
    const { x0213, x0212 } = jis.lookup(detail.text);
    const out: { label: string; code: string }[] = [];
    if (x0213) out.push({ label: x0213.level ? JIS_LEVEL_LABELS[x0213.level] : 'JIS X 0213 の非漢字', code: x0213.code });
    if (x0212) out.push({ label: x0212.kanji ? '補助漢字' : '補助非漢字', code: x0212.code });
    if (!out.length && !/^\p{Script=Han}/u.test(detail.text)) return null;
    return out;
  });

  /** 見えない文字は、大きく表示しても分からないので略称で見せる */
  const glyph = $derived.by(() => {
    if (!detail) return null;
    const cps = detail.codePoints;
    if (detail.text === '\n') return { text: '↵', abbr: true };
    if (cps.length === 1 && specialChar(cps[0].cp)) return { text: specialChar(cps[0].cp)!.abbr, abbr: true };
    return { text: detail.text, abbr: false };
  });

  const fmt = (n: number) => n.toLocaleString('ja-JP');
  /** 1文字だけ見せる。見えない文字は略称、結合文字は点線の丸（◌）に載せる */
  const show = (cp: number) => {
    if (specialChar(cp)) return specialChar(cp)!.abbr;
    const s = String.fromCodePoint(cp);
    return /^\p{M}$/u.test(s) ? '\u25CC' + s : s;
  };
  const vsLabel = (cp: number) => `VS${vsNumber(cp)}`;
</script>

<div class="char-info">
  {#if detail && glyph}
    <div class="glyph" class:abbr={glyph.abbr}>{glyph.text}</div>
    <div class="char-info-body">
      <dl class="info-grid">
        <div><dt>位置</dt><dd>{fmt(detail.line)} 行 {fmt(detail.col)} 文字目</dd></div>
        <div><dt>文字種</dt><dd>{detail.kind}{detail.kanji ? `・${detail.kanji}` : ''}</dd></div>
        {#if posLabel}
          <div><dt>品詞</dt><dd>{posLabel}</dd></div>
        {/if}
        {#if confusableReason}
          <div><dt>紛らわしい文字</dt><dd class="conf-text">{confusableReason}</dd></div>
        {/if}
        <div><dt>幅</dt><dd>{detail.width}</dd></div>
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
        {#if jisLabels}
          <div>
            <dt>JIS 水準</dt>
            <dd>
              {#each jisLabels as j, k (k)}
                {#if k > 0}・{/if}{j.label}（<span class="mono">{j.code}</span>）
              {:else}
                <span class="muted">
                  第1〜第4水準・補助漢字のどれにもない漢字{#if detail.sjis}（Windows-31J の拡張漢字にはある）{/if}
                </span>
              {/each}
            </dd>
          </div>
        {/if}
        <div><dt>HTML</dt><dd class="mono">{detail.html}</dd></div>
        <div><dt>JavaScript</dt><dd class="mono">{detail.js}</dd></div>
        <div><dt>URL</dt><dd class="mono">{detail.url ?? '（エンコードできません）'}</dd></div>
        {#each detail.normalized as n (n.form)}
          <div><dt>{n.form}</dt><dd><span class="mono">{n.hex}</span>（{n.text}）</dd></div>
        {/each}
      </dl>

      {#if ivs}
        <section class="ivs">
          <h3>
            {#if ivs.selector !== null}
              異体字シーケンス <span class="mono">{hex(ivs.base)} {hex(ivs.selector)}</span>（{String.fromCodePoint(ivs.base)} の {vsLabel(ivs.selector)}）
            {:else}
              この字の異体字シーケンス（IVD）
            {/if}
          </h3>
          {#if ivs.selector !== null}
            {#if ivs.current}
              <p>
                {#each ivs.current.entries as e, k (k)}
                  {#if k > 0}・{/if}<strong>{e.collection}</strong> の <span class="mono">{e.id}</span>
                {/each}
                として登録されています
              </p>
            {:else}
              <p class="warn-text">IVD {ivd?.version} に登録されていないシーケンスです</p>
            {/if}
          {/if}
          {#if ivs.variants.length}
            <table class="ivs-table">
              <tbody>
                {#each ivs.variants as v (v.vs)}
                  <tr class:current={v.vs === ivs.selector}>
                    <th scope="row">{vsLabel(v.vs)}</th>
                    <td class="ivs-glyph">{String.fromCodePoint(ivs.base, v.vs)}</td>
                    <td>
                      {#each v.entries as e, k (k)}
                        <span class="ivs-entry">{e.collection} <span class="mono">{e.id}</span></span>
                      {/each}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
            <p class="muted small">フォントが IVS に対応していないと字形は変わりません</p>
          {/if}
        </section>
      {/if}

      {#if failed}
        <p class="warn-text">Unicode のデータを読み込めませんでした</p>
      {:else if !cpProps}
        <p class="muted">読み込み中…</p>
      {:else}
        {#each cpProps as p, k (k)}
          <section class="cp-card">
            <h3>
              <span class="mono">{hex(p.cp)}</span>
              {#if detail.codePoints.length > 1}<span class="cp-char">{show(p.cp)}</span>{/if}
              <span class="cp-name">{p.name ?? p.label ?? ''}</span>
            </h3>
            <dl class="info-grid">
              <div><dt>一般カテゴリ</dt><dd>{GC_LABELS[p.gc] ?? p.gc} ({p.gc})</dd></div>
              <div><dt>用字</dt><dd>{SCRIPT_LABELS[p.script] ?? p.script}{SCRIPT_LABELS[p.script] ? ` (${p.script})` : ''}</dd></div>
              <div><dt>ブロック</dt><dd>{p.block ?? '—'}</dd></div>
              <div><dt>追加された版</dt><dd>{p.age ? `Unicode ${p.age}` : '—'}</dd></div>
              <div><dt>東アジアの幅</dt><dd>{EAW_LABELS[p.eaw] ?? p.eaw}</dd></div>
              <div><dt>双方向クラス</dt><dd>{p.bidi ? `${BIDI_LABELS[p.bidi] ?? p.bidi} (${p.bidi})` : '—'}</dd></div>
              {#if p.ccc}
                <div><dt>結合クラス</dt><dd>{p.ccc}</dd></div>
              {/if}
              {#if p.decomposition}
                {@const d = parseDecomposition(p.decomposition)}
                <div>
                  <dt>分解</dt>
                  <dd>{d.kind}: <span class="mono">{d.cps.map(hex).join(' ')}</span>（{d.cps.map(show).join('')}）</dd>
                </div>
              {/if}
              {#if p.numeric}
                <div><dt>数値</dt><dd>{p.numeric}</dd></div>
              {/if}
              {#if p.upper !== null}
                <div><dt>大文字</dt><dd><span class="mono">{hex(p.upper)}</span>（{show(p.upper)}）</dd></div>
              {/if}
              {#if p.lower !== null}
                <div><dt>小文字</dt><dd><span class="mono">{hex(p.lower)}</span>（{show(p.lower)}）</dd></div>
              {/if}
              {#each p.aliases as a, j (j)}
                <div><dt>{ALIAS_TYPES[a.type] ?? a.type}</dt><dd>{a.alias}</dd></div>
              {/each}
              {#if detail.codePoints[k].name}
                <div><dt>説明</dt><dd>{detail.codePoints[k].name}</dd></div>
              {/if}
            </dl>
          </section>
        {/each}
        <p class="muted small">Unicode {ucd?.version} / IVD {ivd?.version} / JIS X 0213:2004・JIS X 0212</p>
      {/if}
    </div>
  {:else}
    <p class="muted">文字にマウスを合わせるか、入力欄でカーソルを置くと表示します</p>
  {/if}
</div>

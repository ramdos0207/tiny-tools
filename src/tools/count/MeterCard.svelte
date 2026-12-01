<script lang="ts">
  import { Background } from '../../lib/background.svelte';
  import type { GenkouOptions } from '../../lib/genkou';
  import { COUNT_METHODS, LIMIT_PRESETS, resolveMeter, type MeterConfig } from '../../lib/limits';
  import { Persisted } from '../../lib/persisted.svelte';
  import Meter from './Meter.svelte';

  let {
    text,
    selected = null,
    genkou,
  }: { text: string; selected?: string | null; genkou: GenkouOptions } = $props();

  const meter = new Persisted<MeterConfig>('count.meter', { preset: 'x', max: 400, min: null, method: 'graphemes' });

  const r = $derived(resolveMeter(meter.current));
  const valueJob = new Background('countBy', () => [r.method, text, genkou], 0);
  const selJob = new Background('countBy', () => (selected === null ? null : [r.method, selected, genkou]), null);
  const value = $derived(valueJob.current);
  const sel = $derived(selJob.current);
  const pages = (n: number) => Math.ceil(n / (genkou.cols * genkou.rows)).toLocaleString('ja-JP');
  const caption = $derived(
    r.method === 'genkou' ? `${r.note}。${genkou.cols}字×${genkou.rows}行で ${pages(value)} 枚` : r.note,
  );

  /** 「自分で設定」に切り替えたときは、それまでのプリセットの上限と数え方を引き継ぐ */
  function changePreset(preset: string) {
    const m = meter.current;
    const prev = LIMIT_PRESETS.find((p) => p.id === m.preset);
    if (preset === 'custom' && prev) {
      m.max = prev.max;
      m.method = prev.method;
      m.min = null;
    }
    m.preset = preset;
  }
</script>

<section class="panel">
  <h2>文字数メーター</h2>
  <Meter label={r.label} {value} {sel} max={r.max} min={r.min} {caption} digits={r.method === 'zenkaku' ? 1 : 0}>
    {#snippet head()}
      <select class="meter-pick" aria-label="メーターの種類" value={meter.current.preset} onchange={(e) => changePreset(e.currentTarget.value)}>
        <option value="custom">自分で設定</option>
        {#each LIMIT_PRESETS as p (p.id)}
          <option value={p.id}>{p.name}</option>
        {/each}
      </select>
    {/snippet}
    {#if meter.current.preset === 'custom'}
      <div class="meter-custom">
        <label>上限<input type="number" min="1" bind:value={meter.current.max} /></label>
        <label>下限<input type="number" min="0" bind:value={meter.current.min} placeholder="なし" /></label>
        <label>
          数え方
          <select bind:value={meter.current.method}>
            {#each COUNT_METHODS as c (c.value)}
              <option value={c.value}>{c.label}</option>
            {/each}
          </select>
        </label>
      </div>
    {/if}
  </Meter>
  {#if r.method === 'genkou'}
    <p class="note">マス目の設定（半角英数字・段落の頭の字下げ）は「原稿用紙」カードと共通です</p>
  {/if}
</section>

<script lang="ts">
  import { Background } from '../../lib/background.svelte';
  import { Persisted } from '../../lib/persisted.svelte';
  import { qrSize, type EcLevel, type QrVersions } from '../../lib/qr';
  import Num from './Num.svelte';

  let { text, selected = null }: { text: string; selected?: string | null } = $props();

  const ecl = new Persisted<EcLevel>('count.qrEcl', 'M');
  const levels: { value: EcLevel; hint: string }[] = [
    { value: 'L', hint: '復元能力 約 7%' },
    { value: 'M', hint: '復元能力 約 15%' },
    { value: 'Q', hint: '復元能力 約 25%' },
    { value: 'H', hint: '復元能力 約 30%' },
  ];

  const job = new Background('qr', () => [text], null as QrVersions | null);
  const selJob = new Background('qr', () => (selected === null ? null : [selected]), null);

  /** バージョン。null は入らない、'unencodable' は Shift_JIS にできない、undefined はまだ数えていない */
  type Fit = number | null | 'unencodable' | undefined;
  const pick = (v: QrVersions | null, key: 'utf8' | 'sjis'): Fit => {
    if (!v) return undefined;
    const r = v[key];
    return r ? r[ecl.current] : 'unencodable';
  };
  const rows = $derived([
    { label: 'UTF-8', all: pick(job.current, 'utf8'), sel: pick(selJob.current, 'utf8') },
    { label: 'Shift_JIS', all: pick(job.current, 'sjis'), sel: pick(selJob.current, 'sjis') },
  ]);
  const empty = $derived((selected ?? text) === '');
  const selecting = $derived(selected !== null);
</script>

<section class="panel">
  <h2>QR コード</h2>
  <dl class="rows">
    {#each rows as r (r.label)}
      <!-- 表示しているほう（選択中なら選択範囲）の値 -->
      {@const v = selecting ? r.sel : r.all}
      <dt>{r.label}</dt>
      <dd>
        {#if empty}
          —
        {:else if v === undefined}
          <span class="muted">…</span>
        {:else if v === 'unencodable'}
          <span class="dd-note">Shift_JIS にできない字があります</span>
        {:else if v === null}
          <span class="unit">入らない</span>
        {:else}
          <span class="unit">バージョン</span>
          <Num value={selecting && typeof r.all === 'number' ? r.all : v} sel={selecting && typeof r.all === 'number' ? v : null} />
        {/if}
      </dd>
      {#if !empty && typeof v === 'number'}
        <dd class="max">{qrSize(v)}×{qrSize(v)} マス</dd>
      {/if}
    {/each}
  </dl>
  <div class="segmented" role="radiogroup" aria-label="誤り訂正レベル">
    {#each levels as l (l.value)}
      <label title={l.hint}><input type="radio" bind:group={ecl.current} value={l.value} />{l.value}</label>
    {/each}
  </div>
</section>

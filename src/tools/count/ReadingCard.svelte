<script lang="ts">
  import { Background } from '../../lib/background.svelte';
  import { formatDuration, readingSeconds } from '../../lib/reading';

  let {
    text,
    selected = null,
    charsPerMinute = $bindable(),
    wordsPerMinute = $bindable(),
  }: { text: string; selected?: string | null; charsPerMinute: number; wordsPerMinute: number } = $props();

  const unitsJob = new Background('readingUnits', () => [text], { chars: 0, words: 0 });
  const selUnitsJob = new Background('readingUnits', () => (selected === null ? null : [selected]), null);
  const units = $derived(unitsJob.current);
  const selUnits = $derived(selUnitsJob.current);
  const seconds = $derived(readingSeconds(units, charsPerMinute, wordsPerMinute));
  const selSeconds = $derived(selUnits && readingSeconds(selUnits, charsPerMinute, wordsPerMinute));

  // 読み方ごとの目安（日本語 字/分・英語 語/分）。数値を手で変えて、どれにも当てはまらないときは未選択になる
  const modes = [
    { key: 'aloud', label: '音読', cpm: 300, wpm: 150 },
    { key: 'silent', label: '黙読', cpm: 500, wpm: 250 },
    { key: 'speed', label: '速読', cpm: 1000, wpm: 500 },
  ];
  const mode = $derived(modes.find((m) => m.cpm === charsPerMinute && m.wpm === wordsPerMinute)?.key ?? null);
  function pick(m: (typeof modes)[number]) {
    charsPerMinute = m.cpm;
    wordsPerMinute = m.wpm;
  }
  const fmt = (n: number) => n.toLocaleString('ja-JP');
</script>

<section class="panel">
  <h2>読む時間</h2>
  <p class="big-result">
    {#if selSeconds === null}
      約 <strong>{formatDuration(seconds)}</strong>
    {:else}
      約 <strong class="num-sel">{formatDuration(selSeconds)}</strong>
      <span class="num-of">/ {formatDuration(seconds)}</span>
    {/if}
  </p>
  <div class="segmented" role="radiogroup" aria-label="読み方">
    {#each modes as m (m.key)}
      <label><input type="radio" name="reading-mode" checked={mode === m.key} onchange={() => pick(m)} />{m.label}</label>
    {/each}
  </div>
  <div class="reading-speed">
    <label><input type="number" min="1" step="10" bind:value={charsPerMinute} />字/分</label>
    <label><input type="number" min="1" step="10" bind:value={wordsPerMinute} />語/分（英語）</label>
  </div>
  <p class="note">
    空白・改行を除いた {fmt((selUnits ?? units).chars)} 字{#if (selUnits ?? units).words}と英単語 {fmt((selUnits ?? units).words)} 語{/if}で計算
  </p>
</section>

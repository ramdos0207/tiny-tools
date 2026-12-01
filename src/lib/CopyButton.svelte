<script lang="ts">
  let {
    text,
    small = true,
    primary = false,
  }: { text: string; small?: boolean; primary?: boolean } = $props();

  let status = $state<'idle' | 'copied' | 'failed'>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => () => clearTimeout(timer));

  function copyFallback(value: string): boolean {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.top = '0';
    el.style.left = '0';
    el.style.opacity = '0';
    document.body.append(el);
    el.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      el.remove();
      prev?.focus({ preventScroll: true });
    }
  }

  async function copy() {
    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = copyFallback(text);
      }
    } else {
      ok = copyFallback(text);
    }
    status = ok ? 'copied' : 'failed';
    clearTimeout(timer);
    timer = setTimeout(() => (status = 'idle'), 1500);
  }
</script>

<button class={{ small, primary }} onclick={copy} disabled={!text}>
  {status === 'copied' ? 'コピーしました' : status === 'failed' ? 'コピーできません' : 'コピー'}
</button>

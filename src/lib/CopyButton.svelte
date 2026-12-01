<script lang="ts">
  let {
    text,
    small = true,
    primary = false,
  }: { text: string; small?: boolean; primary?: boolean } = $props();

  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    await navigator.clipboard.writeText(text);
    copied = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 1500);
  }
</script>

<button class={{ small, primary }} onclick={copy} disabled={!text}>{copied ? 'コピーしました' : 'コピー'}</button>

<script lang="ts">
  import { tools } from './lib/tools';
  import Home from './Home.svelte';

  // #/<tool-id> 形式のハッシュでルーティングする（静的ホスティングでそのまま動く）
  let hash = $state(location.hash);
  const current = $derived(tools.find((t) => hash === `#/${t.id}`));

  $effect(() => {
    document.title = current ? `${current.name} | tiny-tools` : 'tiny-tools';
  });

  function onHashChange() {
    hash = location.hash;
    window.scrollTo(0, 0);
  }
</script>

<svelte:window onhashchange={onHashChange} />

<header class="site-header">
  <a class="brand" href="#/">tiny-tools</a>
  <nav>
    {#each tools as tool (tool.id)}
      <a href="#/{tool.id}" aria-current={current === tool ? 'page' : undefined}>{tool.name}</a>
    {/each}
  </nav>
</header>

<main class="container" class:wide={current?.wide}>
  {#if current}
    {@const ToolComponent = current.component}
    <h1>{current.name}</h1>
    <ToolComponent />
  {:else}
    <Home />
  {/if}
</main>

<footer class="site-footer" class:wide={current?.wide}>
  <a href="./THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener">サードパーティのライセンス</a>
</footer>

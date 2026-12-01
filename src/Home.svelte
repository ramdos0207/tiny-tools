<script lang="ts">
  import { tools } from './lib/tools';
</script>

<h1>tiny-tools</h1>
<p class="lead">ブラウザだけで完結する小さなツール集。入力したテキストはどこにも送信されません。</p>

<div class="cards">
  {#each tools as tool (tool.id)}
    <a class="card" href="#/{tool.id}">
      <h2>{tool.name}</h2>
      <p>{tool.description}</p>
    </a>
  {/each}
</div>

<p class="home-footer">
  <a href="./THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener">サードパーティのライセンス</a>
</p>

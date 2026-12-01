// レンダリング欄の DOM を、行ごとの差分で更新する。
// 前回の HTML と比べて、先頭から同じ行・末尾から同じ行はそのまま残し、そのあいだの行だけを作り直す。
// 入力欄で1か所を書き換えたときは、ふつう1〜数行だけの作り直しで済む。

import type { RenderedLines } from './renderText';

export class LineView {
  #container: HTMLElement;
  #lines: HTMLElement[] = [];
  #html: string[] = [];
  #starts: number[] = [];
  #template = document.createElement('template');

  constructor(container: HTMLElement) {
    this.#container = container;
  }

  update({ html, starts }: RenderedLines) {
    const prev = this.#html;
    const max = Math.min(prev.length, html.length);
    let head = 0;
    while (head < max && prev[head] === html[head]) head++;

    // 末尾から同じ行を数える。表示は先頭の RENDER_LIMIT 文字までなので、途中を書き換えると
    // 最後の1〜2行（途中で切れた行）だけ変わることがある。その分はずらして揃え、いちばん長く一致する揃え方を選ぶ
    let tail = 0;
    let dropPrev = 0;
    let dropNext = 0;
    for (let dp = 0; dp <= 2 && dp <= prev.length - head; dp++) {
      for (let dn = 0; dn <= 2 && dn <= html.length - head; dn++) {
        const limit = Math.min(prev.length - dp, html.length - dn) - head;
        let t = 0;
        while (t < limit && prev[prev.length - dp - 1 - t] === html[html.length - dn - 1 - t]) t++;
        if (t > tail) [tail, dropPrev, dropNext] = [t, dp, dn];
      }
    }
    if (tail === 0) dropPrev = dropNext = 0;

    // 行の並び: [head 行は残す][作り直す][tail 行は残す][最後の dropPrev 行 → dropNext 行に作り直す]
    const lines = this.#lines;
    const tailStart = prev.length - dropPrev - tail;
    const kept = lines.slice(tailStart, prev.length - dropPrev);
    for (const el of lines.slice(head, tailStart)) el.remove();
    for (const el of lines.slice(prev.length - dropPrev)) el.remove();
    // #build で作った行は template の中にあるので、まとめて差し込む
    const middle = this.#build(html.slice(head, html.length - dropNext - tail));
    this.#container.insertBefore(this.#template.content, kept[0] ?? null);
    const last = this.#build(html.slice(html.length - dropNext));
    this.#container.append(this.#template.content);
    this.#lines = [...lines.slice(0, head), ...middle, ...kept, ...last];

    this.#html = html;
    this.#starts = starts;
  }

  /** 元のテキストでの書記素の番号から、その文字の要素を探す */
  elementAt(i: number): HTMLElement | null {
    const line = this.#lineOf(i);
    if (line < 0) return null;
    return (this.#lines[line].children[i - this.#starts[line]] as HTMLElement | undefined) ?? null;
  }

  /** イベントの対象の文字が、元のテキストで何番目の書記素か */
  indexOf(target: EventTarget | null): number | null {
    const span = (target as Element | null)?.closest<HTMLElement>('[data-i]');
    const line = span?.parentElement;
    if (!span || !line) return null;
    const l = this.#lines.indexOf(line);
    return l < 0 ? null : this.#starts[l] + Number(span.dataset.i);
  }

  /** i を含む行（starts を二分探索する）。範囲外なら -1 */
  #lineOf(i: number): number {
    const s = this.#starts;
    if (s.length === 0 || i < 0) return -1;
    let lo = 0;
    let hi = s.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (s[mid] <= i) lo = mid;
      else hi = mid - 1;
    }
    return i - s[lo] < this.#lines[lo].children.length ? lo : -1;
  }

  /** 行の要素をまとめて作る（1行ずつ innerHTML に入れるより速い） */
  #build(html: string[]): HTMLElement[] {
    if (html.length === 0) return [];
    this.#template.innerHTML = html.map((h) => `<div class="line">${h}</div>`).join('');
    return [...this.#template.content.children] as HTMLElement[];
  }
}

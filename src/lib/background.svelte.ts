// 重い計算を Web Worker で動かす。Worker が使えない・読み込めないときは、メインスレッドで（非同期に）計算する。

import { untrack } from 'svelte';
import type { TaskArgs, TaskName, TaskResult } from './analysis';

interface Job {
  name: TaskName;
  args: unknown[];
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

let worker: Worker | null | undefined;
let nextId = 0;
const jobs = new Map<number, Job>();

function runHere(job: Job) {
  import('./analysis')
    .then(({ tasks }) => (tasks[job.name] as (...a: unknown[]) => unknown)(...job.args))
    .then(job.resolve, job.reject);
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return (worker = null);
  }
  worker.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
    const job = jobs.get(e.data.id);
    if (!job) return;
    jobs.delete(e.data.id);
    if (e.data.error !== undefined) job.reject(new Error(e.data.error));
    else job.resolve(e.data.result);
  };
  // Worker 自体が動かなかったら、以降はメインスレッドで計算する（待っているものも計算し直す）
  worker.onerror = () => {
    worker?.terminate();
    worker = null;
    for (const job of jobs.values()) runHere(job);
    jobs.clear();
  };
  return worker;
}

export function runTask<K extends TaskName>(name: K, ...args: TaskArgs<K>): Promise<TaskResult<K>> {
  return new Promise((resolve, reject) => {
    const job: Job = { name, args, resolve: resolve as (v: unknown) => void, reject };
    const w = getWorker();
    if (!w) return runHere(job);
    const id = nextId++;
    jobs.set(id, job);
    w.postMessage({ id, name, args });
  });
}

/**
 * Web Worker で計算する値。args が変わると計算し直し、終わるまでは前の値（current）を出しておく。
 * 計算中にさらに args が変わったら、いまの計算が終わってから最新の args で1回だけ計算する（途中のものは飛ばす）。
 * args が null を返すときは計算せず、current を initial に戻す。
 * コンポーネントの初期化中に生成すること（内部で $effect を使うため）。
 */
export class Background<K extends TaskName, I = TaskResult<K>> {
  current = $state.raw() as TaskResult<K> | I;

  #name: K;
  #initial: I;
  #next: TaskArgs<K> | null = null;
  #running = false;
  #active = false;

  constructor(name: K, args: () => TaskArgs<K> | null, initial: I) {
    this.#name = name;
    this.#initial = initial;
    this.current = initial;
    $effect(() => {
      const a = args();
      // $state のプロキシは postMessage で送れないので、ただの値にしてから渡す
      const plain = a === null ? null : ($state.snapshot(a) as TaskArgs<K>);
      untrack(() => this.#request(plain));
    });
  }

  #request(args: TaskArgs<K> | null) {
    if (args === null) {
      this.#next = null;
      this.#active = false;
      this.current = this.#initial;
      return;
    }
    this.#next = args;
    this.#active = true;
    if (!this.#running) void this.#run();
  }

  async #run() {
    this.#running = true;
    while (this.#next) {
      const args = this.#next;
      this.#next = null;
      try {
        const result = await runTask(this.#name, ...args);
        // 途中の結果でも、前の値よりは新しいので出しておく
        if (this.#active) this.current = result;
      } catch (e) {
        console.error(e);
      }
    }
    this.#running = false;
  }
}

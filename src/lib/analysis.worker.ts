// 重い計算（analysis.ts の tasks）を動かす Web Worker。{ id, name, args } を受け取り、{ id, result } か { id, error } を返す

import { tasks, type TaskName } from './analysis';

self.onmessage = async (e: MessageEvent<{ id: number; name: TaskName; args: unknown[] }>) => {
  const { id, name, args } = e.data;
  try {
    const result = await (tasks[name] as (...a: unknown[]) => unknown)(...args);
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};

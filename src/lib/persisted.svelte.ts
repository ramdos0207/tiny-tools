/**
 * localStorage に自動保存されるリアクティブな値。
 * コンポーネントの初期化中に生成すること（内部で $effect を使うため）。
 */
export class Persisted<T> {
  current = $state() as T;

  constructor(key: string, initial: T) {
    const storageKey = `tiny-tools:${key}`;
    let value = initial;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        // オブジェクトは初期値とマージし、後から追加した項目にも既定値が入るようにする
        value = isPlainObject(initial) && isPlainObject(parsed) ? { ...initial, ...parsed } : parsed;
      }
    } catch {
      // 壊れた値や localStorage が使えない環境では初期値を使う
    }
    this.current = value;

    $effect(() => {
      const json = JSON.stringify(this.current);
      try {
        localStorage.setItem(storageKey, json);
      } catch {
        // 容量超過などは無視
      }
    });
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

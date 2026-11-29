/**
 * Yields back to the browser event loop using `scheduler.yield()` when available,
 * falling back to a macrotask `setTimeout(0)` so user input stays responsive (INP).
 */
export function yieldToMain(): Promise<void> {
  const nav = globalThis as unknown as {
    scheduler?: { yield?: () => Promise<void> };
  };
  if (typeof nav.scheduler?.yield === "function") {
    return nav.scheduler.yield();
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Runs an array of async factories with bounded concurrency and optional settlement callback.
 */
export async function pLimit<T>(
  tasks: Array<() => Promise<T>>,
  concurrency: number,
  onSettled?: (index: number, result: T | Error) => void,
  signal?: AbortSignal,
): Promise<(T | Error)[]> {
  const results: (T | Error)[] = new Array(tasks.length);
  const limit = Math.max(1, Math.min(concurrency, tasks.length || 1));
  let next = 0;

  async function worker() {
    while (next < tasks.length) {
      if (signal?.aborted) break;
      const idx = next++;
      try {
        results[idx] = await tasks[idx]!();
        onSettled?.(idx, results[idx] as T);
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        results[idx] = error;
        onSettled?.(idx, error);
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

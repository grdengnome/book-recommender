// Runs `fn` over `items`, at most `n` at a time, keeping results in order. Each scorer function
// handles its own per-reader errors, so only a stop (the spend cap, running out of credit, a
// refused request) reaches here. On a stop, no new item starts, but the ones already running
// finish first: their answers are paid for, so they're remembered for the rerun instead of being
// cut off mid-answer (PR #67 review). Then the first stop is thrown.
export async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  let stopped = false;
  let firstError: unknown;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length && !stopped) {
      const i = next++;
      try {
        out[i] = await fn(items[i], i);
      } catch (err) {
        if (!stopped) firstError = err;
        stopped = true;
      }
    }
  }));
  if (stopped) throw firstError;
  return out;
}

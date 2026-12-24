const running = new Set<Promise<unknown>>();

export function track<T>(work: () => T | Promise<T>): Promise<T> {
  const pending = Promise.resolve().then(work);
  running.add(pending);
  const settle = () => {
    running.delete(pending);
  };
  void pending.then(settle, settle);
  return pending;
}

export function inflightCount(): number {
  return running.size;
}

export async function inflightIdle(timeoutMs: number): Promise<boolean> {
  if (running.size === 0) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const idle = await Promise.race([
    Promise.allSettled(running).then(() => true),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    }),
  ]);
  clearTimeout(timer);
  return idle;
}

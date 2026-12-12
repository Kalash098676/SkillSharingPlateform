/**
 * Run `fn` while holding in-process locks on every key, one caller at a time per key.
 * Used where a check and the write that depends on it are two queries (e.g. "no overlapping session" then
 * "create session"), so two requests arriving together can't both pass the check. Keys are taken in sorted
 * order, so callers locking overlapping sets can't deadlock. Scope: one Node process (one API instance).
 */
const tails = new Map(); // key -> promise that settles when the current holder releases

export async function withLocks(keys, fn) {
  const sorted = [...new Set(keys.map(String))].sort();
  const releases = [];
  try {
    for (const key of sorted) {
      const previous = tails.get(key) || Promise.resolve();
      let release;
      const mine = new Promise((resolve) => { release = resolve; });
      const tail = previous.then(() => mine);
      tails.set(key, tail);
      releases.push(() => {
        release();
        if (tails.get(key) === tail) tails.delete(key);
      });
      await previous;
    }
    return await fn();
  } finally {
    releases.reverse().forEach((r) => r());
  }
}

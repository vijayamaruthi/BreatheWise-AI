export function createRateLimiter({ maxKeys = 10_000, now = () => Date.now() } = {}) {
  if (!Number.isInteger(maxKeys) || maxKeys < 1) throw new RangeError('Rate-limit capacity must be a positive integer.');
  const entries = new Map();

  return Object.freeze({
    allow(key, limit, windowMs) {
      const time = now();
      const existing = entries.get(key);
      if (existing && existing.expiresAt > time) {
        if (existing.count >= limit) return false;
        existing.count += 1;
        return true;
      }
      entries.delete(key);
      for (const [storedKey, item] of entries) if (item.expiresAt <= time) entries.delete(storedKey);
      // A full table rejects new identities. Clearing active counters would let
      // callers reset the public API budget by rotating forwarded IP values.
      if (entries.size >= maxKeys) return false;
      entries.set(key, { count: 1, expiresAt: time + windowMs });
      return true;
    },
    get size() { return entries.size; },
    clear() { entries.clear(); }
  });
}

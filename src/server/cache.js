export function createExpiringCache({ maxEntries = 250, now = () => Date.now() } = {}) {
  if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new RangeError('Cache capacity must be a positive integer.');
  const entries = new Map();

  return Object.freeze({
    get(key) {
      const entry = entries.get(key);
      if (!entry || entry.expiresAt <= now()) {
        entries.delete(key);
        return null;
      }
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value, ttlMs) {
      if (!Number.isFinite(ttlMs) || ttlMs <= 0) return;
      entries.delete(key);
      while (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
      entries.set(key, { value, expiresAt: now() + ttlMs });
    },
    get size() { return entries.size; },
    clear() { entries.clear(); }
  });
}

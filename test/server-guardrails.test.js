import test from 'node:test';
import assert from 'node:assert/strict';
import { createExpiringCache } from '../src/server/cache.js';
import { createRateLimiter } from '../src/server/limits.js';

test('expiring cache stays bounded, refreshes LRU reads, and expires entries', () => {
  let now = 100;
  const cache = createExpiringCache({ maxEntries: 2, now: () => now });
  cache.set('first', 1, 20);
  cache.set('second', 2, 20);
  assert.equal(cache.get('first'), 1);
  cache.set('third', 3, 20);
  assert.equal(cache.get('second'), null);
  assert.equal(cache.get('first'), 1);
  assert.equal(cache.size, 2);
  now = 121;
  assert.equal(cache.get('first'), null);
  assert.equal(cache.get('third'), null);
  assert.equal(cache.size, 0);
  assert.throws(() => createExpiringCache({ maxEntries: 0 }), /capacity/);
});

test('rate limiter does not clear active budgets when its key table is full', () => {
  let now = 1_000;
  const limits = createRateLimiter({ maxKeys: 2, now: () => now });
  assert.equal(limits.allow('client-a', 1, 60_000), true);
  assert.equal(limits.allow('client-a', 1, 60_000), false);
  assert.equal(limits.allow('client-b', 1, 60_000), true);
  assert.equal(limits.allow('client-c', 1, 60_000), false);
  assert.equal(limits.allow('client-a', 1, 60_000), false);
  assert.equal(limits.size, 2);
  now += 60_001;
  assert.equal(limits.allow('client-c', 1, 60_000), true);
  assert.equal(limits.size, 1);
  assert.throws(() => createRateLimiter({ maxKeys: -1 }), /capacity/);
});

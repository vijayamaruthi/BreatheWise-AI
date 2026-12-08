import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApi, validateAssistantInput, validateGeminiText } from '../src/server/api.js';

test('validates assistant input and limits user-controlled context', () => {
  const safe = validateAssistantInput({
    message: `  Is this okay?\n\u0000 `,
    context: { aqi: 151, city: 'Delhi', household: 'children', commute: 'car', activity: 'school-run', modelTime: '2026-12-08T07:00', pollutants: { pm2_5: 34.2, pm10: '37', ozone: 12 } }
  });
  assert.equal(safe.context.aqi, 151);
  assert.equal(safe.context.category, 'Unhealthy');
  assert.equal(safe.context.household, 'children');
  assert.equal(safe.context.pollutants.pm2_5, 34.2);
  assert.equal(safe.context.pollutants.pm10, null);
  assert.equal(safe.context.pollutants.ozone, 12);
  assert.equal(safe.context.modelTime, '2026-12-08T07:00');
  assert.equal(validateAssistantInput({ message: 'x'.repeat(501) }).message.length, 500);
  assert.equal(validateAssistantInput({ message: 'Hi', context: { aqi: null } }).context.aqi, null);
  assert.equal(validateAssistantInput({ message: 'x' }), null);
});

test('validates structured Gemini output and refuses malformed or oversized content', () => {
  const valid = validateGeminiText(JSON.stringify({ response: 'Plan a shorter trip.', actions: ['Use a quieter route.'] }));
  assert.deepEqual(valid, { response: 'Plan a shorter trip.', actions: ['Use a quieter route.'] });
  assert.equal(validateGeminiText('<script>alert(1)</script>'), null);
  assert.equal(validateGeminiText(JSON.stringify({ response: 'Too short', actions: [] })), null);
  assert.equal(validateGeminiText('x'.repeat(5001)), null);
  const many = validateGeminiText(JSON.stringify({ response: 'A concise answer is available here.', actions: ['1', '2', '3', '4', '5'] }));
  assert.equal(many.actions.length, 4);
});

test('API health and request validation avoid upstream calls', async () => {
  const health = await handleApi({ url: '/api/health' });
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assert.equal((await handleApi({ url: '/api/air-quality' })).status, 400);
  assert.equal((await handleApi({ url: '/api/air-quality?lat=&lon=' })).status, 400);
  assert.equal((await handleApi({ url: '/api/air-quality?lat=91&lon=0' })).status, 400);
  assert.equal((await handleApi({ url: '/api/geocode?q=a' })).status, 400);
  assert.equal((await handleApi({ url: '/api/assistant', method: 'POST', body: {} })).status, 400);
  assert.equal((await handleApi({ url: '/api/not-a-route' })).status, 404);
});

test('air-quality endpoint normalizes an upstream response and reports fetch errors honestly', async (t) => {
  const originalFetch = globalThis.fetch;
  const payload = { latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata', current: { time: '2026-12-08T12:00', us_aqi: 64, pm2_5: 19, pm10: 30 } };
  globalThis.fetch = async () => new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });
  try {
    const result = await handleApi({ url: '/api/air-quality?lat=28.6&lon=77.2', headers: { 'x-forwarded-for': `test-${Date.now()}` } });
    assert.equal(result.status, 200);
    assert.equal(result.body.current.us_aqi, 64);
    assert.equal(result.body.current.pm2_5, 19);
    assert.equal(result.body.current.ozone, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
  globalThis.fetch = async () => { throw new Error('network detail must not leak'); };
  try {
    const result = await handleApi({ url: '/api/air-quality?lat=-32&lon=151', headers: { 'x-forwarded-for': `failure-${Date.now()}` } });
    assert.equal(result.status, 502);
    assert.match(result.body.error, /unavailable/i);
    assert.doesNotMatch(JSON.stringify(result.body), /network detail/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('city-search upstream failures return a clear user-facing error', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('private network information'); };
  try {
    const result = await handleApi({ url: '/api/geocode?q=Rotterdam', headers: { 'x-forwarded-for': `geo-${Date.now()}` } });
    assert.equal(result.status, 502);
    assert.match(result.body.error, /temporarily unavailable/i);
    assert.doesNotMatch(JSON.stringify(result.body), /private network/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

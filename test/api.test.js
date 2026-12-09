import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApi, validateAssistantInput, validateGeminiText } from '../src/server/api.js';

test('validates assistant input and limits user-controlled context', () => {
  const safe = validateAssistantInput({
    message: `  Is this okay?\n\u0000 `,
    context: { aqi: 151, city: 'Delhi', household: 'children', commute: 'car', activity: 'school-run', modelTime: '2026-12-08T07:00', pollutants: { pm2_5: 34.2, pm10: '37', ozone: 12 } }
  });
  assert.equal(safe.context.aqi, 151);
  assert.equal(safe.context.aqiStandard, 'us');
  assert.equal(safe.context.category, 'Unhealthy');
  assert.equal(safe.context.household, 'children');
  assert.equal(safe.context.pollutants.pm2_5, 34.2);
  assert.equal(safe.context.pollutants.pm10, null);
  assert.equal(safe.context.pollutants.ozone, 12);
  assert.equal(safe.context.modelTime, '2026-12-08T07:00');
  assert.equal(validateAssistantInput({ message: 'x'.repeat(501) }).message.length, 500);
  assert.equal(validateAssistantInput({ message: 'Hi', context: { aqi: null } }).context.aqi, null);
  assert.equal(validateAssistantInput({ message: 'Delhi update', context: { aqi: 210, aqiStandard: 'cpcb' } }).context.category, 'Poor');
  assert.equal(validateAssistantInput({ message: 'Outlook', context: { aqi: 501, aqiStandard: 'cpcb' } }).context.aqi, null);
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
  assert.equal((await handleApi({ url: '/api/assistant', method: 'POST', headers: { 'x-forwarded-for': `oversized-${Date.now()}` }, body: { message: 'x'.repeat(5000) } })).status, 413);
  assert.equal((await handleApi({ url: '/api/not-a-route' })).status, 404);
});

test('assistant stays deterministic when no Gemini key is configured', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const result = await handleApi({ method: 'POST', url: '/api/assistant', headers: { 'x-forwarded-for': `unconfigured-${Date.now()}` }, body: { message: 'What should I do today?' } });
    assert.equal(result.status, 503);
    assert.equal(result.body.error, 'AI_SERVICE_NOT_CONFIGURED');
    assert.match(result.body.message, /built-in air-quality guidance remains available/i);
  } finally {
    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
  }
});

test('air-quality endpoint normalizes an upstream response and reports fetch errors honestly', async (t) => {
  const originalFetch = globalThis.fetch;
  let requestedAirUrl;
  const payload = { latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata', current: { time: '2026-12-08T12:00', us_aqi: 64, pm2_5: 19, pm10: 30 } };
  globalThis.fetch = async (url) => { requestedAirUrl = new URL(url); return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } }); };
  try {
    const result = await handleApi({ url: '/api/air-quality?lat=28.6&lon=77.2', headers: { 'x-forwarded-for': `test-${Date.now()}` } });
    assert.equal(result.status, 200);
    assert.equal(result.body.current.us_aqi, 64);
    assert.equal(result.body.current.pm2_5, 19);
    assert.equal(result.body.current.ozone, null);
    assert.equal(requestedAirUrl.searchParams.get('past_days'), '1');
    assert.equal(requestedAirUrl.searchParams.get('forecast_days'), '2');
    assert.match(requestedAirUrl.searchParams.get('hourly'), /pm10/);
    assert.match(requestedAirUrl.searchParams.get('hourly'), /nitrogen_dioxide/);
    assert.match(requestedAirUrl.searchParams.get('hourly'), /carbon_monoxide/);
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

test('Gemini Interactions API sends the current structured request and reads REST steps', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  let capturedUrl;
  let capturedOptions;
  const answer = { response: 'Reduce strenuous time outdoors and follow local alerts.', actions: ['Check the next modeled update.'] };
  process.env.GEMINI_API_KEY = 'test-only-gemini-key';
  globalThis.fetch = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(answer) }] }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const result = await handleApi({
      method: 'POST', url: '/api/assistant', headers: { 'x-forwarded-for': `gemini-integration-${Date.now()}` },
      body: { message: 'Can my child play outside?', context: { aqi: 210, aqiStandard: 'cpcb', city: 'Delhi' } }
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.response, answer.response);
    assert.equal(result.body.safetyBand, 'high');
    assert.equal(capturedUrl, 'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.equal(capturedOptions.headers['x-goog-api-key'], 'test-only-gemini-key');
    assert.equal(capturedOptions.headers['Api-Revision'], undefined);
    const request = JSON.parse(capturedOptions.body);
    const prompt = JSON.parse(request.input);
    assert.equal(request.model, 'gemini-4-hydrogen');
    assert.equal(request.store, false);
    assert.equal(request.response_format.mime_type, 'application/json');
    assert.equal(request.generation_config.max_output_tokens, 300);
    assert.equal(prompt.context.category, 'Poor');
    assert.match(request.system_instruction, /CPCB National AQI/);
    assert.match(request.system_instruction, /threshold \(201\)/);
    assert.doesNotMatch(JSON.stringify(result.body), /test-only-gemini-key/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('Gemini errors and malformed REST steps fail closed without leaking provider details', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-only-gemini-key';
  try {
    globalThis.fetch = async () => new Response('provider private details', { status: 503 });
    const unavailable = await handleApi({ method: 'POST', url: '/api/assistant', headers: { 'x-forwarded-for': `gemini-error-${Date.now()}` }, body: { message: 'Air today?' } });
    assert.equal(unavailable.status, 502);
    assert.doesNotMatch(JSON.stringify(unavailable.body), /provider private details|test-only-gemini-key/);
    globalThis.fetch = async () => new Response(JSON.stringify({ steps: [{ type: 'tool_call', content: [{ type: 'text', text: '{"response":"bad"}' }] }] }), { status: 200 });
    const malformed = await handleApi({ method: 'POST', url: '/api/assistant', headers: { 'x-forwarded-for': `gemini-malformed-${Date.now()}` }, body: { message: 'Air today?' } });
    assert.equal(malformed.status, 502);
    assert.equal(malformed.body.error, 'AI_INVALID_RESPONSE');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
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

test('rate limit uses the proxy-appended client address and caps upstream response bytes', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [] }), { status: 200 });
  const trustedClient = `trusted-${Date.now()}`;
  try {
    let last;
    for (let index = 0; index < 31; index += 1) {
      last = await handleApi({ url: `/api/geocode?q=Capetown-${Date.now()}`, headers: { 'x-forwarded-for': `caller-value-${index}, ${trustedClient}` } });
    }
    assert.equal(last.status, 429);
  } finally {
    globalThis.fetch = originalFetch;
  }

  globalThis.fetch = async () => new Response('x'.repeat(2_000_001), { status: 200 });
  try {
    const oversized = await handleApi({ url: `/api/air-quality?lat=44.4321&lon=99.8765`, headers: { 'x-forwarded-for': `large-${Date.now()}` } });
    assert.equal(oversized.status, 502);
    assert.match(oversized.body.error, /unavailable/i);
    assert.doesNotMatch(JSON.stringify(oversized.body), /exceeded|large/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('air-quality requests are rate limited and never exposed to shared caches', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    return new Response(JSON.stringify({ latitude: 41.1234, longitude: -71.4321, timezone: 'UTC', current: { time: '2026-12-08T12:00', us_aqi: 42, pm2_5: 8 } }), { status: 200 });
  };
  const client = `air-rate-${Date.now()}-${Math.random()}`;
  try {
    const url = '/api/air-quality?lat=41.1234&lon=-71.4321';
    const headers = { 'x-forwarded-for': client };
    const first = await handleApi({ url, headers });
    const second = await handleApi({ url, headers });
    assert.equal(first.status, 200);
    assert.equal(first.headers['cache-control'], 'private, no-store');
    assert.equal(second.headers['cache-control'], 'private, no-store');
    assert.equal(second.headers['x-data-cache'], 'hit');
    assert.equal(upstreamCalls, 1);

    let last;
    for (let index = 0; index < 59; index += 1) last = await handleApi({ url, headers });
    assert.equal(last.status, 429);
    assert.match(last.body.error, /too many air-quality requests/i);
    assert.equal(upstreamCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Gemini response reading is bounded even when the upstream ignores its output cap', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-only-gemini-key';
  globalThis.fetch = async () => new Response('x'.repeat(64_001), { status: 200 });
  try {
    const result = await handleApi({
      method: 'POST', url: '/api/assistant', headers: { 'x-forwarded-for': `gemini-large-${Date.now()}` },
      body: { message: 'Give a short air quality suggestion.' }
    });
    assert.equal(result.status, 502);
    assert.equal(result.body.error, 'AI_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(result.body), /configured limit|xxxxx|test-only-gemini-key/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = originalKey;
  }
});

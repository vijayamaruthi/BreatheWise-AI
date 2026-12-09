import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

async function availablePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
}

test('HTTP server applies security headers and never serves private project files', async (t) => {
  const port = await availablePort();
  const env = { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port) };
  delete env.GEMINI_API_KEY;
  const child = spawn(process.execPath, ['server.js'], { env, stdio: 'ignore' });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  const origin = `http://127.0.0.1:${port}`;
  let response;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`HTTP server exited with ${child.exitCode}.`);
    try { response = await fetch(origin); break; } catch { await new Promise((resolve) => setTimeout(resolve, 40)); }
  }
  assert.ok(response, 'HTTP server did not become ready');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('strict-transport-security'), null, 'local test mode should not pin HSTS on localhost');
  assert.match(response.headers.get('permissions-policy'), /geolocation=\(self\)/);
  for (const path of ['/.env', '/.env.example', '/README.md', '/package.json', '/src/server/api.js']) {
    assert.equal((await fetch(`${origin}${path}`)).status, 404, `${path} must not be public`);
  }
  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).aiConfigured, false);
  assert.equal(health.headers.get('cache-control'), 'no-store');
});

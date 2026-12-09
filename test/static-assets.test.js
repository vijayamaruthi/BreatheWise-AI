import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePublicAsset } from '../src/server/static-assets.js';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

test('static server exposes only the application document and public assets', () => {
  assert.equal(resolvePublicAsset(root, '/'), path.join(root, 'index.html'));
  assert.equal(resolvePublicAsset(root, '/index.html'), path.join(root, 'index.html'));
  assert.equal(resolvePublicAsset(root, '/app.js'), path.join(root, 'public/app.js'));
  assert.equal(resolvePublicAsset(root, '/styles.css'), path.join(root, 'public/styles.css'));
  assert.equal(resolvePublicAsset(root, '/leaf.svg'), path.join(root, 'public/leaf.svg'));
  assert.equal(resolvePublicAsset(root, '/src/core/logic.js'), path.join(root, 'src/core/logic.js'));
});

test('static server refuses environment, source, documentation and traversal paths', () => {
  for (const pathname of ['/.env', '/.env.example', '/.git/config', '/README.md', '/package.json', '/src/server/api.js', '/src/server/environment.js', '/api/[...route].js', '/../package.json']) {
    assert.equal(resolvePublicAsset(root, pathname), null, `${pathname} must not be exposed as a static file`);
  }
});

test('production static mapping points only at the isolated build assets', () => {
  const builtRoot = path.join(root, 'dist');
  const built = { built: true };
  assert.equal(resolvePublicAsset(builtRoot, '/', built), path.join(builtRoot, 'index.html'));
  assert.equal(resolvePublicAsset(builtRoot, '/app.js', built), path.join(builtRoot, 'app.js'));
  assert.equal(resolvePublicAsset(builtRoot, '/styles.css', built), path.join(builtRoot, 'styles.css'));
  assert.equal(resolvePublicAsset(builtRoot, '/leaf.svg', built), path.join(builtRoot, 'leaf.svg'));
  assert.equal(resolvePublicAsset(builtRoot, '/logic-0123456789ab.js', built), path.join(builtRoot, 'logic-0123456789ab.js'));
  for (const pathname of ['/README.md', '/package.json', '/src/core/logic.js', '/src/server/api.js', '/logic-not-a-hash.js', '/.env']) {
    assert.equal(resolvePublicAsset(builtRoot, pathname, built), null, `${pathname} must not be deployed as a public asset`);
  }
});

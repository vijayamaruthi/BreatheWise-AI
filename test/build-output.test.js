import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = path.join(root, 'dist');

test('production output uses a resolvable content-hashed logic module without query strings', async () => {
  execFileSync(process.execPath, [path.join(root, 'scripts/build-check.js')], { cwd: root, stdio: 'pipe' });

  const files = (await readdir(dist)).sort();
  const logicFilename = files.find((filename) => /^logic-[a-f\d]{12}\.js$/.test(filename));
  assert.ok(logicFilename, 'dist must contain the content-hashed shared logic module');
  assert.deepEqual(files, ['app.js', 'index.html', 'leaf.svg', logicFilename, 'styles.css'].sort());

  const app = await readFile(path.join(dist, 'app.js'), 'utf8');
  const moduleSpecifiers = [...app.matchAll(/\b(?:from\s*|import\s*)['"]([^'"]+)['"]/g)].map((match) => match[1]);
  assert.deepEqual(moduleSpecifiers, [`./${logicFilename}`]);
  assert.ok(moduleSpecifiers.every((specifier) => !specifier.startsWith('.') || !specifier.includes('?')));

  const resolvedImport = path.resolve(dist, moduleSpecifiers[0]);
  assert.equal(resolvedImport, path.join(dist, logicFilename));
  await access(resolvedImport);
  assert.equal(await readFile(resolvedImport, 'utf8'), await readFile(path.join(root, 'src/core/logic.js'), 'utf8'));

  const html = await readFile(path.join(dist, 'index.html'), 'utf8');
  assert.match(html, /\/app\.js\?v=[a-f\d]{12}/);
  assert.match(html, /\/styles\.css\?v=[a-f\d]{12}/);
  assert.match(html, /\/leaf\.svg\?v=[a-f\d]{12}/);
});
